/**
 * ============================================================
 * SOFT SCHOOL — SUPER ADMIN PANEL LOGIC
 * ------------------------------------------------------------
 * SECURITY FIX: this panel used to have "no login on purpose",
 * relying only on the URL being unpublicized — not a real
 * protection, especially in a public repo. It now requires a
 * real login (see the auth gate below): the browser exchanges a
 * username/password for a short-lived signed session token from
 * the backend (/api/admin-auth/login) and sends that token on
 * every admin API call. No static API key is ever embedded in
 * this file or stored long-term in the browser — see
 * AdminSessionService.java on the backend for why that's safe.
 *
 * UPDATED:
 *  • No built-in plans anymore — every plan is one you create.
 *  • Plans can be shared (WhatsApp / native share / copy) and printed.
 * ============================================================
 */

const SSA = window.SoftSchoolAdmin; // from access-control.js — still used for the static FEATURES catalog

/* ══════════════ ADMIN AUTH GATE ══════════════
   Session token lives ONLY in sessionStorage (cleared when the tab
   closes) — never localStorage, never hardcoded in this file, and
   never logged. Every admin API call below attaches it as
   "Authorization: Bearer <token>"; a 401 clears it and re-shows the
   login screen.
   ══════════════════════════════════════════════ */
const ADMIN_TOKEN_KEY = "ssa_admin_token";

function getAdminToken() {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY);
}
function setAdminToken(token) {
  sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
}
function clearAdminToken() {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

function showAdminLoginGate() {
  const app = document.getElementById("saApp");
  if (app) app.style.display = "none";
  const fbPage = document.getElementById("saFeedbackPage");
  if (fbPage) fbPage.classList.remove("show");

  let gate = document.getElementById("saLoginGate");
  if (!gate) {
    gate = document.createElement("div");
    gate.id = "saLoginGate";
    gate.style.cssText =
      "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;" +
      "background:#0f1115;font-family:Inter,sans-serif;z-index:9999;";
    gate.innerHTML = `
      <form id="saLoginForm" style="background:#181b22;padding:32px;border-radius:12px;width:280px;box-shadow:0 8px 30px rgba(0,0,0,.4);">
        <h2 style="color:#fff;font-size:18px;margin:0 0 16px;">Super Admin Login</h2>
        <input id="saLoginUsername" type="text" placeholder="Username" autocomplete="username"
          style="width:100%;padding:10px;margin-bottom:10px;border-radius:6px;border:1px solid #333;background:#0f1115;color:#fff;box-sizing:border-box;" required>
        <input id="saLoginPassword" type="password" placeholder="Password" autocomplete="current-password"
          style="width:100%;padding:10px;margin-bottom:14px;border-radius:6px;border:1px solid #333;background:#0f1115;color:#fff;box-sizing:border-box;" required>
        <button type="submit" style="width:100%;padding:10px;border-radius:6px;border:none;background:#4f7cff;color:#fff;font-weight:600;cursor:pointer;">Log in</button>
        <div id="saLoginError" style="color:#ff6b6b;font-size:13px;margin-top:10px;min-height:16px;"></div>
      </form>`;
    document.body.appendChild(gate);

    gate.querySelector("#saLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = gate.querySelector("#saLoginUsername").value.trim();
      const password = gate.querySelector("#saLoginPassword").value;
      const errorEl = gate.querySelector("#saLoginError");
      errorEl.textContent = "";
      try {
        const res = await fetch(ADMIN_AUTH_LOGIN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.token) {
          errorEl.textContent = data.error || "Login failed.";
          return;
        }
        setAdminToken(data.token);
        gate.remove();
        if (app) app.style.display = "";
        if (typeof initSuperAdminApp === "function") initSuperAdminApp();
      } catch (err) {
        errorEl.textContent = "Could not reach the server.";
      }
    });
  } else {
    gate.style.display = "flex";
  }
}

/* ── NEW LOCKABLE FEATURES ────────────────────────────────────
   Registered here (rather than requiring an edit to access-control.js)
   so plans/schools can lock or unlock:
     • Reports & Analysis page
     • Student B-Form picture upload
     • Staff Agreement picture upload
   Added only if not already present, so this is safe to keep even
   after access-control.js is updated to include them natively.
   ═══════════════════════════════════════════════════════════ */
[
  { key: "reports", label: "Reports & Analysis" },
  { key: "bform_pic", label: "Student B-Form Picture" },
  { key: "staff_agreement_pic", label: "Staff Agreement Picture" },
  { key: "diary", label: "Diary" },
  { key: "timetable", label: "Timetable" },
  { key: "digital_attendance", label: "Digital Attendance (ID card scanner)" },
  { key: "auto_attendance", label: "Auto Attendance (scheduled auto-save)" }
].forEach(nf => {
  if (!SSA.FEATURES.some(f => f.key === nf.key)) SSA.FEATURES.push(nf);
});

/* PAID ADD-ONS: WhatsApp, Portals and Website Management are switched on / off ONLY in the add-ons
   area (Add School step 3 and the price box of Manage School), each with its own price. They are never
   listed with the normal features of a plan or a school. */
const ADDON_KEYS = ["whatsapp", "portals", "website"];
for (let i = SSA.FEATURES.length - 1; i >= 0; i--) {
  if (ADDON_KEYS.indexOf(SSA.FEATURES[i].key) !== -1) SSA.FEATURES.splice(i, 1);
}
const FLAT_ADDONS = [
  { id: "Portals", key: "portals", flag: "portalsEnabled", price: "portalsPrice", label: "Portals", icon: "fa-id-badge",
    sub: "Staff portals such as Accountant or Receptionist", offline: true, ph: "e.g. 4000" },
  { id: "Website", key: "website", flag: "websiteEnabled", price: "websitePrice", label: "Website Management", icon: "fa-globe",
    sub: "School website content, gallery, news and API", offline: false, ph: "e.g. 6000" }
];
/** What is really locked for a school (its own locks, else its plan's) - same rule as the server. */
function effectiveLocks(s) {
  const own = String(s.locks || "").split(",").map(x => x.trim()).filter(Boolean);
  return own.length ? own : planLocks(getPlan(s.planId));
}
/** Is a paid add-on open for this saved school? Schools saved before the switches existed keep what they had. */
function addonOn(s, key) {
  if (!s.id) return false;                                    // Add School: everything starts off
  const flag = s[key === "whatsapp" ? "whatsappEnabled" : key + "Enabled"];
  return flag != null ? !!flag : effectiveLocks(s).indexOf(key) === -1;
}
/** Add-ons that are off, as lock keys. Sent with the feature locks too, so a server that does not know the
    add-on switches yet still closes them. (A newer server decides from the switches.) */
function addonLocks(deployment) {
  return ADDON_KEYS.filter(k => deployment[k + "Enabled"] === false);
}

let currentPlanId = "";
let managingSchoolId = null;
let managingLogoData = null; // null = unchanged

/* ══════════════ LOGO AUTO-OPTIMIZE ══════════════════════════
   School logos come in from <input type=file> as raw base64
   data URLs (readAsDataURL) with no size limit — a phone photo
   can easily be several MB, which is what was making the
   LONGTEXT logo column balloon. This resizes the image on a
   canvas and re-encodes it as JPEG, stepping quality (and, if
   needed, dimensions) down until the resulting data URL is
   under the target size (default 40KB). Runs entirely in the
   browser before the logo is ever sent to the backend.
   ═════════════════════════════════════════════════════════ */
function compressLogoFile(file, maxSizeKB = 40, maxDimension = 512) {
  const maxBytes = maxSizeKB * 1024;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read the file."));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file doesn't look like a valid image."));
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (!width || !height) { reject(new Error("Couldn't read image dimensions.")); return; }

        // Scale down to a sane max dimension up front — logos never need
        // to be bigger than this, and it makes the quality search below
        // converge much faster.
        if (width > maxDimension || height > maxDimension) {
          const scale = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        const render = (w, h) => {
          canvas.width = w;
          canvas.height = h;
          // Flatten onto white first — JPEG has no alpha channel, so a
          // transparent PNG logo would otherwise turn black.
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
        };

        render(width, height);

        let quality = 0.9;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        const approxBytes = (durl) => Math.round(durl.length * 0.75);

        let guard = 0;
        while (approxBytes(dataUrl) > maxBytes && guard < 20) {
          if (quality > 0.2) {
            quality -= 0.1;
          } else {
            // Quality is already low and it's still too big — shrink
            // the canvas further instead of degrading quality more.
            width = Math.round(width * 0.85);
            height = Math.round(height * 0.85);
            if (width < 40 || height < 40) break; // don't go below usable size
            render(width, height);
            quality = 0.6;
          }
          dataUrl = canvas.toDataURL("image/jpeg", quality);
          guard++;
        }

        resolve(dataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ══════════════ SCHOOLS API (real backend, no more localStorage) ══════════════
   Schools now live in the Spring Boot / MySQL backend. Plans stay client-side
   (see PLAN STORE below) — only school records themselves are server-backed.
   ═══════════════════════════════════════════════════════════════════════════ */
const API_BASE_URL = "https://thesoftschool.com/api/admin";
const ADMIN_AUTH_LOGIN_URL = "https://thesoftschool.com/api/admin-auth/login";

// Local cache of the last list fetched from the server, so search/stats/expiry
// checks don't need to hit the network on every keystroke.
let cachedSchools = [];

async function apiRequest(path, options) {
  const token = getAdminToken();
  const res = await fetch(API_BASE_URL + path, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "Authorization": "Bearer " + token } : {})
    },
    ...options
  });

  if (res.status === 401) {
    // Session expired or missing — drop the stale token and force a
    // fresh login rather than silently failing every call after this.
    clearAdminToken();
    showAdminLoginGate();
    throw new Error("Your admin session expired. Please log in again.");
  }

  if (!res.ok) {
    let message = "Request failed (" + res.status + ")";
    try {
      const body = await res.json();
      if (body && body.error) message = body.error;
    } catch (e) { /* not JSON, ignore */ }
    throw new Error(message);
  }
  if (res.status === 204) return null; // no content (e.g. DELETE)
  return res.json();
}

// Logos come as short image links (cached by the browser) instead of base64 inside the list.
async function apiGetSchools() {
  const list = await apiRequest("/schools?logos=url");
  const origin = new URL(API_BASE_URL).origin;
  list.forEach(s => {
    if (s.logo && s.logo.startsWith("/api/public/logos/")) s.logo = origin + s.logo;
  });
  return list;
}
function apiPreviewNextSchoolId() {
  return apiRequest("/schools/next-id");
}
/* Website API (Settings > Website Management > Get API): does the school use it, is a reset code active. */
function apiWebsiteApiInfo(id) {
  return apiRequest("/schools/" + encodeURIComponent(id) + "/website-api", { method: "GET" });
}
/* NEW one-time code so the school can set a new website-API password (works once, 15 minutes). */
function apiWebsiteApiResetCode(id) {
  return apiRequest("/schools/" + encodeURIComponent(id) + "/website-api/reset-code", { method: "POST" });
}

function apiGenerateSecurityCode(id) {
  return apiRequest("/schools/" + encodeURIComponent(id) + "/security-code", { method: "POST" });
}
function apiCreateSchool(payload) {
  return apiRequest("/schools", { method: "POST", body: JSON.stringify(payload) });
}
function apiUpdateSchool(id, patch) {
  return apiRequest(`/schools/${id}`, { method: "PUT", body: JSON.stringify(patch) });
}
function apiSetStatus(id, status) {
  return apiRequest(`/schools/${id}/status`, { method: "PUT", body: JSON.stringify({ status }) });
}
function apiRenewSchool(id) {
  return apiRequest(`/schools/${id}/renew`, { method: "PUT" });
}
function apiDeleteSchool(id) {
  return apiRequest(`/schools/${id}`, { method: "DELETE" });
}
function getCachedSchoolById(id) {
  return cachedSchools.find(s => String(s.id) === String(id));
}

function apiGetPlans() {
  return apiRequest("/plans");
}

function apiCreatePlan(planData) {
  return apiRequest("/plans", { method: "POST", body: JSON.stringify(planData) });
}

function apiDeletePlan(id) {
  return apiRequest(`/plans/${id}`, { method: "DELETE" });
}
function apiUpdatePlan(id, planData) {
  return apiRequest(`/plans/${id}`, { method: "PUT", body: JSON.stringify(planData) });
}
/* ── PLAN STORE (server-backed — plans now live in MySQL via /api/admin/plans) ──
   The backend stores each plan's locked-out features as a single comma-separated
   "locks" string (see Plan.java). The UI works with two derived arrays instead:
     • defaultLocks — feature keys that are OFF (locked) for this plan
     • features     — feature keys that are ON (included) for this plan
   normalizePlanFromServer() / planToServerShape() convert between the two shapes.
   ═══════════════════════════════════════════════════════════════════════════ */
let cachedPlans = [];

function normalizePlanFromServer(p) {
  const defaultLocks = (p.locks || "").split(",").map(s => s.trim()).filter(Boolean);
  return {
    id: p.id,
    label: p.label,
    price: p.price,
    studentLimit: p.studentLimit,
    staffLimit: p.staffLimit,
    defaultLocks,
    features: SSA.FEATURES.map(f => f.key).filter(k => defaultLocks.indexOf(k) === -1),
    custom: true
  };
}
function planToServerShape(plan) {
  // No price: plans are only a student / staff pack + features. Schools are priced per student.
  return {
    id: plan.id,
    label: plan.label,
    studentLimit: plan.studentLimit,
    staffLimit: plan.staffLimit,
    locks: (plan.defaultLocks || []).join(",")
  };
}
/** Refreshes the local plan cache from the server. Call after any create/delete. */
async function loadPlans() {
  cachedPlans = (await apiGetPlans()).map(normalizePlanFromServer);
}
function allPlans() {
  const map = {};
  cachedPlans.forEach(p => { map[p.id] = p; });
  return map;
}
function planList() {
  // Smallest plan (fewest students) first, in every list/dropdown of the super admin page.
  return cachedPlans.slice().sort((a, b) =>
    (Number(a.studentLimit) || 0) - (Number(b.studentLimit) || 0) || String(a.label).localeCompare(String(b.label)));
}
function hasPlans() {
  return cachedPlans.length > 0;
}
/** Returns the plan, or a neutral placeholder if it no longer exists. */
function getPlan(id) {
  return allPlans()[id] || { id: id || "", label: id ? "Unassigned plan" : "No plan", price: 0, studentLimit: 0, defaultLocks: [], missing: true };
}
function planLocks(plan) {
  return plan.defaultLocks || [];
}
function firstPlanId() {
  const list = planList();
  return list.length ? list[0].id : "";
}

/* ══════════════ BRANDING (print / share header) ══════════════ */
const SOFT_SCHOOL_BRAND = {
  name: "Soft School",
  tagline: "School Management Software",
  logo: "logo-icon.png"
};

/* ══════════════ ANNUAL PLAN VALIDITY ══════════════
   Every plan is a 1-YEAR (annual) plan. The day a school is
   registered is remembered and the expiry date is fixed to
   exactly one year later. One month before that date the panel
   keeps reminding you (and the school's own dashboard).
   ══════════════════════════════════════════════════ */
const EXPIRY_WARN_DAYS = 30;

function todayISO() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString().slice(0, 10);
}
function addYears(iso, years) {
  const d = new Date(iso);
  const day = d.getDate();
  d.setFullYear(d.getFullYear() + years);
  if (d.getDate() !== day) d.setDate(0); // 29 Feb -> 28 Feb
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString().slice(0, 10);
}
function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function daysUntil(iso) {
  if (!iso) return null;
  const a = new Date(todayISO()).getTime();
  const b = new Date(iso).getTime();
  return Math.round((b - a) / 86400000);
}
function expiryInfo(school) {
  const iso = school.expiryDate;
  const days = daysUntil(iso);
  if (days === null) return { state: "none", days: null, iso: "", label: "No expiry set", cls: "sa-badge-basic" };
  if (days < 0)  return { state: "expired", days, iso, label: `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`, cls: "sa-badge-blocked" };
  if (days === 0) return { state: "expired", days, iso, label: "Expires today", cls: "sa-badge-blocked" };
  if (days <= EXPIRY_WARN_DAYS) return { state: "warn", days, iso, label: `${days} day${days === 1 ? "" : "s"} left`, cls: "sa-badge-pro" };
  return { state: "ok", days, iso, label: `${days} days left`, cls: "sa-badge-active" };
}
/** Renews a school for another full year from today (or from expiry if still valid). Returns the updated school. */
async function renewSchoolYear(id) {
  return apiRenewSchool(id);
}

/* ── TOAST ─────────────────────────────────────────────────── */
function saToast(msg, type = "success") {
  const wrap = document.getElementById("saToastWrap");
  const el = document.createElement("div");
  el.className = "sa-toast " + type;
  el.innerHTML = `<i class="fas ${type === "error" ? "fa-circle-xmark" : "fa-circle-check"}"></i><span>${msg}</span>`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}


/* ── RENDER: PLAN CARDS (Add School modal) ───────────────── */
function planFeatureList(planId) {
  const locks = planLocks(getPlan(planId));
  return `
    <ul>
      ${SSA.FEATURES.map(f => {
        const on = locks.indexOf(f.key) === -1;
        return `<li class="${on ? "yes" : "no"}"><i class="fas fa-${on ? "check" : "xmark"}"></i> ${f.label}</li>`;
      }).join("")}
    </ul>`;
}
function renderPlanCards() {
  const wrap = document.getElementById("planCards");
  const plans = planList();

  if (!plans.length) {
    wrap.innerHTML = `
      <div class="sa-plans-empty">
        <i class="fas fa-layer-group"></i>
        No plans yet. Close this and click <strong>Plan Management → Create Plan</strong> to make your first one.
      </div>`;
    currentPlanId = "";
    return;
  }
  if (!allPlans()[currentPlanId]) currentPlanId = plans[0].id;

  wrap.innerHTML = plans.map(plan => `
    <button type="button" class="sa-plan-card ${plan.id === currentPlanId ? "selected" : ""}" data-plan="${SSX.esc(plan.id)}">
      <span class="sa-pc-check"><i class="fas fa-check"></i></span>
      <span class="sa-pc-name">${SSX.esc(plan.label)}</span>
      <span class="sa-pc-students"><b>${SSX.esc(Number(plan.studentLimit || 0).toLocaleString())}</b> students</span>
      <span class="sa-pc-meta"><i class="fas fa-chalkboard-user"></i> ${SSX.esc(plan.staffLimit || 0)} staff</span>
    </button>`).join("");
  wrap.querySelectorAll(".sa-plan-card").forEach(card => {
    card.addEventListener("click", () => {
      currentPlanId = card.getAttribute("data-plan");
      wrap.querySelectorAll(".sa-plan-card").forEach(c => c.classList.toggle("selected", c === card));
      syncNewStudentPlaceholder();
      refreshPricing("new");
    });
  });
}

/** The Add School student box shows the chosen plan's limit until a custom number is typed. */
function syncNewStudentPlaceholder() {
  const el = document.getElementById("newSchoolStudentLimit");
  if (el) el.placeholder = currentPlanId ? `Plan default: ${getPlan(currentPlanId).studentLimit || 0}` : "Uses plan default";
}

/* Extra locks in Add School: a button opens a centered window with checkboxes.
   newSchoolExtraLocks holds the confirmed selection (feature keys). */
let newSchoolExtraLocks = [];

function renderExtraLockOptions() {
  newSchoolExtraLocks = [];
  refreshExtraLockSummary();
}

function refreshExtraLockSummary() {
  const count = document.getElementById("extraLockCount");
  const chips = document.getElementById("extraLockChips");
  count.hidden = !newSchoolExtraLocks.length;
  count.textContent = newSchoolExtraLocks.length;
  chips.innerHTML = newSchoolExtraLocks.map(k => {
    const f = SSA.FEATURES.find(x => x.key === k);
    return `<span class="sa-chip"><i class="fas fa-lock"></i> ${SSX.esc(f ? f.label : k)}</span>`;
  }).join("");
}

(function setupExtraLockPicker() {
  const overlay = document.getElementById("extraLockOverlay");
  const list = document.getElementById("extraLockList");
  const boxes = () => Array.from(list.querySelectorAll("input[type=checkbox]:not(:disabled)"));
  const close = () => overlay.classList.remove("open");

  document.getElementById("btnPickExtraLocks").addEventListener("click", () => {
    const planLocked = planLocks(getPlan(currentPlanId));
    list.innerHTML = SSA.FEATURES.map(f => {
      const byPlan = planLocked.indexOf(f.key) !== -1;
      const on = byPlan || newSchoolExtraLocks.indexOf(f.key) !== -1;
      return `
        <div class="sa-lock-row">
          <span class="name"><i class="fas fa-lock"></i>${f.label}${byPlan ? ' <small class="sa-hint" style="margin-left:6px;">locked by plan</small>' : ""}</span>
          <label class="sa-switch"><input type="checkbox" data-key="${SSX.esc(f.key)}" ${on ? "checked" : ""} ${byPlan ? "disabled" : ""}><span class="slider"></span></label>
        </div>`;
    }).join("");
    overlay.classList.add("open");
  });
  document.getElementById("extraLockAll").addEventListener("click", () => boxes().forEach(b => { b.checked = true; }));
  document.getElementById("extraLockNone").addEventListener("click", () => boxes().forEach(b => { b.checked = false; }));
  document.getElementById("extraLockDone").addEventListener("click", () => {
    newSchoolExtraLocks = boxes().filter(b => b.checked).map(b => b.getAttribute("data-key"));
    refreshExtraLockSummary();
    close();
  });
  ["extraLockClose", "extraLockCancel"].forEach(id => document.getElementById(id).addEventListener("click", close));
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
})();

/* ══════════════ SHARE & PRINT PLANS ══════════════ */
function planFeatureNames(plan) {
  const locks = planLocks(plan);
  return {
    included: SSA.FEATURES.filter(f => locks.indexOf(f.key) === -1).map(f => f.label),
    excluded: SSA.FEATURES.filter(f => locks.indexOf(f.key) !== -1).map(f => f.label)
  };
}

/** Plain-text version of one plan (WhatsApp friendly). */
function planToText(plan) {
  const { included, excluded } = planFeatureNames(plan);
  let t = `*${plan.label}*\n`;
  t += `Validity: 1 year from the date of registration\n`;
  t += `Up to ${plan.studentLimit} students\n`;
  t += `Up to ${plan.staffLimit || 0} staff members\n`;
  t += `Included: ${included.length ? included.join(", ") : "—"}\n`;
  if (excluded.length) t += `Not included: ${excluded.join(", ")}\n`;
  return t;
}

/** Plain-text version of all plans. */
function allPlansToText() {
  const plans = planList();
  if (!plans.length) return "";
  const header = "*Soft School — Plans*\n\n";
  const footer = `\n_Shared on ${new Date().toLocaleDateString()}_`;
  return header + plans.map(planToText).join("\n") + footer;
}

function shareOnWhatsApp(text) {
  if (!text) { saToast("No plans to share yet — create a plan first.", "error"); return; }
  window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
}

async function shareNative(text, title) {
  if (!text) { saToast("No plans to share yet — create a plan first.", "error"); return; }
  if (window.SoftSchoolShare && window.SoftSchoolShare.isNative()) {
    const r = await window.SoftSchoolShare.shareText(text, title || "Soft School Plans");
    if (r === "copied") saToast("Plans copied to clipboard.", "success");
  } else if (navigator.share) {
    try { await navigator.share({ title: title || "Soft School Plans", text }); }
    catch (e) { /* user cancelled */ }
  } else {
    copyText(text, "Sharing isn't supported here — plans copied to clipboard instead.");
  }
}

async function copyText(text, msg) {
  if (!text) { saToast("No plans to share yet — create a plan first.", "error"); return; }
  try {
    await navigator.clipboard.writeText(text);
    saToast(msg || "Copied to clipboard.", "success");
  } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
    saToast(msg || "Copied to clipboard.", "success");
  }
}

/** Builds the hidden print sheet and opens the browser print dialog. */
function printPlans(only) {
  const plans = only ? [only] : planList();
  if (!plans.length) { saToast("No plans to print yet — create a plan first.", "error"); return; }

  let area = document.getElementById("saPrintArea");
  if (!area) {
    area = document.createElement("div");
    area.id = "saPrintArea";
    document.body.appendChild(area);
  }

  area.innerHTML = `
    <div class="pr-head">
      <div class="pr-brand">
        <img class="pr-logo" src="${SSX.url(SOFT_SCHOOL_BRAND.logo)}" alt="${SSX.esc(SOFT_SCHOOL_BRAND.name)}">
        <div class="pr-brand-text">
          <div class="pr-brand-name">${SSX.esc(SOFT_SCHOOL_BRAND.name)}</div>
          <div class="pr-brand-tag">${SSX.esc(SOFT_SCHOOL_BRAND.tagline)}</div>
        </div>
      </div>
      <h1>Plans — Annual</h1>
      <p>${new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</p>
    </div>
    <div class="pr-grid">
      ${plans.map(p => {
        const { included, excluded } = planFeatureNames(p);
        return `
        <div class="pr-card">
          <h3>${p.label}</h3>
          <div class="pr-price">${SSX.esc(p.studentLimit)}<span> students</span></div>
          <div class="pr-validity">Valid for 1 year from registration date</div>
          <div style="font-size:0.82rem;color:#44615D;">Up to ${SSX.esc(p.staffLimit || 0)} staff</div>
          <ul>
            ${included.map(l => `<li>&#10003; ${l}</li>`).join("")}
            ${excluded.map(l => `<li style="color:#8AA29E;">&#10007; ${l}</li>`).join("")}
          </ul>
        </div>`;
      }).join("")}
    </div>
    <div class="pr-foot"><img src="${SSX.url(SOFT_SCHOOL_BRAND.logo)}" alt=""> ${SSX.esc(SOFT_SCHOOL_BRAND.name)} — ${SSX.esc(SOFT_SCHOOL_BRAND.tagline)} · All plans are annual (1 year)</div>
  `;

  window.print();
}

/* Header shortcuts */
document.getElementById("btnSharePlansTop").addEventListener("click", () => shareOnWhatsApp(allPlansToText()));
document.getElementById("btnPrintPlansTop").addEventListener("click", () => printPlans());

/* Plans-modal actions */
document.getElementById("btnShareAllWhatsApp").addEventListener("click", () => shareOnWhatsApp(allPlansToText()));
document.getElementById("btnShareAllOther").addEventListener("click", () => shareNative(allPlansToText()));
document.getElementById("btnCopyAllPlans").addEventListener("click", () => copyText(allPlansToText(), "All plans copied."));
document.getElementById("btnPrintAllPlans").addEventListener("click", () => printPlans());

/* ── AUTO-GENERATED LOGIN CREDENTIALS ─────────────────────────
   Schools don't have a username at all — there's no username
   field, and the super admin can't set or view one. Login is by
   School ID (the auto-generated public ID, e.g. SS_77_12) plus:
     • a 7-character security code (0-9, a-z) used as the password
   The code works ONCE and has no time limit. It's shown once, right
   after it is generated, and can't be viewed again. See
   generateSecurityCode in SuperAdminController.java for the
   generation logic.
   ═════════════════════════════════════════════════════════ */

/* ── PRICING (shared by Add School wizard + Manage School) ──
   Plans carry NO price any more: a plan is just a student / staff pack + features.
   The super admin prices each school by hand:
     • School type: Online, Hybrid or Offline. Only ONE is chosen, so only one price is counted.
     • Rate per student (Rs) for that type, with an optional discount % next to it.
         e.g. Rs 10 per student, 40% off  ->  Rs 6 per student  x  students in the plan
     • WhatsApp automation (Online / Hybrid only): a flat price typed by hand (not per student).
       Dual automation (second number) has its own flat price, added only when switched on.
     • Portals and Website Management: one flat yearly price each, asked for when switched on.
     • Total = plan price + WhatsApp + Dual + Portals + Website.
   `pfx` keeps ids unique per screen ("new" = Add School, "mg" = Manage School).
   PRICING[pfx] = { planId(): id, limit(): number|0, watch: [elements that change them] } */
const PRICING = {};
const fmtRs = n => "Rs " + Math.round(Number(n) || 0).toLocaleString();
const fmtRate = n => "Rs " + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString();
const SCHOOL_TYPES = [
  ["online", '<i class="fas fa-globe"></i> Online', "Everything runs on the website / app with internet. WhatsApp automation available."],
  ["hybrid", '<i class="fas fa-arrows-rotate"></i> Hybrid', "Offline desktop/phone app + online features. Database support and WhatsApp automation available."],
  ["offline", '<i class="fas fa-plug-circle-xmark"></i> Offline', "Works fully without internet, app only. The website and WhatsApp automation are not available."]
];

function segHtml(id, opts, val) {
  return `
    <div class="sa-seg" data-seg="${id}">
      ${opts.map(o => `<button type="button" data-val="${o[0]}" class="${o[0] === val ? "on" : ""}">${o[1]}</button>`).join("")}
    </div>
    <input type="hidden" id="${id}" value="${val}">`;
}

function togglePill(id, checked) {
  return `<label class="sa-tgl"><input type="checkbox" id="${id}" ${checked ? "checked" : ""}><span class="track"></span></label>`;
}

const numVal = v => (Number(v) > 0 ? SSX.esc(Number(v)) : "");

/** Older rows have no schoolType: offlineApp + databaseSupported was the old way of saying "hybrid". */
function schoolTypeOf(s) {
  s = s || {};
  if (s.schoolType === "online" || s.schoolType === "hybrid" || s.schoolType === "offline") return s.schoolType;
  if (!s.offlineApp) return "online";
  return s.databaseSupported ? "hybrid" : "offline";
}

/** School type (one of three) + rate per student + discount %. */
function typePanelHtml(pfx, s) {
  s = s || {};
  const type = schoolTypeOf(s);
  const legacy = s.id && s.planRate == null;   // saved before per-student pricing existed
  return `
    <div class="sa-type-box">
      <label class="sa-mini-label">School type <span class="sa-opt">(only one is charged)</span></label>
      ${segHtml(pfx + "Type", SCHOOL_TYPES.map(t => [t[0], t[1]]), type)}
      <p class="sa-hint" id="${pfx}TypeNote"></p>
      <div class="sa-rate-grid">
        <div class="sa-field-group">
          <label>Price per student (Rs)</label>
          <input type="number" id="${pfx}Rate" min="0" step="any" placeholder="e.g. 10" value="${numVal(s.planRate)}">
        </div>
        <div class="sa-field-group">
          <label>Discount (%)</label>
          <input type="number" id="${pfx}Disc" min="0" max="100" step="any" placeholder="e.g. 40" value="${numVal(s.planDiscountPct)}">
        </div>
      </div>
      ${legacy ? `<p class="sa-hint sa-legacy-note"><i class="fas fa-circle-info"></i> This school is still on the old pricing (${fmtRs(schoolPriceBreakdown(s).plan)} for the plan). Leave the price empty to keep it, or type a price per student to switch.</p>` : ""}
      <div class="sa-calc" id="${pfx}PlanCalc"></div>
    </div>`;
}

/** One flat-price add-on card (Portals / Website Management). */
function flatAddonHtml(pfx, a, s) {
  const on = addonOn(s, a.key);
  return `
    <div class="sa-addon ${on ? "on" : ""}" id="${pfx}${a.id}Card">
      <div class="sa-addon-head">
        <span class="ico"><i class="fas ${a.icon}"></i></span>
        <div class="txt"><b>${a.label}</b><small id="${pfx}${a.id}Sub">${a.sub}</small></div>
        ${togglePill(pfx + a.id, on)}
      </div>
      <div class="sa-addon-body" id="${pfx}${a.id}Body" ${on ? "" : "hidden"}>
        <div class="sa-field-group">
          <label for="${pfx}${a.id}Price">${a.label} price (Rs / year)</label>
          <input type="number" id="${pfx}${a.id}Price" min="0" step="1" placeholder="${a.ph}" value="${numVal(s[a.price])}">
        </div>
      </div>
    </div>`;
}

/** The add-ons area: WhatsApp, Portals, Website Management. */
function addonsHtml(pfx, s) {
  s = s || {};
  return waPanelHtml(pfx, s) + FLAT_ADDONS.map(a => flatAddonHtml(pfx, a, s)).join("");
}

function waPanelHtml(pfx, s) {
  s = s || {};
  const wa = addonOn(s, "whatsapp"), dual = !!s.whatsappDual;
  const dualPrice = Number(s.whatsappDualPrice) || 0;
  const waOnly = Math.max(0, (Number(s.whatsappPrice) || 0) - dualPrice);
  return `
    <div class="sa-addon wa ${wa ? "on" : ""}" id="${pfx}WaCard">
      <div class="sa-addon-head">
        <span class="ico wa"><i class="fab fa-whatsapp"></i></span>
        <div class="txt"><b>WhatsApp automation</b><small id="${pfx}WaSub">Automatic fee, attendance and notice messages</small></div>
        ${togglePill(pfx + "Whatsapp", wa)}
      </div>
      <div class="sa-addon-body" id="${pfx}WaBody" ${wa ? "" : "hidden"}>
        <div class="sa-field-group">
          <label>WhatsApp automation price (Rs / year)</label>
          <input type="number" id="${pfx}WaPrice" min="0" step="1" placeholder="e.g. 5000" value="${numVal(waOnly)}">
        </div>

        <div class="sa-subtoggle">
          <div class="txt"><b><i class="fas fa-clone"></i> Dual automation</b><small>A second WhatsApp number for this school (shown in its Settings only when enabled)</small></div>
          ${togglePill(pfx + "Dual", dual)}
        </div>
        <div id="${pfx}DualBody" ${dual ? "" : "hidden"}>
          <div class="sa-field-group">
            <label>Dual automation price (Rs / year)</label>
            <input type="number" id="${pfx}DualPrice" min="0" step="1" placeholder="e.g. 3000" value="${numVal(dualPrice)}">
          </div>
        </div>
        <div class="sa-calc" id="${pfx}WaCalc"></div>
      </div>
    </div>`;
}

function summaryHtml(pfx) {
  return `<div class="sa-summary" id="${pfx}Summary"></div>`;
}

/** Everything in one block (used by Manage School). */
function deploymentBoxHtml(pfx, s) {
  return `
    <div class="sa-limits-box sa-deploy-box">
      <h4><i class="fas fa-tags"></i> School type, price &amp; add-ons</h4>
      ${typePanelHtml(pfx, s)}
      <div class="sa-sep"></div>
      ${addonsHtml(pfx, s)}
      ${summaryHtml(pfx)}
    </div>`;
}

/** Works out every number from what is currently typed/ticked. */
function calcPricing(pfx) {
  const $ = id => document.getElementById(pfx + id);
  const ctx = PRICING[pfx] || {};
  const plan = getPlan(ctx.planId ? ctx.planId() : "");
  const students = (ctx.limit && ctx.limit()) || Number(plan.studentLimit) || 0;
  const num = id => { const v = Number($(id) ? $(id).value : 0); return Number.isFinite(v) && v > 0 ? v : 0; };

  const type = $("Type") ? $("Type").value : "online";
  const rateTyped = $("Rate") && $("Rate").value.trim() !== "";
  const rate = num("Rate");
  const disc = Math.min(100, num("Disc"));
  const perStudent = rate * (1 - disc / 100);
  // An older school with no per-student price typed keeps its old plan price (Manage School only).
  const legacyPlan = !rateTyped && ctx.legacy ? ctx.legacy.plan + ctx.legacy.app : null;
  const planFull = legacyPlan != null ? legacyPlan : Math.round(rate * students);
  const planPrice = legacyPlan != null ? legacyPlan : Math.round(perStudent * students);

  const waAllowed = type !== "offline";                 // an offline-only school can't have WhatsApp automation
  const waOn = waAllowed && $("Whatsapp").checked;
  const dualOn = waOn && $("Dual").checked;
  const waPrice = waOn ? Math.round(num("WaPrice")) : 0;
  const dualPrice = dualOn ? Math.round(num("DualPrice")) : 0;
  const addons = FLAT_ADDONS.map(a => {
    const allowed = a.offline || type !== "offline";
    const on = allowed && $(a.id).checked;
    return { def: a, allowed, on, price: on ? Math.round(num(a.id + "Price")) : 0 };
  });

  return {
    plan, students, type, rateTyped, rate, disc, perStudent, planFull, planPrice, legacyPlan,
    waAllowed, waOn, dualOn, waPrice, dualPrice, addons,
    total: planPrice + waPrice + dualPrice + addons.reduce((sum, a) => sum + a.price, 0)
  };
}

/** Repaints every live number (per-student calc, WhatsApp, total). */
function refreshPricing(pfx) {
  const $ = id => document.getElementById(pfx + id);
  if (!$("Type")) return;
  const c = calcPricing(pfx);
  const stu = c.students ? c.students.toLocaleString() + " students" : "no student limit yet";
  const typeInfo = SCHOOL_TYPES.find(t => t[0] === c.type) || SCHOOL_TYPES[0];

  $("TypeNote").textContent = typeInfo[2];
  $("PlanCalc").innerHTML = c.legacyPlan != null
    ? `<span>Old pricing (kept until you type a price per student)</span><b>${fmtRs(c.legacyPlan)}</b>`
    : !c.rate
    ? `<span>Type a price per student to price this plan</span><b>—</b>`
    : (c.disc > 0
        ? `<span><s>${fmtRate(c.rate)}</s> − ${SSX.esc(Math.round(c.disc * 100) / 100)}% = <b class="sa-inline">${fmtRate(c.perStudent)}</b> / student × ${stu}</span><b>${fmtRs(c.planPrice)}</b>`
        : `<span>${fmtRate(c.rate)} / student × ${stu}</span><b>${fmtRs(c.planPrice)}</b>`);

  const waCard = $("WaCard");
  waCard.classList.toggle("disabled", !c.waAllowed);
  waCard.classList.toggle("on", c.waOn);
  $("Whatsapp").disabled = !c.waAllowed;
  $("WaSub").textContent = c.waAllowed ? "Automatic fee, attendance and notice messages" : "Not available for Offline schools — choose Online or Hybrid";
  $("WaBody").hidden = !c.waOn;
  $("DualBody").hidden = !c.dualOn;
  $("WaCalc").innerHTML = c.waOn
    ? `<span>WhatsApp automation</span><b>${fmtRs(c.waPrice)}</b>` +
      (c.dualOn ? `<span>Dual automation</span><b>${fmtRs(c.dualPrice)}</b>` : "")
    : "";
  c.addons.forEach(a => {
    const id = a.def.id;
    $(id + "Card").classList.toggle("disabled", !a.allowed);
    $(id + "Card").classList.toggle("on", a.on);
    $(id).disabled = !a.allowed;
    $(id + "Sub").textContent = a.allowed ? a.def.sub : "Not available for Offline schools — choose Online or Hybrid";
    $(id + "Body").hidden = !a.on;
  });

  // summary + total
  const row = (label, val, cls) => `<div class="sa-sum-row ${cls || ""}"><span>${label}</span><b>${val}</b></div>`;
  const typeLabel = c.type.charAt(0).toUpperCase() + c.type.slice(1);
  let html = row(`Plan · ${SSX.esc(c.plan.label || "—")} · ${typeLabel} · ${stu}`, c.rate || c.legacyPlan != null ? fmtRs(c.planFull) : "—");
  if (c.rate && c.disc > 0) html += row(`Discount ${SSX.esc(Math.round(c.disc * 100) / 100)}%`, "− " + fmtRs(c.planFull - c.planPrice), "neg");
  if (c.waOn) html += row("WhatsApp automation", fmtRs(c.waPrice));
  if (c.dualOn) html += row("Dual automation", fmtRs(c.dualPrice));
  c.addons.forEach(a => { if (a.on) html += row(a.def.label, fmtRs(a.price)); });
  html += `<div class="sa-sum-total"><span>Total amount (per year)</span><b>${fmtRs(c.total)}</b></div>`;
  $("Summary").innerHTML = html;

  const foot = document.getElementById("wizTotal");
  if (foot && pfx === "new") foot.innerHTML = `Total <b>${fmtRs(c.total)}</b>`;
}

function wireDeploymentBox(pfx, ctx) {
  if (ctx) PRICING[pfx] = ctx;
  const $ = id => document.getElementById(pfx + id);
  const refresh = () => refreshPricing(pfx);

  // segmented buttons (Online / Hybrid / Offline)
  document.querySelectorAll(`[data-seg^="${pfx}"]`).forEach(seg => {
    seg.addEventListener("click", e => {
      const b = e.target.closest("button[data-val]");
      if (!b) return;
      seg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      document.getElementById(seg.getAttribute("data-seg")).value = b.getAttribute("data-val");
      refresh();
    });
  });
  ["Whatsapp", "Dual", "Rate", "Disc", "WaPrice", "DualPrice"].concat(...FLAT_ADDONS.map(a => [a.id, a.id + "Price"]))
    .forEach(id => { $(id).addEventListener("input", refresh); $(id).addEventListener("change", refresh); });

  // things that change the pack size: the plan picker and the student limit
  if (ctx && ctx.watch) ctx.watch.forEach(el => { if (el) { el.addEventListener("input", refresh); el.addEventListener("change", refresh); } });
  refresh();
}

/** Portals / Website switched on without an amount -> the message to show, else null.
    `saved` = the school being edited: one that already had the add-on before prices existed may stay without. */
function addonPriceError(pfx, saved) {
  for (const a of calcPricing(pfx).addons) {
    if (!a.on) continue;
    const input = document.getElementById(pfx + a.def.id + "Price");
    if (input.value.trim() === "") {
      if (saved && addonOn(saved, a.def.key) && !(Number(saved[a.def.price]) > 0)) continue;
      input.focus();
      return `Enter the ${a.def.label} price (type 0 if it is free).`;
    }
    const v = Number(input.value);
    if (!Number.isFinite(v) || v < 0 || v > 100000000) { input.focus(); return a.def.label + " price must be a valid number."; }
  }
  return null;
}

/** Reads the pricing controls back into API fields. Returns { error } on bad input.
    keepLegacy = true (Manage School of an older school) leaves the old price untouched when no rate is typed. */
function readDeploymentBox(pfx, keepLegacy) {
  const $ = id => document.getElementById(pfx + id);
  const c = calcPricing(pfx);
  const bad = (id, label, max) => {
    const raw = ($(id).value || "").trim();
    if (raw === "") return null;
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0 || v > max) return label + " must be a valid number.";
    return null;
  };
  const checks = [["Rate", "Price per student", 10000000], ["Disc", "Discount", 100]];
  if (c.waOn) checks.push(["WaPrice", "WhatsApp automation price", 100000000]);
  if (c.dualOn) checks.push(["DualPrice", "Dual automation price", 100000000]);
  for (const [id, label, max] of checks) {
    const err = bad(id, label, max);
    if (err) return { error: id === "Disc" ? "Discount must be between 0 and 100%." : err };
  }

  const out = {
    schoolType: c.type,
    offlineApp: c.type !== "online",
    databaseSupported: c.type === "hybrid",          // always on for hybrid, off otherwise
    whatsappAutomation: c.waOn,
    whatsappDual: c.dualOn,
    whatsappRate: 0, whatsappDualRate: 0,            // WhatsApp is a flat price now, not per student
    whatsappPrice: c.waPrice + c.dualPrice,          // WhatsApp total includes the dual number
    whatsappDualPrice: c.dualPrice,
    whatsappEnabled: c.waOn                          // off = WhatsApp is closed for this school
  };
  c.addons.forEach(a => { out[a.def.flag] = a.on; out[a.def.price] = a.price; });
  if (!c.rateTyped && keepLegacy) return out;        // older school, no new price typed: keep its old price
  return Object.assign(out, {
    planRate: c.rate,
    planDiscountPct: c.disc,
    price: 0, offlinePrice: 0, offlineRate: 0,       // legacy price parts are replaced by the per-student price
    firstYearDiscountType: "percent", firstYearDiscountValue: 0,
    permanentDiscountType: "percent", permanentDiscountValue: 0
  });
}

/** What this school is charged per year.
    New schools: per-student plan price (after discount) + WhatsApp (incl. dual).
    Older schools (no planRate): the old discounted plan price + offline app + WhatsApp. */
function schoolPriceBreakdown(s) {
  const wa = s.whatsappAutomation ? Number(s.whatsappPrice) || 0 : 0;
  const addons = FLAT_ADDONS.reduce((sum, a) => sum + (addonOn(s, a.key) ? Number(s[a.price]) || 0 : 0), 0);
  if (s.planRate != null) {
    const students = Number(s.studentLimit) || 0;
    const rate = Number(s.planRate) || 0;
    const disc = Math.min(100, Number(s.planDiscountPct) || 0);
    const base = Math.round(rate * students);
    const plan = s.planPrice != null ? Number(s.planPrice) || 0 : Math.round(rate * (1 - disc / 100) * students);
    return { base, plan, app: 0, wa, addons, total: plan + wa + addons, rate, disc };
  }
  const base = Number(getPlan(s.planId).price) || 0;
  const cut = (type, value) => {
    const v = Number(value) || 0;
    return type === "amount" ? Math.min(v, base) : base * Math.min(v, 100) / 100;
  };
  const hasDiscount = Number(s.firstYearDiscountValue) > 0 || Number(s.permanentDiscountValue) > 0;
  let plan;
  if (!hasDiscount) {
    const own = Number(s.price) || 0;           // older schools that still have a fixed custom price
    plan = own > 0 ? own : base;
  } else {
    const reg = s.registeredAt ? new Date(s.registeredAt).getTime() : NaN;
    const inFirstYear = !Number.isFinite(reg) || Date.now() < reg + 365 * 24 * 3600 * 1000;
    let total = cut(s.permanentDiscountType, s.permanentDiscountValue);
    if (inFirstYear) total += cut(s.firstYearDiscountType, s.firstYearDiscountValue);
    plan = Math.max(0, Math.round(base - total));
  }
  const app = s.offlineApp ? Number(s.offlinePrice) || 0 : 0;
  return { base, plan, app, wa, addons, total: plan + app + wa + addons };
}
function schoolPriceValue(s) { return schoolPriceBreakdown(s).total; }

/* ── ADD SCHOOL MODAL ─────────────────────────────────────── */
let newSchoolLogoData = "";

const WIZ_STEPS = 4;
let wizStep = 1;

function showWizStep(n) {
  wizStep = Math.max(1, Math.min(WIZ_STEPS, n));
  document.querySelectorAll("#addSchoolOverlay .sa-wiz-pane").forEach(p => {
    p.hidden = Number(p.getAttribute("data-step")) !== wizStep;
  });
  document.querySelectorAll("#addSchoolOverlay .sa-step").forEach(st => {
    const i = Number(st.getAttribute("data-step"));
    st.classList.toggle("on", i === wizStep);
    st.classList.toggle("done", i < wizStep);
  });
  document.getElementById("wizBack").hidden = wizStep === 1;
  document.getElementById("wizNext").hidden = wizStep === WIZ_STEPS;
  document.getElementById("saveNewSchool").hidden = wizStep !== WIZ_STEPS;
  const body = document.querySelector("#addSchoolOverlay .sa-modal-body");
  if (body) body.scrollTop = 0;
  refreshPricing("new");
}

/** Checks the fields of one step before moving on. Returns true when OK. */
function validateWizStep(n) {
  if (n === 1) {
    const name = document.getElementById("newSchoolName").value.trim();
    if (!name) { saToast("Please enter the school name.", "error"); document.getElementById("newSchoolName").focus(); return false; }
    const prefix = document.getElementById("newSchoolPrefix").value.trim();
    if (prefix && prefix.replace(/[^A-Za-z]/g, "").length < 2) { saToast("Prefix needs 2 to 5 letters (or leave it empty).", "error"); return false; }
    const contact = document.getElementById("newSchoolContact").value.trim();
    if (contact && contact.replace(/\D/g, "").length < 7) { saToast("Enter a valid contact number.", "error"); return false; }
  }
  if (n === 2 && !currentPlanId) { saToast("Please choose a plan.", "error"); return false; }
  if (n === 3) {
    const err = addonPriceError("new");
    if (err) { saToast(err, "error"); return false; }
  }
  return true;
}

async function openAddSchoolModal() {
  try {
    await loadPlans();
  } catch (err) {
    saToast("Couldn't load plans: " + err.message, "error");
  }
  if (!hasPlans()) {
    saToast("Create a plan first — there are no built-in plans.", "error");
    openCreatePlanModal();
    return;
  }
  document.getElementById("newSchoolName").value = "";
  document.getElementById("newSchoolPrefix").value = "";
  document.getElementById("newSchoolPrefixPreview").textContent = "HRK";
  document.getElementById("newSchoolCity").value = "";
  document.getElementById("newSchoolContact").value = "";
  document.getElementById("newSchoolStudentLimit").value = "";
  document.getElementById("newSchoolStaffLimit").value = "";
  newSchoolLogoData = "";
  document.getElementById("newSchoolLogoPreview").src = "logo-icon.png";
  currentPlanId = firstPlanId();
  renderPlanCards();
  renderExtraLockOptions();

  // pricing parts live in different wizard steps but share one calculator
  document.getElementById("newSchoolPricing").innerHTML = typePanelHtml("new", {});
  document.getElementById("newSchoolAddons").innerHTML = addonsHtml("new", {});
  document.getElementById("newSchoolSummary").innerHTML = summaryHtml("new");
  syncNewStudentPlaceholder();
  const limitInput = document.getElementById("newSchoolStudentLimit");
  wireDeploymentBox("new", {
    planId: () => currentPlanId,
    limit: () => Number(limitInput.value) > 0 ? Number(limitInput.value) : 0,
    watch: [limitInput]
  });

  const idPreview = document.getElementById("newSchoolIdPreview");
  idPreview.value = "Generating…";
  apiPreviewNextSchoolId()
    .then(res => { idPreview.value = res.schoolId; })
    .catch(() => { idPreview.value = "Assigned when saved"; });

  showWizStep(1);
  document.getElementById("addSchoolOverlay").classList.add("open");
  setTimeout(() => document.getElementById("newSchoolName").focus(), 60);
}
function closeAddSchoolModal() {
  document.getElementById("addSchoolOverlay").classList.remove("open");
}

document.getElementById("btnOpenAddSchool").addEventListener("click", openAddSchoolModal);
document.getElementById("closeAddSchool").addEventListener("click", closeAddSchoolModal);
document.getElementById("cancelAddSchool").addEventListener("click", closeAddSchoolModal);
document.getElementById("addSchoolOverlay").addEventListener("click", function (e) {
  if (e.target === this) closeAddSchoolModal();
});
document.getElementById("wizNext").addEventListener("click", () => {
  if (validateWizStep(wizStep)) showWizStep(wizStep + 1);
});
document.getElementById("wizBack").addEventListener("click", () => showWizStep(wizStep - 1));
document.querySelectorAll("#addSchoolOverlay .sa-step").forEach(st => {
  st.addEventListener("click", () => {
    const target = Number(st.getAttribute("data-step"));
    if (target <= wizStep) { showWizStep(target); return; }
    for (let i = wizStep; i < target; i++) if (!validateWizStep(i)) { showWizStep(i); return; }
    showWizStep(target);
  });
});
// live "student IDs will look like ..." under the prefix box (up to 5 letters)
document.getElementById("newSchoolPrefix").addEventListener("input", function () {
  this.value = this.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
  document.getElementById("newSchoolPrefixPreview").textContent = this.value || "HRK";
});

document.getElementById("newSchoolLogoInput").addEventListener("change", async function (e) {
  const file = e.target.files[0];
  if (!file) return;
  const input = this;
  const preview = document.getElementById("newSchoolLogoPreview");
  input.disabled = true;
  try {
    newSchoolLogoData = await compressLogoFile(file, 40);
    preview.src = newSchoolLogoData;
  } catch (err) {
    saToast("Couldn't process that image: " + err.message, "error");
    input.value = "";
  } finally {
    input.disabled = false;
  }
});

/* SECURITY: Add School is a privileged super-admin action, so every
   field is run through the shared schema validator (allow-list text
   for the name, real integer checks with sane bounds for the seat
   limits). Prefix is forced to A-Z, max 5 chars, because it feeds
   directly into generated student/staff IDs. */
document.getElementById("saveNewSchool").addEventListener("click", async function () {
  const btn = this;
  for (let i = 1; i < WIZ_STEPS; i++) if (!validateWizStep(i)) { showWizStep(i); return; }
  const nameField = document.getElementById("newSchoolName");
  const prefix = document.getElementById("newSchoolPrefix").value.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
  const customLimitField = document.getElementById("newSchoolStudentLimit");
  const customStaffLimitField = document.getElementById("newSchoolStaffLimit");

  const addSchoolSchema = {
    name: SSValidate.rules.name({ required: true, maxLength: 120, label: "School name" }),
    studentLimit: SSValidate.rules.integer({ required: false, min: 1, max: 100000, label: "Student limit" }),
    staffLimit: SSValidate.rules.integer({ required: false, min: 1, max: 10000, label: "Staff limit" }),
  };
  const deployment = readDeploymentBox("new");
  if (deployment.error) { saToast(deployment.error, "error"); showWizStep(/Price per student|Discount/.test(deployment.error) ? 2 : 3); return; }
  const city = document.getElementById("newSchoolCity").value.trim().replace(/[<>]/g, "").slice(0, 80);
  const contact = document.getElementById("newSchoolContact").value.trim().replace(/[^0-9+()\-\s]/g, "").slice(0, 40);
  const { ok, values, errors } = SSValidate.validate(
    {
      name: nameField.value,
      studentLimit: customLimitField.value,
      staffLimit: customStaffLimitField.value,
    },
    addSchoolSchema
  );

  if (!ok) {
    saToast(errors.name || errors.studentLimit || errors.staffLimit, "error");
    return;
  }
  if (!currentPlanId) { saToast("Please create and choose a plan first.", "error"); return; }

  const name = values.name;
  const customLimit = values.studentLimit;
  const customStaffLimit = values.staffLimit;

  // No username is generated or set here — schools log in with their
  // School ID + the auto-generated ONE-TIME security code (valid until used).

  const plan = getPlan(currentPlanId);
  const locks = planLocks(plan).filter(k => ADDON_KEYS.indexOf(k) === -1);   // add-ons have their own switches
  newSchoolExtraLocks.concat(addonLocks(deployment)).forEach(k => { if (locks.indexOf(k) === -1) locks.push(k); });

  btn.disabled = true;
  try {
    const created = await apiCreateSchool({
      name, prefix, city, contact,
      ...deployment,
      planId: currentPlanId,
      studentLimit: customLimit || plan.studentLimit,
      staffLimit: customStaffLimit || plan.staffLimit,
      locks,
      logo: newSchoolLogoData
    });

    closeAddSchoolModal();
    await renderAll();
    openCredentialsModal(
      created.name, created.password,
      `${created.name} added as ${created.schoolId}.`,
      created.schoolId
    );
  } catch (err) {
    saToast("Couldn't add school: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

/* ── NEW SCHOOL CREDENTIALS MODAL ────────────────────────────
   Shown right after a school is created. Displays the School ID
   and the one-time security code, with copy buttons. The school
   uses them once to register and choose its own username.
   ═══════════════════════════════════════════════════════════ */
/* One-time code countdown: paints mm:ss into `el` until `expiresAt`, then marks it expired. */
let codeTimers = [];
function startCodeCountdown(wrapEl, expiresAt) {
  if (!wrapEl) return;
  const span = wrapEl.querySelector("span");
  const end = expiresAt ? new Date(expiresAt).getTime() : Date.now() + 15 * 60 * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    span.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
    wrapEl.classList.toggle("expired", left === 0);
    wrapEl.classList.toggle("soon", left > 0 && left <= 120);
    if (left === 0) { wrapEl.innerHTML = '<i class="fas fa-circle-xmark"></i> <span>Expired</span> — generate a new code'; clearInterval(id); }
  };
  const id = setInterval(tick, 1000);
  codeTimers.push(id);
  tick();
}
function stopCodeTimers() { codeTimers.forEach(clearInterval); codeTimers = []; }

function openCredentialsModal(schoolName, code, toastMsg, schoolId) {
  document.getElementById("credSchoolName").textContent = schoolName;
  document.getElementById("credSchoolId").textContent = schoolId || "—";
  document.getElementById("credSecurityCode").textContent = code;
  document.getElementById("credentialsOverlay").classList.add("open");
  stopCodeTimers();
  if (toastMsg) saToast(toastMsg, "success");
}
function closeCredentialsModal() {
  stopCodeTimers();
  document.getElementById("credentialsOverlay").classList.remove("open");
  document.getElementById("credSecurityCode").textContent = "— — — — — — —";
  document.getElementById("credSchoolName").textContent = "—";
  document.getElementById("credSchoolId").textContent = "—";
}
document.getElementById("closeCredentialsModal").addEventListener("click", closeCredentialsModal);

document.getElementById("copyCredCode").addEventListener("click", () => {
  copyText(document.getElementById("credSecurityCode").textContent, "Security code copied.");
});
document.getElementById("copyCredAll").addEventListener("click", () => {
  const id = document.getElementById("credSchoolId").textContent;
  const c = document.getElementById("credSecurityCode").textContent;
  copyText(`School ID: ${id}\nSecurity code: ${c}`, "School ID & security code copied.");
});

/* ── USAGE (student/staff limits) ────────────────────────────
   A school's "used" count (studentCount/staffCount) comes live
   from the server on every /schools fetch — see SchoolWithUsage
   on the backend. state:
     "ok"   → under 90% used, nothing to show
     "warn" → 90%+ used (10% or less of the limit left)
     "full" → at or over the limit
   ═══════════════════════════════════════════════════════════ */
const USAGE_WARN_PCT = 90;

function usageInfo(count, limit) {
  const c = Number(count) || 0;
  const l = Number(limit) || 0;
  if (!l) return { count: c, limit: l, pct: 0, state: "ok" };
  const pct = Math.min(100, Math.round((c / l) * 100));
  let state = "ok";
  if (c >= l) state = "full";
  else if (pct >= USAGE_WARN_PCT) state = "warn";
  return { count: c, limit: l, pct, state };
}

function usageCell(info) {
  const cls = info.state === "full" ? "danger" : info.state === "warn" ? "warn" : "";
  const icon = info.state !== "ok"
    ? `<i class="fas fa-triangle-exclamation sa-usage-alert-icon ${cls}" title="${info.state === "full" ? "Limit reached" : "Nearing limit"}"></i>`
    : "";
  return `
    <div class="sa-usage-cell">
      <div class="sa-usage-nums">${SSX.esc(info.count)} / ${info.limit || "—"} ${icon}</div>
      <div class="sa-usage-bar"><div class="sa-usage-fill ${cls}" style="width:${info.limit ? info.pct : 0}%;"></div></div>
    </div>`;
}

/** Renders the "close to limit" banner above the table, and wires clicks to open that school. */
function renderLimitAlerts() {
  const wrap = document.getElementById("limitAlertBanner");
  if (!wrap) return;

  const flagged = [];
  cachedSchools.forEach(s => {
    const stu = usageInfo(s.studentCount, s.studentLimit);
    const staff = usageInfo(s.staffCount, s.staffLimit);
    if (stu.state !== "ok") flagged.push({ school: s, type: "student", info: stu });
    if (staff.state !== "ok") flagged.push({ school: s, type: "staff", info: staff });
  });

  if (!flagged.length) { wrap.innerHTML = ""; return; }

  wrap.innerHTML = `
    <div class="sa-limit-banner">
      <div class="sa-limit-banner-head">
        <i class="fas fa-triangle-exclamation"></i>
        <span>${flagged.length} limit${flagged.length > 1 ? "s are" : " is"} close to being reached</span>
      </div>
      <div class="sa-limit-banner-list">
        ${flagged.map(item => `
          <div class="sa-limit-chip ${item.info.state === "full" ? "danger" : "warn"}" data-id="${SSX.esc(item.school.id)}">
            <i class="fas ${item.type === "student" ? "fa-user-graduate" : "fa-chalkboard-teacher"}"></i>
            <b>${SSX.esc(item.school.name)}</b>
            <span>${SSX.esc(item.info.count)}/${item.info.limit} ${item.type === "student" ? "students" : "staff"}${item.info.state === "full" ? " — full" : ""}</span>
          </div>
        `).join("")}
      </div>
    </div>`;

  wrap.querySelectorAll(".sa-limit-chip").forEach(chip => {
    chip.addEventListener("click", () => openManageSchool(chip.getAttribute("data-id")));
  });
}

/* ── SCHOOLS TABLE ────────────────────────────────────────── */
function planBadgeClass(planId) { return allPlans()[planId] ? "sa-badge-basic" : "sa-badge-blocked"; }

function schoolLogoCell(school) {
  if (school.logo) {
    return `<img class="sa-school-logo" src="${SSX.url(school.logo)}" alt="" loading="lazy">`;
  }
  const initial = (school.name || "?").trim().charAt(0).toUpperCase();
  return `<div class="sa-school-logo placeholder">${initial}</div>`;
}

function schoolTypeBadge(s) {
  const t = schoolTypeOf(s);
  let html = "";
  if (t !== "online") {
    html += `<span class="sa-tag ${t}" title="${t === "hybrid" ? "Hybrid school + database" : "Offline app only"}"><i class="fas ${t === "hybrid" ? "fa-arrows-rotate" : "fa-plug-circle-xmark"}"></i> ${t === "hybrid" ? "Hybrid" : "Offline"}</span>`;
  } else {
    html += `<span class="sa-tag online"><i class="fas fa-globe"></i> Online</span>`;
  }
  if (s.whatsappDual && s.whatsappAutomation && t !== "offline") {
    html += `<span class="sa-tag dual" title="Dual WhatsApp is enabled"><i class="fab fa-whatsapp"></i> Dual</span>`;
  }
  const wa = s.whatsappAutomation ? waStatus[s.schoolId] : null;
  if (wa === "linked" || wa === "not_linked") {
    html += `<span class="sa-tag wa-${wa}"><i class="fab fa-whatsapp"></i> ${wa === "linked" ? "Linked" : "Not linked"}</span>`;
  }
  return html;
}

/* WhatsApp link state per school, filled in after the table is on screen. */
let waStatus = {};
async function loadWhatsAppStatus() {
  try {
    waStatus = await apiRequest("/whatsapp-status");
    renderSchoolsTable(document.getElementById("schoolSearch").value);
  } catch (e) { console.warn("WhatsApp status:", e.message); }
}

function matchesFilter(s, f) {
  if (f === "unregistered") return !s.username;
  if (f === "blocked") return s.status === "blocked";
  if (f === "linked" || f === "not_linked") return !!s.whatsappAutomation && waStatus[s.schoolId] === f;
  return !f || paymentState(s) === f;   // free | paid | pending
}

/** Plan name + yearly total (+ per-student rate / WhatsApp) for the table. */
function planPriceCell(s) {
  const plan = getPlan(s.planId);
  const pb = schoolPriceBreakdown(s);
  const lines = [];
  if (pb.rate != null && pb.rate > 0) lines.push(`${fmtRate(pb.rate * (1 - pb.disc / 100))}/student${pb.disc ? " · " + pb.disc + "% off" : ""}`);
  if (pb.app) lines.push("+ App " + fmtRs(pb.app));
  if (pb.wa) lines.push("+ WhatsApp " + fmtRs(pb.wa));
  FLAT_ADDONS.forEach(a => { if (addonOn(s, a.key) && Number(s[a.price]) > 0) lines.push("+ " + a.label + " " + fmtRs(s[a.price])); });
  return `
    <span class="sa-badge ${planBadgeClass(s.planId)}">${SSX.esc(plan.label)}</span>
    <div class="sa-cell-main ${pb.total ? "" : "free"}">${pb.total ? fmtRs(pb.total) : "Free"}<small>${pb.total ? " / year" : ""}</small></div>
    ${lines.map(l => `<div class="sa-cell-sub">${l}</div>`).join("")}`;
}

/** Students and staff usage stacked in one cell. */
function usageStackCell(s) {
  const row = (icon, label, info) => {
    const cls = info.state === "full" ? "danger" : info.state === "warn" ? "warn" : "";
    return `
      <div class="sa-use-row" title="${label}">
        <i class="fas ${icon}"></i>
        <span class="n">${SSX.esc(info.count)}<em>/${info.limit || "—"}</em></span>
        <div class="sa-usage-bar"><div class="sa-usage-fill ${cls}" style="width:${info.limit ? info.pct : 0}%;"></div></div>
      </div>`;
  };
  return row("fa-user-graduate", "Students", usageInfo(s.studentCount, s.studentLimit)) +
         row("fa-chalkboard-user", "Staff", usageInfo(s.staffCount, s.staffLimit));
}

/* Has the school registered on the home page, and how often / when did it last sign in? */
function signInCell(s) {
  if (!s.username) {
    return '<span class="sa-badge sa-badge-pro"><i class="fas fa-user-clock"></i> Not registered</span>';
  }
  const count = s.loginCount || 0;
  const last = s.lastLoginAt
    ? new Date(s.lastLoginAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
    : "not recorded yet";
  return `<span class="sa-badge sa-badge-active"><i class="fas fa-user-check"></i> Registered</span>
    <div class="sa-school-meta">Sign-ins: <b>${count}</b></div>
    <div class="sa-school-meta">Last: ${SSValidate.escapeHtml(last)}</div>`;
}

function renderSchoolsTable(filterText) {
  const wrap = document.getElementById("schoolsTableWrap");
  const filter = document.getElementById("schoolFilter").value;
  let schools = cachedSchools.filter(s => matchesFilter(s, filter));
  if (filterText) {
    const q = filterText.toLowerCase().trim();
    schools = schools.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (s.schoolId || "").toLowerCase().includes(q) ||
      (s.city || "").toLowerCase().includes(q) ||
      (s.contact || "").toLowerCase().includes(q) ||
      paymentState(s) === q || (q === "blocked" && s.status === "blocked")
    );
  }
  if (!schools.length) {
    wrap.innerHTML = `<div class="sa-empty"><i class="fas fa-school"></i>${cachedSchools.length ? "No schools found." : 'No schools yet — click "Add School" to onboard your first one.'}</div>`;
    return;
  }
  wrap.innerHTML = `
    <table class="sa-table sa-table-fit">
      <colgroup>
        <col class="c-school"><col class="c-plan"><col class="c-usage"><col class="c-status"><col class="c-signin"><col class="c-pay"><col class="c-added"><col class="c-exp">
      </colgroup>
      <thead>
        <tr>
          <th>School</th><th>Plan &amp; price</th><th>Students / Staff</th><th>Status</th><th>Registration &amp; sign-ins</th><th>Payment</th><th>Date added</th><th>Expires</th>
        </tr>
      </thead>
      <tbody>
        ${schools.map(s => {
          const exp = expiryInfo(s);
          const blocked = s.status === "blocked";
          return `
          <tr data-id="${SSX.esc(s.id)}" class="${blocked ? "is-blocked" : ""}">
            <td data-label="School">
              <div class="sa-school-cell">
                ${schoolLogoCell(s)}
                <div class="sa-school-text">
                  <div class="sa-school-name" title="${SSX.esc(s.name)}">${SSValidate.escapeHtml(s.name)}</div>
                  <div class="sa-school-meta"><span class="sa-school-id">${SSValidate.escapeHtml(s.schoolId || "—")}</span>${s.city ? ` · ${SSValidate.escapeHtml(s.city)}` : ""}</div>
                  ${s.contact ? `<div class="sa-school-meta"><i class="fas fa-phone"></i> ${SSValidate.escapeHtml(s.contact)}</div>` : ""}
                  <div class="sa-tags">${schoolTypeBadge(s)}</div>
                </div>
              </div>
            </td>
            <td data-label="Plan & price">${planPriceCell(s)}</td>
            <td data-label="Students / Staff">${usageStackCell(s)}</td>
            <td data-label="Status"><span class="sa-badge ${blocked ? "sa-badge-blocked" : "sa-badge-active"}"><i class="fas ${blocked ? "fa-ban" : "fa-circle-check"}"></i> ${blocked ? "Blocked" : "Active"}</span></td>
            <td data-label="Registration &amp; sign-ins">${signInCell(s)}</td>
            <td data-label="Payment">${paymentCell(s)}</td>
            <td data-label="Date added"><div class="sa-cell-date">${fmtDate(s.registeredAt)}</div></td>
            <td data-label="Expires">
              <div class="sa-cell-date">${fmtDate(s.expiryDate)}</div>
              <span class="sa-badge ${exp.cls}">${exp.label}</span>
            </td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>`;
  wrap.querySelectorAll("tbody tr").forEach(row => {
    row.addEventListener("click", e => {
      if (e.target.closest(".sa-pay-btn")) return;   // payment buttons have their own actions
      openManageSchool(row.getAttribute("data-id"));
    });
  });
  wrap.querySelectorAll("[data-pay-upload]").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation();
    pickPaymentScreenshot(b.getAttribute("data-pay-upload"));
  }));
  wrap.querySelectorAll("[data-pay-view]").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation();
    openPaymentViewer(b.getAttribute("data-pay-view"));
  }));
}

/* ── PAYMENT SCREENSHOT ───────────────────────────────────────
   Every school is "Pending" until a payment screenshot is uploaded from the
   table, then "Paid". The image is stored on the server (school_payments)
   and only fetched when you click View, so the table stays fast. */
function isPaid(s) { return s.paymentStatus === "paid"; }
/** A school whose yearly total is Rs 0 is free: nothing to pay, so no upload. */
function isFreeSchool(s) { return schoolPriceValue(s) === 0; }
function paymentState(s) { return isFreeSchool(s) ? "free" : isPaid(s) ? "paid" : "pending"; }

function paymentCell(s) {
  const id = SSX.esc(s.id);
  const state = paymentState(s);
  if (state === "free") {
    return `<div class="sa-pay-cell"><span class="sa-badge sa-badge-free"><i class="fas fa-gift"></i> Free</span></div>`;
  }
  return state === "paid"
    ? `<div class="sa-pay-cell">
         <span class="sa-badge sa-badge-active"><i class="fas fa-circle-check"></i> Received</span>
         <button type="button" class="sa-pay-btn" data-pay-view="${id}"><i class="fas fa-image"></i> View</button>
       </div>`
    : `<div class="sa-pay-cell">
         <span class="sa-badge sa-badge-pro"><i class="fas fa-hourglass-half"></i> Pending</span>
         <button type="button" class="sa-pay-btn up" data-pay-upload="${id}"><i class="fas fa-upload"></i> Upload</button>
       </div>`;
}

function apiUploadPayment(id, image) {
  return apiRequest(`/schools/${id}/payment`, { method: "PUT", body: JSON.stringify({ image }) });
}
function apiGetPayment(id) { return apiRequest(`/schools/${id}/payment`); }
function apiDeletePayment(id) { return apiRequest(`/schools/${id}/payment`, { method: "DELETE" }); }

let paymentTargetId = null;
function pickPaymentScreenshot(id) {
  paymentTargetId = id;
  const input = document.getElementById("paymentFileInput");
  input.value = "";
  input.click();
}
document.getElementById("paymentFileInput").addEventListener("change", async function () {
  const file = this.files && this.files[0];
  const id = paymentTargetId;
  if (!file || !id) return;
  if (!/^image\//.test(file.type)) { saToast("Please choose an image (screenshot).", "error"); return; }
  try {
    // keep it readable but small: up to 1600px, about 600 KB
    const image = await compressLogoFile(file, 600, 1600);
    await apiUploadPayment(id, image);
    closePaymentViewer();
    await renderAll();
    saToast("Payment screenshot uploaded — marked as Received.", "success");
  } catch (err) {
    saToast("Couldn't upload the screenshot: " + err.message, "error");
  }
});

async function openPaymentViewer(id) {
  const s = getCachedSchoolById(id);
  if (!s) return;
  paymentTargetId = id;
  const body = document.getElementById("paymentViewBody");
  document.getElementById("paymentViewTitle").innerHTML = `<i class="fas fa-receipt"></i> Payment · ${SSValidate.escapeHtml(s.name)}`;
  body.innerHTML = '<div class="sa-empty">Loading screenshot…</div>';
  document.getElementById("paymentViewOverlay").classList.add("open");
  try {
    const res = await apiGetPayment(id);
    body.innerHTML = `
      <img class="sa-pay-img" src="${SSX.url(res.image)}" alt="Payment screenshot">
      <p class="sa-hint">Uploaded ${res.uploadedAt ? fmtDate(res.uploadedAt) : ""}</p>`;
  } catch (err) {
    body.innerHTML = `<div class="sa-empty">${SSX.esc(err.message)}</div>`;
  }
}
function closePaymentViewer() {
  document.getElementById("paymentViewOverlay").classList.remove("open");
}
document.getElementById("paymentViewClose").addEventListener("click", closePaymentViewer);
document.getElementById("paymentViewDone").addEventListener("click", closePaymentViewer);
document.getElementById("paymentViewOverlay").addEventListener("click", function (e) { if (e.target === this) closePaymentViewer(); });
document.getElementById("paymentViewReplace").addEventListener("click", () => pickPaymentScreenshot(paymentTargetId));
document.getElementById("paymentViewRemove").addEventListener("click", async () => {
  const id = paymentTargetId;
  if (!id || !confirm("Remove this payment screenshot? The school will show as Pending again.")) return;
  try {
    await apiDeletePayment(id);
    closePaymentViewer();
    await renderAll();
    saToast("Screenshot removed — marked as Pending.", "success");
  } catch (err) {
    saToast("Couldn't remove it: " + err.message, "error");
  }
});

function renderStats() {
  const schools = cachedSchools;
  document.getElementById("statTotal").textContent = schools.length;
  document.getElementById("statActive").textContent = schools.filter(s => s.status !== "blocked").length;
  document.getElementById("statStaff").textContent =
    schools.reduce((sum, s) => sum + (Number(s.staffCount) || 0), 0).toLocaleString();
  document.getElementById("statStudents").textContent =
    schools.reduce((sum, s) => sum + (Number(s.studentCount) || 0), 0).toLocaleString();
  document.getElementById("statBlocked").textContent = schools.filter(s => s.status === "blocked").length;
  const revenue = schools.reduce((sum, s) => {
    if (s.status === "blocked") return sum;
    return sum + schoolPriceValue(s);
  }, 0);
  document.getElementById("statRevenue").textContent = "Rs " + revenue.toLocaleString();
  // same schools as Annual Value, so Received + Remaining always adds up to it
  const sumOf = state => schools
    .filter(s => s.status !== "blocked" && paymentState(s) === state)
    .reduce((sum, s) => sum + schoolPriceValue(s), 0);
  document.getElementById("statReceived").textContent = "Rs " + sumOf("paid").toLocaleString();
  document.getElementById("statRemaining").textContent = "Rs " + sumOf("pending").toLocaleString();
}

/** Fetches the latest schools from the server, then repaints the table + stats. */
async function renderAll() {
  const tableWrap = document.getElementById("schoolsTableWrap");
  try {
    tableWrap.innerHTML = '<div class="sa-empty">Loading schools from server…</div>';
    cachedSchools = await apiGetSchools();
    renderStats();
    renderSchoolsTable(document.getElementById("schoolSearch").value);
    renderLimitAlerts();
    loadWhatsAppStatus();   // not awaited: the table must not wait for it
  } catch (error) {
    console.error("Backend Error:", error);
    saToast("Could not load schools. Is the Java server running?", "error");
    tableWrap.innerHTML = `
      <div class="sa-empty" style="color:var(--red-600)">
        <i class="fas fa-exclamation-triangle"></i>
        Backend connection error: ${SSX.esc(error.message)}
      </div>`;
  }
}

document.getElementById("schoolSearch").addEventListener("input", function () {
  renderSchoolsTable(this.value);
});

document.getElementById("schoolFilter").addEventListener("change", () =>
  renderSchoolsTable(document.getElementById("schoolSearch").value));

/* ── DELETED SCHOOLS (name, logo and plan only) ───────────── */
const deletedOverlay = document.getElementById("deletedOverlay");
document.getElementById("btnDeletedSchools").addEventListener("click", async () => {
  const body = document.getElementById("deletedBody");
  body.innerHTML = '<div class="sa-empty">Loading…</div>';
  deletedOverlay.classList.add("open");
  try {
    const list = await apiRequest("/deleted-schools");
    const origin = new URL(API_BASE_URL).origin;
    body.innerHTML = list.length ? list.map(d => {
      if (d.logo && d.logo.startsWith("/api/public/logos/")) d.logo = origin + d.logo;
      return `<div class="sa-deleted-row">${schoolLogoCell(d)}
        <b>${SSX.esc(d.name)}</b>
        <span class="sa-badge sa-badge-basic">${SSX.esc(getPlan(d.planId).label)}</span></div>`;
    }).join("") : '<div class="sa-empty">No deleted schools yet.</div>';
  } catch (err) {
    body.innerHTML = `<div class="sa-empty">${SSX.esc(err.message)}</div>`;
  }
});
deletedOverlay.addEventListener("click", e => {
  if (e.target === deletedOverlay || e.target.closest(".sa-modal-close")) deletedOverlay.classList.remove("open");
});

/* ── MANAGE SCHOOL MODAL ──────────────────────────────────── */
function featureIcon(key) {
  const map = {
    students: "fa-user-graduate",
    staff: "fa-chalkboard-teacher",
    attendance: "fa-clipboard-check",
    biometric: "fa-fingerprint",
    finance: "fa-file-invoice-dollar",
    settings: "fa-cog",
    reports: "fa-chart-line",
    bform_pic: "fa-id-card",
    staff_agreement_pic: "fa-file-signature",
    diary: "fa-book-open",
    timetable: "fa-table",
    digital_attendance: "fa-qrcode",
    auto_attendance: "fa-clock"
  };
  return map[key] || "fa-puzzle-piece";
}

function openManageSchool(id) {
  const school = getCachedSchoolById(id);
  if (!school) return;
  const schoolLocks = effectiveLocks(school);
  managingSchoolId = id;
  managingLogoData = null;
  document.getElementById("manageSchoolTitle").innerHTML = `<i class="fas fa-school"></i> ${SSValidate.escapeHtml(school.name)}`;

  const isBlocked = school.status === "blocked";
  const plans = planList();
  const planOptions = plans.length
    ? plans.map(p => `<option value="${SSX.esc(p.id)}" ${p.id === school.planId ? "selected" : ""}>${SSX.esc(p.label)} — ${SSX.esc(p.studentLimit || 0)} students</option>`).join("")
    : `<option value="">No plans created yet</option>`;
  const orphanPlan = school.planId && !allPlans()[school.planId];
  const studentUsage = usageInfo(school.studentCount, school.studentLimit);
  const staffUsage = usageInfo(school.staffCount, school.staffLimit);
  const usageHint = (info, noun) => info.state === "ok"
    ? `<p class="sa-hint">${SSX.esc(info.count)} ${noun} currently in use.</p>`
    : `<p class="sa-hint"><span class="sa-usage-alert-inline ${info.state === "full" ? "danger" : "warn"}"><i class="fas fa-triangle-exclamation"></i> ${info.state === "full" ? `Limit reached — ${info.count}/${info.limit} ${noun}` : `${info.count}/${info.limit} ${noun} used, nearing the limit`}</span></p>`;

  document.getElementById("manageSchoolBody").innerHTML = `
    <div class="sa-form-row full">
      <div class="sa-field-group">
        <label>School ID <span style="font-size:0.76rem;font-weight:400;color:var(--ink-faint);">(auto-generated, can't be edited)</span></label>
        <input type="text" value="${school.schoolId || "—"}" disabled>
      </div>
    </div>
    <div class="sa-form-row full sa-field-group">
      <div>
        <label>School name</label>
        <input type="text" id="mgName" value="${SSX.esc(school.name)}">
      </div>
    </div>
    <div class="sa-form-row sa-field-group">
      <div>
        <label>City / location</label>
        <input type="text" id="mgCity" value="${SSX.esc(school.city || "")}" maxlength="80" placeholder="e.g. Attock">
      </div>
      <div>
        <label>Contact number</label>
        <input type="tel" id="mgContact" value="${SSX.esc(school.contact || "")}" maxlength="40" placeholder="e.g. 0300 1234567">
      </div>
    </div>
    <div class="sa-form-row full sa-field-group">
      <div>
        <label>Registration prefix <span style="font-size:0.76rem;font-weight:400;color:var(--ink-faint);">(2–5 letters · used in student IDs)</span></label>
        <input type="text" id="mgPrefix" value="${SSX.esc(school.prefix || "")}" maxlength="5" placeholder="Auto from name" style="text-transform:uppercase;letter-spacing:0.08em;">
        <p class="sa-hint">Student IDs look like <strong>${school.prefix || "HRK"}_77001</strong>. Leave blank to auto-derive from school name initials.</p>
      </div>
    </div>

    <div class="sa-form-row full">
      <div class="sa-field-group">
        <label>School logo</label>
        <div class="sa-logo-upload">
          <img id="mgLogoPreview" class="sa-logo-preview" src="${SSX.url(school.logo || "logo-icon.png")}" alt="">
          <label class="btn-choose" for="mgLogoInput"><i class="fas fa-upload"></i> Change logo</label>
          <input type="file" id="mgLogoInput" accept="image/*">
          <button type="button" class="sa-btn-secondary" id="mgLogoRemove" style="padding:8px 14px;font-size:0.82rem;">Remove</button>
        </div>
        <p class="sa-hint">Square PNG/JPG works best. Click "Save changes" to apply.</p>
      </div>
    </div>

    <div class="sa-form-row">
      <div class="sa-field-group">
        <label>Plan</label>
        <select id="mgPlan">${planOptions}</select>
        ${orphanPlan ? `<p class="sa-hint" style="color:var(--red-600);">The plan this school was on no longer exists — pick a new one.</p>` : ""}
      </div>
      <div class="sa-field-group">
        <label>Student limit</label>
        <input type="number" id="mgStudentLimit" value="${SSX.esc(school.studentLimit)}">
        ${usageHint(studentUsage, "students")}
      </div>
    </div>

    <div class="sa-form-row">
      <div class="sa-field-group">
        <label>Staff limit</label>
        <input type="number" id="mgStaffLimit" min="1" value="${SSX.esc(school.staffLimit || 0)}">
        ${usageHint(staffUsage, "staff")}
      </div>
    </div>

    ${deploymentBoxHtml("mg", school)}

    <div class="sa-validity-box ${expiryInfo(school).state}">
      <h4><i class="fas fa-calendar-check"></i> Annual plan validity</h4>
      <div class="sa-validity-grid">
        <div><small>Registered on</small><b>${fmtDate(school.registeredAt)}</b></div>
        <div><small>Expires on</small><b>${fmtDate(school.expiryDate)}</b></div>
        <div><small>Status</small><b><span class="sa-badge ${expiryInfo(school).cls}">${expiryInfo(school).label}</span></b></div>
      </div>
      <button type="button" class="sa-btn-add" id="mgRenewYear" style="margin-top:12px;"><i class="fas fa-rotate"></i> Renew for 1 more year</button>
    </div>

    <div class="sa-limits-box" style="margin-top:18px;">
      <h4><i class="fas fa-key"></i> Login credentials</h4>
      <p class="sa-hint" style="margin-top:0;margin-bottom:10px;">The school activates (or resets its password) with its School ID and a <b>one-time security code</b>. It stays valid until the school uses it. Codes can't be viewed later — generate a new one whenever the school needs it.</p>
      <div class="sa-cred-item">
        <label>School ID</label>
        <div class="sa-cred-value">
          <span id="mgCredSchoolId">${SSX.esc(school.schoolId || "—")}</span>
          <button type="button" class="sa-cred-copy-btn" id="mgCopySchoolId" title="Copy School ID"><i class="fas fa-copy"></i></button>
        </div>
      </div>
      <div class="sa-cred-item">
        <label>Security code</label>
        <div class="sa-code-status" id="mgCodeStatus"></div>
        <div class="sa-cred-code-box" id="mgCodeBox" hidden>
          <span class="sa-cred-code" id="mgCredCode">—</span>
          <button type="button" class="sa-cred-copy-btn" id="mgCopyCode" title="Copy security code"><i class="fas fa-copy"></i></button>
        </div>
      </div>
      <button type="button" class="sa-btn-add sa-cred-copy-all" id="mgGenCode"><i class="fas fa-rotate"></i> Generate new one-time code</button>
      <button type="button" class="sa-btn-secondary sa-cred-copy-all" id="mgCopyCredAll" hidden><i class="fas fa-copy"></i> Copy School ID &amp; code together</button>
    </div>

    <div class="sa-limits-box" style="margin-top:18px;" id="mgWebApiBox">
      <h4><i class="fas fa-plug"></i> Website API — password reset code</h4>
      <p class="sa-hint" style="margin-top:0;margin-bottom:10px;">If the school forgets its <b>website API password</b> (Settings › Website Management › API Keys &amp; Docs), give it a <b>one-time reset code</b>. It works once and expires after 15 minutes. Setting the new password also gives the school a new public key.</p>
      <div class="sa-code-status none" id="mgWebApiStatus"><i class="fas fa-spinner fa-spin"></i> Loading…</div>
      <div class="sa-cred-code-box" id="mgWebApiCodeBox" hidden>
        <span class="sa-cred-code" id="mgWebApiCode">—</span>
        <button type="button" class="sa-cred-copy-btn" id="mgCopyWebApiCode" title="Copy reset code"><i class="fas fa-copy"></i></button>
      </div>
      <div class="sa-code-timer" id="mgWebApiTimer" hidden><i class="fas fa-hourglass-half"></i> <span>15:00</span> left</div>
      <button type="button" class="sa-btn-add sa-cred-copy-all" id="mgWebApiGen" hidden><i class="fas fa-key"></i> Generate API reset code</button>
    </div>

    <div class="sa-limits-box" style="margin-top:18px;">
      <h4><i class="fas fa-lock"></i> Feature access — toggle ON to lock a feature for this school</h4>
      <div class="sa-lock-list">
        ${SSA.FEATURES.map(f => `
          <div class="sa-lock-row">
            <span class="name"><i class="fas ${featureIcon(f.key)}"></i>${f.label}</span>
            <label class="sa-switch">
              <input type="checkbox" class="mgLockToggle" data-feature="${SSX.esc(f.key)}" ${schoolLocks.includes(f.key) ? "checked" : ""}>
              <span class="slider"></span>
            </label>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="sa-form-row full" style="margin-top:18px;">
      <div>
        <label style="display:block;font-size:0.82rem;font-weight:600;color:var(--ink-soft);margin-bottom:8px;">Overall access</label>
        <button type="button" id="mgToggleBlock" class="${isBlocked ? "sa-btn-unblock" : "sa-btn-block"}" style="width:100%;">
          <i class="fas ${isBlocked ? "fa-lock-open" : "fa-ban"}"></i> ${isBlocked ? "Unblock this school (restore access)" : "Block this school (suspend access, keep their data)"}
        </button>
      </div>
    </div>
  `;

  wireDeploymentBox("mg", {
    legacy: school.planRate == null ? schoolPriceBreakdown(school) : null,
    planId: () => document.getElementById("mgPlan").value,
    limit: () => Number(document.getElementById("mgStudentLimit").value) > 0 ? Number(document.getElementById("mgStudentLimit").value) : 0,
    watch: [document.getElementById("mgPlan"), document.getElementById("mgStudentLimit")]
  });
  document.getElementById("mgLogoInput").addEventListener("change", async function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const input = this;
    const preview = document.getElementById("mgLogoPreview");
    input.disabled = true;
    try {
      managingLogoData = await compressLogoFile(file, 40);
      preview.src = managingLogoData;
    } catch (err) {
      saToast("Couldn't process that image: " + err.message, "error");
      input.value = "";
    } finally {
      input.disabled = false;
    }
  });

  document.getElementById("mgLogoRemove").addEventListener("click", function () {
    managingLogoData = "";
    document.getElementById("mgLogoPreview").src = "logo-icon.png";
    document.getElementById("mgLogoInput").value = "";
  });

  document.getElementById("mgRenewYear").addEventListener("click", async function () {
    try {
      const s = await renewSchoolYear(managingSchoolId);
      saToast(`Renewed — new expiry ${fmtDate(s.expiryDate)}.`, "success");
      dismissedThisSession = {};
      await renderAll();
      openManageSchool(managingSchoolId);
      checkExpiries(true);
    } catch (err) {
      saToast("Couldn't renew: " + err.message, "error");
    }
  });

  document.getElementById("mgToggleBlock").addEventListener("click", async function () {
    const s = getCachedSchoolById(managingSchoolId);
    if (!s) return;
    const newStatus = s.status === "blocked" ? "active" : "blocked";
    // Blocking logs the school out everywhere at once, so it must never happen from a stray click.
    if (newStatus === "blocked" && !confirm(`Block "${s.name}"?\n\nThe school and all its staff are logged out right away and can't sign in until you unblock it. Its data is kept.`)) return;
    const btn = this;
    btn.disabled = true;
    try {
      await apiSetStatus(managingSchoolId, newStatus);
      saToast(newStatus === "blocked" ? "School blocked — their data is untouched." : "School unblocked.", newStatus === "blocked" ? "error" : "success");
      await renderAll();
      openManageSchool(managingSchoolId);
    } catch (err) {
      saToast("Couldn't update status: " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("mgCopySchoolId").addEventListener("click", () => {
    copyText(document.getElementById("mgCredSchoolId").textContent, "School ID copied.");
  });
  document.getElementById("mgCopyCode").addEventListener("click", () => {
    copyText(document.getElementById("mgCredCode").textContent, "Security code copied.");
  });
  document.getElementById("mgCopyCredAll").addEventListener("click", () => {
    const id = document.getElementById("mgCredSchoolId").textContent;
    const c = document.getElementById("mgCredCode").textContent;
    copyText(`School ID: ${id}\nSecurity code: ${c}`, "School ID & security code copied.");
  });

  // Status of the code on file (the code itself is never sent back to the browser)
  const paintCodeStatus = active => {
    const st = document.getElementById("mgCodeStatus");
    st.className = "sa-code-status " + (active ? "active" : "none");
    st.innerHTML = active
      ? '<i class="fas fa-circle-check"></i> A code is active — it is hidden for security'
      : '<i class="fas fa-circle-minus"></i> No active code (none yet, or already used)';
  };
  stopCodeTimers();
  paintCodeStatus(school.securityCodeActive);
  document.getElementById("mgGenCode").addEventListener("click", async function () {
    const btn = this;
    const active = school.securityCodeActive;
    if (active && !confirm("A code is already active. Generating a new one cancels it immediately. Continue?")) return;
    btn.disabled = true;
    try {
      const res = await apiGenerateSecurityCode(school.id);
      school.securityCodeActive = true;
      document.getElementById("mgCredCode").textContent = res.password;
      document.getElementById("mgCodeBox").hidden = false;
      document.getElementById("mgCopyCredAll").hidden = false;
      stopCodeTimers();
      paintCodeStatus(true);
      saToast("New one-time code generated — valid until the school uses it.", "success");
    } catch (err) {
      saToast("Couldn't generate a code: " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  wireWebsiteApiBox(school);
  document.getElementById("manageSchoolOverlay").classList.add("open");
}

/* Manage school › "Website API — password reset code". The code is shown once; only its hash is stored. */
function wireWebsiteApiBox(school) {
  const st = document.getElementById("mgWebApiStatus");
  const gen = document.getElementById("mgWebApiGen");
  if (!st || !gen) return;
  let info = null;
  const paint = () => {
    if (!info) return;
    if (!info.hasAccess) {
      st.className = "sa-code-status none";
      st.innerHTML = '<i class="fas fa-circle-minus"></i> This school has not set up its website API yet';
      gen.hidden = true;
      return;
    }
    const active = info.resetCodeExpiresAt && info.resetCodeExpiresAt > Date.now();
    const state = { on: "API on", "no-url": "API off — no website URL yet", disabled: "API turned off by the school" }[info.status] || "";
    st.className = "sa-code-status " + (active ? "active" : "none");
    st.innerHTML = (active
      ? '<i class="fas fa-circle-check"></i> A reset code is active — it is hidden for security'
      : '<i class="fas fa-circle-minus"></i> No active reset code') + ' · ' + SSX.esc(state)
      + (info.websiteUrl ? ' · ' + SSX.esc(info.websiteUrl) : '');
    gen.hidden = false;
  };
  apiWebsiteApiInfo(school.id).then(r => { info = r; paint(); }).catch(err => {
    st.className = "sa-code-status none";
    st.textContent = "Couldn't load website API details: " + err.message;
  });
  document.getElementById("mgCopyWebApiCode").addEventListener("click", () => {
    copyText(document.getElementById("mgWebApiCode").textContent, "API reset code copied.");
  });
  gen.addEventListener("click", async function () {
    const active = info && info.resetCodeExpiresAt && info.resetCodeExpiresAt > Date.now();
    if (active && !confirm("A reset code is already active. Generating a new one cancels it immediately. Continue?")) return;
    gen.disabled = true;
    try {
      const res = await apiWebsiteApiResetCode(school.id);
      info.resetCodeExpiresAt = res.expiresAt;
      document.getElementById("mgWebApiCode").textContent = res.code;
      document.getElementById("mgWebApiCodeBox").hidden = false;
      const timer = document.getElementById("mgWebApiTimer");
      timer.hidden = false; timer.className = "sa-code-timer";
      timer.innerHTML = '<i class="fas fa-hourglass-half"></i> <span>15:00</span> left';
      startCodeCountdown(timer, res.expiresAt);
      paint();
      saToast("API reset code generated — valid for 15 minutes, works once.", "success");
    } catch (err) {
      saToast("Couldn't generate an API reset code: " + err.message, "error");
    } finally {
      gen.disabled = false;
    }
  });
}

function closeManageSchool() {
  stopCodeTimers();
  document.getElementById("manageSchoolOverlay").classList.remove("open");
  managingSchoolId = null;
  managingLogoData = null;
}
document.getElementById("closeManageSchool").addEventListener("click", closeManageSchool);
document.getElementById("closeManageSchool2").addEventListener("click", closeManageSchool);
document.getElementById("manageSchoolOverlay").addEventListener("click", function (e) {
  if (e.target === this) closeManageSchool();
});

/* SECURITY: same allow-list/length-limit schema as Add School. */
document.getElementById("saveManageSchool").addEventListener("click", async function () {
  if (!managingSchoolId) return;
  const prefix = document.getElementById("mgPrefix").value.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
  const planId = document.getElementById("mgPlan").value;

  const mgSchema = {
    name: SSValidate.rules.name({ required: true, maxLength: 120, label: "School name" }),
    studentLimit: SSValidate.rules.integer({ required: false, min: 1, max: 100000, label: "Student limit" }),
    staffLimit: SSValidate.rules.integer({ required: false, min: 1, max: 10000, label: "Staff limit" }),
  };
  const { ok, values, errors } = SSValidate.validate(
    {
      name: document.getElementById("mgName").value,
      studentLimit: document.getElementById("mgStudentLimit").value,
      staffLimit: document.getElementById("mgStaffLimit").value,
    },
    mgSchema
  );
  if (!ok) { saToast(errors.name || errors.studentLimit || errors.staffLimit, "error"); return; }
  if (!planId) { saToast("Create a plan first, then assign it to this school.", "error"); return; }
  const editing = getCachedSchoolById(managingSchoolId) || {};
  const deployment = readDeploymentBox("mg", editing.planRate == null);
  if (deployment.error) { saToast(deployment.error, "error"); return; }
  const addonError = addonPriceError("mg", editing);
  if (addonError) { saToast(addonError, "error"); return; }
  const city = document.getElementById("mgCity").value.trim().replace(/[<>]/g, "").slice(0, 80);
  const contact = document.getElementById("mgContact").value.trim().replace(/[^0-9+()\-\s]/g, "").slice(0, 40);

  const name = values.name;
  const studentLimit = values.studentLimit || getPlan(planId).studentLimit;
  const staffLimit = values.staffLimit || getPlan(planId).staffLimit;

  const locks = Array.from(document.querySelectorAll(".mgLockToggle"))
    .filter(cb => cb.checked)
    .map(cb => cb.getAttribute("data-feature"))
    .concat(addonLocks(deployment));

  const patch = { name, prefix, city, contact, planId, studentLimit, staffLimit, locks, ...deployment };
  if (managingLogoData !== null) patch.logo = managingLogoData;

  const btn = this;
  btn.disabled = true;
  try {
    await apiUpdateSchool(managingSchoolId, patch);
    closeManageSchool();
    await renderAll();
    saToast("Changes saved.", "success");
  } catch (err) {
    saToast("Couldn't save changes: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("deleteSchoolBtn").addEventListener("click", async function () {
  if (!managingSchoolId) return;
  const school = getCachedSchoolById(managingSchoolId);
  if (!school) return;
  if (!confirm(`Delete "${school.name}"? This removes their login and registry entry (it does not touch any operational data already stored on their own device).`)) return;
  try {
    await apiDeleteSchool(managingSchoolId);
    closeManageSchool();
    await renderAll();
    saToast("School deleted.", "success");
  } catch (err) {
    saToast("Couldn't delete school: " + err.message, "error");
  }
});


/* ══════════════ CREATE PLAN ══════════════ */
function planIdFromName(name) {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "plan";
  const existing = allPlans();
  let id = base, n = 2;
  while (existing[id]) { id = base + "_" + n; n++; }
  return id;
}

function renderPlanFeatureToggles() {
  document.getElementById("planFeatureToggles").innerHTML = SSA.FEATURES.map(f => `
    <div class="sa-lock-row">
      <span class="name"><i class="fas ${featureIcon(f.key)}"></i>${f.label}</span>
      <label class="sa-switch">
        <input type="checkbox" class="planFeatureToggle" data-feature="${SSX.esc(f.key)}" checked>
        <span class="slider" style="background:var(--green-600);"></span>
      </label>
    </div>`).join("");
  document.querySelectorAll(".planFeatureToggle").forEach(cb => {
    const paint = () => { cb.nextElementSibling.style.background = cb.checked ? "var(--green-600)" : "var(--ink-faint)"; };
    paint();
    cb.addEventListener("change", paint);
  });
}

function renderExistingPlans() {
  const wrap = document.getElementById("existingPlansList");
  const plans = planList();

  if (!plans.length) {
    wrap.innerHTML = `
      <div class="sa-plans-empty">
        <i class="fas fa-layer-group"></i>
        No plans yet — there are no built-in plans. Fill the form above to create your first one.
      </div>`;
    return;
  }

  wrap.innerHTML = plans.map(p => {
    const included = SSA.FEATURES.filter(f => planLocks(p).indexOf(f.key) === -1).length;
    return `
      <div class="sa-plan-row">
        <div class="info">
          <b>${p.label}</b>
          <small>Up to ${SSX.esc(p.studentLimit)} students · up to ${SSX.esc(p.staffLimit || 0)} staff · ${included}/${SSA.FEATURES.length} features</small>
        </div>
        <div class="row-actions">
          <button class="icon-btn wa" data-share="${SSX.esc(p.id)}" title="Share on WhatsApp"><i class="fab fa-whatsapp"></i></button>
          <button class="icon-btn" data-copy="${SSX.esc(p.id)}" title="Copy plan details"><i class="fas fa-copy"></i></button>
          <button class="icon-btn" data-print="${SSX.esc(p.id)}" title="Print this plan"><i class="fas fa-print"></i></button>
          <button class="icon-btn danger" data-plan="${SSX.esc(p.id)}" title="Delete plan"><i class="fas fa-trash"></i></button>
        </div>
      </div>`;
  }).join("");

  wrap.querySelectorAll("[data-share]").forEach(btn => {
    btn.addEventListener("click", () => shareOnWhatsApp(planToText(getPlan(btn.getAttribute("data-share")))));
  });
  wrap.querySelectorAll("[data-copy]").forEach(btn => {
    btn.addEventListener("click", () => copyText(planToText(getPlan(btn.getAttribute("data-copy"))), "Plan copied."));
  });
  wrap.querySelectorAll("[data-print]").forEach(btn => {
    btn.addEventListener("click", () => printPlans(getPlan(btn.getAttribute("data-print"))));
  });
  wrap.querySelectorAll("[data-plan]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-plan");
      const inUse = cachedSchools.some(s => s.planId === id);
      if (inUse) { saToast("Some schools are still on this plan — move them first.", "error"); return; }
      btn.disabled = true;
      try {
        await apiDeletePlan(id);
        await loadPlans();
        if (currentPlanId === id) currentPlanId = firstPlanId();
        renderExistingPlans();
        renderAll();
        saToast("Plan deleted.", "success");
      } catch (err) {
        saToast("Couldn't delete plan: " + err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function openCreatePlanModal() {
  document.getElementById("newPlanName").value = "";
  document.getElementById("newPlanLimit").value = "";
  document.getElementById("newPlanStaffLimit").value = "";
  renderPlanFeatureToggles();
  document.getElementById("createPlanOverlay").classList.add("open");
  try {
    await loadPlans();
  } catch (err) {
    saToast("Couldn't load plans: " + err.message, "error");
  }
  renderExistingPlans();
}
function closeCreatePlanModal() {
  document.getElementById("createPlanOverlay").classList.remove("open");
}

document.getElementById("btnOpenCreatePlan").addEventListener("click", openCreatePlanModal);
document.getElementById("closeCreatePlan").addEventListener("click", closeCreatePlanModal);
document.getElementById("cancelCreatePlan").addEventListener("click", closeCreatePlanModal);
document.getElementById("createPlanOverlay").addEventListener("click", function (e) {
  if (e.target === this) closeCreatePlanModal();
});

document.getElementById("saveNewPlan").addEventListener("click", async function () {
  const label = document.getElementById("newPlanName").value.trim();
  const limit = parseInt(document.getElementById("newPlanLimit").value, 10);
  const staffLimit = parseInt(document.getElementById("newPlanStaffLimit").value, 10);

  if (!label) { saToast("Please enter a plan name.", "error"); return; }
  if (isNaN(limit) || limit < 1) { saToast("Please enter the initial student limit.", "error"); return; }
  if (isNaN(staffLimit) || staffLimit < 1) { saToast("Please enter the initial staff limit.", "error"); return; }
  if (planList().some(p => p.label.toLowerCase() === label.toLowerCase())) {
    saToast("A plan with that name already exists.", "error"); return;
  }

  const chosen = Array.from(document.querySelectorAll(".planFeatureToggle"))
    .filter(cb => cb.checked).map(cb => cb.getAttribute("data-feature"));
  const defaultLocks = SSA.FEATURES.map(f => f.key).filter(k => chosen.indexOf(k) === -1);

  const plan = {
    id: planIdFromName(label),
    label, studentLimit: limit,
    staffLimit,
    features: chosen,
    defaultLocks,
    custom: true
  };

  const btn = this;
  btn.disabled = true;
  try {
    await apiCreatePlan(planToServerShape(plan));
    await loadPlans();
    if (!currentPlanId) currentPlanId = plan.id;
    renderExistingPlans();
    renderPlanFeatureToggles();
    document.getElementById("newPlanName").value = "";
    document.getElementById("newPlanLimit").value = "";
    document.getElementById("newPlanStaffLimit").value = "";
    renderAll();
    saToast(`Plan "${plan.label}" created.`, "success");
  } catch (err) {
    saToast("Couldn't create plan: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
});


/* ══════════════ VIEW & MANAGE PLANS (edit / delete) ══════════════ */
let editingPlanId = null;

async function openManagePlansModal() {
  editingPlanId = null;
  try {
    await loadPlans();
  } catch (err) {
    saToast("Couldn't load plans: " + err.message, "error");
  }
  renderManagePlansList();
  document.getElementById("managePlansOverlay").classList.add("open");
}
function closeManagePlansModal() {
  document.getElementById("managePlansOverlay").classList.remove("open");
  editingPlanId = null;
}

function renderManagePlansList() {
  document.getElementById("managePlansTitle").innerHTML = `<i class="fas fa-layer-group"></i> View & manage plans`;
  document.getElementById("managePlansFoot").innerHTML = `
    <button class="sa-btn-secondary" id="closeManagePlans2">Close</button>`;
  document.getElementById("closeManagePlans2").addEventListener("click", closeManagePlansModal);

  const body = document.getElementById("managePlansBody");
  const plans = planList();

  if (!plans.length) {
    body.innerHTML = `
      <div class="sa-plans-empty">
        <i class="fas fa-layer-group"></i>
        No plans yet — create one first from the "Create Plan" button.
      </div>`;
    return;
  }

  body.innerHTML = plans.map(p => {
    const included = SSA.FEATURES.filter(f => planLocks(p).indexOf(f.key) === -1).length;
    return `
      <div class="sa-plan-row">
        <div class="info">
          <b>${p.label}</b>
          <small>Up to ${SSX.esc(p.studentLimit)} students · up to ${SSX.esc(p.staffLimit || 0)} staff · ${included}/${SSA.FEATURES.length} features</small>
        </div>
        <div class="row-actions">
          <button class="icon-btn" data-edit="${SSX.esc(p.id)}" title="Edit plan"><i class="fas fa-pen"></i></button>
          <button class="icon-btn danger" data-delete="${SSX.esc(p.id)}" title="Delete plan"><i class="fas fa-trash"></i></button>
        </div>
      </div>`;
  }).join("");

  body.querySelectorAll("[data-edit]").forEach(btn => {
    btn.addEventListener("click", () => renderManagePlanEditForm(btn.getAttribute("data-edit")));
  });
  body.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-delete");
      const inUse = cachedSchools.some(s => s.planId === id);
      if (inUse) { saToast("Some schools are still on this plan — move them first.", "error"); return; }
      const plan = getPlan(id);
      if (!confirm(`Delete the plan "${plan.label}"? This cannot be undone.`)) return;
      btn.disabled = true;
      try {
        await apiDeletePlan(id);
        await loadPlans();
        if (currentPlanId === id) currentPlanId = firstPlanId();
        renderManagePlansList();
        renderAll();
        saToast("Plan deleted.", "success");
      } catch (err) {
        saToast("Couldn't delete plan: " + err.message, "error");
        btn.disabled = false;
      }
    });
  });
}

function renderManagePlanEditForm(planId) {
  const plan = getPlan(planId);
  editingPlanId = planId;

  document.getElementById("managePlansTitle").innerHTML = `<i class="fas fa-pen"></i> Edit "${plan.label}"`;

  const body = document.getElementById("managePlansBody");
  body.innerHTML = `
    <div class="sa-form-row full sa-field-group">
      <div>
        <label>Plan name</label>
        <input type="text" id="editPlanName" value="${SSX.esc(plan.label)}">
      </div>
    </div>
    <div class="sa-form-row">
      <div class="sa-field-group">
        <label>Student limit</label>
        <input type="number" id="editPlanLimit" min="1" value="${SSX.esc(plan.studentLimit)}">
      </div>
      <div class="sa-field-group">
        <label>Staff limit</label>
        <input type="number" id="editPlanStaffLimit" min="1" value="${SSX.esc(plan.staffLimit || 0)}">
      </div>
    </div>
    <div class="sa-limits-box">
      <h4><i class="fas fa-unlock"></i> Features included in this plan — toggle ON to include</h4>
      <div class="sa-lock-list" id="editPlanFeatureToggles"></div>
      <p class="sa-hint" style="color:var(--red-600);"><i class="fas fa-triangle-exclamation"></i> Saving applies the student limit, staff limit, and locked features here to <strong>every school currently on this plan</strong> right away, overriding any per-school customizations they had.</p>
    </div>`;

  document.getElementById("editPlanFeatureToggles").innerHTML = SSA.FEATURES.map(f => {
    const isOn = planLocks(plan).indexOf(f.key) === -1;
    return `
    <div class="sa-lock-row">
      <span class="name"><i class="fas ${featureIcon(f.key)}"></i>${f.label}</span>
      <label class="sa-switch">
        <input type="checkbox" class="editPlanFeatureToggle" data-feature="${SSX.esc(f.key)}" ${isOn ? "checked" : ""}>
        <span class="slider" style="background:${isOn ? "var(--green-600)" : "var(--ink-faint)"};"></span>
      </label>
    </div>`;
  }).join("");
  document.querySelectorAll(".editPlanFeatureToggle").forEach(cb => {
    const paint = () => { cb.nextElementSibling.style.background = cb.checked ? "var(--green-600)" : "var(--ink-faint)"; };
    cb.addEventListener("change", paint);
  });

  document.getElementById("managePlansFoot").innerHTML = `
    <button class="sa-btn-secondary" id="cancelEditPlan">Back</button>
    <button class="sa-btn-add" id="saveEditPlan"><i class="fas fa-check"></i> Save changes</button>`;

  document.getElementById("cancelEditPlan").addEventListener("click", () => renderManagePlansList());

  document.getElementById("saveEditPlan").addEventListener("click", async function () {
    const label = document.getElementById("editPlanName").value.trim();
    const limit = parseInt(document.getElementById("editPlanLimit").value, 10);
    const staffLimit = parseInt(document.getElementById("editPlanStaffLimit").value, 10);

    if (!label) { saToast("Please enter a plan name.", "error"); return; }
    if (isNaN(limit) || limit < 1) { saToast("Please enter the student limit.", "error"); return; }
    if (isNaN(staffLimit) || staffLimit < 1) { saToast("Please enter a valid staff limit.", "error"); return; }
    if (planList().some(p => p.id !== editingPlanId && p.label.toLowerCase() === label.toLowerCase())) {
      saToast("A plan with that name already exists.", "error"); return;
    }

    const chosen = Array.from(document.querySelectorAll(".editPlanFeatureToggle"))
      .filter(cb => cb.checked).map(cb => cb.getAttribute("data-feature"));
    const defaultLocks = SSA.FEATURES.map(f => f.key).filter(k => chosen.indexOf(k) === -1);

    const updated = {
      id: editingPlanId,
      label, studentLimit: limit,
      staffLimit,
      defaultLocks
    };

    const affectedCount = cachedSchools.filter(s => s.planId === editingPlanId).length;
    if (affectedCount > 0 && !confirm(
      `This plan is used by ${affectedCount} school${affectedCount === 1 ? "" : "s"}. Saving will immediately apply this student limit and these locked features to ${affectedCount === 1 ? "that school" : "all of them"}, overriding any per-school customization. Continue?`
    )) {
      return;
    }

    const btn = this;
    btn.disabled = true;
    try {
      await apiUpdatePlan(editingPlanId, planToServerShape(updated));
      await loadPlans();
      await renderAll();
      saToast(
        affectedCount > 0
          ? `Plan "${label}" updated — applied to ${affectedCount} school${affectedCount === 1 ? "" : "s"}.`
          : `Plan "${label}" updated.`,
        "success"
      );
      renderManagePlansList();
    } catch (err) {
      saToast("Couldn't save changes: " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
}

document.getElementById("btnOpenManagePlans").addEventListener("click", openManagePlansModal);
document.getElementById("closeManagePlans").addEventListener("click", closeManagePlansModal);
document.getElementById("managePlansOverlay").addEventListener("click", function (e) {
  if (e.target === this) closeManagePlansModal();
});

/* ══════════════════════════════════════════════════════════
   EXPIRY REMINDER — SUPER ADMIN
   Pops up continuously (every few minutes) starting one month
   before any school's annual plan expires, and keeps popping
   after it has expired until you renew.
   ══════════════════════════════════════════════════════════ */
let dismissedThisSession = {};
const EXPIRY_RECHECK_MS = 3 * 60 * 1000; // keep reminding every 3 minutes

function expiringSchools() {
  return cachedSchools
    .map(s => ({ school: s, info: expiryInfo(s) }))
    .filter(x => x.info.state === "warn" || x.info.state === "expired")
    .sort((a, b) => (a.info.days || 0) - (b.info.days || 0));
}

function buildExpiryModal() {
  if (document.getElementById("saExpiryOverlay")) return;
  const el = document.createElement("div");
  el.className = "sa-modal-overlay sa-expiry-overlay";
  el.id = "saExpiryOverlay";
  el.innerHTML = `
    <div class="sa-modal sa-expiry-modal">
      <div class="sa-modal-head">
        <h2><i class="fas fa-triangle-exclamation"></i> Plans expiring soon</h2>
        <button class="sa-modal-close" id="saExpiryClose"><i class="fas fa-times"></i></button>
      </div>
      <div class="sa-modal-body" id="saExpiryBody"></div>
      <div class="sa-modal-foot">
        <button class="sa-btn-secondary" id="saExpiryRemind">Remind me later</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  document.getElementById("saExpiryClose").addEventListener("click", closeExpiryModal);
  document.getElementById("saExpiryRemind").addEventListener("click", closeExpiryModal);
}
function closeExpiryModal() {
  const el = document.getElementById("saExpiryOverlay");
  if (el) el.classList.remove("open");
}

function checkExpiries(force) {
  const list = expiringSchools();
  if (!list.length) { closeExpiryModal(); return; }

  // Don't stack on top of a modal you're actively working in.
  const busy = ["addSchoolOverlay", "manageSchoolOverlay", "createPlanOverlay", "managePlansOverlay"]
    .some(id => document.getElementById(id).classList.contains("open"));
  if (busy && !force) return;

  buildExpiryModal();
  document.getElementById("saExpiryBody").innerHTML = `
    <p class="sa-hint" style="margin-bottom:14px;font-size:0.88rem;">
      These schools are within one month of their annual plan expiry. Renew them to keep their access running.
    </p>
    ${list.map(({ school, info }) => `
      <div class="sa-expiry-row ${SSX.esc(info.state)}">
        <div class="info">
          <b>${SSX.esc(school.name)}</b>
          <small>${school.schoolId || "—"} · ${getPlan(school.planId).label} · expires ${fmtDate(school.expiryDate)}</small>
        </div>
        <div class="right">
          <span class="sa-badge ${SSX.esc(info.cls)}">${info.label}</span>
          <button class="sa-mini-btn" data-renew="${SSX.esc(school.id)}"><i class="fas fa-rotate"></i> Renew 1 year</button>
        </div>
      </div>`).join("")}
  `;
  document.querySelectorAll("#saExpiryBody [data-renew]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-renew");
      try {
        const s = await renewSchoolYear(id);
        saToast(`${s.name} renewed till ${fmtDate(s.expiryDate)}.`, "success");
        await renderAll();
        checkExpiries(true);
      } catch (err) {
        saToast("Couldn't renew: " + err.message, "error");
      }
    });
  });
  document.getElementById("saExpiryOverlay").classList.add("open");
}

function startExpiryWatcher() {
  setTimeout(() => checkExpiries(false), 800);
  setInterval(() => checkExpiries(false), EXPIRY_RECHECK_MS);
}

/* ══════════════ FEEDBACK PAGE ══════════════════════════════════
   Second page of the panel (markup: #saFeedbackPage in superadmin.html).
   Routing is by URL hash so Back / refresh / bookmarks work:
     (none)              -> Schools page
     #feedback           -> two section buttons (Parent Portal / Teacher Portal)
     #feedback-parent    -> parent-portal feedback
     #feedback-teacher   -> teacher-portal feedback
   Data: GET /api/admin/feedback?source=parent|teacher  (FeedbackAdminController).
   Each item: { id, type: "bug"|"suggestion", schoolId, schoolName, category,
                title, body, fromName, fromDetail, createdAt }.
   The Suggestions / Bugs tabs and the date sort work on the loaded list in the browser.
   ═══════════════════════════════════════════════════════════════ */
const FB_PORTALS = {
  parent:  { label: "Parent Portal",  fromIcon: "fa-people-roof" },
  teacher: { label: "Teacher Portal", fromIcon: "fa-chalkboard-user" }
};
let fbSource = null;     // "parent" | "teacher" | null (= section chooser)
let fbFilter = "all";    // all | suggestion | bug
let fbSort = "newest";   // newest | oldest
let fbData = null;       // last response for fbSource
let fbRequestId = 0;     // ignores a response if the user already switched portal
// ids of the feedbacks that were new when this portal was opened. They keep the green style until the
// user leaves the portal (the server already counts them as seen, so a Refresh would not report them).
let fbNewIds = { parent: new Set(), teacher: new Set() };

function fbById(id) { return document.getElementById(id); }

function routeSuperAdminView() {
  if (!getAdminToken()) return; // the login gate owns the screen
  const app = fbById("saApp");
  const page = fbById("saFeedbackPage");
  if (!app || !page) return;

  const hash = (location.hash || "").replace(/^#/, "");
  if (hash === "feedback" || hash.indexOf("feedback-") === 0) {
    app.classList.remove("show");
    page.classList.add("show");
    const src = hash.split("-")[1];
    if (FB_PORTALS[src]) fbOpenPortal(src); else fbShowChooser();
  } else {
    page.classList.remove("show");
    app.classList.add("show");
  }
  window.scrollTo(0, 0);
}

function fbShowChooser() {
  fbSource = null;
  fbData = null;
  fbRequestId++;
  fbNewIds = { parent: new Set(), teacher: new Set() };
  fbById("fbChooser").hidden = false;
  fbById("fbListView").hidden = true;
  fbLoadSummary();
}

/* Red circle on a portal card = how many feedbacks have not been seen yet. */
function fbSetBadge(src, count) {
  const el = fbById(src === "parent" ? "fbBadgeParent" : "fbBadgeTeacher");
  if (!el) return;
  const n = Number(count) || 0;
  el.hidden = n <= 0;
  el.textContent = n > 99 ? "99+" : String(n);
  el.setAttribute("aria-label", n + " new");
}

async function fbLoadSummary() {
  try {
    const s = await apiRequest("/feedback/summary");
    if (fbSource) return; // user already opened a portal; the circles are not on screen
    fbSetBadge("parent", s && s.parent && s.parent.new);
    fbSetBadge("teacher", s && s.teacher && s.teacher.new);
  } catch (err) { /* indicators are optional; the cards still work without them */ }
}

/* The list is on screen, so tell the server everything up to its highest id is seen. */
async function fbMarkSeen(src, items) {
  if (!items.some(it => it.isNew)) return;
  const upTo = items.reduce((max, it) => Math.max(max, Number(it.id) || 0), 0);
  try {
    await apiRequest("/feedback/seen?source=" + encodeURIComponent(src), {
      method: "POST", body: JSON.stringify({ upTo })
    });
    fbSetBadge(src, 0);
  } catch (err) { /* stays "new" and is retried the next time the portal is opened */ }
}

function fbOpenPortal(src) {
  if (fbSource !== src) { fbFilter = "all"; fbData = null; fbNewIds = { parent: new Set(), teacher: new Set() }; }
  fbSource = src;
  fbById("fbChooser").hidden = true;
  fbById("fbListView").hidden = false;
  fbById("fbListTitle").textContent = FB_PORTALS[src].label + " feedback";
  fbById("fbSortSelect").value = fbSort;
  fbLoad();
}

async function fbLoad() {
  const src = fbSource;
  if (!src) return;
  const myRequest = ++fbRequestId;
  fbSetState('<i class="fas fa-spinner fa-spin"></i> Loading feedback…');
  fbById("fbRefresh").disabled = true;
  try {
    const data = await apiRequest("/feedback?source=" + encodeURIComponent(src) + "&type=all");
    if (myRequest !== fbRequestId) return;
    fbData = data;
    (data.items || []).forEach(it => { if (it.isNew) fbNewIds[src].add(it.id); });
    fbRender();
    fbMarkSeen(src, data.items || []);
  } catch (err) {
    if (myRequest !== fbRequestId) return;
    if (err && /session expired/i.test(err.message)) return; // already sent to login
    fbSetState(
      '<i class="fas fa-circle-exclamation"></i> Could not load feedback: ' + SSValidate.escapeHtml(err.message || "unknown error") +
      '<br><button type="button" class="sa-btn-secondary" id="fbRetry">Try again</button>');
    const retry = fbById("fbRetry");
    if (retry) retry.addEventListener("click", fbLoad);
  } finally {
    if (myRequest === fbRequestId) fbById("fbRefresh").disabled = false;
  }
}

function fbSetState(html) {
  fbById("fbList").innerHTML = '<div class="sa-fb-state">' + html + '</div>';
}

function fbFormatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function fbRender() {
  if (!fbData) return;
  const counts = fbData.counts || {};
  fbById("fbCountAll").textContent = counts.all || 0;
  fbById("fbCountSuggestion").textContent = counts.suggestion || 0;
  fbById("fbCountBug").textContent = counts.bug || 0;
  document.querySelectorAll("#fbTabs .sa-fb-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.filter === fbFilter);
  });

  const items = (fbData.items || [])
    .filter(it => fbFilter === "all" || it.type === fbFilter)
    .sort((a, b) => {
      const diff = new Date(a.createdAt) - new Date(b.createdAt);
      return fbSort === "oldest" ? diff : -diff;
    });

  if (!items.length) {
    const what = fbFilter === "bug" ? "bug reports" : fbFilter === "suggestion" ? "suggestions" : "feedback";
    fbSetState('<i class="fas fa-inbox" style="font-size:2rem;display:block;margin-bottom:10px;color:var(--teal-200);"></i>No ' + what + ' from the ' +
      FB_PORTALS[fbSource].label.toLowerCase() + ' yet.');
    return;
  }

  const esc = SSValidate.escapeHtml;
  fbById("fbList").innerHTML = items.map(it => {
    const isBug = it.type === "bug";
    const badge = isBug
      ? '<span class="sa-badge sa-badge-blocked"><i class="fas fa-bug"></i> Bug</span>'
      : '<span class="sa-badge sa-badge-basic"><i class="fas fa-lightbulb"></i> Suggestion</span>';
    const school = it.schoolName && it.schoolName !== it.schoolId
      ? esc(it.schoolName) + " (" + esc(it.schoolId || "") + ")" : esc(it.schoolId || "Unknown school");
    const isFresh = fbNewIds[fbSource] && fbNewIds[fbSource].has(it.id);
    const from = [it.fromName, it.fromDetail].filter(Boolean).map(esc).join(" · ");
    return '<div class="sa-fb-item' + (isFresh ? ' is-new' : '') + '">' +
      '<div class="sa-fb-item-top">' + badge + (isFresh ? '<span class="sa-fb-new-pill">New</span>' : '') +
        (it.title ? '<span class="sa-fb-item-title">' + esc(it.title) + '</span>' : '') +
        '<span class="sa-fb-item-date">' + esc(fbFormatDate(it.createdAt)) + '</span>' +
      '</div>' +
      '<div class="sa-fb-item-body">' + esc(it.body || "") + '</div>' +
      '<div class="sa-fb-item-meta">' +
        '<span><i class="fas fa-school"></i>' + school + '</span>' +
        (from ? '<span><i class="fas ' + FB_PORTALS[fbSource].fromIcon + '"></i>' + from + '</span>' : '') +
        (it.category ? '<span><i class="fas fa-tag"></i>' + esc(it.category) + '</span>' : '') +
      '</div>' +
    '</div>';
  }).join("");
}

fbById("btnOpenFeedback").addEventListener("click", () => { location.hash = "feedback"; });
fbById("btnFeedbackBack").addEventListener("click", () => { history.pushState("", document.title, location.pathname + location.search); routeSuperAdminView(); });
fbById("fbChooseParent").addEventListener("click", () => { location.hash = "feedback-parent"; });
fbById("fbChooseTeacher").addEventListener("click", () => { location.hash = "feedback-teacher"; });
fbById("fbBackToSections").addEventListener("click", () => { location.hash = "feedback"; });
fbById("fbRefresh").addEventListener("click", fbLoad);
fbById("fbSortSelect").addEventListener("change", (e) => { fbSort = e.target.value; fbRender(); });
fbById("fbTabs").addEventListener("click", (e) => {
  const tab = e.target.closest(".sa-fb-tab");
  if (!tab) return;
  fbFilter = tab.dataset.filter;
  fbRender();
});
window.addEventListener("hashchange", routeSuperAdminView);

/* ══════════════ ANDROID APP VERSION (forced update) ══════════════
   Saved on the server (AppVersionController). The Android app reads it when it opens. */
(function () {
  const panel = document.getElementById("appVersionOverlay");
  const input = document.getElementById("appVersionInput");
  const toggle = document.getElementById("appForceToggle");
  const info = document.getElementById("appVersionCurrent");
  let saved = { version: "", forceUpdate: false };
  function paint() {
    input.value = saved.version || "";
    toggle.checked = !!saved.forceUpdate;
    info.textContent = saved.version
      ? "Current saved version: " + saved.version + " — forced update is " + (saved.forceUpdate ? "ON" : "OFF") + "."
      : "No version saved yet.";
  }
  async function load() {
    info.textContent = "Loading…";
    try { saved = await apiRequest("/app-version"); paint(); }
    catch (err) { if (!/session expired/i.test(err.message)) info.textContent = "Could not load: " + err.message; }
  }
  document.getElementById("btnOpenAppVersion").addEventListener("click", () => { panel.hidden = false; load(); });
  document.getElementById("appVersionClose").addEventListener("click", () => { panel.hidden = true; });
  document.getElementById("appVersionSave").addEventListener("click", async function () {
    const version = input.value.trim();
    const force = toggle.checked;
    if (!/^[0-9]+(\.[0-9]+){0,3}$/.test(version) && (version || force)) { saToast("Enter the version like 1.0.8", "error"); return; }
    const changed = version !== (saved.version || "");
    if (force && changed && !confirm("Forced update is ON and the version changed. Every app with an older version will be blocked until it updates. Continue?")) return;
    this.disabled = true;
    try {
      saved = await apiRequest("/app-version", { method: "PUT", body: JSON.stringify({ version, forceUpdate: force }) });
      paint();
      saToast(force ? "Saved — older apps must update." : "Saved.", "success");
    } catch (err) { saToast("Couldn't save: " + err.message, "error"); }
    finally { this.disabled = false; }
  });
})();

/* ══════════════ WINDOWS APP VERSION (forced update) ══════════════
   Saved on the server at /api/admin/app-version/windows. The Windows app reads /api/app/version/windows when it opens. */
(function () {
  const panel = document.getElementById("winVersionOverlay");
  if (!panel) return;
  const input = document.getElementById("winVersionInput");
  const urlIn = document.getElementById("winUrlInput");
  const toggle = document.getElementById("winForceToggle");
  const info = document.getElementById("winVersionCurrent");
  let saved = { version: "", forceUpdate: false, url: "" };
  function paint() {
    input.value = saved.version || "";
    urlIn.value = saved.url || "";
    toggle.checked = !!saved.forceUpdate;
    info.textContent = saved.version
      ? "Current saved version: " + saved.version + " — forced update is " + (saved.forceUpdate ? "ON" : "OFF") + "."
      : "No version saved yet.";
  }
  async function load() {
    info.textContent = "Loading…";
    try { saved = (await apiRequest("/app-version/windows")) || saved; paint(); }
    catch (err) { if (!/session expired/i.test(err.message)) info.textContent = "Could not load: " + err.message; }
  }
  document.getElementById("btnOpenWinVersion").addEventListener("click", () => { panel.hidden = false; load(); });
  document.getElementById("winVersionClose").addEventListener("click", () => { panel.hidden = true; });
  document.getElementById("winVersionSave").addEventListener("click", async function () {
    const version = input.value.trim();
    const url = urlIn.value.trim();
    const force = toggle.checked;
    if (!/^[0-9]+(\.[0-9]+){0,3}$/.test(version) && (version || force)) { saToast("Enter the version like 1.0.3", "error"); return; }
    if (url && !/^https:\/\/\S+$/i.test(url)) { saToast("The download link must start with https://", "error"); return; }
    if (force && !url) { saToast("Add the download link before turning forced update on.", "error"); return; }
    const changed = version !== (saved.version || "");
    if (force && changed && !confirm("Forced update is ON and the version changed. Every Windows app with an older version will be blocked until it updates. Continue?")) return;
    this.disabled = true;
    try {
      saved = await apiRequest("/app-version/windows", { method: "PUT", body: JSON.stringify({ version, forceUpdate: force, url }) });
      paint();
      saToast(force ? "Saved — older Windows apps must update." : "Saved.", "success");
    } catch (err) { saToast("Couldn't save: " + err.message, "error"); }
    finally { this.disabled = false; }
  });
})();

/* ══════════════ EVENT IMAGE ══════════════
   One picture shown to everyone after the splash screen (EventImageController). Kept at good quality:
   files up to 3 MB are sent exactly as chosen; bigger ones are only scaled down to 2400 px with JPEG quality 0.95.
   If the server refuses the full-size picture, a smaller copy (about 700 KB) is sent automatically. */
(function () {
  const panel = document.getElementById("eventImageOverlay");
  const input = document.getElementById("eventImageInput");
  const cur = document.getElementById("eventImageCurrent");
  const fileLbl = document.getElementById("eventImageFile");
  const preview = document.getElementById("eventImagePreview");
  const errBox = document.getElementById("eventImageError");
  const HINT = "JPG, PNG or WebP, up to 6 MB";
  const IMG_STYLE = "max-width:260px;max-height:200px;border-radius:12px;border:1px solid var(--border);object-fit:contain;background:#fff;";
  let chosen = null;

  /* Errors stay visible in the window (a toast disappears after 3 seconds). */
  function showError(msg) { errBox.textContent = msg || ""; errBox.hidden = !msg; }
  function clearChosen() { chosen = null; input.value = ""; fileLbl.textContent = HINT; preview.hidden = true; preview.innerHTML = ""; }
  async function showPreview(f) {
    preview.hidden = true; preview.innerHTML = "";
    try {
      const src = await readFile(f);
      const img = new Image();
      img.alt = "Preview of the chosen image"; img.style.cssText = IMG_STYLE;
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error("That file isn't a valid image.")); img.src = src; });
      if (chosen !== f) return;                       // another file was picked meanwhile
      preview.innerHTML = '<div class="sa-hint" style="margin-bottom:6px;">Preview (not uploaded yet):</div>';
      preview.appendChild(img); preview.hidden = false;
    } catch (err) {
      if (chosen !== f) return;
      clearChosen(); showError(err.message);
    }
  }

  function readFile(f) { return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(new Error("Couldn't read the file.")); r.readAsDataURL(f); }); }
  async function prepare(f) {
    if (f.size <= 3 * 1024 * 1024) return readFile(f);
    const src = await readFile(f);
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That file isn't a valid image.")); i.src = src; });
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.95);
  }
  async function load() {
    cur.innerHTML = '<span class="sa-hint">Loading…</span>';
    try {
      const s = await apiRequest("/app-event");
      cur.innerHTML = s.active
        ? '<div class="sa-hint" style="margin-bottom:6px;">Currently showing:</div><img alt="" src="https://thesoftschool.com/api/app/event/image?v=' + encodeURIComponent(s.id) + '" style="' + IMG_STYLE + '">'
        : '<span class="sa-hint">No event image is set — nothing is shown.</span>';
    } catch (err) { if (!/session expired/i.test(err.message)) cur.innerHTML = '<span class="sa-hint">Could not load: ' + SSX.esc(err.message) + '</span>'; }
  }
  document.getElementById("btnOpenEventImage").addEventListener("click", () => { panel.hidden = false; clearChosen(); showError(""); load(); });
  document.getElementById("eventImageClose").addEventListener("click", () => { panel.hidden = true; });
  input.addEventListener("change", () => {
    showError("");
    const f = input.files[0];
    if (!f) { clearChosen(); return; }
    chosen = f; fileLbl.textContent = f.name;
    showPreview(f);
  });
  const saveBtn = document.getElementById("eventImageSave");
  const SAVE_HTML = saveBtn.innerHTML;
  const SMALL_KB = 700;                 // with base64 this stays under the usual 1 MB web server limit
  async function send(data) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 90000);        // never wait forever
    try {
      const r = await apiRequest("/app-event", { method: "PUT", body: JSON.stringify({ image: data }), signal: ctl.signal });
      if (!r || !r.active) throw new Error("The server did not keep the image.");
    } catch (err) {
      if (err.name === "AbortError") throw new Error("The server took too long to answer.");
      throw err;
    } finally { clearTimeout(timer); }
  }
  saveBtn.addEventListener("click", async () => {
    if (!chosen) { showError("Choose an image first."); return; }
    const file = chosen;
    let reduced = false;
    saveBtn.disabled = true; input.disabled = true; showError("");
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading…';
    try {
      const data = await prepare(file);
      try { await send(data); }
      catch (err) {
        if (/session expired/i.test(err.message) || data.length * 0.75 <= SMALL_KB * 1024) throw err;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Trying a smaller copy…';
        reduced = true;
        await send(await compressLogoFile(file, SMALL_KB, 2000));
      }
      clearChosen();
      saToast(reduced ? "Event image is now live (the server only accepted a smaller copy)." : "Event image is now live for everyone.", "success");
      load();
    } catch (err) {
      const why = /\(413\)/.test(err.message) ? "the web server refused the file because it is too large."
        : /failed to fetch|networkerror|load failed/i.test(err.message) ? "could not reach the server, or it refused the upload."
        : err.message;
      showError("Couldn't upload: " + why);
    } finally { saveBtn.disabled = false; input.disabled = false; saveBtn.innerHTML = SAVE_HTML; }
  });
  document.getElementById("eventImageDelete").addEventListener("click", async function () {
    if (!confirm("Delete the event image? It will stop showing on the website and in the Android app.")) return;
    this.disabled = true;
    try { await apiRequest("/app-event", { method: "DELETE" }); saToast("Event image deleted.", "success"); load(); }
    catch (err) { saToast("Couldn't delete: " + err.message, "error"); }
    finally { this.disabled = false; }
  });
})();

/* ── BOOT (runs last so all consts are initialized) ──
   Gated behind admin auth: if there's no valid session token yet, show
   the login form instead of loading any data. initSuperAdminApp() is
   called either immediately below (token already present, e.g. same
   tab/session) or after a successful login (see showAdminLoginGate). */
async function initSuperAdminApp() {
  document.getElementById("saApp").classList.add("show");
  routeSuperAdminView(); // opens the Feedback page instead if the URL hash asks for it
  try {
    await loadPlans();
  } catch (err) {
    if (err && /session expired/i.test(err.message)) return; // already redirected to login
    saToast("Couldn't load plans from server: " + err.message, "error");
  }
  await renderAll();
  startExpiryWatcher();
}

/* ══════════════ PLAN MANAGEMENT & APP VERSION HUBS ══════════════
   Each header button opens a centered menu. The original buttons (same ids and handlers)
   now live inside the menu; clicking one closes the menu and runs its normal action. */
(function setupHubs() {
  function wire(openBtnId, overlayId) {
    const btn = document.getElementById(openBtnId);
    const overlay = document.getElementById(overlayId);
    if (!btn || !overlay) return;
    const open = () => overlay.classList.add("open");
    const close = () => overlay.classList.remove("open");
    btn.addEventListener("click", open);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest("[data-hub-close]")) { close(); return; }
      if (e.target.closest(".sa-hub-item")) setTimeout(close, 0); // let the item's own handler run first
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  }
  wire("btnPlanManagement", "planHubOverlay");
  wire("btnAppVersionHub", "appHubOverlay");
  wire("btnPaymentManagement", "paymentHubOverlay");

  /* Payment Management → Mode Fees → Hybrid / Offline / Online */
  const payHub = document.getElementById("paymentHubOverlay");
  const feesOv = document.getElementById("modeFeesOverlay");
  const openFees = document.getElementById("btnOpenModeFees");
  if (feesOv && openFees) {
    openFees.addEventListener("click", () => feesOv.classList.add("open"));
    const closeFees = () => feesOv.classList.remove("open");
    feesOv.addEventListener("click", (e) => {
      if (e.target === feesOv || e.target.closest("[data-modefees-close]")) { closeFees(); return; }
      const modeBtn = e.target.closest("[data-fee-mode]");
      if (modeBtn) { closeFees(); openModeFeePrice(modeBtn.getAttribute("data-fee-mode")); }
    });
    const backBtn = document.getElementById("modeFeesBack");
    if (backBtn) backBtn.addEventListener("click", () => { closeFees(); if (payHub) payHub.classList.add("open"); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFees(); });
  }

  /* ── Price per student for the chosen mode (view + update) ──
     Server: GET/PUT /mode-fees  ->  { online, hybrid, offline }  (Rs per student).
     If the server has no such endpoint yet, the values are kept in this browser instead. */
  const priceOv = document.getElementById("modeFeePriceOverlay");
  if (!priceOv) return;
  const LABELS = { online: "Online", hybrid: "Hybrid", offline: "Offline" };
  const CACHE_KEY = "sa_mode_fees";
  const nameEl = document.getElementById("modeFeePriceName");
  const curEl = document.getElementById("modeFeeCurrent");
  const inputEl = document.getElementById("modeFeeInput");
  const hintEl = document.getElementById("modeFeeHint");
  const saveBtn = document.getElementById("modeFeePriceSave");
  let fees = { online: 0, hybrid: 0, offline: 0 };
  let current = "online";
  let remote = true;

  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { return {}; } };
  const writeCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(fees)); } catch (e) {} };
  const paint = () => {
    const v = Number(fees[current]) || 0;
    curEl.textContent = v > 0 ? fmtRate(v) + " / student" : "Not set yet";
    inputEl.value = v > 0 ? v : "";
  };
  const closePrice = () => { priceOv.hidden = true; };
  const backToModes = () => { closePrice(); document.getElementById("modeFeesOverlay").classList.add("open"); };

  async function openModeFeePrice(mode) {
    current = mode;
    nameEl.textContent = LABELS[mode] || mode;
    hintEl.textContent = "";
    curEl.textContent = "Loading…";
    inputEl.value = "";
    priceOv.hidden = false;
    try {
      const data = await apiRequest("/mode-fees");
      fees = Object.assign({ online: 0, hybrid: 0, offline: 0 }, data || {});
      remote = true;
      writeCache();
    } catch (err) {
      if (err && /session expired/i.test(err.message)) return;
      fees = Object.assign({ online: 0, hybrid: 0, offline: 0 }, readCache());
      remote = false;
      hintEl.textContent = "Server price list not reachable — showing and saving on this browser only.";
    }
    paint();
    inputEl.focus();
  }

  saveBtn.addEventListener("click", async function () {
    const raw = inputEl.value.trim();
    const val = Number(raw);
    if (raw === "" || !Number.isFinite(val) || val < 0) { saToast("Enter a valid price per student", "error"); return; }
    this.disabled = true;
    const next = Object.assign({}, fees, { [current]: val });
    try {
      if (remote) {
        const saved = await apiRequest("/mode-fees", { method: "PUT", body: JSON.stringify(next) });
        fees = Object.assign(next, saved || {});
      } else {
        fees = next;
      }
      writeCache();
      paint();
      saToast(LABELS[current] + " price updated to " + fmtRate(val) + " / student", "success");
    } catch (err) { saToast("Couldn't save: " + err.message, "error"); }
    finally { this.disabled = false; }
  });
  inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") saveBtn.click(); });
  document.getElementById("modeFeePriceClose").addEventListener("click", closePrice);
  document.getElementById("modeFeePriceBack").addEventListener("click", backToModes);
  priceOv.addEventListener("click", (e) => { if (e.target === priceOv) closePrice(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePrice(); });

  // openModeFeePrice is used by the Mode Fees click handler above
  window.__openModeFeePrice = openModeFeePrice;
})();

/* Close the centered settings windows by clicking outside them or pressing Esc */
(function setupPanelOverlays() {
  const overlays = ["appVersionOverlay", "winVersionOverlay", "eventImageOverlay"]
    .map((id) => document.getElementById(id)).filter(Boolean);
  overlays.forEach((o) => o.addEventListener("click", (e) => { if (e.target === o) o.hidden = true; }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") overlays.forEach((o) => { o.hidden = true; }); });
})();

if (getAdminToken()) {
  initSuperAdminApp();
} else {
  showAdminLoginGate();
}