-- ==============================================================================
-- SynqWeb Ticketing System — Demo seed data
-- Kept in backend/database/seeders/ per system SOP. Mirrors the JSON stores in
-- backend/database/data/ so PostgreSQL starts with the same records.
--
-- Safe to run more than once: ON CONFLICT DO NOTHING keeps existing rows
-- (including any edits made in the app) instead of overwriting them.
--
-- Demo sign-ins (change these before any real deployment).
-- Sign in with either the email or the username.
--   Role         Email                      Username         Password
--   Super Admin  admin@gmail.com            admin@gmail.com  password  (main account)
--   Super Admin  leadtech@synqweb.local     leadtech         lead123   (Lead Tech)
--   Admin        admin@synqweb.local        admin            admin123
--   Developer    alex.rivera@synqweb.local  dev              dev123    (Backend Dev)
--   End User     enduser@synqweb.local      enduser          user123   (reports issues)
-- password_hash format: "<salt hex>:<scrypt key hex>" (userStore.hashPassword).
-- ==============================================================================

INSERT INTO users (id, username, email, password_hash, display_name, role, role_label, specialty, status, is_main)
VALUES
    ('usr-admin-main', 'admin@gmail.com', 'admin@gmail.com', 'ea46999c4e5aa01c4ebd2ec24adb1072:90d293244be037e54b73fd0818ca30f709de4e73accfcc4e53d1d7b5baf7b418a08dadf2f79c50eaa8de47c8d0e8b07c5874d1aaa73f6a6601c3ce6c820ad5c9', 'Main Super Admin', 'leadtech', 'Super Admin', 'Platform', 'active', TRUE),
    ('usr-leadtech', 'leadtech', 'leadtech@synqweb.local', 'c340674a2d654104d1d129ffc739efec:32ab17a3f45c94c16a89f69462c3a6de15fd55a4cfbaf05d9c5c1ce22cf43c1a84487c716aae8d675e6e18268490926cbfdabb780bc607115ae57f8ba698f52c', 'Lead Engineer', 'leadtech', 'Super Admin', 'Operations', 'active', FALSE),
    ('usr-admin', 'admin', 'admin@synqweb.local', '206b1841366ae88e2dd977624198a6be:0b516d1a655f5ee5556000858704c17cbb736855b6d3c22296243921acf4a42de472a7fdcdeb8716db3eb3077a8a202819f32477cad3054f65363dbd18060dee', 'System Admin', 'admin', 'Admin', '', 'active', FALSE),
    ('usr-dev-alex', 'dev', 'alex.rivera@synqweb.local', 'ad30047360d5da9f98a014ea1688879e:b9718e19156dc0022fbc233c739ecb36be3b0b5ce112492e87904b6e59a55ec5e162dfaa74379c780a851a7775979b4d22f578b170b6ec04db9cb0ed49d48eee', 'Alex Rivera', 'dev', 'Backend Dev', 'Backend', 'active', FALSE),
    ('usr-enduser-demo', 'enduser', 'enduser@synqweb.local', 'b130e14d0fe520b45d15229fd0b7ae2e:bd2389ba8d421242caeed138081d334b91d0bd0bdf6451407460502e875bee4afac7993011e9ff8eeb734edbe8f41eb21625f57ab1f7977322a9eb8d3a7e048b', 'Jamie Santos', 'enduser', 'End User', '', 'active', FALSE)
ON CONFLICT DO NOTHING;

INSERT INTO app_settings (setting_key, setting_value)
VALUES
    ('appName', 'SynqWeb'),
    ('defaultSlaHours', '4'),
    ('sessionTimeoutMinutes', '60'),
    ('requireStrongPasswords', 'false'),
    ('allowSelfRegistration', 'false'),
    ('maintenanceMode', 'false')
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO projects (id, project_code, name, client_name, lead_name, status, priority, progress_pct, due_date, description)
VALUES
    ('prj-synq-01', 'PRJ-101', 'Checkout Auth & SSO Hardening', 'FinPay Core', 'Alex Rivera', 'active', 'critical', 72, '2026-12-22', 'Resolve checkout token refresh race conditions and enforce strict CSRF/session rotation.'),
    ('prj-synq-02', 'PRJ-102', 'Mobile Responsive Portal Redesign', 'SynqWeb Internal', 'Maya Lin', 'in_review', 'high', 90, '2026-12-18', 'Upgrade dashboard tables, drawers, and WCAG AA contrast across mobile viewports.'),
    ('prj-synq-03', 'PRJ-103', 'PostgreSQL Indexing & Query Batching', 'DataOps Suite', 'Sarah Chen', 'completed', 'medium', 100, '2026-12-10', 'Eliminated N+1 queries and added composite indexes on builder_db ticket tables.')
ON CONFLICT DO NOTHING;

INSERT INTO portfolio_items (id, project_id, title, category, owner_name, ticket_ref, impact_summary, status)
VALUES
    ('prt-synq-01', 'prj-synq-03', 'Zero-Downtime DB Pool & N+1 Elimination', 'Backend', 'Sarah Chen', 'TCK-1021', 'Reduced P95 ticket list latency from 420ms to 38ms across 50k records.', 'featured'),
    ('prt-synq-02', 'prj-synq-02', 'Accessible Triage & SLA Dashboard UI', 'Frontend', 'Maya Lin', 'TCK-1018', 'Full keyboard navigation, Ctrl+K search, and WCAG 2.1 AA compliance.', 'verified'),
    ('prt-synq-03', 'prj-synq-01', 'Scrypt Credential Hashing & Stateless Health Probes', 'Security', 'Alex Rivera', 'TCK-1012', 'Non-blocking async scrypt auth with graceful SIGTERM load-balancer drain.', 'verified')
ON CONFLICT DO NOTHING;
