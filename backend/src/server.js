"use strict";

const crypto = require("crypto");
const express = require("express");
const cookieSession = require("cookie-session");
const db = require("./db");
const { hashPassword, requireSession } = require("./auth");

const app = express();
app.use(express.json());
app.use(
  cookieSession({
    name: "ats_session",
    keys: [process.env.SESSION_SECRET || "dev-secret-change-me"],
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: "lax",
  })
);

// ── IMPLEMENTED: reference pattern for the rest ──────────────────────────────

// POST /api/auth/register
// Request body: { "email": string, "password": string }
// Response 201: { "email": string }
// Response 400: { "error": string }  (missing fields, account already exists, password too short)
app.post("/api/auth/register", (req, res) => {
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

  const existing = db.prepare("SELECT email FROM auth LIMIT 1").get();
  if (existing) {
    res.status(400).json({ error: "An account already exists." });
    return;
  }

  db.prepare("INSERT INTO auth (email, password_hash) VALUES (?, ?)").run(
    email,
    hashPassword(password)
  );

  req.session.email = email;
  res.status(201).json({ email });
});

// POST /api/auth/login
// Request body: { "email": string, "password": string }
// Response 200: { "email": string }                on success, sets httpOnly session cookie
// Response 401: { "error": "Invalid email or password." }
// Response 400: { "error": "Email and password are required." }
app.post("/api/auth/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }

  const account = db.prepare("SELECT email, password_hash FROM auth WHERE email = ?").get(email);
  if (!account || account.password_hash !== hashPassword(password)) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  req.session.email = account.email;
  res.status(200).json({ email: account.email });
});

// GET /api/auth/session
// Response 200: { "email": string|null, "accountExists": boolean }
//   email: the signed-in user's email, or null if not logged in.
//   accountExists: whether any account has been registered yet (frontend
//   uses this to decide whether to show "Sign In" or "Create Account").
// Handy for the frontend to check auth state on page load instead of reading localStorage.
app.get("/api/auth/session", (req, res) => {
  const existing = db.prepare("SELECT email FROM auth LIMIT 1").get();
  res.status(200).json({
    email: (req.session && req.session.email) || null,
    accountExists: Boolean(existing),
  });
});

// POST /api/auth/logout
// Response 204: no body. Clears the session cookie.
app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.status(204).end();
});


// Application rows are stored snake_case (matches SQL column names) but the
// frontend (app.js) reads/writes camelCase keys — this converts a DB row
// into the JSON shape every endpoint below sends back.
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
    updatedAt: row.updated_at,
  };
}

// GET /api/applications
// Auth: requires session
// Response 200: Application[]  -- full list, shape matches the DB columns below
//   Application = {
//     id: string, company: string, position: string, appliedDate: string,
//     status: string, stage: string, cvUsed: string, source: string,
//     salaryRange: string, notes: string, rejectionStage: string,
//     rejectionReason: string, updatedAt: string (ISO)
//   }
app.get("/api/applications", requireSession, (req, res) => {
  const rows = db.prepare("SELECT * FROM applications ORDER BY updated_at DESC").all();
  res.status(200).json(rows.map(rowToApplication));
});

// POST /api/applications
// Auth: requires session
// Request body: Application (id may be omitted; generate a uuid server-side if so)
// Response 201: Application (the created row, with id + updatedAt filled in)
// Response 400: { "error": string } on missing required fields (company, position, status, stage)
app.post("/api/applications", requireSession, (req, res) => {
  const body = req.body || {};
  const company = String(body.company || "").trim();
  const position = String(body.position || "").trim();
  const status = String(body.status || "").trim();
  const stage = String(body.stage || "").trim();

  if (!company || !position || !status || !stage) {
    res.status(400).json({ error: "company, position, status, and stage are required." });
    return;
  }

  const id = body.id ? String(body.id) : crypto.randomUUID();
  const updatedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO applications
      (id, company, position, applied_date, status, stage, cv_used, source, salary_range, notes, rejection_stage, rejection_reason, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    company,
    position,
    String(body.appliedDate || ""),
    status,
    stage,
    String(body.cvUsed || ""),
    String(body.source || ""),
    String(body.salaryRange || ""),
    String(body.notes || ""),
    String(body.rejectionStage || ""),
    String(body.rejectionReason || ""),
    updatedAt
  );

  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  res.status(201).json(rowToApplication(row));
});

// PUT /api/applications/:id
// Auth: requires session
// Request body: Application (partial or full; id in body is ignored, :id param wins)
// Response 200: Application (the updated row)
// Response 404: { "error": "Application not found." }
app.put("/api/applications/:id", requireSession, (req, res) => {
  const { id } = req.params;
  const existing = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  if (!existing) {
    res.status(404).json({ error: "Application not found." });
    return;
  }

  const body = req.body || {};
  const updatedAt = new Date().toISOString();

  db.prepare(
    `UPDATE applications SET
      company = ?, position = ?, applied_date = ?, status = ?, stage = ?,
      cv_used = ?, source = ?, salary_range = ?, notes = ?,
      rejection_stage = ?, rejection_reason = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    String(body.company ?? existing.company),
    String(body.position ?? existing.position),
    String(body.appliedDate ?? existing.applied_date),
    String(body.status ?? existing.status),
    String(body.stage ?? existing.stage),
    String(body.cvUsed ?? existing.cv_used),
    String(body.source ?? existing.source),
    String(body.salaryRange ?? existing.salary_range),
    String(body.notes ?? existing.notes),
    String(body.rejectionStage ?? existing.rejection_stage),
    String(body.rejectionReason ?? existing.rejection_reason),
    updatedAt,
    id
  );

  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(id);
  res.status(200).json(rowToApplication(row));
});

// DELETE /api/applications/:id
// Auth: requires session
// Response 204: no body
// Response 404: { "error": "Application not found." }
app.delete("/api/applications/:id", requireSession, (req, res) => {
  const { id } = req.params;
  const result = db.prepare("DELETE FROM applications WHERE id = ?").run(id);

  if (result.changes === 0) {
    res.status(404).json({ error: "Application not found." });
    return;
  }

  res.status(204).end();
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ATS backend listening on port ${PORT}`);
});
