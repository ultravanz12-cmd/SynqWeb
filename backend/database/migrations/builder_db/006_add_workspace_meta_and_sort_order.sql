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
