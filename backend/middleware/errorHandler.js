const config = require("../config/env");

function notFoundHandler(req, res) {
  if (req.path.startsWith("/api/") || req.path.startsWith("/login_routes")) {
    return res.status(404).json({ error: "Not Found", path: req.originalUrl });
  }
  return res.status(404).send("404 Not Found");
}

function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);

  const payload = {
    error: status >= 500 && config.isProduction ? "Internal Server Error" : err.message,
  };

  if (!config.isProduction && err.stack) {
    payload.stack = err.stack;
  }

  res.status(status).json(payload);
}

module.exports = { notFoundHandler, errorHandler };

