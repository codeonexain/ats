"use strict";

// Auth now lives server-side (see backend/src/server.js). The frontend just
// calls these endpoints and relies on the httpOnly session cookie the
// backend sets on login/register; no more localStorage-based auth.
const API_BASE = "/api";

const appRoot = document.getElementById("appRoot");
const authGate = document.getElementById("authGate");
const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authConfirm = document.getElementById("authConfirm");
const confirmWrap = document.getElementById("confirmWrap");
const authError = document.getElementById("authError");
const authSubmit = document.getElementById("authSubmit");
const createAccountBtn = document.getElementById("createAccountBtn");
const resetLoginBtn = document.getElementById("resetLoginBtn");
const resetHint = document.getElementById("resetHint");
const logoutBtn = document.getElementById("logoutBtn");

const form = document.getElementById("applicationForm");
const applicationId = document.getElementById("applicationId");
const companyInput = document.getElementById("company");
const positionInput = document.getElementById("position");
const appliedDateInput = document.getElementById("appliedDate");
const statusInput = document.getElementById("status");
const stageInput = document.getElementById("stage");
const cvUsedInput = document.getElementById("cvUsed");
const sourceInput = document.getElementById("source");
const salaryRangeInput = document.getElementById("salaryRange");
const notesInput = document.getElementById("notes");
const rejectionFields = document.getElementById("rejectionFields");
const rejectionStageInput = document.getElementById("rejectionStage");
const rejectionReasonInput = document.getElementById("rejectionReason");

const searchInput = document.getElementById("searchInput");
const statusFilterInput = document.getElementById("statusFilter");
const cvFilterInput = document.getElementById("cvFilter");

const applicationsTable = document.getElementById("applicationsTable");
const kpiGrid = document.getElementById("kpiGrid");
const rejectionChart = document.getElementById("rejectionChart");
const cvChart = document.getElementById("cvChart");
const trendChart = document.getElementById("trendChart");

const resetBtn = document.getElementById("resetBtn");
const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const clearDataBtn = document.getElementById("clearDataBtn");
const sampleBtn = document.getElementById("sampleBtn");

let applications = [];
let authMode = "signin";

boot();

async function boot() {
  document.body.classList.add("auth-locked");
  appRoot.classList.add("is-hidden");
  authGate.classList.remove("is-hidden");

  const session = await fetchSession();

  if (session.email) {
    unlockApp();
    initApp();
    return;
  }

  setupAuthMode(!session.accountExists);

  authForm.addEventListener("submit", handleAuthSubmit);
  createAccountBtn.addEventListener("click", handleCreateAccountClick);
  resetLoginBtn.addEventListener("click", handleResetLogin);
}

async function fetchSession() {
  try {
    const response = await fetch(`${API_BASE}/auth/session`, { credentials: "same-origin" });
    if (!response.ok) return { email: null, accountExists: false };
    return await response.json();
  } catch {
    return { email: null, accountExists: false };
  }
}

let appInitialized = false;

async function initApp() {
  if (appInitialized) return;
  appInitialized = true;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const payload = normalizePayload(new FormData(form));
    const isUpdate = applications.some((item) => item.id === payload.id);

    try {
      const saved = isUpdate
        ? await updateApplication(payload.id, payload)
        : await createApplication(payload);

      const existingIndex = applications.findIndex((item) => item.id === saved.id);
      if (existingIndex >= 0) {
        applications[existingIndex] = saved;
      } else {
        applications.push(saved);
      }
    } catch (error) {
      window.alert(`Could not save application: ${error.message}`);
      return;
    }

    renderAll();
    resetForm();
  });

  statusInput.addEventListener("change", toggleRejectionFields);
  resetBtn.addEventListener("click", resetForm);

  applicationsTable.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;

    const id = target.dataset.id;
    const action = target.dataset.action;
    if (!id || !action) return;

    const app = applications.find((item) => item.id === id);
    if (!app) return;

    if (action === "delete") {
      const ok = window.confirm(`Delete application for ${app.company} - ${app.position}?`);
      if (!ok) return;

      try {
        await deleteApplication(id);
      } catch (error) {
        window.alert(`Could not delete application: ${error.message}`);
        return;
      }

      applications = applications.filter((item) => item.id !== id);
      renderAll();
      return;
    }

    if (action === "edit") {
      applicationId.value = app.id;
      companyInput.value = app.company;
      positionInput.value = app.position;
      appliedDateInput.value = app.appliedDate;
      statusInput.value = app.status;
      stageInput.value = app.stage;
      cvUsedInput.value = app.cvUsed;
      sourceInput.value = app.source;
      salaryRangeInput.value = app.salaryRange || "";
      notesInput.value = app.notes || "";
      rejectionStageInput.value = app.rejectionStage || "";
      rejectionReasonInput.value = app.rejectionReason || "";
      toggleRejectionFields();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  [searchInput, statusFilterInput, cvFilterInput].forEach((input) => {
    input.addEventListener("input", renderTable);
    input.addEventListener("change", renderTable);
  });

  clearDataBtn.addEventListener("click", async () => {
    const ok = window.confirm("Clear all stored ATS data? This cannot be undone.");
    if (!ok) return;

    try {
      await Promise.all(applications.map((item) => deleteApplication(item.id)));
    } catch (error) {
      window.alert(`Could not clear all data: ${error.message}`);
    }

    applications = await fetchApplications();
    resetForm();
    renderAll();
  });

  exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(applications, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ats-applications.json";
    link.click();
    URL.revokeObjectURL(url);
  });

  importFile.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      importFile.value = "";

      let parsed;
      try {
        parsed = JSON.parse(String(reader.result || ""));
      } catch {
        window.alert("Import failed: the file is not valid JSON.");
        return;
      }

      if (!Array.isArray(parsed)) {
        window.alert("Import failed: expected a JSON array of applications, like the Export JSON output.");
        return;
      }

      const incoming = parsed.map(normalizeImportedEntry);

      if (!applications.length) {
        try {
          await Promise.all(incoming.map((item) => createApplication(item)));
        } catch (error) {
          window.alert(`Import failed: ${error.message}`);
          return;
        }

        applications = await fetchApplications();
        renderAll();
        resetForm();
        window.alert(`Imported ${incoming.length} application(s).`);
        return;
      }

      const ok = window.confirm(
        `Merge ${incoming.length} imported application(s) into your existing ${applications.length}? ` +
        "New entries are added; matching entries keep whichever version is newer. " +
        "(To replace everything instead, use Clear All Data first.)"
      );
      if (!ok) return;

      const result = mergeApplications(applications, incoming);

      try {
        await Promise.all(
          result.changes.map((change) =>
            change.type === "add"
              ? createApplication(change.item)
              : updateApplication(change.item.id, change.item)
          )
        );
      } catch (error) {
        window.alert(`Import failed: ${error.message}`);
        return;
      }

      applications = await fetchApplications();
      renderAll();
      resetForm();
      window.alert(`Import complete: ${result.added} added, ${result.updated} updated, ${result.skipped} unchanged.`);
    };
    reader.readAsText(file);
  });

  sampleBtn.addEventListener("click", async () => {
    if (applications.length) {
      const ok = window.confirm("Sample data will replace existing data. Continue?");
      if (!ok) return;
    }

    const sampleData = [
      {
        id: uid(),
        company: "Hey Holy",
        position: "Customer Success Team Lead",
        appliedDate: isoDateDaysAgo(21),
        status: "in-progress",
        stage: "hiring-manager",
        cvUsed: "cv-team-lead.html",
        source: "linkedin",
        salaryRange: "58k-68k EUR",
        notes: "Strong match on people leadership and KPI ownership.",
        rejectionStage: "",
        rejectionReason: "",
        updatedAt: new Date().toISOString(),
      },
      {
        id: uid(),
        company: "PawSure",
        position: "Customer Operations Lead",
        appliedDate: isoDateDaysAgo(34),
        status: "rejected",
        stage: "final-interview",
        cvUsed: "cv-team-lead.html",
        source: "company-site",
        salaryRange: "60k-70k EUR",
        notes: "Need stronger domain examples in insurance.",
        rejectionStage: "final-interview",
        rejectionReason: "Selected candidate with direct pet-insurance background.",
        updatedAt: new Date().toISOString(),
      },
      {
        id: uid(),
        company: "FinNest",
        position: "Project Manager, Customer Experience",
        appliedDate: isoDateDaysAgo(9),
        status: "applied",
        stage: "screening",
        cvUsed: "cv-en.html",
        source: "referral",
        salaryRange: "62k-72k EUR",
        notes: "Referral from former colleague.",
        rejectionStage: "",
        rejectionReason: "",
        updatedAt: new Date().toISOString(),
      },
    ];

    try {
      if (applications.length) {
        await Promise.all(applications.map((item) => deleteApplication(item.id)));
      }
      await Promise.all(sampleData.map((item) => createApplication(item)));
    } catch (error) {
      window.alert(`Could not load sample data: ${error.message}`);
      return;
    }

    applications = await fetchApplications();
    renderAll();
    resetForm();
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "same-origin" });
    } catch {
      // Ignore network errors here — reloading still sends the user back
      // to the auth gate, and fetchSession() will re-check the real state.
    }
    window.location.reload();
  });

  applications = await fetchApplications();
  resetForm();
  renderAll();
}

function setupAuthMode(isFirstSetup) {
  if (isFirstSetup) {
    authMode = "create";
    authTitle.textContent = "Create Your Login";
    authSubtitle.textContent = "Set an email and password to lock your ATS on this browser.";
    confirmWrap.classList.remove("is-hidden");
    authSubmit.textContent = "Create Account";
    createAccountBtn.classList.add("is-hidden");
    resetLoginBtn.classList.remove("is-hidden");
    resetHint.classList.remove("is-hidden");
  } else {
    authMode = "signin";
    authTitle.textContent = "Sign In";
    authSubtitle.textContent = "Use your credentials to access your application tracker.";
    confirmWrap.classList.add("is-hidden");
    authSubmit.textContent = "Sign In";
    createAccountBtn.classList.remove("is-hidden");
    resetLoginBtn.classList.remove("is-hidden");
    resetHint.classList.remove("is-hidden");
  }
}

function handleResetLogin() {
  // NOTE: the backend only supports one registered account and has no
  // "delete account" endpoint yet, so this can't actually reset server-side
  // state. It just clears the form and flips the UI back to sign-in mode.
  // Wire this up once a real account-reset endpoint exists.
  const ok = window.confirm("Reset the sign-in form? This does not delete the account on the server.");
  if (!ok) return;

  authForm.reset();
  clearAuthError();
  setupAuthMode(false);
}

function showAuthError(message) {
  authError.textContent = message;
  authError.classList.remove("is-hidden");
}

function clearAuthError() {
  authError.textContent = "";
  authError.classList.add("is-hidden");
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  clearAuthError();

  const email = authEmail.value.trim().toLowerCase();
  const password = authPassword.value;
  const confirmPassword = authConfirm.value;

  if (authMode === "create") {
    await createAccount(email, password, confirmPassword);
    return;
  }

  await signIn(email, password);
}

async function handleCreateAccountClick() {
  clearAuthError();

  if (authMode !== "create") {
    setupAuthMode(true);
  }

  const email = authEmail.value.trim().toLowerCase();
  const password = authPassword.value;
  const confirmPassword = authConfirm.value;

  await createAccount(email, password, confirmPassword);
}

async function createAccount(email, password, confirmPassword) {
  if (!email || !password) {
    showAuthError("Enter email and password to create an account.");
    return;
  }

  if (password.length < 6) {
    showAuthError("Password must be at least 6 characters.");
    return;
  }

  if (!confirmPassword) {
    showAuthError("Please confirm your password.");
    authConfirm.focus();
    return;
  }

  if (password !== confirmPassword) {
    showAuthError("Passwords do not match.");
    return;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    showAuthError("Could not reach the server. Please try again.");
    return;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    showAuthError(data.error || "Could not create account.");
    return;
  }

  unlockApp();
  initApp();
}

// This is the one fully wired endpoint (see backend/src/server.js
// POST /api/auth/login). The backend hashes+compares the password and, on
// success, sets an httpOnly session cookie — the frontend never sees or
// stores a password hash anymore.
async function signIn(email, password) {
  if (!email || !password) {
    showAuthError("Email and password are required.");
    return;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    showAuthError("Could not reach the server. Please try again.");
    return;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    showAuthError(data.error || "Invalid email or password.");
    return;
  }

  unlockApp();
  initApp();
}

function unlockApp() {
  authGate.classList.add("is-hidden");
  appRoot.classList.remove("is-hidden");
  document.body.classList.remove("auth-locked");
}

// Applications now live in the backend (SQLite via /api/applications) —
// see backend/src/server.js. Same fetch() + session-cookie pattern as the
// auth calls above; errors are surfaced to the caller so button handlers
// can alert() and skip the local mutation on failure.
async function fetchApplications() {
  const response = await fetch(`${API_BASE}/applications`, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error("Could not load applications from the server.");
  }
  return response.json();
}

async function createApplication(payload) {
  const response = await fetch(`${API_BASE}/applications`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Could not create application.");
  }
  return response.json();
}

async function updateApplication(id, payload) {
  const response = await fetch(`${API_BASE}/applications/${encodeURIComponent(id)}`, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Could not update application.");
  }
  return response.json();
}

async function deleteApplication(id) {
  const response = await fetch(`${API_BASE}/applications/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!response.ok && response.status !== 404) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Could not delete application.");
  }
}

function uid() {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return String(Date.now() + Math.random());
}

function normalizePayload(formData) {
  const status = formData.get("status");
  const isRejected = status === "rejected";

  return {
    id: applicationId.value || uid(),
    company: String(formData.get("company") || "").trim(),
    position: String(formData.get("position") || "").trim(),
    appliedDate: String(formData.get("appliedDate") || ""),
    status,
    stage: String(formData.get("stage") || "application"),
    cvUsed: String(formData.get("cvUsed") || "other"),
    source: String(formData.get("source") || "other"),
    salaryRange: String(formData.get("salaryRange") || "").trim(),
    notes: String(formData.get("notes") || "").trim(),
    rejectionStage: isRejected ? String(formData.get("rejectionStage") || "") : "",
    rejectionReason: isRejected ? String(formData.get("rejectionReason") || "").trim() : "",
    updatedAt: new Date().toISOString(),
  };
}

function normalizeImportedEntry(raw) {
  const entry = raw && typeof raw === "object" ? raw : {};
  const status = String(entry.status || "applied");

  return {
    id: String(entry.id || uid()),
    company: String(entry.company || "").trim() || "Unknown",
    position: String(entry.position || "").trim() || "Unknown",
    appliedDate: String(entry.appliedDate || ""),
    status,
    stage: String(entry.stage || "application"),
    cvUsed: String(entry.cvUsed || "other"),
    source: String(entry.source || "other"),
    salaryRange: String(entry.salaryRange || "").trim(),
    notes: String(entry.notes || "").trim(),
    rejectionStage: status === "rejected" ? String(entry.rejectionStage || "") : "",
    rejectionReason: status === "rejected" ? String(entry.rejectionReason || "").trim() : "",
    updatedAt: String(entry.updatedAt || new Date().toISOString()),
  };
}

function dedupeKey(item) {
  const company = String(item.company || "").trim().toLowerCase();
  const position = String(item.position || "").trim().toLowerCase();
  return `${company}|${position}|${String(item.appliedDate || "")}`;
}

function mergeApplications(existing, incoming) {
  const merged = existing.slice();
  const indexById = new Map();
  const indexByKey = new Map();
  merged.forEach((item, index) => {
    indexById.set(item.id, index);
    indexByKey.set(dedupeKey(item), index);
  });

  let added = 0;
  let updated = 0;
  let skipped = 0;
  const changes = [];

  incoming.forEach((entry) => {
    const index = indexById.has(entry.id)
      ? indexById.get(entry.id)
      : indexByKey.get(dedupeKey(entry));

    if (index === undefined) {
      merged.push(entry);
      indexById.set(entry.id, merged.length - 1);
      indexByKey.set(dedupeKey(entry), merged.length - 1);
      added += 1;
      changes.push({ type: "add", item: entry });
      return;
    }

    const current = merged[index];
    if (new Date(entry.updatedAt || 0) > new Date(current.updatedAt || 0)) {
      const mergedItem = { ...entry, id: current.id };
      merged[index] = mergedItem;
      updated += 1;
      changes.push({ type: "update", item: mergedItem });
    } else {
      skipped += 1;
    }
  });

  return { merged, added, updated, skipped, changes };
}

function toggleRejectionFields() {
  const show = statusInput.value === "rejected";
  rejectionFields.classList.toggle("is-hidden", !show);
}

function resetForm() {
  form.reset();
  applicationId.value = "";
  statusInput.value = "applied";
  stageInput.value = "application";
  sourceInput.value = "linkedin";
  cvUsedInput.value = "cv-team-lead.html";
  toggleRejectionFields();
}

function formatDate(dateString) {
  if (!dateString) return "-";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-GB");
}

function toLabel(input) {
  return String(input || "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function filteredApplications() {
  const search = searchInput.value.trim().toLowerCase();
  const statusFilter = statusFilterInput.value;
  const cvFilter = cvFilterInput.value;

  return applications
    .filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (cvFilter !== "all" && item.cvUsed !== cvFilter) return false;
      if (!search) return true;

      const haystack = `${item.company} ${item.position}`.toLowerCase();
      return haystack.includes(search);
    })
    .sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate));
}

function renderTable() {
  const rows = filteredApplications();

  if (!rows.length) {
    applicationsTable.innerHTML = '<tr><td colspan="9" class="empty-state">No applications found. Add your first one above.</td></tr>';
    return;
  }

  applicationsTable.innerHTML = rows
    .map((item) => {
      const rejectionText = item.status === "rejected"
        ? `${toLabel(item.rejectionStage || "unknown")}: ${item.rejectionReason || "No reason provided"}`
        : "-";

      return `
        <tr>
          <td><strong>${escapeHtml(item.company)}</strong></td>
          <td>${escapeHtml(item.position)}</td>
          <td>${formatDate(item.appliedDate)}</td>
          <td><span class="status-pill status-pill--${escapeHtml(item.status)}">${toLabel(item.status)}</span></td>
          <td>${escapeHtml(toLabel(item.stage))}</td>
          <td>${escapeHtml(item.cvUsed)}</td>
          <td>${escapeHtml(toLabel(item.source))}</td>
          <td>${escapeHtml(rejectionText)}</td>
          <td>
            <div class="row-actions">
              <button class="row-btn" data-action="edit" data-id="${escapeHtml(item.id)}">Edit</button>
              <button class="row-btn" data-action="delete" data-id="${escapeHtml(item.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function metricCard(label, value) {
  return `
    <article class="kpi">
      <div class="kpi__label">${label}</div>
      <div class="kpi__value">${value}</div>
    </article>
  `;
}

function renderKpis() {
  const total = applications.length;
  const rejected = applications.filter((item) => item.status === "rejected").length;
  const offers = applications.filter((item) => item.status === "offer").length;
  const active = applications.filter((item) => item.status === "applied" || item.status === "in-progress").length;
  const thisMonth = applications.filter((item) => {
    const d = new Date(item.appliedDate);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const responseCount = applications.filter((item) => item.stage !== "application").length;
  const responseRate = total ? `${Math.round((responseCount / total) * 100)}%` : "0%";
  const offerRate = total ? `${Math.round((offers / total) * 100)}%` : "0%";

  kpiGrid.innerHTML = [
    metricCard("Total Applications", total),
    metricCard("Active Pipeline", active),
    metricCard("Applied This Month", thisMonth),
    metricCard("Offers", offers),
    metricCard("Rejections", rejected),
    metricCard("Response Rate", responseRate),
    metricCard("Offer Rate", offerRate),
  ].join("");
}

function renderBarChart(target, data, altColor = false) {
  const entries = Object.entries(data);

  if (!entries.length) {
    target.innerHTML = '<p class="empty-state">No data yet.</p>';
    return;
  }

  const max = Math.max(...entries.map(([, value]) => value), 1);

  target.innerHTML = entries
    .map(([label, value]) => {
      const width = Math.round((value / max) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(toLabel(label))}</span>
          <div class="bar-track">
            <div class="bar-fill ${altColor ? "bar-fill--alt" : ""}" style="width:${width}%"></div>
          </div>
          <strong>${value}</strong>
        </div>
      `;
    })
    .join("");
}

function renderTrend() {
  const now = new Date();
  const buckets = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-GB", { month: "short" });
    buckets.push({ key, label, count: 0 });
  }

  applications.forEach((item) => {
    if (!item.appliedDate) return;
    const d = new Date(item.appliedDate);
    if (Number.isNaN(d.getTime())) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.find((entry) => entry.key === key);
    if (bucket) bucket.count += 1;
  });

  const max = Math.max(...buckets.map((b) => b.count), 1);

  trendChart.innerHTML = buckets
    .map((bucket) => {
      const height = Math.round((bucket.count / max) * 110) + 8;
      return `
        <div class="line-col">
          <div class="line-col__value">${bucket.count}</div>
          <div class="line-col__bar" style="height:${height}px"></div>
          <div class="line-col__label">${bucket.label}</div>
        </div>
      `;
    })
    .join("");
}

function renderAnalytics() {
  renderKpis();

  const rejectionData = {};
  const cvData = {};

  applications.forEach((item) => {
    if (item.status === "rejected") {
      const key = item.rejectionStage || item.stage || "unknown";
      rejectionData[key] = (rejectionData[key] || 0) + 1;
    }
    cvData[item.cvUsed] = (cvData[item.cvUsed] || 0) + 1;
  });

  renderBarChart(rejectionChart, rejectionData, true);
  renderBarChart(cvChart, cvData);
  renderTrend();
}

function renderAll() {
  renderTable();
  renderAnalytics();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isoDateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
