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

function isDatabaseError(err) {
  if (!err || typeof err !== "object") return false;
  if (typeof err.code === "string" && /^[0-9A-Z]{5}$/.test(err.code)) return true;
  if (typeof err.name === "string" && /Sequelize|DatabaseError/i.test(err.name)) return true;
  return false;
}

function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;

  // Body larger than the route allows (e.g. a screenshot over the size limit)
  if (status === 413) {
    return res.status(413).json({ error: "The upload is too large." });
  }

  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  if (status >= 500 || isDatabaseError(err)) {
    reportServerError(err, req, status);
  }

  const hideDetails = status >= 500 || isDatabaseError(err);
  const payload = {
    error: hideDetails
      ? "Something went wrong on our side. Please try again later."
      : err.message || "Request could not be completed.",
  };

  res.status(status).json(payload);
}

module.exports = { notFoundHandler, errorHandler };
