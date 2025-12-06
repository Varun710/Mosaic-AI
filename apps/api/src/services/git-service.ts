import { db, projects, users } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { simpleGit, SimpleGit } from 'simple-git';
import { projectManager } from './project-manager.js';
import { config } from '../config.js';

interface CreatePRParams {
  title: string;
  body: string;
  branch: string;
  base: string;
}

class GitService {
  async getGit(projectId: string): Promise<SimpleGit> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error('Project not found');
    }

    return simpleGit(project.repoPath);
  }

  async getStatus(projectId: string) {
    const git = await this.getGit(projectId);
    const status = await git.status();
    return {
      current: status.current,
      branch: status.current,
      files: status.files.map((file) => ({
        path: file.path,
        index: file.index,
        working_dir: file.working_dir,
      })),
    };
  }

  async getDiff(projectId: string, file?: string) {
    const git = await this.getGit(projectId);
    if (file) {
      return await git.diff([file]);
    }
    return await git.diff();
  }

  async commit(projectId: string, message: string, files?: string[]) {
    const git = await this.getGit(projectId);

    if (files && files.length > 0) {
      await git.add(files);
    } else {
      await git.add('.');
    }

    await git.commit(message);
    return { success: true, message };
  }

  async createBranch(projectId: string, name: string) {
    const git = await this.getGit(projectId);
    await git.checkoutLocalBranch(name);
    return { success: true, branch: name };
  }

  async pushBranch(
    projectId: string,
    branchName: string,
    githubToken: string,
    force: boolean = false
  ) {
    console.log(`[pushBranch] Starting push for project ${projectId}, branch: ${branchName}`);
    const git = await this.getGit(projectId);

    // Get remote name and URL
    const remotes = await git.getRemotes(true); // Pass true to get refs
    console.log(
      `[pushBranch] Found remotes:`,
      remotes.map((r) => ({
        name: r.name,
        hasRefs: 'refs' in r,
      }))
    );

    const remote = remotes.find((r) => r.name === 'origin') || remotes[0];
    if (!remote) {
      console.error(`[pushBranch] No remote repository found for project ${projectId}`);
      throw new Error('No remote repository found');
    }

    const remoteName = remote.name;
    // Get remote URL - handle both RemoteWithRefs and RemoteWithoutRefs types
    let remoteUrl = '';
    if ('refs' in remote && remote.refs) {
      remoteUrl = remote.refs.push || remote.refs.fetch || '';
    } else {
      // Fallback: try to get URL from git config
      try {
        const config = await git.listConfig();
        const remoteUrlKey = `remote.${remoteName}.url`;
        const urlValue = config.all[remoteUrlKey];
        if (typeof urlValue === 'string') {
          remoteUrl = urlValue;
        } else if (Array.isArray(urlValue) && urlValue.length > 0) {
          remoteUrl = urlValue[0];
        }
      } catch (error) {
        console.warn('[pushBranch] Could not get remote URL from config:', error);
      }
    }
    console.log(
      `[pushBranch] Using remote: ${remoteName}, URL: ${remoteUrl ? remoteUrl.substring(0, 50) + '...' : 'not found'}`
    );

    // Update remote URL to include GitHub token for authentication
    // Handle HTTPS URLs: https://github.com/owner/repo.git -> https://token@github.com/owner/repo.git
    // Handle URLs with existing credentials: https://user@github.com/owner/repo.git -> https://token@github.com/owner/repo.git
    // Convert SSH URLs to HTTPS: git@github.com:owner/repo.git -> https://token@github.com/owner/repo.git
    if (remoteUrl && githubToken && remoteUrl.includes('github.com')) {
      let urlWithToken: string;

      if (remoteUrl.startsWith('https://')) {
        // Remove existing credentials if present, then add token
        urlWithToken = remoteUrl.replace(
          /^https:\/\/([^@]+@)?(github\.com\/.+)$/,
          `https://${githubToken}@$2`
        );
      } else if (remoteUrl.startsWith('http://')) {
        // Same for http://
        urlWithToken = remoteUrl.replace(
          /^http:\/\/([^@]+@)?(github\.com\/.+)$/,
          `http://${githubToken}@$2`
        );
      } else if (remoteUrl.startsWith('git@github.com:')) {
        // Convert SSH URL to HTTPS with token
        // git@github.com:owner/repo.git -> https://token@github.com/owner/repo.git
        const sshMatch = remoteUrl.match(/git@github\.com:(.+)$/);
        if (sshMatch) {
          urlWithToken = `https://${githubToken}@github.com/${sshMatch[1]}`;
        } else {
          urlWithToken = remoteUrl;
        }
      } else {
        // Unknown format, use as-is
        urlWithToken = remoteUrl;
      }

      // Only update if URL changed and is HTTPS/HTTP (can embed token)
      if (
        urlWithToken !== remoteUrl &&
        (urlWithToken.startsWith('https://') || urlWithToken.startsWith('http://'))
      ) {
        console.log(`[pushBranch] Updating remote URL to include token`);
        try {
          await git.removeRemote(remoteName);
          await git.addRemote(remoteName, urlWithToken);
          console.log(`[pushBranch] Successfully updated remote URL`);
        } catch (error) {
          // If update fails, try to restore original
          console.warn('[pushBranch] Failed to update remote URL, trying original:', error);
          // Try to restore original remote
          try {
            await git.removeRemote(remoteName);
            await git.addRemote(remoteName, remoteUrl);
          } catch (restoreError) {
            console.error('[pushBranch] Failed to restore remote URL:', restoreError);
            throw new Error(
              `Failed to configure remote: ${restoreError instanceof Error ? restoreError.message : String(restoreError)}`
            );
          }
        }
      }
    }

    try {
      console.log(
        `[pushBranch] Pushing branch ${branchName} to ${remoteName}${force ? ' (force)' : ''}`
      );
      if (force) {
        await git.push([remoteName, branchName, '--force']);
      } else {
        await git.push([remoteName, branchName, '--set-upstream']);
      }
      console.log(`[pushBranch] Successfully pushed branch ${branchName}`);
      return { success: true, branch: branchName };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[pushBranch] Failed to push branch:`, errorMessage);
      throw new Error(`Failed to push branch: ${errorMessage}`);
    }
  }

  async createPR(projectId: string, params: CreatePRParams) {
    console.log(`[createPR] Starting PR creation for project ${projectId}`, {
      title: params.title,
      branch: params.branch,
      base: params.base,
    });

    // Validate required parameters
    if (!params.title || !params.title.trim()) {
      throw new Error('PR title is required');
    }
    if (!params.branch || !params.branch.trim()) {
      throw new Error('Branch name is required');
    }
    if (!params.base || !params.base.trim()) {
      throw new Error('Base branch is required');
    }

    const result = await db
      .select({
        project: projects,
        user: users,
      })
      .from(projects)
      .innerJoin(users, eq(projects.userId, users.id))
      .where(eq(projects.id, projectId))
      .limit(1);

    const projectData = result[0];
    if (!projectData) {
      console.error(`[createPR] Project not found: ${projectId}`);
      throw new Error('Project not found');
    }

    if (!projectData.user.githubToken) {
      console.error(`[createPR] GitHub token not found for project ${projectId}`);
      throw new Error('GitHub token not found. Please authenticate with GitHub first.');
    }

    // Extract repo owner and name from repoUrl
    const repoUrl = projectData.project.repoUrl;
    console.log(`[createPR] Repository URL: ${repoUrl}`);

    const match = repoUrl.match(/github\.com[:/](.+?)\/(.+?)(?:\.git)?$/);
    if (!match) {
      console.error(`[createPR] Invalid GitHub repository URL: ${repoUrl}`);
      throw new Error(`Invalid GitHub repository URL: ${repoUrl}`);
    }

    const [, owner, repo] = match;
    console.log(`[createPR] Extracted owner: ${owner}, repo: ${repo}`);

    // Push branch to remote before creating PR
    try {
      console.log(`[createPR] Pushing branch ${params.branch} to remote...`);
      await this.pushBranch(projectId, params.branch, projectData.user.githubToken);
      console.log(`[createPR] Branch pushed successfully`);
    } catch (pushError) {
      const pushErrorMessage = pushError instanceof Error ? pushError.message : String(pushError);
      console.error(`[createPR] Failed to push branch:`, pushErrorMessage);
      throw new Error(`Failed to push branch to remote: ${pushErrorMessage}`);
    }

    // Create PR via GitHub API
    try {
      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/pulls`;
      const requestBody = {
        title: params.title,
        body: params.body,
        head: params.branch,
        base: params.base,
      };

      console.log(`[createPR] Calling GitHub API: ${apiUrl}`, {
        title: requestBody.title,
        head: requestBody.head,
        base: requestBody.base,
      });

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${projectData.user.githubToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log(
        `[createPR] GitHub API response status: ${response.status} ${response.statusText}`
      );

      if (!response.ok) {
        let errorData: any;
        try {
          errorData = await response.json();
        } catch {
          const errorText = await response.text();
          errorData = { message: errorText || 'Unknown error' };
        }

        console.error(`[createPR] GitHub API error:`, {
          status: response.status,
          statusText: response.statusText,
          error: errorData,
        });

        // Create a custom error with status code for proper handling
        const error = new Error(
          errorData.message || `GitHub API error: ${response.status} ${response.statusText}`
        );
        (error as any).statusCode = response.status;
        (error as any).githubError = errorData;
        throw error;
      }

      const prData = (await response.json()) as {
        html_url: string;
        number: number;
        title: string;
      };
      console.log(`[createPR] PR created successfully:`, {
        number: prData.number,
        url: prData.html_url,
      });

      return {
        success: true,
        pr: {
          url: prData.html_url,
          number: prData.number,
          title: prData.title,
        },
      };
    } catch (error) {
      // Re-throw push errors as-is
      if (error instanceof Error && error.message.includes('Failed to push')) {
        throw error;
      }

      // Re-throw errors that already have statusCode
      if (error instanceof Error && (error as any).statusCode) {
        throw error;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[createPR] Unexpected error:`, errorMessage);
      throw new Error(`Failed to create PR: ${errorMessage}`);
    }
  }
}

export const gitService = new GitService();
