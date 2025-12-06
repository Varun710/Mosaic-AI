import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

// Ensure SSL parameters for Neon databases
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

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString,
  },
});

