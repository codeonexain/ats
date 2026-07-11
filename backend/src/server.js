"use strict";

const crypto = require("crypto");
const express = require("express");
const cookieSession = require("cookie-session");
const db = require("./db");
const {
  hashPassword,
  verifyPassword,
  isLegacyHash,
  requireSession,
  createRateLimiter,
} = require("./auth");

const VALID_STATUSES = new Set(["applied", "in-progress", "offer", "rejected", "withdrawn"]);
const VALID_STAGES = new Set([
  "application",
  "screening",
  "hr-interview",
  "hiring-manager",
  "case-study",
  "final-interview",
  "offer",
  "rejected",
]);

const app = express();
const WEAK_SECRETS = new Set([
  "",
  "dev-secret-change-me",
  "change-me-in-production",
  "change-me-to-a-long-random-string",
]);
const sessionSecret = process.env.SESSION_SECRET || "dev-secret-change-me";

if (WEAK_SECRETS.has(sessionSecret)) {
  console.warn(
    "WARNING: SESSION_SECRET is weak or unset. Set a strong secret before exposing this app."
  );
}

if (process.env.TRUST_PROXY === "1" || process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

app.use(express.json({ limit: "2mb" }));
app.use(
  cookieSession({
    name: "ats_session",
    keys: [sessionSecret],
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "1" || process.env.COOKIE_SECURE === "true",
  })
);

const authRateLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40 });

function rowToApplication(row) {
  return {
    id: row.id,
    company: row.company,
    position: row.position,
    appliedDate: row.applied_date,
    status: row.status,
    stage: row.stage,
    cvUsed: row.cv_used,
    source: row.source,
    salaryRange: row.salary_range,
    notes: row.notes,
    rejectionStage: row.rejection_stage,
    rejectionReason: row.rejection_reason,
    jobUrl: row.job_url || "",
    contactName: row.contact_name || "",
    lastTouchNote: row.last_touch_note || "",
    stageEnteredAt: row.stage_entered_at || row.applied_date || row.updated_at || "",
    updatedAt: row.updated_at,
  };
}

function validateApplicationFields(body, { partial = false } = {}) {
  const errors = [];

  if (!partial || body.company !== undefined) {
    const company = String(body.company || "").trim();
    if (!company) errors.push("company is required.");
  }
  if (!partial || body.position !== undefined) {
    const position = String(body.position || "").trim();
    if (!position) errors.push("position is required.");
  }
  if (!partial || body.status !== undefined) {
    const status = String(body.status || "").trim();
    if (!VALID_STATUSES.has(status)) {
      errors.push(`status must be one of: ${[...VALID_STATUSES].join(", ")}.`);
    }
  }
  if (!partial || body.stage !== undefined) {
    const stage = String(body.stage || "").trim();
    if (!VALID_STAGES.has(stage)) {
      errors.push(`stage must be one of: ${[...VALID_STAGES].join(", ")}.`);
    }
  }

  const status = body.status !== undefined ? String(body.status).trim() : null;
  const stage = body.stage !== undefined ? String(body.stage).trim() : null;

  if (status === "offer" && stage && stage !== "offer" && stage !== "final-interview") {
    errors.push('When status is "offer", stage should be "offer" or "final-interview".');
  }
  if (status === "rejected" && stage === "offer") {
    errors.push('When status is "rejected", stage cannot be "offer".');
  }
  if (status === "applied" && stage === "offer") {
    errors.push('When status is "applied", stage cannot be "offer".');
  }

  return errors;
}

function normalizeApplicationInput(body, existing) {
  const base = existing || {};
  const status = String(body.status ?? base.status ?? "").trim();
  const isRejected = status === "rejected";

  return {
    company: String(body.company ?? base.company ?? "").trim(),
    position: String(body.position ?? base.position ?? "").trim(),
    appliedDate: String(body.appliedDate ?? base.applied_date ?? ""),
    status,
    stage: String(body.stage ?? base.stage ?? "").trim(),
    cvUsed: String(body.cvUsed ?? base.cv_used ?? ""),
    source: String(body.source ?? base.source ?? ""),
    salaryRange: String(body.salaryRange ?? base.salary_range ?? ""),
    notes: String(body.notes ?? base.notes ?? ""),
    rejectionStage: isRejected
      ? String(body.rejectionStage ?? base.rejection_stage ?? "")
      : "",
    rejectionReason: isRejected
      ? String(body.rejectionReason ?? base.rejection_reason ?? "").trim()
      : "",
    jobUrl: String(body.jobUrl ?? base.job_url ?? "").trim(),
    contactName: String(body.contactName ?? base.contact_name ?? "").trim(),
    lastTouchNote: String(body.lastTouchNote ?? base.last_touch_note ?? "").trim(),
  };
}

// ── Auth ────────────────────────────────────────────────────────────────────

app.post("/api/auth/register", authRateLimit, (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }

  const existing = db.prepare("SELECT email FROM auth WHERE email = ?").get(email);
  if (existing) {
    res.status(409).json({
      error: "An account with this email already exists. Sign in instead.",
    });
    return;
  }

  db.prepare("INSERT INTO auth (email, password_hash) VALUES (?, ?)").run(
    email,
    hashPassword(password)
  );

  req.session.email = email;
  res.status(201).json({ email });
});

app.post("/api/auth/login", authRateLimit, (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }

  const account = db.prepare("SELECT email, password_hash FROM auth WHERE email = ?").get(email);
  if (!account || !verifyPassword(password, account.password_hash)) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  // Upgrade legacy SHA-256 hashes to bcrypt on successful login.
  if (isLegacyHash(account.password_hash)) {
    db.prepare("UPDATE auth SET password_hash = ? WHERE email = ?").run(
      hashPassword(password),
      account.email
    );
  }

  req.session.email = account.email;
  res.status(200).json({ email: account.email });
});

app.get("/api/auth/session", (req, res) => {
  const anyAccount = db.prepare("SELECT email FROM auth LIMIT 1").get();
  const sessionEmail = (req.session && req.session.email) || null;
  const account = sessionEmail
    ? db.prepare("SELECT email FROM auth WHERE email = ?").get(sessionEmail)
    : null;

  res.status(200).json({
    email: account ? account.email : null,
    accountExists: Boolean(anyAccount),
  });
});

app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.status(204).end();
});

// Delete one account (and optionally its applications) so it can be re-created.
// Requires that account's password — this is what "Reset Login" calls.
// Set ALLOW_FORCE_RESET=1 to allow wipe without a password (local recovery only).
app.post("/api/auth/reset-account", authRateLimit, (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const clearApplications = Boolean(req.body.clearApplications);
  const force = Boolean(req.body.force);
  const allowForce = process.env.ALLOW_FORCE_RESET === "1" || process.env.ALLOW_FORCE_RESET === "true";

  if (!email) {
    res.status(400).json({ error: "Email is required." });
    return;
  }

  const account = db.prepare("SELECT email, password_hash FROM auth WHERE email = ?").get(email);
  if (!account) {
    res.status(200).json({ ok: true, message: "No account to reset." });
    return;
  }

  const passwordOk = password && verifyPassword(password, account.password_hash);
  if (!passwordOk && !(force && allowForce)) {
    res.status(401).json({
      error: allowForce
        ? "Incorrect password. Or confirm a force reset to wipe the account."
        : "Incorrect password. Cannot reset account.",
    });
    return;
  }

  const wipe = db.transaction(() => {
    if (clearApplications) {
      db.prepare("DELETE FROM applications WHERE user_email = ?").run(account.email);
    }
    db.prepare("DELETE FROM auth WHERE email = ?").run(account.email);
  });
  wipe();

  if (req.session && req.session.email === account.email) {
    req.session = null;
  }
  res.status(200).json({ ok: true });
});

// ── Applications ────────────────────────────────────────────────────────────

// Sessions can outlive their account now that accounts are deletable, so
// resolve the session email back to a live account on every request.
function requireUser(req, res, next) {
  requireSession(req, res, () => {
    const account = db.prepare("SELECT email FROM auth WHERE email = ?").get(req.session.email);
    if (!account) {
      req.session = null;
      res.status(401).json({ error: "Not authenticated." });
      return;
    }
    req.userEmail = account.email;
    next();
  });
}

app.get("/api/applications", requireUser, (req, res) => {
  const rows = db
    .prepare("SELECT * FROM applications WHERE user_email = ? ORDER BY updated_at DESC")
    .all(req.userEmail);
  res.status(200).json(rows.map(rowToApplication));
});

app.post("/api/applications", requireUser, (req, res) => {
  const body = req.body || {};
  const errors = validateApplicationFields(body);
  if (errors.length) {
    res.status(400).json({ error: errors[0] });
    return;
  }

  const fields = normalizeApplicationInput(body);
  const id = body.id ? String(body.id) : crypto.randomUUID();
  const updatedAt = new Date().toISOString();
  const stageEnteredAt = body.stageEnteredAt
    ? String(body.stageEnteredAt)
    : fields.appliedDate || updatedAt;

  try {
    db.prepare(
      `INSERT INTO applications
        (id, user_email, company, position, applied_date, status, stage, cv_used, source, salary_range, notes, rejection_stage, rejection_reason, job_url, contact_name, last_touch_note, stage_entered_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.userEmail,
      fields.company,
      fields.position,
      fields.appliedDate,
      fields.status,
      fields.stage,
      fields.cvUsed,
      fields.source,
      fields.salaryRange,
      fields.notes,
      fields.rejectionStage,
      fields.rejectionReason,
      fields.jobUrl,
      fields.contactName,
      fields.lastTouchNote,
      stageEnteredAt,
      updatedAt
    );
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      res.status(400).json({ error: "An application with this id already exists." });
      return;
    }
    throw err;
  }

  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  res.status(201).json(rowToApplication(row));
});

app.put("/api/applications/:id", requireUser, (req, res) => {
  const { id } = req.params;
  const existing = db
    .prepare("SELECT * FROM applications WHERE id = ? AND user_email = ?")
    .get(id, req.userEmail);
  if (!existing) {
    res.status(404).json({ error: "Application not found." });
    return;
  }

  const body = req.body || {};
  const mergedForValidation = {
    company: body.company ?? existing.company,
    position: body.position ?? existing.position,
    status: body.status ?? existing.status,
    stage: body.stage ?? existing.stage,
  };
  const errors = validateApplicationFields(mergedForValidation);
  if (errors.length) {
    res.status(400).json({ error: errors[0] });
    return;
  }

  const fields = normalizeApplicationInput(body, existing);
  const updatedAt = new Date().toISOString();
  const stageChanged = fields.stage !== existing.stage;
  const stageEnteredAt = stageChanged
    ? updatedAt
    : existing.stage_entered_at || fields.appliedDate || updatedAt;

  db.prepare(
    `UPDATE applications SET
      company = ?, position = ?, applied_date = ?, status = ?, stage = ?,
      cv_used = ?, source = ?, salary_range = ?, notes = ?,
      rejection_stage = ?, rejection_reason = ?,
      job_url = ?, contact_name = ?, last_touch_note = ?,
      stage_entered_at = ?, updated_at = ?
     WHERE id = ? AND user_email = ?`
  ).run(
    fields.company,
    fields.position,
    fields.appliedDate,
    fields.status,
    fields.stage,
    fields.cvUsed,
    fields.source,
    fields.salaryRange,
    fields.notes,
    fields.rejectionStage,
    fields.rejectionReason,
    fields.jobUrl,
    fields.contactName,
    fields.lastTouchNote,
    stageEnteredAt,
    updatedAt,
    id,
    req.userEmail
  );

  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  res.status(200).json(rowToApplication(row));
});

app.delete("/api/applications/:id", requireUser, (req, res) => {
  const { id } = req.params;
  const result = db
    .prepare("DELETE FROM applications WHERE id = ? AND user_email = ?")
    .run(id, req.userEmail);

  if (result.changes === 0) {
    res.status(404).json({ error: "Application not found." });
    return;
  }

  res.status(204).end();
});

// Clear every application in one transaction.
app.delete("/api/applications", requireUser, (req, res) => {
  const result = db.prepare("DELETE FROM applications WHERE user_email = ?").run(req.userEmail);
  res.status(200).json({ deleted: result.changes });
});

// Bulk upsert used by import / sample load — all-or-nothing.
app.post("/api/applications/bulk", requireUser, (req, res) => {
  const items = req.body && req.body.items;
  const replaceAll = Boolean(req.body && req.body.replaceAll);

  if (!Array.isArray(items)) {
    res.status(400).json({ error: "body.items must be an array of applications." });
    return;
  }

  for (const item of items) {
    const errors = validateApplicationFields(item || {});
    if (errors.length) {
      res.status(400).json({ error: errors[0] });
      return;
    }
  }

  const insert = db.prepare(
    `INSERT INTO applications
      (id, user_email, company, position, applied_date, status, stage, cv_used, source, salary_range, notes, rejection_stage, rejection_reason, job_url, contact_name, last_touch_note, stage_entered_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const update = db.prepare(
    `UPDATE applications SET
      company = ?, position = ?, applied_date = ?, status = ?, stage = ?,
      cv_used = ?, source = ?, salary_range = ?, notes = ?,
      rejection_stage = ?, rejection_reason = ?,
      job_url = ?, contact_name = ?, last_touch_note = ?,
      stage_entered_at = ?, updated_at = ?
     WHERE id = ? AND user_email = ?`
  );
  const select = db.prepare("SELECT id, stage, stage_entered_at FROM applications WHERE id = ? AND user_email = ?");

  const run = db.transaction(() => {
    if (replaceAll) {
      db.prepare("DELETE FROM applications WHERE user_email = ?").run(req.userEmail);
    }

    let added = 0;
    let updated = 0;

    for (const raw of items) {
      const fields = normalizeApplicationInput(raw);
      const id = raw.id ? String(raw.id) : crypto.randomUUID();
      const updatedAt = String(raw.updatedAt || new Date().toISOString());
      const exists = select.get(id, req.userEmail);
      const stageEnteredAt = raw.stageEnteredAt
        ? String(raw.stageEnteredAt)
        : exists && exists.stage === fields.stage
          ? exists.stage_entered_at || fields.appliedDate || updatedAt
          : fields.appliedDate || updatedAt;

      if (exists && !replaceAll) {
        update.run(
          fields.company,
          fields.position,
          fields.appliedDate,
          fields.status,
          fields.stage,
          fields.cvUsed,
          fields.source,
          fields.salaryRange,
          fields.notes,
          fields.rejectionStage,
          fields.rejectionReason,
          fields.jobUrl,
          fields.contactName,
          fields.lastTouchNote,
          stageEnteredAt,
          updatedAt,
          id,
          req.userEmail
        );
        updated += 1;
      } else {
        insert.run(
          id,
          req.userEmail,
          fields.company,
          fields.position,
          fields.appliedDate,
          fields.status,
          fields.stage,
          fields.cvUsed,
          fields.source,
          fields.salaryRange,
          fields.notes,
          fields.rejectionStage,
          fields.rejectionReason,
          fields.jobUrl,
          fields.contactName,
          fields.lastTouchNote,
          stageEnteredAt,
          updatedAt
        );
        added += 1;
      }
    }

    return { added, updated };
  });

  const result = run();
  const rows = db
    .prepare("SELECT * FROM applications WHERE user_email = ? ORDER BY updated_at DESC")
    .all(req.userEmail);
  res.status(200).json({
    ...result,
    applications: rows.map(rowToApplication),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ATS backend listening on port ${PORT}`);
});
