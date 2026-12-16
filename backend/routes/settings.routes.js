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

// Accounts: the Super Admin manages Admins, an Admin manages Developers and
// End Users. The controller scopes every request to what the account manages.
router.use(requireAuth("leadtech", "admin"));

router.get("/users", listUsers);
router.post("/users", createUser);
router.patch("/users/:id", updateUser);
router.delete("/users/:id", deleteUser);

// System configuration belongs to the Super Admin
router.get("/app", getAppSettings);
router.put("/app", allowRoles("leadtech"), updateAppSettings);

module.exports = router;
