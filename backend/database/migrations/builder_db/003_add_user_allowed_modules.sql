-- ==============================================================================
-- SynqWeb Ticketing System — Per-user module access
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- settingsController saves `allowedModules` for each user (which dashboard
-- modules they may open). An empty array means "use the role's defaults"
-- (see getDefaultModulesForUser in backend/database/userStore.js).
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS allowed_modules TEXT[] NOT NULL DEFAULT '{}'::TEXT[];
