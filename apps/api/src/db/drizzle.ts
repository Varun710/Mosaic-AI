import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

// Parse connection string to ensure SSL parameters for Neon
let connectionString = databaseUrl;
const isNeonDB = databaseUrl.includes('neon.tech');

if (isNeonDB) {
  const url = new URL(databaseUrl);
  if (!url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'require');
  }
  if (!url.searchParams.has('channel_binding')) {
    url.searchParams.set('channel_binding', 'require');
  }
  connectionString = url.toString();
}

// Create Neon serverless client
// Note: For Neon HTTP driver, we don't need WebSocket configuration
const sql = neon(connectionString);

// Create Drizzle instance with schema
// Using neon-http adapter which works with Neon's serverless HTTP API
export const db = drizzle({ client: sql, schema });

// Export schema for use in other files
export * from './schema.js';
export { generateId } from './utils.js';

