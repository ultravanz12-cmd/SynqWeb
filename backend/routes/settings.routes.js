"use strict";

const express = require("express");
const { requireAuth, allowRoles } = require("../middleware/auth");
const {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getAppSettings,
  updateAppSettings,
} = require("../controllers/settingsController");

const router = express.Router();
// System configuration belongs to the Super Admin
router.get("/app", getAppSettings);
router.put("/app", allowRoles("leadtech"), updateAppSettings);

module.exports = router;
