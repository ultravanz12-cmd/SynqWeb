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

