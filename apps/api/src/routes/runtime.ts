import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

/**
 * Serve the Mosaic runtime script
 */
export async function runtimeRoutes(fastify: FastifyInstance) {
  fastify.get('/mosaic-runtime.js', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      // Get path to runtime script
      const __filename = fileURLToPath(import.meta.url);
      const __dirname = dirname(__filename);
      const runtimeScriptPath = resolve(__dirname, '../../../packages/mosaic-runtime/src/runtime.ts');
      
      // Read runtime script
      const runtimeCode = await fs.readFile(runtimeScriptPath, 'utf-8');
      
      // Set content type
      reply.type('application/javascript');
      
      // Return the script
      return reply.send(runtimeCode);
    } catch (error) {
      fastify.log.error({ err: error }, 'Failed to serve runtime script');
      return reply.status(500).send({
        error: 'Failed to load runtime script',
      });
    }
  });
}

