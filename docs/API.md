# API Documentation

Mosaic AI REST API documentation.

**Base URL**: `http://localhost:3001/api`

## Authentication

Most endpoints require authentication via GitHub OAuth. Include the JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

## Endpoints

### Health Check

#### `GET /health`

Check API health status.

**Response**:
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

---

### Authentication

#### `GET /auth/github`

Initiate GitHub OAuth flow.

**Response**: Redirects to GitHub OAuth page

#### `GET /auth/github/callback`

GitHub OAuth callback.

**Query Parameters**:
- `code` (string, required) - Authorization code from GitHub

**Response**:
```json
{
  "user": {
    "id": "user_123",
    "githubId": "12345",
    "username": "username"
  },
  "token": "jwt_token_here"
}
```

#### `GET /auth/me`

Get current authenticated user.

**Response**:
```json
{
  "user": {
    "id": "user_123",
    "username": "username",
    "email": "user@example.com"
  }
}
```

---

### Projects

#### `GET /projects`

List all projects.

**Response**:
```json
{
  "projects": [
    {
      "id": "proj_123",
      "name": "My Project",
      "repoUrl": "https://github.com/user/repo",
      "repoBranch": "main",
      "status": "READY",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

#### `GET /projects/:id`

Get project by ID.

**Response**:
```json
{
  "project": {
    "id": "proj_123",
    "name": "My Project",
    "repoUrl": "https://github.com/user/repo",
    "repoBranch": "main",
    "status": "READY",
    "devCommand": "npm run dev",
    "devPort": 3000
  }
}
```

#### `POST /projects`

Create/connect a new project.

**Request Body**:
```json
{
  "name": "My Project",
  "repoUrl": "https://github.com/user/repo.git",
  "repoBranch": "main",
  "devCommand": "npm run dev",
  "devPort": 3000,
  "userId": "user_123"
}
```

**Response**:
```json
{
  "project": {
    "id": "proj_123",
    "name": "My Project",
    "status": "READY"
  }
}
```

#### `DELETE /projects/:id`

Delete a project.

**Response**: `204 No Content`

---

### Dev Server

#### `POST /projects/:id/dev-server/start`

Start the dev server for a project.

**Response**:
```json
{
  "running": true,
  "port": 3000,
  "pid": 12345,
  "logs": ["Server started..."]
}
```

#### `POST /projects/:id/dev-server/stop`

Stop the dev server.

**Response**:
```json
{
  "success": true
}
```

#### `GET /projects/:id/dev-server/status`

Get dev server status.

**Response**:
```json
{
  "running": true,
  "port": 3000,
  "pid": 12345,
  "logs": ["Server running..."]
}
```

---

### Git Operations

#### `GET /projects/:id/git/status`

Get git status.

**Response**:
```json
{
  "current": "main",
  "branch": "main",
  "files": [
    {
      "path": "src/components/Button.tsx",
      "index": "M",
      "working_dir": "M"
    }
  ]
}
```

#### `GET /projects/:id/git/diff`

Get git diff.

**Query Parameters**:
- `file` (string, optional) - Specific file path

**Response**:
```json
{
  "diff": "--- a/file.tsx\n+++ b/file.tsx\n..."
}
```

#### `POST /projects/:id/git/commit`

Commit changes.

**Request Body**:
```json
{
  "message": "Update button styles",
  "files": ["src/components/Button.tsx"]
}
```

**Response**:
```json
{
  "success": true,
  "message": "Update button styles"
}
```

#### `POST /projects/:id/git/branch`

Create a new branch.

**Request Body**:
```json
{
  "name": "mosaic-changes-123"
}
```

**Response**:
```json
{
  "success": true,
  "branch": "mosaic-changes-123"
}
```

#### `POST /projects/:id/git/pr`

Create a GitHub PR.

**Request Body**:
```json
{
  "title": "Update button styles",
  "body": "Updated button styles via Mosaic AI",
  "branch": "mosaic-changes-123",
  "base": "main"
}
```

**Response**:
```json
{
  "success": true,
  "pr": {
    "url": "https://github.com/user/repo/pull/123",
    "number": 123,
    "title": "Update button styles"
  }
}
```

---

### AST Operations

#### `POST /ast/style-edit`

Apply style changes to a JSX element.

**Request Body**:
```json
{
  "projectId": "proj_123",
  "elementId": "mosaic_abc123",
  "changes": {
    "addClasses": ["font-bold", "text-blue-500"],
    "removeClasses": ["font-medium"]
  }
}
```

**Response**:
```json
{
  "success": true,
  "patch": "--- a/file.tsx\n+++ b/file.tsx\n...",
  "filePath": "src/components/Button.tsx"
}
```

#### `POST /ast/move-element`

Move/reorder an element.

**Request Body**:
```json
{
  "projectId": "proj_123",
  "elementId": "mosaic_abc123",
  "targetIndex": 2,
  "targetParentId": "mosaic_def456"
}
```

**Response**:
```json
{
  "success": true,
  "patch": "--- a/file.tsx\n+++ b/file.tsx\n...",
  "filePath": "src/components/List.tsx"
}
```

#### `POST /ast/layout-edit`

Apply layout changes.

**Request Body**:
```json
{
  "projectId": "proj_123",
  "elementId": "mosaic_abc123",
  "layoutChanges": {
    "modifyParent": {
      "addClasses": ["flex", "gap-4"],
      "removeClasses": ["grid"]
    }
  }
}
```

**Response**:
```json
{
  "success": true,
  "patch": "--- a/file.tsx\n+++ b/file.tsx\n...",
  "filePath": "src/components/Container.tsx"
}
```

---

### AI Operations

#### `POST /ai/style-edit`

AI-powered style edit.

**Request Body**:
```json
{
  "projectId": "proj_123",
  "elementId": "mosaic_abc123",
  "intent": "make this button more prominent",
  "userId": "user_123"
}
```

**Response**:
```json
{
  "success": true,
  "patch": "--- a/file.tsx\n+++ b/file.tsx\n..."
}
```

#### `POST /ai/explain`

Explain a UI component.

**Request Body**:
```json
{
  "projectId": "proj_123",
  "elementId": "mosaic_abc123",
  "userId": "user_123"
}
```

**Response**:
```json
{
  "explanation": "This is a button component with Tailwind classes..."
}
```

---

## Error Responses

All errors follow this format:

```json
{
  "error": {
    "message": "Error message",
    "code": "ERROR_CODE"
  }
}
```

### Status Codes

- `200` - Success
- `201` - Created
- `204` - No Content
- `400` - Bad Request
- `401` - Unauthorized
- `404` - Not Found
- `500` - Internal Server Error

