-- ==============================================================================
-- SynqWeb Ticketing System — User profile avatar support
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';
