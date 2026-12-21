-- ==============================================================================
-- SynqWeb Ticketing System — Sub End User accounts (project testers)
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- A main End User can add "sub end user" accounts that test one project:
--   parent_user_id     the End User who added the account (NULL for everyone
--                      else). It becomes NULL if that End User is removed; the
--                      account stays limited by tester_project_id.
--   tester_project_id  the one project the account tests and reports on.
--
-- tester_project_id has no foreign key on purpose: saving the workspace
-- deletes and re-inserts every project row (workspaceStore.js), and a
-- foreign key would clear or block it on every save. The application treats
-- an id that no longer matches a project as "no project".
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS parent_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS tester_project_id VARCHAR(64);

-- "My sub end users for this project" (parent first, so it also serves the foreign key)
CREATE INDEX IF NOT EXISTS idx_users_parent_tester_project ON users (parent_user_id, tester_project_id);
CREATE INDEX IF NOT EXISTS idx_users_tester_project_id     ON users (tester_project_id);
