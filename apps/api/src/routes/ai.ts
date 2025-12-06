import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { aiAgentService } from '../services/ai-agent-service.js';

export async function aiRoutes(fastify: FastifyInstance) {
  // AI-powered style edit
  fastify.post('/ai/style-edit', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as {
      projectId: string;
      elementId: string;
      intent: string;
      userId: string;
    };

    try {
      const result = await aiAgentService.styleEdit(
        body.projectId,
        body.elementId,
        body.intent,
        body.userId
      );
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to apply AI style edit',
      });
    }
  });

  // Explain UI component
  fastify.post('/ai/explain', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as {
      projectId: string;
      elementId: string;
      userId: string;
    };

    try {
      const result = await aiAgentService.explain(body.projectId, body.elementId, body.userId);
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to explain component',
      });
    }
  });
}

