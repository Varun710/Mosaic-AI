import { FastifyInstance } from 'fastify';
import { projectRoutes } from './projects.js';
import { devServerRoutes } from './dev-server.js';
import { gitRoutes } from './git.js';
import { astRoutes } from './ast.js';
import { aiRoutes } from './ai.js';
import { authRoutes } from './auth.js';
import { githubRoutes } from './github.js';
import { analysisRoutes } from './analysis.js';
import { changesRoutes } from './changes.js';
import { previewRoutes } from './preview.js';
import { runtimeRoutes } from './runtime.js';

export async function registerRoutes(fastify: FastifyInstance) {
  await fastify.register(authRoutes);
  await fastify.register(githubRoutes);
  await fastify.register(projectRoutes);
  await fastify.register(devServerRoutes);
  await fastify.register(gitRoutes);
  await fastify.register(astRoutes);
  await fastify.register(aiRoutes);
  await fastify.register(analysisRoutes);
  await fastify.register(changesRoutes);
  await fastify.register(previewRoutes);
  await fastify.register(runtimeRoutes);
}

