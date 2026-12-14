"use strict";

/**
 * External API Integrations Registry (`backend/integrations/`).
 *
 * Rules:
 * - All external/third-party HTTP API clients live here (one module per provider).
 * - Controllers (`backend/controllers/`) call integrations; routes never call external APIs directly.
 * - Always enforce timeouts (`AbortController`), bounded retries, and zero N+1 calls inside loops.
 */

const DEFAULT_TIMEOUT_MS = 8000;

async function requestJson(url, options = {}) {
  const {
    method = "GET",
    headers = {},
    body = undefined,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined && typeof body !== "string" ? JSON.stringify(body) : body,
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!response.ok) {
      const err = new Error(`Integration request failed (${response.status} ${response.statusText})`);
      err.statusCode = response.status;
      err.payload = data;
      throw err;
    }

    return data;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  requestJson,
};

