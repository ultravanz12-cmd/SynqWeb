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

module.exports = {
  formatTimestamp,
  safeJsonParse,
  pick,
  asyncHandler,
};

