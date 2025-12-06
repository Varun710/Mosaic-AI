import { randomUUID } from 'crypto';

/**
 * Generate a CUID-like ID for database records
 * Similar to Prisma's cuid() function
 */
export function generateId(): string {
  return randomUUID();
}

