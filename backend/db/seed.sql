-- Development seed data for the ticketing schema.
-- Run with: npm run db:seed   (refuses to overwrite data unless -- --force)
--
-- All seeded accounts use the password: Password123!
-- This is development data only. Never load it into production.

BEGIN;

-- Preserve the historical timestamps supplied below instead of letting the
-- triggers stamp every row with NOW(). The status-history trigger is disabled
-- because this seed inserts the complete history explicitly.
ALTER TABLE tickets DISABLE TRIGGER tickets_log_initial_status;
ALTER TABLE tickets DISABLE TRIGGER tickets_set_updated_at;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
INSERT INTO app_users (
  user_id, full_name, email, password_hash, role, is_active, created_at, updated_at
) VALUES
  (1, 'Maya Chen',     'maya.chen@example.com',     '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'tester',        TRUE,  NOW() - INTERVAL '90 days', NOW() - INTERVAL '90 days'),
  (2, 'Daniel Okafor', 'daniel.okafor@example.com', '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'tester',        TRUE,  NOW() - INTERVAL '80 days', NOW() - INTERVAL '80 days'),
  (3, 'Priya Raman',   'priya.raman@example.com',   '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'lead_engineer', TRUE,  NOW() - INTERVAL '120 days', NOW() - INTERVAL '120 days'),
  (4, 'Luis Ortega',   'luis.ortega@example.com',   '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'developer',     TRUE,  NOW() - INTERVAL '100 days', NOW() - INTERVAL '100 days'),
  (5, 'Aisha Bello',   'aisha.bello@example.com',   '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'developer',     TRUE,  NOW() - INTERVAL '75 days', NOW() - INTERVAL '75 days'),
  (6, 'Tom Novak',     'tom.novak@example.com',     '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'developer',     TRUE,  NOW() - INTERVAL '60 days', NOW() - INTERVAL '60 days'),
  (7, 'Grace Kim',     'grace.kim@example.com',     '$2b$12$/uWi42msqOqfTFj3LW6hgO1QoHNScffdwUozUhHobtjhIKAv.NDIO', 'developer',     FALSE, NOW() - INTERVAL '60 days', NOW() - INTERVAL '30 days');

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
INSERT INTO projects (project_id, project_name, project_description, created_by, created_at) VALUES
  (1, 'SynqWeb Portal', 'Customer-facing web portal for support tickets and account management.', 3, NOW() - INTERVAL '120 days'),
  (2, 'SynqWeb Mobile', 'React Native companion app for iOS and Android.', 3, NOW() - INTERVAL '100 days');

-- ---------------------------------------------------------------------------
-- Tickets
-- Inserted in their final state; history is inserted explicitly below.
-- ---------------------------------------------------------------------------
INSERT INTO tickets (
  ticket_id, ticket_number, project_id, title, description,
  reported_by, assigned_to, assigned_by, status, severity, priority,
  environment, browser, operating_system,
  steps_to_reproduce, expected_result, actual_result, resolution_summary,
  created_at, updated_at, resolved_at, closed_at
) VALUES
  (1, 'BUG-0001', 1,
   'Login fails after password reset',
   'Users who complete the password reset flow are redirected back to the login page in a loop.',
   1, 4, 3, 'in_progress', 'high', 'urgent',
   'Staging', 'Chrome 131', 'Windows 11',
   E'1. Request a password reset for an active account.\n2. Open the emailed reset link.\n3. Enter a new password and submit.',
   'The user is signed in and lands on the dashboard.',
   'The browser loops between /reset-password and /login.',
   NULL,
   NOW() - INTERVAL '10 days', NOW() - INTERVAL '2 days', NULL, NULL),

  (2, 'BUG-0002', 1,
   'Session expires immediately on Safari',
   'Safari users are logged out as soon as they navigate between pages.',
   2, 5, 3, 'closed', 'medium', 'normal',
   'Production', 'Safari 18', 'macOS 15',
   E'1. Sign in on Safari 18.\n2. Navigate to any second page.',
   'The session persists for the configured 24 hours.',
   'The user is redirected to the login screen on the next request.',
   'Refresh cookie was issued with SameSite=Strict; changed to Lax so top-level navigation keeps the session.',
   NOW() - INTERVAL '20 days', NOW() - INTERVAL '14 days',
   NOW() - INTERVAL '15 days', NOW() - INTERVAL '14 days'),

  (3, 'BUG-0003', 2,
   'Push notifications not delivered on Android',
   'Android devices do not receive push notifications while the app is backgrounded.',
   1, NULL, NULL, 'under_review', 'critical', 'high',
   'Production', 'Chrome Mobile 131', 'Android 15',
   E'1. Install the Android app.\n2. Enable notifications.\n3. Background the app and trigger a test alert.',
   'A push notification appears in the system tray.',
   'No notification is delivered; the server reports a successful send.',
   NULL,
   NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', NULL, NULL),

  (4, 'BUG-0004', 1,
   'CSV export truncates unicode characters',
   'Exports containing emoji or CJK characters are cut off mid-string.',
   2, 5, 3, 'pending', 'medium', 'normal',
   'Production', 'Firefox 133', 'Ubuntu 24.04',
   E'1. Create a ticket whose title contains an emoji.\n2. Export the ticket list as CSV.\n3. Open the file in a UTF-8 editor.',
   'The full title is preserved in the CSV.',
   'The row is truncated at the first multi-byte character.',
   NULL,
   NOW() - INTERVAL '7 days', NOW() - INTERVAL '1 day', NULL, NULL),

  (5, 'BUG-0005', 2,
   'App crashes when uploading large images',
   'Selecting a photo larger than 12 MB crashes the iOS app during upload.',
   1, 6, 3, 'resolved', 'high', 'high',
   'Staging', 'Safari 18', 'iOS 18',
   E'1. Open the new-ticket form on iOS.\n2. Attach a 15 MB photo.\n3. Submit.',
   'The image is compressed and the ticket is submitted.',
   'The app exits unexpectedly while preparing the upload.',
   'Images are downscaled to 2048px and re-encoded before upload.',
   NOW() - INTERVAL '9 days', NOW() - INTERVAL '3 days',
   NOW() - INTERVAL '3 days', NULL),

  (6, 'BUG-0006', 1,
   'Tooltip overlaps validation message',
   'The helper tooltip covers the inline validation text on narrow screens.',
   2, NULL, NULL, 'open', 'low', 'low',
   'Development', 'Edge 131', 'Windows 11',
   E'1. Open the ticket form at 360px width.\n2. Submit an empty title.\n3. Focus the tooltip icon.',
   'The tooltip and validation message remain readable.',
   'The tooltip overlaps the validation text.',
   NULL,
   NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day', NULL, NULL),

  (7, 'BUG-0007', 1,
   'Logout does not revoke refresh token',
   'A refresh token remains valid after logout until it expires.',
   1, 4, 3, 'reopened', 'high', 'urgent',
   'Production', 'Chrome 131', 'Windows 11',
   E'1. Sign in.\n2. Log out.\n3. Replay the previous refresh token with curl.',
   'The replay is rejected with 401.',
   'The refresh token still issues a new access token.',
   'Token revocation was initially moved to the shared Postgres store, but the fix regressed after a deploy.',
   NOW() - INTERVAL '30 days', NOW() - INTERVAL '5 days', NULL, NULL);

-- ---------------------------------------------------------------------------
-- Assignment history (includes one reassignment on ticket 4)
-- ---------------------------------------------------------------------------
INSERT INTO ticket_assignments (
  ticket_id, assigned_to, assigned_by, assigned_at, unassigned_at, assignment_note
) VALUES
  (1, 4, 3, NOW() - INTERVAL '9 days',              NULL,              'Initial assignment'),
  (2, 5, 3, NOW() - INTERVAL '19 days',             NULL,              'Initial assignment'),
  (4, 4, 3, NOW() - INTERVAL '6 days',              NOW() - INTERVAL '5 days', 'Initial assignment'),
  (4, 5, 3, NOW() - INTERVAL '5 days',              NULL,              'Reassigned after workload review'),
  (5, 6, 3, NOW() - INTERVAL '8 days',              NULL,              'Initial assignment'),
  (7, 4, 3, NOW() - INTERVAL '29 days',             NULL,              'Initial assignment');

-- ---------------------------------------------------------------------------
-- Comments: troubleshooting, findings, resolutions and discussion
-- ---------------------------------------------------------------------------
INSERT INTO ticket_comments (ticket_id, user_id, comment_type, content, created_at, updated_at) VALUES
  (1, 4, 'troubleshooting', 'Reproduced on a clean Chrome profile. Clearing cookies makes the loop disappear for one request, so the reset transaction is not being committed before the redirect.', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days'),
  (1, 4, 'finding', 'Root cause: the reset handler rotates the session id but reads the old session afterwards. The redirect target still points at the pre-rotation session, so the browser bounces back to /login.', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days'),
  (1, 3, 'comment', 'Please add a regression test that covers the reset flow before we close this out.', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days'),

  (2, 5, 'troubleshooting', 'Reproduced on Safari 17 and 18 only. Chrome and Firefox keep the session across navigation. Inspected the Set-Cookie headers on both browsers.', NOW() - INTERVAL '18 days', NOW() - INTERVAL '18 days'),
  (2, 5, 'finding', 'The refresh cookie was set with SameSite=Strict. Safari drops it on top-level cross-site navigation, which logs the user out immediately.', NOW() - INTERVAL '17 days', NOW() - INTERVAL '17 days'),
  (2, 5, 'resolution', 'Changed the refresh cookie to SameSite=Lax and added a browser matrix to the auth test suite. Verified on Safari 18 and iOS 18.', NOW() - INTERVAL '15 days', NOW() - INTERVAL '15 days'),

  (4, 4, 'troubleshooting', 'Exported a fixture with emoji and CJK titles. The file is valid UTF-8 up to the first multi-byte character, then the row ends.', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days'),
  (4, 5, 'comment', 'Requested the original CSV from the reporter so we can confirm the encoding of the source data.', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (4, 5, 'finding', 'The streaming encoder writes one byte per character and splits surrogate pairs. Switching to a UTF-8 aware encoder fixes the truncation.', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),

  (5, 6, 'finding', 'The iOS 18 image picker returns HEIC files, and the uploader reads them at full resolution. Memory usage spikes past the 256 MB limit.', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'),
  (5, 6, 'resolution', 'Downscale photos to 2048px and re-encode as JPEG before upload. Verified with 15 MB and 25 MB HEIC files on an iPhone 14.', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),

  (7, 4, 'finding', 'Revocation was stored in an in-process Map, so only the instance that handled the logout rejected the token. Other instances accepted replayed refresh tokens.', NOW() - INTERVAL '26 days', NOW() - INTERVAL '26 days'),
  (7, 4, 'resolution', 'Moved the revoked-token list into Postgres so every instance sees the same state. Added a regression test that replays a token against a second worker.', NOW() - INTERVAL '21 days', NOW() - INTERVAL '21 days'),
  (7, 3, 'comment', 'The issue returned after the last deploy. Reopening and assigning back to Luis to confirm the migration is applied in production.', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days');

-- ---------------------------------------------------------------------------
-- Status history (initial rows included because the trigger is disabled)
-- ---------------------------------------------------------------------------
INSERT INTO ticket_status_history (
  ticket_id, changed_by, previous_status, new_status, change_note, changed_at
) VALUES
  (1, 1, NULL, 'open', 'Ticket created', NOW() - INTERVAL '10 days'),
  (1, 3, 'open', 'under_review', 'Triaged during the daily bug review', NOW() - INTERVAL '9 days 12 hours'),
  (1, 3, 'under_review', 'assigned', 'Assigned to Luis for investigation', NOW() - INTERVAL '9 days'),
  (1, 4, 'assigned', 'in_progress', 'Started reproduction', NOW() - INTERVAL '8 days'),

  (2, 2, NULL, 'open', 'Ticket created', NOW() - INTERVAL '20 days'),
  (2, 3, 'open', 'under_review', 'Triaged as a session configuration issue', NOW() - INTERVAL '19 days 12 hours'),
  (2, 3, 'under_review', 'assigned', 'Assigned to Aisha', NOW() - INTERVAL '19 days'),
  (2, 5, 'assigned', 'in_progress', 'Investigating Safari cookie handling', NOW() - INTERVAL '18 days'),
  (2, 5, 'in_progress', 'resolved', 'Fix deployed to production', NOW() - INTERVAL '15 days'),
  (2, 3, 'resolved', 'closed', 'Verified by the reporter on Safari 18', NOW() - INTERVAL '14 days'),

  (3, 1, NULL, 'open', 'Ticket created', NOW() - INTERVAL '2 days'),
  (3, 3, 'open', 'under_review', 'Reviewing severity before assignment', NOW() - INTERVAL '1 day'),

  (4, 2, NULL, 'open', 'Ticket created', NOW() - INTERVAL '7 days'),
  (4, 3, 'open', 'under_review', 'Confirmed as a data export defect', NOW() - INTERVAL '6 days 12 hours'),
  (4, 3, 'under_review', 'assigned', 'Assigned to Luis', NOW() - INTERVAL '6 days'),
  (4, 4, 'assigned', 'in_progress', 'Reproducing with UTF-8 fixtures', NOW() - INTERVAL '5 days'),
  (4, 5, 'in_progress', 'pending', 'Waiting on the reporter original file', NOW() - INTERVAL '2 days'),

  (5, 1, NULL, 'open', 'Ticket created', NOW() - INTERVAL '9 days'),
  (5, 3, 'open', 'under_review', 'High priority upload crash', NOW() - INTERVAL '8 days 12 hours'),
  (5, 3, 'under_review', 'assigned', 'Assigned to Tom', NOW() - INTERVAL '8 days'),
  (5, 6, 'assigned', 'in_progress', 'Profiling memory usage during upload', NOW() - INTERVAL '7 days'),
  (5, 6, 'in_progress', 'resolved', 'HEIC images are now downscaled and re-encoded', NOW() - INTERVAL '3 days'),

  (6, 2, NULL, 'open', 'Ticket created', NOW() - INTERVAL '1 day'),

  (7, 1, NULL, 'open', 'Ticket created', NOW() - INTERVAL '30 days'),
  (7, 3, 'open', 'under_review', 'Security relevant, prioritised for review', NOW() - INTERVAL '29 days 12 hours'),
  (7, 3, 'under_review', 'assigned', 'Assigned to Luis', NOW() - INTERVAL '29 days'),
  (7, 4, 'assigned', 'in_progress', 'Reproducing with a replayed refresh token', NOW() - INTERVAL '28 days'),
  (7, 4, 'in_progress', 'resolved', 'Revocation moved to the Postgres store', NOW() - INTERVAL '21 days'),
  (7, 3, 'resolved', 'closed', 'Verified against two app instances', NOW() - INTERVAL '18 days'),
  (7, 1, 'closed', 'reopened', 'Issue reproduced again after the latest deploy', NOW() - INTERVAL '5 days');

-- ---------------------------------------------------------------------------
-- Advance identity sequences past the explicit ids used above
-- ---------------------------------------------------------------------------
SELECT setval(pg_get_serial_sequence('app_users', 'user_id'), (SELECT MAX(user_id) FROM app_users));
SELECT setval(pg_get_serial_sequence('projects', 'project_id'), (SELECT MAX(project_id) FROM projects));
SELECT setval(pg_get_serial_sequence('tickets', 'ticket_id'), (SELECT MAX(ticket_id) FROM tickets));
SELECT setval('ticket_number_seq', (SELECT MAX(split_part(ticket_number, '-', 2)::BIGINT) FROM tickets));

ALTER TABLE tickets ENABLE TRIGGER tickets_log_initial_status;
ALTER TABLE tickets ENABLE TRIGGER tickets_set_updated_at;

COMMIT;
