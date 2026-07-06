"use strict";

const crypto = require("crypto");

function hashPassword(password) {
  return crypto.createHash("sha256").update(password, "utf8").digest("hex");
}

function requireSession(req, res, next) {
  if (!req.session || !req.session.email) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }
  next();
}

module.exports = { hashPassword, requireSession };
