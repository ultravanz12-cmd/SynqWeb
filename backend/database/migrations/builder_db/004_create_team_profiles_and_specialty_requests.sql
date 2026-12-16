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
