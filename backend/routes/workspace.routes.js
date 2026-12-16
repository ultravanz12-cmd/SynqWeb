"use strict";

const express = require("express");
const {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listPortfolio,
  createPortfolioItem,
  deletePortfolioItem,
} = require("../controllers/workspaceController");
const { requireAuth } = require("../middleware/auth");
const {
  getTeam,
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

// The Admin creates and runs the system projects, the portfolio and the Dev
// Team. The Super Admin can read projects and the portfolio (oversight) and
// approves developer specialty changes.
const staff = requireAuth("leadtech", "admin");
const adminOnly = requireAuth("admin");
const superAdminOnly = requireAuth("leadtech");

router.get("/projects", staff, listProjects);
router.post("/projects", adminOnly, createProject);
router.patch("/projects/:id", adminOnly, updateProject);
router.delete("/projects/:id", adminOnly, deleteProject);

router.get("/portfolio", staff, listPortfolio);
router.post("/portfolio", adminOnly, createPortfolioItem);
router.delete("/portfolio/:id", adminOnly, deletePortfolioItem);

router.get("/team", adminOnly, getTeam);
router.post("/team/developers", adminOnly, createDeveloper);
router.post("/team/members", adminOnly, addMember);
router.patch("/team/members/:id", adminOnly, updateMember);
router.delete("/team/members/:id", adminOnly, removeMember);
router.post("/team/members/:id/specialty-requests", adminOnly, createSpecialtyRequest);
router.delete("/team/specialty-requests/:id", adminOnly, cancelSpecialtyRequest);
router.get("/team/specialty-requests", superAdminOnly, listSpecialtyRequests);
router.patch("/team/specialty-requests/:id", superAdminOnly, reviewSpecialtyRequest);

module.exports = router;

