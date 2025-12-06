import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface JWTPayload {
  userId: string;
  githubId: string;
  username: string;
}

export function signToken(payload: JWTPayload): string {
  if (!config.jwtSecret) {
    throw new Error('JWT_SECRET is required');
  }
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyToken(token: string): JWTPayload {
  if (!config.jwtSecret) {
    throw new Error('JWT_SECRET is required');
  }
  return jwt.verify(token, config.jwtSecret) as JWTPayload;
}

