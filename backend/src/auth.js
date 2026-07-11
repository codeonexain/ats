"use strict";

const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const BCRYPT_ROUNDS = 12;
const SHA256_HEX = /^[a-f0-9]{64}$/i;

function hashPassword(password) {
  return bcrypt.hashSync(String(password), BCRYPT_ROUNDS);
}

function sha256(password) {
  return crypto.createHash("sha256").update(String(password), "utf8").digest("hex");
}

/** Verify password; supports legacy unsalted SHA-256 hashes from older installs. */
function verifyPassword(password, storedHash) {
  if (!storedHash) return false;

  if (SHA256_HEX.test(storedHash) && !storedHash.startsWith("$2")) {
    return sha256(password) === storedHash;
  }

  return bcrypt.compareSync(String(password), storedHash);
}

function isLegacyHash(storedHash) {
  return Boolean(storedHash) && SHA256_HEX.test(storedHash) && !storedHash.startsWith("$2");
}

function requireSession(req, res, next) {
  if (!req.session || !req.session.email) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }
  next();
}

/** Simple in-memory rate limiter for auth endpoints. */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30 } = {}) {
  const hits = new Map();

  return function rateLimit(req, res, next) {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    let entry = hits.get(key);

    if (!entry || now - entry.start >= windowMs) {
      entry = { start: now, count: 0 };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      res.status(429).json({ error: "Too many attempts. Try again later." });
      return;
    }

    next();
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  isLegacyHash,
  requireSession,
  createRateLimiter,
};
