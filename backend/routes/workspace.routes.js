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
const { requireAuth, requireAdmin } = require("../middleware/auth");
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

// Reading projects / portfolio: any signed-in account can view.
router.get("/projects", requireAuth("leadtech", "dev", "enduser"), listProjects);
router.get("/portfolio", requireAuth("leadtech", "dev", "enduser"), listPortfolio);

// Writing projects / portfolio: Lead Tech creates and manages; Admin approval
// is not required for project/portfolio CRUD (handled by Lead Tech role).
router.post("/projects", requireAuth("leadtech"), createProject);
router.patch("/projects/:id", requireAuth("leadtech"), updateProject);
router.delete("/projects/:id", requireAuth("leadtech"), deleteProject);
router.post("/portfolio", requireAuth("leadtech"), createPortfolioItem);
router.delete("/portfolio/:id", requireAuth("leadtech"), deletePortfolioItem);

// Dev Team: Lead Tech only. Reviewing specialty requests needs App Settings access.
const leadOnly = requireAuth("leadtech");

router.get("/team", leadOnly, getTeam);
router.post("/team/developers", leadOnly, createDeveloper);
router.post("/team/members", leadOnly, addMember);
router.patch("/team/members/:id", leadOnly, updateMember);
router.delete("/team/members/:id", leadOnly, removeMember);
router.post("/team/members/:id/specialty-requests", leadOnly, createSpecialtyRequest);
router.get("/team/specialty-requests", leadOnly, requireAdmin, listSpecialtyRequests);
router.patch("/team/specialty-requests/:id", leadOnly, requireAdmin, reviewSpecialtyRequest);
router.delete("/team/specialty-requests/:id", leadOnly, cancelSpecialtyRequest);

module.exports = router;

