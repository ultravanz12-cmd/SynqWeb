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
