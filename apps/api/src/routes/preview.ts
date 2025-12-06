import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { devServerOrchestrator } from '../services/dev-server-orchestrator.js';

/**
 * Parse and modify Content-Security-Policy header to allow framing
 */
function modifyCSPHeader(csp: string | null | undefined, mosaicOrigin: string): string {
  if (!csp) {
    return `frame-ancestors 'self' http://localhost:* ${mosaicOrigin}`;
  }

  // Parse CSP directives
  const directives = csp.split(';').map(d => d.trim()).filter(Boolean);
  const newDirectives: string[] = [];
  let hasFrameAncestors = false;

  for (const directive of directives) {
    if (directive.toLowerCase().startsWith('frame-ancestors')) {
      // Replace existing frame-ancestors
      newDirectives.push(`frame-ancestors 'self' http://localhost:* ${mosaicOrigin}`);
      hasFrameAncestors = true;
    } else {
      newDirectives.push(directive);
    }
  }

  if (!hasFrameAncestors) {
    newDirectives.push(`frame-ancestors 'self' http://localhost:* ${mosaicOrigin}`);
  }

  return newDirectives.join('; ');
}

/**
 * Proxy route for preview URLs
 * Handles GET /preview/:projectId/* requests and proxies to the dev server
 */
export async function previewRoutes(fastify: FastifyInstance) {
  // Proxy implementation using native fetch
  fastify.get('/preview/:projectId/*', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { projectId } = request.params as { projectId: string };
      const path = (request.params as any)['*'] || '';
      
      // Get project from database
      const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
      
      if (!project) {
        return reply.status(404).send({ error: 'Project not found' });
      }

      // Check if dev server is running
      const status = await devServerOrchestrator.getStatus(projectId);
      if (!status.running || !status.port) {
        return reply.status(503).send({ 
          error: 'Dev server is not running',
          message: 'Please start the dev server before accessing the preview'
        });
      }

      // Build target URL
      const targetUrl = `http://localhost:${status.port}${path ? `/${path}` : ''}${request.url.includes('?') ? request.url.substring(request.url.indexOf('?')) : ''}`;
      
      fastify.log.info(`Proxying request to ${targetUrl}`);

      // Forward request to dev server
      const response = await fetch(targetUrl, {
        method: request.method,
        headers: {
          ...Object.fromEntries(
            Object.entries(request.headers).filter(([key]) => 
              !['host', 'connection', 'content-length'].includes(key.toLowerCase())
            )
          ),
          host: `localhost:${status.port}`,
        },
        body: request.method !== 'GET' && request.method !== 'HEAD' 
          ? JSON.stringify(request.body) 
          : undefined,
      });

      // Get response body
      const contentType = response.headers.get('content-type') || '';
      let body: any;
      
      if (contentType.includes('application/json')) {
        body = await response.json();
      } else if (contentType.includes('text/')) {
        body = await response.text();
      } else {
        body = await response.arrayBuffer();
      }

      // Modify headers
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        // Skip frame-blocking headers
        if (key.toLowerCase() === 'x-frame-options') {
          return;
        }
        responseHeaders[key] = value;
      });

      // Modify CSP header
      const csp = responseHeaders['content-security-policy'] || responseHeaders['Content-Security-Policy'];
      const mosaicOrigin = process.env.MOSAIC_ORIGIN || 'http://localhost:3000';
      const modifiedCSP = modifyCSPHeader(csp, mosaicOrigin);
      responseHeaders['Content-Security-Policy'] = modifiedCSP;
      delete responseHeaders['content-security-policy'];

      // Set headers
      Object.entries(responseHeaders).forEach(([key, value]) => {
        reply.header(key, value);
      });

      // Send response
      return reply.status(response.status).send(body);
    } catch (error) {
      fastify.log.error({ err: error }, 'Preview proxy error');
      return reply.status(500).send({
        error: 'Failed to proxy request',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

