import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { existsSync } from 'fs';

// Load .env from workspace root directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// From apps/api/src/config.ts -> workspace root is 3 levels up
const workspaceRoot = resolve(__dirname, '../../..');
const envPath = resolve(workspaceRoot, '.env');

// Load .env file
if (existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  // Fallback: try process.cwd() (works when running from workspace root)
  const fallbackPath = resolve(process.cwd(), '.env');
  if (existsSync(fallbackPath)) {
    dotenv.config({ path: fallbackPath });
  } else {
    // Last resort: try current directory
    dotenv.config();
  }
}

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  github: {
    clientId: process.env.GITHUB_CLIENT_ID || '',
    clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
    callbackUrl: process.env.GITHUB_CALLBACK_URL || '',
  },
  jwtSecret: process.env.JWT_SECRET || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  projectsDir: process.env.PROJECTS_DIR || './projects',
};

// Validate required config
if (!config.databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

