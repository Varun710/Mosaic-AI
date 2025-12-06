## 1. Core constraints (what the stack must support)

- Target projects: **Next.js + Tailwind** apps (like Onlook’s focus on React/Next + Tailwind)
- Self-hostable, OSS: simple Docker/docker-compose story, not tied to Vercel/SaaS. Examples: other OSS AI apps use Postgres + pgvector + Bun/Node and ship manual setup docs.
- Live preview of the **real app** (dev server), not static build.
- Precise code edits via **AST transforms** (reordering JSX, tweaking Tailwind classes). AST-based code tools are standard for linters, compilers, and transformers.
- AI/LLM integration using user-provided **OpenAI API key**.

With that in mind:

---

## 2. Frontend (the “Figma-like” UI)

**Framework:**

- **Next.js 14+ (App Router) + React + TypeScript**

  - Pairs nicely with the audience (frontend/web teams), is widely used in AI dashboards and devtools.

**Styling & UI:**

- **Tailwind CSS** – dogfood the same stack you’re targeting.
- A headless UI kit like **Radix UI** or **shadcn/ui** on top of Tailwind for consistent components (panels, dialogs, dropdowns).
- Custom “canvas” component that embeds the user’s dev server in an `<iframe>` with selection overlays.

**State & data fetching:**

- **React Query (TanStack Query)** or built-in Next server actions for talking to your backend (repo state, file diffs, AI tasks).
- Lightweight client state with **Zustand** or plain React Context for UI mode, current selection, etc.

**Key frontend responsibilities:**

- Render canvas (iframe to running Next app).
- Track hover/selection events from the iframe (postMessage bridge).
- Show inspector: typography, color, spacing, layout.
- Show “Changes (N)” and a diff viewer.
- Trigger backend actions: “apply change”, “discard”, “open PR”.

USE PNPM for both frontend and backend

---

## 3. Backend API service

You’ll want a dedicated backend (even if it lives in the same repo) for Git, dev-server control, AST work, and AI orchestration.

**Runtime & framework:**

- **Node.js + TypeScript**
- HTTP framework: **Fastify**
- Expose a JSON API (REST) to the Next.js frontend.

**Key modules:**

1. **Project manager**

   - Clone GitHub repo (via `simple-git` or raw `git` CLI).
   - Manage per-project directories.
   - Store basic project config (dev command, port, allowed paths).

2. **Dev server orchestrator**

   - For each project, spawn `npm run dev` (or `next dev`) as a child process.
   - Track port, logs, and status.
   - Optionally later: run dev servers in lightweight Docker containers for isolation.

3. **File & Git layer**

   - Use `simple-git` or shell out to `git` for:

     - `status`, `diff`, `commit`, `branch`, `push`.

   - GitHub integration via **GitHub App / OAuth** to open PRs.

4. **AI agent service**

   - Integrate **OpenAI Node SDK** (BYO_API_KEY via env).
   - Endpoints like:

     - `POST /ai/style-edit` – given code + desired style/layout change → return patch.
     - `POST /ai/explain` – “Explain this UI” style endpoint.

   - Responsible for:

     - Prompt construction from current JSX snippet + Tailwind context.
     - Validating model output as a patch (see AST below).

5. **Security**

   - Auth via **GitHub OAuth** (users sign in with GitHub).
   - Per-installation/project permissions (who can tweak which repos / paths).

---

## 4. Code analysis & transformation (AST layer)

This is the heart of “modify styles, move elements, and have changes reflected in your codebase”.

**Libraries:**

- **TypeScript compiler API** or **Babel** for parsing TSX/JSX into an **AST**.

  - ASTs are the standard way to analyze and transform code, used by compilers and tooling

- Optionally add a higher-level helper like `recast` or `ts-morph` to simplify transformations.

**Responsibilities:**

1. **Indexing**

   - Parse React/Next files to map:

     - DOM nodes ↔ JSX elements ↔ file + location.

   - Inject deterministic IDs (e.g., `data-layerline-id`), like Onlook does with DOM-to-code mapping for live editing.

2. **Style changes**

   - Given a specific JSX element and a style delta:

     - Modify Tailwind class string (`font-medium` → `font-bold`, `px-4` → `px-6`).
     - Or change a design token variable.

3. **Movement & layout changes**

   - Reorder siblings in JSX children arrays for drag-and-drop within a section.
   - Wrap/unwrap JSX elements in simple containers (`<div className="flex gap-4">`).
   - Adjust flex/grid classes on parent containers.

4. **Patch generation**

   - Diff AST → code → pass back as unified diff to frontend + Git.
   - Keep diffs **minimal** and human-readable.

---

## 5. Database & persistence

You don’t need heavy data at first, but you _do_ need:

- Users
- Connected projects
- Project settings (repo URL, branch, dev command, port)
- Task history (AI operations, errors)

**Stack:**

- **PostgreSQL** – the de-facto choice in modern Next.js stacks.
- ORM: **Prisma** for a nice DX with TypeScript and migrations.

**Optional v1+**

- **pgvector** extension to store embeddings for:

  - Semantic search over components
  - “Find similar sections” or “apply same style everywhere” tasks (similar to how some OSS AI platforms like Sim use Postgres + pgvector for AI features).

---

## 6. AI / LLM stack

**Provider (v0):**

- **OpenAI API**, BYO_KEY via environment variable.

**Integration patterns:**

- A thin **LLM client module** in the backend handles:

  - Which model to use (e.g., o3-mini for reasoning or gpt-4.x for code).
  - Retries, logging.

- “Tool-using” prompts:

  - The agent gets repo context (snippet, file path, constraints like “never add new dependencies”) and returns structured operations (e.g., “Reorder child index 3 → 1, change classes X, Y”).

**Future:**

- Adapter layer for Anthropic / local models (Ollama, vLLM).
- Use embeddings (pgvector) to give the agent richer context about similar components/patterns across the codebase.

---

## 7. Infra, self-hosting & dev experience

**Packaging:**

- **Monorepo** (e.g., pnpm workspace or Turborepo) with:

  - `apps/web` – Next.js frontend
  - `apps/api` – Node backend
  - `packages/ast` – shared AST utilities
  - `packages/shared` – types, models

**Self-host story:**

- **Docker + docker-compose**:

  - `web` (Next.js)
  - `api` (Node backend)
  - `db` (Postgres)

- Document manual setup like other OSS AI tools (Sim, Onlook), with env vars for DB, GitHub App, and `OPENAI_API_KEY`.

**Background work / queues:**

- Simple first: do everything synchronously for small repos.
- When needed: add **Redis + BullMQ** or similar for longer-running tasks (clone large repo, index, rebuild).

**Telemetry & logging:**

- Minimal, OSS-friendly:

  - Structured logs (pino/winston).
  - Optional anonymous usage metrics toggle.

---

## 8. Summary (TL;DR stack)

If we compress it into a quick list:

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind, Radix/shadcn, TanStack Query, Zustand.
- **Backend:** Node.js + TypeScript with Fastify; Git + GitHub App integration; dev-server orchestration.
- **Code engine:** TypeScript/Babel AST, custom transforms for JSX + Tailwind; DOM↔code mapping via data attributes.
- **DB:** Postgres + Prisma (pgvector later for embeddings).
- **AI:** OpenAI API (BYO key), backend orchestration for style/move/explain tasks.
- **Infra:** Docker-based self-host, monorepo, optional Redis/queue for heavy tasks.

If you’d like, next I can sketch **one architecture diagram in words** (request/response flow) or pick specific libraries (e.g., exact AST toolkit + Git library) and write a “tech stack” section you can drop straight into your README.
