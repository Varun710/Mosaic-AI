import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken } from '../lib/jwt.js';

/**
 * Auth middleware for JWT verification
 */
export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Allow requests without auth in development
    if (process.env.NODE_ENV === 'production') {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
    return;
  }
  
  try {
    const token = authHeader.substring(7);
    const decoded = verifyToken(token);
    
    // Attach user info to request
    (request as any).user = decoded;
  } catch (error) {
    // Invalid token
    if (process.env.NODE_ENV === 'production') {
      return reply.status(401).send({ error: 'Invalid token' });
    }
    // In development, allow but log warning
    console.warn('Auth middleware: Invalid token', error);
  }
}

