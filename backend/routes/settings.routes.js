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

// Accounts: the Super Admin manages Admins, Developers and End Users, an Admin
// manages Developers and End Users, and a Developer can list and create End
// User accounts only. The controller scopes every request to what the account
// may see and create; editing and removing accounts stays with the staff.
const staff = requireAuth("leadtech", "admin");
const accountCreators = requireAuth("leadtech", "admin", "dev");

router.get("/users", accountCreators, listUsers);
router.post("/users", accountCreators, createUser);
router.patch("/users/:id", staff, updateUser);
router.delete("/users/:id", staff, deleteUser);

// System configuration belongs to the Super Admin
router.get("/app", staff, getAppSettings);
router.put("/app", staff, allowRoles("leadtech"), updateAppSettings);

module.exports = router;
