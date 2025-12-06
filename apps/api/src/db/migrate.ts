import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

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
const sql = neon(connectionString);

async function runMigrations() {
  try {
    // Get migrations directory
    const migrationsDir = join(__dirname, '../../drizzle');
    
    // Read all SQL files
    const files = await readdir(migrationsDir);
    const sqlFiles = files
      .filter((f) => f.endsWith('.sql'))
      .sort(); // Sort to run migrations in order

    if (sqlFiles.length === 0) {
      console.log('No migration files found.');
      return;
    }

    console.log(`Found ${sqlFiles.length} migration file(s).`);

    // Create drizzle schema if it doesn't exist
    await sql`CREATE SCHEMA IF NOT EXISTS drizzle`;

    // Create migrations table if it doesn't exist
    await sql`
      CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )
    `;

    // Get applied migrations
    let appliedMigrations: any[] = [];
    try {
      appliedMigrations = await sql`
        SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at
      `;
    } catch (err) {
      // Migrations table doesn't exist yet, that's fine
      console.log('No migrations table found, will create it.');
    }
    const appliedHashes = new Set(appliedMigrations.map((m: any) => m.hash));

    // Run each migration
    for (const file of sqlFiles) {
      const filePath = join(migrationsDir, file);
      const content = await readFile(filePath, 'utf-8');
      
      // Extract hash from filename (format: 0000_hash.sql)
      const hash = file.replace(/^\d+_/, '').replace(/\.sql$/, '');

      // Skip if already applied
      if (appliedHashes.has(hash)) {
        console.log(`⏭️  Skipping ${file} (already applied)`);
        continue;
      }

      console.log(`🔄 Running migration: ${file}`);

      // Execute migration SQL
      // Drizzle uses --> statement-breakpoint as delimiter
      // Split by statement-breakpoint and execute each statement
      const parts = content.split('--> statement-breakpoint');
      
      for (let i = 0; i < parts.length; i++) {
        let statement = parts[i].trim();
        
        // Skip empty statements
        if (!statement || statement === ';') {
          continue;
        }
        
        // Remove comments (lines starting with --)
        statement = statement.split('\n')
          .filter(line => !line.trim().startsWith('--'))
          .join('\n')
          .trim();
        
        // Remove trailing semicolon
        statement = statement.replace(/;+$/, '').trim();
        
        if (statement) {
          try {
            console.log(`  Executing statement ${i + 1}/${parts.length}...`);
            // Use sql.unsafe() for dynamic SQL with Neon HTTP driver
            // Await the result to ensure execution
            await sql.unsafe(statement);
            console.log(`  ✅ Statement ${i + 1} executed successfully`);
          } catch (err: any) {
            // If error is "already exists", that's okay for CREATE TYPE/TABLE IF NOT EXISTS
            if (err?.message?.includes('already exists') || err?.code === '42P07' || err?.code === '42710') {
              console.log(`  ℹ️  Statement ${i + 1} (already exists, skipping)`);
            } else {
              console.error(`  ❌ Statement ${i + 1} failed:`, err.message);
              console.error(`  Statement was: ${statement.substring(0, 100)}...`);
              throw err;
            }
          }
        }
      }

      // Record migration
      await sql`
        INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
        VALUES (${hash}, ${Date.now()})
      `;

      console.log(`✅ Applied migration: ${file}`);
    }

    console.log('✨ All migrations completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigrations();

