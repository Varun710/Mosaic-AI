# Environment Variables

This document describes all environment variables used by Mosaic AI.

## Database

### `DATABASE_URL`
PostgreSQL connection string.

**Format**: `postgresql://user:password@host:port/database`

**Example**: `postgresql://mosaic:password@localhost:5432/mosaic_ai`

**Required**: Yes

## API Server

### `PORT`
Port for the API server to listen on.

**Default**: `3001`

**Required**: No

### `NODE_ENV`
Node.js environment.

**Options**: `development`, `production`, `test`

**Default**: `development`

**Required**: No

## GitHub OAuth

### `GITHUB_CLIENT_ID`
GitHub OAuth App Client ID.

**Required**: Yes (for GitHub integration)

### `GITHUB_CLIENT_SECRET`
GitHub OAuth App Client Secret.

**Required**: Yes (for GitHub integration)

### `GITHUB_CALLBACK_URL`
OAuth callback URL.

**Default**: `http://localhost:3000/api/auth/callback`

**Required**: No

## Authentication

### `JWT_SECRET`
Secret key for JWT token signing.

**Required**: Yes (generate a random string)

**Example**: Use `openssl rand -base64 32` to generate

## OpenAI

### `OPENAI_API_KEY`
OpenAI API key for AI features.

**Required**: No (optional, but required for AI features)

**Note**: This is a BYO (Bring Your Own) key - users provide their own OpenAI API key

## Frontend

### `NEXT_PUBLIC_API_URL`
Public API URL for the frontend.

**Default**: `http://localhost:3001`

**Required**: No

### `WEB_PORT`
Port for the Next.js web server.

**Default**: `3000`

**Required**: No

## Project Storage

### `PROJECTS_DIR`
Directory where cloned repositories are stored.

**Default**: `./projects`

**Required**: No

## PostgreSQL (Docker)

### `POSTGRES_USER`
PostgreSQL username.

**Default**: `mosaic`

**Required**: No

### `POSTGRES_PASSWORD`
PostgreSQL password.

**Default**: `mosaic_dev_password`

**Required**: No (but should be changed in production)

### `POSTGRES_DB`
PostgreSQL database name.

**Default**: `mosaic_ai`

**Required**: No

### `POSTGRES_PORT`
PostgreSQL port.

**Default**: `5432`

**Required**: No

## Example .env File

```env
# Database
DATABASE_URL=postgresql://mosaic:password@localhost:5432/mosaic_ai

# API Server
PORT=3001
NODE_ENV=development

# GitHub OAuth
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
GITHUB_CALLBACK_URL=http://localhost:3000/api/auth/callback

# Authentication
JWT_SECRET=your_jwt_secret_here

# OpenAI
OPENAI_API_KEY=your_openai_api_key_here

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
WEB_PORT=3000

# Project Storage
PROJECTS_DIR=./projects
```

## Production Considerations

1. **Never commit `.env` files** - They contain sensitive credentials
2. **Use strong secrets** - Generate random strings for `JWT_SECRET`
3. **Use environment-specific values** - Different values for dev/staging/prod
4. **Secure database credentials** - Use strong passwords in production
5. **Restrict API keys** - Limit OpenAI API key usage and monitor costs

