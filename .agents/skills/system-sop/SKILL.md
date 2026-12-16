---
name: system-sop
description: Master Standard Operating Procedure (SOP) for SynqWeb Ticketing System. Enforces project structure, configuration, security, Docker workflow, and mandatory verification before and after any change.
---

# SynqWeb System Standard Operating Procedure (SOP)

Every change in this repository—regardless of how short the prompt is—MUST follow this SOP and the workspace [AGENTS.md](../../../AGENTS.md).

## 1. Canonical Directory Structure

```text
.
├── .agents/skills/              # Agent SOPs and engineering standards
├── backend/
│   ├── config/env.js            # Single source of truth for env vars
│   ├── controllers/             # All API logic & external integrations
│   ├── integrations/            # External/third-party API clients (called by controllers)
│   ├── database/
│   │   ├── connection.js        # DB configuration & health check
│   │   ├── migrations/builder_db/ # ALL data table migrations live here
│   │   └── seeders/             # Idempotent database seeders (npm run db:seed)
│   ├── global/                  # Shared global helper functions (no duplication)
│   ├── middleware/              # security.js, requestLogger.js, errorHandler.js
│   ├── routes/                  # Route definitions mapped to controllers
│   ├── app.js                   # Express app assembly
│   └── server.js                # HTTP server & graceful shutdown
├── frontend/                    # Tailwind CSS source & compiled output
├── public/                      # Static web root (HTML, CSS, JS, assets)
├── .env / .env.example          # Environment configuration & template
├── Dockerfile                   # Multi-stage production container
└── docker-compose.yml           # Orchestration & healthcheck
```

## 2. Configuration & Environment Rules

1. Never hardcode ports, secrets, origins, or database credentials in code.
2. Read all environment variables exclusively through `backend/config/env.js`.
3. Every new env var added to code MUST be documented in `.env.example` and configured in `.env`.
4. Never commit `.env` or `/backend/.env` (keep both in `.gitignore` and `.dockerignore`).

## 3. Docker & Deployment Rules

1. Keep `Dockerfile` multi-stage (`builder` compiles Tailwind CSS; `runner` installs `--omit=dev` only).
2. Run container as non-root `node` user with `STOPSIGNAL SIGTERM` and `HEALTHCHECK`.
3. Keep `docker-compose.yml` with `init: true`, `no-new-privileges:true`, `env_file: .env`, and `healthcheck`.
4. Never expose `backend/`, `.env`, `package.json`, or `Dockerfile` via Express static middleware.

## 4. Performance, Indexing & Load-Balancing Gate

1. **No N+1 queries**: Audit every loop over records for nested DB/API calls; batch with `JOIN` or `IN (...)`.
2. **Index coverage**: Every new table or query predicate in `backend/database/migrations/builder_db/` MUST have matching `CREATE INDEX` / `UNIQUE` definitions.
3. **Load-balancer ready**: Services MUST stay stateless, support `SIGTERM` graceful drain, and expose fast `/health` & `/ready` probes.
4. **Pagination & non-blocking**: All list endpoints must paginate; no `*Sync` calls in request paths.

## 5. Mandatory Workflow (Before & After Every Change)

1. **Analyze**: Read target files, selectors, IDs, routes, and dependencies before editing.
2. **Audit**: Check for broken links, mismatched IDs, missing null guards, XSS risks, accessibility gaps, N+1 queries, and missing indexes.
3. **Implement**: Follow `frontend-standards` and `backend-architecture` skills strictly.
4. **Verify**:
   - Run `npm run sop:check` (`node --check` on backend, client JS, HTML, and security rules).
   - If Docker or backend changed, run `docker compose up -d --build`.
   - Verify HTTP `200` on `/health`, `/ready`, `/`, `/login.html`, `/api/auth/index`, and `404` on `/.env`.

