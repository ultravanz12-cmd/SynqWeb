"use strict";

const express = require("express");
const { requireAuth, allowRoles } = require("../middleware/auth");
const {
  getTicketMeta,
  listTickets,
  getTicket,
  createTicket,
  assignTicket,
  updateTicketStatus,
  archiveTicket,
  deleteTicket,
  bulkTickets,
} = require("../controllers/ticketController");

const router = express.Router();

// Every ticket route needs a signed-in account; the controller scopes by role.
router.use(requireAuth("leadtech", "dev", "enduser"));

router.get("/meta", getTicketMeta);
router.get("/", listTickets);
router.post("/", allowRoles("enduser", "leadtech"), createTicket);
router.post("/bulk", allowRoles("leadtech"), bulkTickets);
router.get("/:id", getTicket);
router.patch("/:id/assign", allowRoles("leadtech"), assignTicket);
router.patch("/:id/status", updateTicketStatus);
router.patch("/:id/archive", allowRoles("leadtech"), archiveTicket);
router.delete("/:id", allowRoles("leadtech"), deleteTicket);
module.exports = router;
