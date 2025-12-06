import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db, projects, users } from '../db/drizzle.js';
import { eq, desc } from 'drizzle-orm';
import { projectManager } from '../services/project-manager.js';
import { verifyToken } from '../lib/jwt.js';

async function getUserId(request: FastifyRequest): Promise<string> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized');
  }
  const token = authHeader.substring(7);
  const payload = verifyToken(token);
  
  // Log for debugging
  if (request.log) {
    request.log.info(`Extracted userId from token: ${payload.userId}`);
  }
  
  return payload.userId;
}

export async function projectRoutes(fastify: FastifyInstance) {
  // List projects
  fastify.get('/projects', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      fastify.log.info(`Fetching projects for user: ${userId}`);
      
      // First, let's check if there are ANY projects for this user (for debugging)
      const allUserProjects = await db.select().from(projects).where(eq(projects.userId, userId));
      fastify.log.info(`Total projects in DB for user ${userId}: ${allUserProjects.length}`);
      if (allUserProjects.length > 0) {
        fastify.log.info(`Project statuses: ${allUserProjects.map(p => `${p.name}:${p.status}`).join(', ')}`);
      }
      
      const projectsList = await db.select({
        project: projects,
        user: {
          id: users.id,
          username: users.username,
          avatarUrl: users.avatarUrl,
        },
      })
        .from(projects)
        .innerJoin(users, eq(projects.userId, users.id))
        .where(eq(projects.userId, userId))
        .orderBy(desc(projects.createdAt));
      
      fastify.log.info(`Found ${projectsList.length} projects for user ${userId} (after join)`);
      
      // Transform to match expected format
      const formattedProjects = projectsList.map((p) => ({
        ...p.project,
        user: p.user,
      }));
      
      return { projects: formattedProjects };
    } catch (error) {
      fastify.log.error('Error fetching projects:', error);
      return reply.status(401).send({ error: 'Unauthorized' });
    }
  });

  // Get project by ID
  fastify.get('/projects/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };
      const result = await db.select({
        project: projects,
        user: {
          id: users.id,
          username: users.username,
          avatarUrl: users.avatarUrl,
        },
      })
        .from(projects)
        .innerJoin(users, eq(projects.userId, users.id))
        .where(eq(projects.id, id))
        .limit(1);

      if (result.length === 0) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      const projectData = result[0];
      // Verify project belongs to user
      if (projectData.project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      return { project: { ...projectData.project, user: projectData.user } };
    } catch (error) {
      if (error instanceof Error && error.message === 'Unauthorized') {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
      throw error;
    }
  });

  // Create/connect project
  fastify.post('/projects', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const body = request.body as {
        name: string;
        repoUrl: string;
        repoBranch?: string;
        devCommand?: string;
        devPort?: number;
      };

      fastify.log.info(`Creating project: ${body.name} for user: ${userId}`);
      fastify.log.info(`Repository URL: ${body.repoUrl}`);
      fastify.log.info(`Repository branch: ${body.repoBranch || 'main'}`);

      const project = await projectManager.createProject({
        name: body.name,
        repoUrl: body.repoUrl,
        repoBranch: body.repoBranch || 'main',
        devCommand: body.devCommand || 'npm run dev',
        devPort: body.devPort || 3000,
        userId,
      });

      fastify.log.info(`Project created successfully: ${project.id} with status: ${project.status}`);
      
      // Always return the project, even if it has ERROR status
      // The frontend can handle ERROR status and show appropriate UI
      return reply.status(201).send({ project });
    } catch (error) {
      if (error instanceof Error && error.message === 'Unauthorized') {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
      fastify.log.error('Project creation error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to create project';
      return reply.status(500).send({
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? String(error) : undefined,
      });
    }
  });

  // Retry/re-import project (for projects in ERROR state)
  fastify.post('/projects/:id/retry', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      fastify.log.info(`Retrying import for project: ${id}`);

      // Retry the clone with existing project parameters (reuses same project ID)
      const retriedProject = await projectManager.retryProject(id);
      
      fastify.log.info(`Retry completed for project: ${id}, new status: ${retriedProject.status}`);
      
      return reply.status(200).send({ project: retriedProject });
    } catch (error) {
      if (error instanceof Error && error.message === 'Unauthorized') {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
      fastify.log.error('Project retry error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to retry project import';
      return reply.status(500).send({
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? String(error) : undefined,
      });
    }
  });

  // Delete project
  fastify.delete('/projects/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      await projectManager.deleteProject(id);
      return reply.status(204).send();
    } catch (error) {
      if (error instanceof Error && error.message === 'Unauthorized') {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to delete project',
      });
    }
  });
}

