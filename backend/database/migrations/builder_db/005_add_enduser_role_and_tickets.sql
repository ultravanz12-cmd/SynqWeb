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
-- 'admin' is listed too: migration 010 adds that role, and synqweb.sql runs every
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
