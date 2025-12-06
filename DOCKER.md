# Docker Deployment Guide

This guide covers deploying Mosaic AI using Docker and docker-compose.

## Prerequisites

- Docker 20.10+
- docker-compose 2.0+
- At least 4GB RAM available
- Ports 3000, 3001, and 5432 available

## Quick Start

1. Clone the repository:

```bash
git clone https://github.com/your-org/mosaic-ai.git
cd mosaic-ai
```

2. Create `.env` file:

```bash
cp .env.example .env
# Edit .env with your configuration
```

3. Start all services:

```bash
docker-compose up -d
```

4. Run database migrations:

```bash
docker-compose exec api pnpm db:migrate
```

5. Access the application:

- Web UI: http://localhost:3000
- API: http://localhost:3001
- Database: localhost:5432

## Services

### Database (`db`)

PostgreSQL with pgvector extension.

**Port**: 5432

**Volume**: `postgres_data` (persistent)

**Health Check**: Automatic

### API (`api`)

Node.js backend API server.

**Port**: 3001

**Dependencies**: `db`

**Environment**: See ENV.md

### Web (`web`)

Next.js frontend.

**Port**: 3000

**Dependencies**: `api`

## Building Images

Build all images:

```bash
docker-compose build
```

Build specific service:

```bash
docker-compose build api
docker-compose build web
```

## Managing Services

### Start services

```bash
docker-compose up -d
```

### Stop services

```bash
docker-compose down
```

### View logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f api
docker-compose logs -f web
docker-compose logs -f db
```

### Restart service

```bash
docker-compose restart api
```

### Execute commands

```bash
# Run migrations
docker-compose exec api pnpm db:migrate

# Open shell in container
docker-compose exec api sh

# Access database
docker-compose exec db psql -U mosaic -d mosaic_ai
```

## Production Deployment

### 1. Update Environment Variables

Edit `.env` with production values:

```env
NODE_ENV=production
DATABASE_URL=postgresql://user:password@db:5432/mosaic_ai
GITHUB_CLIENT_ID=your_production_client_id
GITHUB_CLIENT_SECRET=your_production_client_secret
JWT_SECRET=your_production_jwt_secret
```

### 2. Use Production Dockerfiles

The Dockerfiles are already configured for production builds. Ensure:

- `NODE_ENV=production` is set
- Database credentials are secure
- Secrets are not hardcoded

### 3. Set Up Reverse Proxy

Use nginx or Traefik as a reverse proxy:

```nginx
server {
    listen 80;
    server_name mosaic-ai.example.com;

    location / {
        proxy_pass http://web:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /api {
        proxy_pass http://api:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### 4. Enable HTTPS

Use Let's Encrypt with certbot or your reverse proxy's SSL termination.

### 5. Backup Database

Set up regular backups:

```bash
# Backup
docker-compose exec db pg_dump -U mosaic mosaic_ai > backup.sql

# Restore
docker-compose exec -T db psql -U mosaic mosaic_ai < backup.sql
```

## Troubleshooting

### Database Connection Issues

Check database is running:

```bash
docker-compose ps db
```

Check logs:

```bash
docker-compose logs db
```

### API Not Starting

Check environment variables:

```bash
docker-compose exec api env | grep DATABASE_URL
```

Check logs:

```bash
docker-compose logs api
```

### Port Conflicts

If ports are already in use, update `docker-compose.yml`:

```yaml
ports:
  - '3002:3001'  # Change host port
```

### Volume Permissions

If you encounter permission issues:

```bash
sudo chown -R $USER:$USER ./projects
```

## Scaling

### Horizontal Scaling

For high availability, run multiple API instances behind a load balancer:

```yaml
api:
  deploy:
    replicas: 3
```

### Database Scaling

For production, consider:

- Using managed PostgreSQL (AWS RDS, Google Cloud SQL)
- Setting up read replicas
- Using connection pooling (PgBouncer)

## Monitoring

### Health Checks

All services include health checks:

```bash
# API health
curl http://localhost:3001/health

# Database health
docker-compose exec db pg_isready -U mosaic
```

### Resource Usage

Monitor resource usage:

```bash
docker stats
```

## Cleanup

Remove all containers and volumes:

```bash
docker-compose down -v
```

Remove images:

```bash
docker-compose down --rmi all
```

