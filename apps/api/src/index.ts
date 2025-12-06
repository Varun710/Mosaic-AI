import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { db } from './db/drizzle.js';
import { sql } from 'drizzle-orm';
import { registerRoutes } from './routes/index.js';

const fastify = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    transport:
      process.env.NODE_ENV === 'development'
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss Z',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
  },
  requestIdLogLabel: 'reqId',
  disableRequestLogging: false,
});

// Register CORS
await fastify.register(cors, {
  origin: (origin, cb) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) {
      cb(null, true);
      return;
    }
    
    try {
      const hostname = new URL(origin).hostname;
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.includes('192.168.')) {
        cb(null, true);
        return;
      }
    } catch (e) {
      // Invalid URL, allow it for development
      if (process.env.NODE_ENV === 'development') {
        cb(null, true);
        return;
      }
    }
    
    cb(new Error('Not allowed'), false);
  },
  credentials: true,
});

// Health check endpoint
fastify.get('/health', async (request, reply) => {
  const health: {
    status: string;
    timestamp: string;
    database?: { status: string; error?: string };
  } = {
    status: 'ok',
    timestamp: new Date().toISOString(),
  };

  // Check database connection
  try {
    await db.execute(sql`SELECT 1`);
    health.database = { status: 'connected' };
  } catch (error) {
    health.status = 'degraded';
    health.database = {
      status: 'disconnected',
      error: error instanceof Error ? error.message : String(error),
    };
  }

  const statusCode = health.status === 'ok' ? 200 : 503;
  return reply.status(statusCode).send(health);
});

// Register API routes
await fastify.register(registerRoutes, { prefix: '/api' });

// Error handler
fastify.setErrorHandler((error: any, request, reply) => {
  fastify.log.error(error);
  reply.status(error.statusCode || 500).send({
    error: {
      message: error.message || 'Internal Server Error',
      code: error.code || 'INTERNAL_ERROR',
    },
  });
});

// Start server
const start = async () => {
  try {
    const address = await fastify.listen({
      port: config.port,
      host: '0.0.0.0',
    });
    fastify.log.info(`Server listening on ${address}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();


