import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { changeService } from '../services/change-service.js';
import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';

async function getUserId(request: FastifyRequest): Promise<string> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized');
  }

  const token = authHeader.substring(7);
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    return payload.userId;
  } catch {
    throw new Error('Unauthorized');
  }
}

export async function changesRoutes(fastify: FastifyInstance) {
  // Get change sets for a project
  fastify.get('/projects/:id/change-sets', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
      if (!project || project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const changeSets = await changeService.getChangeSets(id);
      return reply.status(200).send({ changeSets });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get change sets',
      });
    }
  });

  // Get a specific change set
  fastify.get('/change-sets/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      const changeSet = await changeService.getChangeSet(id);
      if (!changeSet) {
        return reply.status(404).send({ error: 'Change set not found' });
      }

      // Verify user has access
      const [project] = await db.select().from(projects).where(eq(projects.id, changeSet.projectId)).limit(1);
      if (!project || project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      return reply.status(200).send({ changeSet });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get change set',
      });
    }
  });

  // Create a new change set
  fastify.post('/projects/:id/change-sets', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };
      const body = request.body as { title?: string; description?: string };

      const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
      if (!project || project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const changeSetId = await changeService.createChangeSet({
        projectId: id,
        userId,
        title: body.title,
        description: body.description,
      });

      return reply.status(201).send({ changeSetId });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to create change set',
      });
    }
  });

  // Discard a change
  fastify.post('/changes/:id/discard', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await getUserId(request);
      const { id } = request.params as { id: string };

      await changeService.discardChange(id);
      return reply.status(200).send({ success: true });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to discard change',
      });
    }
  });
}

