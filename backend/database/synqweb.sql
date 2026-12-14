-- ==============================================================================
-- SynqWeb Ticketing System — Full PostgreSQL setup (tables + demo data)
--
-- GENERATED FILE. Do not edit by hand. Change the migrations in
-- backend/database/migrations/builder_db/ or backend/database/seeders/seed.sql,
-- then run: npm run db:build
--
-- How to run it (create an empty database first, e.g. "synqweb"):
--
--   psql:     psql -U postgres -d synqweb -f backend/database/synqweb.sql
--             (Windows: "C:\Program Files\PostgreSQL\16\bin\psql.exe" ...)
--   pgAdmin:  right-click the synqweb database > Query Tool > open this file > Execute
--
-- Safe to run again: tables use IF NOT EXISTS and seed rows use ON CONFLICT DO
-- NOTHING, so existing data is kept. Everything runs in one transaction; if a
-- statement fails, nothing is changed.
-- ==============================================================================

SET client_encoding = 'UTF8';
SET client_min_messages = warning;

BEGIN;

-- ------------------------------------------------------------------------------
-- Migration: builder_db/001_create_users_and_settings.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Users & Application Settings Migration
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS users (
    id              VARCHAR(64)  PRIMARY KEY,
    username        VARCHAR(120) NOT NULL,
    email           VARCHAR(190) NOT NULL,
    password_hash   TEXT         NOT NULL,
    display_name    VARCHAR(150) NOT NULL,
    role            VARCHAR(32)  NOT NULL CHECK (role IN ('leadtech', 'dev')),
    role_label      VARCHAR(64)  NOT NULL DEFAULT 'Developer',
    specialty       VARCHAR(64)  NOT NULL DEFAULT 'Fullstack',
    status          VARCHAR(24)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    is_main         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Unique natural keys
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username ON users (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email    ON users (LOWER(email));

-- Query predicate & sorting indexes
CREATE INDEX IF NOT EXISTS idx_users_role        ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_status      ON users (status);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);
CREATE INDEX IF NOT EXISTS idx_users_created_at  ON users (created_at DESC);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key   VARCHAR(100) PRIMARY KEY,
    setting_value TEXT         NOT NULL,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_app_settings_updated_at ON app_settings (updated_at DESC);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/002_create_projects_and_portfolio.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Projects & Portfolio Migration
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS projects (
    id              VARCHAR(64)  PRIMARY KEY,
    project_code    VARCHAR(32)  NOT NULL,
    name            VARCHAR(160) NOT NULL,
    client_name     VARCHAR(120) NOT NULL,
    lead_name       VARCHAR(120) NOT NULL,
    status          VARCHAR(32)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'in_review', 'completed', 'on_hold')),
    priority        VARCHAR(24)  NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
    progress_pct    SMALLINT     NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
    due_date        DATE,
    description     TEXT         NOT NULL DEFAULT '',
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_code ON projects (UPPER(project_code));
CREATE INDEX IF NOT EXISTS idx_projects_status         ON projects (status);
CREATE INDEX IF NOT EXISTS idx_projects_priority       ON projects (priority);
CREATE INDEX IF NOT EXISTS idx_projects_status_prio    ON projects (status, priority, due_date);
CREATE INDEX IF NOT EXISTS idx_projects_created_at     ON projects (created_at DESC);

CREATE TABLE IF NOT EXISTS portfolio_items (
    id              VARCHAR(64)  PRIMARY KEY,
    project_id      VARCHAR(64)  REFERENCES projects(id) ON DELETE SET NULL,
    title           VARCHAR(180) NOT NULL,
    category        VARCHAR(64)  NOT NULL,
    owner_name      VARCHAR(120) NOT NULL,
    ticket_ref      VARCHAR(32)  NOT NULL DEFAULT '',
    impact_summary  TEXT         NOT NULL DEFAULT '',
    status          VARCHAR(24)  NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'featured', 'archived')),
    published_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_portfolio_project_id   ON portfolio_items (project_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_category     ON portfolio_items (category);
CREATE INDEX IF NOT EXISTS idx_portfolio_status       ON portfolio_items (status);
CREATE INDEX IF NOT EXISTS idx_portfolio_published_at ON portfolio_items (published_at DESC);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/003_add_user_allowed_modules.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Per-user module access
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- settingsController saves `allowedModules` for each user (which dashboard
-- modules they may open). An empty array means "use the role's defaults"
-- (see getDefaultModulesForUser in backend/database/userStore.js).
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS allowed_modules TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

-- ------------------------------------------------------------------------------
-- Seed: seeders/seed.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Demo seed data
-- Kept in backend/database/seeders/ per system SOP. Mirrors the JSON stores in
-- backend/database/data/ so PostgreSQL starts with the same records.
--
-- Safe to run more than once: ON CONFLICT DO NOTHING keeps existing rows
-- (including any edits made in the app) instead of overwriting them.
--
-- Demo sign-ins (change these before any real deployment):
--   admin@gmail.com / password   (Main Admin)
--   leadtech        / lead123    (Lead Tech)
--   admin           / admin123   (Lead Tech)
--   dev             / dev123     (Backend Dev)
-- password_hash format: "<salt hex>:<scrypt key hex>" (userStore.hashPassword).
-- ==============================================================================

INSERT INTO users (id, username, email, password_hash, display_name, role, role_label, specialty, status, is_main)
VALUES
    ('usr-admin-main', 'admin@gmail.com', 'admin@gmail.com', 'ea46999c4e5aa01c4ebd2ec24adb1072:90d293244be037e54b73fd0818ca30f709de4e73accfcc4e53d1d7b5baf7b418a08dadf2f79c50eaa8de47c8d0e8b07c5874d1aaa73f6a6601c3ce6c820ad5c9', 'Main Admin', 'leadtech', 'Admin', 'Platform', 'active', TRUE),
    ('usr-leadtech', 'leadtech', 'leadtech@synqweb.local', 'c340674a2d654104d1d129ffc739efec:32ab17a3f45c94c16a89f69462c3a6de15fd55a4cfbaf05d9c5c1ce22cf43c1a84487c716aae8d675e6e18268490926cbfdabb780bc607115ae57f8ba698f52c', 'Lead Engineer', 'leadtech', 'Lead Tech', 'Operations', 'active', FALSE),
    ('usr-admin', 'admin', 'admin@synqweb.local', '206b1841366ae88e2dd977624198a6be:0b516d1a655f5ee5556000858704c17cbb736855b6d3c22296243921acf4a42de472a7fdcdeb8716db3eb3077a8a202819f32477cad3054f65363dbd18060dee', 'Lead Engineer', 'leadtech', 'Lead Tech', 'Operations', 'active', FALSE),
    ('usr-dev-alex', 'dev', 'alex.rivera@synqweb.local', 'ad30047360d5da9f98a014ea1688879e:b9718e19156dc0022fbc233c739ecb36be3b0b5ce112492e87904b6e59a55ec5e162dfaa74379c780a851a7775979b4d22f578b170b6ec04db9cb0ed49d48eee', 'Alex Rivera', 'dev', 'Backend Dev', 'Backend', 'active', FALSE)
ON CONFLICT DO NOTHING;

INSERT INTO app_settings (setting_key, setting_value)
VALUES
    ('appName', 'SynqWeb'),
    ('defaultSlaHours', '4'),
    ('sessionTimeoutMinutes', '60'),
    ('requireStrongPasswords', 'false'),
    ('allowSelfRegistration', 'false'),
    ('maintenanceMode', 'false')
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO projects (id, project_code, name, client_name, lead_name, status, priority, progress_pct, due_date, description)
VALUES
    ('prj-synq-01', 'PRJ-101', 'Checkout Auth & SSO Hardening', 'FinPay Core', 'Alex Rivera', 'active', 'critical', 72, '2026-12-22', 'Resolve checkout token refresh race conditions and enforce strict CSRF/session rotation.'),
    ('prj-synq-02', 'PRJ-102', 'Mobile Responsive Portal Redesign', 'SynqWeb Internal', 'Maya Lin', 'in_review', 'high', 90, '2026-12-18', 'Upgrade dashboard tables, drawers, and WCAG AA contrast across mobile viewports.'),
    ('prj-synq-03', 'PRJ-103', 'PostgreSQL Indexing & Query Batching', 'DataOps Suite', 'Sarah Chen', 'completed', 'medium', 100, '2026-12-10', 'Eliminated N+1 queries and added composite indexes on builder_db ticket tables.')
ON CONFLICT DO NOTHING;

INSERT INTO portfolio_items (id, project_id, title, category, owner_name, ticket_ref, impact_summary, status)
VALUES
    ('prt-synq-01', 'prj-synq-03', 'Zero-Downtime DB Pool & N+1 Elimination', 'Backend', 'Sarah Chen', 'TCK-1021', 'Reduced P95 ticket list latency from 420ms to 38ms across 50k records.', 'featured'),
    ('prt-synq-02', 'prj-synq-02', 'Accessible Triage & SLA Dashboard UI', 'Frontend', 'Maya Lin', 'TCK-1018', 'Full keyboard navigation, Ctrl+K search, and WCAG 2.1 AA compliance.', 'verified'),
    ('prt-synq-03', 'prj-synq-01', 'Scrypt Credential Hashing & Stateless Health Probes', 'Security', 'Alex Rivera', 'TCK-1012', 'Non-blocking async scrypt auth with graceful SIGTERM load-balancer drain.', 'verified')
ON CONFLICT DO NOTHING;

COMMIT;
