"use strict";

const express = require("express");
const { ALL_ROLES, requireAuth } = require("../middleware/auth");
const {
  reportClientError,
  getOverview,
  listErrors,
  updateError,
} = require("../controllers/monitoringController");

const router = express.Router();

// Every portal reports its own browser errors
router.post("/client-errors", requireAuth(...ALL_ROLES), reportClientError);

// The System Monitor belongs to the Super Admin (Lead Tech)
const superAdminOnly = requireAuth("leadtech");
router.get("/overview", superAdminOnly, getOverview);
router.get("/errors", superAdminOnly, listErrors);
router.patch("/errors/:id", superAdminOnly, updateError);

module.exports = router;
