# Changelog

## [Unreleased]

### Added
- Comprehensive README with setup instructions
- CLEANUP.md documenting cleanup work
- Migration from Prisma ORM to Drizzle ORM

### Changed
- **BREAKING**: Migrated from Prisma ORM to Drizzle ORM
  - All database queries updated to use Drizzle's fluent API
  - Schema definitions converted to Drizzle format
  - Custom migration script for Neon serverless Postgres compatibility
- Updated Dockerfile to use Drizzle instead of Prisma
- Removed projects list page - repositories are now shown on home page

### Removed
- Prisma schema and configuration files
- Compiled JavaScript files from source directories
- TypeScript build info files
- Temporary test files
- Projects list page (`/projects` route)

### Fixed
- Fixed API path inconsistencies (all routes now use `/api` prefix)
- Fixed authentication endpoint (`/auth/me` now correctly uses `/api/auth/me`)
- Improved error handling for project creation
- Projects now persist even if git clone fails (with ERROR status)

### Technical Details

#### Database Migration
- **From**: Prisma ORM with PostgreSQL
- **To**: Drizzle ORM with Neon Serverless Postgres
- **Reason**: Better TypeScript integration, improved performance, better serverless Postgres support

#### File Cleanup
- Deleted all `.js` files in `apps/api/src/` and `apps/web/src/`
- Removed `apps/api/prisma/` directory
- Deleted `apps/api/test-db-query.ts`
- Removed `*.tsbuildinfo` files

#### Dependencies
- Removed Prisma packages from `package.json`
- All dependencies are actively used (no unused packages found)
- shadcn/ui components require all listed Radix UI packages

## Migration Notes

### For Developers

If you're updating from a version that used Prisma:

1. **Update imports**: Change `import { prisma } from '../lib/prisma'` to `import { db } from '../db/drizzle'`
2. **Update queries**: Prisma's query syntax has been replaced with Drizzle's fluent API
3. **Run migrations**: Use `pnpm db:migrate` instead of Prisma migrations
4. **Schema changes**: Edit `apps/api/src/db/schema.ts` instead of `schema.prisma`

### Database Schema

The schema structure remains the same:
- `users` - User accounts (GitHub OAuth)
- `projects` - Connected repositories
- `tasks` - AI operations and change history

All relationships and constraints are preserved.

