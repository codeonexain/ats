# ATS Tracker

A private application tracking system for job hunters. Track every application, stage, rejection reason, CV version, and hiring funnel performance in one place.

## Architecture

* **Frontend**: static `index.html` + `app.js` + `styles.css` (served by nginx)
* **Backend**: Express API + SQLite (`backend/`)
* **Auth**: single-account login with httpOnly session cookie; passwords hashed with bcrypt
* **Deploy**: Docker Compose (`ats` frontend on port 8081, `ats-backend` API)

## Features

* Application management (add, edit, delete) with company, role, date, salary, notes
* Status and interview-stage tracking
* CV version tracking with offer-rate hints in analytics
* Rejection stage/reason logging
* KPI dashboard, rejection breakdown, monthly trend
* Search and filter
* JSON export / import (transactional bulk save)
* Account reset so you can replace a forgotten or unwanted login

## Quick start (Docker)

```bash
cp .env.example .env
# set SESSION_SECRET to a long random string
docker compose up --build
```

Open http://localhost:8081

### First login / "account already exists"

This app allows **one** account. If register says an account already exists:

1. Click **Reset Login**
2. Enter the **current** password (or enable force reset — see below)
3. Create a new email/password

Forgotten password recovery (local only):

```bash
# in .env
ALLOW_FORCE_RESET=1
```

Restart the backend, then use Reset Login and leave the password blank to wipe the account.

## Local backend (without Docker)

```bash
cd backend
npm install
npm start
```

API listens on port 3000. SQLite file is created at `backend/data/ats.db` automatically.

Serve the frontend separately (or use the nginx container) so `/api` is proxied to the backend. The included `nginx.conf` does this in Docker.

## API overview

| Method | Path | Notes |
|--------|------|--------|
| POST | `/api/auth/register` | Create the single account |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/session` | Current session + whether an account exists |
| POST | `/api/auth/logout` | Clear session |
| POST | `/api/auth/reset-account` | Delete account (password or force) |
| GET/POST | `/api/applications` | List / create |
| PUT/DELETE | `/api/applications/:id` | Update / delete one |
| DELETE | `/api/applications` | Clear all (transactional) |
| POST | `/api/applications/bulk` | Bulk upsert / replace |

## Environment

See `.env.example`:

* `SESSION_SECRET` — required for real deployments
* `COOKIE_SECURE=1` — when serving over HTTPS
* `TRUST_PROXY=1` — behind nginx/Traefik (set in Compose)
* `ALLOW_FORCE_RESET=1` — allow wiping the account without a password (dev/recovery only)
* `DB_PATH` — SQLite file path (default `/data/ats.db` in Docker)

## Data

Application data lives in SQLite. Use **Export JSON** for backups. **Clear All Data** wipes applications but keeps the login unless you use Reset Login.
