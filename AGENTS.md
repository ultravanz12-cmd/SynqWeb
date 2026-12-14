# Ticketing System — Senior Developer Engineering Rules

These rules apply to all files in this workspace. Every change must reflect the craftsmanship, discipline, and thoroughness of a senior front-end engineer specializing in semantic HTML5, modern CSS3, and vanilla JavaScript.

---

## 1. Visual & Iconography Policy (No AI Icons)
- **No AI-style icons or emojis**: Never use AI-cliche icons (sparkles, stars, magic wands, robots, brains, glowing neon gradients) or raw Unicode emojis (`🚀`, `✨`, `🔒`, `🎫`, etc.) as UI icons.
- **Clean, purposeful graphics only**: Use crisp, minimalist, geometric SVG icons (uniform stroke width, e.g., `1.5px` or `2px`, `currentColor`) only where they directly aid usability (e.g., show/hide password, close button, status indicator).
- **Prefer clear typography and layout**: Do not add decorative icons where plain, well-aligned labels are clearer.

## 2. Strict Code Standards (HTML, CSS, JavaScript)

### HTML5
- Use semantic elements (`<header>`, `<main>`, `<section>`, `<nav>`, `<form>`, `<label>`, `<button>`). Never use `<div>` or `<span>` as clickable buttons.
- Every form control must have an explicit `<label for="...">`, appropriate `type`, `name`, `autocomplete`, and accessible error binding (`aria-describedby`, `aria-invalid`).
- Keep markup clean: no inline `style=""` attributes and no inline event handlers (`onclick=""`, `onsubmit=""`).
- Include proper `<meta charset="UTF-8">`, viewport meta tag, and meaningful `<title>` on every page.

### CSS3
- Organize styles cleanly using CSS Custom Properties (`:root` design tokens for colors, spacing, radii, typography, and shadows).
- Start with a predictable box-sizing reset (`*, *::before, *::after { box-sizing: border-box; }`).
- Maintain WCAG 2.1 AA contrast ratios (at least 4.5:1 for normal text, 3:1 for large text and UI components).
- Always provide visible `:focus-visible` states for keyboard users; never remove outlines without a clear replacement.
- Respect `@media (prefers-reduced-motion: reduce)` for transitions and animations.
- **Mandatory Responsive Design**: Every page, modal, form, grid, and table MUST adapt cleanly across desktop (`>= 1200px`), tablet (`768px–1180px`), and mobile (`<= 600px`) with zero horizontal page overflow:
  - Use fluid CSS Grid (`minmax(0, 1fr)`), wrapping toolbars (`flex-wrap: wrap`), and stacking `.page-header` / `.card__header` on small screens.
  - Wrap all data tables in horizontally scrollable `.table-wrap` containers (`overflow-x: auto`) and constrain modals with `max-height: 90dvh; overflow-y: auto`.
  - Keep interactive controls touch-friendly (`>= 36px` target size) and use a collapsible mobile drawer sidebar below `900px`.

### JavaScript (Vanilla ES6+)
- Always use `'use strict';` (or ES modules) and wrap page scripts in an IIFE or module scope to avoid polluting `window`.
- Cache DOM references once, guard against `null` elements before attaching listeners, and handle errors explicitly.
- Never use `innerHTML` with untrusted or user-supplied strings (use `textContent` or DOM creation APIs to prevent XSS).
- Validate all user input both on submit and with clear, non-intrusive feedback on correction.
- Keep functions small, cohesive, single-purpose, and clearly named.

## 3. UI/UX Quality Bar
- Design every screen so any user—technical or non-technical—can complete tasks effortlessly.
- Provide immediate, human-readable feedback for validation errors, loading states, and success states.
- Ensure full keyboard navigability (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- Avoid layout shifts when error messages or status banners appear.

## 4. Mandatory Analysis, Debugging & Verification Workflow
Before and after making any code change:
1. **Analyze thoroughly**: Read all relevant HTML, CSS, and JS files to understand existing structure, selectors, IDs, shared styles, and cross-page dependencies.
2. **Audit for bugs**: Actively check for broken links, mismatched IDs/classes, missing event handlers, form submission issues, z-index/overflow bugs, accessibility gaps, and broken edge cases.
3. **Fix broken code**: Never leave dead links, empty stubs that break user flows, unused broken references, or silent JS errors behind.
4. **Verify**: Validate syntax, trace every interactive user path (valid input, empty input, invalid input, keyboard-only navigation, mobile viewport), and confirm zero console errors.

---

## 5. Performance, Scalability & Database Engineering Rules (Mandatory on Every Prompt)

1. **Zero N+1 Queries**:
   - Never run database queries, ORM lazy-loads, or external API calls inside `for`, `while`, `.forEach()`, or `.map()` loops.
   - Always batch with `WHERE col IN (...)`, SQL `JOIN`s, `GROUP BY` aggregations, or bounded `Promise.all` batches.
2. **Mandatory Database Indexing (`backend/database/migrations/builder_db/`)**:
   - Every table migration MUST include explicit `CREATE INDEX` statements for all foreign keys, `WHERE` filter columns, `ORDER BY` / `GROUP BY` sort columns, and composite indexes matching multi-column query predicates (e.g., `(status, priority, created_at)`).
   - Enforce `UNIQUE` constraints/indexes on natural keys (`email`, `ticket_code`, `slug`).
   - Avoid `SELECT *` in production queries; project only required columns and enforce pagination (`LIMIT`/`OFFSET` or keyset/cursor pagination with a strict max limit).
3. **Load Balancing & Horizontal Statelessness**:
   - Keep Express instances stateless: never rely on in-memory `Map`/global variables for shared sessions, locks, or rate limits in multi-instance deployments; use signed tokens or external/DB-backed stores.
   - Configure `trust proxy` cleanly when behind a load balancer/reverse proxy (`nginx`, ALB, Cloudflare) and never hardcode hostnames/ports.
   - Expose fast, non-blocking `GET /health` and `GET /ready` endpoints for load-balancer health checks, and drain in-flight HTTP/DB connections gracefully on `SIGTERM`.
4. **Smoothness & Non-Blocking Execution**:
   - Never use synchronous I/O (`fs.*Sync`, blocking crypto) inside request handlers.
   - Use connection pooling with timeouts, bounded retries with backoff, and response/asset caching headers (`ETag`, `Cache-Control`) for static assets.
   - On the frontend, debounce high-frequency search/filter handlers, batch DOM updates (`DocumentFragment`), and prevent layout thrashing.

## 6. API Integrations Folder (`backend/integrations/`)
- **All external/third-party API clients MUST live in `backend/integrations/`** (one module per provider, exported via `backend/integrations/index.js`).
- **Controllers call integrations**: Routes never call external APIs directly; Controllers (`backend/controllers/`) invoke `backend/integrations/*` using `requestJson` with explicit `AbortController` timeouts, bounded retries, and zero N+1 loop calls.

## 7. Automatic Skill Enforcement
Every task MUST automatically apply the repository SOPs:
- Master & Docker/Config SOP: `.agents/skills/system-sop/SKILL.md`
- Backend, DB, Indexing & Load-Balancing SOP: `.agents/skills/backend-architecture/SKILL.md`
- Frontend UI, Accessibility & Smoothness SOP: `.agents/skills/frontend-standards/SKILL.md`
