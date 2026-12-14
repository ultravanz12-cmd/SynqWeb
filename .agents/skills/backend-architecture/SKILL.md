---
name: backend-architecture
description: Backend API, Controller, Route, Middleware, and Database SOP for SynqWeb. Enforces controller-based API integration and builder_db migration placement.
---

# Backend & Database SOP

All changes under `backend/` MUST follow this architecture.

## 1. Database & Migrations Rule

- **All data tables MUST be created in `backend/database/migrations/builder_db/`**.
- Never place table schemas or SQL DDL in routes, controllers, or root folders.
- Centralize connection config and health checks in `backend/database/connection.js`.
- Keep seed data and seeder runners in `backend/database/seeders/` (`npm run db:seed`).

## 2. Controller-First & API Integrations Rule

- **Always use Controllers (`backend/controllers/`) for any API connection, external integration, or business logic.**
- **All external/third-party API clients MUST live in `backend/integrations/`** (one file per service/provider, sharing `requestJson` from `backend/integrations/index.js` with `AbortController` timeouts and bounded retries).
- Route files (`backend/routes/*.routes.js`) MUST stay thin: only parse/bind paths and middleware, then delegate to controller functions.
- Register all route modules in `backend/routes/index.js`; `backend/app.js` mounts only the central router.

## 3. Middleware & Security

- Keep `app.disable("x-powered-by")` and `securityHeaders` active.
- Validate request payloads and return consistent JSON errors (`{ error: "..." }`) via `errorHandler.js`.
- Never leak stack traces or internal paths in production (`NODE_ENV=production`).
- Log HTTP requests cleanly via `requestLogger.js` (excluding noisy health probes).

## 4. Server Lifecycle

- Handle `SIGTERM` and `SIGINT` gracefully in `backend/server.js` with a forced-exit timeout `.unref()` fallback.
- Expose `GET /health` (with database standby/connected status) and `GET /ready`.

## 5. Global Functions Rule

- **All shared/global helper functions MUST live in `backend/global/`** (exported from `backend/global/index.js`).
- Never duplicate common utilities (e.g., `asyncHandler`, `safeJsonParse`, `pick`, `formatTimestamp`) across controllers, routes, or middleware.

## 6. N+1 Prevention & Query Optimization

- **Zero N+1 queries**: Never execute DB queries or external HTTP calls inside loops (`for`, `forEach`, `map`). Batch via `WHERE id IN (...)`, SQL `JOIN`s, or `GROUP BY` aggregations.
- **Explicit projections & pagination**: Never use `SELECT *` in hot endpoints; select only required columns and enforce bounded pagination (`limit` capped, e.g., `<= 100`, or cursor/keyset pagination).
- **Non-blocking I/O**: Never call `*Sync` filesystem/crypto APIs inside request handlers; use connection pooling with query timeouts.

## 7. Mandatory Database Indexing (`builder_db`)

- Every table in `backend/database/migrations/builder_db/` MUST define:
  - `PRIMARY KEY` and `UNIQUE` indexes for natural keys (`email`, `ticket_code`).
  - `CREATE INDEX` on all foreign key columns (e.g., `requester_id`, `assignee_id`, `ticket_id`).
  - Composite indexes matching frequent filter + sort queries (e.g., `idx_tickets_status_priority_created` on `(status, priority, created_at DESC)`).
- Never drop or alter an index without checking query plans (`EXPLAIN`).

## 8. Load Balancing & Statelessness

- **Stateless workers**: Do not store shared session state, distributed locks, or rate-limit state in per-process memory when scaling horizontally.
- **Reverse-proxy readiness**: Respect `X-Forwarded-*` headers (`trust proxy` when behind a load balancer) and bind to `HOST` / `PORT` from `backend/config/env.js`.
- **Health & zero-downtime drain**: `GET /health` and `GET /ready` must respond quickly without heavy queries; on `SIGTERM`, stop accepting new connections and close DB pools cleanly.

