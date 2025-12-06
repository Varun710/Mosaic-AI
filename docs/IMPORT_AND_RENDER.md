# How to Import and Render a Next.js App in Mosaic AI

This guide explains the complete flow of importing a GitHub repository and rendering it in the Mosaic AI editor.

## Overview

The process involves:

1. **Import Repository** - Clone a GitHub repo and create a project
2. **Analyze Project** - Discover routes and build element mapping
3. **Start Dev Server** - Run the Next.js dev server
4. **Render in Canvas** - Display the app in an iframe

## Step-by-Step Flow

### 1. Import Repository

**Frontend (`apps/web/src/app/page.tsx`):**

- User selects a repository from GitHub
- Clicks "Import" button
- Calls `POST /api/projects` with:
  ```json
  {
    "name": "my-nextjs-app",
    "repoUrl": "https://github.com/user/repo.git",
    "repoBranch": "main"
  }
  ```

**Backend (`apps/api/src/routes/projects.ts`):**

- Creates project record in database
- Clones repository to local filesystem (`PROJECTS_DIR/proj_xxx/`)
- Updates project status to `READY` or `ERROR`

### 2. Analyze Project (Optional but Recommended)

After importing, you should analyze the project to discover routes and build element mappings:

**API Call:**

```bash
POST /api/projects/:id/analyze
```

**What it does (`apps/api/src/services/project-analysis-service.ts`):**

- Scans `app/` directory (App Router) or `pages/` directory (Pages Router)
- Discovers all routes (e.g., `/`, `/dashboard`, `/settings`)
- Parses TSX/JSX files to build element mapping index
- Stores routes and elements in database

**Response:**

```json
{
  "success": true,
  "routes": [
    { "path": "/", "name": "Home", "entryComponent": "app/page.tsx" },
    { "path": "/dashboard", "name": "Dashboard", "entryComponent": "app/dashboard/page.tsx" }
  ],
  "elementsCount": 42
}
```

### 3. Start Dev Server

**Frontend (`apps/web/src/app/projects/[id]/page.tsx`):**

- User clicks "Start Dev Server" button
- Calls `POST /api/projects/:id/dev-server/start`

**Backend (`apps/api/src/services/dev-server-orchestrator.ts`):**

- Spawns child process: `npm run dev` (or `next dev`)
- Sets `PORT` environment variable
- Tracks process ID, port, and logs
- Updates project status to `DEV_SERVER_RUNNING`

**Response:**

```json
{
  "running": true,
  "port": 3000,
  "pid": 12345,
  "logs": ["..."]
}
```

### 4. Render in Canvas

**Frontend (`apps/web/src/components/canvas/canvas.tsx`):**

- Creates iframe pointing to `http://localhost:${port}${route}`
- Injects selection script into iframe
- Listens for element selection messages
- Renders overlay with bounding boxes

**Key Components:**

1. **Canvas Component:**

   ```tsx
   <Canvas projectId={projectId} devServerUrl="http://localhost:3000" route="/" />
   ```

2. **Iframe Setup:**
   - Sandbox: `allow-same-origin allow-scripts allow-forms allow-popups`
   - Source: `${devServerUrl}${route}`
   - On load: Injects element selection script

3. **Element Selection Script:**
   - Walks DOM tree
   - Finds elements with `data-mosaic-id` attributes
   - Sends `postMessage` to parent window on hover/click
   - Parent renders overlay with bounding box

## Complete Example Flow

```typescript
// 1. Import repository
const response = await api.post('/api/projects', {
  name: 'my-app',
  repoUrl: 'https://github.com/user/my-nextjs-app.git',
  repoBranch: 'main',
});
const projectId = response.project.id;

// 2. Analyze project (discover routes & elements)
await api.post(`/api/projects/${projectId}/analyze`);

// 3. Get routes
const routes = await api.get(`/api/projects/${projectId}/routes`);
// Returns: [{ path: '/', name: 'Home', ... }, ...]

// 4. Start dev server
const devServer = await api.post(`/api/projects/${projectId}/dev-server/start`);
// Returns: { running: true, port: 3000, ... }

// 5. Render in canvas (frontend automatically does this)
// Canvas iframe loads: http://localhost:3000/
// Element tree fetched: GET /api/projects/${projectId}/routes//elements
```

## Important Notes

### Dev Server Requirements

The target Next.js app must:

- Have `package.json` with `dev` script (e.g., `"dev": "next dev"`)
- Be compatible with the port specified in project settings
- Not conflict with other running dev servers

### Element ID Injection

Currently using **runtime injection**:

- Script injected into iframe on load
- Looks for elements matching element mappings
- Sets `data-mosaic-id` attributes dynamically

**Future enhancement:** Build-time plugin for better performance

### Route Discovery

The analyzer supports:

- **App Router** (`app/` directory) - Next.js 13+
- **Pages Router** (`pages/` directory) - Legacy Next.js

Routes are discovered by:

- Finding `page.tsx` files (App Router)
- Finding `.tsx/.jsx` files in `pages/` (Pages Router)
- Building route paths from directory structure

### Troubleshooting

**Dev server won't start:**

- Check project status in database
- Verify `devCommand` is correct (default: `npm run dev`)
- Check if port is already in use
- Review dev server logs

**Elements not selectable:**

- Ensure project has been analyzed (`POST /analyze`)
- Check if element tree is populated (`GET /routes/:route/elements`)
- Verify iframe can communicate (check browser console)

**Routes not discovered:**

- Ensure project uses App Router or Pages Router
- Check that route files exist
- Verify project analysis completed successfully

## API Endpoints Reference

| Endpoint                                   | Method | Purpose                           |
| ------------------------------------------ | ------ | --------------------------------- |
| `/api/projects`                            | POST   | Create/import project             |
| `/api/projects/:id/analyze`                | POST   | Analyze project (discover routes) |
| `/api/projects/:id/routes`                 | GET    | Get discovered routes             |
| `/api/projects/:id/routes/:route/elements` | GET    | Get element tree for route        |
| `/api/projects/:id/dev-server/start`       | POST   | Start dev server                  |
| `/api/projects/:id/dev-server/stop`        | POST   | Stop dev server                   |
| `/api/projects/:id/dev-server/status`      | GET    | Get dev server status             |
