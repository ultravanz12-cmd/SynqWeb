-- ==============================================================================
-- SynqWeb Ticketing System — Add Project Logo Column
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '';
