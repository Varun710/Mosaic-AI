import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { projectManager } from './project-manager.js';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import { astInstrumentationService } from './ast-instrumentation-service.js';
import { runtimeInjectionService } from './runtime-injection-service.js';

// Reserved ports: 3000 (Mosaic AI web), 3001 (API)
const RESERVED_PORTS = [3000, 3001];

interface DevServerStatus {
  running: boolean;
  port?: number;
  pid?: number;
  logs?: string[];
}

class DevServerOrchestrator {
  private processes: Map<string, ChildProcess> = new Map();
  private logs: Map<string, string[]> = new Map();

  async start(projectId: string): Promise<DevServerStatus> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    // Check if project is still cloning
    if (project.status === 'CLONING') {
      throw new Error('Project is still being cloned. Please wait for the import to complete before starting the dev server.');
    }

    // Validate project path exists first
    const fs = await import('fs/promises');
    let directoryExists = false;
    try {
      await fs.access(project.repoPath);
      directoryExists = true;
    } catch (error) {
      directoryExists = false;
    }

    // If project is in ERROR state but directory exists, auto-recover
    if (project.status === 'ERROR' && directoryExists) {
      console.log(`Auto-recovering project ${projectId}: directory exists but status is ERROR. Updating status to READY.`);
      const [updatedProject] = await db.update(projects)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning();
      // Use updated project for rest of the function
      if (updatedProject) {
        // Continue with the updated project - status is now READY
      }
    } else if (project.status === 'ERROR' && !directoryExists) {
      // Directory doesn't exist and status is ERROR - need to retry import
      throw new Error('Project is in error state and the repository directory does not exist. Please click "Retry Import" to clone the repository again.');
    } else if (!directoryExists) {
      // Directory doesn't exist but status is not ERROR - update status
      await db.update(projects)
        .set({ status: 'ERROR', updatedAt: new Date() })
        .where(eq(projects.id, projectId));
      
      throw new Error(`Project directory does not exist: ${project.repoPath}. The repository may not have been cloned successfully. Project status has been updated to ERROR. Please click "Retry Import" to try again.`);
    }

    // Check if already running
    if (this.processes.has(projectId)) {
      const existingProcess = this.processes.get(projectId);
      if (existingProcess && !existingProcess.killed) {
        return this.getStatus(projectId);
      }
    }

    // Check if port is reserved or in use, reassign if needed
    let finalPort = project.devPort;
    if (RESERVED_PORTS.includes(project.devPort)) {
      console.log(`Project ${projectId} is using reserved port ${project.devPort}, reassigning...`);
      finalPort = await projectManager.findAvailablePort();
      await db.update(projects)
        .set({ devPort: finalPort, updatedAt: new Date() })
        .where(eq(projects.id, projectId));
      console.log(`Reassigned project ${projectId} to port ${finalPort}`);
    }

    // Update project status
    await db.update(projects)
      .set({ status: 'DEV_SERVER_RUNNING', updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    // Spawn dev server process
    const projectPath = project.repoPath;
    
    // Validate devCommand
    if (!project.devCommand || project.devCommand.trim().length === 0) {
      throw new Error('Dev command is not configured for this project');
    }

    // Check if node_modules exists, if not, install dependencies first
    const nodeModulesPath = path.join(projectPath, 'node_modules');
    try {
      await fs.access(nodeModulesPath);
      console.log(`Dependencies already installed for project ${projectId}`);
    } catch {
      console.log(`Installing dependencies for project ${projectId}...`);
      try {
        const installProcess = spawn('npm', ['install'], {
          cwd: projectPath,
          env: process.env,
          shell: true,
        });

        // Wait for install to complete
        await new Promise<void>((resolve, reject) => {
          installProcess.on('exit', (code) => {
            if (code === 0) {
              console.log(`Dependencies installed successfully for project ${projectId}`);
              resolve();
            } else {
              reject(new Error(`npm install failed with code ${code}`));
            }
          });
          installProcess.on('error', (error) => {
            reject(error);
          });
        });
      } catch (installError) {
        console.error(`Failed to install dependencies for project ${projectId}:`, installError);
        throw new Error(`Failed to install dependencies: ${installError instanceof Error ? installError.message : String(installError)}`);
      }
    }
    
    const [command, ...args] = project.devCommand.split(' ');

    console.log(`Spawning dev server for project ${projectId}: ${command} ${args.join(' ')}`);
    console.log(`Working directory: ${projectPath}`);
    console.log(`Port: ${finalPort}`);

    const childProcess = spawn(command, args, {
      cwd: projectPath,
      env: {
        ...process.env,
        PORT: finalPort.toString(),
      },
      shell: true,
    });

    // Handle spawn errors immediately
    childProcess.on('error', (error) => {
      console.error(`Failed to spawn dev server for project ${projectId}:`, error);
      const logs = this.logs.get(projectId) || [];
      logs.push(`ERROR: Failed to spawn process: ${error.message}`);
      this.logs.set(projectId, logs);
    });

    // Initialize logs
    if (!this.logs.has(projectId)) {
      this.logs.set(projectId, []);
    }

    // Capture stdout
    childProcess.stdout?.on('data', (data) => {
      const logEntry = data.toString();
      console.log(`[${projectId}] stdout:`, logEntry.trim());
      const logs = this.logs.get(projectId) || [];
      logs.push(logEntry);
      this.logs.set(projectId, logs.slice(-100)); // Keep last 100 lines
    });

    // Capture stderr
    childProcess.stderr?.on('data', (data) => {
      const logEntry = data.toString();
      console.error(`[${projectId}] stderr:`, logEntry.trim());
      const logs = this.logs.get(projectId) || [];
      logs.push(logEntry);
      this.logs.set(projectId, logs.slice(-100));
    });

    // Handle process exit
    childProcess.on('exit', async (code, signal) => {
      console.log(`Dev server process exited for project ${projectId}: code=${code}, signal=${signal}`);
      this.processes.delete(projectId);
      await db.update(projects)
        .set({ status: code === 0 ? 'READY' : 'ERROR', updatedAt: new Date() })
        .where(eq(projects.id, projectId));
    });

    this.processes.set(projectId, childProcess);

    // Wait a moment to see if process starts successfully
    // Give it 2 seconds to start, then check if it's still running
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    if (childProcess.killed || childProcess.exitCode !== null) {
      const logs = this.logs.get(projectId) || [];
      const errorMessage = `Dev server process exited immediately. Exit code: ${childProcess.exitCode}. Check logs for details.`;
      console.error(`[${projectId}] ${errorMessage}`);
      console.error(`[${projectId}] Last logs:`, logs.slice(-10).join('\n'));
      this.processes.delete(projectId);
      await db.update(projects)
        .set({ status: 'ERROR', updatedAt: new Date() })
        .where(eq(projects.id, projectId));
      throw new Error(errorMessage);
    }

    // Health check polling with exponential backoff
    const healthCheckUrl = `http://localhost:${finalPort}`;
    const maxAttempts = 30; // 60 seconds max (30 * 2s)
    let attempt = 0;
    let isHealthy = false;

    while (attempt < maxAttempts && !isHealthy) {
      try {
        const response = await fetch(healthCheckUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(2000), // 2 second timeout per request
        });
        
        if (response.ok) {
          isHealthy = true;
          console.log(`[${projectId}] Health check passed after ${attempt + 1} attempts`);
          break;
        }
      } catch (error) {
        // Health check failed, continue polling
        if (attempt < maxAttempts - 1) {
          // Exponential backoff: start with 500ms, max 5s
          const delay = Math.min(500 * Math.pow(1.5, attempt), 5000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
      
      attempt++;
      
      // Check if process died during polling
      if (childProcess.killed || childProcess.exitCode !== null) {
        const logs = this.logs.get(projectId) || [];
        const errorMessage = `Dev server process exited during health check. Exit code: ${childProcess.exitCode}.`;
        console.error(`[${projectId}] ${errorMessage}`);
        this.processes.delete(projectId);
        await db.update(projects)
          .set({ status: 'ERROR', updatedAt: new Date() })
          .where(eq(projects.id, projectId));
        throw new Error(errorMessage);
      }
    }

    if (!isHealthy) {
      const errorMessage = `Dev server health check failed after ${maxAttempts} attempts. Server may not be responding.`;
      console.error(`[${projectId}] ${errorMessage}`);
      // Don't kill the process - it might still be starting
      // But update status and throw error
      await db.update(projects)
        .set({ status: 'ERROR', updatedAt: new Date() })
        .where(eq(projects.id, projectId));
      throw new Error(errorMessage);
    }

    console.log(`Dev server started successfully for project ${projectId} on port ${finalPort} (PID: ${childProcess.pid})`);

    // NOTE: Automatic instrumentation removed to prevent source file pollution
    // Instrumentation should be opt-in via /projects/:id/instrument endpoint
    // or happen at build-time via webpack plugin (future work)
    // Only run runtime injection (which modifies layout files, not source components)
    this.injectRuntimeOnly(projectId, project.repoPath).catch((error) => {
      console.error(`[${projectId}] Failed to inject runtime:`, error);
      // Don't fail the dev server start if runtime injection fails
    });

    return {
      running: true,
      port: finalPort,
      pid: childProcess.pid,
      logs: this.logs.get(projectId) || [],
    };
  }

  async stop(projectId: string): Promise<void> {
    const process = this.processes.get(projectId);
    if (process && !process.killed) {
      process.kill('SIGTERM');
      this.processes.delete(projectId);
    }

    await db.update(projects)
      .set({ status: 'READY', updatedAt: new Date() })
      .where(eq(projects.id, projectId));
  }

  async getStatus(projectId: string): Promise<DevServerStatus> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error('Project not found');
    }

    const process = this.processes.get(projectId);
    const running = process !== undefined && !process.killed;

    return {
      running,
      port: project.devPort,
      pid: process?.pid,
      logs: this.logs.get(projectId) || [],
    };
  }

  async getLogs(projectId: string): Promise<string[]> {
    return this.logs.get(projectId) || [];
  }

  /**
   * Inject runtime only (no AST instrumentation to avoid source file pollution)
   * Runtime injection modifies layout files which is acceptable
   */
  private async injectRuntimeOnly(projectId: string, projectPath: string): Promise<void> {
    try {
      console.log(`[${projectId}] Injecting runtime...`);

      // Run runtime injection (modifies layout files, not source components)
      const injectionResult = await runtimeInjectionService.injectRuntime(projectPath);
      if (injectionResult.success) {
        console.log(`[${projectId}] Runtime injection completed:`, {
          filePath: injectionResult.filePath,
          routerType: injectionResult.routerType,
        });
      } else {
        console.warn(`[${projectId}] Runtime injection failed:`, injectionResult.error);
      }
    } catch (error) {
      console.error(`[${projectId}] Runtime injection error:`, error);
      throw error;
    }
  }

  /**
   * Instrument project with AST instrumentation and runtime injection
   * DEPRECATED: This method is kept for manual opt-in use via API endpoint
   * but is no longer called automatically on dev server start
   */
  private async instrumentProject(projectId: string, projectPath: string): Promise<void> {
    try {
      console.log(`[${projectId}] Starting project instrumentation...`);

      // Run AST instrumentation
      const instrumentationResult = await astInstrumentationService.instrumentProject(projectPath);
      console.log(`[${projectId}] AST instrumentation completed:`, {
        filesModified: instrumentationResult.filesModified,
        elementsInstrumented: instrumentationResult.elementsInstrumented,
        errors: instrumentationResult.errors.length,
      });

      if (instrumentationResult.errors.length > 0) {
        console.warn(`[${projectId}] Instrumentation errors:`, instrumentationResult.errors);
      }

      // Run runtime injection
      const injectionResult = await runtimeInjectionService.injectRuntime(projectPath);
      if (injectionResult.success) {
        console.log(`[${projectId}] Runtime injection completed:`, {
          filePath: injectionResult.filePath,
          routerType: injectionResult.routerType,
        });
      } else {
        console.warn(`[${projectId}] Runtime injection failed:`, injectionResult.error);
      }
    } catch (error) {
      console.error(`[${projectId}] Instrumentation error:`, error);
      throw error;
    }
  }
}

export const devServerOrchestrator = new DevServerOrchestrator();

