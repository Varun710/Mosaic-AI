# Mosaic AI – System & Service Design (WHAT, not HOW)

## 0. High-Level Concept

Mosaic is a **visual editor that sits on top of a live Next.js + Tailwind app** and lets non-technical users:

- Select elements on a rendered page.
- Inspect and tweak visuals (text, spacing, colors, layout).
- Move/reorder elements.
- Stage and publish changes via GitHub PRs.

Everything is done **against the real repo**, using **AST-based transforms** and **Git operations**, similar in spirit to tools like Onlook (Figma-like visual editing for live React apps with direct code integration).

This document describes **what services, modules, and flows** are needed to enable that.

---

## 1. Core Domain Model

Define these core entities and their responsibilities:

1. **User**
   - Identified via GitHub OAuth.
   - Has `id`, `githubId`, `username`, `email`.
   - May own or have access to multiple Projects.

2. **Project**
   - Represents a connected Next.js + Tailwind + shadcn repo.
   - Fields:
     - `id`, `name`, `repoUrl`, `repoBranch`, `status`, `createdAt`.
     - `devCommand`, `devPort`.

   - Maintains:
     - Local clone path.
     - Current dev-server / runtime status.
     - Associated GitHub metadata (default branch, default PR base).

3. **DevServerSession**
   - Represents a running dev server for a Project.
   - Contains:
     - `projectId`, `port`, `pid`, `status`, `logs`.

   - One active session per project (v0 constraint).

4. **Element**
   - Logical representation of a selectable UI node in the live app.
   - Identified by `elementId` (e.g., `mosaic_abc123`).
   - Linked to:
     - Source file path (`filePath`).
     - Precise location in AST (type of node, start/end).
     - Optional hierarchy info (parentId, index, childrenIds).

   - At runtime:
     - Exposed in DOM via attributes (e.g., `data-mosaic-id`) for hit-testing.

5. **Page / Route**
   - Represents a specific route within a Next.js app that can be edited.
   - Includes:
     - Human-readable name (`/dashboard`, `/settings`).
     - Entry component / file mapping.
     - List of top-level Elements.

6. **Change / Patch**
   - Abstract representation of a minimal code change.
   - Types:
     - `StyleChange` (Tailwind class additions/removals).
     - `LayoutChange` (flex/grid, parent container adjustments).
     - `MoveChange` (reorder/wrap/move element).
     - `TextChange` (copy updates).

   - Contains:
     - `projectId`, `filePath`, `patch` (unified diff), `elementId`.
     - `status` (`STAGED`, `APPLIED`, `DISCARDED`).

7. **ChangeSet**
   - Collection of related Changes forming a coherent edit session.
   - Mapped to:
     - A Git commit and/or branch (e.g., `mosaic-changes-<timestamp>`).

   - Tracks:
     - Title, description, author (`userId`), timestamps.

8. **Task / Job**
   - Long-running operations (clone repo, analyze project, run AI style-edit).
   - Holds:
     - `type`, `status`, `progress`, `log`, `result`.

9. **GitBranch / PullRequest**
   - Metadata around the branch and PR created from a ChangeSet.
   - Fields:
     - `branchName`, `baseBranch`, `prNumber`, `prUrl`, `status`.

---

## 2. Frontend Application (Next.js app)

The frontend is the **Figma-like editor UI**. It needs several distinct layers and services.

### 2.1 Application Shell

**What’s needed:**

- **Project Switcher & Header**
  - Dropdown to switch between Projects.
  - Buttons:
    - “Save Changes” / “Publish”.
    - “Changes” popover (files + diffs summary).

  - Dev server status indicator (running/stopped/error).

- **Three-pane Layout**
  - **Left panel – Pages & Layers**
    - List of routes/pages in the connected app.
    - Per-page **Layers panel** mirroring DOM/React tree (like Lemon/Onlook).

  - **Center – Canvas**
    - Live rendered iframe / viewport that shows the running Next.js route.
    - Zoom & viewport controls (100%, fit, etc.).

  - **Right panel – Inspector**
    - Figma-like inspector for:
      - Position & layout.
      - Appearance (opacity, shadows, radii).
      - Typography, colors, spacing, etc.

    - AI assistant sections (e.g., “Improve styles”, “Explain component”).

### 2.2 Auth & Project Management UI

**What’s needed:**

- **GitHub OAuth flow**
  - “Sign in via GitHub” screen.
  - Token storage & user state.

- **Project List**
  - Table of existing Projects: name, repo URL, status, last edited.
  - “Import GitHub repository” screen similar to the Lemon screenshot:
    - Dropdown of GitHub account/organization.
    - Searchable list of repos with “Import” button per row.

- **New Project Wizard**
  - Steps:
    - Select repo from GitHub.
    - Choose branch (`main` by default).
    - Configure dev command & port (pre-filled suggestions for Next.js).
    - Confirm & “Create Project”.

### 2.3 Canvas & Runtime Integration

**What’s needed:**

1. **Page / Route Selector**
   - Dropdown listing discovered routes (for now: manual config or simple route list).
   - When a route is selected:
     - Reloads the Canvas iframe with that URL.

2. **Canvas Iframe**
   - Iframe element pointing to the dev server URL (e.g., `http://localhost:PORT/route`).
   - Must support:
     - Overlay bounding boxes for hovered/selected elements.
     - Communication channel between parent editor and iframe.

3. **Selection & Hover Overlay**
   - Overlay layer rendered on top of the iframe.
   - Responsibilities:
     - Show blue bounding box and resize handles around selected element (matching look from inspiration).
     - Show tooltip with component name / file.
     - Show alignment guides when moving elements (later versions).

4. **Inspector Data Fetching**
   - When an element is selected:
     - Fetch its metadata from backend (classes, computed tokens, layout context).
     - Populate inspector fields.

   - Maintain separate state stores for:
     - Selection (`selectedElementId`, `selectedRoute`).
     - Inspector values (typography/color/spacing/layout).

5. **Live Refresh on Code Changes**
   - Detect when dev server rebuilds.
   - Re-sync element mapping (IDs) and re-highlight the currently selected element.

### 2.4 Element Mapping & Layers Panel

**What’s needed:**

1. **Element Tree Representation**
   - Left “Layers” panel shows hierarchical tree of elements for current route.
   - Each item:
     - Label: component name (e.g., `HeroPanel`, `Button`).
     - Icon: type (text, container, button, image).

   - Clicking in tree:
     - Selects element in Canvas.

   - Clicking in canvas:
     - Focuses corresponding node in tree.

2. **Search & Filters**
   - Quick search by text content or component name.
   - Filter to “text-only” elements, buttons, etc.

3. **Synchronisation Mechanism**
   - On route load:
     - Request element tree from backend (per route).

   - On code change:
     - Refresh tree.

### 2.5 Inspector Panels

**What’s needed (fields, not implementation):**

1. **Text / Content**
   - Text field for copy editing.
   - Style:
     - Font family, style, weight, size, line-height, letter spacing.
     - Text alignment, decoration.

2. **Layout**
   - Position & dimensions:
     - Not pixel-perfect Figma-level (for v0), but show:
       - Width/height (auto vs fixed).
       - Flex direction, alignment, gap.
       - Grid columns, row/column spans.

   - Controls to:
     - Switch flex direction.
     - Adjust gap values from Tailwind scale.
     - Toggle wrapping.

3. **Spacing**
   - Margin / padding controls mapped to Tailwind spacing scale.
   - Visual shorthand (like Figma’s margin/padding editor).

4. **Appearance**
   - Border radius, border width, shadows.
   - Background color and text color.
   - Opacity.

5. **AI Actions**
   - Input box for natural-language style edit (e.g., “make more prominent but accessible”).
   - Buttons:
     - “Apply AI Styling”.
     - “Explain this component”.

### 2.6 Change Management UI

Inspired by Lemon’s “Changes” panel screenshot:

**What’s needed:**

1. **Top-bar “Changes” Button**
   - Shows a badge with number of changed files.
   - Clicking opens a dropdown/panel.

2. **Changes Panel**
   - List of modified files:
     - Each entry: file path, status, diff summary (`+x -y`).
     - Checkbox per file (include/exclude).

   - Per-file actions:
     - Expand to show inline diff snippet.
     - “Discard selected changes” button.

   - Visual indicator:
     - Whether change came from AI or manual manipulations.

3. **Publish Flow UI**
   - “Publish” button opens dialog:
     - Title (PR title).
     - Description (PR body).
     - Target branch (base).

   - Display:
     - Branch name that will be created.
     - Summary of changed files.

4. **Status Reporting**
   - After publish:
     - Show PR link & status (open/merged/closed).

   - Ability to open same changeset later and see that it’s already in a PR.

---

## 3. Backend Services (Fastify API)

The backend orchestrates cloning, dev server control, AST operations, AI, and Git.

### 3.1 Auth Service

**Responsibilities:**

- Handle GitHub OAuth via `/auth/github` & `/auth/github/callback`.
- Store user records in `users` table (Drizzle schema).
- Issue JWT tokens and validate for all protected routes.
- Endpoint `/auth/me` to return current user.

### 3.2 Project Service

**Responsibilities:**

- CRUD operations for `Project`:
  - `POST /projects`
  - `GET /projects`
  - `GET /projects/:id`
  - `DELETE /projects/:id`

- Ensure when a project is created:
  - Repo is cloned to a local directory.
  - Default branch & remote info are recorded.

- Maintain project `status`:
  - `READY`, `CLONING`, `ERROR`, etc.

- Provide:
  - Derived metadata for UI:
    - List of routes/pages (simple implementation first).
    - Link to most recently used route.

### 3.3 Dev Server Orchestration Service

**Responsibilities:**

- Start dev server for a project:
  - `POST /projects/:id/dev-server/start`

- Stop dev server:
  - `POST /projects/:id/dev-server/stop`

- Provide server status:
  - `GET /projects/:id/dev-server/status`

- Track active `DevServerSession` per project:
  - Process ID, port, logs, health.

This service guarantees that the Canvas iframe always points to a running server for the selected Project.

### 3.4 Code & AST Service

This is the core logic that enables code-aware editing (similar to how Onlook uses AST to manipulate React components and map them to UI elements).

**Sub-services:**

#### 3.4.1 Project Analysis Service

- Scans project to:
  - Identify candidate components and routes.
  - Inject or confirm presence of `elementId` attributes / wrappers.

- Builds a **mapping index**:
  - `elementId → { filePath, astNodePath, componentName, parentElementId, index }`.

- Exposes endpoints for editor:
  - `GET /projects/:id/routes` – list of available routes.
  - `GET /projects/:id/routes/:route/elements` – hierarchical tree of Elements.

#### 3.4.2 DOM–Source Mapping Service

- Defines the **contract** between rendered DOM & AST:
  - Each Element in React/JSX must render with a unique `elementId`.
  - During analysis, Element IDs get embedded as attributes or wrappers.

- At runtime:
  - Editor reads `data-mosaic-id` from DOM nodes.
  - Backend uses mapping index to resolve to file & AST location.

#### 3.4.3 Style Edit Service

Exposed via:

- `POST /ast/style-edit`

Responsibilities:

- Accept a payload with:
  - `projectId`, `elementId`, `changes` (add/remove Tailwind classes etc.).

- Use mapping index to locate AST node for `elementId`.
- Apply minimal modifications to:
  - `className` props.
  - Potential design tokens variables if necessary.

- Produce:
  - `patch` (unified diff).
  - `filePath`.

- Record new Change in database (optional for history).

#### 3.4.4 Layout Edit Service

Exposed via:

- `POST /ast/layout-edit`

Responsibilities:

- Handle container-level operations:
  - Changing flex direction.
  - Adding/removing `flex`, `grid`, `gap-*`, `justify-*`, `items-*`.

- Accept `layoutChanges` object with:
  - `modifyParent` (container adjustments).
  - Optional wrapping (wrap selected children in container).

- Produce patch and file path.

#### 3.4.5 Move Element Service

Exposed via:

- `POST /ast/move-element`

Responsibilities:

- Accept:
  - `projectId`, `elementId`, `targetIndex`, `targetParentId`.

- Update AST:
  - Reorder nodes within same parent.
  - Move node to different parent container.

- Validate:
  - Ensure target parent is compatible with child type.

- Output patch and file path.

### 3.5 AI Service

Inspired by tools that use AI to directly manipulate Tailwind classes or explain components.

Endpoints:

1. **Style Edit via AI**
   - `POST /ai/style-edit`
   - Inputs:
     - `projectId`, `elementId`, `intent`, `userId`.

   - Responsibilities:
     - Fetch context:
       - Current JSX snippet.
       - Current Tailwind classes.
       - Design tokens (if any).

     - Call LLM provider (OpenAI with user’s key).
     - Interpret response into `addClasses`/`removeClasses`.
     - Delegate to Style Edit Service to apply.

2. **Explain Component**
   - `POST /ai/explain`
   - Inputs:
     - `projectId`, `elementId`, `userId`.

   - Responsibilities:
     - Provide explanation of:
       - Component purpose.
       - Key props & styling.
       - How it fits in layout.

   - Returns textual explanation for display in UI.

3. **Optional**: PR Summary / Change Description
   - In future, generate human-readable PR descriptions from ChangeSet.

### 3.6 Git Service

Handles all interactions with the local git repo and GitHub remote.

Endpoints (you already defined most):

1. **Status & Diff**
   - `GET /projects/:id/git/status` – list of modified files, index/working status.
   - `GET /projects/:id/git/diff?file=...` – unified diff for a file or entire repo.

2. **Branch Management**
   - `POST /projects/:id/git/branch`
     - Create branch for Mosaic changes.

3. **Commit**
   - `POST /projects/:id/git/commit`
     - Accepts `message`, `files` (subset of changed files).
     - Commits only those files.

4. **PR Creation**
   - `POST /projects/:id/git/pr`
     - Takes PR title/body, `branch`, `base`.
     - Uses GitHub API to create PR.
     - Returns PR metadata: URL, number, title.

5. **Integration with Changes**
   - Git Service must:
     - Tie each commit to a ChangeSet.
     - Let frontend know which files still have uncommitted changes.

---

## 4. Cross-Cutting Concerns

### 4.1 Permissions & Safety

**What’s needed:**

- Ensure users only see Projects they own or collaborate on.
- Provide configuration to limit what directories/files can be edited (e.g., `apps/web/src`).
- Optionally restrict operations:
  - No non-UI file edits (e.g., server routes, DB configs).

- Rate-limiting and audit logs for AI calls per user.

### 4.2 Configuration & Environment

**What’s needed:**

- Support environment variables for:
  - Database URL.
  - GitHub OAuth credentials.
  - JWT secret.
  - OpenAI API key.

- Project-level configuration file:
  - Directories to analyze.
  - Route discovery strategy.
  - Tailwind config path.

### 4.3 Observability

**What’s needed:**

- Logs for:
  - Dev server lifecycle.
  - AST operations (success/failure).
  - Git operations.
  - AI calls (latency, errors).

- Internal “Task” view:
  - For debugging long-running actions.

---

## 5. End-to-End Flows

Now, “WHAT happens” in the main flows.

### 5.1 Import & Setup Flow

1. User logs in via GitHub.
2. User opens “Import GitHub repository” page.
3. Frontend fetches repos from GitHub (via backend).
4. User clicks “Import” on a repo.
5. Backend:
   - Creates Project record.
   - Clones repo.
   - Records branch, dev command, port.
   - Analyzes project to build element mapping index.

6. Frontend updates Projects list; user can now open the Project.

### 5.2 Start Editing a Page

1. User selects Project.
2. Frontend calls:
   - `GET /projects/:id` for project details.
   - `POST /projects/:id/dev-server/start` if not running.

3. Frontend fetches routes for project:
   - `GET /projects/:id/routes`.

4. User selects a route (`/dashboard`).
5. Canvas iframe loads `http://localhost:<port>/dashboard`.
6. Frontend requests element tree:
   - `GET /projects/:id/routes/:route/elements`.

7. Layers panel and mapping overlay are populated.

### 5.3 Select an Element

1. User clicks an element in the canvas.
2. Runtime script (in the iframe) identifies closest node with `data-mosaic-id` and sends `elementId` to host editor.
3. Frontend sets `selectedElementId`.
4. Frontend calls backend for inspector metadata:
   - Could be part of the element tree or separate detail endpoint.

5. Inspector panel displays current:
   - Typography, colors, spacing, layout.

### 5.4 Style Change (Manual)

1. User tweaks a property in inspector (e.g., font weight from Medium → Bold).
2. Frontend computes desired change configuration:
   - `addClasses`, `removeClasses`.

3. Frontend calls:
   - `POST /ast/style-edit` with `projectId`, `elementId`, `changes`.

4. Backend:
   - Applies AST transform.
   - Returns patch & file path.
   - Project’s git status now has modified file.

5. Frontend:
   - Requests updated dev server content (reload/refresh).
   - Updates “Changes” badge count.
   - Optional: updates element metadata in inspector.

### 5.5 Style Change (AI)

1. User enters natural-language intent (e.g., “make this card pop more but keep contrast AA”).
2. Frontend calls:
   - `POST /ai/style-edit`.

3. Backend:
   - Uses AI to propose class modifications.
   - Applies via Style Edit Service.
   - Returns patch.

4. Visualization & git status update as in manual flow.

### 5.6 Move/Reorder Element

1. User drags an element in layers panel or canvas.
2. Frontend interprets drop as:
   - `targetParentId`, `targetIndex`.

3. Frontend calls:
   - `POST /ast/move-element`.

4. Backend:
   - Updates AST structure.
   - Returns patch & file path.

5. Frontend:
   - Refreshes element tree.
   - Reloads canvas (hot reload).
   - Updates “Changes” panel.

### 5.7 Publish Changes (PR Flow)

1. User opens “Changes” panel.
2. Frontend:
   - Calls `GET /projects/:id/git/status`.
   - For each file, fetch `GET /projects/:id/git/diff?file=...`.

3. User selects subset of files and clicks “Publish”.
4. Publish dialog collects:
   - PR title & description.

5. Frontend:
   - Calls `POST /projects/:id/git/branch` to create branch.
   - Calls `POST /projects/:id/git/commit` with selected files & message.
   - Calls `POST /projects/:id/git/pr` with title, description, branch, base.

6. Backend:
   - Creates PR with GitHub API.

7. Frontend:
   - Displays PR URL.
   - Clears local ChangeSet state (or marks as “Published”).

---

## 6. v0 Scope Checklist

To keep v0 tight, here’s an explicit list of **what** needs to exist:

- ✅ User auth via GitHub & JWT.
- ✅ Project import & local clone (Next.js + Tailwind only).
- ✅ Dev server start/stop/status per project.
- ✅ Route list endpoint & simple route selector.
- ✅ Element mapping index and element tree per route.
- ✅ Canvas iframe with click → `elementId` mapping.
- ✅ Inspector showing:
  - Text content.
  - Tailwind-based typography, colors, spacing, layout summary.

- ✅ Style edit endpoint (`/ast/style-edit`) for Tailwind classes.
- ✅ Move/reorder endpoint (`/ast/move-element`) for siblings.
- ✅ Basic layout tweak endpoint (`/ast/layout-edit`) for flex direction & gaps.
- ✅ AI style edit endpoint (`/ai/style-edit`) using OpenAI (BYO key).
- ✅ AI explain endpoint (`/ai/explain`).
- ✅ Git status & diff endpoints.
- ✅ Branch, commit, PR creation endpoints.
- ✅ “Changes” panel in UI mirroring Lemon/Onlook style.
- ✅ Publish dialog with PR link.

Everything else (responsive previews, design tokens UI, permission granularity, multi-framework support) can be considered beyond v0.
