// Re-export Drizzle db instance for backward compatibility
// This file is kept for migration purposes - new code should import from '../db/drizzle.js'
export { db as prisma } from '../db/drizzle.js';

