-- ==============================================================================
-- SynqWeb Ticketing System — Add Project URL Column
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS project_url TEXT NOT NULL DEFAULT '';
