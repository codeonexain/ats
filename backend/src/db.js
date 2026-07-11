"use strict";

const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "data", "ats.db");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS auth (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL DEFAULT '',
    company TEXT NOT NULL,
    position TEXT NOT NULL,
    applied_date TEXT,
    status TEXT NOT NULL,
    stage TEXT NOT NULL,
    cv_used TEXT,
    source TEXT,
    salary_range TEXT,
    notes TEXT,
    rejection_stage TEXT,
    rejection_reason TEXT,
    job_url TEXT DEFAULT '',
    contact_name TEXT DEFAULT '',
    last_touch_note TEXT DEFAULT '',
    stage_entered_at TEXT,
    updated_at TEXT NOT NULL
  );
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("applications", "user_email", "TEXT NOT NULL DEFAULT ''");
ensureColumn("applications", "job_url", "TEXT DEFAULT ''");
ensureColumn("applications", "contact_name", "TEXT DEFAULT ''");
ensureColumn("applications", "last_touch_note", "TEXT DEFAULT ''");
ensureColumn("applications", "stage_entered_at", "TEXT");

// Assign orphaned rows (pre-multi-account) to the first registered user.
const owner = db.prepare("SELECT email FROM auth LIMIT 1").get();
if (owner) {
  db.prepare(
    "UPDATE applications SET user_email = ? WHERE user_email = '' OR user_email IS NULL"
  ).run(owner.email);
}

// Backfill stage_entered_at for existing rows.
db.prepare(
  `UPDATE applications
   SET stage_entered_at = COALESCE(NULLIF(stage_entered_at, ''), NULLIF(applied_date, ''), updated_at)
   WHERE stage_entered_at IS NULL OR stage_entered_at = ''`
).run();

db.exec("CREATE INDEX IF NOT EXISTS idx_applications_user ON applications (user_email)");

module.exports = db;
