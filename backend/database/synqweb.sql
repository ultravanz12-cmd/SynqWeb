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
-- Migration: builder_db/000_create_schema_migrations.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Migration bookkeeping
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- backend/database/migrate.js records every file in this folder here once it
-- has run, and applies the ones not yet recorded when the server starts (or on
-- demand with: npm run db:migrate). Every migration is safe to run again, so a
-- database built earlier from synqweb.sql is brought up to date without losing
-- data.
--
-- filename is the primary key, which is the only lookup the runner makes.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
    filename    VARCHAR(255) PRIMARY KEY,
    applied_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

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
-- Migration: builder_db/004_create_team_profiles_and_specialty_requests.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Dev Team Profiles & Specialty Change Requests
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- team_profiles:              one row per developer account (users.role = 'dev')
--                             that a Lead Tech added to the team. Removing the
--                             row takes them off the team; the account stays.
--                             Workload (active tickets, SLA) is counted from
--                             the tickets table (migration 005), not stored.
-- specialty_change_requests:  a developer's specialty is locked on the Dev Team
--                             screen. A Lead Tech files a request and an Admin
--                             approves (users.specialty is updated) or rejects it.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS team_profiles (
    user_id            VARCHAR(64)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    capacity           SMALLINT     NOT NULL DEFAULT 5 CHECK (capacity BETWEEN 1 AND 20),
    availability       VARCHAR(24)  NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'out_of_office')),
    availability_note  VARCHAR(80)  NOT NULL DEFAULT '',
    added_by           VARCHAR(120) NOT NULL DEFAULT '',
    joined_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Roster tab filters (Available / Out of Office) and newest members first
CREATE INDEX IF NOT EXISTS idx_team_profiles_availability ON team_profiles (availability);
CREATE INDEX IF NOT EXISTS idx_team_profiles_joined_at    ON team_profiles (joined_at DESC);

CREATE TABLE IF NOT EXISTS specialty_change_requests (
    id                   VARCHAR(64)  PRIMARY KEY,
    user_id              VARCHAR(64)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    current_specialty    VARCHAR(64)  NOT NULL,
    requested_specialty  VARCHAR(64)  NOT NULL,
    reason               VARCHAR(200) NOT NULL,
    requested_by         VARCHAR(120) NOT NULL DEFAULT '',
    status               VARCHAR(16)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by          VARCHAR(120) NOT NULL DEFAULT '',
    reviewed_at          TIMESTAMP,
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (requested_specialty <> current_specialty)
);

-- At most one pending request per developer
CREATE UNIQUE INDEX IF NOT EXISTS uq_specialty_requests_pending_user
    ON specialty_change_requests (user_id) WHERE status = 'pending';

-- Foreign key, Admin review queue (status filter, newest first)
CREATE INDEX IF NOT EXISTS idx_specialty_requests_user_id        ON specialty_change_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_specialty_requests_status_created ON specialty_change_requests (status, created_at DESC);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/005_add_enduser_role_and_tickets.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — End User role & issue tickets
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- Three account types (users.role):
--   leadtech  creates developer accounts and assigns reported issues
--   dev       fixes the issues assigned to them
--   enduser   reports issues and confirms the fixes
--
-- tickets:        one row per reported issue. Status flow:
--                 open -> assigned -> in_progress -> resolved -> closed
--                 (a reporter can send a resolved ticket back to "assigned")
-- ticket_events:  the ticket's history (reported, assigned, started, resolved...)
-- ==============================================================================

-- Allow the End User role (safe to run again: the old check is dropped first).
-- 'admin' is listed too: migration 011 adds that role, and synqweb.sql runs every
-- migration again (as does the server on a database loaded from that file).
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('leadtech', 'admin', 'dev', 'enduser'));

CREATE TABLE IF NOT EXISTS tickets (
    id               VARCHAR(64)  PRIMARY KEY,
    ticket_code      VARCHAR(32)  NOT NULL,
    title            VARCHAR(120) NOT NULL,
    description      TEXT         NOT NULL,
    steps            TEXT         NOT NULL DEFAULT '',
    category         VARCHAR(64)  NOT NULL,
    priority         VARCHAR(16)  NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
    status           VARCHAR(16)  NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'in_progress', 'resolved', 'closed')),
    project_id       VARCHAR(64)  REFERENCES projects(id) ON DELETE SET NULL,
    reporter_id      VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    assignee_id      VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    assigned_by      VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    resolution_note  VARCHAR(500) NOT NULL DEFAULT '',
    reopen_count     SMALLINT     NOT NULL DEFAULT 0 CHECK (reopen_count >= 0),
    due_at           TIMESTAMP    NOT NULL,
    assigned_at      TIMESTAMP,
    started_at       TIMESTAMP,
    resolved_at      TIMESTAMP,
    closed_at        TIMESTAMP,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Natural key
CREATE UNIQUE INDEX IF NOT EXISTS uq_tickets_code ON tickets (UPPER(ticket_code));

-- Foreign keys
CREATE INDEX IF NOT EXISTS idx_tickets_project_id  ON tickets (project_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_by ON tickets (assigned_by);

-- Triage queue and Tickets list: status tab + priority, oldest/newest first
CREATE INDEX IF NOT EXISTS idx_tickets_status_priority_created ON tickets (status, priority, created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_updated_at              ON tickets (updated_at DESC);
-- Developer queue (assignee + status) and per-developer workload
CREATE INDEX IF NOT EXISTS idx_tickets_assignee_status         ON tickets (assignee_id, status, updated_at DESC);
-- End User "My Reports"
CREATE INDEX IF NOT EXISTS idx_tickets_reporter_created        ON tickets (reporter_id, created_at DESC);
-- SLA checks on unfinished tickets
CREATE INDEX IF NOT EXISTS idx_tickets_status_due              ON tickets (status, due_at);

CREATE TABLE IF NOT EXISTS ticket_events (
    id           BIGSERIAL    PRIMARY KEY,
    ticket_id    VARCHAR(64)  NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    event_type   VARCHAR(24)  NOT NULL CHECK (event_type IN ('reported', 'assigned', 'reassigned', 'priority_changed', 'started', 'resolved', 'reopened', 'confirmed', 'closed')),
    actor_id     VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    assignee_id  VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    priority     VARCHAR(16)  CHECK (priority IS NULL OR priority IN ('critical', 'high', 'medium', 'low')),
    note         VARCHAR(500) NOT NULL DEFAULT '',
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Ticket history in order, and foreign keys
CREATE INDEX IF NOT EXISTS idx_ticket_events_ticket_created ON ticket_events (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_events_actor_id       ON ticket_events (actor_id);
CREATE INDEX IF NOT EXISTS idx_ticket_events_assignee_id    ON ticket_events (assignee_id);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/006_add_workspace_meta_and_sort_order.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Workspace metadata, ordering & team metric columns
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS workspace_meta (
    key         VARCHAR(64) PRIMARY KEY,
    value       JSONB       NOT NULL,
    updated_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_workspace_meta_updated_at ON workspace_meta (updated_at DESC);

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE portfolio_items
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE specialty_change_requests
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE team_profiles
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS active_tickets INTEGER,
    ADD COLUMN IF NOT EXISTS critical_tickets INTEGER,
    ADD COLUMN IF NOT EXISTS sla_on_time_pct DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_projects_sort_order             ON projects (sort_order);
CREATE INDEX IF NOT EXISTS idx_portfolio_items_sort_order      ON portfolio_items (sort_order);
CREATE INDEX IF NOT EXISTS idx_specialty_requests_sort_order   ON specialty_change_requests (sort_order);
CREATE INDEX IF NOT EXISTS idx_tickets_sort_order              ON tickets (sort_order);
CREATE INDEX IF NOT EXISTS idx_team_profiles_sort_order        ON team_profiles (sort_order);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/007_add_project_url.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Add Project URL Column
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS project_url TEXT NOT NULL DEFAULT '';

-- ------------------------------------------------------------------------------
-- Migration: builder_db/008_add_project_logo.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Add Project Logo Column
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '';

-- ------------------------------------------------------------------------------
-- Migration: builder_db/009_add_ticket_archive.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Archive support for tickets
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS archived    BOOLEAN   NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_tickets_archived_created
    ON tickets (archived, created_at DESC);

-- Allow archived / unarchived events in ticket_events history
ALTER TABLE ticket_events DROP CONSTRAINT IF EXISTS ticket_events_event_type_check;
ALTER TABLE ticket_events ADD CONSTRAINT ticket_events_event_type_check
    CHECK (event_type IN (
        'reported', 'assigned', 'reassigned', 'priority_changed',
        'started', 'resolved', 'reopened', 'confirmed', 'closed',
        'archived', 'unarchived'
    ));

-- ------------------------------------------------------------------------------
-- Migration: builder_db/009_create_audit_logs_and_sessions.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Audit Logs & User Sessions Migration
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- Tracks:
--   - user_sessions : account login/logout lifecycle, IP address, user-agent,
--                     portal, and last activity timestamp
--   - audit_logs    : every system and user event (auth, sessions, page/module
--                     views, UI clicks, searches, filters, exports, tickets,
--                     dev team, projects, portfolio, accounts, settings)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS user_sessions (
    id            VARCHAR(64)  PRIMARY KEY,
    user_id       VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    username      VARCHAR(120) NOT NULL,
    display_name  VARCHAR(150) NOT NULL,
    role          VARCHAR(32)  NOT NULL,
    ip_address    VARCHAR(64)  NOT NULL DEFAULT '',
    user_agent    VARCHAR(300) NOT NULL DEFAULT '',
    portal        VARCHAR(48)  NOT NULL DEFAULT 'login',
    status        VARCHAR(24)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'logged_out', 'expired')),
    login_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_at     TIMESTAMP
);

-- Foreign key & query predicate indexes for user_sessions
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id          ON user_sessions (user_id, login_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_status_last_seen ON user_sessions (status, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_login_at         ON user_sessions (login_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_ip_address       ON user_sessions (ip_address);

CREATE TABLE IF NOT EXISTS audit_logs (
    id            BIGSERIAL    PRIMARY KEY,
    session_id    VARCHAR(64)  REFERENCES user_sessions(id) ON DELETE SET NULL,
    actor_id      VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    actor_name    VARCHAR(150) NOT NULL DEFAULT 'System',
    actor_email   VARCHAR(190) NOT NULL DEFAULT '',
    actor_role    VARCHAR(32)  NOT NULL DEFAULT 'system',
    category      VARCHAR(32)  NOT NULL DEFAULT 'system',
    action        VARCHAR(64)  NOT NULL,
    severity      VARCHAR(16)  NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    target_type   VARCHAR(48)  NOT NULL DEFAULT '',
    target_id     VARCHAR(120) NOT NULL DEFAULT '',
    target_label  VARCHAR(200) NOT NULL DEFAULT '',
    details       TEXT         NOT NULL DEFAULT '',
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    ip_address    VARCHAR(64)  NOT NULL DEFAULT '',
    user_agent    VARCHAR(300) NOT NULL DEFAULT '',
    portal        VARCHAR(48)  NOT NULL DEFAULT '',
    http_method   VARCHAR(12)  NOT NULL DEFAULT '',
    path          VARCHAR(255) NOT NULL DEFAULT '',
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Foreign key, filter, and composite sort indexes for audit_logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at        ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created     ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_session_created   ON audit_logs (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category_created  ON audit_logs (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created    ON audit_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_severity_created  ON audit_logs (severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ip_created        ON audit_logs (ip_address, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target            ON audit_logs (target_type, target_id);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/010_add_user_avatar.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — User profile avatar support
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';

-- ------------------------------------------------------------------------------
-- Migration: builder_db/011_add_admin_role_system_errors_and_attachments.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Four account types, system error monitoring and
-- ticket screenshots
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- Account types (users.role):
--   leadtech  Super Admin (Lead Tech). Creates Admin accounts, monitors SynqWeb
--             itself (system errors, health, audit logs, system settings) and
--             approves developer specialty changes.
--   admin     Admin. Creates Developer and End User accounts, creates and
--             manages the system projects, assigns reported tickets.
--   dev       Developer. Fixes the tickets an Admin assigned to them.
--   enduser   End User. Reports bugs and errors in the systems they use, with a
--             description and screenshots.
--
-- system_errors:       server errors (HTTP 5xx, unhandled promise rejections)
--                      and browser errors from the portals. Repeats of an open
--                      error are counted on one row (fingerprint), so a noisy
--                      bug does not flood the System Monitor.
-- ticket_attachments:  screenshots attached to a ticket, kept in the database so
--                      any app instance behind a load balancer can serve them.
-- ==============================================================================

-- Allow the Admin role (safe to run again: the old check is dropped first)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('leadtech', 'admin', 'dev', 'enduser'));

-- The demo account "admin" becomes the Admin. Every other Lead Tech account is
-- a Super Admin; saved module lists are cleared because the module sets changed.
-- The demo display names change with them ("Lead Engineer" was used twice).
UPDATE users
   SET role = 'admin', role_label = 'Admin', specialty = '', allowed_modules = '{}'::TEXT[],
       display_name = CASE WHEN display_name = 'Lead Engineer' THEN 'System Admin' ELSE display_name END,
       updated_at = CURRENT_TIMESTAMP
 WHERE id = 'usr-admin' AND role = 'leadtech' AND is_main = FALSE;

UPDATE users
   SET role_label = CASE WHEN role_label IN ('Lead Tech', 'Admin') THEN 'Super Admin' ELSE role_label END,
       display_name = CASE WHEN is_main AND display_name = 'Main Admin' THEN 'Main Super Admin' ELSE display_name END,
       allowed_modules = '{}'::TEXT[],
       updated_at = CURRENT_TIMESTAMP
 WHERE role = 'leadtech';

-- ------------------------------------------------------------------------------
-- System errors
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_errors (
    id            BIGSERIAL    PRIMARY KEY,
    fingerprint   VARCHAR(64)  NOT NULL,
    source        VARCHAR(16)  NOT NULL CHECK (source IN ('server', 'client')),
    message       VARCHAR(500) NOT NULL,
    detail        TEXT         NOT NULL DEFAULT '',
    http_method   VARCHAR(12)  NOT NULL DEFAULT '',
    path          VARCHAR(255) NOT NULL DEFAULT '',
    status_code   SMALLINT,
    occurrences   INTEGER      NOT NULL DEFAULT 1 CHECK (occurrences >= 1),
    user_id       VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    user_role     VARCHAR(32)  NOT NULL DEFAULT '',
    portal        VARCHAR(48)  NOT NULL DEFAULT '',
    ip_address    VARCHAR(64)  NOT NULL DEFAULT '',
    user_agent    VARCHAR(300) NOT NULL DEFAULT '',
    resolved_at   TIMESTAMP,
    resolved_by   VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One open row per distinct error; a repeat increments occurrences instead
CREATE UNIQUE INDEX IF NOT EXISTS uq_system_errors_open_fingerprint
    ON system_errors (fingerprint) WHERE resolved_at IS NULL;

-- System Monitor list: newest activity first, optionally by source; open errors
CREATE INDEX IF NOT EXISTS idx_system_errors_last_seen        ON system_errors (last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_errors_source_last_seen ON system_errors (source, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_errors_open_last_seen
    ON system_errors (last_seen_at DESC) WHERE resolved_at IS NULL;

-- Foreign keys
CREATE INDEX IF NOT EXISTS idx_system_errors_user_id     ON system_errors (user_id);
CREATE INDEX IF NOT EXISTS idx_system_errors_resolved_by ON system_errors (resolved_by);

-- ------------------------------------------------------------------------------
-- Ticket screenshots
--
-- ticket_id has no foreign key on purpose: the workspace store saves tickets by
-- deleting and re-inserting them (same ids), and ON DELETE CASCADE would erase
-- every screenshot on each save. Deleting a ticket deletes its screenshots in
-- the ticket controller instead.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ticket_attachments (
    id           VARCHAR(64)  PRIMARY KEY,
    ticket_id    VARCHAR(64)  NOT NULL,
    file_name    VARCHAR(160) NOT NULL,
    mime_type    VARCHAR(32)  NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
    size_bytes   INTEGER      NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 3145728),
    content      BYTEA        NOT NULL,
    uploaded_by  VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- A ticket's screenshots in order (also the lookup by ticket), and foreign key
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket_created ON ticket_attachments (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_uploaded_by    ON ticket_attachments (uploaded_by);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/012_add_enduser_sub_accounts.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- SynqWeb Ticketing System — Sub End User accounts (project testers)
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- A main End User can add "sub end user" accounts that test one project:
--   parent_user_id     the End User who added the account (NULL for everyone
--                      else). It becomes NULL if that End User is removed; the
--                      account stays limited by tester_project_id.
--   tester_project_id  the one project the account tests and reports on.
--
-- tester_project_id has no foreign key on purpose: saving the workspace
-- deletes and re-inserts every project row (workspaceStore.js), and a
-- foreign key would clear or block it on every save. The application treats
-- an id that no longer matches a project as "no project".
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS parent_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS tester_project_id VARCHAR(64);

-- "My sub end users for this project" (parent first, so it also serves the foreign key)
CREATE INDEX IF NOT EXISTS idx_users_parent_tester_project ON users (parent_user_id, tester_project_id);
CREATE INDEX IF NOT EXISTS idx_users_tester_project_id     ON users (tester_project_id);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/014_drop_project_sites.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 014: Remove hosted project folders
--
-- Projects are opened through their URL again, so the folder upload tables an
-- earlier build added (project_sites, project_site_files) are no longer used.
-- IF EXISTS keeps this a no-op on databases that never had them.
-- ------------------------------------------------------------------------------
DROP TABLE IF EXISTS project_site_files;
DROP TABLE IF EXISTS project_sites;

-- ------------------------------------------------------------------------------
-- Migration: builder_db/018_add_user_bio.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 018: Profile description
--
-- A short text developers write about themselves on Profile & Availability.
-- Numbers 015 to 017 are reserved for the portfolio work (see
-- docs/portfolio-roadmap.md), so this one skips ahead.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS bio VARCHAR(500) NOT NULL DEFAULT '';

-- ------------------------------------------------------------------------------
-- Migration: builder_db/019_add_user_profile_completed_at.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 019: One-time profile setup
--
-- When a developer finished setting up their profile. While it is NULL the Dev
-- Portal shows the setup screen instead of the workspace; once set it is never
-- cleared, so the screen does not come back.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS profile_completed_at TIMESTAMP;

-- Developers who already wrote a description have done the setup
UPDATE users
   SET profile_completed_at = CURRENT_TIMESTAMP
 WHERE role = 'dev' AND bio <> '' AND profile_completed_at IS NULL;

-- ------------------------------------------------------------------------------
-- Migration: builder_db/020_create_developer_profiles.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 020: Developer profile setup in its own table
--
-- developer_profiles holds what a developer fills in on the one-time setup screen
-- of the Dev Portal: photo, description, and when they finished. A row exists only
-- once the setup is done, so "no row" means the setup screen must show.
--
-- Name, username and email stay in users: every account signs in with them. Work
-- settings (capacity, availability) stay in team_profiles.
--
-- Replaces the users columns from 018 and 019; their data is moved first.
-- ==============================================================================

-- user_id is both the primary key and the foreign key, so it is already indexed
CREATE TABLE IF NOT EXISTS developer_profiles (
    user_id       VARCHAR(64)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_url    TEXT         NOT NULL DEFAULT '',
    bio           VARCHAR(500) NOT NULL DEFAULT '',
    completed_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO developer_profiles (user_id, avatar_url, bio, completed_at, updated_at)
SELECT id, avatar_url, bio, profile_completed_at, updated_at
  FROM users
 WHERE role = 'dev' AND profile_completed_at IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- A developer's photo now lives in developer_profiles only
UPDATE users
   SET avatar_url = ''
 WHERE avatar_url <> '' AND id IN (SELECT user_id FROM developer_profiles);

ALTER TABLE users DROP COLUMN IF EXISTS profile_completed_at;
ALTER TABLE users DROP COLUMN IF EXISTS bio;

-- ------------------------------------------------------------------------------
-- Migration: builder_db/021_create_developer_portfolio_profiles.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 021: Persist each developer's portfolio-specific personal information
--
-- This data is separate from ticket records and the developer's sign-in profile.
-- user_id is also the primary key, so it is indexed by the primary-key index.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS developer_portfolio_profiles (
    user_id              VARCHAR(64) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name            VARCHAR(100) NOT NULL,
    professional_title   VARCHAR(100) NOT NULL,
    profile_picture      TEXT NOT NULL,
    email                VARCHAR(254) NOT NULL,
    contact_number       VARCHAR(40) NOT NULL,
    location             VARCHAR(100) NOT NULL,
    bio                  VARCHAR(500) NOT NULL,
    technical_skills     TEXT[] NOT NULL,
    created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------------------
-- Migration: builder_db/022_merge_developer_profiles_into_portfolio.sql
-- ------------------------------------------------------------------------------

-- ==============================================================================
-- 022: One table for a developer's own profile
--
-- The one-time setup screen of the Dev Portal (photo and description, migration
-- 020) and the Portfolio form (migration 021) described the same person in two
-- tables. Both now live in developer_portfolio_profiles:
--
--   profile_picture, bio   shared: the setup screen, Profile & Availability and
--                          the Portfolio form all read and save the same values
--   setup_completed_at     when the one-time setup was finished. NULL means the
--                          setup screen must show; once set it is never cleared
--   other columns          Portfolio form only; empty until it is saved
--
-- A row can now exist before the Portfolio form is saved, so its columns default
-- to empty values. The rows of developer_profiles are moved in, then it is dropped.
-- Safe to run again: synqweb.sql re-runs 020, which recreates an empty
-- developer_profiles, and this file moves nothing and drops it again.
-- ==============================================================================

ALTER TABLE developer_portfolio_profiles
    ALTER COLUMN full_name          SET DEFAULT '',
    ALTER COLUMN professional_title SET DEFAULT '',
    ALTER COLUMN profile_picture    SET DEFAULT '',
    ALTER COLUMN email              SET DEFAULT '',
    ALTER COLUMN contact_number     SET DEFAULT '',
    ALTER COLUMN location           SET DEFAULT '',
    ALTER COLUMN bio                SET DEFAULT '',
    ALTER COLUMN technical_skills   SET DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS setup_completed_at TIMESTAMP;

-- A Portfolio form saved after the setup holds the newer photo and description:
-- keep those and only fill in what is empty.
INSERT INTO developer_portfolio_profiles (user_id, profile_picture, bio, setup_completed_at, created_at, updated_at)
SELECT user_id, avatar_url, bio, completed_at, completed_at, updated_at
  FROM developer_profiles
ON CONFLICT (user_id) DO UPDATE SET
    profile_picture    = CASE WHEN developer_portfolio_profiles.profile_picture = ''
                              THEN EXCLUDED.profile_picture
                              ELSE developer_portfolio_profiles.profile_picture END,
    bio                = CASE WHEN developer_portfolio_profiles.bio = ''
                              THEN EXCLUDED.bio
                              ELSE developer_portfolio_profiles.bio END,
    setup_completed_at = COALESCE(developer_portfolio_profiles.setup_completed_at, EXCLUDED.setup_completed_at);

DROP TABLE IF EXISTS developer_profiles;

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
-- Demo sign-ins (change these before any real deployment).
-- Sign in with either the email or the username.
--   Role         Email                      Username         Password
--   Super Admin  admin@gmail.com            admin@gmail.com  password  (main account)
--   Super Admin  leadtech@synqweb.local     leadtech         lead123   (Lead Tech)
--   Admin        admin@synqweb.local        admin            admin123
--   Developer    alex.rivera@synqweb.local  dev              dev123    (Backend Dev)
--   End User     enduser@synqweb.local      enduser          user123   (reports issues)
-- password_hash format: "<salt hex>:<scrypt key hex>" (userStore.hashPassword).
-- ==============================================================================

INSERT INTO users (id, username, email, password_hash, display_name, role, role_label, specialty, status, is_main)
VALUES
    ('usr-admin-main', 'admin@gmail.com', 'admin@gmail.com', 'ea46999c4e5aa01c4ebd2ec24adb1072:90d293244be037e54b73fd0818ca30f709de4e73accfcc4e53d1d7b5baf7b418a08dadf2f79c50eaa8de47c8d0e8b07c5874d1aaa73f6a6601c3ce6c820ad5c9', 'Main Super Admin', 'leadtech', 'Super Admin', 'Platform', 'active', TRUE),
    ('usr-leadtech', 'leadtech', 'leadtech@synqweb.local', 'c340674a2d654104d1d129ffc739efec:32ab17a3f45c94c16a89f69462c3a6de15fd55a4cfbaf05d9c5c1ce22cf43c1a84487c716aae8d675e6e18268490926cbfdabb780bc607115ae57f8ba698f52c', 'Lead Engineer', 'leadtech', 'Super Admin', 'Operations', 'active', FALSE),
    ('usr-admin', 'admin', 'admin@synqweb.local', '206b1841366ae88e2dd977624198a6be:0b516d1a655f5ee5556000858704c17cbb736855b6d3c22296243921acf4a42de472a7fdcdeb8716db3eb3077a8a202819f32477cad3054f65363dbd18060dee', 'System Admin', 'admin', 'Admin', '', 'active', FALSE),
    ('usr-dev-alex', 'dev', 'alex.rivera@synqweb.local', 'ad30047360d5da9f98a014ea1688879e:b9718e19156dc0022fbc233c739ecb36be3b0b5ce112492e87904b6e59a55ec5e162dfaa74379c780a851a7775979b4d22f578b170b6ec04db9cb0ed49d48eee', 'Alex Rivera', 'dev', 'Backend Dev', 'Backend', 'active', FALSE),
    ('usr-enduser-demo', 'enduser', 'enduser@synqweb.local', 'b130e14d0fe520b45d15229fd0b7ae2e:bd2389ba8d421242caeed138081d334b91d0bd0bdf6451407460502e875bee4afac7993011e9ff8eeb734edbe8f41eb21625f57ab1f7977322a9eb8d3a7e048b', 'Jamie Santos', 'enduser', 'End User', '', 'active', FALSE)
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
