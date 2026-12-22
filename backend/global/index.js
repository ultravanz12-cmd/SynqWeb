"use strict";

/**
 * Global reusable helper functions for SynqWeb backend.
 * Any shared utility used across multiple modules MUST live here.
 */

function formatTimestamp(date = new Date()) {
  return new Date(date).toISOString();
}

function safeJsonParse(value, fallback = null) {
  if (typeof value !== "string") return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function pick(obj, keys) {
  if (!obj || typeof obj !== "object") return {};
  const result = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      result[key] = obj[key];
    }
  }
  return result;
}

function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value) {
  return EMAIL_PATTERN.test(String(value || ""));
}

// Shared by App Settings and the Dev Team "create developer account" form.
function validatePasswordStrength(password, requireStrong) {
  if (typeof password !== "string" || password.length < 6) {
    return "Password must be at least 6 characters.";
  }
  if (requireStrong && (!/[A-Z]/.test(password) || !/[0-9]/.test(password))) {
    return "Strong password policy requires at least one uppercase letter and one number.";
  }
  return null;
}

// Profile pictures are saved as small data URLs (the portals resize them first).
const AVATAR_DATA_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_CHARS = 350000;

/** Returns an error message, or null when the picture is valid (empty means no picture). */
function validateAvatarUrl(value) {
  if (!value) return null;
  return value.length <= MAX_AVATAR_CHARS && AVATAR_DATA_RE.test(value)
    ? null
    : "Choose a PNG, JPG, or WebP image under 250 KB.";
}

/**
 * Extracts and normalizes the client IP address behind proxies or on localhost.
 * Respects Express `trust proxy` and strips IPv6-mapped IPv4 prefixes (::ffff:).
 */
function getClientIp(req) {
  if (!req) return "unknown";
  const forwarded = typeof req.headers?.["x-forwarded-for"] === "string"
    ? req.headers["x-forwarded-for"].split(",")[0].trim()
    : "";
  let raw = forwarded || req.ip || req.socket?.remoteAddress || "unknown";
  raw = String(raw).trim();
  if (raw.startsWith("::ffff:")) {
    raw = raw.slice(7);
  }
  if (raw === "::1") {
    return "127.0.0.1";
  }
  return raw.slice(0, 64) || "unknown";
}

function getUserAgent(req) {
  if (!req || typeof req.get !== "function") return "";
  return String(req.get("user-agent") || "").trim().slice(0, 300);
}

function detectPortal(req, fallbackRole = "") {
  const headerPortal = typeof req?.get === "function" ? String(req.get("x-synqweb-portal") || "").trim().toLowerCase() : "";
  if (["leadtech", "admin", "dev", "enduser", "login", "api"].includes(headerPortal)) {
    return headerPortal;
  }
  const referer = typeof req?.get === "function" ? String(req.get("referer") || "").toLowerCase() : "";
  // The staff portal serves both the Super Admin (leadtech) and the Admin
  if (referer.includes("/synqweb/")) return String(fallbackRole).toLowerCase() === "admin" ? "admin" : "leadtech";
  if (referer.includes("/dev/")) return "dev";
  if (referer.includes("/enduser/")) return "enduser";
  if (referer.includes("/login")) return "login";
  if (fallbackRole) return String(fallbackRole).toLowerCase();
  return "api";
}

module.exports = {
  formatTimestamp,
  safeJsonParse,
  pick,
  asyncHandler,
  isValidEmail,
  validatePasswordStrength,
  validateAvatarUrl,
  getClientIp,
  getUserAgent,
  detectPortal,
};

