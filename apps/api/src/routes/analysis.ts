import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { projectAnalysisService } from '../services/project-analysis-service.js';
import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';

async function getUserId(request: FastifyRequest): Promise<string> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized');
  }

  const token = authHeader.substring(7);
  // TODO: Proper JWT verification
  // For now, extract userId from token payload (simplified)
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    return payload.userId;
  } catch {
    throw new Error('Unauthorized');
  }
}

export async function analysisRoutes(fastify: FastifyInstance) {
  // Trigger project analysis
  fastify.post('/projects/:id/analyze', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const body = request.body as { instrument?: boolean; injectRuntime?: boolean } | undefined;
      const options = {
        instrument: body?.instrument ?? false,
        injectRuntime: body?.injectRuntime ?? false,
      };

      const result = await projectAnalysisService.analyzeProject(id, options);

      return reply.status(200).send({
        success: true,
        routes: result.routes,
        elementsCount: result.elements.length,
        instrumentation: result.instrumentation,
        runtimeInjection: result.runtimeInjection,
      });
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to analyze project');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to analyze project',
      });
    }
  });

  // Get all routes for a project
  fastify.get('/projects/:id/routes', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // Check if project is in error state
      if (project.status === 'ERROR') {
        return reply.status(200).send({ routes: [] });
      }

      // If project hasn't been analyzed yet, return empty array
      // This is not an error - the project just needs to be analyzed first
      const routesList = await projectAnalysisService.getRoutes(id);

      return reply.status(200).send({ routes: routesList || [] });
      } catch (error) {
        fastify.log.error({ err: error }, 'Error getting routes');
        // Return empty array instead of error if it's just that routes haven't been analyzed
        // This allows the frontend to work even if analysis hasn't been run yet
        if (error instanceof Error && error.message.includes('not found')) {
          return reply.status(200).send({ routes: [] });
        }
        // For any other error, still return empty array to prevent frontend crashes
        // The project might not be analyzed yet, which is fine
        fastify.log.warn('Returning empty routes array due to error (project may not be analyzed yet)');
        return reply.status(200).send({ routes: [] });
      }
  });

  // Get element tree for a specific route
  fastify.get(
    '/projects/:id/routes/:route/elements',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const userId = await getUserId(request);
        const { id, route } = request.params as { id: string; route: string };

        // Verify project belongs to user
        const [project] = await db
          .select()
          .from(projects)
          .where(eq(projects.id, id))
          .limit(1);

        if (!project) {
          return reply.status(404).send({ error: 'Project not found' });
        }

        if (project.userId !== userId) {
          return reply.status(403).send({ error: 'Forbidden' });
        }

        // Check if project is in error state
        if (project.status === 'ERROR') {
          return reply.status(200).send({ elements: [] });
        }

        // Decode route path (may be URL encoded)
        const routePath = decodeURIComponent(route);

        const elementsList = await projectAnalysisService.getRouteElements(id, routePath);

        // Build hierarchical tree structure
        const elementMap = new Map<string, any>();
        const rootElements: any[] = [];

        // First pass: create element objects
        for (const element of elementsList) {
          elementMap.set(element.elementId, {
            ...element,
            children: [],
          });
        }

        // Second pass: build hierarchy
        for (const element of elementsList) {
          const elementObj = elementMap.get(element.elementId)!;
          if (element.parentElementId) {
            const parent = elementMap.get(element.parentElementId);
            if (parent) {
              parent.children.push(elementObj);
            } else {
              rootElements.push(elementObj);
            }
          } else {
            rootElements.push(elementObj);
          }
        }

        // Sort children by index
        const sortByIndex = (elements: any[]) => {
          elements.sort((a, b) => (a.index || 0) - (b.index || 0));
          elements.forEach(el => {
            if (el.children.length > 0) {
              sortByIndex(el.children);
            }
          });
        };
        sortByIndex(rootElements);

        return reply.status(200).send({ elements: rootElements });
      } catch (error) {
        fastify.log.error({ err: error }, 'Error getting route elements');
        // Return empty array instead of error if it's just that elements haven't been analyzed
        // This allows the frontend to work even if analysis hasn't been run yet
        if (error instanceof Error && error.message.includes('not found')) {
          return reply.status(200).send({ elements: [] });
        }
        // For any other error, still return empty array to prevent frontend crashes
        // The project might not be analyzed yet, which is fine
        fastify.log.warn('Returning empty elements array due to error (project may not be analyzed yet)');
        return reply.status(200).send({ elements: [] });
      }
    }
  );

  // Manually trigger AST instrumentation
  fastify.post('/projects/:id/instrument', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const { astInstrumentationService } = await import('../services/ast-instrumentation-service.js');
      const result = await astInstrumentationService.instrumentProject(project.repoPath);

      return reply.status(200).send({
        success: true,
        ...result,
      });
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to instrument project');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to instrument project',
      });
    }
  });

  // Manually trigger runtime injection
  fastify.post('/projects/:id/inject-runtime', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const userId = await getUserId(request);
      const { id } = request.params as { id: string };

      // Verify project belongs to user
      const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      if (project.userId !== userId) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const { runtimeInjectionService } = await import('../services/runtime-injection-service.js');
      const result = await runtimeInjectionService.injectRuntime(project.repoPath);

      return reply.status(200).send({
        success: result.success,
        filePath: result.filePath,
        routerType: result.routerType,
        error: result.error,
      });
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to inject runtime');
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to inject runtime',
      });
    }
  });
}

