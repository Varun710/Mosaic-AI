import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { config } from '../config.js';
import { simpleGit, SimpleGit } from 'simple-git';
import * as fs from 'fs/promises';
import * as path from 'path';

interface CreateProjectParams {
  name: string;
  repoUrl: string;
  repoBranch?: string;
  devCommand?: string;
  devPort?: number;
  userId: string;
}

class ProjectManager {
  private projectsDir: string;
  // Reserved ports: 3000 (Mosaic AI web), 3001 (API)
  private readonly MIN_PORT = 3002;
  private readonly MAX_PORT = 3999;

  constructor() {
    this.projectsDir = path.resolve(config.projectsDir);
  }

  async ensureProjectsDir(): Promise<void> {
    try {
      await fs.access(this.projectsDir);
    } catch {
      await fs.mkdir(this.projectsDir, { recursive: true });
    }
  }

  /**
   * Find an available port for a new project
   * Checks existing projects to avoid conflicts
   */
  async findAvailablePort(): Promise<number> {
    // Reserved ports: 3000 (Mosaic AI web), 3001 (API)
    const reservedPorts = new Set([3000, 3001]);
    
    // Get all existing projects and their ports (including non-running ones to avoid conflicts)
    const existingProjects = await db.select({ devPort: projects.devPort })
      .from(projects);

    const usedPorts = new Set(existingProjects.map(p => p.devPort));

    // Find first available port starting from MIN_PORT
    for (let port = this.MIN_PORT; port <= this.MAX_PORT; port++) {
      if (!usedPorts.has(port) && !reservedPorts.has(port)) {
        return port;
      }
    }

    // If all ports are taken (unlikely), throw error
    throw new Error('No available ports for new project. Please stop some dev servers.');
  }

  async createProject(params: CreateProjectParams) {
    await this.ensureProjectsDir();

    const projectId = `proj_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const projectPath = path.join(this.projectsDir, projectId);

    // Find available port if not specified
    const assignedPort = params.devPort || await this.findAvailablePort();

    // Create project in database first (with CLONING status)
    let project;
    try {
      [project] = await db.insert(projects).values({
        id: projectId,
        name: params.name,
        repoUrl: params.repoUrl,
        repoBranch: params.repoBranch || 'main',
        repoPath: projectPath,
        devCommand: params.devCommand || 'npm run dev',
        devPort: assignedPort,
        userId: params.userId,
        status: 'CLONING',
      }).returning();
    } catch (dbError) {
      console.error('Failed to create project in database:', dbError);
      throw new Error(`Failed to create project: ${dbError instanceof Error ? dbError.message : String(dbError)}`);
    }

    // Clone repository
    try {
      // Ensure parent directory exists, but don't create projectPath yet
      // Git clone will create it
      const parentDir = path.dirname(projectPath);
      await fs.mkdir(parentDir, { recursive: true });

      console.log(`Cloning repository ${params.repoUrl} to ${projectPath}`);
      
      // Clone into a temporary directory first, then rename
      // This avoids issues with cloning into an existing directory
      const tempPath = `${projectPath}.tmp`;
      const git: SimpleGit = simpleGit(parentDir);
      
      await git.clone(params.repoUrl, tempPath);
      
      // Move cloned repo to final location
      await fs.rename(tempPath, projectPath);
      
      // Now initialize git in the project directory for branch checkout
      const projectGit: SimpleGit = simpleGit(projectPath);
      
      // Checkout specified branch
      if (params.repoBranch && params.repoBranch !== 'main') {
        console.log(`Checking out branch ${params.repoBranch}`);
        await projectGit.checkout(params.repoBranch);
      }

      // Validate that the project directory actually exists before marking as READY
      try {
        await fs.access(projectPath);
        console.log(`Verified project directory exists: ${projectPath}`);
      } catch (accessError) {
        console.error(`Project directory does not exist after clone: ${projectPath}`, accessError);
        throw new Error(`Project directory was not created successfully: ${projectPath}`);
      }

      // Update project status to READY
      [project] = await db.update(projects)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning();

      console.log(`Project ${projectId} created successfully`);
      return project;
    } catch (error) {
      console.error('Failed to clone repository:', error);
      
      // Update project status to ERROR instead of deleting
      try {
        await db.update(projects)
          .set({ 
            status: 'ERROR', 
            updatedAt: new Date() 
          })
          .where(eq(projects.id, projectId));
      } catch (updateError) {
        console.error('Failed to update project status:', updateError);
      }

      // Cleanup directory
      try {
        await fs.rm(projectPath, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }

      // Return the project even if clone failed, so user can see it and retry
      const [errorProject] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
      if (errorProject) {
        console.log(`Project ${projectId} created with ERROR status - returning it to user`);
        // Return the project with ERROR status instead of throwing
        // This allows the frontend to show the project and let user retry
        return errorProject;
      }
      
      // If project doesn't exist, something went very wrong
      throw error;
    }
  }

  async retryProject(projectId: string): Promise<any> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error('Project not found');
    }

    if (project.status !== 'ERROR') {
      throw new Error('Project is not in error state. Retry is only available for projects that failed to import.');
    }

    const projectPath = project.repoPath;

    // Cleanup any existing directory
    try {
      await fs.rm(projectPath, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    // Update status to CLONING
    await db.update(projects)
      .set({ status: 'CLONING', updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    // Clone repository
    try {
      // Find available port if current port might be in use
      // Check if port is still available (might have been freed)
      const assignedPort = await this.findAvailablePort();
      
      // Update port if it changed and reload project
      if (assignedPort !== project.devPort) {
        console.log(`Port ${project.devPort} may be in use, reassigning to port ${assignedPort}`);
        const [updatedProject] = await db.update(projects)
          .set({ devPort: assignedPort, updatedAt: new Date() })
          .where(eq(projects.id, projectId))
          .returning();
        if (updatedProject) {
          // Use updated project for rest of retry
          project = updatedProject;
        }
      }

      // Ensure parent directory exists
      const parentDir = path.dirname(projectPath);
      await fs.mkdir(parentDir, { recursive: true });

      console.log(`Retrying clone for repository ${project.repoUrl} to ${projectPath}`);
      
      // Clone into a temporary directory first, then rename
      const tempPath = `${projectPath}.tmp`;
      const git: SimpleGit = simpleGit(parentDir);
      
      await git.clone(project.repoUrl, tempPath);
      
      // Move cloned repo to final location
      await fs.rename(tempPath, projectPath);
      
      // Now initialize git in the project directory for branch checkout
      const projectGit: SimpleGit = simpleGit(projectPath);
      
      // Checkout specified branch
      if (project.repoBranch && project.repoBranch !== 'main') {
        console.log(`Checking out branch ${project.repoBranch}`);
        await projectGit.checkout(project.repoBranch);
      }

      // Validate that the project directory actually exists before marking as READY
      try {
        await fs.access(projectPath);
        console.log(`Verified project directory exists: ${projectPath}`);
      } catch (accessError) {
        console.error(`Project directory does not exist after clone: ${projectPath}`, accessError);
        throw new Error(`Project directory was not created successfully: ${projectPath}`);
      }

      // Update project status to READY
      const [updatedProject] = await db.update(projects)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning();

      console.log(`Project ${projectId} retry successful`);
      return updatedProject;
    } catch (error) {
      console.error('Failed to retry clone repository:', error);
      
      // Update project status to ERROR
      try {
        await db.update(projects)
          .set({ 
            status: 'ERROR', 
            updatedAt: new Date() 
          })
          .where(eq(projects.id, projectId));
      } catch (updateError) {
        console.error('Failed to update project status:', updateError);
      }

      // Cleanup directory
      try {
        await fs.rm(projectPath, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }

      throw error;
    }
  }

  async deleteProject(projectId: string): Promise<void> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error('Project not found');
    }

    // Delete project directory
    try {
      await fs.rm(project.repoPath, { recursive: true, force: true });
    } catch (error) {
      // Log but don't fail if directory doesn't exist
      console.warn(`Failed to delete project directory: ${error}`);
    }

    // Delete from database (cascade will handle related records)
    await db.delete(projects).where(eq(projects.id, projectId));
  }

  getProjectPath(projectId: string): string {
    return path.join(this.projectsDir, projectId);
  }
}

export const projectManager = new ProjectManager();

