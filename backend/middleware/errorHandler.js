const config = require("../config/env");
const { getClientIp, getUserAgent, detectPortal } = require("../global");
const { recordError } = require("../database/monitoringStore");

function notFoundHandler(req, res) {
  if (req.path.startsWith("/api/") || req.path.startsWith("/login_routes")) {
    return res.status(404).json({ error: "Not Found", path: req.originalUrl });
  }
  return res.status(404).send("404 Not Found");
}

// Saves a server error for the Super Admin's System Monitor. Never throws:
// a failure here must not hide the original error from the caller.
function reportServerError(err, req, status) {
  const user = req.user || null;
  recordError({
    source: "server",
    message: err && err.message ? err.message : String(err),
    detail: err && err.stack ? err.stack : "",
    method: req.method,
    path: req.originalUrl,
    statusCode: status,
    userId: user ? user.id : null,
    userRole: user ? user.role : "",
    portal: detectPortal(req, user ? user.role : ""),
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
  }).catch((recordErr) => {
    console.error("[Monitor] Could not record the server error:", recordErr.message);
  });
}

function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;

  // Body larger than the route allows (e.g. a screenshot over the size limit)
  if (status === 413) {
    return res.status(413).json({ error: "The upload is too large." });
  }

  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  if (status >= 500) {
    reportServerError(err, req, status);
  }

  const payload = {
    error: status >= 500 && config.isProduction ? "Internal Server Error" : err.message,
  };

  if (!config.isProduction && err.stack) {
    payload.stack = err.stack;
  }

  res.status(status).json(payload);
}

module.exports = { notFoundHandler, errorHandler };
