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

