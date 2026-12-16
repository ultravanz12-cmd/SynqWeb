-- ==============================================================================
-- SynqWeb Ticketing System — Archive support for tickets
-- Placed in backend/database/migrations/builder_db/ per system SOP.
-- ==============================================================================

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS archived    BOOLEAN   NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_tickets_archived_created
    ON tickets (archived, created_at DESC);

-- Allow archived / unarchived events in ticket_events history
ALTER TABLE ticket_events DROP CONSTRAINT IF EXISTS ticket_events_event_type_check;
ALTER TABLE ticket_events ADD CONSTRAINT ticket_events_event_type_check
    CHECK (event_type IN (
        'reported', 'assigned', 'reassigned', 'priority_changed',
        'started', 'resolved', 'reopened', 'confirmed', 'closed',
        'archived', 'unarchived'
    ));
