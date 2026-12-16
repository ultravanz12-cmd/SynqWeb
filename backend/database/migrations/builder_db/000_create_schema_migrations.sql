-- ==============================================================================
-- SynqWeb Ticketing System — Migration bookkeeping
-- Placed in backend/database/migrations/builder_db/ per system SOP.
--
-- backend/database/migrate.js records every file in this folder here once it
-- has run, and applies the ones not yet recorded when the server starts (or on
-- demand with: npm run db:migrate). Every migration is safe to run again, so a
-- database built earlier from synqweb.sql is brought up to date without losing
-- data.
--
-- filename is the primary key, which is the only lookup the runner makes.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
    filename    VARCHAR(255) PRIMARY KEY,
    applied_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
