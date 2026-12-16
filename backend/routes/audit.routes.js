"use strict";

const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  ingestClientEvents,
  getAuditLogs,
  getAuditSessions,
  exportAuditLogsCsv,
} = require("../controllers/auditController");

const router = express.Router();

// Any signed-in portal (Lead Tech, Developer, End User) can record its own UI/view/click events
router.post("/events", requireAuth("leadtech", "dev", "enduser"), ingestClientEvents);

// Viewing and exporting audit logs & sessions is restricted to Lead Tech
router.get("/logs", requireAuth("leadtech"), getAuditLogs);
router.get("/sessions", requireAuth("leadtech"), getAuditSessions);
router.get("/export", requireAuth("leadtech"), exportAuditLogsCsv);

module.exports = router;
