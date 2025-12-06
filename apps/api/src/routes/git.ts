import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { gitService } from '../services/git-service.js';

export async function gitRoutes(fastify: FastifyInstance) {
  // Get git status
  fastify.get('/projects/:id/git/status', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    try {
      const status = await gitService.getStatus(id);
      return reply.status(200).send(status);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get git status',
      });
    }
  });

  // Get git diff
  fastify.get('/projects/:id/git/diff', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const { file } = request.query as { file?: string };

    try {
      const diff = await gitService.getDiff(id, file);
      return reply.status(200).send({ diff });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get git diff',
      });
    }
  });

  // Commit changes
  fastify.post('/projects/:id/git/commit', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { message: string; files?: string[] };

    try {
      const result = await gitService.commit(id, body.message, body.files);
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to commit changes',
      });
    }
  });

  // Create branch
  fastify.post('/projects/:id/git/branch', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { name: string };

    try {
      const result = await gitService.createBranch(id, body.name);
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to create branch',
      });
    }
  });

  // Create PR
  fastify.post('/projects/:id/git/pr', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { title: string; body?: string; branch: string; base?: string };

    try {
      // Validate request body
      if (!body.title || !body.title.trim()) {
        return reply.status(400).send({
          error: 'PR title is required',
        });
      }
      if (!body.branch || !body.branch.trim()) {
        return reply.status(400).send({
          error: 'Branch name is required',
        });
      }

      const result = await gitService.createPR(id, {
        title: body.title,
        body: body.body || '',
        branch: body.branch,
        base: body.base || 'main',
      });
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error({ err: error, projectId: id, branch: body.branch }, 'Failed to create PR');
      
      const errorMessage = error instanceof Error ? error.message : 'Failed to create PR';
      const statusCode = (error as any).statusCode;
      const githubError = (error as any).githubError;

      // Map error types to appropriate HTTP status codes
      let httpStatus = 500;
      if (statusCode) {
        // Use GitHub API status code if available
        httpStatus = statusCode;
      } else if (errorMessage.includes('not found')) {
        if (errorMessage.includes('Project')) {
          httpStatus = 404;
        } else if (errorMessage.includes('token')) {
          httpStatus = 401;
        } else {
          httpStatus = 404;
        }
      } else if (errorMessage.includes('token') || errorMessage.includes('authenticate')) {
        httpStatus = 401;
      } else if (errorMessage.includes('Invalid') || errorMessage.includes('required')) {
        httpStatus = 400;
      } else if (errorMessage.includes('push')) {
        // Push errors could be 400 (bad request) or 403 (permission denied)
        if (errorMessage.includes('permission') || errorMessage.includes('denied')) {
          httpStatus = 403;
        } else {
          httpStatus = 400;
        }
      }

      // For GitHub API errors, include more details
      const responseBody: any = {
        error: errorMessage,
      };

      if (githubError) {
        responseBody.githubError = githubError;
      }

      // Only include stack trace in development
      if (process.env.NODE_ENV === 'development' && error instanceof Error) {
        responseBody.details = error.stack;
      }

      return reply.status(httpStatus).send(responseBody);
    }
  });
}

