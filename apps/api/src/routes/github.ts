import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db, users } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { verifyToken } from '../lib/jwt.js';

export async function githubRoutes(fastify: FastifyInstance) {
  // Get user's GitHub repositories
  fastify.get('/github/repositories', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.substring(7);
      const payload = verifyToken(token);

      const userResults = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      const user = userResults[0];

      if (!user || !user.githubToken) {
        return reply.status(401).send({ error: 'GitHub token not found' });
      }

      // Fetch repositories from GitHub API
      const { type = 'all', sort = 'updated', per_page = 100 } = request.query as {
        type?: string;
        sort?: string;
        per_page?: number;
      };

      const reposUrl = `https://api.github.com/user/repos?type=${type}&sort=${sort}&per_page=${per_page}`;
      fastify.log.info(`Fetching repos from GitHub: ${reposUrl}`);
      fastify.log.info(`Using GitHub token (first 10 chars): ${user.githubToken?.substring(0, 10)}...`);

      const reposResponse = await fetch(reposUrl, {
        headers: {
          Authorization: `Bearer ${user.githubToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });

      if (!reposResponse.ok) {
        const errorText = await reposResponse.text();
        fastify.log.error(`GitHub API error (${reposResponse.status}): ${errorText}`);
        return reply.status(reposResponse.status).send({
          error: 'Failed to fetch repositories from GitHub',
          details: reposResponse.status === 401 ? 'Invalid or expired GitHub token' : errorText,
          status: reposResponse.status,
        });
      }

      const repos = (await reposResponse.json()) as any[];
      fastify.log.info(`Received ${repos.length} repositories from GitHub`);
      
      if (repos.length === 0) {
        fastify.log.warn('No repositories returned from GitHub API - this might indicate:');
        fastify.log.warn('1. User has no repositories');
        fastify.log.warn('2. Token lacks required scopes (needs "repo" scope for private repos)');
        fastify.log.warn('3. All repos are filtered out by type/sort parameters');
      }

      // Transform repositories to match frontend format
      const transformedRepos = repos.map((repo: any) => {
        // Detect framework from repository
        let framework = 'unknown';
        const nameLower = repo.name.toLowerCase();
        const descriptionLower = (repo.description || '').toLowerCase();
        
        // Check for Next.js indicators
        if (
          nameLower.includes('next') ||
          nameLower.includes('nextjs') ||
          descriptionLower.includes('next.js') ||
          descriptionLower.includes('nextjs')
        ) {
          framework = 'nextjs';
        } else if (
          nameLower.includes('vite') ||
          descriptionLower.includes('vite')
        ) {
          framework = 'vite';
        } else if (
          nameLower.includes('react') ||
          descriptionLower.includes('react') ||
          repo.language === 'TypeScript' ||
          repo.language === 'JavaScript'
        ) {
          framework = 'react';
        }
        
        // Filter: Only show JS/TS projects that are likely Next.js compatible
        // This is a simple filter - in production, you might check package.json
        const isRelevant = 
          repo.language === 'TypeScript' ||
          repo.language === 'JavaScript' ||
          framework !== 'unknown';

        return {
          id: repo.id.toString(),
          name: repo.name,
          fullName: repo.full_name,
          url: repo.clone_url,
          sshUrl: repo.ssh_url,
          description: repo.description,
          framework,
          language: repo.language,
          updatedAt: repo.updated_at,
          createdAt: repo.created_at,
          defaultBranch: repo.default_branch,
          private: repo.private,
          archived: repo.archived,
          isRelevant,
        };
      });

      // Filter to only show relevant repositories (JS/TS projects)
      const relevantRepos = transformedRepos.filter((repo: any) => repo.isRelevant);
      
      fastify.log.info(`Filtered to ${relevantRepos.length} relevant repositories (out of ${repos.length} total)`);
      
      // Log some sample repos for debugging
      if (repos.length > 0 && relevantRepos.length === 0) {
        fastify.log.warn('All repos were filtered out. Sample repo languages:', 
          repos.slice(0, 5).map((r: any) => ({ name: r.name, language: r.language }))
        );
      }

      return { repositories: relevantRepos };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: 'Failed to fetch repositories' });
    }
  });

  // Get a specific repository details
  fastify.get('/github/repositories/:owner/:repo', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.substring(7);
      const payload = verifyToken(token);

      const userResults = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      const user = userResults[0];

      if (!user || !user.githubToken) {
        return reply.status(401).send({ error: 'GitHub token not found' });
      }

      const { owner, repo } = request.params as { owner: string; repo: string };

      const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: {
          Authorization: `Bearer ${user.githubToken}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });

      if (!repoResponse.ok) {
        return reply.status(repoResponse.status).send({
          error: 'Failed to fetch repository from GitHub',
        });
      }

      const repoData = await repoResponse.json();

      return { repository: repoData };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: 'Failed to fetch repository' });
    }
  });
}

