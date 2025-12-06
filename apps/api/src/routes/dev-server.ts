import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { devServerOrchestrator } from '../services/dev-server-orchestrator.js';

export async function devServerRoutes(fastify: FastifyInstance) {
  // Start dev server
  fastify.post('/projects/:id/dev-server/start', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      
      if (!id) {
        return reply.status(400).send({ error: 'Project ID is required' });
      }

      fastify.log.info(`Starting dev server for project: ${id}`);
      fastify.log.info(`Request details:`, {
        method: request.method,
        url: request.url,
        params: request.params,
        headers: request.headers,
      });
      
      const result = await devServerOrchestrator.start(id);
      fastify.log.info(`Dev server started successfully for project: ${id}`, result);
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error({ err: error }, 'Dev server start error');
      
      const errorMessage = error instanceof Error ? error.message : 'Failed to start dev server';
      
      // Return 400 for validation errors, 500 for server errors
      const statusCode = errorMessage.includes('not found') || 
                        errorMessage.includes('does not exist') || 
                        errorMessage.includes('not configured') ||
                        errorMessage.includes('error state')
                        ? 400 
                        : 500;
      
      return reply.status(statusCode).send({
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? String(error) : undefined,
      });
    }
  });

  // Stop dev server
  fastify.post('/projects/:id/dev-server/stop', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    try {
      await devServerOrchestrator.stop(id);
      return reply.status(200).send({ success: true });
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to stop dev server');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to stop dev server',
      });
    }
  });

  // Get dev server status
  fastify.get('/projects/:id/dev-server/status', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    try {
      const status = await devServerOrchestrator.getStatus(id);
      return reply.status(200).send(status);
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to get dev server status');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get dev server status',
      });
    }
  });

  // Get dev server logs
  fastify.get('/projects/:id/dev-server/logs', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    try {
      const logs = await devServerOrchestrator.getLogs(id);
      return reply.status(200).send({ logs });
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to get dev server logs');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get dev server logs',
      });
    }
  });
}

