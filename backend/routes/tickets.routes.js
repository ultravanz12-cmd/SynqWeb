"use strict";

const express = require("express");
const { ALL_ROLES, requireAuth, allowRoles } = require("../middleware/auth");
const {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  getTicketMeta,
  listTickets,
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
// End Users report, the Admin assigns and manages, Developers fix, and the
// Super Admin can read everything (monitoring).
router.use(requireAuth(...ALL_ROLES));

router.get("/meta", getTicketMeta);
router.get("/", listTickets);
router.post("/", allowRoles("enduser", "admin"), createTicket);
router.post("/bulk", allowRoles("admin"), bulkTickets);
router.get("/:id", getTicket);
router.post("/:id/attachments", allowRoles("enduser", "admin"), screenshotBody, uploadAttachment);
router.get("/:id/attachments/:attachmentId", getAttachment);
router.patch("/:id/assign", allowRoles("admin"), assignTicket);
router.patch("/:id/status", updateTicketStatus);
router.patch("/:id/archive", allowRoles("admin"), archiveTicket);
router.delete("/:id", allowRoles("admin"), deleteTicket);

module.exports = router;
