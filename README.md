# SynqWeb Ticketing System

Express-powered ticketing portal with three user roles (Lead Tech, Developer, End User), Tailwind CSS build pipeline, and containerized Docker deployment.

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
│   │   ├── auth.js              # Signed login tokens & role checks (requireAuth, allowRoles)
│   │   ├── errorHandler.js      # 404 & centralized JSON error handling
│   │   ├── requestLogger.js     # Structured HTTP request logging
│   │   └── security.js          # Standard HTTP security headers
│   ├── routes/
│   │   ├── index.js             # Central route registry
│   │   ├── health.routes.js     # GET /health, GET /ready
│   │   ├── auth.routes.js       # /api/auth/* & /login_routes/*
│   │   └── tickets.routes.js    # /api/tickets/*
│   ├── app.js                   # Express app assembly
│   └── server.js                # HTTP server + graceful shutdown
├── frontend/                    # Tailwind CSS source & compiled styles
├── public/                      # Static web root (login, css, assets)
│   ├── synqweb/                 # Lead Tech portal
│   ├── dev/                     # Developer portal
│   ├── enduser/                 # End User portal (report issues, track them)
│   └── js/synq-tickets.js       # Shared ticket helpers used by all three portals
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

Start Docker Desktop first. Compose starts both the app and PostgreSQL; PostgreSQL loads the schema and demo data on its first start.

```bash
cp .env.example .env
docker compose up -d --build
```

Open `http://localhost:3001` (or `http://localhost:3001/login.html`).

## Local Development

For `npm run dev`, PostgreSQL must be running locally and the database configured in `.env` must already be initialized.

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

The demo sign-ins are listed under [Demo Accounts](#demo-accounts).

`synqweb.sql` is generated. To change the schema, add or edit a migration in `backend/database/migrations/builder_db/` (or the seed in `backend/database/seeders/seed.sql`), then run `npm run db:build` and commit both files. `npm run db:build -- --check` reports whether `synqweb.sql` is out of date.

## User Roles

| Role | Signs in to | Can do |
| --- | --- | --- |
| **Lead Tech** | `/synqweb/dashboard.html` | Creates developer accounts, builds the Dev Team, assigns reported issues to developers, sets priority, closes tickets. The main account (`roleLabel` Admin) and any Lead Tech with the App Settings module also manage all accounts and approve specialty changes. |
| **Developer** | `/dev/dev-dashboard.html` | Sees only the tickets assigned to them. Starts work, then marks the ticket resolved with a note on what was fixed. |
| **End User** | `/enduser/portal.html` | Reports bugs and issues, follows their own reports, and confirms the fix or sends it back. |

Each role is sent to its own portal at sign-in, and opening another role's portal redirects back. End User accounts are created by an Admin in **App Settings** (role: End User).

### Demo Accounts

Sign in at `http://localhost:3000` with either the email or the username. Change these passwords before any real deployment.

| Role | Email | Username | Password | Notes |
| --- | --- | --- | --- | --- |
| **Lead Tech** | `admin@gmail.com` | `admin@gmail.com` | `password` | Main Admin: manages all accounts in App Settings |
| **Lead Tech** | `leadtech@synqweb.local` | `leadtech` | `lead123` | |
| **Lead Tech** | `admin@synqweb.local` | `admin` | `admin123` | |
| **Developer** | `alex.rivera@synqweb.local` | `dev` | `dev123` | Backend Dev (Alex Rivera) |
| **End User** | `enduser@synqweb.local` | `enduser` | `user123` | Reports issues (Jamie Santos) |

Sign-in currently reads accounts from `backend/database/data/users-store.json`, not from PostgreSQL. The default accounts are written to that file only when it does not exist yet, so an account added to the defaults later must be added to an existing file by hand or created in **App Settings**.

Open the sign-in page from the backend (`http://localhost:3000`), not from Live Server or by opening the file: the page sends the password to `/api/auth/login` on the same address, and any other server answers with "Invalid username or password".

## Ticket Flow

1. **Report.** An End User fills in **Report an Issue** (title, kind of problem, optional project, how serious, what happened, steps). The ticket gets a code such as `TCK-1001` and the status **Open**.
2. **Assign.** A Lead Tech sees it in **Triage** and on the dashboard queue, picks a developer (only active team members who are not out of office), and can change the priority and leave a note.
3. **Fix.** The developer clicks **Start Work** (**In Progress**), then **Mark Resolved** with a fix note (**Resolved**).
4. **Confirm.** The End User checks the fix: **Yes, It Is Fixed** closes the ticket; **Still Not Fixed** reopens it with a note and sends it back to the same developer (or to Triage if that developer is no longer available). A Lead Tech can also close a resolved ticket.

Every step is kept in the ticket's history. The SLA clock depends on priority: Critical 4 h, High 8 h, Medium 24 h, Low 72 h.

API (all calls need the `Authorization: Bearer <token>` header from sign-in):

| Method & path | Who | Purpose |
| --- | --- | --- |
| `GET /api/tickets/meta` | all | Categories, priorities, SLA hours, field limits, open projects |
| `GET /api/tickets` | all | List visible tickets: `status`, `priority`, `q`, `assigneeId` (Lead Tech), `sort=priority`, `page`, `limit` (max 100) |
| `GET /api/tickets/:id` | all | One ticket with its history |
| `POST /api/tickets` | End User | Report an issue |
| `PATCH /api/tickets/:id/assign` | Lead Tech | `{ assigneeId, priority, note }` |
| `PATCH /api/tickets/:id/status` | depends on action | `{ action, note }`: `start`, `resolve` (Developer); `confirm`, `reopen` (End User); `close` (Lead Tech) |

Developers only see tickets assigned to them; End Users only see their own reports. Tables: `tickets` and `ticket_events` (migration `005`).

### Sign-in token

Sign-in returns a token signed with `SESSION_SECRET` (or the older `JWT` variable) that lasts 12 hours. The server checks the account on every call, so disabling an account or changing its role signs it out at once. Production will not start without a secret.

## Dev Team

A Lead Tech manages developers in **Dev Team** (`/synqweb/dashboard.html#dev-team`):

1. **Add Developer > New account** creates the developer's sign-in (name, username, email, specialty, password) and adds them to the team in one step. **Existing account** adds a developer account an Admin already made in App Settings.
2. The row menu edits capacity and availability (Out of Office with a note), disables or re-enables sign-in, and removes the developer from the team (their account stays). A developer who still has unfinished tickets cannot be removed until those are reassigned.
3. Workload (active, critical, resolved, SLA on time) comes from the real tickets.
4. A specialty is locked. **Request specialty change** sends a request with a reason; an Admin approves or rejects it under **App Settings > Specialty Change Requests**. The specialty changes only on approval.

API: `/api/workspace/team` (see `backend/controllers/teamController.js`). Tables: `team_profiles` and `specialty_change_requests` (migration `004`).

## Health & Verification

- `GET /health` — liveness status, environment, uptime
- `GET /ready` — readiness status
- `npm run sop:check` — SOP compliance & syntax check across backend, frontend, and DB migrations

## CI & Auto-Merge

[ci.yml](.github/workflows/ci.yml) runs `npm run sop:check`, builds Tailwind CSS, and smoke-tests the Docker container on every push and pull request. Non-`main` branch pushes and same-repo PRs that pass all SOP checks are automatically merged into `main`.

