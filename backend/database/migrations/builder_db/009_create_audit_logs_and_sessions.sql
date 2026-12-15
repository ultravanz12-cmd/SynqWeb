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
