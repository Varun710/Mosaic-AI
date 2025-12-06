# Mosaic AI

**Figma-like AI IDE for Micro UI Changes**

Mosaic AI is a self-hosted, open-source visual editor that enables designers and PMs to make micro UI changes to Next.js + Tailwind apps directly, without touching an IDE. Changes are automatically converted to code diffs and GitHub PRs.

## 🚀 Features

- **Visual Selection & Inspection** - Click elements in the live UI to select them with a familiar blue bounding box
- **Style Editing** - Modify typography, colors, spacing, and layout via controls or natural language
- **Element Movement** - Drag and reorder elements within pages
- **Git Integration** - View changes, commit, and create GitHub PRs with one click
- **AI-Powered** - Uses OpenAI (BYO key) to understand intent and generate minimal code changes
- **Self-Hosted** - Run on your own infrastructure with Docker
- **GitHub OAuth** - Secure authentication via GitHub

## 🛠 Tech Stack

### Frontend
- **Next.js 14+** (App Router) - React framework with server-side rendering
- **React 18+** - UI library
- **TypeScript** - Type-safe development
- **Tailwind CSS** - Utility-first CSS framework
- **shadcn/ui** - High-quality React components built on Radix UI
- **TanStack Query** - Data fetching and caching
- **Zustand** - Lightweight state management

### Backend
- **Node.js** - JavaScript runtime
- **Fastify** - Fast and low overhead web framework
- **TypeScript** - Type-safe development
- **Drizzle ORM** - TypeScript ORM for PostgreSQL (migrated from Prisma)
- **Neon Serverless Postgres** - Serverless PostgreSQL database
- **simple-git** - Git operations
- **OpenAI API** - AI/LLM integration (BYO key)

### Code Engine
- **ts-morph** - TypeScript AST manipulation
- **DOM-to-code mapping** - Maps UI elements to source code

### Infrastructure
- **Docker** - Containerization
- **docker-compose** - Multi-container orchestration
- **pnpm** - Fast, disk space efficient package manager
- **Monorepo** - pnpm workspace for code organization

## 📋 Recent Changes

### Migration to Drizzle ORM
We've successfully migrated from Prisma ORM to Drizzle ORM for better TypeScript integration and performance:

- ✅ Replaced Prisma schema with Drizzle schema definitions
- ✅ Updated all database queries to use Drizzle's fluent API
- ✅ Created custom migration script for Neon serverless Postgres compatibility
- ✅ Maintained backward compatibility shim for gradual migration
- ✅ Removed Prisma dependencies and files

### Database Schema
The application uses the following main tables:
- **users** - GitHub OAuth user information
- **projects** - Connected GitHub repositories
- **tasks** - AI operations and change history

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and pnpm 8+
- Docker and docker-compose (optional, for containerized deployment)
- PostgreSQL database (or use Neon serverless Postgres)
- GitHub OAuth App credentials
- OpenAI API key (optional, for AI features)

### Installation

1. **Clone the repository:**

```bash
git clone https://github.com/your-org/mosaic-ai.git
cd mosaic-ai
```

2. **Install dependencies:**

```bash
pnpm install
```

3. **Set up environment variables:**

Create `.env` files in both `apps/api` and `apps/web` directories. See [ENV.md](./ENV.md) for detailed configuration.

Key variables:
- `DATABASE_URL` - PostgreSQL connection string (e.g., Neon serverless Postgres)
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` - GitHub OAuth credentials
- `OPENAI_API_KEY` - OpenAI API key (BYO)
- `JWT_SECRET` - Secret for JWT tokens
- `NEXT_PUBLIC_API_URL` - Backend API URL (e.g., `http://localhost:3001/api`)

4. **Set up the database:**

```bash
cd apps/api

# Generate migration files
pnpm db:generate

# Run migrations
pnpm db:migrate
```

5. **Start the development servers:**

```bash
# From root directory - starts both frontend and backend
pnpm dev

# Or run individually:

# Terminal 1: Start API
cd apps/api
pnpm dev

# Terminal 2: Start Web
cd apps/web
pnpm dev
```

6. **Open the application:**

Navigate to http://localhost:3000

## 📁 Project Structure

```
mosaic-ai/
├── apps/
│   ├── web/              # Next.js frontend
│   │   ├── src/
│   │   │   ├── app/      # Next.js App Router pages
│   │   │   ├── components/  # React components (shadcn/ui)
│   │   │   └── lib/      # Utilities and API client
│   │   └── package.json
│   └── api/              # Fastify backend
│       ├── src/
│       │   ├── db/       # Drizzle ORM schema and migrations
│       │   ├── routes/   # API route handlers
│       │   ├── services/ # Business logic
│       │   └── lib/      # Utilities (JWT, logger, etc.)
│       ├── drizzle/      # Generated migration files
│       └── package.json
├── packages/
│   ├── ast/              # AST transformation utilities
│   └── shared/           # Shared types and utilities
├── docker-compose.yml    # Docker orchestration
└── package.json          # Root workspace config
```

## 🔧 Development

### Monorepo Commands

Run from the root directory:

```bash
# Install all dependencies
pnpm install

# Run dev servers for all apps
pnpm dev

# Build all packages
pnpm build

# Type check all packages
pnpm type-check

# Lint all packages
pnpm lint
```

### API Development

```bash
cd apps/api

# Start dev server with hot reload
pnpm dev

# Database commands
pnpm db:generate    # Generate migration files from schema
pnpm db:migrate     # Run migrations
pnpm db:push        # Push schema changes directly (dev only)
pnpm db:studio      # Open Drizzle Studio (database GUI)

# Type checking
pnpm type-check

# Linting
pnpm lint
```

### Frontend Development

```bash
cd apps/web

# Start Next.js dev server
pnpm dev

# Build for production
pnpm build

# Start production server
pnpm start

# Type checking
pnpm type-check

# Linting
pnpm lint
```

## 🐳 Docker Deployment

See [DOCKER.md](./DOCKER.md) for detailed Docker deployment instructions.

Quick start with Docker:

```bash
docker-compose up
```

## 📚 API Documentation

See [API.md](./API.md) for detailed API endpoint documentation.

### Key Endpoints

- `GET /api/auth/github` - Initiate GitHub OAuth
- `GET /api/auth/github/callback` - OAuth callback handler
- `GET /api/auth/me` - Get current authenticated user
- `GET /api/github/repositories` - List user's GitHub repositories
- `POST /api/projects` - Create/import a project
- `GET /api/projects` - List user's projects
- `GET /api/projects/:id` - Get project details
- `POST /api/projects/:id/dev-server/start` - Start dev server
- `POST /api/projects/:id/dev-server/stop` - Stop dev server
- `POST /api/ai/style-edit` - Apply style changes via AI
- `POST /api/git/commit` - Commit changes
- `POST /api/git/pr` - Create GitHub PR

## 🔐 Authentication

The application uses GitHub OAuth for authentication:

1. Users click "Connect with GitHub"
2. Redirected to GitHub for authorization
3. GitHub redirects back with authorization code
4. Backend exchanges code for access token
5. User information is stored in database
6. JWT token is generated and stored in browser

## 🗄️ Database

### Migration from Prisma to Drizzle

We've migrated from Prisma ORM to Drizzle ORM for:

- **Better TypeScript integration** - Drizzle is built with TypeScript-first design
- **Performance** - Lighter weight and faster queries
- **Flexibility** - More control over SQL generation
- **Neon compatibility** - Better support for serverless Postgres

### Schema Management

```bash
# After modifying src/db/schema.ts
cd apps/api
pnpm db:generate  # Generate migration SQL files
pnpm db:migrate   # Apply migrations to database
```

## 🧪 Testing

```bash
# Run tests (when implemented)
pnpm test

# Type check
pnpm type-check
```

## 📝 Environment Variables

See [ENV.md](./ENV.md) for comprehensive environment variable documentation.

### Required Variables

**API (`apps/api/.env`):**
- `DATABASE_URL` - PostgreSQL connection string
- `GITHUB_CLIENT_ID` - GitHub OAuth app client ID
- `GITHUB_CLIENT_SECRET` - GitHub OAuth app client secret
- `JWT_SECRET` - Secret for signing JWT tokens
- `OPENAI_API_KEY` - OpenAI API key (for AI features)

**Web (`apps/web/.env.local`):**
- `NEXT_PUBLIC_API_URL` - Backend API URL (e.g., `http://localhost:3001/api`)

## 🤝 Contributing

Contributions are welcome! Please read our contributing guidelines and code of conduct.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🆘 Support

- GitHub Issues: https://github.com/your-org/mosaic-ai/issues
- Documentation: https://github.com/your-org/mosaic-ai/docs

## 🙏 Acknowledgments

- Built with [Next.js](https://nextjs.org/)
- UI components from [shadcn/ui](https://ui.shadcn.com/)
- Database powered by [Drizzle ORM](https://orm.drizzle.team/)
- Hosted on [Neon](https://neon.tech/) serverless Postgres
