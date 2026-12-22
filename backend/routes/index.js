const express = require("express");
const healthRoutes = require("./health.routes");
const authRoutes = require("./auth.routes");
const settingsRoutes = require("./settings.routes");
const workspaceRoutes = require("./workspace.routes");
const ticketRoutes = require("./tickets.routes");
const auditRoutes = require("./audit.routes");
const developerPortfolioRoutes = require("./developerPortfolio.routes");

const router = express.Router();

router.use(healthRoutes);
router.use("/api/auth", authRoutes);
router.use("/login_routes", authRoutes);
router.use("/api/settings", settingsRoutes);
router.use("/api/workspace", workspaceRoutes);
router.use("/api/tickets", ticketRoutes);
router.use("/api/audit", auditRoutes);
router.use("/api/dev/portfolio", developerPortfolioRoutes);

module.exports = router;

