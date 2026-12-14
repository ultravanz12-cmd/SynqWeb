# SynqWeb Ticketing System

Express-powered ticketing portal with role-based dashboards (`leadteach` and `dev`), Tailwind CSS build pipeline, and containerized Docker deployment.

## Project Structure

```text
.
├── .agents/skills/              # Engineering SOPs (system, frontend, backend)
├── backend/
│   ├── config/env.js            # Centralized environment loading & validation
│   ├── controllers/             # Request handlers & service orchestration
│   ├── integrations/            # External/third-party API clients (called by controllers)
│   ├── database/
│   │   ├── connection.js        # Database configuration & health check
│   │   ├── migrations/builder_db/ # Database table migrations
│   │   ├── seeders/             # Database seeders (npm run db:seed) & seed.sql
│   │   └── synqweb.sql          # Generated full PostgreSQL setup (npm run db:build)
│   ├── global/                  # Shared global helper functions
│   ├── middleware/
│   │   ├── errorHandler.js      # 404 & centralized JSON error handling
│   │   ├── requestLogger.js     # Structured HTTP request logging
│   │   └── security.js          # Standard HTTP security headers
│   ├── routes/
│   │   ├── index.js             # Central route registry
│   │   ├── health.routes.js     # GET /health, GET /ready
│   │   └── auth.routes.js       # /api/auth/* & /login_routes/*
│   ├── app.js                   # Express app assembly
│   └── server.js                # HTTP server + graceful shutdown
├── frontend/                    # Tailwind CSS source & compiled styles
├── public/                      # Static web root (login, dashboards, css, assets)
├── .env.example                 # Environment variable template
├── Dockerfile                   # Multi-stage Node 24 Alpine image
└── docker-compose.yml           # Container orchestration & healthcheck
```

## Dependencies

### Prerequisites
- **Node.js** `>=20.0.0` (Docker uses `node:24-alpine`) and **npm**
- **Docker** & **Docker Compose** (for containerized deployment)

### Node Packages (`package.json`)
Install all runtime and development dependencies with `npm install` (or `npm install --omit=dev` for production only):

- **Runtime (`dependencies`)**:
  - `express` (`^5.3.0`) — HTTP server & routing
  - `cors` (`^2.8.6`) — Cross-Origin Resource Sharing middleware
  - `dotenv` (`^18.0.10`) — `.env` environment variable loading
  - `ejs` (`^7.0.2`) — Server-side template rendering
- **Development (`devDependencies`)**:
  - `tailwindcss` (`^4.3.5`) & `@tailwindcss/cli` (`^4.3.5`) — Tailwind CSS build/watch pipeline
  - `concurrently` (`^9.2.1`) — Run CSS watcher and dev server together
  - `nodemon` (`^3.1.14`) — Auto-restart backend on file changes

## Quick Start (Docker)

```bash
cp .env.example .env
docker compose up -d --build
```

Open `http://localhost:3001` (or `http://localhost:3001/login.html`).

## Local Development

```bash
npm install
npm run dev
```

## Database (PostgreSQL)

[`backend/database/synqweb.sql`](backend/database/synqweb.sql) creates every table, index, and the demo data in one step.

1. Create an empty database named `synqweb` (pgAdmin: right-click **Databases** > **Create** > **Database**, or `createdb -U postgres synqweb`).
2. Run the file in that database:
   - **psql:** `psql -U postgres -d synqweb -f backend/database/synqweb.sql`
     (Windows: `"C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -d synqweb -f backend/database/synqweb.sql`)
   - **pgAdmin:** right-click `synqweb` > **Query Tool** > open `synqweb.sql` > **Execute**.
3. Add the connection to your `.env` (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`; see `.env.example`).

Running it again is safe: tables use `IF NOT EXISTS` and seed rows are skipped when they already exist. The whole file runs in one transaction, so a failure changes nothing.

Demo sign-ins: `admin@gmail.com` / `password`, `leadtech` / `lead123`, `admin` / `admin123`, `dev` / `dev123`.

`synqweb.sql` is generated. To change the schema, add or edit a migration in `backend/database/migrations/builder_db/` (or the seed in `backend/database/seeders/seed.sql`), then run `npm run db:build` and commit both files. `npm run db:build -- --check` reports whether `synqweb.sql` is out of date.

## Health & Verification

- `GET /health` — liveness status, environment, uptime
- `GET /ready` — readiness status
- `npm run sop:check` — SOP compliance & syntax check across backend, frontend, and DB migrations

## CI & Auto-Merge

[ci.yml](.github/workflows/ci.yml) runs `npm run sop:check`, builds Tailwind CSS, and smoke-tests the Docker container on every push and pull request. Non-`main` branch pushes and same-repo PRs that pass all SOP checks are automatically merged into `main`.

