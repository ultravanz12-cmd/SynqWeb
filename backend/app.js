const express = require("express");
const cors = require("cors");
const path = require("path");

const config = require("./config/env");
const securityHeaders = require("./middleware/security");
const requestLogger = require("./middleware/requestLogger");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const { autoAudit } = require("./middleware/audit");
const routes = require("./routes");

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(securityHeaders);
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

// Prevent stale browser caching on API responses
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// Automatic audit logging for every API request (runs before routes so
// res.on("finish") captures after req.user has been populated by auth).
app.use(autoAudit);

// Application & API routes
app.use(routes);

// Primary entry point serves the Ticketing System login page
app.get("/", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  res.sendFile(path.join(config.rootDir, "public", "login.html"));
});

app.get("/login", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  res.sendFile(path.join(config.rootDir, "public", "login.html"));
});

const staticOptions = {
  etag: true,
  setHeaders(res, filePath) {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader("Cache-Control", "no-cache, must-revalidate");
    }
  },
};

// Static assets
app.use(express.static(path.join(config.rootDir, "public"), staticOptions));
app.use("/frontend", express.static(path.join(config.rootDir, "frontend"), staticOptions));

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
