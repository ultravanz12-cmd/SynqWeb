"use strict";

const express = require("express");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getAppSettings,
  updateAppSettings,
} = require("../controllers/settingsController");

const router = express.Router();

// Reading users / app settings: any signed-in account can view.
router.get("/users", requireAuth("leadtech", "dev", "enduser"), listUsers);
router.get("/app", requireAuth("leadtech", "dev", "enduser"), getAppSettings);

// Writing users / app settings: only an Admin (App Settings access) may modify.
router.post("/users", requireAuth("leadtech"), requireAdmin, createUser);
router.patch("/users/:id", requireAuth("leadtech"), requireAdmin, updateUser);
router.delete("/users/:id", requireAuth("leadtech"), requireAdmin, deleteUser);
router.put("/app", requireAuth("leadtech"), requireAdmin, updateAppSettings);

module.exports = router;

