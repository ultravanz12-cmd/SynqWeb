"use strict";

const express = require("express");
const { ALL_ROLES, requireAuth, allowRoles } = require("../middleware/auth");
const {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  getTicketMeta,
  getDeveloperDashboardStats,
  listTickets,
  listDeveloperPortfolioTickets,
  getTicket,
  createTicket,
  assignTicket,
  updateTicketStatus,
  archiveTicket,
  deleteTicket,
  bulkTickets,
  uploadAttachment,
  getAttachment,
} = require("../controllers/ticketController");

const router = express.Router();

// A screenshot is sent as the raw image body (one file per request)
const screenshotBody = express.raw({ type: ATTACHMENT_TYPES, limit: MAX_ATTACHMENT_BYTES });

// Every ticket route needs a signed-in account; the controller scopes by role.
// End Users report, Developers fix, and the staff (Admin and Super Admin)
// assign and manage every ticket.
const STAFF_ROLES = ["leadtech", "admin"];
router.use(requireAuth(...ALL_ROLES));

router.get("/meta", getTicketMeta);
router.get("/dev-stats", allowRoles("dev"), getDeveloperDashboardStats);
router.get("/portfolio", allowRoles("dev"), listDeveloperPortfolioTickets);
router.get("/", listTickets);
router.post("/", allowRoles("enduser", ...STAFF_ROLES), createTicket);
router.post("/bulk", allowRoles(...STAFF_ROLES), bulkTickets);
router.get("/:id", getTicket);
router.post("/:id/attachments", allowRoles("enduser", ...STAFF_ROLES), screenshotBody, uploadAttachment);
router.get("/:id/attachments/:attachmentId", getAttachment);
router.patch("/:id/assign", allowRoles(...STAFF_ROLES), assignTicket);
router.patch("/:id/status", updateTicketStatus);
router.patch("/:id/archive", allowRoles(...STAFF_ROLES), archiveTicket);
router.delete("/:id", allowRoles(...STAFF_ROLES), deleteTicket);

module.exports = router;
