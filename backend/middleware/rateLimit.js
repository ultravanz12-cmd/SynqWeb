"use strict";

const { rateLimit } = require("express-rate-limit");

const message = "Too many failed attempts. Try again in 15 minutes.";

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: message, message },
});

module.exports = { loginIpLimiter };