"use strict";

const express = require("express");
const { ALL_ROLES, requireAuth } = require("../middleware/auth");
const {
  ingestClientEvents,
  getAuditLogs,
  getAuditSessions,
  exportAuditLogsCsv,
} = require("../controllers/auditController");

const router = express.Router();

// Any signed-in portal can record its own UI/view/click events
router.post("/events", requireAuth(...ALL_ROLES), ingestClientEvents);

// Viewing and exporting audit logs & sessions is for the Super Admin (Lead Tech)
router.get("/logs", requireAuth("leadtech"), getAuditLogs);
router.get("/sessions", requireAuth("leadtech"), getAuditSessions);
router.get("/export", requireAuth("leadtech"), exportAuditLogsCsv);

module.exports = router;
