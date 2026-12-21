-- ==============================================================================
-- 014: Remove hosted project folders
--
-- Projects are opened through their URL again, so the folder upload tables an
-- earlier build added (project_sites, project_site_files) are no longer used.
-- IF EXISTS keeps this a no-op on databases that never had them.
-- ------------------------------------------------------------------------------
DROP TABLE IF EXISTS project_site_files;
DROP TABLE IF EXISTS project_sites;
