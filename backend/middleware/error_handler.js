function notFound(req, res) {
  res.status(404).json({
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

/**
 * Central error handler. Express identifies it by the four-argument signature,
 * so `next` must stay even though it is only used for the headers-sent case.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = err.status || err.statusCode || 500;
  let message = err.message || "Internal server error";

  // Malformed JSON body from express.json().
  if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Invalid JSON body";
  }

  // Never leak internals for unexpected failures.
  if (status >= 500) {
    console.error("[error]", err);
    message = "Internal server error";
  }

  res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
