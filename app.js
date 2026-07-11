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
const authSwitchPrompt = document.getElementById("authSwitchPrompt");
const logoutBtn = document.getElementById("logoutBtn");
const userEmailLabel = document.getElementById("userEmailLabel");

let currentUserEmail = null;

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
const jobUrlInput = document.getElementById("jobUrl");
const contactNameInput = document.getElementById("contactName");
const lastTouchNoteInput = document.getElementById("lastTouchNote");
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
const funnelChart = document.getElementById("funnelChart");
const trendChart = document.getElementById("trendChart");

const resetBtn = document.getElementById("resetBtn");
const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const clearDataBtn = document.getElementById("clearDataBtn");
const sampleBtn = document.getElementById("sampleBtn");

const modalRoot = document.getElementById("modalRoot");
const modalTitle = document.getElementById("modalTitle");
const modalMessage = document.getElementById("modalMessage");
const modalFieldWrap = document.getElementById("modalFieldWrap");
const modalInput = document.getElementById("modalInput");
const modalInputLabel = document.getElementById("modalInputLabel");
const modalCheckWrap = document.getElementById("modalCheckWrap");
const modalCheck = document.getElementById("modalCheck");
const modalCheckLabel = document.getElementById("modalCheckLabel");
const modalCancel = document.getElementById("modalCancel");
const modalConfirm = document.getElementById("modalConfirm");
const toastRoot = document.getElementById("toastRoot");

let applications = [];
let authMode = "signin";
let modalResolver = null;

boot();

function wirePasswordToggles() {
  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.getAttribute("data-password-toggle"));
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      button.setAttribute("title", showing ? "Show password" : "Hide password");
      button.querySelector(".icon-eye")?.classList.toggle("is-hidden", !showing);
      button.querySelector(".icon-eye-off")?.classList.toggle("is-hidden", showing);
    });
  });
}

function showToast(message, tone = "ok") {
  const toast = document.createElement("div");
  toast.className = `toast toast--${tone}`;
  toast.textContent = message;
  toastRoot.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 3200);
}

function closeModal(result) {
  if (!modalResolver) return;
  modalRoot.classList.add("is-hidden");
  document.body.classList.remove("modal-open");
  const resolve = modalResolver;
  modalResolver = null;
  resolve(result);
}

function openModal(options) {
  const {
    title,
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    danger = false,
    showInput = false,
    inputLabel = "Password",
    inputType = "password",
    inputPlaceholder = "",
    showCheckbox = false,
    checkboxLabel = "",
    checkboxChecked = false,
    hideCancel = false,
  } = options;

  return new Promise((resolve) => {
    if (modalResolver) closeModal(null);

    modalResolver = resolve;
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalConfirm.textContent = confirmLabel;
    modalCancel.textContent = cancelLabel;
    modalConfirm.className = danger ? "btn btn--danger-solid" : "btn btn--primary";
    modalCancel.classList.toggle("is-hidden", hideCancel);

    if (showInput) {
      modalFieldWrap.classList.remove("is-hidden");
      modalInputLabel.textContent = inputLabel;
      modalInput.type = inputType;
      modalInput.placeholder = inputPlaceholder;
      modalInput.value = "";
      // Reset eye icons for modal password field
      const toggle = modalFieldWrap.querySelector("[data-password-toggle]");
      if (toggle && inputType === "password") {
        toggle.querySelector(".icon-eye")?.classList.remove("is-hidden");
        toggle.querySelector(".icon-eye-off")?.classList.add("is-hidden");
        toggle.setAttribute("aria-label", "Show password");
      }
    } else {
      modalFieldWrap.classList.add("is-hidden");
    }

    if (showCheckbox) {
      modalCheckWrap.classList.remove("is-hidden");
      modalCheckLabel.textContent = checkboxLabel;
      modalCheck.checked = checkboxChecked;
    } else {
      modalCheckWrap.classList.add("is-hidden");
    }

    modalRoot.classList.remove("is-hidden");
    document.body.classList.add("modal-open");

    window.requestAnimationFrame(() => {
      if (showInput) modalInput.focus();
      else modalConfirm.focus();
    });
  });
}

function showAlert({ title = "Notice", message, confirmLabel = "OK" }) {
  return openModal({
    title,
    message,
    confirmLabel,
    hideCancel: true,
  }).then(() => undefined);
}

function showConfirm({
  title = "Confirm",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
}) {
  return openModal({
    title,
    message,
    confirmLabel,
    cancelLabel,
    danger,
  }).then((result) => Boolean(result && result.confirmed));
}

modalCancel.addEventListener("click", () => closeModal(null));
modalRoot.querySelector("[data-modal-dismiss]")?.addEventListener("click", () => closeModal(null));
modalConfirm.addEventListener("click", () => {
  closeModal({
    confirmed: true,
    value: modalInput.value,
    checked: modalCheck.checked,
  });
});
modalInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    modalConfirm.click();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalResolver) closeModal(null);
});

async function boot() {
  wirePasswordToggles();
  document.body.classList.add("auth-locked");
  appRoot.classList.add("is-hidden");
  authGate.classList.remove("is-hidden");

  const session = await fetchSession();
  currentUserEmail = session.email || null;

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
      await showAlert({ title: "Save failed", message: `Could not save application: ${error.message}` });
      return;
    }

    renderAll();
    resetForm();
    showToast("Application saved");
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
      const ok = await showConfirm({
        title: "Delete application",
        message: `Delete application for ${app.company} — ${app.position}? This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      });
      if (!ok) return;

      try {
        await deleteApplication(id);
      } catch (error) {
        await showAlert({ title: "Delete failed", message: `Could not delete application: ${error.message}` });
        return;
      }

      applications = applications.filter((item) => item.id !== id);
      renderAll();
      showToast("Application deleted");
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
      if (jobUrlInput) jobUrlInput.value = app.jobUrl || "";
      if (contactNameInput) contactNameInput.value = app.contactName || "";
      if (lastTouchNoteInput) lastTouchNoteInput.value = app.lastTouchNote || "";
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
    const ok = await showConfirm({
      title: "Clear all data",
      message: "Clear all stored ATS applications? This cannot be undone.",
      confirmLabel: "Clear everything",
      danger: true,
    });
    if (!ok) return;

    try {
      await clearAllApplications();
      applications = [];
    } catch (error) {
      await showAlert({ title: "Clear failed", message: `Could not clear all data: ${error.message}` });
      return;
    }

    resetForm();
    renderAll();
    showToast("All applications cleared");
  });

  exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(applications, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ats-applications.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Exported applications JSON");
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
        await showAlert({ title: "Import failed", message: "The file is not valid JSON." });
        return;
      }

      if (!Array.isArray(parsed)) {
        await showAlert({
          title: "Import failed",
          message: "Expected a JSON array of applications, like the Export JSON output.",
        });
        return;
      }

      const incoming = parsed.map(normalizeImportedEntry);

      if (!applications.length) {
        try {
          const result = await bulkApplications(incoming, { replaceAll: false });
          applications = result.applications;
        } catch (error) {
          await showAlert({ title: "Import failed", message: error.message });
          return;
        }

        renderAll();
        resetForm();
        showToast(`Imported ${incoming.length} application(s)`);
        return;
      }

      const ok = await showConfirm({
        title: "Merge import",
        message:
          `Merge ${incoming.length} imported application(s) into your existing ${applications.length}?\n\n` +
          "Matching ids are updated; new ids are added. To replace everything instead, use Clear All Data first.",
        confirmLabel: "Merge",
      });
      if (!ok) return;

      const result = mergeApplications(applications, incoming);
      const toUpsert = result.changes.map((change) => change.item);

      try {
        const bulk = await bulkApplications(toUpsert, { replaceAll: false });
        applications = bulk.applications;
      } catch (error) {
        await showAlert({ title: "Import failed", message: error.message });
        return;
      }

      renderAll();
      resetForm();
      showToast(`Import complete: ${result.added} added, ${result.updated} updated, ${result.skipped} unchanged`);
    };
    reader.readAsText(file);
  });

  sampleBtn.addEventListener("click", async () => {
    if (applications.length) {
      const ok = await showConfirm({
        title: "Load sample data",
        message: "Sample data will replace all existing applications. Continue?",
        confirmLabel: "Replace with sample",
        danger: true,
      });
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
      const result = await bulkApplications(sampleData, { replaceAll: true });
      applications = result.applications;
    } catch (error) {
      await showAlert({ title: "Sample data failed", message: `Could not load sample data: ${error.message}` });
      return;
    }

    renderAll();
    resetForm();
    showToast("Sample data loaded");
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

  try {
    applications = await fetchApplications();
  } catch (error) {
    await showAlert({ title: "Load failed", message: `Could not load applications: ${error.message}` });
    applications = [];
  }

  resetForm();
  renderAll();
}

function setupAuthMode(isFirstSetup) {
  if (isFirstSetup) {
    authMode = "create";
    authTitle.textContent = "Create your account";
    authSubtitle.textContent = "Set an email and password to secure your application tracker.";
    confirmWrap.classList.remove("is-hidden");
    authPassword.autocomplete = "new-password";
    authSubmit.textContent = "Create account";
    authSwitchPrompt.textContent = "Already have an account?";
    createAccountBtn.textContent = "Sign in";
    createAccountBtn.classList.remove("is-hidden");
    resetLoginBtn.classList.remove("is-hidden");
    resetHint.classList.remove("is-hidden");
  } else {
    authMode = "signin";
    authTitle.textContent = "Welcome back";
    authSubtitle.textContent = "Sign in to continue tracking your applications.";
    confirmWrap.classList.add("is-hidden");
    authPassword.autocomplete = "current-password";
    authSubmit.textContent = "Sign in";
    authSwitchPrompt.textContent = "Don't have an account?";
    createAccountBtn.textContent = "Create account";
    createAccountBtn.classList.remove("is-hidden");
    resetLoginBtn.classList.remove("is-hidden");
    resetHint.classList.remove("is-hidden");
  }
}

async function handleResetLogin() {
  clearAuthError();

  const email = authEmail.value.trim().toLowerCase();
  if (!email) {
    showAuthError("Enter the account email above, then use Reset Login.");
    authEmail.focus();
    return;
  }

  const result = await openModal({
    title: "Reset login",
    message:
      `Enter the password for ${email} to remove that account so it can be re-created.\n\n` +
      "Leave the password blank only if force reset is enabled on the server.",
    confirmLabel: "Reset account",
    danger: true,
    showInput: true,
    inputLabel: "Current password",
    inputType: "password",
    inputPlaceholder: "Current password (optional if force reset)",
    showCheckbox: true,
    checkboxLabel: "Also delete that account's saved applications",
    checkboxChecked: false,
  });

  if (!result || !result.confirmed) return;

  await resetAccount(email, result.value || "", Boolean(result.checked));
}

async function resetAccount(email, password, clearApplications) {
  let response;
  try {
    response = await fetch(`${API_BASE}/auth/reset-account`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: password || "",
        clearApplications,
        force: !password,
      }),
    });
  } catch {
    showAuthError("Could not reach the server. Please try again.");
    return;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    showAuthError(data.error || "Could not reset account.");
    return;
  }

  authForm.reset();
  clearAuthError();
  setupAuthMode(true);
  showToast("Account removed — create a new login");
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

  // Toggle between sign-in and create modes from the footer link.
  if (authMode === "signin") {
    setupAuthMode(true);
    authConfirm.focus();
    return;
  }

  setupAuthMode(false);
  authEmail.focus();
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

  currentUserEmail = email;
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

  currentUserEmail = email;
  unlockApp();
  initApp();
}

function unlockApp() {
  authGate.classList.add("is-hidden");
  appRoot.classList.remove("is-hidden");
  document.body.classList.remove("auth-locked");
  if (userEmailLabel) {
    if (currentUserEmail) {
      userEmailLabel.textContent = currentUserEmail;
      userEmailLabel.hidden = false;
    } else {
      userEmailLabel.hidden = true;
    }
  }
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

async function clearAllApplications() {
  const response = await fetch(`${API_BASE}/applications`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Could not clear applications.");
  }
  return response.json();
}

async function bulkApplications(items, { replaceAll = false } = {}) {
  const response = await fetch(`${API_BASE}/applications/bulk`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items, replaceAll }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Bulk save failed.");
  }
  return response.json();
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
    jobUrl: String(formData.get("jobUrl") || "").trim(),
    contactName: String(formData.get("contactName") || "").trim(),
    lastTouchNote: String(formData.get("lastTouchNote") || "").trim(),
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
    jobUrl: String(entry.jobUrl || "").trim(),
    contactName: String(entry.contactName || "").trim(),
    lastTouchNote: String(entry.lastTouchNote || "").trim(),
    stageEnteredAt: String(entry.stageEnteredAt || entry.appliedDate || ""),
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
  if (jobUrlInput) jobUrlInput.value = "";
  if (contactNameInput) contactNameInput.value = "";
  if (lastTouchNoteInput) lastTouchNoteInput.value = "";
  toggleRejectionFields();
}

function formatDate(dateString) {
  if (!dateString) return "-";
  // Date-only (YYYY-MM-DD) — parse as local calendar date to avoid UTC day shift.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateString));
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(dateString);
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

      const haystack = `${item.company} ${item.position} ${item.contactName || ""} ${item.lastTouchNote || ""}`.toLowerCase();
      return haystack.includes(search);
    })
    .sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate));
}

const FUNNEL_STAGES = [
  "application",
  "screening",
  "hr-interview",
  "hiring-manager",
  "case-study",
  "final-interview",
  "offer",
];

function stageIndex(stage) {
  const index = FUNNEL_STAGES.indexOf(String(stage || ""));
  return index >= 0 ? index : 0;
}

function maxStageReached(item) {
  if (item.status === "offer") return stageIndex("offer");
  const current = stageIndex(item.stage);
  const rejectedAt = item.status === "rejected" ? stageIndex(item.rejectionStage || item.stage) : -1;
  return Math.max(current, rejectedAt);
}

function parseFlexibleDate(value) {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function daysBetween(start, end) {
  if (!start || !end) return null;
  const ms = end.getTime() - start.getTime();
  if (ms < 0) return null;
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function cvPreviewHref(cvUsed) {
  if (!cvUsed || cvUsed === "other") return null;
  return `CVs/${encodeURIComponent(cvUsed)}`;
}

function renderTable() {
  const rows = filteredApplications();

  if (!rows.length) {
    applicationsTable.innerHTML = '<tr><td colspan="9" class="empty-state">No applications found. Add your first one above.</td></tr>';
    return;
  }

  applicationsTable.innerHTML = rows
    .map((item) => {
      const preview = cvPreviewHref(item.cvUsed);
      const cvCell = preview
        ? `<a class="table-link" href="${escapeHtml(preview)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.cvUsed)}</a>`
        : escapeHtml(item.cvUsed || "-");

      const jobLink = item.jobUrl
        ? `<a class="table-link" href="${escapeHtml(item.jobUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(item.jobUrl)}">Open</a>`
        : "";

      const contact = item.contactName
        ? escapeHtml(item.contactName)
        : "<span class=\"muted\">-</span>";

      const touch = item.lastTouchNote
        ? escapeHtml(item.lastTouchNote)
        : "<span class=\"muted\">-</span>";

      return `
        <tr>
          <td>
            <strong>${escapeHtml(item.company)}</strong>
            ${jobLink ? `<div class="cell-sub">${jobLink}</div>` : ""}
          </td>
          <td>${escapeHtml(item.position)}</td>
          <td>${formatDate(item.appliedDate)}</td>
          <td><span class="status-pill status-pill--${escapeHtml(item.status)}">${toLabel(item.status)}</span></td>
          <td>${escapeHtml(toLabel(item.stage))}</td>
          <td>${cvCell}</td>
          <td>${contact}</td>
          <td class="touch-cell">${touch}</td>
          <td>
            <div class="row-actions">
              <button class="row-btn" data-action="edit" data-id="${escapeHtml(item.id)}">Edit</button>
              <button class="row-btn row-btn--danger" data-action="delete" data-id="${escapeHtml(item.id)}">Delete</button>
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
    const d = parseFlexibleDate(item.appliedDate);
    if (!d) return false;
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const screeningReached = applications.filter((item) => maxStageReached(item) >= stageIndex("screening")).length;
  const responseRate = total ? `${Math.round((screeningReached / total) * 100)}%` : "0%";
  const offerRate = total ? `${Math.round((offers / total) * 100)}%` : "0%";

  const now = new Date();
  const daysInStage = applications
    .filter((item) => item.status === "applied" || item.status === "in-progress")
    .map((item) => daysBetween(parseFlexibleDate(item.stageEnteredAt || item.appliedDate), now))
    .filter((value) => value !== null);
  const medianDays = median(daysInStage);
  const medianLabel = medianDays === null ? "-" : `${medianDays}d`;

  kpiGrid.innerHTML = [
    metricCard("Total Applications", total),
    metricCard("Active Pipeline", active),
    metricCard("Applied This Month", thisMonth),
    metricCard("Offers", offers),
    metricCard("Rejections", rejected),
    metricCard("Response Rate", responseRate),
    metricCard("Offer Rate", offerRate),
    metricCard("Median days in stage", medianLabel),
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

function renderFunnel() {
  if (!funnelChart) return;

  const total = applications.length;
  if (!total) {
    funnelChart.innerHTML = '<p class="empty-state">No data yet.</p>';
    return;
  }

  const reached = FUNNEL_STAGES.map((stage) =>
    applications.filter((item) => maxStageReached(item) >= stageIndex(stage)).length
  );

  funnelChart.innerHTML = FUNNEL_STAGES.map((stage, index) => {
    const count = reached[index];
    const reachPct = Math.round((count / total) * 100);
    const prev = index === 0 ? total : reached[index - 1];
    const stepPct = prev ? Math.round((count / prev) * 100) : 0;
    const width = Math.max(8, Math.round((count / total) * 100));

    return `
      <div class="funnel-row">
        <div class="funnel-row__label">${escapeHtml(toLabel(stage))}</div>
        <div class="funnel-row__track">
          <div class="funnel-row__fill" style="width:${width}%"></div>
        </div>
        <div class="funnel-row__meta">
          <strong>${count}</strong>
          <span>${reachPct}% reach</span>
          <span>${index === 0 ? "—" : `${stepPct}% from prior`}</span>
        </div>
      </div>
    `;
  }).join("");
}

function renderCvOutcomes() {
  if (!cvChart) return;

  const stats = {};
  applications.forEach((item) => {
    const key = item.cvUsed || "other";
    if (!stats[key]) stats[key] = { total: 0, offers: 0, rejects: 0 };
    stats[key].total += 1;
    if (item.status === "offer") stats[key].offers += 1;
    if (item.status === "rejected") stats[key].rejects += 1;
  });

  const keys = Object.keys(stats);
  if (!keys.length) {
    cvChart.innerHTML = '<p class="empty-state">No data yet.</p>';
    return;
  }

  cvChart.innerHTML = keys
    .sort((a, b) => {
      const offerA = stats[a].offers / stats[a].total;
      const offerB = stats[b].offers / stats[b].total;
      return offerB - offerA || stats[b].total - stats[a].total;
    })
    .map((key) => {
      const { total, offers, rejects } = stats[key];
      const offerRate = Math.round((offers / total) * 100);
      const rejectRate = Math.round((rejects / total) * 100);
      const preview = cvPreviewHref(key);
      const title = preview
        ? `<a class="table-link" href="${escapeHtml(preview)}" target="_blank" rel="noopener noreferrer">${escapeHtml(key)}</a>`
        : escapeHtml(key);

      return `
        <article class="cv-outcome">
          <div class="cv-outcome__head">
            <strong>${title}</strong>
            <span>${total} apps</span>
          </div>
          <div class="cv-outcome__rates">
            <span class="rate rate--ok">${offerRate}% offer</span>
            <span class="rate rate--bad">${rejectRate}% reject</span>
          </div>
          <div class="cv-outcome__bars" aria-hidden="true">
            <span class="rate-bar rate-bar--ok" style="width:${offerRate}%"></span>
            <span class="rate-bar rate-bar--bad" style="width:${rejectRate}%"></span>
          </div>
        </article>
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
    const d = parseFlexibleDate(item.appliedDate);
    if (!d) return;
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
  applications.forEach((item) => {
    if (item.status === "rejected") {
      const key = item.rejectionStage || item.stage || "unknown";
      rejectionData[key] = (rejectionData[key] || 0) + 1;
    }
  });

  renderBarChart(rejectionChart, rejectionData, true);
  renderFunnel();
  renderCvOutcomes();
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
