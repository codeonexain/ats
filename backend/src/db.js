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
    updated_at TEXT NOT NULL
  );
`);

// Migrate single-account databases: add the owner column and assign existing
// rows to the account that was registered back when only one could exist.
const hasUserEmail = db
  .prepare("PRAGMA table_info(applications)")
  .all()
  .some((column) => column.name === "user_email");

if (!hasUserEmail) {
  db.exec("ALTER TABLE applications ADD COLUMN user_email TEXT NOT NULL DEFAULT ''");
  const owner = db.prepare("SELECT email FROM auth LIMIT 1").get();
  if (owner) {
    db.prepare("UPDATE applications SET user_email = ?").run(owner.email);
  }
}

db.exec("CREATE INDEX IF NOT EXISTS idx_applications_user ON applications (user_email)");

module.exports = db;
