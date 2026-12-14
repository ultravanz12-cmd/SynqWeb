"use strict";

/**
 * Enum values mirrored from the PostgreSQL types in
 * backend/db/migrations/1797000000000_initial_ticketing_schema.sql.
 *
 * They are used for Sequelize validation only; the database types remain the
 * source of truth and are never created or altered by the application.
 */

const USER_ROLES = ["tester", "lead_engineer", "developer"];

const TICKET_STATUSES = [
  "open",
  "under_review",
  "assigned",
  "in_progress",
  "pending",
  "resolved",
  "closed",
  "reopened",
];

const TICKET_SEVERITIES = ["low", "medium", "high", "critical"];

const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"];

const COMMENT_TYPES = ["comment", "troubleshooting", "finding", "resolution"];

module.exports = {
  USER_ROLES,
  TICKET_STATUSES,
  TICKET_SEVERITIES,
  TICKET_PRIORITIES,
  COMMENT_TYPES,
};
