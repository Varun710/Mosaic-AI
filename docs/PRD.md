Here’s a tight one-pager you can use as an internal vision doc or lightweight intro for collaborators.

---

## Product One-Pager – Mosaic AI

**Figma-like AI IDE for Micro UI Changes**

### Problem

Designers and PMs constantly need “small” UI changes—copy tweaks, color updates, spacing fixes, reordering cards—but are blocked on engineering:

- Traditional designer–developer handoff is one of the most inefficient, frustrating parts of software development; both sides dislike it and it causes rework and delays.
- Designers work in Figma, developers work in code; ambiguity in the handoff forces devs to guess on details like spacing, responsive behavior, and states.
- New AI tools either focus on **prompt-to-code** for developers, or full visual builders, not on everyday micro-tweaks by non-technical teammates.

The result: bloated backlogs full of trivial tickets, slow iteration, and a persistent gap between the shipped UI and what design/product actually want.

---

### Vision

> **Let designers and PMs modify styles, move elements, and ship small UI changes directly to the codebase—without touching an IDE.**

A Figma-like, AI-powered IDE that sits on top of a real **Next.js + Tailwind** app. Users work visually on the live product; the system converts their actions into minimal code diffs and GitHub PRs. Code remains the source of truth, engineers remain in control, but non-technical teammates finally get direct influence on production UI.

---

### Who It’s For

- **Product Designers** – want to adjust hierarchy, spacing, typography, and layout in the _real_ interface, not just mockups.
- **Product Managers / Marketers** – want to change copy, reorder blocks, test new CTAs, and ship small improvements without waiting on engineering.
- **Front-end Engineers** – want to offload pixel-pushing while keeping a clean, reviewable Git workflow and Tailwind-based design system.

---

### What It Does

**Connect to your codebase**

- Self-hosted app that connects to GitHub, clones a **Next.js + Tailwind** repo, and runs a dev/preview server.
- Renders any route inside a Figma-like canvas.

**Visual selection & inspection**

- Click elements in the live UI to select them, with a familiar blue bounding box and layer breadcrumbs.
- Right-hand inspector shows:

  - Typography (family, weight, size, line-height)
  - Color (mapped to Tailwind classes and/or design tokens)
  - Spacing & layout (margin/padding, flex/grid, alignment, gaps)

**Modify styles**

- Change colors, fonts, radius, shadows, spacing, etc. via controls or natural language (e.g., “make this card pop more but keep it accessible”).
- Under the hood, an AI agent edits Tailwind classes / style tokens in the corresponding JSX/TSX file, generating minimal diffs.

**Move and rearrange elements**

- Drag cards, sections, and other blocks to reorder them within a page.
- Convert stacks to rows (e.g., `flex-col → flex-row`) and adjust grid columns.
- Wrap selections in simple layout containers (`flex`, `grid`) when needed.
- All movement is implemented as small, controlled JSX AST transforms rather than opaque re-generation.

**Safe Git integration**

- “Changes” panel shows the list of modified files and inline diffs—similar to an IDE, but simplified.
- Users can discard individual changes, add a description, and click **Publish**.
- The app creates a branch, commits changes, and opens a GitHub PR; engineers review, comment, and merge like any other change.
- No separate codebase, no exports—just your repo.

---

### Why Now

- Visual, AI-powered editors like Onlook and Lemon prove demand for designing directly in production code, especially for React/Next + Tailwind stacks.
- Teams are experimenting with “no-handoff” workflows where designers work in production-ready code instead of static mockups.
- At the same time, there’s growing concern that generic AI agents produce large, risky refactors; a **micro-change-only** tool with strong guardrails is easier to adopt.

This product rides that wave but is deliberately narrow: small UI changes, specific stack, non-technical primary users.

---

### Product Principles

1. **Code is the source of truth** – we never create a parallel codebase; all edits land as diffs in Git.
2. **Micro, reversible changes** – no large refactors; we optimize for small, readable patches that are easy to review and revert.
3. **Non-technical first, engineer-approved** – designers/PMs make edits; engineers keep final say via PRs.
4. **Open source & self-hosted** – teams run it on their own infra, connect their own GitHub, and use their own OpenAI key (BYO key), with pluggable providers later.

---

### v0 Scope (Initial Release)

- Stack: **Next.js + Tailwind only** (opinionated by design).
- Features:

  - GitHub connect, repo clone, dev server runner.
  - Canvas with element selection and basic inspector.
  - AI-backed style changes (colors, typography, spacing).
  - Simple move/reorder of sibling elements and basic layout tweaks.
  - “Changes” view + one-click PR creation.

This one-pager is the spine for an OSS README, a fuller PRD, and early contributor outreach.
