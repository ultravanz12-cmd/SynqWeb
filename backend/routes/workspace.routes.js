"use strict";

const express = require("express");
const {
  listProjects,
  listProjectCatalog,
  createProject,
  updateProject,
  deleteProject,
  listPortfolio,
  createPortfolioItem,
  deletePortfolioItem,
} = require("../controllers/workspaceController");
const { ALL_ROLES, requireAuth } = require("../middleware/auth");
const { listSubEndUsers, createSubEndUser } = require("../controllers/subEndUserController");
const {
  getTeam,
  updateOwnProfile,
  createDeveloper,
  addMember,
  updateMember,
  removeMember,
  createSpecialtyRequest,
  cancelSpecialtyRequest,
  listSpecialtyRequests,
  reviewSpecialtyRequest,
} = require("../controllers/teamController");

const router = express.Router();

// The Admin and the Super Admin create and run the system projects, the
// portfolio and the Dev Team (the Super Admin has every Admin module). Only the
// Super Admin approves developer specialty changes.
const staff = requireAuth("leadtech", "admin");
const superAdminOnly = requireAuth("leadtech");
// Read-only list of the systems people report problems with (End User portal)
const anyAccount = requireAuth(...ALL_ROLES);
// Sub End Users of a project: a main End User adds testers, and the Admin and the
// Super Admin manage all of them (a Sub End User only for the project it tests)
const projectTesters = requireAuth("enduser", "leadtech", "admin");

router.get("/projects/catalog", anyAccount, listProjectCatalog);
router.get("/projects/:id/sub-end-users", projectTesters, listSubEndUsers);
router.post("/projects/:id/sub-end-users", projectTesters, createSubEndUser);
router.get("/projects", staff, listProjects);
router.post("/projects", staff, createProject);
router.patch("/projects/:id", staff, updateProject);
router.delete("/projects/:id", staff, deleteProject);

router.get("/portfolio", staff, listPortfolio);
router.post("/portfolio", staff, createPortfolioItem);
router.delete("/portfolio/:id", staff, deletePortfolioItem);

router.get("/team", staff, getTeam);
// A Developer edits their own photo, basic information, description and availability
router.patch("/team/me", requireAuth("dev"), updateOwnProfile);
router.post("/team/developers", staff, createDeveloper);
router.post("/team/members", staff, addMember);
router.patch("/team/members/:id", staff, updateMember);
router.delete("/team/members/:id", staff, removeMember);
router.post("/team/members/:id/specialty-requests", staff, createSpecialtyRequest);
router.delete("/team/specialty-requests/:id", staff, cancelSpecialtyRequest);
router.get("/team/specialty-requests", superAdminOnly, listSpecialtyRequests);
router.patch("/team/specialty-requests/:id", superAdminOnly, reviewSpecialtyRequest);

module.exports = router;

