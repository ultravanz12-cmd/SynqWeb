-- ==============================================================================
-- 018: Profile description
--
-- A short text developers write about themselves on Profile & Availability.
-- Numbers 015 to 017 are reserved for the portfolio work (see
-- docs/portfolio-roadmap.md), so this one skips ahead.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS bio VARCHAR(500) NOT NULL DEFAULT '';
