/**
 * EUFLOW PRO - FINNCE LOGIC
 */

// ---------------------------------------------------------------------------
// SCHOOL IDENTITY
// ---------------------------------------------------------------------------
// BUGFIX — "school name/logo never match what was added in Super Admin":
// This used to be a hardcoded `const SCHOOL_NAME = "YOUR SCHOOL NAME HERE"`,
// so every school using this app saw the exact same placeholder name on the
// header AND on every printed voucher, no matter what was actually entered
// for that school in superadmin.html. There was also no logo anywhere on
// the vouchers at all.
//
// access-control.js (loaded before this file) already knows which school is
// currently logged in — window.SoftSchoolAdmin.getCurrentSchool() returns
// that school's full record, including `name` and `logo` exactly as entered
// in the Add/Manage School screens. getSchoolIdentity() below is now the
// single source of truth for both the header AND every voucher template, so
// editing a school's name/logo in Super Admin updates it everywhere in this
// file automatically. If no school is registered yet (single-school/demo
// mode, before Super Admin has added anyone), it falls back to a generic
// placeholder so the app still works out of the box.
/* ══════════════════════════════════════════════════════════════
   IN-APP CONFIRM DIALOG — replaces native window.confirm() with a
   themed dialog that matches the rest of the app. Self-contained:
   injects its own markup + styles on first use, so no HTML edits
   are required. Usage: const ok = await ssConfirm("message", opts)
   ══════════════════════════════════════════════════════════════ */
function ssConfirm(message, opts = {}) {
    if (!document.getElementById('ss-confirm-styles')) {
        const style = document.createElement('style');
        style.id = 'ss-confirm-styles';
        style.textContent = `
.ss-confirm-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;z-index:10000;opacity:0;transition:opacity .2s ease;padding:20px;}
.ss-confirm-overlay.show{opacity:1;}
.ss-confirm-box{background:var(--bg-card,#1e293b);border:1px solid var(--border-subtle,rgba(148,163,184,.2));border-radius:var(--radius-lg,20px);box-shadow:0 24px 60px rgba(0,0,0,0.4);padding:26px 24px 22px;max-width:380px;width:100%;text-align:center;transform:translateY(14px) scale(.97);transition:transform .2s ease;font-family:inherit;}
.ss-confirm-overlay.show .ss-confirm-box{transform:translateY(0) scale(1);}
.ss-confirm-icon{width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;margin:0 auto 14px;}
.ss-confirm-icon.ss-danger{background:rgba(239,68,68,.12);color:#ef4444;}
.ss-confirm-icon.ss-info{background:rgba(59,130,246,.12);color:#3b82f6;}
.ss-confirm-title{font-size:16px;font-weight:800;color:var(--text-primary,#e8ecf4);margin-bottom:8px;}
.ss-confirm-message{font-size:13px;color:var(--text-secondary,#8892a8);line-height:1.55;margin-bottom:20px;white-space:pre-line;}
.ss-confirm-actions{display:flex;gap:10px;}
.ss-confirm-btn{flex:1;padding:10px 14px;border-radius:var(--radius-md,12px);font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;border:1px solid var(--border-subtle,rgba(148,163,184,.2));background:transparent;color:var(--text-secondary,#8892a8);transition:all .2s ease;}
.ss-confirm-btn:hover{background:rgba(255,255,255,.06);}
[data-theme="light"] .ss-confirm-btn:hover{background:rgba(0,0,0,.04);}
.ss-confirm-ok{border-color:transparent;background:#17716A;color:#fff;}
.ss-confirm-ok:hover{background:#145f59;}
.ss-confirm-ok.ss-danger-btn{background:#ef4444;}
.ss-confirm-ok.ss-danger-btn:hover{background:#dc2626;}
@media (max-width:480px){.ss-confirm-box{padding:22px 18px 18px;}}
`;
        document.head.appendChild(style);
    }

    return new Promise(resolve => {
        const danger = opts.danger !== false;
        const overlay = document.createElement('div');
        overlay.className = 'ss-confirm-overlay';
        overlay.innerHTML = `
            <div class="ss-confirm-box">
                <div class="ss-confirm-icon ${danger ? 'ss-danger' : 'ss-info'}">
                    <i class="fas ${danger ? 'fa-triangle-exclamation' : 'fa-circle-question'}"></i>
                </div>
                <h4 class="ss-confirm-title"></h4>
                <p class="ss-confirm-message"></p>
                <div class="ss-confirm-actions">
                    <button type="button" class="ss-confirm-btn ss-confirm-cancel"></button>
                    <button type="button" class="ss-confirm-btn ss-confirm-ok ${danger ? 'ss-danger-btn' : ''}"></button>
                </div>
            </div>`;
        overlay.querySelector('.ss-confirm-title').textContent = opts.title || 'Please Confirm';
        overlay.querySelector('.ss-confirm-message').textContent = message;
        overlay.querySelector('.ss-confirm-cancel').textContent = opts.cancelLabel || 'Cancel';
        overlay.querySelector('.ss-confirm-ok').textContent = opts.confirmLabel || 'Confirm';

        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));

        function close(result) {
            overlay.classList.remove('show');
            setTimeout(() => overlay.remove(), 200);
            document.removeEventListener('keydown', escHandler);
            resolve(result);
        }
        function escHandler(e) { if (e.key === 'Escape') close(false); }

        overlay.querySelector('.ss-confirm-cancel').addEventListener('click', () => close(false));
        overlay.querySelector('.ss-confirm-ok').addEventListener('click', () => close(true));
        overlay.addEventListener('click', e => { if (e.target === overlay) close(false); });
        document.addEventListener('keydown', escHandler);
    });
}
window.ssConfirm = ssConfirm;

function getSchoolIdentity() {
    if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === 'function') {
        const school = window.SoftSchoolAdmin.getCurrentSchool();
        if (school) return { name: school.name || 'Soft School', logo: school.logo || '' };
    }
    return { name: 'YOUR SCHOOL NAME HERE', logo: '' };
}

// The logo on every voucher copy: the school's own logo is shown directly, with no
// box, colour or cropping (as on the student certificates). Without one, the
// graduation-cap badge. Sized with max-width/height, not object-fit, because the
// "Share" image maker (html2canvas) ignores object-fit and would stretch it.
function voucherLogoHtml() {
    const logo = getSchoolIdentity().logo;
    if (logo) {
        return `<div class="voucher-logo has-logo"><img src="${escapeHtml(logo)}" alt=""></div>`;
    }
    return `<div class="voucher-logo"><i class="fas fa-graduation-cap"></i></div>`;
}

/** The school's payment QR code (Settings > Voucher Management), or '' when the student photo
 *  is selected or no image was uploaded. Only a plain base64 image is ever put on the page. */
function getVoucherQrImage() {
    const cfg = _latefeeConfigCache || {};
    const src = cfg.voucherQrEnabled === true ? String(cfg.voucherQrImage || '') : '';
    return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(src) ? src : '';
}

/** The picture box of a voucher: the QR code with "Scan to pay" when it is switched on, otherwise
 *  the student's photo. `photoSrc` undefined = this voucher has no single student photo (family,
 *  custom fee), so without a QR code it has no picture box at all. */
function voucherMediaHtml(photoSrc) {
    const qr = getVoucherQrImage();
    if (qr) return `<div class="voucher-media voucher-media-qr"><img src="${qr}" alt="QR code"><span>Scan to Pay</span></div>`;
    if (photoSrc === undefined) return '';
    return `<div class="voucher-media">${photoSrc
        ? `<img src="${escapeHtml(photoSrc)}" class="v-photo" onerror="window.financeVoucherPhotoFallback(this)">`
        : `<div class="v-photo v-photo-placeholder"><i class="fas fa-user"></i></div>`}</div>`;
}

/** A photo that cannot be loaded becomes the same placeholder as "no photo". */
window.financeVoucherPhotoFallback = function (img) {
    const box = document.createElement('div');
    box.className = 'v-photo v-photo-placeholder';
    box.innerHTML = '<i class="fas fa-user"></i>';
    img.replaceWith(box);
};

/** Top of a voucher copy: logo + school name, the challan row, and the picture box on the right.
 *  The challan row sits beside the box, so the large box hardly makes the voucher taller. */
function voucherTopHtml(metaRowHtml, mediaHtml) {
    const head = `
            <div class="voucher-header">
                <div class="voucher-school-info">
                    ${voucherLogoHtml()}
                    <div>
                        <h2>${escapeHtml(getSchoolIdentity().name)}</h2>
                    </div>
                </div>
            </div>
            ${metaRowHtml}`;
    return mediaHtml ? `<div class="voucher-top"><div class="voucher-top-main">${head}</div>${mediaHtml}</div>` : head;
}

// Keep the header branding in sync with the real logged-in school so
// there's only one place this is computed (see getSchoolIdentity above).
document.addEventListener('DOMContentLoaded', () => {
    const headerNameEl = document.getElementById('header-school-name');
    if (headerNameEl) headerNameEl.textContent = getSchoolIdentity().name;
});

const API_BASE = "https://thesoftschool.com/api/finance";

// ---------------------------------------------------------------------------
// SCHOOL SCOPING — every finance record (student fee ledgers, fines, salary
// payments, salary advances) now belongs to a schoolId on the backend (see
// FinanceController), the same way manage-staff.js scopes every staff
// record. getCurrentSchoolId() mirrors that file's helper exactly, reading
// the real logged-in school from access-control.js.
// ---------------------------------------------------------------------------
function getCurrentSchoolId() {
    if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === 'function') {
        const school = window.SoftSchoolAdmin.getCurrentSchool();
        return (school && school.schoolId) ? school.schoolId : '';
    }
    return '';
}

// Both apiCall() and apiRequest() stamp every request with the current
// school's ID here, in ONE place, so every finance endpoint call
// automatically stays scoped to the logged-in school without every call
// site having to remember to add it:
//   - GET/DELETE (no body): appended as a `schoolId` query param
//   - POST/PUT/etc (has/gets a body): merged into the JSON body
function _withSchoolScope(endpoint, method, body) {
    const schoolId = getCurrentSchoolId();
    if (method === 'GET' || method === 'DELETE') {
        const sep = endpoint.includes('?') ? '&' : '?';
        return { url: `${API_BASE}${endpoint}${sep}schoolId=${encodeURIComponent(schoolId)}`, payload: null };
    }
    const payload = Object.assign({}, body || {}, { schoolId });
    return { url: `${API_BASE}${endpoint}`, payload };
}

async function apiCall(endpoint, method = "GET", body = null) {
    const { url, payload } = _withSchoolScope(endpoint, method, body);
    const config = {
        method,
        headers: { "Content-Type": "application/json" }
    };
    if (payload) config.body = JSON.stringify(payload);

    const res = await fetch(url, config);

    if (!res.ok) {
        const err = await res.text();
        throw new Error(err || "Server Error");
    }
    
    // Check if response is empty before parsing JSON
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

async function apiRequest(endpoint, method = "GET", body = null) {
    const { url, payload } = _withSchoolScope(endpoint, method, body);
    const config = {
        method,
        headers: { "Content-Type": "application/json" }
    };
    if (payload) config.body = JSON.stringify(payload);

    try {
        const res = await fetch(url, config);
        
        if (!res.ok) {
            const errorText = await res.text();
            console.error(`API Error (${res.status}): ${errorText}`);
            return null; // Return null so the frontend handles the 404/500 gracefully
        }
        
        // Handle empty responses
        const text = await res.text();
        return text ? JSON.parse(text) : null;
    } catch (error) {
        console.error("Network connection failed:", error);
        return null;
    }
}

/* ============================================================================
   ACADEMIC SESSION LINK  (Sessions page  <->  Fees & Finance)
   ----------------------------------------------------------------------------
   sessions.html lets the school define session ranges (GET /api/sessions) and
   mark ONE as "current" (PUT /api/sessions/{id}/current). This block makes
   Fees & Finance follow that choice:
     - the month pickers (Fine Records, Fee Defaulters, Salary Records, Fine
       overview) list the session's months instead of an arbitrary window;
     - "Move to Next Month" cannot silently run past the session's last month:
       it either switches to the next session (if one exists) or sends the
       admin to Sessions to create it;
     - nothing about the session is shown in this page's header.
   Every helper degrades to the old behaviour when no session is set or the
   sessions request fails, so Finance never breaks because of this link.
   ============================================================================ */
const SESSIONS_API_BASE = "https://thesoftschool.com/api/sessions";
const SESSIONS_PAGE_URL = "sessions.html";
let _sessionsCache = [];          // every session of this school
let _currentSessionCache = null;  // the one flagged currentSession, or null
let _sessionsLoaded = false;

function _sessionMonthStr(v) {
    const m = /^(\d{4})-(\d{2})/.exec(String(v || ''));
    return m ? `${m[1]}-${m[2]}` : '';
}
function _sessionMonthIndex(key) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
    return m ? (+m[1]) * 12 + (+m[2] - 1) : null;
}
function _sessionKeyFromIndex(i) {
    return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
function _sessionRange(sess) {
    const start = sess && _sessionMonthStr(sess.startMonth);
    const end = sess && _sessionMonthStr(sess.endMonth);
    return (start && end && start <= end) ? { start, end } : null;
}
function _sessionLongLabel(key) {
    const [y, m] = String(key).split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
function sessionTitleOf(sess) {
    const r = _sessionRange(sess);
    return r ? `${_sessionLongLabel(r.start)} – ${_sessionLongLabel(r.end)}` : '';
}

async function refreshSessionCache() {
    const schoolId = getCurrentSchoolId();
    if (!schoolId) return;
    try {
        const res = await fetch(`${SESSIONS_API_BASE}?schoolId=${encodeURIComponent(schoolId)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        const data = text ? JSON.parse(text) : [];
        _sessionsCache = Array.isArray(data) ? data : [];
        _currentSessionCache = _sessionsCache.find(x => x && (x.currentSession === true || String(x.currentSession).toLowerCase() === 'true') && _sessionRange(x)) || null;
        _sessionsLoaded = true;
    } catch (e) {
        // Keep whatever we had: a network blip must not make the session "disappear".
        console.warn('[Finance] could not load sessions', e);
    }
}

function getCurrentSessionRange() { return _sessionRange(_currentSessionCache); }

function isMonthInCurrentSession(monthKey) {
    const r = getCurrentSessionRange();
    return !r || (monthKey >= r.start && monthKey <= r.end);
}

/** Keeps only session months. Falls back to the original list if that would leave nothing. */
function filterMonthKeysToSession(keys) {
    const r = getCurrentSessionRange();
    if (!r) return keys;
    const kept = keys.filter(k => k >= r.start && k <= r.end);
    return kept.length ? kept : keys;
}

/**
 * Session months, newest first, from `anchorKey` (clamped to the session end)
 * back to the session's first month. Returns null when there is no session or
 * the anchor is outside it, so callers keep their previous behaviour.
 */
function getSessionMonthKeysUpTo(anchorKey) {
    const r = getCurrentSessionRange();
    if (!r || anchorKey < r.start) return null;
    const top = anchorKey > r.end ? r.end : anchorKey;
    const from = _sessionMonthIndex(r.start), to = _sessionMonthIndex(top);
    if (from === null || to === null) return null;
    const out = [];
    for (let i = to; i >= from; i--) out.push(_sessionKeyFromIndex(i));
    return out;
}

/**
 * Called by "Move to Next Month" before it does anything. Returns true when
 * it is fine to go ahead, false when the move was cancelled or redirected.
 */
async function guardMoveWithinSession(nextKey) {
    const range = getCurrentSessionRange();
    if (!range || nextKey <= range.end) return true;

    const nextSession = _sessionsCache.find(x => {
        if (!x || x.id === _currentSessionCache.id) return false;
        const r = _sessionRange(x);
        return r && nextKey >= r.start && nextKey <= r.end;
    });

    if (nextSession) {
        const ok = await ssConfirm(
            `${_sessionLongLabel(nextKey)} belongs to the session ${sessionTitleOf(nextSession)}, but the current session is ${sessionTitleOf(_currentSessionCache)}.\n\nMake ${sessionTitleOf(nextSession)} the current session and move to ${_sessionLongLabel(nextKey)}?`,
            { title: 'Start next session', confirmLabel: 'Start next session', cancelLabel: 'Cancel', danger: false }
        );
        if (!ok) return false;
        try {
            const res = await fetch(`${SESSIONS_API_BASE}/${encodeURIComponent(nextSession.id)}/current?schoolId=${encodeURIComponent(getCurrentSchoolId())}`, { method: 'PUT' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
        } catch (e) {
            showFinanceToast('Could not switch to the next session. Try again from the Sessions page.', 'error');
            return false;
        }
        await refreshSessionCache();
        return true;
    }

    const goSessions = await ssConfirm(
        `${_sessionLongLabel(nextKey)} is after the last month of the current session (${sessionTitleOf(_currentSessionCache)}), and no session covers it yet.\n\nCreate the next session on the Sessions page first, then come back and move to the next month.`,
        { title: 'Session ends here', confirmLabel: 'Open Sessions', cancelLabel: 'Stay here', danger: false }
    );
    if (goSessions) window.location.href = SESSIONS_PAGE_URL;
    return false;
}

let currentDetailedFines = []; // Global cache for current student's fines

// FinanceController serializes the Java entity field as `paymentStatus`.
// Older frontend code read `status`, which is not present in that response,
// so every settled fine was rendered as Pending after the list was refreshed.
// Accept both names while the records are in the browser so all fine views
// use the same source of truth.
function getFinePaymentStatus(fine) {
    return String((fine && (fine.paymentStatus ?? fine.status)) || '').trim();
}

function isFinePaid(fine) {
    const status = getFinePaymentStatus(fine).toLowerCase();
    return status === 'paid' || status === 'settled';
}

function isMonthlyFeePaid(finance) {
    if (!finance) return false;
    const remaining = Number(finance.remainingBalance);
    return String(finance.paymentStatus || '').toLowerCase() === 'paid'
        || (Number.isFinite(remaining) && remaining <= 0.01);
}

/* ============================================================================
   REALTIME BACKEND DATA LAYER
   ----------------------------------------------------------------------------
   Every record this page works with (students, class configs, late-fee
   settings, custom fees, staff bonuses/fines, expenses, salary advances,
   generated vouchers) now lives on the backend, not in localStorage.
   localStorage is only used to READ the dark/light theme set in Settings (initTheme()).

   Pattern for every entity below:
     - an in-memory cache (`_xCache`) that the rest of the file reads from
       synchronously, exactly like it used to read from localStorage
     - a `refreshXCache()` that pulls the latest from the backend
     - refreshAllFinanceCaches() runs on load AND on the live-sync interval
       (see LIVE SYNC below), so pages update on their own — no manual
       browser refresh needed
     - saves write to the cache immediately (so the UI feels instant) and
       fire the request to the backend in the background

   ⚠️ ENDPOINT PATHS: /custom-fees, /staff-bonus, /staff-fines, /expenses,
   /staff-advances and /vouchers below follow the same convention as this
   file's existing /add-fine, /all-fines, /salary/pay routes on
   FinanceController — update ENDPOINTS if your backend differs.

   ⚠️ OWNERSHIP NOTE: class configs and the late-fee settings are edited on
   the Admin Settings page (settings.js), and the student roster is edited
   on the Student Management page, and staff records are edited on the
   Staff Management page — this file only reads them. STUDENTS_API_BASE,
   SETTINGS_API_BASE, and STAFF_API_BASE below are my best guess at those
   services' routes; point them at whatever those pages actually persist
   to, or these will read back empty until that's confirmed.

   localStorage is NEVER used as a source or cache for any of this data —
   including the staff roster, which used to be read via shared-data.js's
   localStorage-backed getGlobalData()/db.staff. That read (and the two
   dead write paths that used to piggyback on it — a legacy fee-collection
   handler and a superseded salary-payment function, neither of which was
   ever called from the UI) have been removed below in favor of
   _staffCache, fetched from the backend exactly like every other entity
   on this page.
   ============================================================================ */
const STUDENTS_API_BASE = "https://thesoftschool.com/api/students";
// PERFORMANCE FIX — the first load used to call STUDENTS_API_BASE, which
// returns full Student entities including the base64 photo/certData
// LONGTEXT columns. This page never renders a student photo in any of its
// lists, so those blobs were pure download cost sitting on the critical
// path of the page's first paint. The LIST endpoint returns every field
// this page reads, minus those two columns.
const STUDENTS_LIST_API_BASE = "https://thesoftschool.com/api/students/list";
const STUDENTS_SYNC_API_BASE = "https://thesoftschool.com/api/students/sync";
const SETTINGS_API_BASE = "https://thesoftschool.com/api/settings";
const STAFF_API_BASE    = "https://thesoftschool.com/api/staff";

const ENDPOINTS = {
    customFees:    '/custom-fees',
    staffBonus:    '/staff-bonus',
    staffFines:    '/staff-fines',
    expenses:      '/expenses',
    otherIncome:   '/other-income',
    staffAdvances: '/staff-advances',
    salaryRecords: '/salary/records',
    vouchers:      '/vouchers',
    voucherPrint:  '/voucher-print',
    voucherPrintReset: '/voucher-print-reset',
};

async function _backendGet(base, path) {
    const schoolId = getCurrentSchoolId();
    const sep = path.includes('?') ? '&' : '?';
    try {
        const res = await fetch(`${base}${path}${sep}schoolId=${encodeURIComponent(schoolId)}`);
        if (!res.ok) return null;
        const text = await res.text();
        return text ? JSON.parse(text) : null;
    } catch (e) {
        console.warn(`Realtime sync: GET ${base}${path} failed —`, e.message);
        return null;
    }
}

async function _backendSave(base, path, method, body) {
    const schoolId = getCurrentSchoolId();
    try {
        const res = await fetch(`${base}${path}`, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.assign({}, body, { schoolId }))
        });
        if (!res.ok) return null;
        const text = await res.text();
        return text ? JSON.parse(text) : null;
    } catch (e) {
        console.warn(`Realtime sync: ${method} ${base}${path} failed —`, e.message);
        return null;
    }
}

let _studentsCache = [];
let _classConfigsCache = [];
let _latefeeConfigCache = {};
let _customFeesCache = [];
let _staffBonusCache = [];
let _staffFinesCache = [];
let _expensesCache = [];
let _otherIncomeCache = [];
let _staffAdvancesCache = [];
// Authoritative salary payments from Finance.TYPE_SALARY. Staff records do
// not own salaryHistory, so paid/pending status must come from this cache.
let _salaryRecordsCache = [];
let _generatedVouchersCache = [];
// True once the vouchers list (which also holds the active fee-month marker)
// has been successfully fetched from the backend at least once.
let _generatedVouchersLoaded = false;
// BUGFIX — "refresh the page and Collected resets to 0 / Pending goes up
// by the same amount": updateFeeStatsHeader(), updateClassFeeStats(), and
// _computeRealtimePendingTotal() used to compute "Collected" by summing
// student.feePayments — an array that only ever gets written to LOCALLY
// (by saveSimpleStudentFeePayment) and is never actually persisted as a
// column on the backend Student record (payments live in the separate
// Finance table instead, one cumulative `paidAmount` per student+month,
// written by POST /pay). refreshStudentsCache() re-fetches students fresh
// from the backend on every page load, and since the backend's Student API
// has no feePayments field to return, every student's feePayments came
// back undefined — silently zeroing out "Collected" and, because Pending
// is computed as feeTotal − paidThisMonth, dumping the exact same amount
// into "Pending" instead. This cache holds the real, persisted per-student
// paidAmount/remainingBalance for the current month straight from the
// Finance ledger (GET /status-all/{monthKey}), so a refresh can never lose
// it — see getPaidThisMonthAuthoritative() below for how it's used.
let _studentFeeStatusCache = {}; // regNo -> { paidAmount, remainingBalance, paymentStatus }
let _studentFeeStatusMonthKey = null;
// In-memory mirror of the staff roster, keyed the same way the old
// localStorage-backed db.staff object was: { Teaching: [...], 'Non-Teaching': [...] }.
// Populated by refreshStaffCache(); read via getStaffCache(category) below.
// Never persisted to localStorage.
let _staffCache = { Teaching: [], 'Non-Teaching': [] };

// PERFORMANCE FIX — liveSyncTick() calls refreshStudentsCache() every 10
// seconds (LIVE_SYNC_INTERVAL_MS below) for as long as this page stays
// open, and it used to call plain GET /api/students every single time —
// re-pulling every student's photo/certData/hasSiblings LONGTEXT blobs on
// every poll even though those fields essentially never change between
// one 10-second tick and the next (see StudentSyncDTO on the backend for
// the full rationale). That ongoing re-fetch, not just the first page
// load, was the dominant cost on this page.
//
// Fix: fetch the full record (photo/certData/hasSiblings included) only
// ONCE — the first time this cache is populated. Every poll after that
// calls the lean GET /api/students/sync endpoint instead, and the result
// is merged into the existing cache rather than replacing it outright —
// preserving photo/certData/hasSiblings from the previous entry the same
// way feePayments is already preserved below, so a routine poll can never
// silently wipe them (the exact class of bug the feePayments fix below
// was written to prevent).
// "Edit Vouchers Together" (bulk-voucher.js) saves many students in one go. A poll that was
// already on its way when the save started (or that lands in the middle of it) carries the old
// rows, so its answer is dropped; the next poll brings the saved ones.
let _bulkVoucherSaving = false;
let _bulkVoucherEpoch = 0;

async function refreshStudentsCache() {
    const bulkEpoch = _bulkVoucherEpoch;
    const isFirstLoad = _studentsCache.length === 0;
    const data = isFirstLoad
        ? await _backendGet(STUDENTS_LIST_API_BASE, '')
        : await _backendGet(STUDENTS_SYNC_API_BASE, '');
    if (!Array.isArray(data)) return;
    if (_bulkVoucherSaving || bulkEpoch !== _bulkVoucherEpoch) return;

    // BUGFIX — "arrears/defaulters flicker: sometimes showing, sometimes not,
    // before-generation price differs from after-generation price":
    // liveSyncTick() calls this every 10 seconds (see LIVE_SYNC_INTERVAL_MS
    // below), and it used to blindly replace the ENTIRE _studentsCache with
    // the fresh backend list. But per the note above, the backend Student
    // API has no feePayments field to return — so every ~10 seconds, every
    // student's local payment history was silently wiped back to empty.
    // Anything reading student.feePayments directly — computeOutstandingArrears()
    // (the arrears roll-forward calc), the Fee Defaulters page's historical
    // per-month lookups, and the live fallback paidAmount calc in
    // getFeeRowFinance() — would then see "0 paid" for a moment, flip a
    // fully-paid student back to "defaulter"/"arrears owed", until the next
    // local payment write repopulated it — only for the NEXT poll to wipe it
    // again. This is also why the arrears amount shown right before clicking
    // "Generate Voucher" could differ from what got locked into the voucher:
    // if a poll landed in between and wiped feePayments, computeOutstandingArrears()
    // recomputed against an empty payment history at the exact moment
    // recordVoucherGeneration() ran, baking a wrong (inflated) figure
    // permanently into that month's snapshot.
    // Fix: carry each student's local feePayments forward across the
    // refresh instead of discarding it. The backend snapshot still wins for
    // every other field; only feePayments (which the backend doesn't own)
    // survives from the previous cache when the incoming record doesn't
    // have any.
    const existingPayments = new Map(
        _studentsCache.map(s => [String((s && (s.regNo || s.id)) || ''), s && s.feePayments])
    );
    // BUGFIX — "student details turn into blank/'Not Provided' a few
    // seconds after the page loads" — GET /api/students/sync (StudentSyncDTO)
    // only carries the fields this sync loop actually needs to refresh
    // (fees, discounts, arrears, voucher state, class/section). Every OTHER
    // field on Student — rollNo, gender, dob, studentBform, medicalIssues,
    // orphanStatus, previousSchool, previousClass, guardianRole,
    // guardianCnic, phone1, phone2, permanent/mailingAddress, graduation/
    // dropped info — still comes back as an explicit "field": null in the
    // JSON (Spring's default Jackson config serializes nulls rather than
    // omitting the key), so `s.photo`/`s.certData`/`s.hasSiblings` were not
    // the only casualties of a /sync poll — this was previously only
    // guarded for those three. Extending existingHeavyFields to the FULL
    // set of fields StudentSyncDTO omits (rather than growing this list by
    // hand every time a field gets added to Student) prevents this from
    // recurring: anything not explicitly in SYNC_OWNED_FIELDS below is
    // preserved from the previous cache entry on every poll after the first.
    const SYNC_OWNED_FIELDS = new Set([
        'regNo', 'status', 'fullName', 'studentClass', 'section', 'guardianName',
        'admissionDate', 'standardFee', 'admissionFee', 'tuitionDiscount',
        'transportDiscount', 'siblingDiscount', 'transportMode', 'transportType',
        'transportFee', 'netPayable', 'otherFeesData', 'isLifetime', 'discountExpiry',
        'arrears', 'voucherCustomFees', 'voucherCustomFeesMonth', 'voucherBulkDiscount',
        'voucherNote', 'siblingGroupId', 'isSibling', 'siblingOf'
    ]);
    const existingHeavyFields = new Map(
        _studentsCache.map(s => [String((s && (s.regNo || s.id)) || ''), s])
    );
    _studentsCache = data.map(s => {
        const key = String((s && (s.regNo || s.id)) || '');
        if (!isFirstLoad && existingHeavyFields.has(key)) {
            const previous = existingHeavyFields.get(key);
            Object.keys(previous || {}).forEach(field => {
                if (!SYNC_OWNED_FIELDS.has(field) && (s[field] === undefined || s[field] === null)) {
                    s[field] = previous[field];
                }
            });
        }
        if ((!Array.isArray(s.feePayments) || s.feePayments.length === 0) && existingPayments.has(key)) {
            const preserved = existingPayments.get(key);
            if (Array.isArray(preserved) && preserved.length > 0) s.feePayments = preserved;
        }
        return s;
    });

    // Fire-and-forget: pulls everyone's real base64 photo in the background,
    // once, without delaying the fast /list-based render above. See the
    // BUGFIX comment on financePhotoUrl()/loadFinancePhotosInBackground().
    loadFinancePhotosInBackground();
}
// PERFORMANCE FIX — refreshClassConfigsCache() and refreshLatefeeConfigCache()
// both read from the exact same backend endpoint (GET /api/settings/{schoolId})
// but each used to call _fetchSchoolSettings() independently. Since
// refreshAllFinanceCaches() below runs every cache refresher together via
// Promise.all — on every page load AND every 10-second live-sync tick — this
// silently fired two identical GET requests to the same URL every single
// time. _fetchSchoolSettingsOnce() below fetches it a single time per
// refreshAllFinanceCaches() call and both cache builders share that result.
let _settingsFetchPromise = null;
function _fetchSchoolSettingsOnce() {
    if (!_settingsFetchPromise) _settingsFetchPromise = _fetchSchoolSettings();
    return _settingsFetchPromise;
}
async function refreshClassConfigsCache() {
    // Real backend route (SchoolSettingsController): GET /api/settings/{schoolId}
    // — schoolId is a PATH param there, not a query param like the rest of
    // this file's _backendGet() helper appends it as, and the response is
    // the whole SchoolSettings object, not a bare array at /class-configs.
    // Its classes come back as {className, fee, fund, sections} (see
    // SchoolSettings.ClassFee) — mapped to {name, fee, fund, sections} here
    // since the rest of this file (renderClassCardGrid, getAllClassNames)
    // reads cls.name.
    const settings = await _fetchSchoolSettingsOnce();
    if (!settings) return;
    const classes = Array.isArray(settings.classes) ? settings.classes : [];
    _classConfigsCache = classes.map(c => ({
        name: c.className,
        fee: c.fee,
        fund: c.fund,
        sections: c.sections,
    }));
}
async function refreshLatefeeConfigCache() {
    // Same endpoint as refreshClassConfigsCache() above — GET /api/settings/{schoolId}
    // returns lateFeeEnabled/lateFeeDeadlineDay/lateFeeType/lateFeeAmount/lateFeeGrace,
    // mapped here to the enabled/deadlineDay/type/amount/grace shape getVoucherSettings() reads.
    const settings = await _fetchSchoolSettingsOnce();
    if (!settings) return;
    _latefeeConfigCache = {
        enabled: settings.lateFeeEnabled,
        deadlineDay: settings.lateFeeDeadlineDay,
        type: settings.lateFeeType,
        amount: settings.lateFeeAmount,
        grace: settings.lateFeeGrace,
        repeatEnabled: settings.lateFeeRepeatEnabled,
        intervalDays: settings.lateFeeIntervalDays,
        billingCutoffDay: settings.billingCutoffDay,
        voucherCopies: settings.voucherCopies,
        voucherPages: settings.voucherPages,
        voucherCopyNames: settings.voucherCopyNames,
        siblingCombinedPay: settings.siblingCombinedPay === true,
        admissionFieldConfig: settings.admissionFieldConfig,
        voucherStudentFields: settings.voucherStudentFields,
        voucherTwoPerPage: settings.voucherTwoPerPage === true,
        voucherPaper: settings.voucherPaper,
        receiptPaperStudent: settings.receiptPaperStudent,
        receiptPaperStaff: settings.receiptPaperStaff,
        schoolAddress: settings.schoolAddress,
        schoolPhone: settings.schoolPhone,
        voucherSortBy: settings.voucherSortBy,
        voucherSortClassWise: settings.voucherSortClassWise,
        voucherQrEnabled: settings.voucherQrEnabled === true,
        voucherQrImage: settings.voucherQrImage,
    };
}
async function _fetchSchoolSettings() {
    const schoolId = getCurrentSchoolId();
    try {
        const res = await fetch(`${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}`);
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        console.warn('Realtime sync: GET school settings failed —', e.message);
        return null;
    }
}
async function refreshCustomFeesCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.customFees);
    if (Array.isArray(data)) _customFeesCache = data;
}
async function refreshStaffBonusCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.staffBonus);
    if (Array.isArray(data)) _staffBonusCache = data;
}
async function refreshStaffFinesCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.staffFines);
    if (Array.isArray(data)) _staffFinesCache = data;
}
async function refreshExpensesCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.expenses);
    if (Array.isArray(data)) _expensesCache = data;
}
async function refreshOtherIncomeCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.otherIncome);
    if (Array.isArray(data)) _otherIncomeCache = data;
}
async function refreshStaffAdvancesCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.staffAdvances);
    if (Array.isArray(data)) _staffAdvancesCache = data;
}
async function refreshSalaryRecordsCache() {
    const data = await _backendGet(API_BASE, ENDPOINTS.salaryRecords);
    if (Array.isArray(data)) _salaryRecordsCache = data;
}
// BUGFIX — "generate a voucher, switch class, voucher shows Not Generated
// again": saveGeneratedVouchers() writes the new voucher into
// _generatedVouchersCache immediately (correct) and fires a background PUT
// /vouchers to persist it (fire-and-forget, not awaited). Meanwhile the
// live-sync timer polls GET /vouchers every 10s and used to overwrite
// _generatedVouchersCache with whatever it got back NO MATTER WHAT. If that
// GET happened to land before the PUT had finished committing — or, on the
// backend, in the gap between its delete-old-rows step and its re-insert
// step, since PUT /vouchers isn't atomic — it could come back with the
// voucher missing (or even an empty list), and that stale/partial response
// would silently replace the good local cache. Nothing re-rendered the fee
// table at that instant (live sync only re-renders a fixed set of other
// pages), so the corruption was invisible until the next renderFees() call
// — exactly what switching classes triggers — which is why the voucher
// appeared to "de-generate" only once you navigated away and back.
// Fix: track whether a voucher save is currently in flight and skip
// applying a poll's result while one is — the next poll (10s later, well
// after the save has landed) will pick up the correct, fully-committed list.
let _generatedVouchersSaveInFlight = 0;

async function refreshGeneratedVouchersCache() {
    if (_generatedVouchersSaveInFlight > 0) return; // don't clobber cache mid-save
    const bulkEpoch = _bulkVoucherEpoch;
    const data = await _backendGet(API_BASE, ENDPOINTS.vouchers);
    if (_bulkVoucherSaving || bulkEpoch !== _bulkVoucherEpoch) return;
    if (Array.isArray(data)) {
        _generatedVouchersCache = data;
        _generatedVouchersLoaded = true;
        ensureFeeMonthInitialized();
    }
}

// BUGFIX — "moved to next month and every voucher doubled, even for students
// who paid in full": student.feePayments is never persisted (payments live in
// the backend Finance ledger, one row per student+month), so after any page
// load it is empty. computeOutstandingArrears() only looked at that empty
// array, saw Rs. 0 paid against last month's bill, and rolled the FULL last
// bill into the new month as arrears (new fee + whole old bill = double).
// This keeps the real per-month ledger of each student's previous billed
// month so the arrears roll-forward can see what was actually paid.
let _priorMonthLedgerCache = {};      // monthKey -> { regNo -> ledger record }
let _priorMonthLedgerFetchedAt = {};  // monthKey -> ms timestamp of last fetch

async function refreshPriorMonthLedgerCache(currentMonthKey, force) {
    try {
        const latestByStudent = {};
        getGeneratedVouchers().forEach(r => {
            if (!r || !r.monthKey || r.monthKey >= currentMonthKey) return;
            const id = String(r.studentId);
            if (!latestByStudent[id] || r.monthKey > latestByStudent[id]) latestByStudent[id] = r.monthKey;
        });
        const months = Array.from(new Set(Object.values(latestByStudent)));
        const now = Date.now();
        await Promise.all(months.map(async mk => {
            if (!force && _priorMonthLedgerCache[mk] && (now - (_priorMonthLedgerFetchedAt[mk] || 0)) < 30000) return;
            const data = await _backendGet(API_BASE, `/status-all/${encodeURIComponent(mk)}`);
            if (!Array.isArray(data)) return;
            const m = {};
            data.forEach(rec => { if (rec && rec.regNo) m[rec.regNo] = rec; });
            _priorMonthLedgerCache[mk] = m;
            _priorMonthLedgerFetchedAt[mk] = Date.now();
        }));
    } catch (e) { /* best effort — arrears falls back to local payments */ }
}

let _feeStatusAskedSeq = 0;
let _feeStatusAppliedSeq = 0;
async function refreshStudentFeeStatusCache() {
    const monthKey = getCurrentFeeMonthKey();
    // Answers can arrive out of order: a background poll sent just BEFORE a payment may
    // be answered AFTER the refresh that follows it. Never let the older one win.
    const seq = ++_feeStatusAskedSeq;
    const data = await _backendGet(API_BASE, `/status-all/${encodeURIComponent(monthKey)}`);
    if (Array.isArray(data) && seq > _feeStatusAppliedSeq) {
        _feeStatusAppliedSeq = seq;
        const map = {};
        data.forEach(rec => {
            if (rec && rec.regNo) map[rec.regNo] = rec;
        });
        _studentFeeStatusCache = map;
        _studentFeeStatusMonthKey = monthKey;
    }
    // FEATURE — "Fine Waived Off": late-fine waivers live on the backend too.
    await Promise.all([refreshLateFineWaiverCache(monthKey), refreshFeeAdvanceCache()]);
    await refreshPriorMonthLedgerCache(monthKey, false);
}

/* ============================================================================
   ADVANCE FEES
   ----------------------------------------------------------------------------
   Money paid beyond the current bill is kept on the server as the student's
   advance (FinanceController section 4b). When a voucher is generated the
   server pays it from the advance by itself; this page only shows the balance
   and works out how many months it lasts. The advance is NOT part of
   "Collected" until a month uses it, so no rupee is ever counted twice.
   ============================================================================ */
let _feeAdvanceCache = {};          // regNo -> { regNo, balance, deposited, entries: [...] }
let _feeAdvanceSupported = false;   // true once the server has answered /fee-advances
let _feeAdvanceAskedSeq = 0, _feeAdvanceAppliedSeq = 0;

async function refreshFeeAdvanceCache() {
    const seq = ++_feeAdvanceAskedSeq;   // an older, slower answer must not win
    const data = await _backendGet(API_BASE, '/fee-advances');
    if (!Array.isArray(data) || seq < _feeAdvanceAppliedSeq) return;
    _feeAdvanceAppliedSeq = seq;
    const map = {};
    data.forEach(a => { if (a && a.regNo) map[String(a.regNo)] = a; });
    _feeAdvanceCache = map;
    _feeAdvanceSupported = true;
}

function _advanceRecord(student) {
    return _feeAdvanceCache[String((student && (student.regNo || student.id)) || '')] || null;
}

function getFeeAdvanceBalance(student) {
    const rec = _advanceRecord(student);
    const b = rec ? Number(rec.balance) || 0 : 0;
    return b >= 0.5 ? b : 0;
}

/** How much of this month's bill was paid from the advance. */
function getAdvanceUsedInMonth(student, monthKey) {
    const rec = _advanceRecord(student);
    if (!rec || !Array.isArray(rec.entries)) return 0;
    const used = rec.entries
        .filter(e => e.monthKey === monthKey && e.kind !== 'Deposit')
        .reduce((t, e) => t - (Number(e.amount) || 0), 0);
    return used > 0.01 ? used : 0;
}

/** The student's normal bill for a coming month: fees less profile discounts, no arrears or fines. */
function getRegularMonthlyFee(s) {
    const n = v => Number(v) || 0;
    return Math.max(0, n(s.standardFee) + n(s.transportFee) + n(s.otherFee)
        - n(s.tuitionDiscount) - n(s.transportDiscount) - n(s.siblingDiscount));
}

/** How far `balance` reaches: { fee, months, extra, from, to }. Counting starts at the first
 *  month that has no voucher yet, and old arrears that would go on it are taken off first. */
function getAdvanceCoverage(student, balance) {
    const fee = getRegularMonthlyFee(student);
    const generated = isVoucherGenerated(student.regNo || student.id);
    const arrears = generated ? 0 : Math.max(0, computeOutstandingArrears(student));
    const usable = Math.max(0, balance - arrears);
    const months = fee > 0 ? Math.floor(usable / fee + 0.0001) : 0;
    const extra = fee > 0 ? Math.max(0, usable - months * fee) : usable;
    const start = _monthKeyToIndex(getCurrentFeeMonthKey()) + (generated ? 1 : 0);
    const label = idx => feeMonthDisplayLabel(_indexToMonthKey(idx), 'en-US', 'short');
    return { fee, months, arrears, extra: extra >= 0.5 ? extra : 0, from: label(start), to: label(start + Math.max(0, months - 1)) };
}

/** "4 months (Jan 2027 – Apr 2027) + Rs. 500" */
function describeAdvanceCoverage(c) {
    const rs = n => 'Rs. ' + (Math.round(n * 100) / 100).toLocaleString();
    if (!(c.fee > 0)) return 'no monthly fee is set for this student';
    if (c.months === 0) return c.arrears > 0
        ? `part of the ${c.from} voucher (it includes old dues of ${rs(c.arrears)})`
        : `part of ${c.from} (monthly fee ${rs(c.fee)})`;
    return `${c.months} month${c.months === 1 ? '' : 's'} (${c.months === 1 ? c.from : `${c.from} – ${c.to}`})`
        + (c.extra ? ` + ${rs(c.extra)}` : '')
        + (c.arrears > 0 ? `, after old dues of ${rs(c.arrears)}` : '');
}

/** An advance is money the school owes the student, so it is shown in minus. */
function _advanceMoney(n) { return n > 0 ? `-Rs. ${(Math.round(n * 100) / 100).toLocaleString()}` : 'Rs. 0'; }

/** Fee table line under Pending: the balance in minus and the months left. */
function _advanceLineHtml(student) {
    const balance = getFeeAdvanceBalance(student);
    const used = getAdvanceUsedInMonth(student, getCurrentFeeMonthKey());
    if (!balance) {
        return used ? `<span class="fee-advance-over" title="This month used the last of the advance">Advance finished</span>` : '';
    }
    const c = getAdvanceCoverage(student, balance);
    const left = c.months > 0 ? `${c.months} month${c.months === 1 ? '' : 's'} left` : 'less than 1 month left';
    return `<span class="fee-advance-line" title="${escapeHtml('Covers ' + describeAdvanceCoverage(c))}">
                <b>Advance: ${_advanceMoney(balance)}</b> · ${left}</span>`;
}

/** Totals line under the stat cards: what is being held, and why it is not in Collected. */
function _renderAdvanceHeldNote(anchorId, noteId, students) {
    const row = document.getElementById(anchorId);
    const card = row && row.closest('.fee-stat-card');
    if (!card || !card.parentElement) return;
    let note = document.getElementById(noteId);
    const held = students.map(getFeeAdvanceBalance).filter(b => b > 0);
    if (!held.length) { if (note) note.remove(); return; }
    if (!note) {
        note = document.createElement('div');
        note.id = noteId;
        note.className = 'fee-advance-held';
        card.parentElement.insertAdjacentElement('afterend', note);
    }
    note.innerHTML = `<i class="fas fa-piggy-bank"></i> <span>Advance fees held: <b>Rs. ${held.reduce((a, b) => a + b, 0).toLocaleString()}</b>
        from ${held.length} student${held.length === 1 ? '' : 's'}. Each month's part is added to Collected when its voucher is generated.</span>`;
}

/** After the server saved a new voucher: if the advance paid it, show that as soon as possible.
 *  Many vouchers can finish together, so the refresh is grouped. */
let _advanceAutoPaid = 0;
let _advanceAutoPaidTimer = null;
function _onVoucherSavedOnServer(hadAdvance, rec) {
    if (!hadAdvance || !rec) return;
    if ((Number(rec.paidAmount) || 0) > 0) _advanceAutoPaid++;
    clearTimeout(_advanceAutoPaidTimer);
    _advanceAutoPaidTimer = setTimeout(async () => {
        const n = _advanceAutoPaid;
        _advanceAutoPaid = 0;
        await refreshStudentFeeStatusCache();
        await refreshOpenFeeRows();
        updateFeeStatsHeader();
        if (n > 0) showFinanceToast(`${n} voucher${n === 1 ? ' was' : 's were'} paid from advance fees.`, 'success');
    }, 500);
}

/**
 * Authoritative "how much has this student paid this month" — prefers the
 * persisted backend Finance ledger (survives refresh) and only falls back
 * to the local feePayments array when no backend record exists yet for
 * this student+month (e.g. a payment just made this instant, before the
 * next cache refresh has run).
 */
function getPaidThisMonthAuthoritative(student, monthKey) {
    const studentId = student.regNo || student.id;
    if (_studentFeeStatusMonthKey === monthKey) {
        const rec = _studentFeeStatusCache[studentId];
        if (rec) return Number(rec.paidAmount) || 0;
    }
    const payments = Array.isArray(student.feePayments) ? student.feePayments : [];
    return payments
        .filter(p => p.monthKey === monthKey)
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

/** What is still owed on a bill. Less than half a rupee (decimals in a fee, percentage
 *  discounts, float noise) cannot be collected and shows as "Rs. 0", so it counts as paid.
 *  Every Paid / Partial / Pending decision for student fees goes through here. */
function feeRemaining(billed, settled) {
    const left = (Number(billed) || 0) - (Number(settled) || 0);
    return left < 0.5 ? 0 : Math.round(left * 100) / 100;
}

function feeStatusFor(remaining, settled) {
    return remaining <= 0 ? 'Paid' : (settled > 0 ? 'Partial' : 'Pending');
}

/** On-the-spot discount given in Pay Bill, read from a ledger row. The server adds it to
 *  totalDiscountApplied, NOT to paidAmount, so it is whatever that total has grown by since
 *  the voucher (whose snapshot holds the discount it was issued with). Only for a saved row
 *  that has had a payment; 0 when the voucher has no discount snapshot to compare with. */
function _spotDiscountFromLedger(rec, studentId, monthKey) {
    if (!rec || rec.id == null || !(rec.lastTransactionDate || rec.payDate)) return 0;
    const voucher = getVoucherRecord(studentId, monthKey);
    const issued = voucher && voucher.snapshot ? voucher.snapshot.totalDiscounts : null;
    if (issued == null || rec.totalDiscountApplied == null) return 0;
    const extra = (Number(rec.totalDiscountApplied) || 0) - (Number(issued) || 0);
    return extra > 0.01 ? extra : 0;
}

function getSpotDiscountThisMonth(student, monthKey) {
    const studentId = student.regNo || student.id;
    const rec = _studentFeeStatusMonthKey === monthKey ? _studentFeeStatusCache[studentId] : null;
    // Without a ledger row, getPaidThisMonthAuthoritative() uses the local payment list,
    // which already contains the discounts.
    return rec ? _spotDiscountFromLedger(rec, studentId, monthKey) : 0;
}

/** Cash + on-the-spot discount: how much of the bill is settled. For "Collected" (cash only)
 *  use getPaidThisMonthAuthoritative(). */
function getSettledThisMonth(student, monthKey) {
    return getPaidThisMonthAuthoritative(student, monthKey) + getSpotDiscountThisMonth(student, monthKey);
}

function staffText(value) {
    if (Array.isArray(value)) return value.filter(Boolean).map(String).join(', ');
    return value == null ? '' : String(value);
}

function monthKeyFromDateValue(value) {
    if (value == null || value === '') return '';
    if (typeof value === 'object') {
        value = value.monthKey || value.date || value.value || '';
    }
    const text = String(value).trim();
    const direct = text.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
    if (direct) return `${direct[1]}-${String(Number(direct[2])).padStart(2, '0')}`;

    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
}

function getStaffJoiningMonthValue(source) {
    return source.joiningMonthKey ||
        source.employmentMonthKey ||
        source.joiningDate ||
        source.joining_date ||
        source.dateOfJoining ||
        source.date_of_joining ||
        source.joinDate ||
        source.join_date ||
        source.employmentStartDate ||
        source.employment_start_date ||
        source.hireDate ||
        source.hire_date ||
        source.createdAt ||
        source.created_at ||
        '';
}

/**
 * The Staff API has existed with a few field names over the lifetime of the
 * app (staffId/id, fullName/name, staffCategory/category, etc.). Keep that
 * variation at the API boundary so the finance page always works with one
 * predictable shape.
 */
function normalizeStaffCategory(staff, categoryHint) {
    if (categoryHint) {
        return /non[\s-]*teach|nonteach/i.test(staffText(categoryHint))
            ? 'Non-Teaching'
            : 'Teaching';
    }

    if (staff && (staff.isTeaching === true || staff.teaching === true)) return 'Teaching';
    if (staff && (staff.isTeaching === false || staff.teaching === false)) return 'Non-Teaching';

    const raw = staff && (
        staff.category ||
        staff.staffCategory ||
        staff.staffType ||
        staff.employeeType ||
        staff.type ||
        staff.role ||
        staff.designation
    );
    const value = staffText(raw).toLowerCase().replace(/[_-]/g, ' ');

    if (/non\s*teaching|support staff|admin staff|office staff|worker|clerk|driver|security|peon|librarian|accountant/.test(value)) {
        return 'Non-Teaching';
    }
    return 'Teaching';
}

function normalizeStaffMember(staff, categoryHint) {
    const source = (staff && typeof staff === 'object') ? staff : {};
    const firstName = source.firstName || source.first_name || '';
    const lastName = source.lastName || source.last_name || '';
    // The backend salary endpoint looks up Staff by `staffId`, not by the
    // database primary-key `id`. Prefer the business/staff identifier when
    // both values are present; otherwise the salary request can reach the
    // server successfully but always return "Staff not found".
    const staffId = source.staffId ?? source.staff_id ?? source.employeeId
        ?? source.employee_id ?? source.staffCode ?? source.staff_code ?? source.code;
    const id = staffId ?? source.id;
    const name = source.name ?? source.fullName ?? source.full_name ?? source.staffName
        ?? [firstName, lastName].filter(Boolean).join(' ');
    const category = normalizeStaffCategory(source, categoryHint);

    return {
        ...source,
        id: staffText(id),
        staffId: staffText(id),
        name: staffText(name) || 'Unnamed staff member',
        category,
        joiningMonthKey: monthKeyFromDateValue(getStaffJoiningMonthValue(source)),
        subjects: staffText(source.subjects ?? source.subject ?? source.teachingSubject),
        classes: staffText(source.classes ?? source.className ?? source.assignedClasses),
        job: staffText(source.job ?? source.jobRole ?? source.designation ?? source.position ?? source.role),
    };
}

function extractStaffList(data) {
    if (Array.isArray(data)) return data.map(s => normalizeStaffMember(s));
    if (!data || typeof data !== 'object') return [];

    const listKeys = ['staff', 'employees', 'members', 'content', 'items', 'data'];
    for (const key of listKeys) {
        if (Array.isArray(data[key])) return data[key].map(s => normalizeStaffMember(s));
    }

    // Also accept grouped responses with case/spacing differences such as
    // { teaching: [...], nonTeaching: [...] }.
    const result = [];
    Object.entries(data).forEach(([key, value]) => {
        if (!Array.isArray(value)) return;
        const isCategoryKey = /teach|faculty|non[\s_-]*teach|support|admin/i.test(key);
        value.forEach(s => result.push(normalizeStaffMember(s, isCategoryKey ? key : undefined)));
    });
    return result;
}

/**
 * Pull the school's staff roster (Teaching + Non-Teaching) from the
 * backend. Accepts flat, nested, or grouped responses and normalizes all
 * supported staff field names into the shape used by this page.
 */
async function refreshStaffCache() {
    const data = await _backendGet(STAFF_API_BASE, '');
    if (!data) return;

    const staff = extractStaffList(data);
    const grouped = { Teaching: [], 'Non-Teaching': [] };
    // FEATURE — deactivated (archived) staff disappear from Fees & Finance.
    // Manage Staff's "Deactivate" sets archived = true on the Staff row and
    // GET /api/staff still returns those rows (the Archive Center needs
    // them). Finance must only ever work with the ACTIVE roster, so archived
    // staff are kept out of _staffCache entirely: they vanish from the
    // Teaching / Non-Teaching salary pages, salary records, bonus tables and
    // fine/advance pickers, and — because every payable/pending salary
    // figure is built from this roster — their pending salary is no longer
    // counted. Their ids are remembered in _archivedStaffIds so any log
    // rows (fines/bonuses/advances) that still reference them can be hidden
    // too. Reactivating the staff member brings everything back, because
    // nothing is deleted from the backend.
    _archivedStaffIds = new Set();
    staff.forEach(s => {
        if (isStaffArchivedRecord(s)) { _archivedStaffIds.add(String(s.id)); return; }
        grouped[s.category].push(s);
    });
    _staffCache = grouped;
}
/** Ids of deactivated staff from the last roster fetch (see refreshStaffCache). */
let _archivedStaffIds = new Set();
function isStaffArchivedRecord(s) {
    return !!s && (s.archived === true || s.archived === 'true' || s.archived === 1);
}
/** True when a fine/bonus/advance row belongs to a deactivated staff member. */
function isArchivedStaffLogRow(r) {
    if (!r || _archivedStaffIds.size === 0) return false;
    return _archivedStaffIds.has(String(r.staffId ?? r.id ?? ''));
}
/** Read staff for a category straight from the in-memory backend mirror. */
function getStaffCache(category) {
    return (_staffCache && Array.isArray(_staffCache[category])) ? _staffCache[category] : [];
}
/**
 * Persist a per-staff deduction override (security / feeDeducted) to the
 * backend and update the in-memory cache immediately so the salary panel
 * reflects it without waiting for the next poll. Used by the console-only
 * EduFlowFinance.setStaffSecurity()/setStaffFeeDeducted() API below.
 */
async function _saveStaffDeductionToBackend(staffId, field, value) {
    return _backendSave(STAFF_API_BASE, `/${encodeURIComponent(staffId)}/deductions`, 'PUT', { [field]: value });
}

async function refreshAllFinanceCaches() {
    // Reset the shared settings fetch so this poll gets a fresh copy (not a
    // stale one held over from the previous poll 10s ago), but every cache
    // builder *within this single poll* still only triggers one network call.
    _settingsFetchPromise = null;
    // The active fee month lives inside the vouchers list, so the fee-status
    // fetch (which asks the backend for "this month") has to wait for it —
    // otherwise it would ask for the calendar month before the stored month
    // has arrived.
    const vouchersLoaded = refreshGeneratedVouchersCache();
    await Promise.all([
        refreshStudentsCache(),
        refreshClassConfigsCache(),
        refreshLatefeeConfigCache(),
        refreshCustomFeesCache(),
        refreshStaffBonusCache(),
        refreshStaffFinesCache(),
        refreshExpensesCache(),
        refreshOtherIncomeCache(),
        refreshStaffAdvancesCache(),
        refreshSalaryRecordsCache(),
        vouchersLoaded,
        vouchersLoaded.then(() => refreshStudentFeeStatusCache()),
        refreshStaffCache(),
    ]);
}

/**
 * PERFORMANCE FIX — "Manage Finance takes 20 seconds, and the classes are
 * slow to appear, and then the students are slow to appear."
 *
 * The page used to `await refreshAllFinanceCaches()` — a Promise.all of 12
 * requests — before calling renderClassCardGrid(). Promise.all only settles
 * once the SLOWEST of the 12 finishes, and one of those 12 is the full
 * student roster fetch. So the class cards were never actually slow: they
 * had all their data within a few hundred milliseconds and then sat there
 * invisible, waiting for a multi-megabyte student download to land.
 *
 * This splits the load into two phases:
 *   Phase 1 (awaited) — only what renderClassCardGrid() needs to draw the
 *     class cards at all: the class configs and the late-fee config. Two
 *     small requests, so the page has visible content almost immediately.
 *   Phase 2 (NOT awaited) — everything else, including the student roster.
 *     When it lands, the view re-renders itself with the real numbers.
 *
 * Nothing is fetched that wasn't fetched before and nothing is skipped —
 * the only change is that the first paint no longer waits on the last byte.
 */
async function refreshFinanceCachesPhase1() {
    _settingsFetchPromise = null;
    await Promise.all([
        refreshClassConfigsCache(),
        refreshLatefeeConfigCache(),
        refreshSessionCache(),
    ]);
}

async function refreshFinanceCachesPhase2() {
    // See refreshAllFinanceCaches(): fee-status must wait for the vouchers
    // list because the active fee month is stored in it.
    const vouchersLoaded = refreshGeneratedVouchersCache();
    await Promise.all([
        refreshStudentsCache(),
        refreshCustomFeesCache(),
        refreshStaffBonusCache(),
        refreshStaffFinesCache(),
        refreshExpensesCache(),
        refreshOtherIncomeCache(),
        refreshStaffAdvancesCache(),
        refreshSalaryRecordsCache(),
        vouchersLoaded,
        vouchersLoaded.then(() => refreshStudentFeeStatusCache()),
        refreshStaffCache(),
    ]);
}

/* ============================================================================
   LIVE SYNC — polls the backend and re-renders whatever's on screen, so
   records added/edited from another device, another tab, or by another
   admin appear automatically. Only wired up for read-only list/summary
   views (never a mid-fill form), so nobody's in-progress entry gets reset.
   Pauses while the browser tab is hidden and catches up the moment it's
   shown again.
   ============================================================================ */
const LIVE_SYNC_INTERVAL_MS = 10000;
let _liveSyncTimer = null;

function refreshCurrentFinanceView() {
    const SAFE_LIVE_PAGES = {
        'page-main':              renderClassCardGrid,
        'page-fine-records':      initFineRecordsHub,
        'page-view-expenses':     () => renderExpensesTable('expense'),
        'page-view-income':       () => renderExpensesTable('income'),
        'page-salary-teaching':   renderTeachingSalaries,
        'page-salary-non-teaching': renderNonTeachingSalaries,
        'page-salary-records':    renderSalaryRecordsTable,
    };
    Object.keys(SAFE_LIVE_PAGES).forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('d-none')) SAFE_LIVE_PAGES[id]();
    });
    refreshOpenFeeRows();
}

async function liveSyncTick() {
    // Sessions are polled too, so "Make as current" on the Sessions page
    // (another tab / device) shows up here without a reload.
    await Promise.all([refreshAllFinanceCaches(), refreshSessionCache()]);
    refreshCurrentFinanceView();
}

function startLiveSync() {
    stopLiveSync();
    _liveSyncTimer = setInterval(liveSyncTick, LIVE_SYNC_INTERVAL_MS);
}
function stopLiveSync() {
    if (_liveSyncTimer) clearInterval(_liveSyncTimer);
    _liveSyncTimer = null;
}
document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopLiveSync(); }
    else { liveSyncTick(); startLiveSync(); }
});

document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    initSidebar();
    initDate();

    // PHASE 1 — just enough to paint the class cards (see
    // refreshFinanceCachesPhase1 for why this is split). Two small
    // requests instead of twelve, one of which used to be the whole
    // student roster.
    await refreshFinanceCachesPhase1();
    renderClassCardGrid();
    initLedgerScrollEffect();

    // PHASE 2 — everything else loads in the background. Deliberately NOT
    // awaited: the page is already usable, and re-rendering when the data
    // lands fills in the real figures without ever showing a blank screen.
    refreshFinanceCachesPhase2().then(() => {
        renderClassCardGrid();
        refreshCurrentFinanceView();
        startLiveSync();
    });
});

/* ============================================
   LEDGER TABLE HEADER SCROLL EFFECT
   (Full Student Fines Record page)
   ============================================ */
function initLedgerScrollEffect() {
    const container = document.querySelector('.ledger-container');
    if (!container || container.dataset.scrollBound === 'true') return;
    container.dataset.scrollBound = 'true';

    container.addEventListener('scroll', () => {
        if (container.scrollTop > 0) {
            container.classList.add('is-scrolled');
        } else {
            container.classList.remove('is-scrolled');
        }
    });
}

/* ============================================
   THEME TOGGLE
   ------------------------------------------------------------------------
   'eduflow-theme' ('light' | 'dark') is the ONLY thing this app ever
   stores in localStorage. Every other record on this page — students,
   class configs, staff, fees, fines, bonuses, expenses, advances,
   vouchers — lives in the backend database and is held in memory (the
   _xCache variables in the REALTIME BACKEND DATA LAYER above) between
   requests. See that block's header comment for the full rationale.
   ============================================ */
function initTheme() {
    const root = document.documentElement;
    const readTheme = () => {
        let stored = null;
        try { stored = localStorage.getItem('eduflow-theme'); } catch (e) {}
        return stored === 'light' ? 'light' : 'dark';
    };
    // No toggle on this page: the theme is chosen in Settings > Appearance.
    root.setAttribute('data-theme', readTheme());
    // Follow changes made in Settings while this page is open in another tab.
    window.addEventListener('storage', (e) => {
        if (e.key === 'eduflow-theme') root.setAttribute('data-theme', readTheme());
    });
}

/* ============================================
   SIDEBAR TOGGLE
   ============================================ */
function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const openBtn = document.getElementById('open-sidebar');
    const closeBtn = document.getElementById('close-sidebar');

    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);

    openBtn.addEventListener('click', () => {
        sidebar.classList.add('active');
        overlay.classList.add('active');
    });

    closeBtn.addEventListener('click', closeSidebar);
    overlay.addEventListener('click', closeSidebar);

    function closeSidebar() {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    }
}

/* ============================================
   HEADER DATE
   ============================================ */
function initDate() {
    const dateEl = document.getElementById('header-date');
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

/* ============================================
   MODALS
   ============================================ */
function openModal(id) { document.getElementById(id).classList.remove('d-none'); }
function closeModal(id) { document.getElementById(id).classList.add('d-none'); }

/* ============================================
   SUB-PAGE NAVIGATION
   ============================================ */
const ALL_PAGES = [
    'page-main',
    'page-student-fees',
    'page-student-fine',
    'page-fine-records',
    'page-other-money',
    'page-income-hub',
    'page-view-income',
    'page-expense-hub',
    'page-add-expense',
    'page-view-expenses',
    // Salary pages
    'page-salary-hub',
    'page-salary-teaching',
    'page-salary-non-teaching',
    'page-salary-records',
    'page-custom-fee',
    'page-custom-fee-generate',
    'page-custom-fee-records',
    'page-fee-defaulter'
];

function showPage(pageId) {
    ALL_PAGES.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('d-none');
    });
    const target = document.getElementById(pageId);
    if (target) target.classList.remove('d-none');

    if (pageId === 'page-student-fees') { renderClassCardGrid(); if (typeof backToClassSelection === 'function') backToClassSelection(); }
    if (pageId === 'page-student-fine') initFinesHub();
    if (pageId === 'page-fine-records') initFineRecordsHub();
    if (pageId === 'page-view-expenses') renderExpensesTable('expense');
    if (pageId === 'page-view-income') renderExpensesTable('income');
    if (pageId === 'page-salary-teaching') initTeachingSalaryPage();
    if (pageId === 'page-salary-non-teaching') initNonTeachingSalaryPage();
    if (pageId === 'page-salary-records') initSalaryRecordsPage();
    if (pageId === 'page-expense-hub') initExpenseHub('expense');
    if (pageId === 'page-income-hub') initExpenseHub('income');
    if (pageId === 'page-add-expense') setExpenseDateInput('exp-date');
    if (pageId === 'page-custom-fee')          initCfWorkspace();
    if (pageId === 'page-custom-fee-generate') initCustomFeeGeneratePage();
    if (pageId === 'page-custom-fee-records')  _onShowCustomFeeRecords();
    if (pageId === 'page-fee-defaulter')       initFeeDefaulterPage();
}

/* ============================================
   COLLECT FEE
   ------------------------------------------------------------------------
   NOTE: this legacy handler (handleFeeSubmit) was never wired to any form
   in the UI and wrote only to the dead, never-read db.finances.fees
   object in localStorage — removed. Real fee collection on this page goes
   through the backend-driven Student Fees flow elsewhere in this file.
   ============================================ */

/* ============================================
   STUDENT FINES  (real DB + search)
   ============================================ */
/**
 * Finance must operate on the live roster only.  Student Management keeps
 * archived rows in the same API response so its Archive Center can display
 * them, but archived students must never appear in finance selectors, fee
 * tables, totals, voucher generation, or custom-fee searches.
 *
 * Keep the full response in _studentsCache for sync/persistence purposes and
 * expose only billable students to the rest of this finance page.
 */
function getRealStudents() {
    return _studentsCache.filter(isStudentBillable);
}

/**
 * Same roster as _studentsCache, but explicitly named for use in money
 * totals (Collected / Generated / Pending on the Fee & Finance header and
 * per-class stat cards, and anywhere else summing already-recorded
 * finance data). Unlike getRealStudents() above — which intentionally
 * excludes archived/dropped students for anything ACTIONABLE (fee tables,
 * voucher generation, selectors) — money that has already been billed or
 * collected this month is a historical fact and must not disappear just
 * because a student was deleted partway through the month. See the
 * matching backend fix on FinanceController's /status-all, /all-fines and
 * /fine-details, which likewise stopped filtering finance rows by the
 * linked student's current status.
 */
function getAllStudentsForFinanceTotals() {
    return _studentsCache;
}

/**
 * The fee-voucher billing month, spelled out for display (e.g. "September
 * 2026"). Unlike `new Date().toLocaleDateString(...)`, this is derived
 * from getCurrentFeeMonthKey() — so the label shown next to the
 * Collected/Pending/Generated figures (and on printed vouchers) always
 * matches the stored billing month those figures belong to, whatever the
 * calendar date is.
 */
function getCurrentFeeMonthLabel() {
    return feeMonthDisplayLabel(getCurrentFeeMonthKey());
}
// Students are owned by the Student Management page, but this file does
// edit them in a few places (marking fees paid, applying discounts, etc.),
// so any such edit updates the cache immediately and pushes it to the
// backend in the background. ⚠️ Uses STUDENTS_API_BASE — see the ownership
// note in the REALTIME BACKEND DATA LAYER section above.
/**
 * PERFORMANCE FIX + BUGFIX — this used to end with:
 *     _backendSave(STUDENTS_API_BASE, '', 'PUT', { items: _studentsCache });
 * i.e. every time anyone marked a fee paid, applied a discount or edited a
 * voucher note, the browser re-uploaded EVERY student in the school —
 * base64 photos and all — from Asia to a server in Europe. Home
 * connections upload far slower than they download, so this was often the
 * single slowest action on the page.
 *
 * On the server side it was worse: StudentController#bulkSaveStudents runs
 * findByRegNoAndSchoolId + a plan/feature check (which itself loads the
 * School and its Plan) + a save for EACH item, so a 300-student roster
 * meant roughly 1,200 queries and 300 updates for what was usually a
 * one-student change — and it then returned the entire roster, photos
 * included, back down the wire.
 *
 * It was also silently broken past a certain size: SchoolAuthFilter
 * rejects any request body over MAX_INSPECTED_BODY_BYTES (16MB) with a
 * 413, and _backendSave only console.warn()s on failure — so for a school
 * with enough photos on file, finance edits simply stopped saving with no
 * error shown to anyone.
 *
 * Fix: send only the students this call actually changed. Everything about
 * the local cache merge below is unchanged; only the payload shrinks, from
 * the whole roster to (typically) one row.
 */
function saveStudentsCache(students) {
    // Most finance edits start from getRealStudents(), which intentionally
    // excludes archived rows. Merge those edits back into the complete cache
    // instead of replacing the cache with only active students.
    const keyOf = s => String(s && (s.regNo || s.id) || '');
    const incoming = Array.isArray(students) ? students : [];
    const updates = new Map(incoming
        .map(s => [keyOf(s), s])
        .filter(([key]) => key));

    _studentsCache = _studentsCache.map(existing =>
        updates.get(keyOf(existing)) || existing
    );

    const cachedKeys = new Set(_studentsCache.map(keyOf));
    incoming.forEach(student => {
        const key = keyOf(student);
        if (key && !cachedKeys.has(key)) {
            _studentsCache.push(student);
            cachedKeys.add(key);
        }
    });

    // Only the rows that were actually passed in get pushed to the backend.
    // Strip photo/certData before sending: this page never edits them, and
    // StudentController#copyUpdatableFields deliberately ignores a blank
    // photo/certData precisely so an update that omits them cannot erase
    // the copy already on file. Sending them back would only add megabytes
    // to the upload for no effect.
    const changed = incoming
        .filter(s => keyOf(s))
        .map(s => {
            const copy = Object.assign({}, s);
            delete copy.photo;
            delete copy.certData;
            delete copy.feePayments;   // frontend-only field, backend has no column for it
            return copy;
        });

    if (changed.length === 0) return;

    _backendSave(STUDENTS_API_BASE, '', 'PUT', { items: changed });
}

/* ============================================
   FINES HUB — left switch (Students / Staff)
   ============================================ */
let fineTargetTab = 'student';

function initFinesHub() {
    setFineTargetTab(fineTargetTab || 'student');
    populateFineClassDropdown();
}

function setFineTargetTab(tab) {
    fineTargetTab = tab;
    const isStudent = tab === 'student';
    document.getElementById('fine-tab-student').classList.toggle('active', isStudent);
    document.getElementById('fine-tab-staff').classList.toggle('active', !isStudent);
    document.getElementById('fine-panel-student').classList.toggle('d-none', !isStudent);
    document.getElementById('fine-panel-staff').classList.toggle('d-none', isStudent);
    if (isStudent) {
        resetStudentFineForm();
    } else {
        resetStaffFineForm();
    }
}

function resetStudentFineForm() {
    sfSelectedRegNo = null;
    sfSelectedId = null;
    fineStudentOptions = [];
    populateFineClassDropdown();
    const secSel = document.getElementById('sf-section-select');
    const stuInput = document.getElementById('sf-student-select');
    if (secSel) { secSel.innerHTML = '<option value="">-- Select Section --</option>'; secSel.disabled = true; }
    if (stuInput) { stuInput.value = ''; stuInput.placeholder = '-- Select Student --'; stuInput.disabled = true; }
    closeFineStudentOptions();
    const info = document.getElementById('sf-selected-student-info');
    if (info) { info.classList.add('d-none'); info.innerHTML = ''; }
    const amt = document.getElementById('student-fine-amount'); if (amt) amt.value = '';
    const desc = document.getElementById('student-fine-desc'); if (desc) desc.value = '';
}

function resetStaffFineForm() {
    const amt = document.getElementById('staff-fine-amount'); if (amt) amt.value = '';
    const desc = document.getElementById('staff-fine-desc'); if (desc) desc.value = '';
    selectStaffCategory('Teaching');
}

/* ---- Cascading Class -> Section -> Student (Student is a searchable combobox) ---- */
let sfSelectedRegNo = null;
let sfSelectedId = null;
let fineStudentOptions = []; // current class/section-filtered candidate list for the Student combobox

function populateFineClassDropdown() {
    const classSel = document.getElementById('sf-class-select');
    if (!classSel) return;
    const students = getRealStudents();
    let classes = [...new Set(students.map(s => s.studentClass || s.className).filter(Boolean))];
    if (classes.length === 0) classes = getAllClassNames();
    classSel.innerHTML = '<option value="">-- Select Class --</option>' +
        classes.map(c => `<option value="${SSX.esc(c)}">${escapeHtml(c)}</option>`).join('');
    classSel.value = '';
}

function onFineClassChange() {
    const cls = document.getElementById('sf-class-select').value;
    const secSel = document.getElementById('sf-section-select');
    const stuInput = document.getElementById('sf-student-select');
    sfSelectedRegNo = null; sfSelectedId = null;
    fineStudentOptions = [];
    closeFineStudentOptions();
    const info = document.getElementById('sf-selected-student-info');
    if (info) { info.classList.add('d-none'); info.innerHTML = ''; }

    if (!cls) {
        secSel.innerHTML = '<option value="">-- Select Section --</option>'; secSel.disabled = true;
        if (stuInput) { stuInput.value = ''; stuInput.placeholder = '-- Select Student --'; stuInput.disabled = true; }
        return;
    }

    const students = getRealStudents().filter(s => (s.studentClass || s.className) === cls);
    let sections = [...new Set(students.map(s => s.section).filter(Boolean))];
    if (stuInput) { stuInput.value = ''; stuInput.placeholder = '-- Select Student --'; stuInput.disabled = true; }

    if (sections.length === 0) {
        // No sections on record for this class — skip straight to students
        secSel.innerHTML = '<option value="">-- N/A --</option>';
        secSel.disabled = true;
        populateFineStudentDropdown(cls, null);
    } else {
        secSel.innerHTML = '<option value="">-- Select Section --</option>' +
            sections.map(sec => `<option value="${SSX.esc(sec)}">${escapeHtml(sec)}</option>`).join('');
        secSel.disabled = false;
    }
}

function onFineSectionChange() {
    const cls = document.getElementById('sf-class-select').value;
    const sec = document.getElementById('sf-section-select').value;
    sfSelectedRegNo = null; sfSelectedId = null;
    const info = document.getElementById('sf-selected-student-info');
    if (info) { info.classList.add('d-none'); info.innerHTML = ''; }
    populateFineStudentDropdown(cls, sec || null);
}

function populateFineStudentDropdown(cls, sec) {
    const stuInput = document.getElementById('sf-student-select');
    if (!stuInput) return;
    let students = getRealStudents().filter(s => (s.studentClass || s.className) === cls);
    if (sec) students = students.filter(s => s.section === sec);

    fineStudentOptions = students.map(s => ({
        id: s.id || s.regNo || '',
        regNo: s.regNo || s.id || '',
        name: s.fullName || s.name || 'Unnamed'
    }));

    stuInput.value = '';
    if (fineStudentOptions.length === 0) {
        stuInput.placeholder = '-- No Students Found --';
        stuInput.disabled = true;
    } else {
        stuInput.placeholder = '-- Select Student -- (type to search)';
        stuInput.disabled = false;
    }
    closeFineStudentOptions();
}

/* ---- Student combobox: search-as-you-type within the class/section-filtered list ---- */
function renderFineStudentOptions(matches) {
    const box = document.getElementById('sf-student-options');
    if (!box) return;
    if (matches.length === 0) {
        box.innerHTML = '<p class="search-empty">No matching students.</p>';
    } else {
        box.innerHTML = matches.map(s => `
            <div class="staff-member-item" onclick="selectFineStudentOption('${escapeForAttr(s.id)}')">
                <div class="staff-member-info">
                    <span class="staff-member-name">${escapeHtml(s.name)}</span>
                    <span class="staff-member-role"><b>ID:</b> ${escapeHtml(s.id)}</span>
                </div>
                <div class="staff-member-check"><i class="fas fa-check"></i></div>
            </div>`).join('');
    }
    box.classList.remove('d-none');
}

function openFineStudentOptions() {
    const stuInput = document.getElementById('sf-student-select');
    if (!stuInput || stuInput.disabled) return;
    renderFineStudentOptions(fineStudentOptions);
}

function filterFineStudentOptions() {
    const stuInput = document.getElementById('sf-student-select');
    if (!stuInput) return;
    const q = stuInput.value.trim().toLowerCase();
    const matches = !q ? fineStudentOptions : fineStudentOptions.filter(s =>
        s.name.toLowerCase().includes(q) || String(s.id).toLowerCase().includes(q));
    renderFineStudentOptions(matches);
}

function closeFineStudentOptions() {
    const box = document.getElementById('sf-student-options');
    if (box) { box.classList.add('d-none'); box.innerHTML = ''; }
}

function selectFineStudentOption(id) {
    const s = fineStudentOptions.find(x => String(x.id) === String(id));
    const stuInput = document.getElementById('sf-student-select');
    const info = document.getElementById('sf-selected-student-info');
    if (!s) return;

    sfSelectedId = s.id;
    sfSelectedRegNo = s.regNo;
    if (stuInput) stuInput.value = `${s.name} (${s.id})`;
    closeFineStudentOptions();

    const students = getRealStudents();
    const full = students.find(x => String(x.id || x.regNo) === String(sfSelectedId));
    if (info && full) {
        const father = full.guardianName || '-';
        info.classList.remove('d-none');
        info.innerHTML = `<i class="fas fa-user-check"></i> <b>${escapeHtml(full.fullName || full.name || '')}</b> &nbsp;&bull;&nbsp; ID: ${escapeHtml(sfSelectedId)} &nbsp;&bull;&nbsp; Father: ${escapeHtml(father)}`;
    }
}

// Close the student dropdown when clicking anywhere outside of it
document.addEventListener('click', function(e) {
    const combo = document.querySelector('.student-select-combo');
    if (combo && !combo.contains(e.target)) closeFineStudentOptions();
});

/* SECURITY: schema-validated before hitting the API — amount must be
   a real non-negative number (not "1e9" or empty-string coerced to
   0) and the reason is length-capped free text, per the shared
   SSValidate library used across the app. */
async function handleAddStudentFine() {
    const amountRaw = document.getElementById('student-fine-amount').value;
    const descRaw = document.getElementById('student-fine-desc').value;

    const fineCheck = SSValidate.validate(
        { amount: amountRaw, reason: descRaw },
        {
            amount: SSValidate.rules.money({ required: true, max: 10000000, label: "Fine amount" }),
            reason: SSValidate.rules.note({ required: false, maxLength: 300, label: "Reason" }),
        }
    );
    if (!sfSelectedId || !fineCheck.ok) {
        const firstError = Object.values(fineCheck.errors).find(Boolean);
        return showFinanceToast(firstError || "Please select a class, section, student and enter a fine amount.", 'error');
    }
    const amount = fineCheck.values.amount;
    const desc = fineCheck.values.reason;

    // NOTE: apiRequest() (unlike apiCall()) never throws on a failed
    // request — it logs the error and resolves to null so callers can
    // "handle it gracefully". That meant this function used to show
    // "Fine added to MySQL Database" even when the POST 404'd or the
    // server errored, because the result was never checked. Now a failed
    // save shows a real error instead of a false-positive success toast.
    const result = await apiRequest("/add-fine", "POST", {
        regNo: sfSelectedRegNo || sfSelectedId,
        // Fine records follow the fee voucher billing cycle.  The backend
        // moves this to the following month when the current fee is already
        // Paid, so adding a fine can never reopen a paid voucher.
        monthKey: getCurrentFeeMonthKey(),
        amount: amount,
        reason: desc
    });

    if (result === null) {
        showFinanceToast("Couldn't save the fine — check the server connection (see console for details).", 'error');
        return;
    }

    showFinanceToast("Fine added to MySQL Database", 'success');
    resetStudentFineForm();
}

let allStudentFinesCache = [];
let studentFinesMonthKey = null;
let selectedFineRecordsMonthKey = null;

/**
 * Month options for the Fine Records month switcher — current month plus
 * the previous 5, most recent first.
 */
function getFineRecordsMonthOptions() {
    const opts = [];
    // Anchor on the active fee month (not the calendar): student fines are
    // filed under the fee month, so the viewer has to open on that same month.
    // With a current session set, list that session's months (newest first)
    // instead of a fixed 6-month window.
    const sessionKeys = getSessionMonthKeysUpTo(getCurrentFeeMonthKey());
    if (sessionKeys) {
        return sessionKeys.map(key => ({ key, label: feeMonthDisplayLabel(key) }));
    }
    const [anchorYear, anchorMonth] = getCurrentFeeMonthKey().split('-').map(Number);
    for (let i = 0; i < 6; i++) {
        const d = new Date(anchorYear, (anchorMonth - 1) - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = feeMonthDisplayLabel(key);
        opts.push({ key, label });
    }
    return opts;
}

function populateFrMonthFilter() {
    const sel = document.getElementById('fr-student-month-filter');
    if (!sel) return;
    const opts = getFineRecordsMonthOptions();
    const keep = opts.some(o => o.key === selectedFineRecordsMonthKey) ? selectedFineRecordsMonthKey : opts[0].key;
    sel.innerHTML = opts.map(o => `<option value="${SSX.esc(o.key)}">${o.label}</option>`).join('');
    sel.value = keep;
    selectedFineRecordsMonthKey = keep;
}

function onFrMonthFilterChange() {
    const sel = document.getElementById('fr-student-month-filter');
    selectedFineRecordsMonthKey = sel ? sel.value : null;
    renderStudentFinesTable();
}

// Parses the "dd MMM yyyy" format stamped by Finance.stampPayNow() (e.g. "12 Aug 2026").
function _parseFineRecordDate(str) {
    if (!str) return null;
    const parts = String(str).trim().split(' ');
    if (parts.length !== 3) return null;
    const months = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
    const day = parseInt(parts[0], 10);
    const month = months[parts[1]];
    const year = parseInt(parts[2], 10);
    if (isNaN(day) || month === undefined || isNaN(year)) return null;
    return new Date(year, month, day);
}

/**
 * FEATURE — "fine record disappears once paid": /all-fines/{monthKey} only
 * ever reflects each student's CURRENT outstanding fine total (that's what
 * Finance.fineAmount is defined to mean — the running total of UNPAID
 * fines), so a settled fine was never something that endpoint could show at
 * all. To display both Paid and Pending with an actual status, this pulls
 * every individual fine record (which does carry a status field) — the
 * same per-student source the fine ledger (showFineDetails) already
 * trusts — and rolls each student's records for the month into one
 * summary row.
 *
 * A student's overall status is Pending if ANY of their fines that month is
 * still unpaid, and Paid only once every one of them is settled.
 *
 * PERFORMANCE FIX: this used to call GET /fine-details/{regNo}/{monthKey}
 * once per billable student (N requests, all in flight at once — browsers
 * queue most of them since they cap concurrent connections per host, and
 * this whole page re-runs on every 10s live-sync tick). It now calls the
 * new bulk GET /fine-details-all/{monthKey} once and groups the results by
 * regNo itself — same data, same per-student summary shape returned below,
 * just one network round-trip instead of N. Falls back to the old
 * per-student calls automatically if the bulk endpoint isn't available yet
 * (e.g. backend not redeployed), so this never breaks if the two are ever
 * out of sync.
 */
function _summarizeFineRecordsForStudent(s, regNo, records) {
    if (!Array.isArray(records) || records.length === 0) return null;

    const fineAmount = records.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    // Keep duplicates here (not deduped) — getSmartFineReason() below
    // relies on repeat reasons to flag a "(Frequent)" fine.
    const reasons = records.map(r => r.reason).filter(Boolean);
    const isPaid = records.every(isFinePaid);
    const paidDates = records
        .filter(isFinePaid)
        .map(r => _parseFineRecordDate(r.payDate))
        .filter(d => d instanceof Date && !isNaN(d));
    const latestPaidDate = paidDates.length ? new Date(Math.max(...paidDates.map(d => d.getTime()))) : null;

    return {
        regNo,
        studentName: s.fullName || s.name,
        studentClass: s.studentClass,
        section: s.section,
        guardianName: s.guardianName,
        fineAmount,
        fineReason: reasons.join(', '),
        status: isPaid ? 'Paid' : 'Pending',
        latestPaidDate
    };
}

async function _fetchAllFineRecordsForMonth_perStudentFallback(students, monthKey) {
    const settled = await Promise.all(students.map(async s => {
        const regNo = s.regNo || s.id;
        let records;
        try { records = await apiCall(`/fine-details/${regNo}/${monthKey}`); }
        catch (e) { return null; }
        return _summarizeFineRecordsForStudent(s, regNo, records);
    }));
    return settled.filter(Boolean);
}

async function fetchAllFineRecordsForMonth(monthKey) {
    const students = getRealStudents().filter(isStudentBillable);

    let allRecords;
    try {
        allRecords = await apiCall(`/fine-details-all/${monthKey}`);
    } catch (e) {
        // Bulk endpoint missing/unreachable (e.g. older backend deploy) —
        // fall back to the original one-request-per-student behavior so
        // this page keeps working exactly as before.
        return _fetchAllFineRecordsForMonth_perStudentFallback(students, monthKey);
    }
    if (!Array.isArray(allRecords)) {
        return _fetchAllFineRecordsForMonth_perStudentFallback(students, monthKey);
    }

    const byRegNo = {};
    allRecords.forEach(r => {
        const key = r.regNo;
        if (!key) return;
        if (!byRegNo[key]) byRegNo[key] = [];
        byRegNo[key].push(r);
    });

    const results = students.map(s => {
        const regNo = s.regNo || s.id;
        return _summarizeFineRecordsForStudent(s, regNo, byRegNo[regNo]);
    });
    return results.filter(Boolean);
}

async function renderStudentFinesTable() {
    const tbody = document.getElementById('student-fines-tbody');
    const monthKey = selectedFineRecordsMonthKey || getCurrentFeeMonthKey();
    studentFinesMonthKey = monthKey;

    if(!tbody) return;
    tbody.innerHTML = "<tr><td colspan='7' class='empty-row'><i class='fas fa-spinner fa-spin'></i> Fetching aggregated records...</td></tr>";

    // Reset the search box whenever this page is (re)loaded fresh
    const searchInput = document.getElementById('student-fines-view-search');
    if (searchInput) searchInput.value = '';

    try {
        const records = await fetchAllFineRecordsForMonth(monthKey);

        // FEATURE — a Paid fine stays visible for 3 months after being
        // paid (so it can still be found/reviewed), then quietly drops
        // off the list. Pending fines are never time-limited — they show
        // "on regular" until actually settled, however old.
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - 3);
        allStudentFinesCache = records.filter(r => {
            if (!isFinePaid(r)) return true;
            if (!r.latestPaidDate) return true; // no date on record — fail open, don't hide
            return r.latestPaidDate >= cutoff;
        });

        if (allStudentFinesCache.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-row">No fines recorded for this month.</td></tr>';
            return;
        }

        filterStudentFinesTable();
    } catch (err) {
        console.error(err);
        tbody.innerHTML = '<tr><td colspan="7" class="empty-row" style="color:red;">Error connecting to MySQL.</td></tr>';
    }
}

function renderStudentFinesRows(fines) {
    const tbody = document.getElementById('student-fines-tbody');
    if (!tbody) return;

    if (!fines || fines.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-row">No students match your search.</td></tr>';
        return;
    }

    const monthKey = studentFinesMonthKey || getCurrentFeeMonthKey();

    tbody.innerHTML = fines.map(f => {
        // Use our smart reason processor
        const smartReason = getSmartFineReason(f.fineReason);
        const isPaid = isFinePaid(f);

        return `
             <tr class="salary-row-clickable" onclick="showFineDetails('${SSX.jsStr(f.regNo)}', '${SSX.jsStr(monthKey)}')">
                <td><span class="hrk-id-badge">${SSX.esc(f.regNo)}</span></td>
                <td><strong>${SSX.esc(f.studentName)}</strong></td>
                <td>${SSX.esc(f.studentClass)}</td>
                <td><span class="class-chip" style="background: rgba(139, 92, 246, 0.1); color: #8b5cf6;">${SSX.esc(f.section || 'N/A')}</span></td>
                <td>${SSX.esc(f.guardianName || '-')}</td>
                <td>
                    <div style="color:${isPaid ? 'var(--text-primary)' : '#dc2626'}; font-weight:800; font-size:1.05rem;">RS ${f.fineAmount.toLocaleString()}</div>
                    <div style="color:var(--text-secondary); line-height: 1.2;">${smartReason}</div>
                </td>
                <td>
                    <span class="fee-status-badge ${isPaid ? 'fee-paid' : 'fee-overdue'}">
                        <i class="fas ${isPaid ? 'fa-check-circle' : 'fa-clock'}"></i> ${isPaid ? 'Paid' : 'Pending'}
                    </span>
                </td>
            </tr>
        `;
    }).join('');
}

// Supports:
//  - plain text: matches Reg No, Name, OR Guardian Name
//  - "Name~Guardian": BOTH the name part AND the guardian part must match
//    (either side can be left empty, e.g. "~Ahmed" or "Ali~")
function studentFineMatchesQuery(f, query) {
    const regNo = String(f.regNo || '').toLowerCase();
    const name = (f.studentName || '').toLowerCase();
    const guardian = (f.guardianName || '').toLowerCase();
    const q = (query || '').trim().toLowerCase();
    if (!q) return true;

    if (q.includes('~')) {
        const parts = q.split('~');
        const namePart = (parts[0] || '').trim();
        const guardianPart = (parts[1] || '').trim();
        const nameOk = !namePart || name.includes(namePart) || regNo.includes(namePart);
        const guardianOk = !guardianPart || guardian.includes(guardianPart);
        return nameOk && guardianOk;
    }

    return regNo.includes(q) || name.includes(q) || guardian.includes(q);
}

function filterStudentFinesTable() {
    const input = document.getElementById('student-fines-view-search');
    const q = input ? input.value : '';
    const classFilter = (document.getElementById('fr-student-class-filter') || {}).value || '';
    const sectionFilter = (document.getElementById('fr-student-section-filter') || {}).value || '';

    let filtered = allStudentFinesCache;
    if (q.trim())        filtered = filtered.filter(f => studentFineMatchesQuery(f, q));
    if (classFilter)     filtered = filtered.filter(f => f.studentClass === classFilter);
    if (sectionFilter)   filtered = filtered.filter(f => (f.section || '') === sectionFilter);

    renderStudentFinesRows(filtered);
}

/* ============================================
   FINE RECORDS HUB — left switch (Students / Staff)
   ============================================ */
let fineRecordsTab = 'student';

/**
 * Context set when navigating to fine records.
 * 'student' | 'Teaching' | 'Non-Teaching'
 */
let _fineRecordsContext = 'student';

/**
 * Called by the "View Records" button. Sets context from the active fine tab
 * and staff category, then navigates to the fine records page.
 */
function openFineRecordsWithContext() {
    if (fineTargetTab === 'student') {
        _fineRecordsContext = 'student';
    } else {
        _fineRecordsContext = selectedStaffCategory; // 'Teaching' or 'Non-Teaching'
    }
    showPage('page-fine-records');
}

function initFineRecordsHub() {
    const ctx = _fineRecordsContext || 'student';
    const studentPanel = document.getElementById('fr-panel-student');
    const staffPanel   = document.getElementById('fr-panel-staff');

    if (ctx === 'student') {
        if (studentPanel) studentPanel.classList.remove('d-none');
        if (staffPanel)   staffPanel.classList.add('d-none');
        populateFrClassFilter();
        populateFrMonthFilter();
        renderStudentFinesTable();
    } else {
        if (studentPanel) studentPanel.classList.add('d-none');
        if (staffPanel)   staffPanel.classList.remove('d-none');

        // Hide the All/Teaching/Non-Teaching toggle — context is already specific
        const catToggle = staffPanel ? staffPanel.querySelector('.records-category-toggle') : null;
        if (catToggle) catToggle.style.display = 'none';

        staffFinesCategoryFilter = ctx; // 'Teaching' or 'Non-Teaching'
        const sInput = document.getElementById('staff-fines-view-search');
        if (sInput) sInput.value = '';
        renderStaffFinesTable();
    }
}

function setFineRecordsTab(tab) {
    // Legacy helper — tab buttons have been removed; kept for compatibility.
    fineRecordsTab = tab;
    _fineRecordsContext = tab === 'student' ? 'student' : (selectedStaffCategory || 'Teaching');
    initFineRecordsHub();
}

function populateFrClassFilter() {
    const classSel = document.getElementById('fr-student-class-filter');
    if (!classSel) return;
    const students = getRealStudents();
    let classes = [...new Set(students.map(s => s.studentClass || s.className).filter(Boolean))];
    if (classes.length === 0) classes = getAllClassNames();
    const current = classSel.value;
    classSel.innerHTML = '<option value="">-- All Classes --</option>' +
        classes.map(c => `<option value="${SSX.esc(c)}">${escapeHtml(c)}</option>`).join('');
    classSel.value = current || '';
    onFrStudentFilterChange(true);
}

function onFrStudentFilterChange(skipRender) {
    const cls = document.getElementById('fr-student-class-filter').value;
    const secSel = document.getElementById('fr-student-section-filter');
    if (secSel) {
        const students = getRealStudents().filter(s => cls ? (s.studentClass || s.className) === cls : true);
        const sections = [...new Set(students.map(s => s.section).filter(Boolean))];
        const current = secSel.value;
        secSel.innerHTML = '<option value="">-- All Sections --</option>' +
            sections.map(sec => `<option value="${SSX.esc(sec)}">${escapeHtml(sec)}</option>`).join('');
        secSel.value = sections.includes(current) ? current : '';
    }
    if (!skipRender) filterStudentFinesTable();
}

/* ============================================
   STAFF FINES
   ============================================ */
let selectedStaffCategory = 'Teaching';
let selectedStaffId = null;

function getStaffFinesData() {
    return _staffFinesCache;
}
function saveStaffFinesData(arr) {
    _staffFinesCache = arr;
    _backendSave(API_BASE, ENDPOINTS.staffFines, 'PUT', { items: arr });
}

function selectStaffCategory(category) {
    selectedStaffCategory = category;
    selectedStaffId = null;
    document.getElementById('btn-teaching').classList.toggle('active', category === 'Teaching');
    document.getElementById('btn-non-teaching').classList.toggle('active', category === 'Non-Teaching');
    const search = document.getElementById('staff-fine-search');
    if (search) search.value = '';
    renderStaffMembersList(category, '');
}

function staffMatchesQuery(s, q) {
    q = (q || '').trim().toLowerCase();
    if (!q) return true;
    return staffText(s && s.name).toLowerCase().includes(q) ||
           staffText(s && s.id).toLowerCase().includes(q) ||
           staffText(s && s.subjects).toLowerCase().includes(q) ||
           staffText(s && s.classes).toLowerCase().includes(q) ||
           staffText(s && s.job).toLowerCase().includes(q);
}

function staffSubLine(s, category) {
    if (category === 'Teaching') {
        return `<b>ID:</b> ${SSX.esc(s.id)} &nbsp;&bull;&nbsp; <b>Class:</b> ${SSX.esc(s.classes || '-')} &nbsp;&bull;&nbsp; <b>Subject:</b> ${SSX.esc(s.subjects || '-')}`;
    }
    return `<b>ID:</b> ${SSX.esc(s.id)} &nbsp;&bull;&nbsp; <b>Job:</b> ${SSX.esc(s.job || 'Staff')}`;
}

function filterStaffFineList() {
    renderStaffMembersList(selectedStaffCategory, document.getElementById('staff-fine-search').value);
}

function renderStaffMembersList(category, query) {
    const container = document.getElementById('staff-members-list');
    if (!query || !query.trim()) {
        // Don't dump the full staff roster — wait for the user to search
        container.innerHTML = '<p class="search-empty"><i class="fas fa-search"></i> Start typing to search staff members.</p>';
        return;
    }
    const members0 = getStaffCache(category);
    let members = members0.filter(s => staffMatchesQuery(s, query));
    if (members.length === 0) {
        container.innerHTML = '<p class="search-empty">No staff found in this category.</p>';
        return;
    }
    container.innerHTML = members.map(s => {
        const active = (String(s.id) === String(selectedStaffId)) ? 'selected' : '';
        return `
        <div class="staff-member-item ${active}" id="staff-item-${SSX.esc(s.id)}" onclick="selectStaffMember('${SSX.jsStr(s.id)}')">
            <div class="staff-member-info">
                <span class="staff-member-name">${SSX.esc(s.name)}</span>
                <span class="staff-member-role">${staffSubLine(s, category)}</span>
            </div>
            <div class="staff-member-check"><i class="fas fa-check"></i></div>
        </div>`;
    }).join('');
}

function selectStaffMember(id) {
    document.querySelectorAll('#staff-members-list .staff-member-item').forEach(el => el.classList.remove('selected'));
    const item = document.getElementById('staff-item-' + id);
    if (item) item.classList.add('selected');
    selectedStaffId = id;
}

/* SECURITY: schema-validated amount/description (see handleAddStudentFine above). */
function handleAddStaffFine() {
    if (!selectedStaffId) { showFinanceToast('Please select a staff member.', 'error'); return; }

    const fineCheck = SSValidate.validate(
        {
            amount: document.getElementById('staff-fine-amount').value,
            cause: document.getElementById('staff-fine-desc').value,
        },
        {
            amount: SSValidate.rules.money({ required: true, min: 1, max: 10000000, label: "Fine amount" }),
            cause: SSValidate.rules.note({ required: true, maxLength: 300, label: "Fine description/cause" }),
        }
    );
    if (!fineCheck.ok) {
        const firstError = Object.values(fineCheck.errors).find(Boolean);
        showFinanceToast(firstError, 'error');
        return;
    }
    const amount = fineCheck.values.amount;
    const desc = fineCheck.values.cause;

    const members = getStaffCache(selectedStaffCategory);
    const idx = members.findIndex(s => String(s.id) === String(selectedStaffId));
    if (idx === -1) { showFinanceToast('Staff member not found.', 'error'); return; }

    // NOTE: do NOT write to members[idx].fines — that field is owned by
    // attendance.js applyAbsenceFines() (absence fine only). Manual fines
    // live solely in the eduflow-staff-fines log below.
    const finesLog = getStaffFinesData();
    const role = selectedStaffCategory === 'Teaching'
        ? (members[idx].subjects || 'Teacher')
        : (members[idx].job || 'Staff');

    finesLog.push({
        staffId: members[idx].id, id: members[idx].id, name: members[idx].name, role: role,
        category: selectedStaffCategory, amount: amount, cause: desc,
        date: new Date().toLocaleDateString('en-US'),
        monthKey: getCurrentMonthKey()
    });
    saveStaffFinesData(finesLog);

    showFinanceToast(`Fine of RS ${amount.toLocaleString()} added to ${members[idx].name}.`, 'success');
    document.getElementById('staff-fine-amount').value = '';
    document.getElementById('staff-fine-desc').value = '';
    selectedStaffId = null;
    renderStaffMembersList(selectedStaffCategory, '');
    const sf = document.getElementById('staff-fine-search'); if (sf) sf.value = '';
}

let staffFinesCategoryFilter = 'All';

function getStaffFineCategory(fine) {
    const explicitCategory = fine && (fine.category || fine.staffCategory || fine.staffType);
    if (explicitCategory) return normalizeStaffCategory(fine, explicitCategory);

    // Older records may not contain category. Resolve them from the current
    // staff roster so they still appear in the correct Teaching/Non-Teaching
    // records area.
    const staffId = String((fine && (fine.staffId ?? fine.id)) ?? '');
    for (const category of ['Teaching', 'Non-Teaching']) {
        if (getStaffCache(category).some(s => String(s.id) === staffId)) return category;
    }
    return '';
}

function setStaffFinesCategoryFilter(category) {
    staffFinesCategoryFilter = category;
    document.querySelectorAll('#fr-panel-staff .records-category-toggle .category-btn').forEach(b => b.classList.remove('active'));
    const map = { 'All': 'fr-staff-cat-all', 'Teaching': 'fr-staff-cat-teaching', 'Non-Teaching': 'fr-staff-cat-non-teaching' };
    const btn = document.getElementById(map[category]); if (btn) btn.classList.add('active');
    renderStaffFinesTable();
}

function filterStaffFinesTable() {
    renderStaffFinesTable();
}

function renderStaffFinesTable() {
    const tbody = document.getElementById('staff-fines-tbody');
    if (!tbody) return;
    const allFines = getStaffFinesData();
    const currentMonthKey = getCurrentMonthKey();
    const q = ((document.getElementById('staff-fines-view-search') || {}).value || '').trim().toLowerCase();

    let fines = allFines.filter(f => (!f.monthKey || f.monthKey === currentMonthKey) && !isArchivedStaffLogRow(f));
    if (staffFinesCategoryFilter && staffFinesCategoryFilter !== 'All') {
        fines = fines.filter(f => getStaffFineCategory(f) === staffFinesCategoryFilter);
    }
    if (q) {
        fines = fines.filter(f =>
            staffText(f.name).toLowerCase().includes(q) ||
            staffText(f.staffId ?? f.id).toLowerCase().includes(q) ||
            staffText(f.role).toLowerCase().includes(q)
        );
    }

    if (fines.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-row">No fines match your filters.</td></tr>';
        return;
    }
    tbody.innerHTML = fines.map(f => `
        <tr>
            <td>${SSX.esc(f.name)}</td>
            <td>${SSX.esc(f.role)}</td>
            <td>RS ${Number(f.amount).toLocaleString()}</td>
            <td>${SSX.esc(f.cause)}</td>
        </tr>
    `).join('');
}

/* ============================================
   STAFF BONUS
   ============================================ */
function getStaffBonusData() {
    return _staffBonusCache;
}
function saveStaffBonusData(arr) {
    _staffBonusCache = arr;
    _backendSave(API_BASE, ENDPOINTS.staffBonus, 'PUT', { items: arr })
        .then(() => refreshSalaryRecordsCache())
        .then(() => {
            renderTeachingSalaries();
            renderNonTeachingSalaries();
            renderSalaryRecordsTable();
        });
}

/* ============================================
   OTHER INCOME & OTHER EXPENSES
   Both work the same way and share the functions below; `kind` is 'expense' or
   'income'. Each is its own list on the server, so income can never be counted
   as an expense (or the other way round).
   ============================================ */
const OTHER_MONEY = {
    expense: {
        endpoint: 'expenses', list: () => _expensesCache, keep: v => { _expensesCache = v; },
        form: 'hub-exp-', view: 'expense-', tbody: 'expenses-tbody', name: 'Expense', daily: false
    },
    income: {
        endpoint: 'otherIncome', list: () => _otherIncomeCache, keep: v => { _otherIncomeCache = v; },
        form: 'hub-inc-', view: 'income-', tbody: 'income-tbody', name: 'Income', daily: false
    }
};
/** Translated text, or the English one when the page has no translation. */
function _otherMoneyText(key, english) {
    try { if (window.AdminI18n && window.AdminI18n.has(key)) return window.AdminI18n.t(key); } catch (e) { /* use English */ }
    return english;
}

/** Adds one record. A save replaces the whole list on the server, so the newest list is read first:
 *  otherwise a page that had not loaded it (or an entry just made on another device) would wipe records.
 *  Resolves to false, with nothing changed, when the server did not confirm the save. */
async function addOtherMoneyRecord(kind, record) {
    const m = OTHER_MONEY[kind];
    const latest = await _backendGet(API_BASE, ENDPOINTS[m.endpoint]);
    if (!Array.isArray(latest)) return false;
    const saved = await _backendSave(API_BASE, ENDPOINTS[m.endpoint], 'PUT', { items: latest.concat(record) });
    if (!Array.isArray(saved)) return false;
    m.keep(saved);
    return true;
}
function getExpensesData() {
    return _expensesCache;
}
function saveExpensesData(arr) {
    _expensesCache = arr;
    _backendSave(API_BASE, ENDPOINTS.expenses, 'PUT', { items: arr });
}

/* ---- Expense date helpers ----
   The date field defaults to today but can be changed to any date (typed or
   via the browser calendar). The chosen date is stored on the expense as
   `date` (same en-US "M/D/YYYY" format used before, so View Records, the
   Daily filter and any other reader keep working) plus `isoDate`
   ("YYYY-MM-DD"), and `monthKey` is derived from the CHOSEN date so a
   back-dated expense lands in the correct month. */
function setExpenseDateInput(id) {
    const el = document.getElementById(id);
    if (el) el.value = todayIsoDate();
}
/* Returns { iso, date, monthKey } for the date input, or null if invalid. */
function readExpenseDate(id) {
    const el = document.getElementById(id);
    const iso = (el && el.value) ? el.value : todayIsoDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    const check = new Date(y, m - 1, d);
    if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) return null;
    return { iso: iso, date: `${m}/${d}/${y}`, monthKey: `${y}-${String(m).padStart(2, '0')}` };
}
function buildExpenseRecord(desc, amount, dateInfo) {
    const now = new Date();
    return {
        description: desc,
        amount: amount,
        date: dateInfo.date,
        isoDate: dateInfo.iso,
        time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        monthKey: dateInfo.monthKey
    };
}

/* SECURITY: schema-validated amount/description (see handleAddStudentFine above). */
function handleExpenseSubmitNew() {
    const expCheck = SSValidate.validate(
        {
            amount: document.getElementById('exp-amount').value,
            description: document.getElementById('exp-desc').value,
        },
        {
            amount: SSValidate.rules.money({ required: true, min: 1, max: 10000000, label: "Expense amount" }),
            description: SSValidate.rules.note({ required: true, maxLength: 300, label: "Expense description" }),
        }
    );
    if (!expCheck.ok) {
        const firstError = Object.values(expCheck.errors).find(Boolean);
        showFinanceToast(firstError, 'error');
        return;
    }
    const amount = expCheck.values.amount;
    const desc = expCheck.values.description;

    const dateInfo = readExpenseDate('exp-date');
    if (!dateInfo) {
        showFinanceToast('Please enter a valid expense date.', 'error');
        return;
    }

    const list = getExpensesData();
    list.push(buildExpenseRecord(desc, amount, dateInfo));
    saveExpensesData(list);

    showFinanceToast(`Operational expense of RS ${amount.toLocaleString()} logged successfully.`, 'success');
    document.getElementById('exp-amount').value = '';
    document.getElementById('exp-desc').value = '';
    setExpenseDateInput('exp-date');
    showPage('page-expense-hub');
}

function renderExpensesTable(kind = 'expense') {
    const m = OTHER_MONEY[kind];
    const tbody = document.getElementById(m.tbody);
    if (!tbody) return;
    const el = id => document.getElementById(m.view + id);
    const isIncome = kind === 'income';
    const allList = m.list();

    let list;
    if (m.daily) {
        const dateInput = el('daily-date');
        const targetDateStr = isoToEnUSDate((dateInput && dateInput.value) ? dateInput.value : todayIsoDate());
        list = allList.filter(e => e.date === targetDateStr);
    } else {
        const currentMonthKey = getCurrentMonthKey();
        list = allList.filter(e => !e.monthKey || e.monthKey === currentMonthKey);
    }

    const period = m.daily ? 'Daily' : 'Monthly';
    const plural = isIncome ? 'Income' : 'Expenses';
    const labelEl = el('records-toolbar-label'), totalLabelEl = el('total-label'), totalValueEl = el('total-value');
    if (labelEl) {
        labelEl.innerHTML = `<i class="fas ${m.daily ? 'fa-calendar-day' : 'fa-list-ul'}"></i>
            ${SSX.esc(_otherMoneyText(`fin.${period.toLowerCase()}${plural}`, `${period} ${plural}`))}
            <span>${list.length ? `(${list.length})` : ''}</span>`;
    }
    if (totalLabelEl) totalLabelEl.textContent = _otherMoneyText(`fin.total${plural}${period}`, `Total ${plural} (${period})`);
    if (totalValueEl) totalValueEl.textContent = _fmtStatMoney(list.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    if (list.length === 0) {
        const what = isIncome ? 'income' : 'expenses';
        tbody.innerHTML = `<tr><td colspan="4" class="empty-row">${m.daily ? `No ${what} recorded on this date.` : `No ${what} recorded this month.`}</td></tr>`;
        return;
    }
    tbody.innerHTML = list.map(e => `
        <tr>
            <td>${SSX.esc(e.date || '—')}</td>
            <td><span class="other-money-time">${SSX.esc(e.time || '—')}</span></td>
            <td>${SSX.esc(e.description)}</td>
            <td>${isIncome ? '+ ' : ''}RS ${Number(e.amount).toLocaleString()}</td>
        </tr>
    `).join('');
}

/* ---- View Records: switch between "Monthly" (this month) and "Daily" (pick a date) ---- */
function todayIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function isoToEnUSDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return `${m}/${d}/${y}`;
}

function setExpenseView(view, btnEl, kind = 'expense') {
    const m = OTHER_MONEY[kind];
    m.daily = (view === 'daily');

    const switcher = document.getElementById(m.view + 'view-switcher');
    if (switcher) switcher.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');

    const filterRow = document.getElementById(m.view + 'daily-filter-row');
    const dateInput = document.getElementById(m.view + 'daily-date');
    if (m.daily && dateInput && !dateInput.value) dateInput.value = todayIsoDate();
    if (filterRow) filterRow.classList.toggle('d-none', !m.daily);
    renderExpensesTable(kind);
}


/* ============================================
   STUDENT FEES MODULE (merged from manage-finance_1/_2)
   ============================================ */
/**
 * EDULOW PRO - FINANCE MANAGEMENT LOGIC
 */

// ============================================================================
// ⚙️  SETTINGS — ANNUAL FUND (mirrors manage-students.js settings)
// Change this to match the value set in manage-students.js.
// ============================================================================
const ANNUAL_FUND_AMOUNT = 2000; // Rs. — must match value in manage-students.js

// ============================================================================
// ⚙️  VOUCHER SETTINGS — read live from the Admin Settings page (settings.js)
//     Key: 'edu_latefee_config'  (saved by settings.js → saveAll())
//
//     Shape stored by settings.js:
//       { enabled, deadlineDay, type, amount, grace }
//
//     We derive:
//       dueDayOfMonth   = deadlineDay
//       expiryDayOfMonth= deadlineDay + grace   (last day without fine)
//       lateFineEnabled = enabled
//       lateFineType    = type   ('fixed' | 'percent')
//       lateFineValue   = amount
//       graceDays       = grace
// ============================================================================

/**
 * Returns a live snapshot of voucher / late-fee settings.
 * Falls back to safe defaults when nothing has been saved yet.
 */
function getVoucherSettings() {
    const cfg = _latefeeConfigCache || {};

    // BUGFIX — "Rs. 200 pending on every student": before the school's
    // settings had loaded this fell back to "fine ON, Rs. 200", and a
    // configured amount of 0 was also turned into 200 by `|| 200`. Now no
    // fine is ever charged until the real settings are known, and an
    // explicit 0 stays 0. (200 is only the default for a setting that was
    // never saved at all — the same default Settings itself shows.)
    const loaded = ['enabled', 'deadlineDay', 'type', 'amount', 'grace']
        .some(k => cfg[k] !== undefined && cfg[k] !== null);

    const deadlineDay  = parseInt(cfg.deadlineDay, 10)  || 10;
    const grace        = parseInt(cfg.grace,        10)  || 0;
    const lateFineType = cfg.type   || 'fixed';
    const rawAmount    = parseFloat(cfg.amount);
    const lateFineVal  = Number.isFinite(rawAmount) && rawAmount >= 0 ? rawAmount : 200;
    const enabled      = loaded && cfg.enabled !== false;

    // Billing-month cutoff day (Settings > Fee & Fines). 0 = rule off. Never
    // saved -> 25. Clamped to the month's length where it is used.
    const rawCutoff = parseInt(cfg.billingCutoffDay, 10);
    const billingCutoffDay = Number.isFinite(rawCutoff) ? Math.min(Math.max(rawCutoff, 0), 31) : 25;

    return {
        billingCutoffDay:   billingCutoffDay,
        dueDayOfMonth:      deadlineDay,
        // Grace days are added ON TOP of the deadline, so the fine only kicks
        // in after (deadlineDay + grace).  The voucher shows both dates.
        expiryDayOfMonth:   deadlineDay + grace,
        graceDays:          grace,
        lateFineEnabled:    enabled,
        lateFineFixedAmount: (enabled && lateFineType === 'fixed')   ? lateFineVal : 0,
        lateFinePercent:     (enabled && lateFineType === 'percent') ? lateFineVal : 0,
        // Repeating late fine: same fine added again every `lateFineIntervalDays`.
        lateFineRepeat:       enabled && cfg.repeatEnabled === true,
        lateFineIntervalDays: Math.max(1, parseInt(cfg.intervalDays, 10) || 1),
        // Voucher printing (Settings > Fees & Finance > Student Fees > Voucher Management).
        // Never saved -> 2 copies on 1 page, the original layout.
        ...getVoucherPrintSettings(cfg),
    };
}

/** Copies per voucher (1-4) and A4 pages per voucher (1..copies). */
function getVoucherPrintSettings(cfg) {
    cfg = cfg || _latefeeConfigCache || {};
    const copies = Math.min(Math.max(parseInt(cfg.voucherCopies, 10) || 2, 1), 4);
    const pages  = Math.min(Math.max(parseInt(cfg.voucherPages, 10) || 1, 1), copies);
    return { voucherCopies: copies, voucherPages: pages };
}

// ── Voucher copy names & student details (Settings > Voucher Management) ──
// The same catalogue is kept in settings.js — keep the two in step.
const VOUCHER_DEFAULT_COPY_NAMES = ['Student Copy', 'School Copy', 'Bank Copy', 'Office Copy'];
const VOUCHER_STUDENT_FIELD_CATALOG = {
    regNo: 'Student ID', fullName: 'Student Name', studentClass: 'Class', section: 'Section',
    classSection: 'Class & Section', rollNo: 'Roll No', guardianName: 'Guardian',
    guardianRole: 'Guardian Relation', fatherFullName: 'Father Name', guardianCnic: 'Guardian CNIC',
    fatherCnic: 'Father CNIC', phone1: 'Phone', phone2: 'Phone 2', gender: 'Gender',
    dob: 'Date of Birth', age: 'Age', studentBform: 'B-Form No', admissionDate: 'Admission Date',
    admissionClass: 'Admission Class', permanentAddress: 'Address', mailingAddress: 'Mailing Address',
    transportMode: 'Transport', transportType: 'Transport Route', siblingGroupId: 'Family Code',
    previousSchool: 'Previous School', previousClass: 'Previous Class', orphanStatus: 'Orphan Status',
    medicalIssues: 'Medical Issues',
};

/** The school's own admission-form fields (Manage Students > Edit Admission Form):
 *  { custom_key: { label, type } }. Their values live in student.customFields. */
function getVoucherCustomFieldDefs() {
    let cfg = (_latefeeConfigCache || {}).admissionFieldConfig;
    if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
    const out = {};
    (cfg && Array.isArray(cfg.custom) ? cfg.custom : []).forEach(f => {
        if (f && /^custom_[a-z0-9_]{1,50}$/.test(f.key || '') && String(f.label || '').trim()) {
            out[f.key] = { label: String(f.label).trim().slice(0, 40), type: f.type || 'string', config: f.config || {} };
        }
    });
    return out;
}
const VOUCHER_DEFAULT_STUDENT_FIELDS = ['regNo', 'fullName', 'studentClass', 'guardianName']
    .map(key => ({ key, label: VOUCHER_STUDENT_FIELD_CATALOG[key] }));

function _voucherJsonSetting(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    try { const v = JSON.parse(raw); return Array.isArray(v) ? v : null; } catch (e) { return null; }
}

/** Names of copy 1-4, in print order (copy 1 is the Student copy). Blank = default name. */
function getVoucherCopyNames() {
    const saved = _voucherJsonSetting((_latefeeConfigCache || {}).voucherCopyNames) || [];
    return VOUCHER_DEFAULT_COPY_NAMES.map((d, i) => {
        const v = typeof saved[i] === 'string' ? saved[i].trim() : '';
        return v ? v.slice(0, 40) : d;
    });
}

/** The student details printed on a voucher, in order: [{ key, label }]. */
function getVoucherStudentFields() {
    const saved = _voucherJsonSetting((_latefeeConfigCache || {}).voucherStudentFields);
    if (!saved) return VOUCHER_DEFAULT_STUDENT_FIELDS;
    const custom = getVoucherCustomFieldDefs();
    const nameOf = (key) => VOUCHER_STUDENT_FIELD_CATALOG[key] || (custom[key] && custom[key].label);
    return saved
        .filter(f => f && nameOf(f.key))          // a custom field deleted from the form drops out
        .map(f => ({ key: f.key, label: String(f.label || '').trim().slice(0, 40) || nameOf(f.key) }));
}

// ── Admission-form fee fields on the voucher ──────────────────────────
/** A number field is a charge when ticked in Edit Admission Form. Fields saved
 *  before that tick existed count if their name says "fee" or "charges". */
function isVoucherFeeField(def) {
    if (!def || (def.type !== 'number' && def.type !== 'decimal')) return false;
    const flag = def.config && def.config.voucherFee;
    return typeof flag === 'boolean' ? flag : /\b(fees?|charges?)\b/i.test(def.label);
}

/** Lines to add to this month's voucher: [{ key, label, amount }].
 *  Each amount is billed ONCE. Later vouchers only bill an increase; the unpaid
 *  part travels on as Previous Arrears, so it must not be charged again. */
function getVoucherCustomCharges(s) {
    const studentId = s.regNo || s.id;
    const monthKey = getCurrentFeeMonthKey();
    const current = getVoucherRecord(studentId, monthKey);
    // An issued voucher shows exactly what was issued.
    if (current) return (current.snapshot && current.snapshot.customCharges) || [];
    // Without the voucher history we cannot know what was already billed.
    if (!_generatedVouchersLoaded) return [];

    let vals = s.customFields;
    if (typeof vals === 'string') { try { vals = JSON.parse(vals); } catch (e) { vals = null; } }
    if (!vals || typeof vals !== 'object') return [];

    const billed = {};
    getGeneratedVouchers()
        .filter(r => String(r.studentId) === String(studentId)
                  && (!r.studentName || r.studentName === s.fullName))
        .forEach(r => ((r.snapshot && r.snapshot.customCharges) || []).forEach(c => {
            billed[c.key] = (billed[c.key] || 0) + (Number(c.amount) || 0);
        }));

    return Object.entries(getVoucherCustomFieldDefs())
        .filter(([, def]) => isVoucherFeeField(def))
        .map(([key, def]) => ({ key, label: def.label, amount: (Number(vals[key]) || 0) - (billed[key] || 0) }))
        .filter(c => c.amount > 0);
}

function customChargeRowsHTML(f) {
    return (f.customCharges || []).map(c =>
        `<tr><td>${SSX.esc(c.label)}</td><td>One-time</td><td>Rs. ${Number(c.amount).toLocaleString()}</td></tr>`).join('');
}

function customChargeTotal(list) {
    return (list || []).reduce((t, c) => t + (Number(c.amount) || 0), 0);
}

function _voucherFieldValue(st, key) {
    if (key.indexOf('custom_') === 0) {
        let vals = st.customFields;
        if (typeof vals === 'string') { try { vals = JSON.parse(vals); } catch (e) { vals = null; } }
        const v = vals && typeof vals === 'object' ? vals[key] : null;
        if (v == null || v === '') return '';
        const def = getVoucherCustomFieldDefs()[key] || {};
        if (def.type === 'boolean' || typeof v === 'boolean') return (v === true || v === 'true' || v === 'Yes') ? 'Yes' : 'No';
        if (def.type === 'date') {
            const d = new Date(v);
            return isNaN(d) ? String(v) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        }
        return String(v);
    }
    const v = st[key];
    if (key === 'classSection') {
        return [st.studentClass, st.section].filter(Boolean).join(' - ');
    }
    if ((key === 'dob' || key === 'admissionDate') && v) {
        const d = new Date(v);
        return isNaN(d) ? String(v) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return v == null ? '' : String(v);
}

/** The "Student ID / Student Name / Class / Guardian" block, built from the settings.
 *  `overrides` replaces a value (e.g. the computed regNo). */
function voucherStudentGridHTML(st, overrides) {
    const data = Object.assign({}, st || {}, overrides || {});
    return getVoucherStudentFields().map(f =>
        `<div><span>${SSX.esc(f.label)}</span><strong>${SSX.esc(_voucherFieldValue(data, f.key) || '-')}</strong></div>`
    ).join('');
}

// Thin compatibility shim so any existing code that references VOUCHER_SETTINGS
// still works — it just reads a fresh copy each time a property is accessed.
const VOUCHER_SETTINGS = new Proxy({}, {
    get(_, prop) { return getVoucherSettings()[prop]; }
});

// FEATURE — Repeat-fine notice on vouchers. Shown only when the school has
// Late Fee AND "Repeat Fine" enabled in Settings. Display only: it reads the
// settings and changes no fee calculation.
function buildRepeatFineNoteHTML(breakdowns) {
    const vs = getVoucherSettings();
    if (!vs.lateFineEnabled || !vs.lateFineRepeat) return '';
    const list = (Array.isArray(breakdowns) ? breakdowns : [breakdowns]).filter(Boolean);
    // Hidden once the late fine has been waived (lateFineEnabled is false then).
    if (!list.length || !list.some(f => f.lateFineEnabled)) return '';

    const fixed = Number(vs.lateFineFixedAmount) || 0;
    const pct   = Number(vs.lateFinePercent) || 0;
    if (fixed <= 0 && pct <= 0) return '';
    const amountText = fixed > 0
        ? `Rs. ${fixed.toLocaleString()}`
        : `${pct}% of the voucher amount`;

    const n = vs.lateFineIntervalDays;
    const everyText = n === 1 ? 'each day' : `every ${n} days`;
    const d = vs.dueDayOfMonth;
    const ord = (d % 100 >= 11 && d % 100 <= 13) ? 'th' : ({1:'st',2:'nd',3:'rd'}[d % 10] || 'th');
    const graceText = vs.graceDays > 0 ? ` (plus ${vs.graceDays} grace day${vs.graceDays === 1 ? '' : 's'})` : '';

    return `
            <div class="voucher-fine-notice">
                <div class="voucher-fine-notice-title"><i class="fas fa-exclamation-circle"></i> Late Payment Fine Notice</div>
                <div class="voucher-fine-notice-body">
                    The deadline for the fees is the <strong>${d}${ord}</strong> of the month${graceText}.
                    If the fee is not submitted within the due date, a fine of
                    <strong>${escapeHtml(amountText)}</strong> will be applied and will be added
                    <strong>${everyText}</strong> until the fee is paid or the month ends.
                </div>
            </div>`;
}
// ============================================================================

// Escape a string so it can be safely embedded inside a single-quoted
// HTML attribute value (e.g. onclick="fn('${escapeForAttr(name)}')").
// Escapes backslashes, single quotes, and HTML-significant chars.
function escapeForAttr(str) {
    // SECURITY: output goes inside a JS string inside an inline handler, e.g.
    //   onclick="fn('${escapeForAttr(name)}')"
    // The browser HTML-decodes the attribute BEFORE the JS runs, so entity escaping
    // (&#39; &quot;) is not enough — a value like &#39;);alert(1);// would break out.
    // SSX.jsStr hex-escapes every quote, backslash, <, >, & and control character.
    return SSX.jsStr(str);
}

function escapeHtml(str) {
    return SSX.esc(str);
}


/* ============================================================================
   CLASS CARD GRID — Dynamic (reads from Admin Settings → edu_class_configs)
   The class-card-grid div in manage-finance.html is left empty and populated
   here at runtime so it always reflects whatever the admin has configured.
   ============================================================================ */

/**
 * A palette of colour-index classes (c1…c13+) and icon helpers that mirror
 * the static cards that were previously hardcoded in the HTML.
 * We cycle through both arrays so every class gets a distinct look even when
 * more classes are added than the palette has entries.
 */
const _CLASS_CARD_COLORS = ['c1','c2','c3','c4','c5','c6','c7','c8','c9','c10','c11','c12','c13'];

/**
 * Returns a FontAwesome icon class appropriate for a given class name.
 * Keeps the original icon choices for known early-childhood grades and falls
 * back to a numbered badge or a generic book icon for everything else.
 */
function _classCardIcon(name, index) {
    const lc = (name || '').toLowerCase();
    if (lc.includes('montessori'))         return '<i class="fas fa-child-reaching"></i>';
    if (lc.includes('nursery'))            return '<i class="fas fa-baby"></i>';
    if (lc.includes('prep') || lc.includes('pre')) return '<i class="fas fa-shapes"></i>';
    // Try to extract a number for numeric grades
    const m = name.match(/\d+/);
    if (m) return `<span class="c-num">${m[0]}</span>`;
    // Generic fallback based on position in list
    const fallbackIcons = ['fa-book','fa-star','fa-medal','fa-award','fa-graduation-cap','fa-bookmark','fa-pencil-alt','fa-chalkboard'];
    return `<i class="fas ${fallbackIcons[index % fallbackIcons.length]}"></i>`;
}

/**
 * FEATURE — every summary stat card across Manage Finance (Manage Student
 * Fees header, class-wise header, Custom Fee overview, Fee Defaulter
 * overview, Expense summary) reads through this one helper.
 *
 * HISTORY — this used to shorten amounts at/above Rs. 1,000 to a "K"/"M"
 * form (e.g. "Rs. 46K") because the full comma-formatted amount (e.g.
 * "Rs. 1,246,000") was wide enough to wrap these cards onto a second line
 * on narrower screens, and the stat row's sticky header didn't account for
 * that extra line's height — leaving a stray dark/empty-looking gap where
 * the wrapped card's background didn't line up with the sticky bar behind
 * it. That abbreviation has been removed per request: every card now
 * always shows the exact full amount. The wrap-avoidance fix itself never
 * depended on abbreviating the number — it comes from the CSS on
 * .fee-stats-row / .fee-stats-row-compact keeping the row to a single line
 * (flex-wrap: nowrap, with horizontal scroll as the safety net on very
 * narrow screens) and giving .fee-stat-value `white-space: nowrap` — all of
 * which stays in place, so the original "black gap" bug stays fixed even
 * though the number shown is no longer shortened.
 */
function _fmtStatMoney(n) {
    const num = Number(n) || 0;
    return `Rs. ${num.toLocaleString()}`;
}

/**
 * Builds a human-friendly display label.
 * "Grade 1" → "1st Grade", "Grade 2" → "2nd Grade", etc.
 * Custom names (e.g. "Montessori") are returned as-is.
 */
function _classDisplayLabel(name) {
    const m = name.match(/^Grade\s+(\d+)$/i);
    if (!m) return name;
    const n = parseInt(m[1], 10);
    const suffix = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
    return `${n}${suffix} Grade`;
}

/**
 * A student only counts toward "Pending" once a voucher has actually been
 * generated for them — either this month, or in some earlier month whose
 * balance is still unpaid. A student nobody has ever billed (no voucher
 * record in the backend at all) has nothing formally "pending"; showing
 * them in Pending/Defaulters before any voucher exists would flag students
 * as owing money for a bill that was never actually issued to them.
 * `getGeneratedVouchers()` is the backend-synced list (see
 * refreshGeneratedVouchersCache / ENDPOINTS.vouchers) — never localStorage.
 */
function _hasAnyGeneratedVoucher(studentId) {
    return getGeneratedVouchers().some(r => String(r.studentId) === String(studentId));
}

/**
 * BUGFIX — "Pending always shows 0": Pending used to be computed as
 * `totalGenerated - totalCollected`, where totalGenerated only counted
 * vouchers that had ALREADY been generated for the current month. Until an
 * admin actually clicks "Generate Monthly Fees" for the new month,
 * totalGenerated is 0 for everyone — so Pending showed Rs. 0 even when
 * dozens of students had real outstanding balances (unpaid arrears from
 * prior months, or this month's fee simply not yet invoiced). That made the
 * figure look "stuck at 0" essentially all the time except in the brief
 * window right after a bulk-generate.
 *
 * Fix: compute Pending the same way the Fee Defaulters page already does —
 * per student, using the LIVE voucher total (computeFeeBreakdown, which
 * already folds in real-time arrears whether or not this month's voucher
 * has been generated yet) minus whatever that student has actually paid
 * this month. Summing that across every billable student gives a true
 * real-time "Pending" figure that never depends on the Generate button
 * having been clicked.
 *
 * FEATURE — "Pending must only be of vouchers that are generated": on top
 * of the above, a student is only included here if a voucher has actually
 * been generated for them (this month, or an earlier month still carrying
 * an unpaid balance — see _hasAnyGeneratedVoucher). Otherwise a student
 * with no voucher at all would still show up as "pending" money nobody has
 * ever actually billed them for.
 */
function _computeRealtimePendingTotal(students) {
    const monthKey = getCurrentFeeMonthKey();
    let total = 0;
    students.forEach(s => {
        // BUGFIX — "delete a student and Pending/Total Revenue goes wrong":
        // this used to skip any non-billable (dropped/graduated) student
        // outright via isStudentBillable(), so a balance that was already
        // billed to a student before they were deleted just disappeared
        // from Pending instead of surfacing as money still owed. Money
        // already billed this month stays counted here regardless of the
        // student's current roster status — see getAllStudentsForFinanceTotals()
        // and the matching backend fix on /status-all.
        //
        // BUGFIX — "defaulter's old debt keeps re-billing every month
        // forever" (see the original note above) was fixed by requiring
        // isVoucherGenerated(studentId, monthKey) — an exact match for THIS
        // month — but that alone silently reintroduced the very bug the
        // ORIGINAL "Pending always shows 0" fix above exists to prevent: an
        // ACTIVE student who simply hasn't had this month's voucher
        // generated yet (the normal state for most of any month before
        // "Generate Monthly Fees" is clicked) was excluded here too, so
        // Pending dropped back to Rs. 0 for everyone the moment the
        // billing cycle rolled over to a month with no vouchers generated
        // yet — exactly the "stuck at 0" symptom this function was built
        // to eliminate in the first place.
        //
        // Fix: use the same live-vs-frozen decision the rest of this file
        // (Fee Defaulters' getFeeRowFinance/_computePendingMonths) already
        // makes via _resolveFeeMonthPlan — a student still on the active
        // roster is ALWAYS counted live here, Generate clicked or not
        // (restoring the original fix above); a dropped student is only
        // counted here if they were genuinely billed this exact month.
        // Once a month passes with no new voucher for a dropped student,
        // they stop being recomputed here — their real, unpaid,
        // already-billed balance from earlier months never disappears, it
        // just moves permanently onto the Fee Defaulters page instead of
        // also being double-counted (and endlessly re-inflated) here.
        const studentId = s.regNo || s.id;
        if (!_resolveFeeMonthPlan(s, monthKey).useLive) return;
        // BUGFIX — "late fee fine not working": payableNow, not voucherTotal
        // — see computeFeeBreakdown's isPastDue/payableNow BUGFIX — so a
        // student who's actually overdue with the grace period expired
        // shows up as owing the fine here too, not just on their printed
        // voucher.
        let feeTotal = 0;
        try { feeTotal = computeFeeBreakdown(s).payableNow; } catch (e) { feeTotal = Number(s.standardFee) || 0; }
        total += feeRemaining(feeTotal, getSettledThisMonth(s, monthKey));
    });
    return total;
}

/**
 * BUGFIX — "paying a Fee Defaulter doesn't update Collected": the header's
 * Collected figure used to be `students.reduce((sum, s) =>
 * sum + getPaidThisMonthAuthoritative(s, monthKey), ...)`, which only ever
 * sums a student's payments whose OWN monthKey equals the CURRENT fee
 * month. That's correct for money paid against THIS month's own bill, but
 * the Fee Defaulters page (openFdPayModal/submitFdPayment) intentionally —
 * and correctly — stamps a defaulter payment with the monthKey of whichever
 * OLDER bill it's actually settling (so that month's own remaining balance
 * drops to 0), never the current month's key. So any money collected from
 * a defaulter for an older month was real, on the books, and yet completely
 * invisible to this header forever — it never counted as "Collected"
 * anywhere on the dashboard.
 *
 * Fix: "Collected" here means real cash actually received DURING the
 * current billing period — not "payments filed under the current month's
 * bill". So this sums every payment (any student, any monthKey) whose own
 * payment timestamp falls inside the current billing period, using the
 * exact moment the period began (the "Move to Next Month" marker's
 * timestamp — see setFeeMonthOverride — or the 1st of the calendar month
 * when no override is active). A legacy payment row saved before the
 * `date` field existed falls back to matching monthKey directly, so old
 * data never silently vanishes from the total. This mirrors the backend's
 * own reasoning for switching Reports' revenue charts to the real
 * transaction date (see FinanceController#processPayment's
 * lastTransactionDate fix) — money is counted in the period it was
 * actually collected, regardless of which month's bill it happened to
 * settle. Per-bill figures (remaining balance, Paid/Partial/Pending status,
 * Fee Defaulters' own per-row Collected column) are untouched by this and
 * keep using getPaidThisMonthAuthoritative/monthKey exactly as before —
 * this is a separate, dashboard-level aggregate only.
 */
function _currentBillingPeriodStart(monthKey) {
    const vouchers = typeof getGeneratedVouchers === 'function' ? getGeneratedVouchers() : [];

    // Preferred: the "Move to Next Month" marker's own timestamp, when it's
    // the one that actually pushed the cycle onto THIS specific month.
    const marker = vouchers.find(r => r.key === FEE_MONTH_STATE_KEY);
    if (marker && marker.activeMonthKey === monthKey && marker.updatedAt) {
        const t = new Date(marker.updatedAt).getTime();
        if (!isNaN(t)) return t;
    }

    // BUGFIX — falling straight back to "the 1st of the calendar month
    // this key names" breaks the instant an admin has pushed the fee cycle
    // AHEAD of the real calendar (a normal, supported use of "Move to Next
    // Month" — e.g. the fee month is already January 2027 while the real
    // date is still in 2026). In that case the 1st of that future month is
    // still in the future, so every payment made today would look like it
    // happened BEFORE the period even started, and get silently excluded.
    // The earliest voucher actually generated for this month is real proof
    // of when this billing period actually started producing bills —
    // use that instead whenever it's available.
    const genTimes = vouchers
        .filter(r => r.monthKey === monthKey && r.generatedAt)
        .map(r => new Date(r.generatedAt).getTime())
        .filter(t => !isNaN(t));
    if (genTimes.length > 0) return Math.min.apply(null, genTimes);

    // Last resort — no override marker AND nothing generated for this
    // month yet: fall back to the 1st of the calendar month this key
    // names. Correct whenever the fee month simply IS the real calendar
    // month (the common case, and the only case this can still be wrong
    // for a manually-advanced cycle with zero vouchers generated yet —
    // which also means there is nothing to be "Collected" against it yet
    // anyway).
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, 1).getTime();
}

function _computeCollectedThisPeriod(students, monthKey) {
    const periodStart = _currentBillingPeriodStart(monthKey);
    let total = 0;
    students.forEach(s => {
        const studentId = s.regNo || s.id;
        const payments = Array.isArray(s.feePayments) ? s.feePayments : [];

        // This month's OWN bill: keep preferring the backend's persisted
        // paidAmount (it's what survives a page refresh — see
        // getPaidThisMonthAuthoritative's own docs), but never let it
        // under-report versus what's already visible locally this session
        // (e.g. a payment just made a moment ago, before the next backend
        // poll has landed). Same Math.max safety net getFeeRowFinance
        // already relies on elsewhere in this file.
        const localThisMonth = payments
            .filter(p => p.monthKey === monthKey)
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const backendThisMonth = (_studentFeeStatusMonthKey === monthKey && _studentFeeStatusCache[studentId])
            ? Number(_studentFeeStatusCache[studentId].paidAmount) || 0
            : 0;
        total += Math.max(localThisMonth, backendThisMonth);

        // Money collected THIS PERIOD against an OLDER bill — e.g. a Fee
        // Defaulters payment settling an earlier month's arrears
        // (openFdPayModal/submitFdPayment always stamps these with the
        // OLDER bill's own monthKey, never the current one, so the block
        // above never sees them). There's no bulk "every month at once"
        // status endpoint to check the backend for these, so local payment
        // history — always written regardless of backend reachability — is
        // the source of truth here, the same best-effort pattern this file
        // already uses throughout.
        payments
            .filter(p => p.monthKey !== monthKey)
            .forEach(p => {
                const paidAt = p.date ? new Date(p.date).getTime() : NaN;
                if (!isNaN(paidAt) && paidAt >= periodStart) {
                    total += Number(p.amount) || 0;
                }
            });
    });
    return total;
}

/**
 * Computes and paints the three header stat cards on the "Manage Student
 * Fees" page for THE CURRENT MONTH: Fee Generated (sum of this month's
 * generated voucher totals — an invoicing figure), Collected (sum of
 * payments recorded against this month), and Pending (the real-time total
 * still owed across every billable student — see _computeRealtimePendingTotal
 * above; independent of whether "Generate Monthly Fees" has run yet).
 * Called every time renderClassCardGrid() runs — i.e. on page load, class
 * navigation, and right after a voucher is generated or a payment is
 * recorded — so the figures always reflect the current month automatically
 * and roll over to the new month on their own once the calendar turns.
 */
function updateFeeStatsHeader() {
    const genEl = document.getElementById('fee-stat-generated');
    const colEl = document.getElementById('fee-stat-collected');
    const penEl = document.getElementById('fee-stat-pending');
    const totFineEl = document.getElementById('fee-stat-totalfine');
    if (!genEl || !colEl || !penEl) return;

    const monthKey = getCurrentFeeMonthKey();
    const monthLabel = getCurrentFeeMonthLabel();

    // FEATURE — "Generated" must show fee-only, never the fine: previously
    // this summed each voucher's snapshotted `voucherTotal`, which already
    // has that student's fine baked in (see recordVoucherGeneration), so a
    // student with a Rs.200 fine inflated this box by Rs.200 even though
    // it's meant to represent pure invoiced FEE. Each snapshot also stores
    // `fineAmount` separately (same source), so subtract it back out here —
    // the fine still shows up fully in Pending and Total with Fine below,
    // just not double-counted into Generated too.
    // BUGFIX — "delete a student and their Generated/Collected fees vanish":
    // this used to scope everything to getRealStudents() (active-roster
    // only), so the moment a student was soft-deleted mid-month, the
    // voucher that had genuinely already been generated/collected for them
    // this billing period disappeared from these totals — Total Revenue and
    // Net Profit went wrong along with it. Money already billed/collected
    // is a historical fact of this month, so it stays counted here
    // regardless of the student's current status — see
    // getAllStudentsForFinanceTotals() and the matching backend fix on
    // /status-all. (A NEW voucher can still never be generated for a
    // dropped student — that's still gated on the active roster wherever
    // "Generate" actually runs — so this can't resurrect billing for them,
    // it only stops already-real money from being erased.)
    let totalGenerated = 0;
    try {
        const billableIds = new Set(getAllStudentsForFinanceTotals().map(s => String(s.regNo || s.id || '')));
        totalGenerated = getGeneratedVouchers()
            .filter(r => r.monthKey === monthKey && billableIds.has(String(r.studentId)))
            .reduce((sum, r) => {
                const snap = r.snapshot || {};
                const voucherTotal = Number(snap.voucherTotal) || 0;
                const fineAmount = Number(snap.fineAmount) || 0;
                return sum + Math.max(0, voucherTotal - fineAmount);
            }, 0);
    } catch (e) { totalGenerated = 0; }

    let totalCollected = 0;
    try {
        const students = getAllStudentsForFinanceTotals();
        // See _computeCollectedThisPeriod's own docs — this now counts every
        // rupee actually received during the current billing period,
        // including a defaulter settling an older month's bill from the Fee
        // Defaulters page, not just payments filed under this month's own
        // monthKey.
        totalCollected = _computeCollectedThisPeriod(students, monthKey);
    } catch (e) { totalCollected = 0; }

    let totalPending = 0;
    try {
        const allStudents = getAllStudentsForFinanceTotals();
        totalPending = _computeRealtimePendingTotal(allStudents);
    } catch (e) { totalPending = 0; }

    // BUGFIX — "Total with Fine can be bigger than what was actually billed
    // this month": totalCollected (above) now deliberately counts ANY
    // payment received this period, including a Fee Defaulters payment
    // settling an OLDER month's arrears (see _computeCollectedThisPeriod) —
    // that's what makes the Collected card actually move when a defaulter
    // pays. But totalPending only ever covers students billed THIS month
    // (see _computeRealtimePendingTotal). Adding the two together mixed a
    // wider-scoped number with a narrower-scoped one, so paying off an old
    // defaulter could inflate "Total with Fine" past what this month's
    // billing actually adds up to, even though nothing new was billed.
    // Fix: keep totalCollected's broader scope for the Collected card
    // (unchanged, still what makes paying a defaulter move that number),
    // but compute "Total with Fine" from a matching, THIS-MONTH-ONLY
    // collected figure — same scope as totalPending — so the two always
    // describe the same billing period and the equation stays true.
    let currentMonthOnlyCollected = 0;
    try {
        const students = getAllStudentsForFinanceTotals();
        currentMonthOnlyCollected = students.reduce((sum, s) => sum + getPaidThisMonthAuthoritative(s, monthKey), 0);
    } catch (e) { currentMonthOnlyCollected = 0; }
    const totalWithFine = currentMonthOnlyCollected + totalPending;

    genEl.textContent = _fmtStatMoney(totalGenerated); genEl.title = `Rs. ${totalGenerated.toLocaleString()}`;
    colEl.textContent = _fmtStatMoney(totalCollected); colEl.title = `Rs. ${totalCollected.toLocaleString()}`;
    penEl.textContent = _fmtStatMoney(totalPending); penEl.title = `Rs. ${totalPending.toLocaleString()}`;
    if (totFineEl) { totFineEl.textContent = _fmtStatMoney(totalWithFine); totFineEl.title = `Rs. ${totalWithFine.toLocaleString()}`; }

    _renderAdvanceHeldNote('fee-stat-generated', 'fee-advance-held', getAllStudentsForFinanceTotals());

    const genLabel = document.getElementById('fee-stat-generated-label');
    const colLabel = document.getElementById('fee-stat-collected-label');
    const penLabel = document.getElementById('fee-stat-pending-label');
    const totFineLabel = document.getElementById('fee-stat-totalfine-label');
    if (genLabel) genLabel.textContent = `Generated · ${monthLabel}`;
    if (colLabel) colLabel.textContent = `Collected · ${monthLabel}`;
    if (penLabel) penLabel.textContent = `Pending · ${monthLabel}`;
    if (totFineLabel) totFineLabel.textContent = `Total with Fine · ${monthLabel}`;
}

/**
 * Same idea as updateFeeStatsHeader(), but scoped to a single class — used
 * in the per-class fee table view. Called every time renderFees() runs
 * (class selection, after generating a voucher, after recording a payment),
 * so it always reflects the current month for that class automatically.
 */
function updateClassFeeStats(className) {
    const genEl = document.getElementById('class-fee-stat-generated');
    const colEl = document.getElementById('class-fee-stat-collected');
    const penEl = document.getElementById('class-fee-stat-pending');
    const totFineEl = document.getElementById('class-fee-stat-totalfine');
    if (!genEl || !colEl || !penEl) return;

    const monthKey = getCurrentFeeMonthKey();
    const monthLabel = getCurrentFeeMonthLabel();

    // See updateFeeStatsHeader() above — Generated/Collected/Pending all
    // now include a class's dropped/archived students too (money already
    // billed/collected this month is a historical fact that must survive a
    // later deletion), matching the school-wide totals.
    let totalGenerated = 0;
    try {
        const billableIds = new Set(getAllStudentsForFinanceTotals()
            .filter(s => feeClassMatches(s, className))
            .map(s => String(s.regNo || s.id || '')));
        totalGenerated = getGeneratedVouchers()
            .filter(r => r.monthKey === monthKey && (isAllFeeClasses(className) || r.studentClass === className)
                && billableIds.has(String(r.studentId)))
            .reduce((sum, r) => {
                const snap = r.snapshot || {};
                const voucherTotal = Number(snap.voucherTotal) || 0;
                const fineAmount = Number(snap.fineAmount) || 0;
                return sum + Math.max(0, voucherTotal - fineAmount);
            }, 0);
    } catch (e) { totalGenerated = 0; }

    let totalCollected = 0;
    try {
        const students = getAllStudentsForFinanceTotals()
            .filter(s => feeClassMatches(s, className));
        // See updateFeeStatsHeader() / _computeCollectedThisPeriod's own
        // docs — counts real cash received this billing period, including a
        // defaulter paying off an older month's bill from the Fee
        // Defaulters page, not just payments filed under this month's key.
        totalCollected = _computeCollectedThisPeriod(students, monthKey);
    } catch (e) { totalCollected = 0; }

    let totalPending = 0;
    try {
        const classStudents = getAllStudentsForFinanceTotals()
            .filter(s => feeClassMatches(s, className));
        totalPending = _computeRealtimePendingTotal(classStudents);
    } catch (e) { totalPending = 0; }

    // See updateFeeStatsHeader() above — same reasoning, scoped to this class.
    const totalWithFine = totalCollected + totalPending;

    genEl.textContent = _fmtStatMoney(totalGenerated); genEl.title = `Rs. ${totalGenerated.toLocaleString()}`;
    colEl.textContent = _fmtStatMoney(totalCollected); colEl.title = `Rs. ${totalCollected.toLocaleString()}`;
    penEl.textContent = _fmtStatMoney(totalPending); penEl.title = `Rs. ${totalPending.toLocaleString()}`;
    if (totFineEl) { totFineEl.textContent = _fmtStatMoney(totalWithFine); totFineEl.title = `Rs. ${totalWithFine.toLocaleString()}`; }

    _renderAdvanceHeldNote('class-fee-stat-generated', 'class-fee-advance-held',
        getAllStudentsForFinanceTotals().filter(s => feeClassMatches(s, className)));

    const genLabel = document.getElementById('class-fee-stat-generated-label');
    const colLabel = document.getElementById('class-fee-stat-collected-label');
    const penLabel = document.getElementById('class-fee-stat-pending-label');
    const totFineLabel = document.getElementById('class-fee-stat-totalfine-label');
    if (genLabel) genLabel.textContent = `Generated · ${monthLabel}`;
    if (colLabel) colLabel.textContent = `Collected · ${monthLabel}`;
    if (penLabel) penLabel.textContent = `Pending · ${monthLabel}`;
    if (totFineLabel) totFineLabel.textContent = `Total with Fine · ${monthLabel}`;
}

/**
 * Renders the class-card-grid from whatever classes are stored in
 * localStorage under 'edu_class_configs' (written by settings.js).
 * Falls back to the original set of 5 default classes if nothing is saved.
 * Called once on DOMContentLoaded AND again when showPage('page-student-fees')
 * is triggered, so the grid always stays in sync with settings changes.
 */
/**
 * Renders the class-card-grid from _classConfigsCache — the in-memory
 * mirror of GET {SETTINGS_API_BASE}/{schoolId} (see refreshClassConfigsCache()).
 * Called once on DOMContentLoaded AND again when showPage('page-student-fees')
 * is triggered, so the grid always stays in sync with Settings changes.
 *
 * If this renders blank, it means _classConfigsCache is empty — check the
 * Network tab for a failed/404 GET to {SETTINGS_API_BASE}/{schoolId}
 * (that route needs to exist and return this school's settings, including
 * a classes array), or confirm classes have actually been saved on the
 * Settings page for this school. The two failure modes are shown as
 * distinct messages below so it's obvious which one you're hitting instead
 * of just a blank grid.
 */
function renderClassCardGrid() {
    updateFeeStatsHeader();

    const grid = document.getElementById('class-card-grid');
    if (!grid) return;

    let classes = Array.isArray(_classConfigsCache) ? _classConfigsCache : [];

    if (classes.length === 0) {
        const schoolId = getCurrentSchoolId();
        grid.innerHTML = !schoolId
            ? `<p class="search-empty" style="grid-column:1/-1;">
                 <i class="fas fa-triangle-exclamation"></i>
                 No school session found — log in again to load classes.
               </p>`
            : `<p class="search-empty" style="grid-column:1/-1;">
                 <i class="fas fa-triangle-exclamation"></i>
                 Couldn't load classes from the server. Open the browser console —
                 if you see "GET ${SETTINGS_API_BASE}/${schoolId}" failing, that
                 backend route needs to exist and return this school's settings;
                 otherwise, add classes on the Settings page first.
               </p>`;
        return;
    }

    // Cards use the exact same markup as the Attendance page's class cards
    // (.class-card / .class-name / .class-meta / .class-count). The voucher
    // generation status dot is kept on top, since that's Finance-specific.
    const billableAll = getRealStudents().filter(isStudentBillable);
    const classCardHTML = (name, label, sectionsText, count, badge, onclickName) => {
        const safeName = SSX.jsStr(onclickName);
        return `<div class="class-card" onclick="selectClassForFees('${safeName}')">
                    ${badge}
                    <div class="class-name">${escapeHtml(label)}</div>
                    <div class="class-meta">Sections: ${escapeHtml(sectionsText)}</div>
                    <div class="class-count"><i class="fas fa-users"></i> ${count} students</div>
                    <button type="button" class="btn-global-action btn-feelist card-feelist" onclick="event.stopPropagation(); openFeeListModal('${safeName}')">
                        <i class="fas fa-clipboard-list"></i> <span data-i18n="fin.printFeeList">Print Fees List</span>
                    </button>
                </div>`;
    };

    const allSectionsCount = new Set(billableAll.map(s => s.section).filter(Boolean)).size;
    const allCard = classCardHTML(
        ALL_FEE_CLASSES_KEY,
        'All Classes',
        `${classes.length} classes` + (allSectionsCount ? ` · ${allSectionsCount} sections` : ''),
        billableAll.length,
        _classVoucherBadgeHTML(ALL_FEE_CLASSES_KEY),
        ALL_FEE_CLASSES_KEY
    );

    grid.innerHTML = allCard + classes.map((cls, i) => {
        const name     = (cls.name || 'Class ' + (i + 1)).trim();
        const label    = _classDisplayLabel(name);
        const sections = String(cls.sections || '').split(',').map(x => x.trim()).filter(Boolean);
        const count    = billableAll.filter(s => s.studentClass === name).length;
        return classCardHTML(name, label, sections.length ? sections.join(', ') : 'A', count, _classVoucherBadgeHTML(name), name);
    }).join('');
    if (window.AdminI18n) window.AdminI18n.apply(grid);
}

/**
 * Switcher function for Finance Modules
 */
let currentFeeClassName = null;

// Special "class" value for the All Classes card: shows every active student
// in one list. Everything that scopes by class goes through feeClassMatches().
const ALL_FEE_CLASSES_KEY = '__ALL_CLASSES__';
function isAllFeeClasses(className) { return className === ALL_FEE_CLASSES_KEY; }
function feeClassMatches(student, className) {
    return isAllFeeClasses(className) || student.studentClass === className;
}
function feeClassTitle(className) {
    return isAllFeeClasses(className) ? 'All Classes' : className;
}

function selectClassForFees(className) {
    currentFeeStatusFilter = 'all';
    const _srch = document.getElementById('fee-search-input');
    if (_srch) _srch.value = '';
    // 1. Toggle UI Views
    document.getElementById('class-selection-view').style.display = 'none';
    document.getElementById('class-student-list-view').style.display = 'block';

    // Hide the page-wide monthly totals while inside a specific class —
    // the class already shows its own scoped totals right below its title,
    // so keeping both visible was redundant. The Back button (to the main
    // fees page) stays untouched since it lives outside the stats row.
    const topStatsRow = document.getElementById('fee-stats-row');
    const statsHeader = document.querySelector('.fee-stats-header');
    if (topStatsRow) topStatsRow.style.display = 'none';
    if (statsHeader) statsHeader.style.display = 'none';

    // 2. Set Title
    document.getElementById('selected-class-title').innerText = `Fee Records: ${feeClassTitle(className)}`;
    currentFeeClassName = className;
    
    // 3. Render Students
    renderFees(className);
}
function backToClassSelection() {
    document.getElementById('class-selection-view').style.display = 'block';
    document.getElementById('class-student-list-view').style.display = 'none';
    currentFeeClassName = null;
    _feeRenderToken++;   // stop any still-loading fee pages

    // Restore the page-wide monthly totals now that we're back at the
    // class-grid level (no single class is selected anymore).
    const topStatsRow = document.getElementById('fee-stats-row');
    const statsHeader = document.querySelector('.fee-stats-header');
    if (topStatsRow) topStatsRow.style.display = '';
    if (statsHeader) statsHeader.style.display = '';

    // Refresh badges in case anything was generated while inside the class view
    renderClassCardGrid();
}

// ... rest of the existing renderFees and filterByClass functions remain the same ...

/**
 * VOUCHER PREVIEW LOGIC
 */
let currentVoucherStudentId = null;
let currentVoucherStudentName = null;
// BUGFIX — "fine not adding up in voucher": `student.backendFine` was only ever
// set on the local, in-memory `student` object inside viewVoucher(). Every other
// function (like the inline voucher editor) re-reads the student fresh from
// localStorage, where that fine value never existed — so it silently read as 0.
// Caching the last-fetched fine here lets other flows see the real value.
let currentVoucherFineAmount = 0;
let currentVoucherFineReason = '';
// Whether the voucher currently open in the modal is a combined Family
// Voucher (multiple siblings) rather than a single student's voucher.
// The inline editor only knows how to edit one student, so Edit stays
// hidden whenever this is true — see openVoucherEditModal().
let currentVoucherIsFamily = false;

// When the inline editor is opened for ONE child from inside a Family
// Voucher, these remember which student originally anchored that family
// group (i.e. the student viewVoucher() was called with) so Save can
// rebuild the same combined Family Voucher afterwards instead of dropping
// the admin into that one child's single voucher. Cleared whenever the
// editor is opened from a normal (non-family) voucher.
let ievFamilyReturnId = null;
let ievFamilyReturnName = null;

let _voucherViewSeq = 0;
async function viewVoucher(studentId, fullName, isPaidBill = false) {
    // 1. Validation
    if (!studentId || studentId === "null") {
        showFinanceToast("Invalid Student ID.", 'error');
        return;
    }

    // 2. Get the base student profile from local storage
    const students = getRealStudents();
    let student = findStudentExact(students, studentId, fullName);
    
    if (!student) { 
        showFinanceToast('Student profile not found in local cache.', 'error'); 
        return; 
    }

    const monthKey = getCurrentFeeMonthKey();

    // Family Voucher: siblings open as the one combined voucher they are printed as.
    const key = _pvCombineSiblingsEnabled() ? _familyKey(student) : null;
    const siblings = key ? students.filter(s => isStudentBillable(s) && _familyKey(s) === key) : [];
    const familyGroup = siblings.length > 1 ? siblings : null;
    const group = familyGroup || [student];

    const target = document.getElementById('voucher-render-target');
    const overlay = document.getElementById('voucher-modal-overlay');
    const editBtn = document.getElementById('edit-voucher-btn');
    const setButtons = disabled => {
        [editBtn, document.getElementById('share-voucher-btn')].forEach(btn => { if (btn) btn.disabled = disabled; });
        document.querySelectorAll('.voucher-modal-actions .btn-primary').forEach(btn => { btn.disabled = disabled; });
    };

    // Another voucher opened, or this one closed: late answers must not draw over it.
    const mySeq = ++_voucherViewSeq;
    const stillOpen = () => mySeq === _voucherViewSeq && overlay && overlay.style.display !== 'none';

    let shownHtml = null;
    const draw = () => {
        currentVoucherStudentId = studentId;
        currentVoucherStudentName = fullName;
        currentVoucherIsFamily = !!familyGroup;
        // One child being paid does not make the whole family's voucher paid.
        const paid = isPaidBill && (!familyGroup || familyGroup.every(s => studentPendingThisMonth(s, monthKey) <= 0));
        let html;
        if (familyGroup) {
            html = buildFamilyVoucherHTML(familyGroup);
        } else {
            // Kept for the voucher editor, which reads the student fresh.
            const f = computeFeeBreakdown(student);
            currentVoucherFineAmount = f.fineAmount || 0;
            currentVoucherFineReason = f.fineReason || student.backendFineReason || '';
            html = buildVoucherHTML(student);
        }
        if (paid) {
            html = `
                <div style="position:relative;">
                    ${html}
                    ${buildPaidStampHTML(familyGroup ? _familyPaidDateLabel(familyGroup, monthKey) : getFeePaidDateLabel(student, monthKey))}
                </div>`;
        }
        const { voucherCopies } = getVoucherPrintSettings();
        const shown = voucherCopies + '|' + html;
        if (shown !== shownHtml && target) { target.innerHTML = html; showVoucherCopies(target); shownHtml = shown; }
        if (editBtn) {
            // The editor works on one student, and a paid bill cannot be edited.
            editBtn.style.display = (familyGroup || paid) ? 'none' : 'inline-flex';
            editBtn.setAttribute('data-paid-locked', paid ? '1' : '0');
        }
        setButtons(false);
    };

    // PERFORMANCE — the voucher used to wait for the fee status, then the photo token, then the
    // student's whole record, one after another, before anything was shown. It is now drawn at once
    // from the data already on the page (refreshed every 10 seconds); the server is asked in the
    // background and the voucher is redrawn only if something is different.
    try {
        const status = Promise.all(group.map(s => syncStudentFineFromBackend(s, monthKey))).catch(() => {});
        if (overlay) overlay.style.display = 'flex';
        if (_studentFeeStatusMonthKey !== monthKey) {
            // Opened before this month's fee data arrived: give it a moment, never longer.
            setButtons(true);
            if (target) {
                target.innerHTML = `
                    <div class="voucher-loading-state">
                        <i class="fas fa-spinner fa-spin voucher-loading-spinner"></i>
                        <span>Loading voucher…</span>
                    </div>`;
            }
            await Promise.race([status, new Promise(done => setTimeout(done, 2500))]);
            if (!stillOpen()) return;
        }
        draw();

        const redraw = () => { if (stillOpen()) { try { draw(); } catch (e) { console.error('Voucher redraw failed:', e); } } };
        status.then(redraw);
        // Voucher Management may have been changed on another tab or device since the last refresh.
        _settingsFetchPromise = null;
        refreshLatefeeConfigCache().then(redraw);
        if (!familyGroup) ensureStudentPhotoLoaded(student).then(redraw);
    } catch (err) {
        console.error("Voucher Rendering Error:", err);
        if (target && shownHtml === null) {
            target.innerHTML = `
                <div class="voucher-loading-state">
                    <i class="fas fa-exclamation-triangle" style="color:#dc2626;"></i>
                    <span>Couldn't load the voucher. Please close and try again.</span>
                </div>`;
        }
        setButtons(false);
    }
}

/** The voucher window shows the copies chosen in Settings > Voucher Management (1-4, with their
 *  names, Student copy first). Builders always make a School + Student copy; see pvExpandCopies(). */
function showVoucherCopies(target) {
    const { voucherCopies, voucherPages } = getVoucherPrintSettings();
    // Three copies on one page print side by side, so they are shown that way too.
    const three = voucherCopies === 3 && voucherPages === 1 && !getThermalWidth();
    const box = target.closest('.voucher-modal-box');
    if (box) box.classList.toggle('is-three', three);
    target.querySelectorAll('.voucher-sheet').forEach(sheet => {
        sheet.classList.toggle('pv-three', three);
        const list = pvExpandCopies(sheet, voucherCopies);
        const stamp = sheet.querySelector(':scope > .paid-stamp-overlay');
        sheet.replaceChildren(...list);
        if (stamp) sheet.appendChild(stamp);
    });
}

function openVoucherEditModal() {
    const editBtn = document.getElementById('edit-voucher-btn');
    if (editBtn && editBtn.getAttribute('data-paid-locked') === '1') return; // Paid bills cannot be edited
    if (currentVoucherIsFamily) return; // Family Vouchers combine multiple students — use the per-child pencil icon instead (see editFamilyVoucherChild)
    // Opened from a normal, single-student voucher — make sure no stale
    // "return to family" state carries over from a previous session.
    ievFamilyReturnId = null;
    ievFamilyReturnName = null;
    if (currentVoucherStudentId) {
        openInlineVoucherEditor(currentVoucherStudentId, currentVoucherStudentName);
    }
}

// BUGFIX — "Edit Voucher doesn't work on a Family Voucher": the top Edit
// button is intentionally hidden for combined Family Vouchers (the inline
// editor only ever knew how to edit one student), which left admins with
// no way at all to correct a single child's fees on a combined voucher.
// Each child's block in buildFamilyVoucherHTML() now has its own pencil
// icon that calls this — it opens the same inline editor for just that
// child, and remembers which student the Family Voucher was opened with
// so Save can rebuild the combined view again afterwards.
function editFamilyVoucherChild(childId, childName) {
    if (!childId) { showFinanceToast('Student not found.', 'error'); return; }
    ievFamilyReturnId = currentVoucherStudentId;
    ievFamilyReturnName = currentVoucherStudentName;
    openInlineVoucherEditor(childId, childName);
}

function closeVoucherModal() {
    document.getElementById('voucher-modal-overlay').style.display = 'none';
    // Close share popup if open
    const popup = document.getElementById('voucher-share-popup');
    if (popup) popup.classList.remove('open');
}

/* ============================================
   SHARE VOUCHER — Online Share Options
   ============================================ */
function shareVoucherOnline() {
    // Directly share the voucher as an image (Web Share API on mobile / supported browsers,
    // automatic download fallback elsewhere). No popup, no extra options.
    _showShareToast('<i class="fas fa-spinner fa-spin"></i> Preparing voucher image…');

    function doShare() {
        const target = document.getElementById('voucher-render-target');
        if (!target) { _showShareToast('Voucher not found.'); return; }

        // Capture only the Student Copy
        const allCopies = Array.from(target.querySelectorAll('.voucher-copy'));
        const studentCopy = allCopies.find(c => c.querySelector('.voucher-copy-tag.tag-green')) || allCopies[0];
        const hidden = allCopies.filter(c => c !== studentCopy);
        hidden.forEach(c => { c.style.display = 'none'; });

        // BUGFIX (Family Voucher edit): the per-child pencil icon is a screen-only
        // control (see .voucher-child-edit-btn) — @media print hides it for actual
        // printing, but html2canvas doesn't honor print media rules, so without this
        // it would otherwise show up baked into the shared/downloaded image.
        const editBtns = target.querySelectorAll('.voucher-child-edit-btn');
        editBtns.forEach(b => b.style.display = 'none');

        html2canvas(target, {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
        }).then(canvas => {
            hidden.forEach(c => { c.style.display = ''; });
            editBtns.forEach(b => b.style.display = '');

            const students = getRealStudents();
            const student  = findStudentExact(students, currentVoucherStudentId, currentVoucherStudentName);
            const safeName = (student?.fullName || 'student').replace(/\s+/g,'-');
            const fileName = `voucher-${safeName}.png`;

            canvas.toBlob(async (blob) => {
                if (!blob) { _showShareToast('Image capture failed.'); return; }
                const file = new File([blob], fileName, { type: 'image/png' });

                // App / phone / desktop: native share sheet, Web Share or download, whichever exists
                if (window.SoftSchoolShare) {
                    const r = await window.SoftSchoolShare.shareBlob(blob, fileName, {
                        title: 'Fee Voucher',
                        text: `Fee Voucher — ${student?.fullName || ''}`
                    });
                    if (r === 'shared')    _showShareToast('<i class="fas fa-check"></i> Voucher shared!');
                    else if (r === 'saved') _showShareToast('<i class="fas fa-check"></i> Voucher image downloaded!');
                    return;
                }

                // Try native share-with-file
                if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
                    try {
                        await navigator.share({
                            files: [file],
                            title: 'Fee Voucher',
                            text: `Fee Voucher — ${student?.fullName || ''}`
                        });
                        _showShareToast('<i class="fas fa-check"></i> Voucher shared!');
                        return;
                    } catch (err) {
                        // user cancelled or share failed — fall back to download
                    }
                }

                // Fallback: download the image
                const link = document.createElement('a');
                link.download = fileName;
                link.href = canvas.toDataURL('image/png');
                link.click();
                _showShareToast('<i class="fas fa-check"></i> Voucher image downloaded!');
            }, 'image/png');
        }).catch(() => {
            hidden.forEach(c => { c.style.display = ''; });
            editBtns.forEach(b => b.style.display = '');
            _showShareToast('Image capture failed. Try Print instead.');
        });
    }

    if (typeof html2canvas !== 'undefined') {
        doShare();
    } else {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
        script.onload  = doShare;
        script.onerror = () => _showShareToast('Could not load image library.');
        document.head.appendChild(script);
    }
}

function _showShareToast(message) {
    let toast = document.getElementById('voucher-share-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'voucher-share-toast';
        toast.className = 'share-toast';
        document.body.appendChild(toast);
    }
    toast.innerHTML = message;
    toast.classList.add('visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('visible'), 2800);
}

/* ===================== DUAL-COPY PRINT LAYOUT ENGINE ===================== */
const PV_MARGIN_MM = 12;
const PV_GAP_MM = 20;
const PV_PAGE_W_MM = 210;
const PV_PAGE_H_MM = 297;
const PV_PORTRAIT_CONTENT_W = PV_PAGE_W_MM - 2 * PV_MARGIN_MM;
const PV_PORTRAIT_CONTENT_H = PV_PAGE_H_MM - 2 * PV_MARGIN_MM;
const PV_LANDSCAPE_CONTENT_W = PV_PAGE_H_MM - 2 * PV_MARGIN_MM;
const PV_LANDSCAPE_CONTENT_H = PV_PAGE_W_MM - 2 * PV_MARGIN_MM;
const PV_MIN_SCALE = 0.55;
// Extra clearance kept free at the bottom/right of the usable area so the
// second (bottom) copy — and specifically its closing note + signature line —
// never rides into the page edge. Covers two things CSS alone can't measure:
// the gap between our off-screen measurement and the real print render, and
// the browser's own default print header/footer (date/URL/page-number),
// which is drawn inside the page margin and can eat into it if the margin
// is too tight. If this runs out, even by a hair, the browser silently
// spills the remainder onto a genuinely blank next page that shows nothing
// but its own header line — so this is kept generous on purpose.
const PV_SAFETY_MM = 20;
// A screen (off-screen measurer) render and the browser's actual print
// render aren't pixel-identical — print font metrics, sub-pixel rounding,
// etc. can make the real thing a couple of percent taller than what we
// measured. Treating every measurement as this much bigger than it really
// is means a voucher that's right on the edge gets shifted into the
// shrink-to-fit path (with real headroom) instead of being printed at full
// size with zero margin for error.
const PV_RENDER_VARIANCE = 1.035;

const PV_PORTRAIT_FIT_H = PV_PORTRAIT_CONTENT_H - PV_SAFETY_MM;
const PV_LANDSCAPE_FIT_W = PV_LANDSCAPE_CONTENT_W - PV_SAFETY_MM;
const PV_LANDSCAPE_FIT_H = PV_LANDSCAPE_CONTENT_H - PV_SAFETY_MM;

function pvPxToMm(px) { return px * 25.4 / 96; }

/** Undoes any scale-wrapping / per-copy shrinking from a previous run so
 *  preparePrintLayout() can be called repeatedly (e.g. once explicitly +
 *  once on 'beforeprint') without stacking transforms. */
function pvResetScaling(printArea) {
    pvResetMultiCopy(printArea);
    printArea.querySelectorAll('.voucher-sheet').forEach(sheet => {
        sheet.style.marginLeft = '';
        sheet.style.marginRight = '';
    });
    printArea.querySelectorAll('.voucher-copy').forEach(copy => {
        copy.style.transform = '';
        copy.style.transformOrigin = '';
        copy.style.width = '';
    });
    printArea.querySelectorAll('.pv-scale-wrap').forEach(wrap => {
        const sheet = wrap.querySelector(':scope > .voucher-sheet');
        if (sheet) {
            sheet.style.transform = '';
            sheet.style.transformOrigin = '';
            sheet.style.width = '';
            wrap.parentNode.insertBefore(sheet, wrap);
        }
        wrap.remove();
    });
    printArea.querySelectorAll('.pv-copy-scale-wrap').forEach(wrap => {
        const copy = wrap.querySelector(':scope > .voucher-copy');
        if (copy) {
            copy.style.transform = '';
            copy.style.transformOrigin = '';
            copy.style.width = '';
            wrap.parentNode.insertBefore(copy, wrap);
        }
        wrap.remove();
    });
}

/** Measures one .voucher-copy (School/Student copy, or one child copy of a
 *  Family Voucher) off-screen and returns its natural size in millimetres. */
function pvMeasureCopy(measurer, copyEl) {
    const clone = copyEl.cloneNode(true);
    clone.style.margin = '0';
    clone.style.transform = 'none';
    measurer.innerHTML = '';
    measurer.appendChild(clone);
    const rect = clone.getBoundingClientRect();
    return { h: pvPxToMm(rect.height), w: pvPxToMm(rect.width) };
}

/** Like pvMeasureCopy, but lays the copy out at exactly `widthMm` wide. */
function pvMeasureCopyAt(measurer, copyEl, widthMm) {
    const clone = copyEl.cloneNode(true);
    clone.style.margin = '0';
    clone.style.transform = 'none';
    clone.style.width = widthMm + 'mm';
    measurer.innerHTML = '';
    measurer.appendChild(clone);
    const rect = clone.getBoundingClientRect();
    return { h: pvPxToMm(rect.height), w: pvPxToMm(rect.width) };
}

/** Lays out ONE voucher sheet (its School Copy + Student/Family copies) so
 *  they always land on a single physical A4 page — first by trying to
 *  stack (or, for a lone single-voucher print job, sit side-by-side in
 *  landscape) at full size, then by shrinking the whole block to fit, and
 *  finally — only if even a shrunk block would be unreadable — by giving
 *  each copy its OWN dedicated page. In that last case every copy is still
 *  individually measured and scaled down if needed, so a copy can never
 *  itself spill a line onto a second sheet of paper.
 *
 *  Each voucher's .voucher-sheet is laid out independently (not against a
 *  batch-wide measurement) — this is what stops one oversized Family
 *  Voucher from forcing every other, shorter voucher in the same print run
 *  to shrink or split unnecessarily, and vice versa. */
function pvLayoutSheet(sheet, measurer, allowLandscape) {
    const copies = Array.from(sheet.children).filter(el => el.classList.contains('voucher-copy'));
    sheet.classList.remove('pv-stack', 'pv-side-by-side', 'pv-separate');
    if (copies.length === 0) return 'portrait';

    let maxH = 0, maxW = 0;
    copies.forEach(copy => {
        const { h, w } = pvMeasureCopy(measurer, copy);
        if (h > maxH) maxH = h;
        if (w > maxW) maxW = w;
    });
    // Pad the measurement itself (see PV_RENDER_VARIANCE) so every fit
    // decision below already has real headroom, not just a hair's width.
    maxH *= PV_RENDER_VARIANCE;
    maxW *= PV_RENDER_VARIANCE;

    const gapTotal = PV_GAP_MM * (copies.length - 1);
    const stackedHmm = maxH * copies.length + gapTotal;
    const sideBySideWmm = maxW * copies.length + gapTotal;

    let orientation = 'portrait', layoutClass = 'pv-stack', scale = 1, boxWmm = maxW, boxHmm = stackedHmm;

    if (stackedHmm <= PV_PORTRAIT_FIT_H) {
        // Fits stacked on a single portrait page at full size, with clearance to spare.
        orientation = 'portrait';
        layoutClass = 'pv-stack';
    } else {
        const fitsLandscapeNatural = allowLandscape && sideBySideWmm <= PV_LANDSCAPE_FIT_W && maxH <= PV_LANDSCAPE_FIT_H;
        const scalePortrait = PV_PORTRAIT_FIT_H / stackedHmm;
        const scaleLandscape = allowLandscape ? Math.min(PV_LANDSCAPE_FIT_W / sideBySideWmm, PV_LANDSCAPE_FIT_H / maxH) : 0;

        if (fitsLandscapeNatural) {
            // Fits side-by-side on a single landscape page at full size.
            orientation = 'landscape';
            layoutClass = 'pv-side-by-side';
            boxWmm = sideBySideWmm;
            boxHmm = maxH;
        } else if (scalePortrait >= PV_MIN_SCALE && scalePortrait >= scaleLandscape) {
            // Shrink-to-fit on portrait keeps every copy stacked and legible.
            orientation = 'portrait';
            layoutClass = 'pv-stack';
            scale = scalePortrait;
        } else if (scaleLandscape >= PV_MIN_SCALE) {
            // Shrink-to-fit on landscape keeps every copy side-by-side.
            orientation = 'landscape';
            layoutClass = 'pv-side-by-side';
            scale = scaleLandscape;
            boxWmm = sideBySideWmm;
            boxHmm = maxH;
        } else {
            // Even shrunk it would be too small to read — give each copy its own page instead.
            orientation = 'portrait';
            layoutClass = 'pv-separate';
        }
    }

    sheet.classList.add(layoutClass);

    // Portrait prints: Student Copy on top, School Copy at the bottom.
    // (Landscape side-by-side keeps School left / Student right.)
    if (orientation === 'portrait' && layoutClass !== 'pv-side-by-side') {
        const studentCopy = copies.find(el => el.querySelector('.voucher-copy-tag.tag-green'));
        if (studentCopy && sheet.firstElementChild !== studentCopy) {
            sheet.insertBefore(studentCopy, sheet.firstElementChild);
        }
    }

    if (layoutClass === 'pv-separate') {
        // Splitting onto separate pages only solves the problem if each
        // individual copy also fits within ONE page on its own — a tall
        // Family Voucher copy (many children) can still be taller than a
        // full page by itself. Re-measure and scale each copy independently
        // so no copy ever breaks across two sheets of paper.
        copies.forEach(copy => {
            const raw = pvMeasureCopy(measurer, copy);
            const copyHmm = raw.h * PV_RENDER_VARIANCE;
            const copyWmm = raw.w * PV_RENDER_VARIANCE;
            const fitScale = Math.min(1, PV_PORTRAIT_FIT_H / copyHmm, PV_PORTRAIT_CONTENT_W / copyWmm);
            if (fitScale < 0.999) {
                const wrap = document.createElement('div');
                wrap.className = 'pv-copy-scale-wrap';
                wrap.style.width = (copyWmm * fitScale) + 'mm';
                wrap.style.height = (copyHmm * fitScale) + 'mm';
                wrap.style.margin = '0 auto';
                copy.parentNode.insertBefore(wrap, copy);
                wrap.appendChild(copy);
                copy.style.width = copyWmm + 'mm';
                copy.style.transform = `scale(${fitScale})`;
                copy.style.transformOrigin = 'top left';
            }
        });
        return orientation;
    }

    // Horizontally center the block on the page. When the block is at full
    // natural size it already spans the page's printable width, so this
    // only visibly kicks in once the content is scaled down.
    if (scale < 0.999) {
        const wrap = document.createElement('div');
        wrap.className = 'pv-scale-wrap';
        wrap.style.width = (boxWmm * scale) + 'mm';
        wrap.style.height = (boxHmm * scale) + 'mm';
        wrap.style.margin = '0 auto';
        sheet.parentNode.insertBefore(wrap, sheet);
        wrap.appendChild(sheet);
        sheet.style.width = boxWmm + 'mm';
        sheet.style.transform = `scale(${scale})`;
        sheet.style.transformOrigin = 'top left';
    } else {
        sheet.style.marginLeft = 'auto';
        sheet.style.marginRight = 'auto';
    }

    return orientation;
}

/* ===================== MULTI-COPY PRINT LAYOUT =====================
 * Used when Settings > Fees & Finance > Student Fees > Voucher Management is set to
 * anything other than the original "2 copies on 1 page" (that keeps the dual-copy
 * engine above, unchanged).
 *
 *   voucherCopies 1-4 : Student / + School / + Bank / + Office copy
 *   voucherPages  1-4 : the copies are shared out over this many A4 pages,
 *                       earlier pages first (3 copies on 2 pages = 2 + 1)
 *
 * Every page is laid out on its own: each grid that can hold its copies (stacked,
 * side by side, 2 × 2) is tried, and the one that lets the copies print largest wins.
 * The whole job uses one orientation (A4 portrait or landscape, whichever keeps the
 * smallest page in the job largest), because a print job has a single page size.
 * The vouchers are built with a School + Student copy; extra copies are clones of
 * the School copy with their own label, and unwanted ones are hidden, so every
 * voucher builder (single, family, custom fee) works without changes.
 * ==================================================================== */
// Label colour by copy position (names come from getVoucherCopyNames()).
const PV_COPY_TAG_CLASS = ['tag-green', 'tag-blue', 'tag-amber', 'tag-purple'];
const PV_MULTI_GAP_MM = 8;        // cutting space between copies on one page
const PV_TAG_ROOM_MM = 5;         // the copy label sits on the top border and sticks out above it
const PV_MULTI_MIN_SCALE = 0.42;  // smaller than this is hard to read — that voucher gets one more page
// Widths (mm) a copy may be laid out at. When copies share a row, a narrower copy (its text
// wraps a little, so it gets taller) usually prints much LARGER than a full-width copy shrunk
// to fit, and fills the page instead of leaving its bottom half empty.
const PV_LAYOUT_WIDTHS_MM = [186, 170, 155, 140, 125];
// Three side by side: a third of a landscape page. Narrow columns with the compact .pv-three styles.
const PV_THREE_WIDTHS_MM = [125, 115, 105, 95, 86];
// Grids that can hold n copies: [columns, rows]
const PV_GRIDS = {
    1: [[1, 1]],
    2: [[1, 2], [2, 1]],
    3: [[3, 1]],                      // always side by side, on landscape paper
    4: [[1, 4], [2, 2], [4, 1]],
};

/** How many copies go on each page: 3 copies on 2 pages → [2, 1]. */
function pvPagePlan(copies, pages) {
    const out = [];
    let left = copies;
    for (let p = pages; p > 0; p--) {
        const n = Math.ceil(left / p);
        out.push(n);
        left -= n;
    }
    return out;
}

function pvFitArea(orientation) {
    return orientation === 'landscape'
        ? { w: PV_LANDSCAPE_FIT_W, h: PV_LANDSCAPE_FIT_H }
        : { w: PV_PORTRAIT_CONTENT_W, h: PV_PORTRAIT_FIT_H };
}

/** Best grid for n copies on one page. `sizes` = the copy measured at each layout
 *  width [{ w, h }] (mm); every grid is tried at every width and the one that prints
 *  the copies largest wins (a wider copy wins a tie — it is the voucher's natural look). */
function pvBestGrid(n, sizes, orientation) {
    const area = pvFitArea(orientation);
    // Side by side needs the whole width; only a page's height has to keep the safety room.
    if (n === 3 && orientation === 'landscape') area.w = PV_LANDSCAPE_CONTENT_W - 2;
    let best = null;
    sizes.forEach(({ w, h }) => {
        PV_GRIDS[n].forEach(([cols, rows]) => {
            const boxW = cols * w + (cols - 1) * PV_MULTI_GAP_MM;
            const boxH = PV_TAG_ROOM_MM + rows * h + (rows - 1) * PV_MULTI_GAP_MM;
            const scale = Math.min(1, area.w / boxW, area.h / boxH);
            if (!best || scale > best.scale + 0.005) best = { cols, rows, boxW, boxH, scale, copyW: w };
        });
    });
    return best;
}

/** Pages for one voucher. Starts at the chosen page count and only adds a page when
 *  the copies would otherwise be too small to read (e.g. a very long Family Voucher). */
function pvPlanSheet(sizes, copies, pages, orientation) {
    for (let p = pages; p <= copies; p++) {
        const counts = pvPagePlan(copies, p);
        const grids = counts.map(n => pvBestGrid(n, sizes, orientation));
        const minScale = Math.min(...grids.map(g => g.scale));
        if (minScale >= PV_MULTI_MIN_SCALE || p === copies) return { counts, grids, minScale };
    }
}

/** Makes the sheet hold exactly `copies` labelled copies, in print order. */
function pvExpandCopies(sheet, copies) {
    const originals = Array.from(sheet.querySelectorAll(':scope > .voucher-copy'));
    originals.forEach((c, i) => { if (c.dataset.pvOrder === undefined) c.dataset.pvOrder = String(i); });
    const student = originals.find(c => c.querySelector('.voucher-copy-tag.tag-green')) || originals[originals.length - 1];
    const school  = originals.find(c => c !== student) || student;

    const names = getVoucherCopyNames();
    const list = names.slice(0, copies).map((label, i) => {
        if (i === 0) return student;                         // copy 1 = the Student copy
        if (i === 1 && school !== student) return school;    // copy 2 = the School copy
        const clone = school.cloneNode(true);
        clone.removeAttribute('data-pv-order');
        clone.dataset.pvClone = '1';
        const tag = clone.querySelector('.voucher-copy-tag');
        if (tag) {
            tag.textContent = label;
            tag.classList.remove('tag-blue', 'tag-green');
            tag.classList.add(PV_COPY_TAG_CLASS[i]);
        }
        return clone;
    });
    originals.forEach(c => { if (!list.includes(c)) c.classList.add('pv-hidden-copy'); });
    return list;
}

/** Undoes pvLayoutMultiCopy() so the layout can be worked out again (it runs once
 *  explicitly and once more on 'beforeprint'). */
function pvResetMultiCopy(printArea) {
    printArea.querySelectorAll('.pv-pair-line').forEach(el => el.classList.remove('pv-pair-line'));
    printArea.querySelectorAll('.voucher-sheet.pv-multi').forEach(sheet => {
        sheet.querySelectorAll('.voucher-copy[data-pv-clone], .paid-stamp-overlay[data-pv-clone]').forEach(c => c.remove());
        const originals = Array.from(sheet.querySelectorAll('.voucher-copy'))
            .sort((a, b) => (+a.dataset.pvOrder || 0) - (+b.dataset.pvOrder || 0));
        originals.forEach(c => {
            c.classList.remove('pv-hidden-copy');
            c.style.width = '';
        });
        const stamp = sheet.querySelector('.paid-stamp-overlay');
        sheet.prepend(...originals);
        sheet.querySelectorAll('.pv-page-wrap').forEach(w => w.remove());
        if (stamp) sheet.appendChild(stamp);
        sheet.classList.remove('pv-multi');
    });
}

/** Lays out every voucher sheet with `copies` copies over `pages` pages.
 *  Returns the page orientation for the whole job. */
function pvLayoutMultiCopy(sheets, measurer, copies, pages) {
    const three = copies === 3 && pages === 1;
    if (three) measurer.classList.add('pv-three');       // measured with the styles it prints with
    const jobs = sheets.map(sheet => {
        sheet.classList.remove('pv-stack', 'pv-side-by-side', 'pv-separate');
        const list = pvExpandCopies(sheet, copies);
        // Every copy of a voucher has the same content, so one copy is measured — at each
        // layout width. Height gets the print-render headroom; width does not need it (a
        // copy is laid out at exactly the column width it is given and its text wraps).
        sheet.classList.toggle('pv-three', three);
        const sizes = (three ? PV_THREE_WIDTHS_MM : PV_LAYOUT_WIDTHS_MM).map(w => {
            const m = pvMeasureCopyAt(measurer, list[0], w);
            return { w, h: m.h * PV_RENDER_VARIANCE };
        });
        return { sheet, list, sizes };
    });

    // One orientation for the whole job: the one whose smallest page prints largest.
    // Landscape has to be clearly better to win, so plain jobs stay portrait.
    const score = (orientation) => Math.min(...jobs.map(j => pvPlanSheet(j.sizes, copies, pages, orientation).minScale));
    const orientation = three || score('landscape') > score('portrait') * 1.03 ? 'landscape' : 'portrait';

    jobs.forEach(({ sheet, list, sizes }) => {
        const plan = pvPlanSheet(sizes, copies, pages, orientation);
        sheet.classList.add('pv-multi');
        const stamp = sheet.querySelector(':scope > .paid-stamp-overlay');
        const wraps = [];
        let next = 0;
        plan.counts.forEach((n, i) => {
            const g = plan.grids[i];
            // The wrap is sized to the SCALED page so the browser reserves exactly that
            // much paper (a transform alone does not shrink an element's layout box).
            const wrap = document.createElement('div');
            wrap.className = 'pv-page-wrap';
            wrap.style.width  = (g.boxW * g.scale) + 'mm';
            wrap.style.height = (g.boxH * g.scale) + 'mm';
            const page = document.createElement('div');
            page.className = 'pv-page';
            page.style.width = g.boxW + 'mm';
            page.style.paddingTop = PV_TAG_ROOM_MM + 'mm';
            page.style.gridTemplateColumns = `repeat(${g.cols}, ${g.copyW}mm)`;
            page.style.gap = PV_MULTI_GAP_MM + 'mm';
            if (g.scale < 0.999) {
                page.style.transform = `scale(${g.scale})`;
                page.style.transformOrigin = 'top left';
            }
            list.slice(next, next + n).forEach(copy => page.appendChild(copy));
            next += n;
            wrap.appendChild(page);
            sheet.appendChild(wrap);
            wraps.push(wrap);
        });
        // Each page of this voucher starts on a new sheet of paper; the break after the
        // last one is left to the existing break between vouchers.
        wraps.slice(0, -1).forEach(w => { w.style.breakAfter = 'page'; w.style.pageBreakAfter = 'always'; });
        // The PAID stamp is centred on its parent — put one on every page of this voucher.
        if (stamp && wraps.length) {
            wraps[0].appendChild(stamp);
            wraps.slice(1).forEach(w => {
                const extra = stamp.cloneNode(true);
                extra.dataset.pvClone = '1';
                w.appendChild(extra);
            });
        }
    });

    return orientation;
}

/* ===================== TWO STUDENTS ON ONE PAGE =====================
 * Settings > Voucher Management > "Print 2 Students on 1 Page" (2 copies only). Used when a
 * batch of single vouchers is printed: printStudentsSequentially() marks those sheets with
 * data-pv-pair. Each student gets one half of the paper, both copies side by side, and the
 * page break between the two becomes a cutting line at the exact middle of the sheet.
 * ==================================================================== */
const PV_PAIR_LINE_MM = 8;          // height of the strip that holds the cutting line
const PV_PAIR_MIN_SCALE = 0.5;      // smaller than this is hard to read: that student gets a full page
const PV_PAIR_WIDTHS_MM = [186, 170, 155, 140, 125];

/** Whether batches of single vouchers are printed two students to a page. */
function isTwoStudentsPerPage() {
    return !getThermalWidth() && (_latefeeConfigCache || {}).voucherTwoPerPage === true && getVoucherPrintSettings().voucherCopies === 2;
}

/** Both copies side by side in half a page: the layout width that prints them largest. */
function pvBestHalf(sizes, orientation) {
    const paper = orientation === 'landscape' ? PV_PAGE_W_MM : PV_PAGE_H_MM;
    const { w } = pvFitArea(orientation);
    const topH = paper / 2 - PV_MARGIN_MM - PV_PAIR_LINE_MM / 2;
    const maxH = topH - PV_SAFETY_MM;     // the lower half also has to stay clear of the page end
    let best = null;
    sizes.forEach(size => {
        const boxW = size.w * 2 + PV_MULTI_GAP_MM, boxH = PV_TAG_ROOM_MM + size.h;
        const scale = Math.min(1, w / boxW, maxH / boxH);
        if (!best || scale > best.scale + 0.005) best = { cols: 2, boxW, boxH, scale, copyW: size.w };
    });
    return Object.assign(best, { topH, maxH });
}

function pvLayoutPairs(sheets, measurer) {
    const jobs = sheets.map(sheet => {
        sheet.classList.remove('pv-stack', 'pv-side-by-side', 'pv-separate');
        const list = pvExpandCopies(sheet, 2);
        measurer.className = 'pv-half';       // measured with the same compact styles it prints with
        const sizes = PV_PAIR_WIDTHS_MM.map(w => ({ w, h: pvMeasureCopyAt(measurer, list[0], w).h * PV_RENDER_VARIANCE }));
        return { sheet, list, sizes };
    });
    const fits = (j, o) => pvBestHalf(j.sizes, o).scale >= PV_PAIR_MIN_SCALE;
    // The orientation in which more students fit two to a page, then the one that prints them larger.
    const score = o => {
        const ok = jobs.filter(j => fits(j, o));
        return { n: ok.length, scale: ok.length ? Math.min(...ok.map(j => pvBestHalf(j.sizes, o).scale)) : 0 };
    };
    const p = score('portrait'), l = score('landscape');
    const orientation = l.n > p.n || (l.n === p.n && l.scale > p.scale * 1.03) ? 'landscape' : 'portrait';

    const place = ({ sheet, list }, g, heightMm) => {
        sheet.classList.add('pv-multi');
        const wrap = document.createElement('div');
        wrap.className = 'pv-page-wrap pv-half';
        wrap.style.height = heightMm + 'mm';
        const box = document.createElement('div');
        box.style.width = (g.boxW * g.scale) + 'mm';
        box.style.height = (g.boxH * g.scale) + 'mm';
        const page = document.createElement('div');
        page.className = 'pv-page';
        page.style.width = g.boxW + 'mm';
        page.style.paddingTop = PV_TAG_ROOM_MM + 'mm';
        page.style.gridTemplateColumns = `repeat(${g.cols}, ${g.copyW}mm)`;
        page.style.gap = PV_MULTI_GAP_MM + 'mm';
        page.style.transform = `scale(${g.scale})`;
        page.style.transformOrigin = 'top left';
        list.forEach(copy => page.appendChild(copy));
        box.appendChild(page);
        wrap.appendChild(box);
        sheet.appendChild(wrap);
    };

    for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i], next = jobs[i + 1];
        if (!fits(job, orientation)) {
            // Too long for half a page (many fee rows): a page of its own, as large as possible.
            const g = pvBestGrid(2, job.sizes, orientation);
            place(job, g, g.boxH * g.scale);
            continue;
        }
        const g = pvBestHalf(job.sizes, orientation);
        place(job, g, g.topH);
        if (!next || !fits(next, orientation)) continue;     // last one, or the next needs a full page
        const gap = job.sheet.nextElementSibling;            // the page break between the two students
        if (gap && gap.classList.contains('print-page-break')) gap.classList.add('pv-pair-line');
        const g2 = pvBestHalf(next.sizes, orientation);
        place(next, g2, g2.maxH);
        i++;
    }
    return orientation;
}

/* ===================== THERMAL PAPER =====================
 * Settings > Voucher Management > Voucher Printing > Thermal Paper (80 or 58 mm roll).
 * The same voucher markup is printed as a narrow black and white slip (.pv-thermal in
 * manage-finance.css); every copy is its own page, so the printer can cut after each.
 * The page size is left to the printer (size: auto). A size set here that the driver does not have
 * makes Chrome centre the slip on the driver's own paper, which can be metres long: the printer then
 * feeds blank paper first. It also hides "Paper size" in the print window.
 * ==================================================================== */
/** Width of the thermal roll in mm, or 0 when vouchers are printed on A4. */
function getThermalWidth() {
    const m = /^thermal(80|58)$/.exec((_latefeeConfigCache || {}).voucherPaper || '');
    return m ? Number(m[1]) : 0;
}

/** Paper of the fee receipt ('receiptPaperStudent') or salary slip ('receiptPaperStaff'), from Settings >
 *  Receipt Printing. Until it is set there, the same paper as the vouchers. */
function getReceiptPaper(key) {
    const paper = (_latefeeConfigCache || {})[key];
    if (/^(a4|thermal80|thermal58)$/.test(paper || '')) return paper;
    return getThermalWidth() ? 'thermal' + getThermalWidth() : 'a4';
}

const THERMAL_PAGE_RULE = 'size: auto !important; margin: 0 !important;';

function pvResetThermal(printArea) {
    printArea.classList.remove('pv-thermal', 'pv-thermal-58');
    printArea.style.maxWidth = '';
    printArea.querySelectorAll('.pv-slip-add').forEach(el => el.remove());
    printArea.querySelectorAll('.pv-last-slip').forEach(el => el.classList.remove('pv-last-slip'));
}

/** Adds the parts only a slip has. Everything added carries .pv-slip-add, so pvResetThermal() can remove it. */
function pvDressSlip(copy, stamp) {
    const part = (cls, html) => {
        const el = document.createElement('div');
        el.className = 'pv-slip-add ' + cls;
        el.innerHTML = html;
        return el;
    };
    const cfg = _latefeeConfigCache || {};
    const contact = [cfg.schoolAddress, cfg.schoolPhone && 'Ph: ' + cfg.schoolPhone].filter(v => String(v || '').trim());
    const header = copy.querySelector('.voucher-header');
    if (header) {
        if (contact.length) header.appendChild(part('slip-contact', contact.map(escapeHtml).join('<br>')));
        header.appendChild(part('slip-title', copy.classList.contains('voucher-copy-family') ? 'FAMILY FEE VOUCHER' : 'FEE VOUCHER'));
    }
    // The amount to pay, large and in a frame. The row it comes from is hidden on slips.
    const row = copy.querySelector('.voucher-total-ontime');
    if (row) {
        const m = /^(.*?)\s*(?:\((.*)\))?$/.exec(row.cells[0].textContent.trim());
        const foot = row.closest('tfoot');
        foot.parentNode.insertBefore(part('slip-total',
            `<span>${escapeHtml(m[1])}</span><b>${escapeHtml(row.cells[row.cells.length - 1].textContent.trim())}</b>${m[2] ? `<small>${escapeHtml(m[2])}</small>` : ''}`), foot);
    }
    // A paid voucher's stamp lies over the whole A4 sheet: here every slip says PAID in plain text.
    if (stamp) {
        const paid = part('slip-paid', stamp.innerHTML);
        const footer = copy.querySelector('.voucher-footer');
        copy.insertBefore(paid, footer);
    }
    copy.appendChild(part('slip-end', 'Printed ' + escapeHtml(new Date().toLocaleString('en-GB',
        { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }))));
}

/** Lays the job out for the roll. */
function pvLayoutThermal(printArea, sheets, width, copies) {
    const classes = width === 58 ? ['pv-thermal', 'pv-thermal-58'] : ['pv-thermal'];
    printArea.classList.add(...classes);
    printArea.style.maxWidth = width + 'mm';             // narrower when the driver's page is (e.g. 72 mm)
    sheets.forEach(sheet => {
        const list = pvExpandCopies(sheet, copies);
        sheet.classList.remove('pv-stack', 'pv-side-by-side', 'pv-separate');
        sheet.classList.add('pv-multi');                 // pvResetMultiCopy() undoes this layout too
        const stamp = sheet.querySelector('.paid-stamp-overlay')
            || (sheet.parentElement !== printArea && sheet.parentElement.querySelector('.paid-stamp-overlay'));
        list.forEach(copy => {
            pvDressSlip(copy, stamp);
            sheet.appendChild(copy);                     // print order
        });
    });
    const slips = printArea.querySelectorAll('.voucher-copy:not(.pv-hidden-copy)');
    if (slips.length) slips[slips.length - 1].classList.add('pv-last-slip');
}

/** Decides page orientation + per-voucher layout so every voucher — a
 *  regular single voucher or a combined Family Voucher — always prints its
 *  School Copy and Student Copy on ONE physical A4 sheet, with no line
 *  ever spilling onto a following page; if a voucher is simply too tall to
 *  share one page even shrunk, its two copies are each given their own
 *  dedicated page instead. Runs automatically right before every
 *  window.print() call (see the 'beforeprint' listener below and the
 *  explicit calls in each print* function), so nobody ever has to open the
 *  browser's print dialog and manually fix paper size, margins, orientation,
 *  or "pages per sheet" — it's already correct by the time the dialog opens. */
function preparePrintLayout() {
    const printArea = document.getElementById('voucher-print-area');
    if (!printArea) return;

    pvResetScaling(printArea);
    pvResetThermal(printArea);

    const sheets = Array.from(printArea.querySelectorAll('.voucher-sheet'));
    if (sheets.length === 0) return;

    const measurer = document.createElement('div');
    measurer.style.cssText = `position:fixed; top:0; left:-10000px; visibility:hidden; width:${PV_PORTRAIT_CONTENT_W}mm;`;
    document.body.appendChild(measurer);

    // Every voucher already starts on its own fresh page (see the
    // '.print-page-break' divs printStudentsSequentially() inserts between
    // students), so each .voucher-sheet's layout can be decided completely
    // independently of every other one in the batch. A single-voucher print
    // job (exactly one sheet — e.g. printing/previewing one student or one
    // family) is free to switch the whole page to landscape if that fits
    // better; a multi-voucher batch keeps every sheet in portrait so the
    // whole job shares one consistent, correctly-sized page.
    const allowLandscape = sheets.length === 1;
    let orientation = 'portrait';
    const vp = getVoucherPrintSettings();
    const roll = getThermalWidth();
    let pageRule = '';
    if (roll) {
        pvLayoutThermal(printArea, sheets, roll, vp.voucherCopies);
        pageRule = THERMAL_PAGE_RULE;
    } else if (sheets.length > 1 && sheets.every(sheet => sheet.dataset.pvPair === '1')) {
        orientation = pvLayoutPairs(sheets, measurer);
    } else if (vp.voucherCopies === 2 && vp.voucherPages === 1) {
        // Original layout: School + Student copy on one A4 page.
        sheets.forEach(sheet => {
            if (pvLayoutSheet(sheet, measurer, allowLandscape) === 'landscape') orientation = 'landscape';
        });
    } else {
        // Copies / pages chosen in Settings > Voucher Management.
        orientation = pvLayoutMultiCopy(sheets, measurer, vp.voucherCopies, vp.voucherPages);
    }

    document.body.removeChild(measurer);

    let styleTag = document.getElementById('pv-dynamic-page-style');
    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = 'pv-dynamic-page-style';
        document.head.appendChild(styleTag);
    }
    styleTag.textContent = `@media print { @page { ${pageRule || `size: A4 ${orientation} !important; margin: ${PV_MARGIN_MM}mm !important;`} } }`;

    return { orientation };
}
window.addEventListener('beforeprint', preparePrintLayout);

/** Prints what is in #voucher-print-area: on the printer chosen in Settings for this kind of paper
 *  (direct-print.js), or with the browser's print window. */
async function printPrintArea(kind, paper) {
    if (!(await DirectPrint.print(kind, paper))) window.print();
}
const voucherPaperNow = layout => ({ roll: getThermalWidth(), landscape: !!layout && layout.orientation === 'landscape' });

function printVoucherFromModal() {
    const content = document.getElementById('voucher-render-target').innerHTML;
    const printArea = document.getElementById('voucher-print-area');
    printArea.innerHTML = content;
    // The print layout makes the extra copies itself.
    printArea.querySelectorAll('.voucher-copy[data-pv-clone]').forEach(c => c.remove());
    printPrintArea('voucher', voucherPaperNow(preparePrintLayout()));
}

/**
 * Shared fee calculation — used by both the student table and the voucher,
 * so totals and discounts always match.
 */
// BUGFIX — "Expected Fees drops the moment a fine is paid": this used to
// zero the fine out (`isMonthlyFeePaid(cached) ? 0 : ...`) the instant the
// bill was fully settled, which pulled the fine straight back out of
// computeFeeBreakdown()'s voucherTotal — so Expected Fees / "Total with
// Fine" visibly SHRANK right after a fine got paid, even though it had
// genuinely been billed and genuinely collected.
//
// Fix: prefer the backend's `totalFineCharged` — a running total of every
// fine ever added to this month's ledger that the backend NEVER reduces
// (see Finance.totalFineCharged / FinanceController#addFine) — so the fine
// stays in Expected Fees permanently, for the rest of this billing month,
// regardless of payment status. Falls back to the older `fineAmount` field
// only when talking to a cache/backend that predates totalFineCharged.
// Pending still correctly reaches 0 once the bill is paid — that comes from
// remainingBalance (netPayable - paidAmount), not from this fine amount
// disappearing.
function getCurrentStudentBackendFine(student) {
    const studentId = student.regNo || student.id;
    const currentMonthKey = getCurrentFeeMonthKey();
    const cached = _studentFeeStatusMonthKey === currentMonthKey
        ? _studentFeeStatusCache[studentId]
        : null;

    if (cached && cached.totalFineCharged != null) {
        return {
            amount: Number(cached.totalFineCharged) || 0,
            reason: cached.fineReason || ''
        };
    }

    // The status-all cache is populated during page startup and is also
    // refreshed after payments. Prefer it whenever it has a fineAmount field:
    // it is the persisted amount for this billing month.
    if (cached && Object.prototype.hasOwnProperty.call(cached, 'fineAmount')) {
        return {
            amount: Number(cached.fineAmount) || 0,
            reason: cached.fineReason || ''
        };
    }

    // A fine fetched for another month must never leak into this month's
    // voucher. Older in-memory records without a month marker remain
    // backwards-compatible and are treated as current.
    if (student.backendFineMonthKey && student.backendFineMonthKey !== currentMonthKey) {
        return { amount: 0, reason: '' };
    }

    return {
        amount: Number(student.backendFine) || 0,
        reason: student.backendFineReason || ''
    };
}

/**
 * How much of this month's bill was already settled on or before `deadline`
 * (payments + on-the-spot discounts, by their own payment date — a backdated
 * payment counts on the day it was really made). A payment with no usable
 * date gets the benefit of the doubt. If the backend knows of more money
 * than the local payment list (e.g. after a page reload), the surplus is
 * dated by the backend's last payment date.
 */
function _amountSettledByDeadline(student, monthKey, deadline) {
    const studentId = student.regNo || student.id;
    const limit = deadline.getTime();
    const local = (Array.isArray(student.feePayments) ? student.feePayments : [])
        .filter(p => p.monthKey === monthKey);

    let localTotal = 0, onTime = 0;
    local.forEach(p => {
        const amt = Number(p.amount) || 0;
        localTotal += amt;
        const t = p.date ? new Date(p.date).getTime() : NaN;
        if (isNaN(t) || t <= limit) onTime += amt;
    });

    const rec = (_studentFeeStatusMonthKey === monthKey) ? _studentFeeStatusCache[studentId] : null;
    const backendPaid = rec ? (Number(rec.paidAmount) || 0) + _spotDiscountFromLedger(rec, studentId, monthKey) : 0;
    if (backendPaid > localTotal + 0.01) {
        const t = rec.payDate
            ? new Date(rec.payDate).getTime()
            : (rec.lastTransactionDate ? new Date(rec.lastTransactionDate).getTime() : NaN);
        if (isNaN(t) || t <= limit) onTime += (backendPaid - localTotal);
    }
    return onTime;
}

// ============================================================================
// FEATURE — "Fine Waived Off": let the admin waive a student's LATE FINE for a
// month while taking a payment (Pay Bill screen).
//
// The late fine is derived on this page (see isPastDue in computeFeeBreakdown),
// it is not a row in the backend ledger. A waiver is therefore a small record
// "student X, month Y: late fine waived" that computeFeeBreakdown() checks.
//
// SOURCE OF TRUTH = the backend (FinanceController):
//   POST   /waive-late-fine                  { regNo, monthKey, amount, reason }
//   DELETE /waive-late-fine/{regNo}/{monthKey}
//   GET    /late-fine-waivers/{monthKey}     -> [{ regNo, monthKey, amount, reason, date }]
// The GET result is cached in _lateFineWaiverCache (refreshed together with the
// fee-status cache) so computeFeeBreakdown() can stay synchronous.
//
// localStorage is only a FALLBACK: if the backend can't be reached when a
// waiver is saved, it is kept on this device so the fine is still waived here,
// and the admin is told it did not sync.
//   fallback record: { amount, reason, date }   key: "<regNo>|<monthKey>"
// ============================================================================
const LATE_FINE_WAIVER_LS_KEY = 'edu_late_fine_waivers';
let _lateFineWaiverCache = { monthKey: '', map: {} };   // map: regNo -> waiver

function _lateWaiverStorageKey() {
    let sid = '';
    try { sid = getCurrentSchoolId() || ''; } catch (e) {}
    return LATE_FINE_WAIVER_LS_KEY + (sid ? ':' + sid : '');
}
function _readLateFineWaivers() {
    try {
        const raw = localStorage.getItem(_lateWaiverStorageKey());
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
}
function _writeLateFineWaivers(map) {
    try { localStorage.setItem(_lateWaiverStorageKey(), JSON.stringify(map)); } catch (e) {}
}
function _lateWaiverKey(student, monthKey) {
    return String((student && (student.regNo || student.id)) || '') + '|' + monthKey;
}
function _lateWaiverRegNo(student) {
    return String((student && (student.regNo || student.id)) || '');
}

/** Loads this month's waivers from the backend into the cache. Keeps the old cache if the call fails. */
async function refreshLateFineWaiverCache(monthKey) {
    const data = await _backendGet(API_BASE, `/late-fine-waivers/${encodeURIComponent(monthKey)}`);
    if (Array.isArray(data)) {
        const map = {};
        data.forEach(w => { if (w && w.regNo != null) map[String(w.regNo)] = w; });
        _lateFineWaiverCache = { monthKey, map };
    }
}

/** The waiver record for this student + month, or null. Backend first, local fallback second. */
function getLateFineWaiver(student, monthKey) {
    if (!student || !monthKey) return null;
    if (_lateFineWaiverCache.monthKey === monthKey) {
        const w = _lateFineWaiverCache.map[_lateWaiverRegNo(student)];
        if (w) return w;
    }
    return _readLateFineWaivers()[_lateWaiverKey(student, monthKey)] || null;
}

/** Saves a waiver. Resolves to true when the backend stored it, false when only this device did. */
async function setLateFineWaiver(student, monthKey, amount, reason) {
    const regNo = _lateWaiverRegNo(student);
    const amt = Number(amount) || 0;
    const res = await apiRequest('/waive-late-fine', 'POST', { regNo, monthKey, amount: amt, reason: reason || '' });
    const map = _readLateFineWaivers();
    if (res) {
        // Stored on the server — make it visible immediately and drop any stale local copy.
        if (_lateFineWaiverCache.monthKey !== monthKey) _lateFineWaiverCache = { monthKey, map: {} };
        _lateFineWaiverCache.map[regNo] = res;
        delete map[_lateWaiverKey(student, monthKey)];
        _writeLateFineWaivers(map);
        return true;
    }
    map[_lateWaiverKey(student, monthKey)] = { amount: amt, reason: reason || '', date: new Date().toISOString() };
    _writeLateFineWaivers(map);
    return false;
}

/** Removes a waiver everywhere. Resolves to true when the backend confirmed it. */
async function clearLateFineWaiver(student, monthKey) {
    const regNo = _lateWaiverRegNo(student);
    const res = await apiRequest('/waive-late-fine/' + encodeURIComponent(regNo)
        + '/' + encodeURIComponent(monthKey), 'DELETE');
    if (_lateFineWaiverCache.monthKey === monthKey) delete _lateFineWaiverCache.map[regNo];
    const map = _readLateFineWaivers();
    delete map[_lateWaiverKey(student, monthKey)];
    _writeLateFineWaivers(map);
    return !!res;
}

function computeFeeBreakdown(s) {
    const today = new Date();
    // The month label on the voucher comes from the same stored fee-month key
    // the rest of the ledger uses (arrears roll-over, fine lookup, netPayable),
    // never from the raw calendar date — so a voucher always prints the month
    // its numbers actually belong to, even if the calendar has moved on and
    // the admin hasn't pressed "Move to Next Month" yet.
    const [feeYear, feeMonth] = getCurrentFeeMonthKey().split('-').map(Number);
    const monthLabel = feeMonthDisplayLabel(getCurrentFeeMonthKey(), 'en-GB');
    const regNo = s.regNo || s.id;

    /*
     * A generated voucher is an accounting snapshot. If Settings changes a
     * class fee after this month's voucher has been generated, the existing
     * voucher must continue to show the amount that was actually issued.
     * When no voucher exists for the current billing month, use the student's
     * current standardFee; this is what makes the new Settings amount start
     * on the next voucher.
     *
     * Older voucher records may not contain a tuitionFee snapshot, so they
     * safely fall back to the current student value.
     */
    const generatedVoucher = typeof getVoucherRecord === 'function'
        ? getVoucherRecord(regNo, getCurrentFeeMonthKey())
        : null;
    const snapshotTuitionFee = generatedVoucher
        && generatedVoucher.snapshot
        && generatedVoucher.snapshot.tuitionFee != null
        ? Number(generatedVoucher.snapshot.tuitionFee)
        : null;

    // Core Charges
    const tuitionFee   = snapshotTuitionFee != null
        ? snapshotTuitionFee
        : (Number(s.standardFee) || 0);
    const transportFee = Number(s.transportFee)  || 0;
    const otherFee     = Number(s.otherFee)      || 0;
    
    // Unpaid fines for this billing month.  This comes from the persisted
    // Finance ledger/status cache, not from a stale student object. A fine
    // settled in Fine Records is therefore removed from the voucher total and
    // from the red unpaid-fine line immediately.
    const backendFine = getCurrentStudentBackendFine(s);
    const fineFromBackend = backendFine.amount;
    const fineReasonFromBackend = backendFine.reason;

    // Specific Discounts from Student Profile
    const tDisc   = Number(s.tuitionDiscount)   || 0;
    const trDisc  = Number(s.transportDiscount) || 0;
    const sibDisc = Number(s.siblingDiscount)   || 0;

    // BUGFIX — "arrears sometimes show, sometimes don't": `s.arrears` is only
    // ever refreshed at the moment "Generate Voucher" is clicked (see
    // recordVoucherGeneration). Before that click happens for the current
    // month, `s.arrears` is whatever was last written — which could be last
    // month's figure, a manual edit from weeks ago, or 0 if never set. That
    // stale value was being shown on the voucher preview, the fee table, and
    // the Pay Bill screen alike, so the same student could look like they
    // owed a different arrears amount depending only on whether "Generate"
    // had been clicked yet this month.
    // Fix: once a voucher record already exists for THIS month, trust the
    // persisted `s.arrears` (it's the locked-in snapshot, and may have been
    // deliberately overridden via the "Edit Voucher" screen). Otherwise —
    // i.e. any time we're previewing/paying before generation — compute the
    // real outstanding balance live from payment history so it's always
    // accurate.
    const regNoForArrears = s.regNo || s.id;
    const arrears = isVoucherGenerated(regNoForArrears)
        ? (Number(s.arrears) || 0)
        : computeOutstandingArrears(s);

    // BUGFIX — "Edit Voucher" changes were silently discarded: previously this
    // function never looked at `s.otherFeesData` / `s.voucherCustomFees`, which
    // is exactly what the inline voucher editor (ievSave) persists. That meant
    // editing rows in "Edit Voucher" had zero effect on the real voucher total —
    // only the Arrears field (read directly below) actually changed anything.
    // Now, when a custom edited breakdown exists, it fully replaces the base
    // tuition/transport/other charges for the total calculation, while fines
    // and arrears keep being layered on top exactly as before.
    // BUGFIX — "discount/custom voucher edits carry into next month": the
    // custom rows and one-time discount saved via "Add to Voucher" used to
    // stay flagged active (`voucherCustomFees === true`) until the admin
    // actually clicked "Generate Monthly Fees" for the new month — but that
    // click can happen days after the calendar rolls over. In that gap,
    // every live read of the voucher (Pay Fee screen, print preview, the
    // fee table) still applied LAST month's one-time discount/custom rows
    // as if they belonged to the new month too. `voucherCustomFeesMonth`
    // (stamped by saveFeesToVoucher) records which month a saved edit
    // actually belongs to, so it only ever applies for that one month —
    // regardless of when "Generate" is eventually clicked.
    let customRows = null;
    // Rows saved without a month (old records) count only while this month's voucher exists:
    // generating a voucher always clears them, so they were typed on that very voucher.
    const customEditIsCurrentMonth = s.voucherCustomFeesMonth
        ? s.voucherCustomFeesMonth === getCurrentFeeMonthKey()
        : !!generatedVoucher;
    if (s.voucherCustomFees === true && customEditIsCurrentMonth) {
        try {
            const parsed = JSON.parse(s.otherFeesData || '[]');
            if (Array.isArray(parsed) && parsed.length > 0) customRows = parsed;
        } catch (e) { customRows = null; }
    }
    const isCustom = !!customRows;

    // Create a list of active discounts for the UI (only meaningful in the
    // non-custom/base mode — custom rows already carry their own per-row
    // discount, so we don't want to subtract it a second time here).
    const activeDiscounts = [];
    if (!isCustom) {
        if (tDisc > 0) activeDiscounts.push({ label: 'Tuition Concession', amount: tDisc });
        if (trDisc > 0) activeDiscounts.push({ label: 'Transport Discount', amount: trDisc });
        if (sibDisc > 0) activeDiscounts.push({ label: 'Sibling Discount', amount: sibDisc });
    }

    // An edited voucher already lists these among its own rows.
    const customCharges = isCustom ? [] : getVoucherCustomCharges(s);

    const baseCharges   = isCustom
        ? customRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
        : (tuitionFee + transportFee + otherFee + customChargeTotal(customCharges));
    const baseDiscounts = isCustom
        ? customRows.reduce((sum, r) => sum + (Number(r.discount) || 0), 0)
        : (tDisc + trDisc + sibDisc);

    // BUGFIX — "discount not working": saveFeesToVoucher() (the "Add to
    // Voucher" bulk-discount field) has always written `voucherBulkDiscount`
    // onto the student record, and the modal's own live preview (atvRecalc)
    // subtracts it from the total shown to the admin — but computeFeeBreakdown
    // never read `voucherBulkDiscount` at all. So the moment the admin closed
    // that modal, the discount they just entered and "saw applied" silently
    // vanished from the real voucher total, the Pay Bill screen, and the
    // printed voucher. It only ever affected a number the admin never got
    // charged from.
    const bulkDiscount = isCustom ? (Number(s.voucherBulkDiscount) || 0) : 0;

    const totalCharges   = baseCharges + fineFromBackend;
    const totalDiscounts = baseDiscounts + bulkDiscount;
    
    // Final Calculation
    const voucherTotal = Math.max(0, (totalCharges - totalDiscounts) + arrears);

    const vs = getVoucherSettings();
    // BUGFIX — a bill with nothing to pay (100% discount, or total 0) can
    // never be late, so it never carries a late fine.
    const lateFeeBase = (vs.lateFineEnabled && voucherTotal > 0)
        ? (vs.lateFineFixedAmount > 0 ? vs.lateFineFixedAmount : Math.round(voucherTotal * (vs.lateFinePercent / 100)))
        : 0;

    // Due date: the configured due day, in the month the voucher is NAMED
    // after (stored fee month + the school's label offset). A voucher that
    // says "December" is therefore due on December <due day>, whichever
    // school generated it or when. School A: stored Nov, offset 1 -> Dec;
    // School B: stored Dec, offset 0 -> Dec. `feeMonth` is 1-indexed, so
    // `feeMonth - 1` is the stored month as a 0-indexed JS month. Follows
    // the stored fee month, not today's date.
    const dueMonthIdx = (feeMonth - 1) + getFeeMonthLabelOffset();
    const dueDate = new Date(feeYear, dueMonthIdx, vs.dueDayOfMonth);
    const graceExpiryDate = new Date(feeYear, dueMonthIdx, vs.expiryDayOfMonth);
    // BUGFIX — "after the due date the data gets mixed": Settings says fees
    // paid AFTER day (deadline + grace) are fined, so that last day is still
    // on time all the way to 23:59:59. Comparing against 00:00 of that day
    // started charging the fine a whole day early.
    const graceEndOfDay = new Date(feeYear, dueMonthIdx, vs.expiryDayOfMonth, 23, 59, 59, 999);

    // FEATURE — repeating late fine. First fine applies the day after the
    // deadline (+grace); then the same fine is added again every N days
    // (50, 100, 150 ...). It stops growing when the due month ends.
    // With repeat OFF this is exactly the old single fine (count = 1).
    let lateFineCount = 1;
    if (lateFeeBase > 0 && vs.lateFineRepeat) {
        const monthEnd = new Date(feeYear, dueMonthIdx + 1, 0, 23, 59, 59, 999);
        const effNow = Math.min(today.getTime(), monthEnd.getTime());
        const daysLate = Math.floor((effNow - graceEndOfDay.getTime()) / 86400000) + 1;
        if (daysLate >= 1) lateFineCount = 1 + Math.floor((daysLate - 1) / vs.lateFineIntervalDays);
    }
    const lateFeeSurcharge = lateFeeBase * lateFineCount;

    // Overdue is decided ONLY by comparing today with this voucher's own grace
    // expiry date above. There is no separate "30 days after generation"
    // rule: that rule ran on its own clock, independent of the due date and
    // of the fee month, so bills could turn overdue (and pick up the late
    // fee) at a moment that matched neither.

    // BUGFIX — "late fee fine not working / fees after due date don't
    // work": lateFeeSurcharge was always fully computed, but only ever
    // displayed as an informational note on the printed voucher
    // (totalAfterDueDate). Every calculation of what a student ACTUALLY
    // owes right now (Pay Bill's remaining balance, the Pending/Total-
    // with-Fine header stats, Fee Defaulters) read `voucherTotal`, which
    // never included it — so a student could sail past the due date and
    // the grace period forever and never actually be charged the fine.
    // `payableNow` is the real, collectible-today amount: the base voucher
    // total until the grace period actually expires, then voucherTotal +
    // the late fee from that point on. Every caller that needs "what is
    // this student billed for right now" should read payableNow, not
    // voucherTotal (which stays the pre-fine base, still shown on its own
    // line on the printed voucher).
    //
    // BUGFIX — "fees paid / 100% discount still show Rs. 200 remaining": the
    // fine used to be added to EVERY bill once the grace period ended, then
    // compared with payments — so a bill paid in full on time (or one with
    // nothing to pay) was left Rs. 200 short. The fine now only applies when
    // the bill still had money due at the deadline: it is skipped when
    // nothing is payable, or when the bill was already fully settled
    // (payments + discounts) by the end of the grace period.
    // BUGFIX — "late fee misreads data / Rs. 200 pending after paying":
    //  1) The on-time check ran even when this month's payment data had not
    //     loaded yet (status cache for another month, or not fetched), so
    //     _amountSettledByDeadline() returned 0 and EVERY student looked
    //     late. The fine is now only decided once this month's payment data
    //     is actually known.
    //  2) The on-time test compared payments with voucherTotal, which also
    //     contains fines added AFTER the deadline/payment. A student who paid
    //     the full fee on time then looked "short" and got the late fee on
    //     top. The test now uses the amount due before fines.
    //  3) Amounts are compared rounded to whole rupees so float noise (or a
    //     percent-based figure) can't leave a phantom 1-paisa shortfall that
    //     turned a settled bill into "Partial".
    let isPastDue = false;
    if (vs.lateFineEnabled && lateFeeSurcharge > 0
        && today.getTime() > graceEndOfDay.getTime()) {
        const feeMonthKey = getCurrentFeeMonthKey();
        const hasLocalPayments = Array.isArray(s.feePayments)
            && s.feePayments.some(p => p && p.monthKey === feeMonthKey);
        const paymentDataKnown = (_studentFeeStatusMonthKey === feeMonthKey) || hasLocalPayments;
        if (paymentDataKnown) {
            const dueBeforeFines = Math.max(0, voucherTotal - fineFromBackend);
            const settledByDeadline = _amountSettledByDeadline(s, feeMonthKey, graceEndOfDay);
            const settledOnTime = Math.round(settledByDeadline) >= Math.round(dueBeforeFines);
            // BUGFIX — "Rs. 200 pending after the full fee is already paid":
            // the late fee exists only in this screen; the backend ledger
            // (netPayable / remainingBalance) never contains it. A bill whose
            // fee is fully paid — even if paid after the due date — therefore
            // showed Partial with Rs. 200 pending; paying that 200 pushed the
            // ledger over its real amount, and leaving it unpaid carried it
            // into next month's arrears. The late fee now only applies while
            // part of the real bill is still unpaid, and drops off the moment
            // the real amount is cleared.
            const paidSoFar = getSettledThisMonth(s, feeMonthKey);
            const realBillCleared = Math.round(paidSoFar) >= Math.round(voucherTotal);
            isPastDue = !settledOnTime && !realBillCleared;
        }
    }
    // FEATURE — "Fine Waived Off": a waiver recorded in Pay Bill removes the
    // late fine from this month's bill entirely.
    const lateFineWaiver = (lateFeeSurcharge > 0 && vs.lateFineEnabled)
        ? getLateFineWaiver(s, getCurrentFeeMonthKey()) : null;
    const lateFineWaived = !!lateFineWaiver;
    if (lateFineWaived) isPastDue = false;
    const payableNow = isPastDue ? (voucherTotal + lateFeeSurcharge) : voucherTotal;

    return {
        regNo, monthLabel, 
        tuitionFee, transportFee, otherFee, arrears, customCharges,
        fineAmount: fineFromBackend,
        fineReason: fineReasonFromBackend,
        activeDiscounts, // Pass the array of individual discounts
        totalDiscounts,
        bulkDiscount,
        isCustom,
        customRows, // null unless a saved "Edit Voucher" breakdown exists
        voucherTotal: voucherTotal,
        totalAfterDueDate: voucherTotal + (lateFineWaived ? 0 : lateFeeSurcharge),
        isPastDue,
        payableNow,
        lateFineWaived,
        lateFineWaiver,
        // Hides the "Payable After Due Date" note on the voucher once waived.
        lateFineEnabled: vs.lateFineEnabled && !lateFineWaived,
        lateFeeSurcharge: lateFeeSurcharge,
        dueDateStr: dueDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        expiryDateStr: graceExpiryDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    };
}

// BUGFIX — "voucher shows the no-photo icon / broken image, console shows
// GET .../photo 401" — this used to build a URL pointing at the per-student
// binary photo endpoint (GET /api/students/{regNo}/photo), the same one
// manage-students.js's <img> tags use. That request 401s when made from
// this page. manage-students.js already solved the exact same class of
// problem for ITS OWN first load with a "BASE64 PHOTO FIX": every photo is
// already stored as inline base64 on the Student record itself, and the
// plain GET /api/students(?regNo)?schoolId=... JSON endpoints serve that
// base64 directly — no separate binary endpoint, no 401. So instead of
// building a URL, this page now pulls the real base64 the same way:
//   - loadFinancePhotosInBackground() below fetches the full roster once,
//     in the background, and merges each student's real s.photo onto the
//     lean /list-based cache (mirrors loadStudentMediaInBackground()).
//   - ensureStudentPhotoLoaded() below fetches ONE student's full record
//     on demand, for the "open one voucher right now" path, so a voucher
//     opened before the background prefetch finishes still gets a photo.
// financePhotoUrl() itself just returns whatever real value has landed on
// s.photo (base64 or a legacy http(s) URL) — never a /photo URL.
// MEDIA TOKEN — once a photo lives in a file on the server (photos/uuid.jpg)
// instead of inline base64, the voucher's <img> must load it from
// GET /api/students/{regNo}/photo. A plain <img> cannot send the login
// header, so the server hands out a short-lived, school-bound token
// (GET /api/students/media-token) that is appended as ?mt=… . See
// SchoolSessionService#issueMediaToken on the backend.
let _finMediaToken = '';
let _finMediaTokenPromise = null;
async function _finRefreshMediaToken() {
    const schoolId = getCurrentSchoolId();
    if (!schoolId) return _finMediaToken;
    try {
        const res = await fetch(`${STUDENTS_API_BASE}/media-token?schoolId=${encodeURIComponent(schoolId)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && data.token) _finMediaToken = data.token;
    } catch (e) {
        console.warn('[media] token unavailable:', e && e.message ? e.message : e);
    }
    return _finMediaToken;
}
function _finEnsureMediaToken() {
    if (_finMediaToken) return Promise.resolve(_finMediaToken);
    if (!_finMediaTokenPromise) {
        _finMediaTokenPromise = _finRefreshMediaToken().finally(() => { _finMediaTokenPromise = null; });
    }
    return _finMediaTokenPromise;
}
setInterval(() => { _finRefreshMediaToken(); }, 40 * 60 * 1000);

function financePhotoUrl(s) {
    const p = s && s.photo;
    if (!p) return '';
    // Stored as a file on the server: build the (tokenised) image URL.
    if (/^(photos|bforms)\//.test(p)) {
        const regNo = s.regNo || s.id;
        if (!regNo) return '';
        let url = `${STUDENTS_API_BASE}/${encodeURIComponent(regNo)}/photo?schoolId=${encodeURIComponent(getCurrentSchoolId())}`;
        if (_finMediaToken) url += '&mt=' + encodeURIComponent(_finMediaToken);
        return url;
    }
    return p; // legacy base64 data URI or http(s) URL — unchanged
}

let _financePhotosLoaded = false;
let _financePhotosLoading = false;
async function loadFinancePhotosInBackground() {
    if (_financePhotosLoaded || _financePhotosLoading) return;
    _finEnsureMediaToken(); // in parallel with the roster fetch below
    const schoolId = getCurrentSchoolId();
    if (!schoolId) return;
    _financePhotosLoading = true;
    try {
        // Plain GET /api/students?schoolId=... — full Student entities,
        // base64 photo field included, exactly like manage-students.js's
        // own API_BASE call.
        const full = await _backendGet(STUDENTS_API_BASE, '');
        if (!Array.isArray(full)) return;
        const photoByRegNo = new Map(
            full.map(s => [String((s && (s.regNo || s.id)) || ''), s && s.photo])
        );
        _studentsCache.forEach(s => {
            const key = String((s && (s.regNo || s.id)) || '');
            const realPhoto = photoByRegNo.get(key);
            if (realPhoto) s.photo = realPhoto;
        });
        _financePhotosLoaded = true;
    } catch (e) {
        console.warn('loadFinancePhotosInBackground: will retry on next poll.', e.message);
    } finally {
        _financePhotosLoading = false;
    }
}

// Fetches ONE student's real base64 photo on demand, for a voucher that's
// being opened right now — so it doesn't have to wait for the page-wide
// background prefetch above to finish. Cheap: one single-record fetch via
// the same GET /{regNo}?schoolId=... endpoint Manage Students' "View"
// already uses, not the whole roster.
const _photoAskedFor = new Set();   // students whose record was already fetched for a photo
async function ensureStudentPhotoLoaded(student) {
    if (!student || getVoucherQrImage()) return;   // the QR code is printed instead of the photo
    if (student.photo) {
        if (/^(photos|bforms)\//.test(student.photo)) await _finEnsureMediaToken();   // a stored file needs the token
        return;
    }
    const regNo = student.regNo || student.id;
    // No photo on record, or already looked: the whole record is not downloaded again for nothing.
    if (!regNo || student.hasPhoto === false || _photoAskedFor.has(String(regNo))) return;
    try {
        await _finEnsureMediaToken();
        const full = await _backendGet(STUDENTS_API_BASE, `/${encodeURIComponent(regNo)}`);
        if (full) _photoAskedFor.add(String(regNo));
        if (full && full.photo) student.photo = full.photo;
    } catch (e) {
        // Best-effort — the voucher still opens, just with the placeholder icon.
    }
}

/** Voucher footer rows for a bill paid (fully or partly) from an advance. `parts` = one entry
 *  per child: { student, total }. Empty when no advance was used, so other vouchers are unchanged. */
function buildAdvanceVoucherRows(parts) {
    const monthKey = getCurrentFeeMonthKey();
    let used = 0, toPay = 0;
    const left = [];
    parts.forEach(({ student, total }) => {
        const u = getAdvanceUsedInMonth(student, monthKey);
        used += u;
        toPay += feeRemaining(total, u);
        const balance = getFeeAdvanceBalance(student);
        if (balance > 0) {
            const c = getAdvanceCoverage(student, balance);
            left.push(`${parts.length > 1 ? escapeHtml(student.fullName || '') + ': ' : ''}Rs. ${balance.toLocaleString()} (${escapeHtml(describeAdvanceCoverage(c))})`);
        }
    });
    if (used <= 0) return '';
    return `
                    <tr class="voucher-advance-row">
                        <td colspan="2"><i class="fas fa-piggy-bank"></i> Paid from Advance Fees</td>
                        <td>- Rs. ${used.toLocaleString()}</td>
                    </tr>
                    <tr class="voucher-advance-row voucher-advance-due">
                        <td colspan="2">REMAINING TO PAY</td>
                        <td>Rs. ${toPay.toLocaleString()}</td>
                    </tr>
                    <tr class="voucher-advance-row">
                        <td colspan="3">${left.length ? 'Advance left: ' + left.join('; ') : 'Advance is finished. Regular fees apply from next month.'}</td>
                    </tr>`;
}

function buildVoucherHTML(s) {
    const today = new Date();
    // Issue Date shows the fee month this voucher was generated for (e.g.
    // "Oct 2026"), not today's date — a day-specific date changed every time
    // the voucher was opened, so reprints never matched the original.
    const dateStr = feeMonthDisplayLabel(getCurrentFeeMonthKey(), 'en-US', 'short');
    const challanNo = `CH-${s.id}-${getCurrentFeeMonthKey().replace('-', '')}`;
    const photoSrc = financePhotoUrl(s);
    const f = computeFeeBreakdown(s);

    // 1. Build Base Fee Rows
    // If this voucher was edited via "Edit Voucher" (a saved custom
    // breakdown exists), render exactly those rows instead of the raw
    // base tuition/transport/other fields — otherwise a saved edit would
    // never actually show up on the printed voucher.
    let rowsHTML;
    if (f.isCustom && Array.isArray(f.customRows)) {
        rowsHTML = f.customRows.map(r => {
            const amt = Number(r.amount) || 0;
            const disc = Number(r.discount) || 0;
            const net = Math.max(0, amt - disc);
            const discNote = disc > 0 ? ` <span style="color:#16a34a; font-size:0.75rem;">(- Rs. ${disc.toLocaleString()} discount)</span>` : '';
            return `<tr><td>${escapeHtml(r.description || 'Fee')}${discNote}</td><td>${escapeHtml(r.period || '-')}</td><td>Rs. ${net.toLocaleString()}</td></tr>`;
        }).join('');
        if (f.bulkDiscount > 0) {
            rowsHTML += `<tr class="voucher-row-discount"><td style="padding-left: 20px;">- Bulk Discount</td><td>Concession</td><td>- Rs. ${f.bulkDiscount.toLocaleString()}</td></tr>`;
        }
    } else {
        rowsHTML = `
            ${f.tuitionFee > 0 ? `<tr><td>Tuition Fee</td><td>${SSX.esc(f.monthLabel)}</td><td>Rs. ${f.tuitionFee.toLocaleString()}</td></tr>` : ''}
            ${f.transportFee > 0 ? `<tr><td>Transportation Fee</td><td>${SSX.esc(f.monthLabel)}</td><td>Rs. ${f.transportFee.toLocaleString()}</td></tr>` : ''}
            ${f.otherFee > 0 ? `<tr><td>Other Charges</td><td>-</td><td>Rs. ${f.otherFee.toLocaleString()}</td></tr>` : ''}
            ${customChargeRowsHTML(f)}
        `;
    }
    rowsHTML += `${f.fineAmount > 0 ? `<tr style="color:#dc2626;"><td><strong>Fine / Penalty</strong></td><td>${SSX.esc(f.fineReason || 'Disciplinary')}</td><td>Rs. ${f.fineAmount.toLocaleString()}</td></tr>` : ''}`;

    // 2. Build Specific Discounts Section
    if (f.activeDiscounts.length > 0) {
        rowsHTML += `<tr class="voucher-row-discount" style="background: rgba(21, 128, 61, 0.03);"><td colspan="3" style="font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: #64748b; padding-top: 10px;">Applied Concessions</td></tr>`;
        
        f.activeDiscounts.forEach(d => {
            rowsHTML += `
                <tr class="voucher-row-discount">
                    <td style="padding-left: 20px;">- ${d.label}</td>
                    <td>Concession</td>
                    <td>- Rs. ${d.amount.toLocaleString()}</td>
                </tr>`;
        });

        // 3. Highlighted Total Discount Row
        rowsHTML += `
            <tr style="background: #f0fdf4; color: #166534; border-top: 1px solid #bbf7d0;">
                <td><strong>TOTAL DISCOUNT</strong></td>
                <td>-</td>
                <td><strong>- Rs. ${f.totalDiscounts.toLocaleString()}</strong></td>
            </tr>`;
    }

    // 4. Arrears Row
    if (f.arrears > 0) {
        rowsHTML += `
            <tr class="voucher-row-arrears">
                <td><strong>Previous Arrears</strong></td>
                <td>Balance B/F</td>
                <td>Rs. ${f.arrears.toLocaleString()}</td>
            </tr>`;
    }

    const advanceRows = buildAdvanceVoucherRows([{ student: s, total: f.voucherTotal }]);
    // Fully covered by the advance: a late-payment line would only confuse the parent.
    const paidByAdvance = !!advanceRows
        && feeRemaining(f.voucherTotal, getAdvanceUsedInMonth(s, getCurrentFeeMonthKey())) <= 0;
    const copyNames = getVoucherCopyNames();
    const copy = (label, role) => `
        <div class="voucher-copy">
            <div class="voucher-copy-tag ${role === 'school' ? 'tag-blue' : 'tag-green'}">${SSX.esc(label)}</div>
            ${voucherTopHtml(`<div class="voucher-meta-row">
                <div><span>Challan No.</span><strong>${challanNo}</strong></div>
                <div><span>Issue Date</span><strong>${dateStr}</strong></div>
                <div><span>Due Date</span><strong>${SSX.esc(f.dueDateStr)}</strong></div>
            </div>`, voucherMediaHtml(photoSrc || ''))}

            <div class="voucher-divider"></div>

            <div class="voucher-student-grid">
                ${voucherStudentGridHTML(s, { regNo: f.regNo })}
            </div>

            <table class="voucher-fee-table">
                <thead>
                    <tr><th>Description</th><th>Period</th><th>Amount</th></tr>
                </thead>
                <tbody>
                    ${rowsHTML}
                </tbody>
                <tfoot>
                    <tr class="voucher-total-row voucher-total-ontime">
                        <td colspan="2"><i class="fas fa-wallet"></i> NET PAYABLE (on or before ${SSX.esc(f.dueDateStr)})</td>
                        <td>Rs. ${f.voucherTotal.toLocaleString()}</td>
                    </tr>
                    ${f.lateFineEnabled && !paidByAdvance ? `
                    <tr class="voucher-total-row voucher-total-late">
                        <td colspan="2"><i class="fas fa-exclamation-triangle"></i> Payable After Due Date (incl. late fine Rs. ${f.lateFeeSurcharge.toLocaleString()})</td>
                        <td>Rs. ${f.totalAfterDueDate.toLocaleString()}</td>
                    </tr>` : ''}
                    ${advanceRows}
                </tfoot>
            </table>
            ${buildRepeatFineNoteHTML([f])}

            <div class="voucher-footer">
                <div class="voucher-note"><i class="fas fa-info-circle"></i> ${s.voucherNote ? escapeHtml(s.voucherNote) : 'Please clear dues by the due date to avoid late fees.'}</div>
                <div class="voucher-signature">
                    <div class="sig-line"></div>
                    <span>Principal / Accounts</span>
                </div>
            </div>
        </div>
    `;

    return `<div class="voucher-sheet">${copy(copyNames[1], 'school')}${copy(copyNames[0], 'student')}</div>`;
}

function filterByClass(className) {
    document.querySelectorAll('.class-btn').forEach(btn => {
        btn.classList.remove('active');
        if(btn.innerText === className || (className === 'All' && btn.innerText === 'All Classes')) {
            btn.classList.add('active');
        }
    });
    renderFees(className);
}








const originalComputeFeeBreakdown = computeFeeBreakdown;
computeFeeBreakdown = function(s) {
    const f = originalComputeFeeBreakdown(s);
    
    // Calculate sum of active fines for this month
    let monthlyFineTotal = 0;
    let fineDetails = "";

    if (s.fines && s.fines.length > 0) {
        s.fines.forEach(fine => {
            if (fine.remainingInstallments > 0) {
                monthlyFineTotal += fine.monthlyAmount;
                fineDetails += `${fine.reason} (Inst. left: ${fine.remainingInstallments}), `;
            }
        });
    }

    // Add fines to the net totals
    f.monthlyFineTotal = monthlyFineTotal;
    f.fineDetails = fineDetails.replace(/, $/, "");
    f.voucherTotal += monthlyFineTotal;
    f.totalAfterDueDate += monthlyFineTotal;
    // Keep payableNow (the actual collectible-today amount — see the
    // isPastDue/payableNow BUGFIX in the base computeFeeBreakdown) in sync
    // with the same installment-fine addition, or a student with an active
    // fine installment would show the fine in voucherTotal/totalAfterDueDate
    // but not in what Pay Bill/Pending actually charge.
    f.payableNow += monthlyFineTotal;

    return f;
};

const originalBuildVoucherHTML = buildVoucherHTML;
buildVoucherHTML = function(s) {
    // We add a fine row if active fines exist
    const f = computeFeeBreakdown(s);
    let html = originalBuildVoucherHTML(s);
    
    if (f.monthlyFineTotal > 0) {
        const fineRow = `<tr><td>Disciplinary Fines</td><td>${SSX.esc(f.fineDetails)}</td><td>Rs. ${f.monthlyFineTotal.toLocaleString()}</td></tr>`;
        // BUGFIX — "Student Copy is missing the fine line, School Copy has
        // it": a printed voucher is actually TWO stacked copies ("School
        // Copy" + "Student Copy"), each with its own <tbody>...</tbody>.
        // A plain string .replace() only ever touches the FIRST match, so
        // the fine row landed in one copy only — both copies' TOTAL already
        // included the fine correctly (that comes from payableNow, computed
        // once above), so the copy missing the row showed a total that
        // didn't add up to the rows printed above it. A global replace
        // inserts the row into every copy's table, not just the first.
        html = html.replace(/<\/tbody>/g, `${fineRow}</tbody>`);
    }
    return html;
};

// BUGFIX — "fine added to a student only shows on View Voucher, not on Pay
// Bill": computeFeeBreakdown() reads the fine from `student.backendFine` /
// `student.backendFineReason`, but those fields used to be stamped onto the
// in-memory student object in exactly ONE place — inside viewVoucher(). Pay
// Bill (openAddFeesModal → renderAddFeesModal) never fetched the backend
// fine at all; it just read whatever `backendFine` already happened to be
// sitting on the student object (0/undefined unless View Voucher had been
// opened first in the same session). So the same student could show a fine
// on one screen and not the other depending purely on click order.
//
// Fix: centralize the backend→local sync into one helper and call it from
// every screen that renders a fee breakdown for a student (the fee table
// row, View Voucher, and now Pay Bill), so `backendFine` always reflects
// what's actually in the MySQL ledger — never local/browser storage.
async function syncStudentFineFromBackend(student, monthKey) {
    if (!student) return null;
    const studentIdentifier = student.regNo || student.id;
    let finance = null;
    try {
        finance = await apiRequest(`/status/${studentIdentifier}/${monthKey}`);
    } catch (e) { /* backend unreachable — leave last-known value in place */ }

    if (finance) {
        // BUGFIX — see getCurrentStudentBackendFine's note above: this used
        // to zero backendFine out once the bill was paid, which is exactly
        // what made Expected Fees shrink after a fine got settled. Mirror
        // the permanent totalFineCharged instead (falling back to the older
        // fineAmount field for a backend that predates it) — never zeroed
        // just because the bill has since been paid.
        student.backendFine = Number(
            finance.totalFineCharged != null ? finance.totalFineCharged : finance.fineAmount
        ) || 0;
        student.backendFineReason = finance.fineReason || "";
        student.backendFineMonthKey = monthKey;
        // Also refresh the authoritative paid-amount cache for this student
        // right now (rather than waiting up to 10s for the next status-all
        // poll — see refreshStudentFeeStatusCache), so getPaidThisMonthAuthoritative()
        // — used by Pay Bill's remaining-balance calc — reflects this fetch
        // immediately.
        if (monthKey === getCurrentFeeMonthKey()) {
            _studentFeeStatusCache[studentIdentifier] = finance;
            _studentFeeStatusMonthKey = monthKey;
        }
    }
    return finance;
}

/**
 * BUGFIX — "a dropped defaulter's pending/generated keeps compounding every
 * month forever": getFeeRowFinance's live branch below used to trigger
 * purely because `monthKey === getCurrentFeeMonthKey()` — with no regard
 * for whether this particular student is actually still being billed.
 * That's correct for a student still on the active roster (always live,
 * Generate clicked or not), and correct for anyone genuinely billed THIS
 * exact month (their voucher is real, whatever their roster status becomes
 * a moment later). But for a student who was dropped and never billed
 * again, the live branch recomputes a brand-new month's base tuition +
 * transport + rolled arrears via computeFeeBreakdown() AS IF they were
 * still being actively billed — so every time "today" rolled past their
 * last real bill, their frozen, already-billed debt got a fresh invoice
 * added on top of it, forever. Meanwhile the exact same debt correctly
 * never grows when a specific PAST month is looked up directly (the
 * historical voucher-snapshot path already freezes it).
 *
 * Fix: only take the live current-month path when the student is still
 * billable OR was genuinely billed this exact month. Otherwise — dropped,
 * and not billed this month — redirect to their own MOST RECENT real
 * voucher (whatever month that was) via the same frozen historical lookup
 * used for an explicitly-selected past month. Their balance then neither
 * vanishes the moment the calendar moves on, nor silently grows a fee they
 * were never actually charged. A caller that explicitly asks about an
 * OLDER month (the Defaulters month dropdown) is untouched by any of this
 * — it always uses exactly the month it asked for, live or not.
 */
function _lastBilledMonthKeyFor(studentId, fullName) {
    const list = getGeneratedVouchers()
        .filter(r => String(r.studentId) === String(studentId)
                   && (!r.studentName || r.studentName === fullName))
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    return list.length ? list[list.length - 1].monthKey : null;
}

function _resolveFeeMonthPlan(student, requestedMonthKey) {
    const currentFeeMonthKey = getCurrentFeeMonthKey();
    if (requestedMonthKey !== currentFeeMonthKey) {
        // An explicit past (or, in principle, future) month was asked for
        // directly — always exactly that month, never redirected.
        return { useLive: false, targetMonthKey: requestedMonthKey };
    }
    const studentId = student.regNo || student.id;
    const billedThisMonth = typeof isVoucherGenerated === 'function' && isVoucherGenerated(studentId, currentFeeMonthKey);
    if (_isBillable(student) || billedThisMonth) {
        return { useLive: true, targetMonthKey: currentFeeMonthKey };
    }
    return { useLive: false, targetMonthKey: _lastBilledMonthKeyFor(studentId, student.fullName) };
}

/**
 * Best-effort finance status for a single student.
 * Tries the backend first (so a live server, when present, always wins);
 * if it's unreachable/404 we fall back to a status computed entirely from
 * local data via computeFeeBreakdown() — the same function the voucher and
 * fee tables already trust for arrears/fines/discounts — so nothing about
 * the underlying calculation logic changes.
 */
async function getFeeRowFinance(student, monthKey, localOnly) {
    // BUGFIX — "arrears of past months not working properly": computeFeeBreakdown()
    // always computes the CURRENT fee-billing month's total (it has no month
    // parameter). Every branch below used to run for ANY requested monthKey,
    // silently substituting today's cumulative total for whatever past month
    // was actually being asked about. Only take the live/current-month path
    // when the requested month really IS the current fee-billing month AND
    // this student is actually still being billed — see _resolveFeeMonthPlan
    // above for why the second half of that condition had to be added;
    // otherwise use the historical voucher-snapshot lookup (redirected to
    // this student's own last real bill when they're not being billed live),
    // which reflects what was actually billed and paid, frozen.
    const plan = _resolveFeeMonthPlan(student, monthKey);
    if (!plan.useLive) {
        const hist = plan.targetMonthKey ? _getHistoricalMonthFinance(student, plan.targetMonthKey) : null;
        if (hist) return hist;
        // No voucher was ever generated for that month (or, for a dropped
        // student redirected to their "last billed month", no voucher was
        // ever generated at all) — nothing was billed, so there's nothing
        // outstanding to report.
        return {
            regNo: student.regNo || student.id,
            studentName: student.fullName,
            guardianName: student.guardianName,
            remainingBalance: 0,
            paidAmount: 0,
            billed: 0,
            arrearsDue: 0,
            paymentStatus: 'Paid',
            fineAmount: 0,
            fineReason: ''
        };
    }

    // localOnly = draw the row INSTANTLY from data already in the browser
    // (the status-all cache that is refreshed in the background, plus local
    // fee computation) instead of waiting for a network round-trip per
    // student. The caller then re-runs this WITHOUT localOnly in the
    // background and updates the row if the backend says anything different.
    const finance = localOnly
        ? ((_studentFeeStatusMonthKey === monthKey && _studentFeeStatusCache[student.regNo || student.id]) || null)
        : await syncStudentFineFromBackend(student, monthKey);

    // BUGFIX — "Pending Fees row reverts to the OLD fee right after
    // Generate Voucher": Generate Voucher (recordVoucherGeneration) is a
    // local/localStorage-only action — it snapshots the CURRENT class fee
    // onto the voucher record, but never pushes that snapshot to the
    // backend. So the backend's own /status total keeps being computed
    // from whatever fee IT still has on file, which can lag behind the fee
    // that was just locked into the voucher/print preview. The old code
    // below used to trust `finance` (the raw backend total) unconditionally
    // the moment a voucher existed, so the row showed the backend's stale
    // number even though the printed voucher was correctly showing the new
    // one.
    // Fix: once generated, the owed TOTAL must always come from the local
    // snapshot (via computeFeeBreakdown(), same source the voucher preview
    // and Pay Bill already trust) — never from the backend's total. The
    // backend is still trusted for how much has actually been PAID
    // (paidAmount) and for the fine, since those are real ledger data only
    // it tracks — see the shared computation below, which is now used both
    // before AND after generation instead of being skipped post-generation.

    // ---- Local / live computation (now always used for the TOTAL) ----
    // Keep the backend's own paidAmount when it's available (advance
    // payments recorded server-side), otherwise fall back to local payment
    // history. This branch only runs when monthKey IS the current
    // fee-billing month (see isCurrentFeeMonth above), so payments stamped
    // via saveSimpleStudentFeePayment() — which always uses
    // getCurrentFeeMonthKey() — line up correctly here.
    const f = computeFeeBreakdown(student);
    const payments = (student.feePayments || []).filter(p => p.monthKey === monthKey);
    const paidAmount = (finance && typeof finance.paidAmount === 'number')
        ? finance.paidAmount
        : payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    // BUGFIX — "late fee fine not working": use payableNow (voucherTotal,
    // plus the late-fee surcharge once the grace period has actually
    // expired — see computeFeeBreakdown) instead of the pre-fine
    // voucherTotal, or a student who blows past the due date is never
    // actually charged the fine anywhere real money is tracked.
    const spotDiscount = finance ? _spotDiscountFromLedger(finance, student.regNo || student.id, monthKey) : 0;
    const remainingBalance = feeRemaining(f.payableNow, paidAmount + spotDiscount);
    const paymentStatus = feeStatusFor(remainingBalance, paidAmount + spotDiscount);

    return {
        regNo: f.regNo,
        studentName: student.fullName,
        guardianName: student.guardianName,
        remainingBalance,
        paidAmount,
        spotDiscount,
        billed: f.payableNow,
        // FEATURE — carried-over arrears portion of `billed`, straight from
        // the same breakdown engine (see _splitFeeAndArrears usage below).
        arrearsDue: Number(f.arrears) || 0,
        paymentStatus,
        fineAmount: remainingBalance <= 0.01
            ? 0
            : (f.fineAmount || 0) + (f.monthlyFineTotal || 0),
        fineReason: remainingBalance <= 0.01
            ? ''
            : (f.fineDetails || student.backendFineReason || '')
    };
}

// PERFORMANCE — progressive loading of the Student Fees table.
// Same idea as the Manage Students tables: instead of waiting for EVERY
// student's fee status to come back from the backend before drawing anything
// (which made big classes / "All Classes" sit on "Syncing with MySQL
// Database..." for a long time), the table is filled in pages:
//   first 25 students -> shown immediately,
//   next 25           -> appended right after (total 50),
//   ... and so on until every student is on screen.
// While page N is being drawn, the backend requests for page N+1 are already
// in flight, so the list keeps growing smoothly without pauses.
const FEE_TABLE_PAGE_SIZE = 25;
// Bumped on every renderFees() call (and when leaving the class view) so an
// older, still-running render can notice it is stale and stop quietly instead
// of appending rows of the wrong class into the table.
let _feeRenderToken = 0;

function _feeRowHtml(s, res, monthKey, isAllView) {
    const studentIdentifier = s.regNo || s.id;
    try {
        if (!res || !res.ok) throw (res && res.error) || new Error('Failed to load fee record');
        const finance = res.value;

        const isPaid = finance.paymentStatus === "Paid";
        const hasUnpaidFine = finance.fineAmount > 0 && !isMonthlyFeePaid(finance);

        const statusClass = isPaid ? 'fee-paid' : (finance.paymentStatus === 'Partial' ? 'fee-pending' : 'fee-overdue');

        const billable = isStudentBillable(s);
        const voucherRec = getVoucherRecord(studentIdentifier, monthKey);

        // Paid, or not billed yet: nothing to "Pay Bill" for, but an advance can be taken.
        const advanceBtn = `
                <button class="btn-tiny btn-pay-advance" onclick="openAddFeesModal('${escapeForAttr(studentIdentifier)}', '${escapeForAttr(s.fullName)}', true)">
                    <i class="fas fa-piggy-bank"></i> Pay Advance
                </button>`;
        let actionsHtml;
        if (!billable) {
            actionsHtml = `<span class="fee-status-badge fee-inactive"><i class="fas fa-ban"></i> ${escapeHtml(studentStatusLabel(s))}</span>`;
        } else if (!voucherRec) {
            actionsHtml = `
                <button class="btn-tiny btn-generate-voucher" onclick="handleGenerateSingleVoucher('${escapeForAttr(studentIdentifier)}', '${escapeForAttr(s.fullName)}')">
                    <i class="fas fa-file-invoice"></i> Generate Voucher
                </button>${advanceBtn}`;
        } else {
            actionsHtml = `
                <button class="btn-tiny" onclick="viewVoucher('${SSX.jsStr(finance.regNo)}', '${escapeForAttr(finance.studentName)}', ${SSX.jsArg(isPaid)})">
                    <i class="fas fa-eye"></i> View Voucher
                </button>
                ${!isPaid ? `
                    <button class="btn-tiny btn-add-fees" onclick="openAddFeesModal('${SSX.jsStr(finance.regNo)}', '${escapeForAttr(finance.studentName)}')">
                        <i class="fas fa-money-bill-wave"></i> Pay Bill
                    </button>
                ` : advanceBtn}
                ${Number(finance.paidAmount) > 0 ? `
                    <button class="btn-tiny btn-fee-receipt" onclick="openFeeReceiptForMonth('${SSX.jsStr(finance.regNo)}', '${escapeForAttr(monthKey)}')">
                        <i class="fas fa-receipt"></i> Receipt
                    </button>` : ''}`;
        }

        const rowStatus = !voucherRec ? 'notgenerated' : String(finance.paymentStatus).toLowerCase();
        return `
            <tr data-fee-status="${rowStatus}">
                <td><span class="hrk-id-badge">${SSX.esc(finance.regNo)}</span></td>
                <td class="fee-name-cell">
                    <div class="fee-name-line">
                        <strong title="${escapeHtml(finance.studentName)}">${escapeHtml(finance.studentName)}</strong>
                        ${isAllView ? `<span class="fee-class-tag">${escapeHtml(_classDisplayLabel(s.studentClass || ''))}${s.section ? ' \u00b7 ' + escapeHtml(s.section) : ''}</span>` : ''}
                    </div>
                    ${hasUnpaidFine ? `<div class="fee-fine-line"><i class="fas fa-exclamation-triangle"></i> Unpaid Fine: Rs. ${finance.fineAmount}</div>` : ''}
                </td>
                <td class="fee-guardian-cell" title="${escapeHtml(finance.guardianName || '')}">${escapeHtml(finance.guardianName || '-')}</td>
                <td>
                    <div class="fee-pending-line">
                        ${isPaid
                            ? `<strong style="color:#27ae60">0</strong>`
                            : `<strong style="color:#c2410c">Rs. ${finance.remainingBalance.toLocaleString()}</strong>
                               ${finance.paidAmount > 0 ? `<span class="fee-paid-so-far">Paid: Rs. ${Number(finance.paidAmount).toLocaleString()}</span>` : ''}
                               ${finance.spotDiscount > 0 ? `<span class="fee-paid-so-far">Discount: Rs. ${Number(finance.spotDiscount).toLocaleString()}</span>` : ''}`}
                        ${_advanceLineHtml(s)}
                    </div>
                </td>
                <td>
                    <span class="fee-status-badge ${statusClass}">${voucherRec ? finance.paymentStatus : 'Not Generated'}</span>
                    ${(voucherRec && isPaid && getFeePaidDateLabel(s, monthKey))
                        ? `<div class="fee-paid-date" title="Date this fee was paid"><i class="fas fa-calendar-check"></i> ${escapeHtml(getFeePaidDateLabel(s, monthKey))}</div>`
                        : ''}
                </td>
                <td class="fee-actions-cell">
                    ${actionsHtml}
                </td>
            </tr>
        `;
    } catch (err) {
        console.error("Failed to load row for " + studentIdentifier, err);
        return `
            <tr>
                <td><span class="hrk-id-badge">${escapeHtml(String(studentIdentifier))}</span></td>
                <td><strong>${escapeHtml(s.fullName || '')}</strong></td>
                <td colspan="4" style="color:#ef4444; font-size: 0.8rem;">
                    <i class="fas fa-exclamation-circle"></i> Error loading this student's fee record.
                </td>
            </tr>`;
    }
}

// What the open fee table currently shows, so it can be updated in place.
let _feeTableView = null;   // { token, monthKey, isAllView, regNos, html }

/** Updates the rows of the open fee table that no longer match the latest data — e.g. a bill
 *  paid on another device or tab — without redrawing the table (search, filter and scroll
 *  stay as they are). Without this such a row kept saying Pending, with a Pay Bill button
 *  that opened on Rs. 0. Only students with a server ledger row are touched. */
async function refreshOpenFeeRows() {
    const view = _feeTableView;
    const tbody = document.getElementById('fee-table-body');
    if (!view || !tbody || !tbody.offsetParent || view.token !== _feeRenderToken
        || view.monthKey !== getCurrentFeeMonthKey()) return;
    const byReg = new Map(getRealStudents().map(s => [String(s.regNo || s.id), s]));
    let changed = false;
    for (let i = 0; i < view.regNos.length; i++) {
        const student = byReg.get(view.regNos[i]);
        if (!view.html[i] || !student || !_studentFeeStatusCache[view.regNos[i]]) continue;
        let html;
        try {
            const value = await getFeeRowFinance(student, view.monthKey, true);
            html = _tagFeeRow(_feeRowHtml(student, { ok: true, value }, view.monthKey, view.isAllView), i);
        } catch (e) { continue; }
        if (view.token !== _feeRenderToken) return;
        if (html === view.html[i]) continue;
        const row = tbody.querySelector(`tr[data-fee-idx="${i}"]`);
        if (!row) continue;
        view.html[i] = html;
        row.outerHTML = html;
        changed = true;
    }
    if (changed) { filterFeeTable(); updateClassFeeStats(currentFeeClassName); }
}

function _tagFeeRow(html, idx) { return html.replace('<tr', `<tr data-fee-idx="${idx}"`); }

async function renderFees(className) {
    updateClassFeeStats(className);

    const students = getRealStudents();
    const tbody = document.getElementById('fee-table-body');
    const monthKey = getCurrentFeeMonthKey();

    if(!tbody) return;

    // Any render that was still loading pages for a previous class/refresh
    // is now stale — this token makes it stop.
    const myToken = ++_feeRenderToken;

    // Brief loading state — only until the FIRST page of students arrives.
    tbody.innerHTML = "<tr><td colspan='6' style='text-align:center; padding:20px;'><i class='fas fa-spinner fa-spin'></i> Syncing with MySQL Database...</td></tr>";

    // BUGFIX — dropped-out/graduated/suspended students were still showing
    // up as rows in the Fees table (just with an "Inactive"-style badge
    // instead of action buttons). They should not appear here at all —
    // this table is specifically for billing active students.
    const filtered = students.filter(s => feeClassMatches(s, className)).filter(isStudentBillable);
    const isAllView = isAllFeeClasses(className);

    if(filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:40px;">No active students found enrolled in <strong>${escapeHtml(feeClassTitle(className))}</strong>.</td></tr>`;
        _updateFeeFilterChips();
        return;
    }

    const stale = () => myToken !== _feeRenderToken;
    const tag = _tagFeeRow;

    // ---- PHASE 1: draw rows INSTANTLY from local data (no network wait) ----
    // First 25 appear at once, the rest follow 25 per animation frame.
    const rowHtmlCache = new Array(filtered.length);
    _feeTableView = {
        token: myToken, monthKey, isAllView, html: rowHtmlCache,
        regNos: filtered.map(s => String(s.regNo || s.id))
    };
    for (let from = 0; from < filtered.length; from += FEE_TABLE_PAGE_SIZE) {
        const to = Math.min(from + FEE_TABLE_PAGE_SIZE, filtered.length);
        const parts = new Array(to - from);
        for (let i = from; i < to; i++) {
            let res;
            try { res = { ok: true, value: await getFeeRowFinance(filtered[i], monthKey, true) }; }
            catch (error) { res = { ok: false, error }; }
            rowHtmlCache[i] = tag(_feeRowHtml(filtered[i], res, monthKey, isAllView), i);
            parts[i - from] = rowHtmlCache[i];
        }
        if (stale()) return;

        const oldFooter = document.getElementById('fee-loading-more-row');
        if (oldFooter) oldFooter.remove();
        let html = parts.join('');
        if (to < filtered.length) {
            html += `<tr id="fee-loading-more-row"><td colspan="6" style="text-align:center; padding:12px; color:#94a3b8; font-size:0.85rem;">
                <i class="fas fa-spinner fa-spin"></i> Loading more students... (${to} of ${filtered.length})</td></tr>`;
        }
        if (from === 0) tbody.innerHTML = html;
        else            tbody.insertAdjacentHTML('beforeend', html);
        filterFeeTable();

        if (to < filtered.length) await new Promise(r => requestAnimationFrame(() => r()));
        if (stale()) return;
    }

    // ---- PHASE 2: quietly confirm with the MySQL backend in the background ----
    // Rows are already on screen; each one is only replaced if the backend's
    // answer actually changes what it shows (paid amount, fine, status...).
    const BG_BATCH = 10;
    for (let from = 0; from < filtered.length; from += BG_BATCH) {
        const slice = filtered.slice(from, from + BG_BATCH);
        const results = await Promise.all(slice.map(st =>
            getFeeRowFinance(st, monthKey).then(
                value => ({ ok: true, value }),
                error => ({ ok: false, error })
            )
        ));
        if (stale()) return;
        let changed = false;
        for (let j = 0; j < results.length; j++) {
            const i = from + j;
            const newHtml = tag(_feeRowHtml(filtered[i], results[j], monthKey, isAllView), i);
            if (newHtml === rowHtmlCache[i]) continue;
            rowHtmlCache[i] = newHtml;
            const oldRow = tbody.querySelector(`tr[data-fee-idx="${i}"]`);
            if (oldRow) { oldRow.outerHTML = newHtml; changed = true; }
        }
        if (changed) filterFeeTable();
    }
}

// Status chips (All / Paid / Partial / Pending) shown next to the search box
let currentFeeStatusFilter = 'all';

function setFeeStatusFilter(status) {
    currentFeeStatusFilter = status || 'all';
    filterFeeTable();
}

function _updateFeeFilterChips() {
    const tbody = document.getElementById('fee-table-body');
    const counts = { all: 0, paid: 0, partial: 0, pending: 0 };
    if (tbody) {
        tbody.querySelectorAll('tr[data-fee-status]').forEach(r => {
            counts.all++;
            const st = r.getAttribute('data-fee-status');
            if (counts[st] !== undefined) counts[st]++;
        });
    }
    const sel = document.getElementById('fee-status-filter');
    if (!sel) return;
    const names = { all: 'All Status', paid: 'Paid', partial: 'Partial', pending: 'Pending' };
    Array.from(sel.options).forEach(opt => {
        opt.textContent = `${names[opt.value] || opt.value} (${counts[opt.value] || 0})`;
    });
    sel.value = currentFeeStatusFilter;
}

// Filter the fee table rows by name / id / guardian AND the selected status chip
function filterFeeTable() {
    const input = document.getElementById('fee-search-input');
    const tbody = document.getElementById('fee-table-body');
    const countEl = document.getElementById('fee-search-count');
    if (!tbody) return;
    const q = (input ? input.value : '').trim().toLowerCase();
    const statusFilter = currentFeeStatusFilter;
    const rows = tbody.querySelectorAll('tr');
    let visible = 0;
    rows.forEach(r => {
        // skip the "no students" / "loading more" placeholder rows
        if (r.children.length < 2) { return; }
        // Row text is cached (rows are rebuilt on every render, so the cache
        // can never go stale) — keeps filtering cheap while the table grows
        // page by page.
        const text = (r._feeText || (r._feeText = r.textContent.toLowerCase()));
        const statusOk = statusFilter === 'all' || r.getAttribute('data-fee-status') === statusFilter;
        const match = statusOk && (!q || text.includes(q));
        r.style.display = match ? '' : 'none';
        if (match) visible++;
    });
    if (countEl) {
        const filtering = !!q || statusFilter !== 'all';
        countEl.textContent = filtering ? `${visible} match${visible === 1 ? '' : 'es'}` : '';
    }
    _updateFeeFilterChips();
}

// =============================================
//  ADD FEES MODAL LOGIC — MULTI-FEE REDESIGN
// =============================================

function getCurrentMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Fee-voucher billing cycle key. Unlike getCurrentMonthKey() (plain calendar
 * month, used by fines/salaries/expenses), the fee voucher module's "current
 * month" can be manually pushed ahead of the real calendar month — see
 * "MOVE TO NEXT MONTH" below. There is no date-based rollover of any kind
 * (no 27th, no 30th, no 1st-of-the-month): the billing month only ever
 * advances when an admin explicitly clicks "Move to Next Month", whatever
 * the calendar date is.
 */
function getCurrentCalendarMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/* ---------------------------------------------------------------------------
   BILLING-MONTH CUTOFF RULE (Settings > Fee & Fines > Billing Month Cutoff Day)
   A voucher batch is NAMED after a month (stored fee month + label offset).
   Which month today's batch should be named after:
     - before the cutoff day  -> this calendar month
     - on/after the cutoff    -> next calendar month
   Generate is only allowed when the fee month's name equals that target;
   Move to Next Month is only allowed when it brings the name up to (never
   past) the target. Cutoff 0 turns the whole rule off. Month "indexes" below
   are year*12 + zeroBasedMonth so month maths never needs string parsing.
   --------------------------------------------------------------------------- */
function _monthKeyToIndex(key) {
    const [y, m] = String(key).split('-').map(Number);
    return y * 12 + (m - 1);
}
function _indexToLabel(idx) {
    return new Date(Math.floor(idx / 12), idx % 12, 1)
        .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
function _indexToMonthKey(idx) {
    return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}
/** Index of the month the current fee month's vouchers are named after. */
function getBillingMonthIndex() {
    return _monthKeyToIndex(getCurrentFeeMonthKey()) + getFeeMonthLabelOffset();
}
/** Index of the month a batch generated TODAY should be named after, or null when the rule is off. */
function getTargetBillingMonthIndex(now) {
    now = now || new Date();
    const cutoff = getVoucherSettings().billingCutoffDay;
    if (!cutoff) return null;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const idx = now.getFullYear() * 12 + now.getMonth();
    return now.getDate() >= Math.min(cutoff, lastDay) ? idx + 1 : idx;
}
/** Used by every Generate entry point. Shows an error and returns false when the fee month is wrong for today. */
function checkGenerateMonthAllowed() {
    const target = getTargetBillingMonthIndex();
    if (target === null) return true;
    const billing = getBillingMonthIndex();
    if (billing === target) return true;
    if (billing < target) {
        showFinanceToast(`Vouchers generated today are for ${_indexToLabel(target)}, but the fee month is still ${_indexToLabel(billing)}. Tap "Move to Next Month" first.`, 'error');
    } else {
        showFinanceToast(`The fee month (${_indexToLabel(billing)}) is already ahead of the calendar. Vouchers generated today should be for ${_indexToLabel(target)}.`, 'error');
    }
    return false;
}
/** Used by Move to Next Month. Returns true only when moving one month forward stays within the target. */
function checkMoveMonthAllowed() {
    const target = getTargetBillingMonthIndex();
    if (target === null) return true;
    const billing = getBillingMonthIndex();
    if (billing + 1 <= target) return true;
    const cutoff = getVoucherSettings().billingCutoffDay;
    if (billing === target) {
        showFinanceToast(`Moving to the next month is allowed from day ${cutoff} of the month. The fee month is ${_indexToLabel(billing)}.`, 'error');
    } else {
        showFinanceToast(`The fee month (${_indexToLabel(billing)}) is already ahead of the calendar. Moving again would skip a month.`, 'error');
    }
    return false;
}

function getCurrentFeeMonthKey() {
    // The stored billing month is the ONLY source of truth. It changes when
    // (and only when) an admin presses "Move to Next Month" — on any date,
    // early or late. The real calendar never moves it: if the date passes
    // the 1st of the next month and nobody has pressed the button, the fee
    // module stays on the same month, so vouchers that are still open do
    // not silently turn into past-month defaulters.
    //
    // The calendar month is only a fallback for a school that has no stored
    // month yet (brand-new data, or the vouchers list hasn't loaded). The
    // first successful load persists it — see ensureFeeMonthInitialized().
    const stored = getFeeMonthOverride();
    return (stored && /^\d{4}-\d{2}$/.test(stored)) ? stored : getCurrentCalendarMonthKey();
}

/* ============================================================================
   MOVE TO NEXT MONTH — manual fee-cycle rollover
   ----------------------------------------------------------------------------
   Replaces the old fixed "resets automatically on the 27th" behaviour. The
   billing month for vouchers now only ever changes when an admin explicitly
   clicks "Move to Next Month" in the Student Fees toolbar — on any date. The
   real calendar can never move it (not on the 27th, 30th or 1st). That value is
   persisted as a single marker record inside the SAME backend-synced
   `/vouchers` list every other voucher record already lives in (see
   getGeneratedVouchers()/saveGeneratedVouchers() above) — there is no
   separate backend endpoint for it, and per this file's own rule
   (see the REALTIME BACKEND DATA LAYER note near the top), it is
   intentionally NOT kept in localStorage, so every admin/device sees the
   same active billing month. The marker's key (FEE_MONTH_STATE_KEY) can
   never collide with a real voucher record — those are always
   `${studentId}::${monthKey}` — so every existing filter/lookup over
   getGeneratedVouchers() (which all match on studentId and/or monthKey)
   simply ignores it.
   ============================================================================ */
const FEE_MONTH_STATE_KEY = '__FEE_MONTH_STATE__';

function getFeeMonthOverride() {
    const marker = getGeneratedVouchers().find(r => r.key === FEE_MONTH_STATE_KEY);
    return marker ? marker.activeMonthKey : null;
}

function setFeeMonthOverride(monthKey) {
    const existing = getGeneratedVouchers().find(r => r.key === FEE_MONTH_STATE_KEY);
    const list = getGeneratedVouchers().filter(r => r.key !== FEE_MONTH_STATE_KEY);
    const marker = { key: FEE_MONTH_STATE_KEY, activeMonthKey: monthKey, updatedAt: new Date().toISOString() };
    // Keep this school's label setting when the month moves.
    if (existing && existing.labelOffsetMonths) marker.labelOffsetMonths = existing.labelOffsetMonths;
    list.push(marker);
    saveGeneratedVouchers(list);
}

/**
 * DISPLAY-ONLY month naming. Some schools generate a month's vouchers at the
 * end of the PREVIOUS month and collect them during the next one (bills made
 * at the end of September are the "October" bills). Their data is filed under
 * the month the vouchers were generated in (2026-09), but they want screens
 * and printed vouchers to say October.
 *
 * labelOffsetMonths (stored on the same per-school marker record, default 0)
 * shifts only the NAME shown to people. Nothing stored or calculated changes:
 * month keys, arrears, due dates, Defaulters and payments all still use the
 * real key. Schools that never set it are unaffected.
 */
function getFeeMonthLabelOffset() {
    const marker = getGeneratedVouchers().find(r => r.key === FEE_MONTH_STATE_KEY);
    const n = marker ? parseInt(marker.labelOffsetMonths, 10) : 0;
    return Number.isFinite(n) ? n : 0;
}

function setFeeMonthLabelOffset(months) {
    if (!_generatedVouchersLoaded) { console.warn('Vouchers not loaded yet - try again in a moment.'); return; }
    const n = parseInt(months, 10) || 0;
    const existing = getGeneratedVouchers().find(r => r.key === FEE_MONTH_STATE_KEY);
    const list = getGeneratedVouchers().filter(r => r.key !== FEE_MONTH_STATE_KEY);
    const marker = existing
        ? Object.assign({}, existing)
        : { key: FEE_MONTH_STATE_KEY, activeMonthKey: getCurrentFeeMonthKey(), updatedAt: new Date().toISOString() };
    if (n) marker.labelOffsetMonths = n; else delete marker.labelOffsetMonths;
    list.push(marker);
    saveGeneratedVouchers(list);
}

/** Name shown for a fee month key, after applying the school's label offset. */
function feeMonthDisplayLabel(monthKey, locale, monthStyle) {
    const [y, m] = String(monthKey).split('-').map(Number);
    const d = new Date(y, (m || 1) - 1 + getFeeMonthLabelOffset(), 1);
    return d.toLocaleDateString(locale || 'en-US', { month: monthStyle || 'long', year: 'numeric' });
}

/**
 * First-run persistence of the active billing month. A school that has never
 * pressed "Move to Next Month" has no stored month, so getCurrentFeeMonthKey()
 * would fall back to the calendar and drift forward on the 1st. This writes
 * the marker once so the month is locked from then on.
 *
 * Safety: only runs after the vouchers list was successfully loaded from the
 * backend (_generatedVouchersLoaded). saveGeneratedVouchers() PUTs the whole
 * list, so writing from an empty/failed-to-load cache would wipe every
 * voucher on the server.
 *
 * updatedAt is set to the 1st of that calendar month (not "now") because
 * _currentBillingPeriodStart() uses it as the start of the "Collected this
 * period" window; using "now" would hide payments already taken this month.
 */
function ensureFeeMonthInitialized() {
    if (!_generatedVouchersLoaded) return;
    if (_generatedVouchersSaveInFlight > 0) return;
    if (getFeeMonthOverride()) return;
    const calendarKey = getCurrentCalendarMonthKey();
    const [y, m] = calendarKey.split('-').map(Number);
    // A brand-new school starts on the month a batch generated today belongs
    // to (next month after the cutoff day), so it is never blocked from its
    // first Generate. Cutoff rule off -> plain calendar month, as before.
    const targetIdx = getTargetBillingMonthIndex();
    const startKey = targetIdx === null ? calendarKey : _indexToMonthKey(targetIdx);
    const list = getGeneratedVouchers().slice();
    list.push({
        key: FEE_MONTH_STATE_KEY,
        activeMonthKey: startKey,
        updatedAt: new Date(y, m - 1, 1).toISOString(),
        autoInitialized: true
    });
    saveGeneratedVouchers(list);
}

function _nextMonthKeyAfter(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    let year = y, month = m; // month is 1-indexed here
    month += 1;
    if (month > 12) { month = 1; year += 1; }
    return `${year}-${String(month).padStart(2, '0')}`;
}

function _monthKeyLabel(monthKey) {
    return feeMonthDisplayLabel(monthKey);
}

/**
 * "Move to Next Month" — the ONLY thing that changes the fee month. Works on
 * any date; no day-of-month rule is involved.
 * Doesn't delete or touch a single existing voucher: every paid and pending
 * voucher generated so far stays exactly where it is, filed under its own
 * month, forever viewable/printable from voucher history. All this does is
 * advance which month counts as "current" for the fee module, so:
 *   - "Generate Monthly Fees" starts producing NEXT month's vouchers
 *   - the Collected/Pending/Generated header switches to next month's figures
 *   - any student who was still unpaid keeps that balance and carries it
 *     forward as "Previous Arrears" the next time a voucher is generated for
 *     them (same computeOutstandingArrears() roll-forward that already runs
 *     today — see recordVoucherGeneration()), unless the admin turns off
 *     "Carry forward previous pending balance" in the Generate dialog.
 */
async function resetFeesForNextMonth() {
    const currentKey = getCurrentFeeMonthKey();
    const currentLabel = getCurrentFeeMonthLabel();
    const nextKey = _nextMonthKeyAfter(currentKey);
    const nextLabel = _monthKeyLabel(nextKey);

    // Cutoff rule: only from the cutoff day, and never two months ahead.
    if (!checkMoveMonthAllowed()) return;

    // Session link: never step past the current session's last month without
    // either starting the next session or creating it first.
    if (!(await guardMoveWithinSession(nextKey))) return;

    const students = getRealStudents();
    const thisMonthRecords = getGeneratedVouchers().filter(r => r.monthKey === currentKey);
    let paidCount = 0, pendingCount = 0;
    thisMonthRecords.forEach(r => {
        const student = findStudentExact(students, r.studentId, r.studentName);
        const billed = Number(r.snapshot && r.snapshot.voucherTotal) || 0;
        const paid = student ? getPaidThisMonthAuthoritative(student, currentKey) : 0;
        if (billed - paid <= 0) paidCount++; else pendingCount++;
    });

    const summary = thisMonthRecords.length > 0
        ? `${thisMonthRecords.length} voucher${thisMonthRecords.length === 1 ? '' : 's'} generated for ${currentLabel} (${paidCount} paid, ${pendingCount} pending)`
        : `No vouchers have been generated for ${currentLabel} yet`;

    const ok = await ssConfirm(
        `${summary}.\n\nMoving forward will open ${nextLabel} for new voucher generation. Nothing is deleted — every paid and pending voucher stays on record under ${currentLabel}. Students still unpaid will carry that balance forward the next time their voucher is generated.\n\nContinue?`,
        { title: 'Move to Next Month', confirmLabel: `Move to ${nextLabel}`, cancelLabel: 'Cancel', danger: false }
    );
    if (!ok) return;

    setFeeMonthOverride(nextKey);
    // Print status is per fee month, so the new month starts with nothing
    // printed. Also clear the finished month's marks so none are left behind.
    // Not awaited / never blocks the move (_backendSave swallows failures).
    _backendSave(API_BASE, ENDPOINTS.voucherPrintReset, 'POST', { monthKey: currentKey });
    // Pull the new month's paid/pending figures straight away so the header
    // and class cards don't show the previous month's numbers.
    try { await refreshStudentFeeStatusCache(); } catch (e) { /* best-effort */ }
    showFinanceToast(`Fee cycle moved to ${nextLabel}. You can now generate next month's vouchers.`, 'success');
    renderClassCardGrid();
    updateFeeStatsHeader();
    if (currentFeeClassName) renderFees(currentFeeClassName);
}
window.resetFeesForNextMonth = resetFeesForNextMonth;

// Current fee rows state
let afmFeeRows = [];
let afmNextRowId = 1;
let afmCurrentStudent = null;

function findStudentExact(students, studentId, fullName) {
    // Callers pass either the student's regNo OR numeric id as `studentId`
    // (most call sites prefer `student.regNo || student.id`, see e.g.
    // getFeeRowFinance() / the Generate Voucher button in renderFees()),
    // so a match has to check both — matching id only caused "Student not
    // found" for every student whose regNo differs from their numeric id,
    // even though they're right there in the cache.
    const matchesId = s => String(s.id) === String(studentId) || String(s.regNo) === String(studentId);

    // Prefer an exact (id/regNo + name) match to disambiguate siblings that
    // accidentally share an id. Fall back to id/regNo only.
    if (fullName) {
        const exact = students.find(s => matchesId(s) && s.fullName === fullName);
        if (exact) return exact;
    }
    return students.find(matchesId);
}

let afmCurrentPendingAmount = 0;
// FEATURE — "Fine Waived Off": true while the waiver box is ticked in Pay Bill.
let afmWaiveLateFine = false;

/* ── SIBLING PAYMENT (Settings > Student Fees > Sibling Payments) ─────────────
 * When the setting is on, Pay Bill for a student who is linked to siblings
 * (same siblingGroupId in Student Management) lists those siblings with what each
 * still owes this month. One amount is shared out — the opened student first, then
 * each ticked sibling in list order — and every share is recorded on that child's
 * own record (POST /pay + local feePayments), exactly as if each had been paid on
 * its own. With the setting off, or no ticked siblings, nothing changes.
 * Siblings are matched by the explicit sibling link only, never by guardian name,
 * so two families whose guardians share a name can never be mixed up. */
let afmSiblingRows = [];   // [{ student, pending, checked }]

function siblingCombinedPayEnabled() {
    return (_latefeeConfigCache || {}).siblingCombinedPay === true;
}

/** Billable students linked to `student` as siblings (same siblingGroupId). */
function getLinkedSiblings(student) {
    const gid = String((student && student.siblingGroupId) || '').trim();
    if (!gid) return [];
    const self = String(student.regNo || student.id || '');
    return getRealStudents().filter(s =>
        s && s !== student
        && String(s.regNo || s.id || '') !== self
        && String(s.siblingGroupId || '').trim() === gid
        && isStudentBillable(s));
}

/** What `student` still owes for the fee month (late fine included once overdue,
 *  a saved waiver already excluded) — the same figure their own Pay Bill shows. */
function studentPendingThisMonth(student, monthKey) {
    const f = computeFeeBreakdown(student);
    return feeRemaining(f.payableNow, getSettledThisMonth(student, monthKey || getCurrentFeeMonthKey()));
}

/** Rebuilds afmSiblingRows for the opened student, keeping earlier ticks. */
function refreshAfmSiblingRows() {
    if (!siblingCombinedPayEnabled() || !afmCurrentStudent || afmAdvanceOnly) { afmSiblingRows = []; return; }
    const monthKey = getCurrentFeeMonthKey();
    const ticked = new Map(afmSiblingRows.map(r => [r.student, r.checked]));
    afmSiblingRows = getLinkedSiblings(afmCurrentStudent).map(s => {
        const pending = studentPendingThisMonth(s, monthKey);
        return { student: s, pending, checked: ticked.has(s) ? ticked.get(s) && pending > 0 : pending > 0 };
    });
}

/** Shares `paid` and `discount` over the opened student and the ticked siblings.
 *  Discount and payment each fill the pending amounts in order; anything left over
 *  stays with the opened student (as an overpayment does today). Returns
 *  [{ student, isMain, pending, paid, discount }]. Pure arithmetic — no side effects. */
function allocateSiblingPayment(mainStudent, mainPending, siblings, paid, discount) {
    const rows = [{ student: mainStudent, isMain: true, pending: mainPending, paid: 0, discount: 0 }]
        .concat(siblings.map(r => ({ student: r.student, isMain: false, pending: r.pending, paid: 0, discount: 0 })));
    const round = (n) => Math.round(n * 100) / 100;
    let d = Math.max(0, discount), p = Math.max(0, paid);
    rows.forEach(r => {
        const take = Math.min(r.pending, d);
        r.discount = round(take); d = round(d - take);
    });
    rows.forEach(r => {
        const take = Math.min(Math.max(0, r.pending - r.discount), p);
        r.paid = round(take); p = round(p - take);
    });
    rows[0].discount = round(rows[0].discount + d);
    rows[0].paid = round(rows[0].paid + p);
    return rows;
}

function _afmCheckedSiblings() {
    return afmSiblingRows.filter(r => r.checked && r.pending > 0);
}

function renderAfmSiblingPanel() {
    const panel = document.getElementById('afm-sibling-panel');
    const list = document.getElementById('afm-sibling-list');
    if (!panel || !list) return;
    if (!afmSiblingRows.length) { panel.style.display = 'none'; list.innerHTML = ''; return; }
    panel.style.display = '';
    list.innerHTML = afmSiblingRows.map((r, i) => {
        const s = r.student;
        const cls = [s.studentClass, s.section].filter(Boolean).join(' - ');
        const settled = r.pending <= 0;
        return `
            <label class="afm-sib-row${settled ? ' is-settled' : ''}">
                <input type="checkbox" data-sib="${i}" ${r.checked ? 'checked' : ''} ${settled ? 'disabled' : ''} onchange="onAfmSiblingToggle(this)">
                <span class="afm-sib-name">${SSX.esc(s.fullName || 'Student')}<small>${SSX.esc(cls || '')}${s.regNo ? ' · ' + SSX.esc(s.regNo) : ''}</small></span>
                <strong class="afm-sib-due">${settled ? 'Paid' : 'Rs. ' + r.pending.toLocaleString()}</strong>
            </label>`;
    }).join('');
}

function onAfmSiblingToggle(cb) {
    const r = afmSiblingRows[parseInt(cb.dataset.sib, 10)];
    if (r) r.checked = !!cb.checked;
    recalcSimpleAFTotal();
}

/** "How this payment is shared" box under the summary. */
function renderAfmSplitBox(rows) {
    const box = document.getElementById('afm-split-box');
    if (!box) return;
    if (!rows || rows.length < 2) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = '';
    box.innerHTML = `
        <div class="afm-split-title"><i class="fas fa-users"></i> Payment split</div>
        ${rows.map(r => {
            const left = Math.max(0, r.pending - r.discount - r.paid);
            return `<div class="afm-split-row">
                <span>${SSX.esc(r.student.fullName || 'Student')}${r.isMain ? ' <em>(this bill)</em>' : ''}</span>
                <strong>Rs. ${r.paid.toLocaleString()}${r.discount > 0 ? ` <small>+ Rs. ${r.discount.toLocaleString()} disc.</small>` : ''}</strong>
                <small class="${left > 0 ? 'afm-split-left' : 'afm-split-done'}">${left > 0 ? 'Rs. ' + left.toLocaleString() + ' left' : 'Fully paid'}</small>
            </div>`;
        }).join('')}`;
}

// BUGFIX — "Pay Bill doesn't show fines that View Voucher shows": this used
// to be synchronous and never touched the backend at all — it rendered the
// modal straight from whatever `student.backendFine` already happened to be
// in the local cache (only ever set by viewVoucher()). Now it re-syncs the
// fine from the MySQL ledger (same /status endpoint View Voucher and the fee
// table use) before showing the numbers, so Pay Bill and View Voucher always
// agree — regardless of which one was opened first, and never relying on
// localStorage/browser cache as the source of truth.
// `advanceOnly` (Pay Advance button): this month's bill is left alone, everything typed is advance.
let afmAdvanceOnly = false;
async function openAddFeesModal(studentId, fullName, advanceOnly = false) {
    const students = getRealStudents();
    const student = findStudentExact(students, studentId, fullName);
    if (!student) { showFinanceToast('Student not found.', 'error'); return; }
    afmCurrentStudent = student;
    afmAdvanceOnly = advanceOnly === true;
    afmWaiveLateFine = false;
    const _discPanel = document.querySelector('#add-fees-modal .afm-discount-panel');
    if (_discPanel) _discPanel.style.display = afmAdvanceOnly ? 'none' : '';
    const _wvReason = document.getElementById('afm-waive-reason');
    if (_wvReason) _wvReason.value = '';

    document.getElementById('add-fees-student-id').value = studentId;

    // Reset inputs
    const discountInput = document.getElementById('afm-pay-discount');
    if(discountInput) discountInput.value = '';
    
    const amountInput = document.getElementById('afm-pay-amount');
    if(amountInput) amountInput.value = '';
    
    const notesInput = document.getElementById('af-fee-notes');
    if(notesInput) notesInput.value = '';

    const methodInput = document.getElementById('af-payment-method');
    if (methodInput) methodInput.value = 'cash';

    // Payment date defaults to today; the admin can pick an earlier day
    // (e.g. a fee received yesterday) but not a future one.
    const dateInput = document.getElementById('afm-pay-date');
    if (dateInput) {
        const todayIso = _todayIsoDate();
        dateInput.value = todayIso;
        dateInput.max = todayIso;
    }

    // Sibling payment: start with every sibling who still owes ticked.
    afmSiblingRows = [];
    refreshAfmSiblingRows();

    // Show the modal immediately with whatever is already known locally
    // (instant feedback, no blank/loading flash) ...
    renderAddFeesModal(student);
    document.getElementById('add-fees-modal').style.display = 'flex';

    // ...then re-sync the fine straight from the backend and re-render if it
    // changed anything, so a fine added moments ago (in this session or by
    // another admin) is never missed just because Pay Bill was opened first.
    const monthKey = getCurrentFeeMonthKey();
    try {
        await syncStudentFineFromBackend(student, monthKey);
        await ensureStudentPhotoLoaded(student);
    } catch (e) {
        // Backend unreachable — keep showing the locally-known figures.
    }
    // Siblings' fines too, so the amounts listed for them are as current as this bill.
    if (afmSiblingRows.length) {
        await Promise.all(afmSiblingRows.map(r => syncStudentFineFromBackend(r.student, monthKey).catch(() => {})));
    }
    // Guard against the modal having been closed / switched to a different
    // student while the fetch above was in flight.
    if (afmCurrentStudent === student && document.getElementById('add-fees-modal').style.display !== 'none') {
        renderAddFeesModal(student);
        // The row was out of date: this bill is already settled (and no sibling owes
        // anything either). Say so and correct the row instead of asking for Rs. 0.
        if (!afmAdvanceOnly && afmCurrentPendingAmount <= 0 && !afmSiblingRows.some(r => r.pending > 0)) {
            closeAddFeesModal();
            showFinanceToast(`${student.fullName || 'This student'}'s bill is already fully paid.`, 'success');
            refreshOpenFeeRows();
        }
    }
}

// BUGFIX — "Pay Bill remaining balance doesn't reflect payments already
// made": this used to sum ONLY the local, in-memory `student.feePayments`
// array to work out "paid so far this month". That array is a client-side
// convenience list that is NOT persisted on the backend Student record —
// the real, authoritative paid amount lives in the Finance ledger (written
// by POST /pay) and is exposed via GET /status[-all]. So the moment
// `student.feePayments` didn't already have the payment in it (a fresh
// page load, a different browser tab/session, or simply this student
// object having been re-fetched from the backend since the payment was
// made), Pay Bill fell back to treating "paid so far" as 0 — showing the
// full 8K voucher total as still owed even though 1K had genuinely already
// been paid and recorded in the database.
// Fix: read "paid so far" the same authoritative way the stats header and
// fee table already do — getPaidThisMonthAuthoritative(), which prefers the
// backend-synced Finance ledger and only falls back to the local array when
// no backend record exists yet (e.g. the instant right after a payment,
// before the next sync tick).
function renderAddFeesModal(student) {
    const f = computeFeeBreakdown(student);
    const currentMonthKey = getCurrentFeeMonthKey();
    const thisMonthPaid = getPaidThisMonthAuthoritative(student, currentMonthKey);
    const thisMonthDiscount = getSpotDiscountThisMonth(student, currentMonthKey);

    // Left panel: show ONE copy of the voucher (Student Copy) only.
    let voucherHTML = buildVoucherHTML(student);
    const previewContainer = document.getElementById('afm-voucher-preview-container');
    if (previewContainer) {
        previewContainer.innerHTML = voucherHTML;
        // Hide the School Copy so the admin sees just the saved/edited voucher.
        const copies = previewContainer.querySelectorAll('.voucher-copy');
        if (copies.length > 1) copies[0].style.display = 'none';
    }

    // BUGFIX — "late fee fine not working": Pay Bill must actually collect
    // the late-fee surcharge once the grace period has expired, not just
    // print it as a note on the voucher — use payableNow (voucherTotal +
    // the fine when isPastDue) instead of the pre-fine voucherTotal. See
    // computeFeeBreakdown's isPastDue/payableNow BUGFIX.
    // FEATURE — "Fine Waived Off": when the box is ticked, take the late fine
    // off what is due (a saved waiver is already excluded from payableNow).
    const lateFineWaivable = !afmAdvanceOnly && !!(f.isPastDue && f.lateFeeSurcharge > 0);
    if (!lateFineWaivable) afmWaiveLateFine = false;
    const waivingNow = lateFineWaivable && afmWaiveLateFine;
    const amountDueNow = waivingNow ? Math.max(0, f.payableNow - f.lateFeeSurcharge) : f.payableNow;
    renderLateFineWaivePanel(f, lateFineWaivable);

    // Header strip: name, monthly total, paid so far
    const headerEl = document.getElementById('afm-pay-header');
    if (headerEl) {
        headerEl.innerHTML = `
            <div class="afm-pay-header-name">${SSX.esc(student.fullName || 'Student')}</div>
            <div class="afm-pay-header-stats">
                <div><span>Monthly Total</span><strong>Rs. ${f.voucherTotal.toLocaleString()}</strong></div>
                ${f.isPastDue ? `<div><span>Late Fee (overdue)</span><strong style="color:#dc2626;${waivingNow ? 'text-decoration:line-through;opacity:.6;' : ''}">Rs. ${f.lateFeeSurcharge.toLocaleString()}</strong></div>` : ''}
                ${waivingNow ? `<div><span>Late Fine</span><strong style="color:#16a34a;">Waived</strong></div>` : ''}
                ${f.lateFineWaived ? `<div><span>Late Fine</span><strong style="color:#16a34a;">Waived</strong></div>` : ''}
                <div><span>Paid This Month</span><strong style="color:#16a34a;">Rs. ${thisMonthPaid.toLocaleString()}</strong></div>
                ${thisMonthDiscount > 0 ? `<div><span>Discount Given</span><strong style="color:#16a34a;">Rs. ${thisMonthDiscount.toLocaleString()}</strong></div>` : ''}
                <div><span>Remaining</span><strong style="color:#c2410c;">Rs. ${feeRemaining(amountDueNow, thisMonthPaid + thisMonthDiscount).toLocaleString()}</strong></div>
            </div>`;
    }

    // Hide the extras (arrears alert + history) — the user wants only voucher + summary.
    const arrAlert = document.getElementById('afm-arrears-alert');
    if (arrAlert) arrAlert.style.display = 'none';
    const history = document.querySelector('#add-fees-modal .af-history-panel');
    if (history) history.style.display = 'none';

    // Right panel summary
    const pendingAmount = feeRemaining(amountDueNow, thisMonthPaid + thisMonthDiscount);
    // A paid bill has nothing pending anyway; a month with no voucher yet is not billed yet.
    afmCurrentPendingAmount = afmAdvanceOnly ? 0 : pendingAmount;

    refreshAfmSiblingRows();
    renderAfmSiblingPanel();

    const payableEl = document.getElementById('afm-t-payable');
    if (payableEl) {
        payableEl.textContent = `Rs. ${afmCurrentPendingAmount.toLocaleString()}`;
    }

    recalcSimpleAFTotal();
}

/** Shows / hides the "Late Fine" waiver panel in Pay Bill. */
function renderLateFineWaivePanel(f, lateFineWaivable) {
    const panel = document.getElementById('afm-waive-panel');
    if (!panel) return;
    const active = document.getElementById('afm-waive-active');
    const form = document.getElementById('afm-waive-form');
    const cb = document.getElementById('afm-waive-checkbox');
    const reasonEl = document.getElementById('afm-waive-reason');

    if (f.lateFineWaived && f.lateFineWaiver) {
        // Already waived earlier — show it and allow undoing it.
        panel.style.display = '';
        if (form) form.style.display = 'none';
        if (active) active.style.display = '';
        const w = f.lateFineWaiver;
        const when = w.date ? new Date(w.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        const t = document.getElementById('afm-waive-active-text');
        if (t) t.textContent = `Late fine of Rs. ${(Number(w.amount) || f.lateFeeSurcharge).toLocaleString()} was waived off`
            + (when ? ` on ${when}` : '') + (w.reason ? ` — ${w.reason}` : '') + '.';
        return;
    }
    if (active) active.style.display = 'none';
    if (form) form.style.display = '';
    if (!lateFineWaivable) { panel.style.display = 'none'; return; }

    panel.style.display = '';
    if (cb) cb.checked = afmWaiveLateFine;
    if (reasonEl) reasonEl.style.display = afmWaiveLateFine ? '' : 'none';
    const amt = document.getElementById('afm-waive-amount-text');
    if (amt) amt.textContent = `Late fine: Rs. ${f.lateFeeSurcharge.toLocaleString()}`;
}

function onLateFineWaiveToggle() {
    const cb = document.getElementById('afm-waive-checkbox');
    afmWaiveLateFine = !!(cb && cb.checked);
    if (afmCurrentStudent) renderAddFeesModal(afmCurrentStudent);
}

async function undoLateFineWaiver() {
    if (!afmCurrentStudent) return;
    if (!confirm('Undo the late fine waiver? The late fine will be charged again.')) return;
    const removedOnServer = await clearLateFineWaiver(afmCurrentStudent, getCurrentFeeMonthKey());
    if (!removedOnServer) showFinanceToast('Could not reach the server — the waiver may still exist there.', 'error');
    afmWaiveLateFine = false;
    renderAddFeesModal(afmCurrentStudent);
    try { await refreshStudentFeeStatusCache(); } catch (e) {}
    const className = currentFeeClassName;
    if (className) renderFees(className);
    showFeeSuccessToast('Late fine waiver removed');
}

function recalcSimpleAFTotal() {
    const discountInput = document.getElementById('afm-pay-discount');
    const amountInput = document.getElementById('afm-pay-amount');

    const discount = discountInput ? (parseFloat(discountInput.value) || 0) : 0;
    const paid = amountInput ? (parseFloat(amountInput.value) || 0) : 0;

    // Net payable after the on-the-spot discount. With sibling payment, the
    // ticked siblings' amounts are added and the split is shown.
    const ticked = _afmCheckedSiblings();
    const gross = afmCurrentPendingAmount + ticked.reduce((a, r) => a + r.pending, 0);
    renderAfmSplitBox(ticked.length
        ? allocateSiblingPayment(afmCurrentStudent, afmCurrentPendingAmount, ticked, paid, discount)
        : null);
    const netPayable = Math.max(0, gross - discount);
    const remaining = Math.max(0, netPayable - paid);
    renderAfmAdvanceBox(_afmAdvancePart(paid, netPayable));

    const set = (id, txt, color) => {
        const el = document.getElementById(id);
        if (el) { el.textContent = txt; if (color) el.style.color = color; }
    };
    set('afm-t-gross-sum', `Rs. ${gross.toLocaleString()}`);
    set('afm-t-disc-sum',  `- Rs. ${discount.toLocaleString()}`, '#16a34a');
    set('afm-t-payable',   `Rs. ${netPayable.toLocaleString()}`);
    set('afm-t-paid-sum',  `Rs. ${paid.toLocaleString()}`, '#16a34a');
    set('afm-t-remaining', `Rs. ${remaining.toLocaleString()}`, remaining > 0 ? '#c2410c' : '#16a34a');
}

/** The part of the typed amount that is more than the bill. Under one rupee is rounding, not an advance. */
function _afmAdvancePart(paid, netPayable) {
    const extra = Math.round((paid - netPayable) * 100) / 100;
    return extra >= 1 ? extra : 0;
}

/** Live box in Pay Bill: what the extra money will cover, before anything is saved. */
function renderAfmAdvanceBox(extra) {
    const box = document.getElementById('afm-advance-box');
    if (!box) return;
    const student = afmCurrentStudent;
    const current = student ? getFeeAdvanceBalance(student) : 0;
    if (!student || (!extra && !current && !afmAdvanceOnly)) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const total = current + extra;
    const row = (label, value, cls = '') => `<div class="afm-adv-row ${cls}"><span>${label}</span><strong>${value}</strong></div>`;
    box.style.display = 'block';
    box.innerHTML = `
        <div class="afm-adv-title"><i class="fas fa-piggy-bank"></i> Advance Fees</div>
        ${row('Monthly fee', `Rs. ${getRegularMonthlyFee(student).toLocaleString()}`)}
        ${current ? row('Advance now', _advanceMoney(current)) : ''}
        ${extra ? row('Added by this payment', _advanceMoney(extra)) : ''}
        ${total ? row('Advance balance', _advanceMoney(total), 'afm-adv-total') : ''}
        <p class="afm-adv-text">${total
            ? `Covers <b>${escapeHtml(describeAdvanceCoverage(getAdvanceCoverage(student, total)))}</b>. Each month is paid automatically when its voucher is generated.`
            : 'Type an amount to see how many months it covers.'}</p>`;
}

/**
 * FEATURE — "fine auto-clears once the fee + fine is fully paid": once a
 * student's total payable for the month (voucherTotal, which already
 * folds in their live fine — see computeFeeBreakdown) has been fully
 * covered by what they've paid, any fine still sitting against them is
 * stale — it's already been paid for as part of the bill — so it should
 * disappear on its own rather than requiring a separate manual "Pay Now"
 * on the Fines page.
 *
 * This settles every outstanding individual FINE record for the student+
 * month on the backend via the same /pay-fine endpoint the manual button
 * already uses (so the ledger, Fines Hub, and fine-details history all
 * agree the fine is gone — not just this one screen), then zeroes the
 * local/cached fine fields immediately so the UI reflects it without
 * waiting for the next backend poll.
 *
 * Best-effort: if the backend is unreachable, the individual FINE rows
 * won't be marked Paid server-side yet, but the local clear still keeps
 * the fee table/voucher from showing a fine the student no longer
 * effectively owes; the next successful sync will reconcile it.
 */
async function autoSettleFinesIfFullyPaid(student, monthKey) {
    if (!student) return;
    const studentId = student.regNo || student.id;

    let f;
    try { f = computeFeeBreakdown(student); } catch (e) { return; }
    if (!f || !(f.fineAmount > 0)) return; // no fine currently on file — nothing to do

    const paidSoFar = getSettledThisMonth(student, monthKey);
    // BUGFIX — "late fee fine not working": measure "fully paid" against
    // payableNow (includes the late-fee surcharge once overdue — see
    // computeFeeBreakdown's isPastDue/payableNow BUGFIX), not the pre-fine
    // voucherTotal, or a student who's only covered the base fee (but not
    // yet the late fee they now actually owe) would have their fine
    // auto-cleared as if the bill were fully settled.
    const isFullyPaid = feeRemaining(f.payableNow, paidSoFar) <= 0;
    if (!isFullyPaid) return;

    try {
        const fines = await apiCall(`/fine-details/${studentId}/${monthKey}`);
        if (Array.isArray(fines)) {
        const unpaid = fines.filter(fx => !isFinePaid(fx));
            for (const fx of unpaid) {
                try { await apiCall(`/pay-fine/${fx.id}`, 'POST'); } catch (e) { /* best-effort, continue with the rest */ }
            }
        }
    } catch (e) { /* backend unreachable — local clear below still updates the UI */ }

    student.backendFine = 0;
    student.backendFineReason = '';
    if (_studentFeeStatusCache[studentId]) {
        _studentFeeStatusCache[studentId].fineAmount = 0;
        _studentFeeStatusCache[studentId].fineReason = '';
    }
}


/* ============================================================================
   FEATURE — FEE RECORD
   ----------------------------------------------------------------------------
   A read-only history of what every student was charged and has paid.
   • "Fee Record" button in a class (or All Classes) view -> a table of every
     student in that view with Total Charged / Total Paid / Outstanding.
   • "Record" button on any student row (or "View" in that table) -> that
     student's month-by-month record plus every payment received.
   Nothing here writes any data. Numbers come from the same backend ledger the
   fee table uses (GET /status-all/{month} for each billed month) plus the
   saved voucher snapshots (fee / arrears split) and the student's payments.
   ============================================================================ */
const FR_MAX_MONTHS = 12;   // only used when there is no session to bound the record
let _frMonthCache = {};          // monthKey -> { at, map: Map(regNo -> ledger row) }
let _frStudents = [];            // students shown in the list pane
let _frRecords = new Map();      // studentId -> built record
let _frLoadToken = 0;            // guards against out-of-order async loads
let _frOpenedFromList = false;

function _frNum(v) { return Number(v) || 0; }
function _frMoney(n) { return 'Rs. ' + Math.round(_frNum(n)).toLocaleString(); }
function _frDateLabel(d) { return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }

/**
 * Months the record covers (oldest -> newest).
 * With a current session: EVERY month of that session, from its first month
 * up to the latest billed month (the fee month or the newest voucher,
 * whichever is later) - months after that cannot hold data yet, so they are
 * not fetched. A month nobody was billed in is simply skipped when each
 * student's rows are built, so the record is complete without any gaps
 * depending on which months happen to have a saved voucher.
 * Without a session it falls back to the old behaviour (billed months + the
 * current month, last FR_MAX_MONTHS).
 */
function _frMonthKeys() {
    const cur = getCurrentFeeMonthKey();
    const set = new Set([cur]);
    getGeneratedVouchers().forEach(r => {
        if (r && /^\d{4}-\d{2}$/.test(r.monthKey || '')) set.add(r.monthKey);
    });
    const billed = Array.from(set).sort();

    const range = getCurrentSessionRange();
    if (range) {
        const from = _sessionMonthIndex(range.start), to = _sessionMonthIndex(range.end);
        if (from !== null && to !== null && to >= from) {
            const last = billed[billed.length - 1];
            const keys = [];
            for (let i = from; i <= to; i++) {
                const k = _sessionKeyFromIndex(i);
                if (k <= last) keys.push(k);
            }
            if (keys.length) return keys;
        }
    }
    return filterMonthKeysToSession(billed).slice(-FR_MAX_MONTHS);
}

async function _frFetchMonth(monthKey, force) {
    const cached = _frMonthCache[monthKey];
    if (!force && cached && Date.now() - cached.at < 30000) return cached.map;
    const rows = await apiRequest(`/status-all/${encodeURIComponent(monthKey)}`, 'GET');
    const map = new Map();
    (Array.isArray(rows) ? rows : []).forEach(r => { if (r && r.regNo != null) map.set(String(r.regNo), r); });
    if (Array.isArray(rows)) _frMonthCache[monthKey] = { at: Date.now(), map };
    return map;
}

async function _frLoadMonths(force) {
    const months = _frMonthKeys();
    const maps = await Promise.all(months.map(m => _frFetchMonth(m, force).catch(() => new Map())));
    return { months, maps: Object.fromEntries(months.map((m, i) => [m, maps[i]])) };
}

/** Timestamp (ms) a ledger row was last paid, or 0 when nothing was paid. */
function _frPaidTs(row) {
    if (!row || _frNum(row.paidAmount) <= 0) return 0;
    if (row.lastTransactionDate) {
        const t = new Date(row.lastTransactionDate).getTime();
        if (!isNaN(t)) return t;
    }
    const t = Date.parse(row.payDate || '');
    return isNaN(t) ? 0 : t;
}

/**
 * Latest date a payment for this month was taken, from the device's local
 * payment list. student.feePayments is NOT saved on the server, so this is
 * only a fallback for when the ledger row carries no date.
 */
function _frLocalPaidTs(student, monthKey) {
    const ts = (Array.isArray(student && student.feePayments) ? student.feePayments : [])
        .filter(p => p && p.monthKey === monthKey && p.method !== 'discount' && _frNum(p.amount) > 0)
        .map(p => new Date(p.date).getTime())
        .filter(t => !isNaN(t));
    return ts.length ? Math.max(...ts) : 0;
}

/**
 * "Paid on" text for one month. Order: the ledger's own payDate, then the
 * ledger's lastTransactionDate, then the newest local payment. If money was
 * paid but no source knows when, say so instead of leaving a bare dash.
 */
function _frPaidLabel(row, localTs) {
    if (!row || _frNum(row.paidAmount) <= 0) return '—';
    if (row.payDate) return String(row.payDate);
    const ts = _frPaidTs(row) || localTs || 0;
    return ts ? _frDateLabel(new Date(ts)) : 'Date not recorded';
}

/** Builds one student's month-by-month rows and totals. */
function _frBuildRecord(student, months, maps) {
    const id = String(student.regNo || student.id);
    const rows = [];
    let prevBalance = 0;   // unpaid amount carried in from the previous billed month
    months.forEach(monthKey => {
        const led = maps[monthKey] && maps[monthKey].get(id);
        const voucher = getVoucherRecord(id, monthKey);
        if (!led && !voucher) return;                       // not billed that month
        const snap = (voucher && voucher.snapshot) || null;

        const payable = led ? _frNum(led.netPayable) : _frNum(snap && snap.voucherTotal);
        const paid = led ? _frNum(led.paidAmount) : 0;
        const balance = led ? _frNum(led.remainingBalance) : Math.max(0, payable - paid);
        const arrears = snap ? _frNum(snap.arrears) : (rows.length ? prevBalance : 0);
        const fee = snap ? _frNum(snap.tuitionFee) + _frNum(snap.transportFee) + _frNum(snap.otherFee) + customChargeTotal(snap.customCharges) : null;
        const fine = led ? _frNum(led.totalFineCharged) || _frNum(led.fineAmount) : (snap ? _frNum(snap.fineAmount) : null);
        const discount = led ? _frNum(led.totalDiscountApplied) : (snap ? _frNum(snap.totalDiscounts) : null);

        let status;
        if (payable > 0 && balance < 0.5) status = 'Paid';
        else if (paid > 0) status = 'Partial';
        else status = 'Pending';
        if (payable <= 0 && balance < 0.5) status = 'Paid';

        rows.push({
            monthKey, label: feeMonthDisplayLabel(monthKey, 'en-US', 'short'),
            fee, arrears, fine, discount, payable, paid, balance, status,
            paidOn: _frPaidLabel(led, _frLocalPaidTs(student, monthKey)),
            paidTs: _frPaidTs(led) || (paid > 0 ? _frLocalPaidTs(student, monthKey) : 0),
            newCharge: Math.max(0, payable - prevBalance)
        });
        prevBalance = balance;
    });

    // Charged = brand-new charges only (this month's payable minus what was
    // carried in unpaid from last month). Summing "payable" itself would count
    // the same unpaid debt again every month.
    const charged = rows.reduce((t, r) => t + r.newCharge, 0);
    const paidTotal = rows.reduce((t, r) => t + r.paid, 0);
    const outstanding = rows.length ? rows[rows.length - 1].balance : 0;
    const lastPaid = rows.reduce((t, r) => Math.max(t, r.paidTs), 0);
    return { id, student, rows, charged, paidTotal, outstanding, lastPaid, firstMonth: months[0] || '' };
}

function _frSummaryCards(items) {
    return items.map(i => `
        <div class="fr-sum-card ${SSX.esc(i.cls || '')}">
            <span class="fr-sum-label">${escapeHtml(i.label)}</span>
            <span class="fr-sum-value">${escapeHtml(String(i.value))}</span>
        </div>`).join('');
}

function _frStatusBadge(status) {
    const cls = status === 'Paid' ? 'fee-paid' : (status === 'Partial' ? 'fee-pending' : 'fee-overdue');
    return `<span class="fee-status-badge ${cls}">${escapeHtml(status)}</span>`;
}

function _frShowModal(title, subtitle) {
    document.getElementById('fr-title').textContent = title;
    document.getElementById('fr-subtitle').textContent = subtitle || '';
    document.getElementById('fee-record-modal').style.display = 'flex';
}

function closeFeeRecordModal() {
    _frLoadToken++;
    document.getElementById('fee-record-modal').style.display = 'none';
}

function _frFeeMonthLabelNow() { return getCurrentFeeMonthLabel(); }
function _frSessionSubtitle() {
    const sess = (typeof _currentSessionCache !== 'undefined') ? _currentSessionCache : null;
    return sess
        ? 'Every student \u00b7 session ' + sessionTitleOf(sess) + ' \u00b7 up to ' + _frFeeMonthLabelNow()
        : 'Every student \u00b7 up to ' + _frFeeMonthLabelNow();
}

/* ---- Pane 1: all students in the open class / All Classes ---- */
async function openFeeRecordList() {
    const scope = currentFeeClassName;
    if (!scope) return;
    const token = ++_frLoadToken;
    _frOpenedFromList = true;

    _frShowModal(`Fee Record — ${feeClassTitle(scope)}`, _frSessionSubtitle());
    document.getElementById('fr-list-pane').style.display = 'block';
    document.getElementById('fr-detail-pane').style.display = 'none';
    document.getElementById('fr-search-input').value = '';
    document.getElementById('fr-list-summary').innerHTML = '';
    document.getElementById('fr-search-count').textContent = '';
    document.getElementById('fr-list-body').innerHTML =
        `<tr><td colspan="9" class="fr-empty"><i class="fas fa-spinner fa-spin"></i> Loading fee records...</td></tr>`;

    _frStudents = getRealStudents().filter(s => feeClassMatches(s, scope)).filter(isStudentBillable);
    const { months, maps } = await _frLoadMonths(true);
    if (token !== _frLoadToken) return;

    _frRecords = new Map();
    _frStudents.forEach(st => {
        const rec = _frBuildRecord(st, months, maps);
        _frRecords.set(rec.id, rec);
    });
    _frRenderList();
}

function _frRenderList() {
    const body = document.getElementById('fr-list-body');
    const recs = _frStudents.map(st => _frRecords.get(String(st.regNo || st.id))).filter(Boolean);
    const isAll = isAllFeeClasses(currentFeeClassName);

    if (!recs.length) {
        body.innerHTML = `<tr><td colspan="9" class="fr-empty">No active students found.</td></tr>`;
        document.getElementById('fr-list-summary').innerHTML = '';
        return;
    }

    const totCharged = recs.reduce((t, r) => t + r.charged, 0);
    const totPaid = recs.reduce((t, r) => t + r.paidTotal, 0);
    const totOut = recs.reduce((t, r) => t + r.outstanding, 0);
    document.getElementById('fr-list-summary').innerHTML = _frSummaryCards([
        { label: 'Students', value: recs.length },
        { label: 'Total Charged', value: _frMoney(totCharged) },
        { label: 'Total Paid', value: _frMoney(totPaid), cls: 'fr-good' },
        { label: 'Outstanding', value: _frMoney(totOut), cls: 'fr-bad' }
    ]);

    body.innerHTML = recs.map(r => {
        const s = r.student;
        const idAttr = escapeForAttr(r.id);
        return `
            <tr>
                <td><span class="hrk-id-badge">${escapeHtml(r.id)}</span></td>
                <td>
                    <strong>${escapeHtml(s.fullName || '')}</strong>
                    ${isAll ? `<br><span class="fee-class-tag">${escapeHtml(_classDisplayLabel(s.studentClass || ''))}${s.section ? ' · ' + escapeHtml(s.section) : ''}</span>` : ''}
                </td>
                <td>${escapeHtml(s.guardianName || '-')}</td>
                <td>${r.rows.length}</td>
                <td>${_frMoney(r.charged)}</td>
                <td style="color:#16a34a;font-weight:700;">${_frMoney(r.paidTotal)}</td>
                <td style="color:${r.outstanding >= 0.5 ? '#c2410c' : '#16a34a'};font-weight:700;">${_frMoney(r.outstanding)}${_advanceLineHtml(s) ? `<br>${_advanceLineHtml(s)}` : ''}</td>
                <td>${r.lastPaid ? _frDateLabel(new Date(r.lastPaid)) : '—'}</td>
                <td><button class="btn-tiny" onclick="openFeeRecordDetail('${idAttr}')"><i class="fas fa-eye"></i> View</button></td>
            </tr>`;
    }).join('');
    filterFeeRecordList();
}

function filterFeeRecordList() {
    const q = (document.getElementById('fr-search-input').value || '').trim().toLowerCase();
    let visible = 0, total = 0;
    document.querySelectorAll('#fr-list-body tr').forEach(tr => {
        if (tr.children.length < 3) return;
        total++;
        const match = !q || tr.innerText.toLowerCase().includes(q);
        tr.style.display = match ? '' : 'none';
        if (match) visible++;
    });
    document.getElementById('fr-search-count').textContent =
        total ? (q ? `${visible} of ${total} students` : `${total} students`) : '';
}

/* ---- Pane 2: one student's record ---- */
function backToFeeRecordList() {
    document.getElementById('fr-detail-pane').style.display = 'none';
    document.getElementById('fr-list-pane').style.display = 'block';
    document.getElementById('fr-title').textContent = `Fee Record — ${feeClassTitle(currentFeeClassName)}`;
    document.getElementById('fr-subtitle').textContent = _frSessionSubtitle();
}

function openFeeRecordDetail(studentId) {
    const rec = _frRecords.get(String(studentId));
    if (rec) _frRenderDetail(rec);
}

/** Row-level "Record" button: opens straight to that student's record. */
async function openFeeRecordForStudent(studentId) {
    const student = getRealStudents().find(s => String(s.regNo || s.id) === String(studentId));
    if (!student) { showFinanceToast('Student not found.', 'error'); return; }
    const token = ++_frLoadToken;
    _frOpenedFromList = false;

    _frShowModal('Fee Record', student.fullName || '');
    document.getElementById('fr-list-pane').style.display = 'none';
    document.getElementById('fr-detail-pane').style.display = 'block';
    document.getElementById('fr-back-btn').style.display = 'none';
    document.getElementById('fr-student-head').innerHTML = '';
    document.getElementById('fr-detail-summary').innerHTML = '';
    document.getElementById('fr-payments-body').innerHTML = '';
    document.getElementById('fr-month-body').innerHTML =
        `<tr><td colspan="11" class="fr-empty"><i class="fas fa-spinner fa-spin"></i> Loading fee record...</td></tr>`;

    const { months, maps } = await _frLoadMonths(true);
    if (token !== _frLoadToken) return;
    const rec = _frBuildRecord(student, months, maps);
    _frRecords.set(rec.id, rec);
    _frRenderDetail(rec);
}

function _frRenderDetail(rec) {
    const s = rec.student;
    document.getElementById('fr-list-pane').style.display = 'none';
    document.getElementById('fr-detail-pane').style.display = 'block';
    document.getElementById('fr-back-btn').style.display = _frOpenedFromList ? '' : 'none';
    document.getElementById('fr-title').textContent = 'Fee Record';
    document.getElementById('fr-subtitle').textContent = s.fullName || '';

    document.getElementById('fr-student-head').innerHTML = `
        <div class="fr-student-name">${escapeHtml(s.fullName || '')}</div>
        <div class="fr-student-meta">
            <span><i class="fas fa-id-badge"></i> ${escapeHtml(rec.id)}</span>
            <span><i class="fas fa-layer-group"></i> ${escapeHtml(_classDisplayLabel(s.studentClass || ''))}${s.section ? ' · ' + escapeHtml(s.section) : ''}</span>
            <span><i class="fas fa-user"></i> ${escapeHtml(s.guardianName || '-')}</span>
        </div>`;

    document.getElementById('fr-detail-summary').innerHTML = _frSummaryCards([
        { label: 'Months Billed', value: rec.rows.length },
        { label: 'Total Charged', value: _frMoney(rec.charged) },
        { label: 'Total Paid', value: _frMoney(rec.paidTotal), cls: 'fr-good' },
        { label: 'Outstanding', value: _frMoney(rec.outstanding), cls: rec.outstanding > 0.01 ? 'fr-bad' : 'fr-good' }
    ].concat(_advanceRecord(s) ? [
        { label: 'Advance Balance', value: _advanceMoney(getFeeAdvanceBalance(s)), cls: 'fr-good' },
        { label: 'Advance Left For', value: getFeeAdvanceBalance(s)
            ? describeAdvanceCoverage(getAdvanceCoverage(s, getFeeAdvanceBalance(s))) : 'Finished' }
    ] : []));

    const dash = v => (v === null || v === undefined) ? '—' : _frMoney(v);
    const zero = v => (v === null || v === undefined) ? '—' : (_frNum(v) > 0 ? _frMoney(v) : '—');
    document.getElementById('fr-month-body').innerHTML = rec.rows.length
        ? rec.rows.slice().reverse().map(r => `
            <tr>
                <td><strong>${escapeHtml(r.label)}</strong></td>
                <td>${dash(r.fee)}</td>
                <td>${zero(r.arrears)}</td>
                <td>${zero(r.fine)}</td>
                <td>${zero(r.discount)}</td>
                <td><strong>${_frMoney(r.payable)}</strong></td>
                <td style="color:#16a34a;font-weight:700;">${_frMoney(r.paid)}</td>
                <td style="color:${r.balance >= 0.5 ? '#c2410c' : '#16a34a'};font-weight:700;">${_frMoney(r.balance)}</td>
                <td>${_frStatusBadge(r.status)}</td>
                <td>${escapeHtml(r.paidOn)}</td>
                <td>${r.paid > 0 ? `<button type="button" class="btn-tiny btn-fee-receipt" onclick="openFeeReceiptForMonth('${escapeForAttr(rec.id)}', '${escapeForAttr(r.monthKey)}')"><i class="fas fa-print"></i> Receipt</button>` : '—'}</td>
            </tr>`).join('')
        : `<tr><td colspan="11" class="fr-empty">No fee has been billed to this student yet.</td></tr>`;

    // Payments of the whole record window (the session). The local list is
    // device-only, so any amount the server ledger says was paid but that
    // list does not account for is added back as a ledger line - otherwise a
    // refreshed page or a second device would show an empty history.
    const allLocal = (Array.isArray(s.feePayments) ? s.feePayments : []).filter(p => p && _frNum(p.amount) !== 0);
    const inWindow = p => {
        if (!rec.firstMonth) return true;
        if (/^\d{4}-\d{2}$/.test(p.monthKey || '')) return p.monthKey >= rec.firstMonth;
        const t = new Date(p.date).getTime();
        const from = new Date(Number(rec.firstMonth.slice(0, 4)), Number(rec.firstMonth.slice(5, 7)) - 1, 1).getTime();
        return isNaN(t) || t >= from;
    };
    const ledgerTsFor = mk => { const r = rec.rows.find(x => x.monthKey === mk); return r ? r.paidTs : 0; };

    const fromLedger = [];
    rec.rows.forEach(r => {
        if (r.paid <= 0) return;
        const localSum = allLocal
            .filter(p => p.monthKey === r.monthKey && p.method !== 'discount')
            .reduce((t, p) => t + _frNum(p.amount), 0);
        const fromAdvance = getAdvanceUsedInMonth(s, r.monthKey);
        if (fromAdvance > 0) {
            const e = _advanceRecord(s).entries.find(x => x.monthKey === r.monthKey && x.kind === 'Used');
            fromLedger.push({ date: (e && e.date) || '', monthKey: r.monthKey, amount: fromAdvance,
                feeType: 'Paid from Advance', method: '', notes: 'Taken from the advance automatically' });
        }
        const gap = r.paid - localSum - fromAdvance;
        if (gap > 0.5) {
            fromLedger.push({
                date: r.paidTs ? new Date(r.paidTs).toISOString() : '',
                monthKey: r.monthKey, amount: gap, feeType: 'Fee', method: '',
                notes: localSum > 0 ? 'Earlier payment(s), from the ledger' : 'From the ledger'
            });
        }
    });

    // Advance money received. Its months are listed separately as "Paid from Advance".
    const deposits = ((_advanceRecord(s) || {}).entries || []).filter(e => e.kind === 'Deposit').map(e => ({
        date: e.date || '', monthKey: e.monthKey, amount: e.amount, feeType: 'Advance Received', method: '', notes: e.note || ''
    }));
    const pays = allLocal.concat(deposits).filter(inWindow).concat(fromLedger)
        .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0));
    document.getElementById('fr-payments-body').innerHTML = pays.length
        ? pays.map(p => {
            let d = new Date(p.date);
            // A payment with no usable date borrows its month's ledger date.
            if (isNaN(d.getTime())) { const ts = ledgerTsFor(p.monthKey); if (ts) d = new Date(ts); }
            const isDiscount = p.method === 'discount';
            const monthLbl = /^\d{4}-\d{2}$/.test(p.monthKey || '')
                ? feeMonthDisplayLabel(p.monthKey, 'en-US', 'short') : (p.monthLabel || p.monthKey || '—');
            return `
                <tr>
                    <td>${isNaN(d.getTime()) ? 'Date not recorded' : _frDateLabel(d)}</td>
                    <td>${escapeHtml(monthLbl)}</td>
                    <td style="font-weight:700;color:${isDiscount ? '#b45309' : '#16a34a'};">${_frMoney(p.amount)}</td>
                    <td>${isDiscount ? 'Discount' : escapeHtml(p.feeType || 'Fee')}</td>
                    <td>${isDiscount ? '—' : escapeHtml(p.method || '—')}</td>
                    <td>${p.notes ? escapeHtml(p.notes) : '—'}</td>
                </tr>`;
        }).join('')
        : `<tr><td colspan="6" class="fr-empty">No payments recorded yet.</td></tr>`;
}

/** Today as yyyy-MM-dd in the browser's local timezone (for <input type="date">). */
function _todayIsoDate() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** yyyy-MM-dd -> a Date at local noon (avoids UTC parsing shifting the day). */
function _isoDateToLocalDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0) : null;
}

function _formatPaidDate(d) {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * The date a student's monthly fee was last paid, formatted for the PAID
 * voucher. Prefers the persisted backend ledger (payDate, then
 * lastTransactionDate for rows paid before payment dates existed), then the
 * newest local payment for the month. Returns '' when nothing is known so
 * the stamp simply shows PAID as before.
 */
function getFeePaidDateLabel(student, monthKey) {
    if (!student) return '';
    const studentId = student.regNo || student.id;
    const rec = (_studentFeeStatusMonthKey === monthKey) ? _studentFeeStatusCache[studentId] : null;
    if (rec) {
        if (rec.payDate) return String(rec.payDate);
        // lastTransactionDate is also touched when a voucher is generated, so
        // only trust it as a "paid on" date when money was actually received.
        if (Number(rec.paidAmount) > 0 && rec.lastTransactionDate) {
            const d = new Date(rec.lastTransactionDate);
            if (!isNaN(d.getTime())) return _formatPaidDate(d);
        }
    }
    const pays = (Array.isArray(student.feePayments) ? student.feePayments : [])
        .filter(p => p.monthKey === monthKey && p.method !== 'discount' && p.date)
        .map(p => new Date(p.date))
        .filter(d => !isNaN(d.getTime()))
        .sort((a, b) => b - a);
    return pays.length ? _formatPaidDate(pays[0]) : '';
}

/** For a combined Family Voucher: the most recent payment date among the siblings. */
function _familyPaidDateLabel(group, monthKey) {
    const labels = (group || []).map(st => getFeePaidDateLabel(st, monthKey)).filter(Boolean);
    if (!labels.length) return '';
    const parsed = labels.map(l => ({ l, t: Date.parse(l) })).filter(x => !isNaN(x.t)).sort((a, b) => b.t - a.t);
    return parsed.length ? parsed[0].l : labels[0];
}

/** PAID stamp markup, with "Paid on <date>" underneath when the date is known. */
function buildPaidStampHTML(dateLabel) {
    const dateLine = dateLabel
        ? `<span class="paid-stamp-date">Paid on ${escapeHtml(dateLabel)}</span>`
        : '';
    return `<div class="paid-stamp-overlay"><span class="paid-stamp-word">PAID</span>${dateLine}</div>`;
}

let _feePaymentSaving = false;
async function saveSimpleStudentFeePayment() {
    if (_feePaymentSaving) return;      // a double click must not record the money twice
    _feePaymentSaving = true;
    try { await _saveSimpleStudentFeePayment(); } finally { _feePaymentSaving = false; }
}

async function _saveSimpleStudentFeePayment() {
    const studentId = document.getElementById('add-fees-student-id').value;
    const totalPaid = parseFloat(document.getElementById('afm-pay-amount').value) || 0;
    const discountInput = document.getElementById('afm-pay-discount');
    const totalDiscount = discountInput ? (parseFloat(discountInput.value) || 0) : 0;
    // Sibling payment: share the amount out (see allocateSiblingPayment). With no
    // ticked siblings the opened student simply gets all of it, as before.
    const tickedSiblings = _afmCheckedSiblings();
    const split = tickedSiblings.length
        ? allocateSiblingPayment(afmCurrentStudent, afmCurrentPendingAmount, tickedSiblings, totalPaid, totalDiscount)
        : [{ student: afmCurrentStudent, isMain: true, paid: totalPaid, discount: totalDiscount }];
    const siblingShares = split.filter(r => !r.isMain && (r.paid > 0 || r.discount > 0));
    const discount = split[0].discount;
    // FEATURE — advance fees: whatever is more than the whole bill (siblings included) belongs
    // to the opened student's coming months. Only the rest goes on this month's bill.
    const grossDue = afmCurrentPendingAmount + tickedSiblings.reduce((a, row) => a + row.pending, 0);
    const advance = _afmAdvancePart(totalPaid, Math.max(0, grossDue - totalDiscount));
    const paid = Math.round((split[0].paid - advance) * 100) / 100;
    const method = (document.getElementById('af-payment-method') || {}).value || 'cash';
    const notesInput = document.getElementById('af-fee-notes');
    const notes = notesInput ? notesInput.value.trim() : '';
    const dateInput = document.getElementById('afm-pay-date');
    const paymentDateIso = (dateInput && dateInput.value) ? dateInput.value : _todayIsoDate();
    if (paymentDateIso > _todayIsoDate()) {
        showFinanceToast('Payment date cannot be in the future.', 'error');
        return;
    }
    const paymentDateObj = _isoDateToLocalDate(paymentDateIso) || new Date();
    // Today keeps its real time; a backdated payment is filed at noon of that day.
    const paymentDateStamp = (paymentDateIso === _todayIsoDate() ? new Date() : paymentDateObj).toISOString();

    // FEATURE — "Fine Waived Off": ticking the waiver is enough on its own,
    // even when no money is being paid right now.
    if (totalPaid <= 0 && totalDiscount <= 0 && !afmWaiveLateFine) {
        showFinanceToast('Please enter a payment amount.', 'error');
        return;
    }

    const monthKey = getCurrentFeeMonthKey();

    if (advance > 0) {
        if (!_feeAdvanceSupported) await refreshFeeAdvanceCache();
        if (!_feeAdvanceSupported) {
            showFinanceToast('Advance fees could not be saved: the server did not answer or has not been updated yet. Nothing was recorded.', 'error');
            return;
        }
        const c = getAdvanceCoverage(afmCurrentStudent, getFeeAdvanceBalance(afmCurrentStudent) + advance);
        const ok = await ssConfirm(
            `${totalPaid - advance > 0 ? `Rs. ${(Math.round((totalPaid - advance) * 100) / 100).toLocaleString()} pays the current bill.\n` : ''}`
            + `Rs. ${advance.toLocaleString()} will be saved as advance fees for ${afmCurrentStudent.fullName || 'this student'}.\n\n`
            + `The advance covers ${describeAdvanceCoverage(c)}.`,
            { title: 'Save Advance Fees', confirmLabel: 'Save Advance', cancelLabel: 'Go Back', danger: false }
        );
        if (!ok) return;
    }

    // Record the waiver BEFORE anything is saved, so every total below
    // (remaining balance, auto-settle of fines) is calculated without the fine.
    let waivedAmount = 0;
    if (afmWaiveLateFine && afmCurrentStudent) {
        const fw = computeFeeBreakdown(afmCurrentStudent);
        if (fw.isPastDue && fw.lateFeeSurcharge > 0) {
            const reasonEl = document.getElementById('afm-waive-reason');
            waivedAmount = fw.lateFeeSurcharge;
            const waiverSynced = await setLateFineWaiver(afmCurrentStudent, monthKey, waivedAmount, reasonEl ? reasonEl.value.trim() : '');
            if (!waiverSynced) {
                showFinanceToast('Late fine waived on this device only — could not reach the server.', 'error');
            }
        }
    }
    // Label the payment with the fee-billing month (monthKey), not the raw
    // calendar month, so the month name in payment history always matches the
    // month the payment was filed under.
    const monthLabel = getCurrentFeeMonthLabel();

    // BUGFIX — "Pay Bill doesn't work / stays View & Pay after paying":
    // This used to ONLY call apiRequest("/pay", ...) against a backend at
    // localhost:8080. apiRequest() swallows network errors and returns null
    // (see its try/catch), so with no backend running the call was a silent
    // no-op — nothing was ever written to student.feePayments, which is the
    // array every balance/status calculation (getFeeRowFinance, the fee
    // table, the voucher) actually reads. We still ping the backend as a
    // best-effort sync, but the payment is now ALSO saved locally so the
    // UI and dashboard always reflect it immediately regardless of backend.
    //
    // BUGFIX #2 — "Still shows Pending right after paying":
    // getFeeRowFinance() always prefers a successful backend /status
    // response over the local fallback (it only falls back when the
    // backend is unreachable). This /pay call used to be fired WITHOUT
    // awaiting it, and renderFees() ran immediately afterwards, issuing a
    // GET /status/... for the same student. That GET could reach the
    // server and return BEFORE the POST /pay above finished committing the
    // new paidAmount to MySQL — so the row re-rendered with the stale
    // pre-payment "Pending" status even though the payment had actually
    // been saved (locally right away, and on the backend a moment later).
    // Awaiting the POST here guarantees the backend write is committed
    // before we re-render, so the very next /status GET reflects it.
    // The opened student's share is only sent when there is one: with sibling
    // payment the whole amount can go to the siblings (this bill already paid).
    let mainSaved = null;       // the server's answers: a receipt is only offered for money it confirmed
    if (advance > 0) {
        // Bill and advance are saved together. Unlike a plain payment there is no local
        // copy to fall back on, so if the server did not save it, say so and keep the
        // window open with everything still typed in.
        const saved = await apiRequest("/pay", "POST", {
            regNo: studentId, monthKey, amount: paid, discount, advance, paymentDate: paymentDateIso, notes
        });
        if (!saved) {
            await refreshStudentFeeStatusCache();
            showFinanceToast('The server did not confirm this payment. Check the student\'s Fee Record before trying again.', 'error');
            return;
        }
        mainSaved = saved;
    } else if (paid > 0 || discount > 0 || siblingShares.length === 0) {
        try {
            mainSaved = await apiRequest("/pay", "POST", { regNo: studentId, monthKey, amount: paid, discount, paymentDate: paymentDateIso });
        } catch (e) {
            // Backend unreachable/failed — local save below still keeps the
            // UI correct via getFeeRowFinance()'s local fallback.
        }
    }
    // Each sibling's share is recorded on that sibling, the same way.
    for (const share of siblingShares) {
        try {
            share.saved = await apiRequest("/pay", "POST", {
                regNo: share.student.regNo || share.student.id, monthKey,
                amount: share.paid, discount: share.discount, paymentDate: paymentDateIso,
            });
        } catch (e) { /* local save below keeps the UI right until the next sync */ }
    }

    const students = getRealStudents();
    const student = afmCurrentStudent
        ? findStudentExact(students, studentId, afmCurrentStudent.fullName)
        : findStudentExact(students, studentId);

    if (!student) { showFinanceToast('Student not found — payment was not saved.', 'error'); return; }
    if (!Array.isArray(student.feePayments)) student.feePayments = [];

    if (paid > 0) {
        student.feePayments.push({
            amount: paid,
            monthKey,
            monthLabel,
            feeType: 'Monthly Fee',
            method,
            date: paymentDateStamp,
            notes
        });
    }
    // Record the on-the-spot discount too — otherwise a discounted bill
    // never reaches remainingBalance <= 0 (the balance calc only knows
    // about actual payments), so it would stay "Partial" forever even
    // though the admin fully settled it with a discount applied.
    if (discount > 0) {
        student.feePayments.push({
            amount: discount,
            monthKey,
            monthLabel,
            feeType: 'On-the-spot Discount',
            method: 'discount',
            date: paymentDateStamp,
            notes: notes || 'Discount applied at time of payment'
        });
    }

    // Siblings' shares, on each sibling's own payment list.
    const paidVia = `Paid together with ${student.fullName || 'sibling'} (sibling payment)`;
    siblingShares.forEach(share => {
        const sib = share.student;
        if (!Array.isArray(sib.feePayments)) sib.feePayments = [];
        if (share.paid > 0) {
            sib.feePayments.push({ amount: share.paid, monthKey, monthLabel, feeType: 'Monthly Fee', method,
                date: paymentDateStamp, notes: notes ? `${notes} — ${paidVia}` : paidVia });
        }
        if (share.discount > 0) {
            sib.feePayments.push({ amount: share.discount, monthKey, monthLabel, feeType: 'On-the-spot Discount', method: 'discount',
                date: paymentDateStamp, notes: `Discount applied at time of payment — ${paidVia}` });
        }
    });

    saveStudentsCache(students);
    // Refresh the authoritative backend status cache now (rather than
    // waiting up to 10s for the next live-sync poll) so the Collected/
    // Pending totals rendered just below reflect this payment immediately.
    await refreshStudentFeeStatusCache();

    // FEATURE — auto-clear any fine once this payment fully settles the
    // bill (fee + fine). See autoSettleFinesIfFullyPaid() above.
    await autoSettleFinesIfFullyPaid(student, monthKey);
    for (const share of siblingShares) await autoSettleFinesIfFullyPaid(share.student, monthKey);
    refreshFineRecordsListIfVisible();

    afmWaiveLateFine = false;
    afmSiblingRows = [];
    const mainStudentForToast = student;
    const childCount = 1 + siblingShares.length - ((paid > 0 || discount > 0) ? 0 : 1);
    showFeeSuccessToast(advance > 0
        ? `Payment saved. Advance balance ${_advanceMoney(getFeeAdvanceBalance(mainStudentForToast))}, covers `
            + describeAdvanceCoverage(getAdvanceCoverage(mainStudentForToast, getFeeAdvanceBalance(mainStudentForToast)))
        : siblingShares.length
        ? `Payment of Rs. ${totalPaid.toLocaleString()} recorded for ${childCount} children` + (waivedAmount > 0 ? ` (late fine Rs. ${waivedAmount} waived)` : '')
        : paid > 0
        ? `Payment of Rs. ${paid} recorded successfully` + (waivedAmount > 0 ? ` (late fine Rs. ${waivedAmount} waived)` : '')
        : (waivedAmount > 0 ? `Late fine of Rs. ${waivedAmount} waived off` : 'Saved'));
    closeAddFeesModal();
    const className = currentFeeClassName
        || document.getElementById('selected-class-title').innerText.replace('Fee Records: ', '');
    renderFees(className);
    // Class-card badges and any dashboard widgets reading 'edu_students'
    // should reflect the new Paid status immediately too.
    renderClassCardGrid();

    if (totalPaid > 0) {
        const items = [{ student, paid, discount, ledger: mainSaved }]
            .concat(siblingShares.map(r => ({ student: r.student, paid: r.paid, discount: r.discount, ledger: r.saved })));
        openFeeReceiptAfterPayment({ items, monthKey, method, notes, advance, dateIso: paymentDateIso });
    }
}

function closeAddFeesModal() {
    document.getElementById('add-fees-modal').style.display = 'none';
}

function showFeeSuccessToast(message) {
    let toast = document.getElementById('fee-success-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'fee-success-toast';
        toast.className = 'fee-success-toast';
        document.body.appendChild(toast);
    }
    toast.innerHTML = `<i class="fas fa-check-circle"></i> ${SSX.esc(message)}`;
    toast.classList.add('toast-visible');
    setTimeout(() => toast.classList.remove('toast-visible'), 3200);
}

// (renderAddFeesModal replaced above)

function renderPaymentHistory(student) {
    const payments = (student.feePayments || []).slice().reverse();
    const container = document.getElementById('af-payment-history');

    if (payments.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:20px; color:#94a3b8;"><i class="fas fa-inbox" style="font-size:1.8rem; display:block; margin-bottom:8px;"></i> No payment records yet.</div>`;
        return;
    }

    let html = `<div class="af-history-list">`;
    payments.forEach(p => {
        const date = new Date(p.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const methodIcons = { cash: 'fa-money-bill-wave', bank: 'fa-university', cheque: 'fa-file-alt', online: 'fa-mobile-alt' };
        const icon = methodIcons[p.method] || 'fa-receipt';
        html += `
            <div class="af-history-item">
                <div class="af-history-icon"><i class="fas ${icon}"></i></div>
                <div class="af-history-details">
                    <strong>Rs. ${p.amount.toLocaleString()}</strong>
                    <span>${SSX.esc(p.feeType)} &bull; ${SSX.esc(p.method)} &bull; ${date}</span>
                    ${p.notes ? `<span class="af-history-note">${SSX.esc(p.notes)}</span>` : ''}
                </div>
                <div class="af-history-month">${p.monthLabel || p.monthKey}</div>
            </div>`;
    });
    html += `</div>`;
    container.innerHTML = html;
}

// (saveStudentFeePayment, closeAddFeesModal, showFeeSuccessToast replaced above)


/* ============================================
   ADVANCE SALARY STORAGE HELPERS
   ============================================ */
function getAdvanceRecords() {
    return _staffAdvancesCache;
}
function saveAdvanceRecords(list) {
    _staffAdvancesCache = list;
    _backendSave(API_BASE, ENDPOINTS.staffAdvances, 'PUT', { items: list });
}
// BUGFIX — "Advance Salary status stays Pending after the full salary is
// paid": this used to sum every advance ever taken for the staff member,
// with no regard for paymentStatus. Once a payroll run settles an advance
// (FinanceController#paySalary flips it "Advance" -> "Settled"), the raw
// GET /staff-advances list still returns that row forever (it's an
// append-only ledger) — so the old sum kept showing the same "outstanding"
// amount even after it had been fully paid off, making it look like the
// advance was still Pending. Only "Advance" (i.e. not yet settled) rows
// represent money the staff member has drawn that hasn't been reconciled
// against a salary payment yet — that's the only figure that belongs in
// an "outstanding advance" total.
function getTotalAdvance(staffId) {
    return getAdvanceRecords()
        .filter(r => String(r.staffId) === String(staffId))
        .filter(r => String(r.paymentStatus || 'Advance').toLowerCase() !== 'settled')
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);
}

function getSalaryRecordForStaffMonth(staffId, monthKey) {
    return _salaryRecordsCache.find(record =>
        String(record && record.staffId) === String(staffId) &&
        monthKeyFromDateValue(record && (record.monthKey ?? record.month)) === String(monthKey)
    ) || null;
}

function getStaffSalaryStartMonthKey(staff) {
    const explicitMonth = monthKeyFromDateValue(staff && staff.joiningMonthKey);
    if (explicitMonth) return explicitMonth;

    const staffRecords = _salaryRecordsCache
        .filter(record => String(record && record.staffId) === String(staff && staff.id))
        .map(record => monthKeyFromDateValue(record && (record.monthKey ?? record.month)))
        .filter(Boolean)
        .sort();
    return staffRecords[0] || '';
}

function isStaffActiveForSalaryMonth(staff, monthKey) {
    const startMonthKey = getStaffSalaryStartMonthKey(staff);
    return !startMonthKey || String(monthKey) >= startMonthKey;
}

function upsertSalaryRecordCache(record) {
    if (!record) return;
    const existingIndex = _salaryRecordsCache.findIndex(item =>
        (record.id != null && String(item.id) === String(record.id)) ||
        (String(item.staffId) === String(record.staffId) &&
         String(item.monthKey) === String(record.monthKey))
    );
    if (existingIndex === -1) {
        _salaryRecordsCache.push(record);
    } else {
        _salaryRecordsCache[existingIndex] = record;
    }
}

function isSalaryPaid(staffId, monthKey) {
    return !!getSalaryRecordForStaffMonth(staffId, monthKey);
}

/**
 * FEATURE — "salary to give becomes RS 0 should show Paid, not Pending":
 * previews this month's Total Due for a staff member using the exact same
 * formula payCurrentSalary()/showSalaryBreakdown() use (Gross Salary +
 * Bonus − Security − Fines, floored at 0) — WITHOUT requiring an actual
 * SALARY record to exist yet. Fines (manual + absence) alone can already
 * wipe out a small base salary, in which case there's genuinely nothing
 * left to pay, so this lets every "is this staff member Paid?" check
 * below treat RS 0 due the same as an actual RS 0 payroll entry, instead
 * of leaving it stuck on "Pending" until an admin runs a $0 payment just
 * to clear the badge.
 */
function getEffectiveSalaryDuePreview(staff, monthKey) {
    const staffId = staff && staff.id;
    const bonusRecords = getStaffBonusData();
    const fineRecords  = getStaffFinesData();
    const matchStaff = r => String(r.staffId) === String(staffId) || String(r.id) === String(staffId);
    const matchMonth = r => !r.monthKey || r.monthKey === monthKey;

    const totalBonus = bonusRecords
        .filter(r => matchStaff(r) && matchMonth(r))
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const totalFine = fineRecords
        .filter(r => matchStaff(r) && matchMonth(r))
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const baseSalary = Number(staff.salary) || 0;
    const secInfo = computeMonthlySecurity(staff);
    const manualSecurity = Number(staff.security) || 0;
    const security = secInfo.monthlyDue + manualSecurity;
    const absenceFine = Number(staff.fines) || 0;
    const combinedFine = totalFine + absenceFine;

    return Math.max(0, baseSalary + totalBonus - security - combinedFine);
}

/**
 * Whether a staff member's salary for this month should read "Paid" —
 * either because a SALARY record already exists for the month, or
 * because there's nothing left to pay in the first place (see
 * getEffectiveSalaryDuePreview above). Only applies to the CURRENT
 * month — a past month with no record genuinely has no data to preview
 * from, so it's left alone (see isCurrentMonth guards elsewhere on this
 * page for the same reasoning).
 */
function isSalaryEffectivelyPaid(staff, monthKey) {
    if (isSalaryPaid(staff.id, monthKey)) return true;
    if (monthKey !== getCurrentMonthKey()) return false;
    return getEffectiveSalaryDuePreview(staff, monthKey) <= 0;
}

/* ============================================
   TEACHING SALARY PAGE
   ============================================ */
function initTeachingSalaryPage() {
    const monthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    document.getElementById('current-salary-month').value = monthYear;
    renderTeachingSalaries();
}

function renderTeachingSalaries(filterText = '') {
    const tbody = document.getElementById('teaching-salary-tbody');
    if (!tbody) return;

    // Staff for the salary pages is read from the in-memory backend mirror
    // (_staffCache — see refreshStaffCache()), exactly like every other
    // entity on this page. No localStorage / getGlobalData() involved.
    const teachers = getStaffCache('Teaching');
    const currentMonthKey = getCurrentMonthKey();

    const filtered = teachers.filter(t =>
        (t.name || '').toLowerCase().includes(filterText.toLowerCase()) ||
        (t.id || '').toLowerCase().includes(filterText.toLowerCase())
    );

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-row">No teaching staff found.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(t => {
        const isPaid = isSalaryEffectivelyPaid(t, currentMonthKey);
        const advance = getTotalAdvance(t.id);
        const absenceFine = Number(t.fines) || 0;
        const absentDays  = Number(t.absentDaysThisMonth) || 0;
        const basicSalary = Number(t.salary) || 0;
        const fineLabel = absenceFine > 0
            ? `<span style="color:#ef4444;font-weight:600;">− RS ${absenceFine.toLocaleString()}</span><span style="font-size:10px;color:var(--text-secondary);display:block;">${absentDays}d absent</span>`
            : `<span style="color:var(--text-secondary);font-size:12px;">None</span>`;
        return `
            <tr class="salary-row-clickable" onclick="showSalaryBreakdown('${SSX.jsStr(t.id)}', 'Teaching')" title="Click to view salary breakdown">
                <td class="teacher-id-cell">${SSX.esc(t.id)}</td>
                <td>
                    <div style="font-weight:600;">${SSX.esc(t.name)}</div>
                    <div style="font-size:11px; color:var(--text-secondary);">${t.classes ? 'Class ' + t.classes : ''}</div>
                </td>
                <td>${SSX.esc(t.teacherRole || t.subjects || 'Teacher')}</td>
                <td><strong class="salary-amount">RS ${basicSalary.toLocaleString()}</strong></td>
                <td>${fineLabel}</td>
                <td><strong style="color:#eab308;">RS ${advance.toLocaleString()}</strong></td>
                <td>
                    <span class="status-badge ${isPaid ? 'status-paid' : 'status-pending'}">
                        <i class="fas ${isPaid ? 'fa-check-circle' : 'fa-clock'}"></i>
                        ${isPaid ? 'Paid' : 'Pending'}
                    </span>
                </td>
                <td>${salarySlipButton(t.id)}</td>
            </tr>
        `;
    }).join('');
}

function filterTeachingSalaries() {
    renderTeachingSalaries(document.getElementById('teacher-salary-search').value);
}

/* ============================================
   NON-TEACHING SALARY PAGE
   ============================================ */
function initNonTeachingSalaryPage() {
    const monthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const el = document.getElementById('current-salary-month-nt');
    if (el) el.value = monthYear;
    renderNonTeachingSalaries();
}

function renderNonTeachingSalaries(filterText = '') {
    const tbody = document.getElementById('non-teaching-salary-tbody');
    if (!tbody) return;
    const workers = getStaffCache('Non-Teaching');
    const currentMonthKey = getCurrentMonthKey();

    const filtered = workers.filter(w =>
        w.name.toLowerCase().includes(filterText.toLowerCase()) ||
        w.id.toLowerCase().includes(filterText.toLowerCase())
    );

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-row">No matching workers found.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(w => {
        const isPaid = isSalaryEffectivelyPaid(w, currentMonthKey);
        const advance = getTotalAdvance(w.id);
        const absenceFine = Number(w.fines) || 0;
        const absentDays  = Number(w.absentDaysThisMonth) || 0;
        const fineLabel   = absenceFine > 0
            ? `<span style="color:#ef4444;font-weight:600;">− RS ${absenceFine.toLocaleString()}</span><span style="font-size:10px;color:var(--text-secondary);display:block;">${absentDays}d absent</span>`
            : `<span style="color:var(--text-secondary);font-size:12px;">None</span>`;
        return `
            <tr class="salary-row-clickable" onclick="showSalaryBreakdown('${SSX.jsStr(w.id)}', 'Non-Teaching')" title="Click to view salary breakdown">
                <td class="teacher-id-cell">${SSX.esc(w.id)}</td>
                <td>
                    <div style="font-weight:600;">${SSX.esc(w.name)}</div>
                    <div style="font-size:11px; color:var(--text-secondary);">${SSX.esc(w.email || '')}</div>
                </td>
                <td>${SSX.esc(w.job || 'Worker')}</td>
                <td><strong class="salary-amount">RS ${(Number(w.salary) || 0).toLocaleString()}</strong></td>
                <td>${fineLabel}</td>
                <td><strong style="color:#eab308;">RS ${advance.toLocaleString()}</strong></td>
                <td>
                    <span class="status-badge ${isPaid ? 'status-paid' : 'status-pending'}">
                        <i class="fas ${isPaid ? 'fa-check-circle' : 'fa-clock'}"></i>
                        ${isPaid ? 'Paid' : 'Pending'}
                    </span>
                </td>
                <td>${salarySlipButton(w.id)}</td>
            </tr>
        `;
    }).join('');
}

function filterNonTeachingSalaries() {
    const el = document.getElementById('worker-salary-search');
    renderNonTeachingSalaries(el ? el.value : '');
}

/* ============================================
   SALARY BREAKDOWN PANEL (shared)
   ============================================ */
function showSalaryBreakdown(staffId, category = 'Teaching') {
    let list = getStaffCache(category);
    let staff = list.find(s => String(s.id) === String(staffId));
    if (!staff) {
        // Fallback: scan all staff categories (key for non-teaching may differ)
        for (const key of Object.keys(_staffCache || {})) {
            const found = getStaffCache(key).find(s => String(s.id) === String(staffId));
            if (found) { staff = found; category = key; break; }
        }
    }
    if (!staff) return;

    const bonusRecords = getStaffBonusData();
    const fineRecords  = getStaffFinesData();
    const matchStaff = r => String(r.staffId) === String(staffId) || String(r.id) === String(staffId);
    const currentMonthKey = getCurrentMonthKey();
    const matchMonth = r => !r.monthKey || r.monthKey === currentMonthKey;

    const totalBonus = bonusRecords
        .filter(r => matchStaff(r) && matchMonth(r))
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const totalFine = fineRecords
        .filter(r => matchStaff(r) && matchMonth(r))
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const baseSalary    = Number(staff.salary) || 0;
    const advanceTaken  = getTotalAdvance(staffId);

    // Security deposit auto-deduction (monthly until fully collected)
    const secInfo       = computeMonthlySecurity(staff);
    // Manual override (legacy) is added on top of the auto monthly deduction
    const manualSecurity = Number(staff.security) || 0;
    const security      = secInfo.monthlyDue + manualSecurity;

    // Auto absence fine (written by attendance.js applyAbsenceFines)
    const absenceFine   = Number(staff.fines) || 0;
    const absentDays    = Number(staff.absentDaysThisMonth) || 0;

    const fmt = n => 'RS ' + Math.max(0, n).toLocaleString();

    // BUGFIX — "Fine not subtracted correctly from Pending / Paid shows
    // less than what was given": this panel already has an authoritative
    // source of truth once a payment for this month exists — the SALARY
    // record itself, whose totalDue/amountPaid/pendingAmount were computed
    // server-side by Finance#calculateSalaryDue() (Total Due = Gross -
    // Fines - Security; Paid = Advance + Current Payment; Pending =
    // Total Due - Paid). Before that payment happens, show the same
    // preview formula payCurrentSalary() is about to send (see below —
    // it now sends manual fine + absence fine combined), so what's on
    // screen always matches what actually gets processed.
    const currentMonthKey2 = getCurrentMonthKey();
    const existingRecord = getSalaryRecordForStaffMonth(staffId, currentMonthKey2);
    const combinedFine = totalFine + absenceFine;

    // Unpaid balance left over from earlier, partly-paid months — rolled
    // into this month's Total Due (the backend does the same on /salary/pay).
    const arrearsPreview = _salaryRecordsCache
        .filter(r => String(r && r.staffId) === String(staffId))
        .filter(r => {
            const mk = monthKeyFromDateValue(r.monthKey ?? r.month);
            return mk && mk < currentMonthKey2 && !r.carriedForward && (Number(r.pendingAmount) || 0) > 0.01;
        })
        .reduce((sum, r) => sum + (Number(r.pendingAmount) || 0), 0);

    let totalDue, paidAmount, pendingAmount, arrears;
    if (existingRecord) {
        // Authoritative — straight from the backend, never recomputed here.
        arrears       = Number(existingRecord.arrears) || 0;
        totalDue      = Number(existingRecord.totalDue)     || 0;
        paidAmount    = Number(existingRecord.amountPaid)   || 0;
        pendingAmount = existingRecord.pendingAmount != null
            ? Number(existingRecord.pendingAmount)
            : Math.max(0, totalDue - paidAmount);
    } else {
        arrears = arrearsPreview;
        totalDue = Math.max(0, baseSalary + totalBonus + arrears - security - combinedFine);
        paidAmount = advanceTaken; // nothing paid yet this run beyond any advance already drawn
        pendingAmount = Math.max(0, totalDue - paidAmount);
    }

    document.getElementById('sbp-teacher-name').textContent = staff.name;
    document.getElementById('sbp-teacher-id').textContent   = staff.id;
    document.getElementById('sbp-total-salary').value   = fmt(baseSalary);
    document.getElementById('sbp-bonus').value          = fmt(totalBonus);
    document.getElementById('sbp-security').value       = secInfo.total > 0
        ? `${fmt(security)}  (${secInfo.collected.toLocaleString()} / ${secInfo.total.toLocaleString()})`
        : fmt(security);
    document.getElementById('sbp-fine').value           = fmt(totalFine);
    document.getElementById('sbp-advance-taken').value  = fmt(advanceTaken);
    // "Net Payable" card now always shows the Pending Amount (Total Due
    // minus everything already paid, advance included) — exact and
    // consistent with the Salary Records table and the Dashboard.
    document.getElementById('sbp-net-payable').value    = fmt(pendingAmount);
    const arrearsEl = document.getElementById('sbp-arrears');
    if (arrearsEl) arrearsEl.value = fmt(arrears);
    const totalDueEl = document.getElementById('sbp-total-due');
    if (totalDueEl) totalDueEl.value = fmt(totalDue);
    const monthLbl = document.getElementById('sbp-month-label');
    if (monthLbl) monthLbl.textContent = salaryMonthLabel(currentMonthKey2);
    const paidAmountEl = document.getElementById('sbp-paid-amount');
    if (paidAmountEl) paidAmountEl.value = fmt(paidAmount);

    // Absence fine — auto from attendance
    const absEl = document.getElementById('sbp-absence-fine');
    const absLabel = document.getElementById('sbp-absent-days-label');
    if (absEl) absEl.value = absenceFine > 0 ? fmt(absenceFine) : 'RS 0';
    if (absLabel) absLabel.textContent = absentDays > 0 ? `(${absentDays}d)` : '';

    // reset the bonus / advance forms
    ['sbp-advance-input-wrap', 'sbp-inline-bonus-wrap'].forEach(id => {
        const w = document.getElementById(id); if (w) w.classList.add('d-none');
    });
    ['sbp-add-bonus-btn', 'sbp-toggle-advance-btn'].forEach(id => {
        const b = document.getElementById(id); if (b) b.classList.remove('active');
    });
    ['sbp-advance-amount', 'sbp-inline-bonus-amount', 'sbp-inline-bonus-desc'].forEach(id => {
        const e = document.getElementById(id); if (e) e.value = '';
    });

    const panel = document.getElementById('salary-breakdown-panel');
    panel.dataset.teacherId = staffId;
    panel.dataset.category  = category;
    panel.classList.remove('d-none');
    const backdrop = document.getElementById('salary-breakdown-backdrop');
    if (backdrop) backdrop.classList.remove('d-none');
    document.body.style.overflow = 'hidden';

    // Show or hide the green "Paid" overlay.
    // FEATURE — also treat "nothing left to pay" (totalDue already 0,
    // e.g. fines wiped out the base salary) as Paid, same as
    // isSalaryEffectivelyPaid() elsewhere on this page — no reason to
    // force a $0 payroll run just to clear the badge.
    const hasRecord      = !!existingRecord;
    const isFullyPaid    = (hasRecord && pendingAmount <= 0.01) || totalDue <= 0 && !hasRecord;
    const isPartialPaid  = hasRecord && pendingAmount > 0.01;
    const isPaidThisMonth = hasRecord || totalDue <= 0;
    const paySalaryButton = document.getElementById('sbp-pay-salary-btn');
    if (paySalaryButton) {
        paySalaryButton.disabled = isPaidThisMonth;
        paySalaryButton.title = isPartialPaid
            ? 'Part-paid. The remaining balance moves to next month.'
            : (isPaidThisMonth ? 'Salary for this month is already settled' : 'Pay salary');
    }
    // Amount-to-pay field: pre-filled with the full pending amount, editable.
    const payAmt = document.getElementById('sbp-pay-amount');
    if (payAmt) {
        payAmt.value = isPaidThisMonth ? '' : Math.round(pendingAmount);
        payAmt.max = Math.round(pendingAmount);
        payAmt.disabled = isPaidThisMonth;
    }
    panel.dataset.pending = String(pendingAmount);
    const bonusBtnEl = document.getElementById('sbp-add-bonus-btn');
    if (bonusBtnEl) {
        bonusBtnEl.disabled = isPaidThisMonth;
        bonusBtnEl.title = isPaidThisMonth ? 'Salary for this month is already settled' : 'Add Bonus';
    }
    const payBox = document.getElementById('sbp-pay-box');
    if (payBox) payBox.classList.toggle('is-disabled', isPaidThisMonth);
    updateSalaryPayHint();
    if (isPartialPaid) {
        const hint = document.getElementById('sbp-pay-hint');
        if (hint) {
            hint.className = 'sbp-pay-hint warn';
            hint.innerHTML = `<i class="fas fa-info-circle"></i> Part-paid. ${fmt(pendingAmount)} will be added to ${salaryMonthLabel(nextMonthKey(currentMonthKey2))}.`;
        }
    }
    let paidOverlay = panel.querySelector('.sbp-paid-overlay');
    if (!paidOverlay) {
        paidOverlay = document.createElement('div');
        paidOverlay.className = 'sbp-paid-overlay';
        paidOverlay.innerHTML = `
            <div class="sbp-paid-badge">
                <i class="fas fa-check-circle"></i>
                <span>Paid for This Month</span>
            </div>
        `;
        panel.appendChild(paidOverlay);
    }
    paidOverlay.style.display = isFullyPaid ? 'flex' : 'none';
}

function nextMonthKey(mk) {
    const [y, m] = String(mk).split('-').map(Number);
    const d = new Date(y, m, 1); // JS month is 0-based, so m == next month
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function salaryMonthLabel(mk) {
    const [y, m] = String(mk).split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}
function fillFullSalaryAmount() {
    const panel = document.getElementById('salary-breakdown-panel');
    const el = document.getElementById('sbp-pay-amount');
    if (!panel || !el || el.disabled) return;
    el.value = Math.round(Number(panel.dataset.pending) || 0);
    updateSalaryPayHint();
}
function updateSalaryPayHint() {
    const panel = document.getElementById('salary-breakdown-panel');
    const el = document.getElementById('sbp-pay-amount');
    const hint = document.getElementById('sbp-pay-hint');
    if (!panel || !el || !hint) return;
    const pending = Number(panel.dataset.pending) || 0;
    if (el.disabled) { hint.className = 'sbp-pay-hint'; hint.textContent = ''; return; }
    const val = Number(el.value);
    if (el.value === '' || isNaN(val) || val < 0) {
        hint.className = 'sbp-pay-hint'; hint.textContent = 'Enter how much is being paid now.'; return;
    }
    if (val > pending + 0.01) {
        hint.className = 'sbp-pay-hint err';
        hint.innerHTML = `<i class="fas fa-times-circle"></i> Cannot exceed RS ${Math.round(pending).toLocaleString()}.`;
        return;
    }
    const rest = Math.max(0, pending - val);
    if (rest > 0.01) {
        hint.className = 'sbp-pay-hint warn';
        hint.innerHTML = `<i class="fas fa-arrow-right"></i> RS ${Math.round(rest).toLocaleString()} will carry to ${salaryMonthLabel(nextMonthKey(getCurrentMonthKey()))}.`;
    } else {
        hint.className = 'sbp-pay-hint ok';
        hint.innerHTML = '<i class="fas fa-check-circle"></i> Full amount, nothing carried forward.';
    }
}

function closeSalaryBreakdown() {
    document.getElementById('salary-breakdown-panel').classList.add('d-none');
    const backdrop = document.getElementById('salary-breakdown-backdrop');
    if (backdrop) backdrop.classList.add('d-none');
    document.body.style.overflow = '';
}

async function payCurrentSalary() {
    const panel = document.getElementById('salary-breakdown-panel');
    const staffId = panel && panel.dataset.teacherId;
    const category = (panel && panel.dataset.category) || 'Teaching';

    if (!staffId) return;

    // 1. Get values from the UI fields
    // We remove "RS " and commas to get a clean number for the backend
    const bonus = parseFloat(document.getElementById('sbp-bonus').value.replace(/[^0-9.]/g, '')) || 0;
    const manualFine = parseFloat(document.getElementById('sbp-fine').value.replace(/[^0-9.]/g, '')) || 0;
    // BUGFIX — the Absence Fine shown in this panel (and folded into the
    // displayed Pending Amount above) was never actually sent to the
    // backend, so Total Due on the saved SALARY record only ever reflected
    // the Manual Fine. Send both, combined, so what the staff member is
    // shown here is exactly what gets deducted.
    const absenceFineVal = parseFloat((document.getElementById('sbp-absence-fine') || {}).value?.replace(/[^0-9.]/g, '') || '0') || 0;
    const totalFineToApply = manualFine + absenceFineVal;
    const monthKey = getCurrentMonthKey();

    // Amount being paid now (asked in the panel). Anything below the pending
    // amount is carried into next month's salary by the backend.
    const pending = Number(panel.dataset.pending) || 0;
    const amountPaid = Number((document.getElementById('sbp-pay-amount') || {}).value);
    if (isNaN(amountPaid) || amountPaid <= 0) {
        showFinanceToast('Please enter the amount to pay now.', 'error');
        return;
    }
    if (amountPaid > pending + 0.01) {
        showFinanceToast(`Amount cannot exceed RS ${Math.round(pending).toLocaleString()}.`, 'error');
        return;
    }
    const remaining = Math.max(0, pending - amountPaid);
    const nextLabel = salaryMonthLabel(nextMonthKey(monthKey));
    const paySalaryConfirmed = await ssConfirm(
        remaining > 0.01
            ? `Pay RS ${Math.round(amountPaid).toLocaleString()} to ${document.getElementById('sbp-teacher-name').textContent}? The remaining RS ${Math.round(remaining).toLocaleString()} will be added to ${nextLabel}.`
            : `Confirm salary payment of RS ${Math.round(amountPaid).toLocaleString()} for ${document.getElementById('sbp-teacher-name').textContent}?`,
        { title: 'Confirm Salary Payment', confirmLabel: 'Pay', danger: false }
    );
    if (!paySalaryConfirmed) return;

    try {
        // 2. Call the Spring Boot Backend
        const response = await apiCall("/salary/pay", "POST", {
            staffId: staffId,
            monthKey: monthKey,
            bonus: bonus,
            fine: totalFineToApply,
            amountPaid: amountPaid
        });
        // The payment response is the authoritative database record. Update
        // the in-memory cache immediately so both salary tables change from
        // Pending to Paid without waiting for the next polling interval.
        upsertSalaryRecordCache(response);

        // 3. Success UI updates
        showFinanceToast(remaining > 0.01
            ? `Paid RS ${Math.round(amountPaid).toLocaleString()}. RS ${Math.round(remaining).toLocaleString()} carried to ${nextLabel}.`
            : "Salary processed and recorded in database!", 'success');
        
        // Refresh the table to show "Paid" status
        if (category === 'Teaching') {
            renderTeachingSalaries();
        } else {
            renderNonTeachingSalaries();
        }
        renderSalaryRecordsTable();
        
        closeSalaryBreakdown();
        openSalarySlip(staffId, monthKey, true);
    } catch (err) {
        console.error(err);
        showFinanceToast("Error: " + err.message, 'error');
    }
}

// NOTE: a legacy `processSalaryPayment()` used to live here, mutating the
// staff record directly via getGlobalData()/saveGlobalData() (localStorage).
// It was never called from the UI — payCurrentSalary() above is the real,
// wired-up handler and already posts to the backend (/salary/pay) — so
// it's been removed rather than ported.

/* ============================================
   SECURITY DEPOSIT — MONTHLY DEDUCTION HELPER
   --------------------------------------------
   Returns the amount that should be deducted from this month's salary
   for the staff member's security deposit. Once securityCollected
   reaches securityTotal, monthlyDue returns 0.
   If the current month's salary has already been paid (and the
   security was already deducted as part of that payment), monthlyDue
   also returns 0 to avoid double-counting in the breakdown panel.
   ============================================ */
function computeMonthlySecurity(staff) {
    const total     = Number(staff.securityTotal)     || 0;
    const monthly   = Number(staff.securityMonthly)   || 0;
    const collected = Number(staff.securityCollected) || 0;
    const remaining = Math.max(0, total - collected);

    if (total <= 0 || monthly <= 0 || remaining <= 0) {
        return { total, monthly, collected, remaining: 0, monthlyDue: 0 };
    }

    // If already paid this month, don't show pending deduction again.
    const monthKey = getCurrentMonthKey();
    const paidThisMonth = isSalaryPaid(staff.id, monthKey);
    if (paidThisMonth) {
        return { total, monthly, collected, remaining, monthlyDue: 0 };
    }

    return {
        total, monthly, collected, remaining,
        monthlyDue: Math.min(monthly, remaining)
    };
}


/* ============================================
   ADVANCE SALARY — UI + PAYMENT
   ============================================ */
function isStaffPaidThisMonth(staffId, category) {
    const list = getStaffCache(category);
    const staff = list.find(s => String(s.id) === String(staffId));
    return !!staff && isSalaryPaid(staff.id, getCurrentMonthKey());
}

/* ============================================
   INLINE "ADD BONUS" — from the Salary Breakdown panel
   Reuses the same eduflow-staff-bonus log as the Staff Bonus page,
   just entered from a different section of the UI.
   ============================================ */
function _sbpOpenForm(which) {
    const bonusWrap = document.getElementById('sbp-inline-bonus-wrap');
    const advWrap   = document.getElementById('sbp-advance-input-wrap');
    const bonusBtn  = document.getElementById('sbp-add-bonus-btn');
    const advBtn    = document.getElementById('sbp-toggle-advance-btn');
    const wantBonus = which === 'bonus' && bonusWrap && bonusWrap.classList.contains('d-none');
    const wantAdv   = which === 'advance' && advWrap && advWrap.classList.contains('d-none');
    if (bonusWrap) bonusWrap.classList.toggle('d-none', !wantBonus);
    if (advWrap)   advWrap.classList.toggle('d-none', !wantAdv);
    if (bonusBtn)  bonusBtn.classList.toggle('active', !!wantBonus);
    if (advBtn)    advBtn.classList.toggle('active', !!wantAdv);
    const focusEl = wantBonus ? document.getElementById('sbp-inline-bonus-amount')
                  : wantAdv   ? document.getElementById('sbp-advance-amount') : null;
    if (focusEl) focusEl.focus();
}

function toggleInlineBonus() { _sbpOpenForm('bonus'); }

/* SECURITY: schema-validated amount/description (see handleAddStudentFine above). */
function addBonusFromSalaryPanel() {
    const panel = document.getElementById('salary-breakdown-panel');
    const staffId  = panel && panel.dataset.teacherId;
    const category = (panel && panel.dataset.category) || 'Teaching';
    if (!staffId) return;

    const bonusCheck = SSValidate.validate(
        {
            amount: document.getElementById('sbp-inline-bonus-amount').value,
            reason: document.getElementById('sbp-inline-bonus-desc').value,
        },
        {
            amount: SSValidate.rules.money({ required: true, min: 1, max: 10000000, label: "Bonus amount" }),
            reason: SSValidate.rules.note({ required: true, maxLength: 300, label: "Bonus reason" }),
        }
    );
    if (!bonusCheck.ok) {
        const firstError = Object.values(bonusCheck.errors).find(Boolean);
        showFinanceToast(firstError, 'error');
        return;
    }
    const amount = bonusCheck.values.amount;
    const desc = bonusCheck.values.reason;

    const members = getStaffCache(category);
    const member = members.find(s => String(s.id) === String(staffId));
    if (!member) { showFinanceToast('Staff member not found.', 'error'); return; }

    const role = category === 'Teaching' ? (member.subjects || 'Teacher') : (member.job || 'Staff');

    const log = getStaffBonusData();
    log.push({
        staffId: member.id, id: member.id, name: member.name, role: role,
        category: category, amount: amount, description: desc,
        date: new Date().toLocaleDateString('en-US'),
        monthKey: getCurrentMonthKey()
    });
    saveStaffBonusData(log);

    document.getElementById('sbp-inline-bonus-amount').value = '';
    document.getElementById('sbp-inline-bonus-desc').value = '';
    showFinanceToast('Bonus of RS ' + Number(amount).toLocaleString() + ' added to ' + member.name + '.', 'success');

    // Refresh the breakdown so the Bonus / Net Payable figures update immediately
    showSalaryBreakdown(staffId, category);
}

function toggleAdvancePay() { _sbpOpenForm('advance'); }

async function payAdvanceSalary() {
    const panel = document.getElementById('salary-breakdown-panel');
    const staffId = panel && panel.dataset.teacherId;
    if (!staffId) return;

    const amtEl = document.getElementById('sbp-advance-amount');
    const amount = Number(amtEl && amtEl.value);
    const monthKey = getCurrentMonthKey();

    if (!amount || amount <= 0) {
        showFinanceToast('Please enter a valid advance amount.', 'error');
        return;
    }

    try {
        // Call the Spring Boot Backend
        await apiCall("/salary/advance", "POST", {
            staffId: staffId,
            amount: amount,
            monthKey: monthKey
        });

        showFinanceToast(`Advance of RS ${amount.toLocaleString()} recorded in database.`, 'success');
        
        // Clear input and refresh panel
        amtEl.value = '';
        showSalaryBreakdown(staffId, panel.dataset.category); 
    } catch (err) {
        showFinanceToast("Failed to record advance: " + err.message, 'error');
    }
}

/* ============================================================
   PUBLIC DEDUCTION API
   ------------------------------------------------------------
   Use these from ANY other page (just include manage-finance.js
   on that page, or copy this block) to control the per-staff
   "Security" and "Fee Deducted" values that drive Net Payable
   in the Staff Salary breakdown panel.

   Quick reference (call from console or another script):

     // Set one staff member
     EduFlowFinance.setStaffSecurity('STF-001', 2000);
     EduFlowFinance.setStaffFeeDeducted('STF-001', 500);

     // Read current values
     EduFlowFinance.getStaffDeductions('STF-001');
     // => { security: 2000, feeDeducted: 500 }

     // Apply the same defaults to EVERY staff member
     EduFlowFinance.setAllStaffDeductionDefaults({
         security: 1000,
         feeDeducted: 250
     });

   Net Payable formula (already wired in showSalaryBreakdown):
     baseSalary + totalBonus
       - security - feeDeducted - totalFine - advanceTaken
   Bonus and Fine totals come live from the records added on the
   "Add Staff Bonus" / "Add Staff Fine" pages, so every new entry
   updates the salary panel automatically.

   PERSISTENCE: these write to the backend (PUT /api/staff/{id}/deductions
   — see _saveStaffDeductionToBackend()), not localStorage. The in-memory
   _staffCache is updated immediately so the UI feels instant; the actual
   save happens in the background, matching every other save on this page.
   ============================================================ */
function setStaffDeduction(staffId, field, value) {
    if (field !== 'security' && field !== 'feeDeducted') return false;
    if (!_staffCache) return false;
    const clean = Math.max(0, Number(value) || 0);
    for (const cat of Object.keys(_staffCache)) {
        const list = _staffCache[cat] || [];
        const i = list.findIndex(s => String(s.id) === String(staffId));
        if (i !== -1) {
            list[i][field] = clean;
            _saveStaffDeductionToBackend(staffId, field, clean);
            return true;
        }
    }
    return false;
}
function setStaffSecurity(staffId, value)    { return setStaffDeduction(staffId, 'security',    value); }
function setStaffFeeDeducted(staffId, value) { return setStaffDeduction(staffId, 'feeDeducted', value); }

function getStaffDeductions(staffId) {
    if (!_staffCache) return null;
    for (const cat of Object.keys(_staffCache)) {
        const s = (_staffCache[cat] || []).find(x => String(x.id) === String(staffId));
        if (s) {
            return {
                security:    Number(s.security)    || 0,
                feeDeducted: Number(s.feeDeducted) || 0
            };
        }
    }
    return null;
}

function setAllStaffDeductionDefaults(opts) {
    opts = opts || {};
    if (!_staffCache) return;
    for (const cat of Object.keys(_staffCache)) {
        (_staffCache[cat] || []).forEach(s => {
            if (opts.security    !== undefined) { s.security    = Math.max(0, Number(opts.security)    || 0); _saveStaffDeductionToBackend(s.id, 'security',    s.security); }
            if (opts.feeDeducted !== undefined) { s.feeDeducted = Math.max(0, Number(opts.feeDeducted) || 0); _saveStaffDeductionToBackend(s.id, 'feeDeducted', s.feeDeducted); }
        });
    }
}

// Expose globally so other pages / settings panels can drive these values.
window.EduFlowFinance = Object.assign(window.EduFlowFinance || {}, {
    setStaffSecurity,
    setStaffFeeDeducted,
    setStaffDeduction,
    getStaffDeductions,
    setAllStaffDeductionDefaults
});


/* ============================================================
   INLINE EDITABLE VOUCHER (click-to-edit replica of the voucher)
   ============================================================ */
let ievCurrentStudentId = null;
let ievCurrentStudentName = '';
let ievRows = [];   // [{description, period, amount, discount}]

let ievArrears = 0;
let ievFineAmount = 0;
let ievFineReason = '';

/** The plain fee lines of a voucher nobody has edited yet, as editable rows. */
function baseVoucherRows(student, f) {
    const rows = [];
    // Fold the named concessions into their matching row's discount so
    // they aren't silently dropped the moment this gets saved as a
    // custom breakdown (sibling discount is bundled with tuition since
    // it isn't tied to a single fee line of its own).
    const tuitionRowDiscount = (Number(student.tuitionDiscount) || 0) + (Number(student.siblingDiscount) || 0);
    if (f.tuitionFee   > 0) rows.push({ description: 'Tuition Fee',        period: f.monthLabel, amount: f.tuitionFee,   discount: tuitionRowDiscount });
    if (f.transportFee > 0) rows.push({ description: 'Transportation Fee', period: f.monthLabel, amount: f.transportFee, discount: Number(student.transportDiscount) || 0 });
    if (f.otherFee     > 0) rows.push({ description: 'Other Charges',      period: '-',          amount: f.otherFee,     discount: 0 });
    (f.customCharges || []).forEach(c => rows.push({ description: c.label, period: 'One-time', amount: c.amount, discount: 0 }));
    return rows;
}

function openInlineVoucherEditor(studentId, fullName) {
    const students = getRealStudents();
    const student = findStudentExact(students, studentId, fullName);
    if (!student) { showFinanceToast('Student not found.', 'error'); return; }

    ievCurrentStudentId = studentId;
    ievCurrentStudentName = fullName;

    const f = computeFeeBreakdown(student);
    let rows;

    // BUGFIX — "Edit Voucher" was throwing away previous edits: it always
    // rebuilt rows from computeFeeBreakdown's base fields (and even referenced
    // fields like f.booksFee / f.additionalFees / f.showAnnualFund that this
    // function never actually returns, so they were always empty/undefined).
    // If a custom breakdown was already saved, reload THAT so re-opening the
    // editor shows exactly what was last saved, instead of silently reverting
    // to the plain tuition/transport/other fields.
    if (f.isCustom && Array.isArray(f.customRows) && f.customRows.length > 0) {
        rows = f.customRows.map(r => ({
            description: r.description || '',
            period: r.period || f.monthLabel,
            amount: Number(r.amount) || 0,
            discount: Number(r.discount) || 0
        }));
    } else {
        rows = baseVoucherRows(student, f);
    }
    if (rows.length === 0) rows.push({ description: '', period: '', amount: 0, discount: 0 });

    ievRows = rows;
    ievArrears = Number(f.arrears) || Number(student.arrears) || 0;

    // BUGFIX — "fine not adding up": the fine lives on the backend and is
    // fetched fresh by viewVoucher(); re-reading the student from localStorage
    // here loses it. Use the value viewVoucher() just cached instead, so the
    // fine is visible and included in the running total while editing (it
    // still isn't editable here — it's authoritative from the database — but
    // it must not silently disappear from what the admin sees).
    ievFineAmount = Number(currentVoucherFineAmount) || 0;
    ievFineReason = currentVoucherFineReason || '';

    // Fill meta info
    document.getElementById('iev-student-name').textContent = student.fullName || '';
    document.getElementById('iev-student-reg').textContent  = f.regNo || '';
    document.getElementById('iev-student-class').textContent= student.studentClass || '-';
    document.getElementById('iev-month-label').textContent  = f.monthLabel;

    const arrInput = document.getElementById('iev-arrears-input');
    if (arrInput) arrInput.value = ievArrears;

    const noteInput = document.getElementById('iev-note-input');
    if (noteInput) noteInput.value = student.voucherNote || '';

    closeVoucherModal();
    renderInlineVoucherRows();
    renderIevFineRow();
    document.getElementById('iev-modal-overlay').style.display = 'flex';
}

// Read-only fine display row, injected just above the arrears row so the
// admin can see it is included in the total instead of it seeming to vanish.
function renderIevFineRow() {
    const existing = document.getElementById('iev-fine-row');
    if (existing) existing.remove();
    if (ievFineAmount <= 0) return;
    const arrearsRow = document.querySelector('.iev-arrears-row');
    if (!arrearsRow) return;
    const tr = document.createElement('tr');
    tr.id = 'iev-fine-row';
    tr.className = 'iev-arrears-row';
    tr.innerHTML = `
        <td colspan="2" style="color:#dc2626;"><i class="fas fa-exclamation-triangle"></i> Fine / Penalty <span style="font-size:0.7rem; font-weight:400;">(from database, not editable here)</span></td>
        <td colspan="2" style="color:#dc2626;"><strong>Rs. ${ievFineAmount.toLocaleString()}</strong>${ievFineReason ? ` <span style="font-size:0.72rem;">(${escapeHtml(ievFineReason)})</span>` : ''}</td>
        <td></td>`;
    arrearsRow.parentNode.insertBefore(tr, arrearsRow);
}

function closeInlineVoucherEditor() {
    document.getElementById('iev-modal-overlay').style.display = 'none';
}

function renderInlineVoucherRows() {
    const tbody = document.getElementById('iev-rows-body');
    tbody.innerHTML = ievRows.map((r, i) => `
        <tr class="iev-row" data-i="${i}">
            <td>
                <input type="text" class="iev-input" value="${escapeHtml(r.description || '')}"
                    placeholder="Fee description"
                    oninput="ievUpdateRow(${i},'description',this.value)">
            </td>
            <td>
                <input type="text" class="iev-input" value="${escapeHtml(r.period || '')}"
                    placeholder="Period / note"
                    oninput="ievUpdateRow(${i},'period',this.value)">
            </td>
            <td>
                <div class="iev-amount-wrap">
                    <span class="iev-rs">Rs.</span>
                    <input type="number" min="0" class="iev-input iev-amount" value="${Number(r.amount)||0}"
                        placeholder="0"
                        oninput="ievUpdateRow(${i},'amount',this.value)">
                </div>
            </td>
            <td>
                <div class="iev-amount-wrap iev-discount-wrap">
                    <span class="iev-rs">- Rs.</span>
                    <input type="number" min="0" class="iev-input iev-amount iev-discount" value="${Number(r.discount)||0}"
                        placeholder="0"
                        oninput="ievUpdateRow(${i},'discount',this.value)">
                </div>
            </td>
            <td class="iev-row-actions">
                <button type="button" class="iev-del-btn" title="Delete row" onclick="ievDeleteRow(${i})">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
    ievRecalcTotal();
}

function ievUpdateRow(i, field, value) {
    if (!ievRows[i]) return;
    if (field === 'amount' || field === 'discount') {
        ievRows[i][field] = Math.max(0, parseFloat(value) || 0);
        ievRecalcTotal();
    } else {
        ievRows[i][field] = value;
    }
}

function ievUpdateArrears(value) {
    ievArrears = Math.max(0, parseFloat(value) || 0);
    ievRecalcTotal();
}

function ievAddRow() {
    ievRows.push({ description: '', period: '', amount: 0, discount: 0 });
    renderInlineVoucherRows();
    // focus the new row's description input
    const tbody = document.getElementById('iev-rows-body');
    const last = tbody.querySelector('tr:last-child input');
    if (last) last.focus();
}

function ievDeleteRow(i) {
    ievRows.splice(i, 1);
    if (ievRows.length === 0) ievRows.push({ description: '', period: '', amount: 0, discount: 0 });
    renderInlineVoucherRows();
}

function ievRecalcTotal() {
    const subtotal = ievRows.reduce((s, r) => {
        const net = Math.max(0, (Number(r.amount) || 0) - (Number(r.discount) || 0));
        return s + net;
    }, 0);
    // Fine + arrears both add on top of the row subtotal, matching how
    // computeFeeBreakdown() computes the real voucher total.
    const total = subtotal + (Number(ievFineAmount) || 0) + (Number(ievArrears) || 0);
    const subEl = document.getElementById('iev-subtotal');
    const el = document.getElementById('iev-total');
    if (subEl) subEl.textContent = 'Rs. ' + subtotal.toLocaleString();
    if (el) el.textContent = 'Rs. ' + total.toLocaleString();
}

function ievSave() {
    const studentId = ievCurrentStudentId;
    const fullName  = ievCurrentStudentName;
    if (!studentId) return;

    const cleanRows = ievRows
        .map(r => ({
            description: (r.description || '').trim(),
            period: (r.period || '').trim(),
            amount: Math.max(0, Number(r.amount) || 0),
            discount: Math.max(0, Number(r.discount) || 0)
        }))
        .filter(r => r.description || r.amount > 0);

    if (cleanRows.length === 0) { showFinanceToast('Please add at least one fee row.', 'error'); return; }

    let students = getRealStudents();
    // BUGFIX — this used to match only on s.id, but studentId here (see
    // openInlineVoucherEditor/viewVoucher) is actually the student's regNo
    // for most call sites (same regNo/id ambiguity findStudentExact() was
    // built to handle elsewhere). Matching id-only caused "Student not
    // found" on Save for any student whose regNo differs from their id.
    const matchedStudent = findStudentExact(students, studentId, fullName);
    let idx = matchedStudent ? students.indexOf(matchedStudent) : -1;
    if (idx === -1) { showFinanceToast('Student not found.', 'error'); return; }

    const noteEl = document.getElementById('iev-note-input');

    // Mark as a custom voucher so base charges are not added on top, then
    // store every editable row as an "additional fee" entry.
    students[idx].otherFeesData      = JSON.stringify(cleanRows);
    students[idx].voucherCustomFees  = true;
    // Stamp the month this edit belongs to (see computeFeeBreakdown) so it
    // expires on its own once the calendar moves to a new month, instead of
    // silently still applying to next month's voucher before "Generate" runs.
    students[idx].voucherCustomFeesMonth = getCurrentFeeMonthKey();
    // Reset any prior bulk discount — per-row discounts now drive the math.
    students[idx].voucherBulkDiscount = 0;
    // Persist editable arrears + voucher note
    students[idx].arrears     = Math.max(0, Number(ievArrears) || 0);
    students[idx].voucherNote = noteEl ? noteEl.value.trim() : (students[idx].voucherNote || '');

    saveStudentsCache(students);

    // BUGFIX — same fix as saveFeesToVoucher(): sync this month's generated
    // record so a discount/edit applied here doesn't leave a phantom
    // "arrears" balance once the bill is actually paid and the month rolls over.
    syncVoucherSnapshotForCurrentMonth(students[idx].regNo || students[idx].id, students[idx].fullName);

    if (typeof showFeeSuccessToast === 'function') {
        showFeeSuccessToast(`Voucher updated for ${students[idx].fullName}`);
    }

    closeInlineVoucherEditor();

    // If this edit was opened from inside a Family Voucher (via the
    // per-child pencil icon), reopen THAT combined voucher — re-detecting
    // siblings from the anchor student — instead of dropping the admin
    // into the single child's voucher they just edited.
    if (ievFamilyReturnId) {
        const returnId = ievFamilyReturnId, returnName = ievFamilyReturnName;
        ievFamilyReturnId = null;
        ievFamilyReturnName = null;
        viewVoucher(returnId, returnName);
        return;
    }

    // Re-open the read-only voucher with the new values.
    viewVoucher(studentId, fullName);
}

/**
 * Processes a comma-separated string of reasons.
 * - If one reason appears more than once, show that reason.
 * - If all reasons are unique, show them inside [reason1, reason2].
 */
function getSmartFineReason(reasonString) {
    if (!reasonString) return "N/A";
    
    // Split into array and clean up
    const reasons = reasonString.split(',').map(r => r.trim()).filter(r => r !== "");
    if (reasons.length === 0) return "N/A";

    const frequencyMap = {};
    reasons.forEach(r => frequencyMap[r] = (frequencyMap[r] || 0) + 1);

    let mostFrequentReason = "";
    let maxCount = 0;
    let hasDuplicate = false;

    for (const reason in frequencyMap) {
        if (frequencyMap[reason] > maxCount) {
            maxCount = frequencyMap[reason];
            mostFrequentReason = reason;
        }
        if (frequencyMap[reason] > 1) hasDuplicate = true;
    }

    // Requirement: If more than one time means he gets more fine for one reason
    if (hasDuplicate) {
        return `${mostFrequentReason} <small>(Frequent)</small>`;
    } else {
        // Show all unique reasons inside square brackets
        return `<span style="font-size: 0.75rem;">[${reasons.join(', ')}]</span>`;
    }
}

async function showFineDetails(regNo, monthKey) {
    const page = document.getElementById('fine-full-record-page');
    page.classList.remove('d-none');
    document.body.style.overflow = 'hidden';

    // Make sure the header-transparency scroll effect is bound, and start fresh (header transparent at top)
    initLedgerScrollEffect();
    const ledgerContainer = document.querySelector('.ledger-container');
    if (ledgerContainer) {
        ledgerContainer.scrollTop = 0;
        ledgerContainer.classList.remove('is-scrolled');
    }

    try {
        const summary = await apiCall(`/status/${regNo}/${monthKey}`);
        currentDetailedFines = await apiCall(`/fine-details/${regNo}/${monthKey}`);

        // FEATURE — "fine still shows Pending/Pay Now after the fee is
        // 100% paid": the fine amount is already folded into the monthly
        // bill (see computeFeeBreakdown), so once the bill's remaining
        // balance is 0, every fine underneath it has effectively been
        // paid off too — even if the individual FINE record(s) on the
        // backend haven't been separately flagged Paid yet. Detect that
        // here and treat them as settled: best-effort sync the backend so
        // it agrees (same /pay-fine endpoint the manual button uses), and
        // — regardless of whether that sync succeeds — show them as Paid
        // right now so the admin never sees a stale "Pending" for money
        // that's already been collected.
        const billFullyPaid = !!summary && (
            summary.paymentStatus === 'Paid' ||
            (Number(summary.remainingBalance) || 0) <= 0.01
        );
        if (billFullyPaid && Array.isArray(currentDetailedFines)) {
            const stillUnpaid = currentDetailedFines.filter(f => !isFinePaid(f));
            if (stillUnpaid.length > 0) {
                for (const f of stillUnpaid) {
                    try { await apiCall(`/pay-fine/${f.id}`, 'POST'); } catch (e) { /* best-effort, keep going */ }
                }
                currentDetailedFines = currentDetailedFines.map(f => isFinePaid(f) ? f : Object.assign({}, f, {
                    status: 'Paid',
                    payDate: f.payDate || 'Cleared',
                    payTime: f.payTime || 'with fee payment'
                }));
            }
        }

        // 1. Calculate Quick Stats
        const totalPending = currentDetailedFines.filter(f => !isFinePaid(f)).reduce((s, f) => s + f.amount, 0);
        const totalPaid = currentDetailedFines.filter(isFinePaid).reduce((s, f) => s + f.amount, 0);

        // 2. Render Banner
        document.getElementById('full-fine-banner').innerHTML = `
            <div class="portfolio-student-info">
                <label style="color: #10b981; font-weight: 800; font-size: 0.75rem; letter-spacing: 2px; text-transform: uppercase;">Financial Integrity Portfolio</label>
                <h1>${SSX.esc(summary.studentName)}</h1>
                <div class="portfolio-meta">
                    <span><i class="fas fa-user-shield"></i> Guardian: <b>${SSX.esc(summary.guardianName)}</b></span>
                    <span><i class="fas fa-fingerprint"></i> ID: <b>${SSX.esc(summary.regNo)}</b></span>
                    <span><i class="fas fa-layer-group"></i> <b>${SSX.esc(summary.studentClass)} - ${SSX.esc(summary.section)}</b></span>
                </div>
            </div>
            <div class="portfolio-stats">
                <div class="stat-pill" style="border-color: rgba(239, 68, 68, 0.3);">
                    <label>Unpaid Balance</label>
                    <span style="color: #ef4444;">Rs. ${totalPending.toLocaleString()}</span>
                </div>
                <div class="stat-pill" style="border-color: rgba(16, 185, 129, 0.3);">
                    <label>Settled Fines</label>
                    <span style="color: #10b981;">Rs. ${totalPaid.toLocaleString()}</span>
                </div>
            </div>
        `;

        applyHistoryFilters(); // Initial Render

    } catch (err) {
        console.error("Dashboard error:", err);
    }
}

function renderFineRows(data) {
    const tbody = document.getElementById('full-fine-history-tbody');
    
    // Sort all matching data by time (newest first)
    data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:80px; opacity:0.6;">No matching records found.</td></tr>`;
        return;
    }
    
    // Use .map and .join to ensure the entire array is converted to HTML
    tbody.innerHTML = data.map(d => {
        const isPaid = isFinePaid(d);
        return `
        <tr>
            <td><span class="tx-id">#FT-${SSX.esc(d.id)}</span></td>
            <td>
                <div style="font-weight: 600;">${SSX.esc(d.applyDate)}</div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">${SSX.esc(d.applyTime)}</div>
            </td>
            <td><div style="font-weight: 600; font-size: 0.9rem;">${SSX.esc(d.reason)}</div></td>
            <td><b style="font-size: 1.1rem; color: ${isPaid ? 'var(--text-primary)' : '#ef4444'};">Rs. ${d.amount.toLocaleString()}</b></td>
            <td>
                <span class="fee-status-badge ${isPaid ? 'fee-paid' : 'fee-overdue'}">
                    <i class="fas ${isPaid ? 'fa-check-circle' : 'fa-clock'}"></i> ${isPaid ? 'Settled' : 'Pending'}
                </span>
            </td>
            <td>
                ${isPaid ? `
                    <div style="font-weight: 600; color: #10b981;">${SSX.esc(d.payDate)}</div>
                    <div style="font-size: 0.7rem; color: var(--text-muted);">${SSX.esc(d.payTime)}</div>
                ` : '<span style="opacity:0.2">—</span>'}
            </td>
            <td class="text-center">
                <button class="btn-settle" ${isPaid ? 'disabled' : ''} onclick="processIndividualPay(${SSX.jsArg(d.id)})">
                    ${isPaid ? 'Completed' : 'Pay Now'}
                </button>
            </td>
        </tr>`;
    }).join('');
}

async function processIndividualPay(fineId) {
    const settleConfirmed = await ssConfirm(
        "Proceed to settle this specific transaction?",
        { title: 'Settle Transaction', confirmLabel: 'Settle', danger: false }
    );
    if (!settleConfirmed) return;

    try {
        const updated = await apiCall(`/pay-fine/${fineId}`, 'POST');
        
        // 1. Update local cache for the Full Record Page
        const idx = currentDetailedFines.findIndex(f => f.id === fineId);
        if (idx !== -1) currentDetailedFines[idx] = updated;

        // 2. Update the live student's "still outstanding" fine reason list.
        // BUGFIX — this used to also shrink settledStudent.backendFine down
        // to just the still-unpaid fines, which pulled the just-settled
        // fine straight back out of Expected Fees / voucherTotal on the fee
        // table until a full page reload. backendFine now permanently
        // mirrors totalFineCharged (see syncStudentFineFromBackend), so it
        // must NOT be reduced here — only the reason text (used for the
        // "Unpaid Fine" badge) reflects what's still outstanding.
        const settledStudent = updated && findStudentExact(
            getRealStudents(),
            updated.regNo,
            updated.studentName
        );
        if (settledStudent) {
            const unpaidFines = currentDetailedFines.filter(f => !isFinePaid(f));
            settledStudent.backendFineReason = unpaidFines
                .map(fine => fine.reason)
                .filter(Boolean)
                .join(', ');
            settledStudent.backendFineMonthKey = updated.monthKey;
        }

        // 3. REFRESH MAIN FEE TABLE
        // Re-sync the authoritative status-all cache first (the source
        // updateFeeStatsHeader()/updateClassFeeStats() read Collected/Pending
        // from) so the header totals pick up this payment immediately too,
        // not just on the next 10s poll — then re-fetch each row's backend
        // status.
        try { await refreshStudentFeeStatusCache(); } catch (e) { /* best-effort */ }
        const classTitleEl = document.getElementById('selected-class-title');
        if (currentFeeClassName) {
            await renderFees(currentFeeClassName);
        } else if (classTitleEl && classTitleEl.innerText.includes(':')) {
            const className = classTitleEl.innerText.split(': ')[1];
            await renderFees(className);
        }

        // 4. Refresh the Fine Records list table sitting behind this
        // overlay too — otherwise it keeps showing the stale "Pending"
        // status it had when the overlay was opened, since that table
        // is only (re)fetched on its own page-load/month-change, not
        // whenever a fine gets settled from inside the ledger.
        refreshFineRecordsListIfVisible();

        showFeeSuccessToast("Fine Settled Successfully");
        applyHistoryFilters(); // Refresh the current Ledger UI

    } catch (err) {
        showFinanceToast("Transaction failed: " + err.message, 'error');
    }
}

/**
 * Re-fetches the student Fine Records list table if that page happens to
 * be the one currently open behind whatever settled a fine (the ledger
 * overlay, or a fee payment that auto-settles a fine — see
 * autoSettleFinesIfFullyPaid). Safe to call even when the page isn't
 * visible; it just re-renders an off-screen table in that case.
 */
function refreshFineRecordsListIfVisible() {
    const page = document.getElementById('page-fine-records');
    if (!page || page.classList.contains('d-none')) return;
    if (_fineRecordsContext !== 'student') return;
    renderStudentFinesTable();
}

function closeFullFineRecord() {
    document.getElementById('fine-full-record-page').classList.add('d-none');
    document.body.style.overflow = 'auto';
    // Safety net: even if a fine was auto-settled just from opening this
    // ledger (see showFineDetails' billFullyPaid check) without going
    // through processIndividualPay, make sure the list behind it is current.
    refreshFineRecordsListIfVisible();
}

function filterFines(timeframe, btn) {
    // 1. UI Switch
    document.querySelectorAll('.sorting-group .category-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // 2. Logic
    const now = new Date();
    let filtered = [];

    if (timeframe === 'all') {
        filtered = currentDetailedFines;
    } else {
        filtered = currentDetailedFines.filter(item => {
            // Convert "12 Jan 2025" back to Date object for logic
            const itemDate = new Date(item.applyDate);
            
            if (timeframe === 'today') {
                return itemDate.toDateString() === now.toDateString();
            }
            if (timeframe === 'week') {
                const diffTime = Math.abs(now - itemDate);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                return diffDays <= 7;
            }
            if (timeframe === '3months') {
                const threeMonthsAgo = new Date();
                threeMonthsAgo.setMonth(now.getMonth() - 3);
                return itemDate >= threeMonthsAgo;
            }
        });
    }
    renderFineRows(filtered);
}

let currentActiveTimeframe = null; // To track buttons

function resetHistoryFilters() {
    document.getElementById('fine-history-search').value = "";
    document.getElementById('fine-history-date-filter').value = "";
    document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    currentActiveTimeframe = null;
    applyHistoryFilters();
}

function setTimeframeFilter(timeframe, btn) {
    if (currentActiveTimeframe === timeframe) {
        currentActiveTimeframe = null;
        btn.classList.remove('active');
    } else {
        // Fix: Use correct selector .seg-btn
        document.querySelectorAll('.segemented-control .seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentActiveTimeframe = timeframe;
    }
    applyHistoryFilters();
}

/**
 * Unified Filter Engine
 */
function applyHistoryFilters() {
    const searchText = document.getElementById('fine-history-search').value.toLowerCase().trim();
    const datePickerValue = document.getElementById('fine-history-date-filter').value; // Returns YYYY-MM-DD
    
    const now = new Date();
    // Start of today (00:00:00)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Use .filter() to find ALL matching items
    const filteredResults = currentDetailedFines.filter(item => {
        const itemDate = new Date(item.createdAt);
        const itemDayOnly = new Date(itemDate.getFullYear(), itemDate.getMonth(), itemDate.getDate());

        // --- 1. Text Search (Reason or Amount) ---
        const matchesText = !searchText || 
            item.reason.toLowerCase().includes(searchText) || 
            item.amount.toString().includes(searchText);

        // --- 2. Date Picker Logic (Matches exact day selected) ---
        let matchesDate = true;
        if (datePickerValue) {
            // datePickerValue is "2026-07-28", we extract components
            const [y, m, d] = datePickerValue.split('-').map(Number);
            matchesDate = (
                itemDate.getFullYear() === y &&
                itemDate.getMonth() === (m - 1) &&
                itemDate.getDate() === d
            );
        }

        // --- 3. Timeframe Buttons Logic ---
        let matchesTimeframe = true;
        if (currentActiveTimeframe) {
            // Calculate day difference
            const diffInMs = todayStart - itemDayOnly;
            const diffInDays = diffInMs / (1000 * 60 * 60 * 24);

            if (currentActiveTimeframe === 'today') {
                matchesTimeframe = (itemDate.toDateString() === now.toDateString());
            } 
            else if (currentActiveTimeframe === 'week') {
                matchesTimeframe = (diffInDays >= 0 && diffInDays < 7);
            } 
            else if (currentActiveTimeframe === 'month') {
                matchesTimeframe = (itemDate.getMonth() === now.getMonth() && itemDate.getFullYear() === now.getFullYear());
            } 
            else if (currentActiveTimeframe === '3months') {
                matchesTimeframe = (diffInDays >= 0 && diffInDays < 90);
            }
        }

        // Must satisfy ALL active filters
        return matchesText && matchesDate && matchesTimeframe;
    });

    renderFineRows(filteredResults);
}

window.openInlineVoucherEditor = openInlineVoucherEditor;
window.closeInlineVoucherEditor = closeInlineVoucherEditor;
window.ievAddRow    = ievAddRow;
window.ievDeleteRow = ievDeleteRow;
window.ievUpdateRow = ievUpdateRow;
window.ievUpdateArrears = ievUpdateArrears;
window.ievSave = ievSave;

/* ============================================================================
   MONTHLY FEE VOUCHER — GENERATION & PRINTING ENGINE
   ----------------------------------------------------------------------------
   This section is intentionally self-contained: it never touches
   computeFeeBreakdown(), buildVoucherHTML(), or any of the existing fine /
   arrears / discount logic above. It only adds a thin "has a voucher been
   generated for this student this month?" tracking layer on top of that
   existing, already-trusted calculation logic, plus the UI to drive it.
   ============================================================================ */

// ---------------------------------------------------------------------------
// Data layer (backed by _generatedVouchersCache — see REALTIME BACKEND DATA
// LAYER near the top of this file)
// ---------------------------------------------------------------------------
function getGeneratedVouchers() {
    return _generatedVouchersCache;
}

// BUGFIX — "Generate for class: 2-3 students in some classes are not
// generated": PUT /vouchers REPLACES the whole list on the server, and bulk
// generation called this once per student, firing ~25 PUTs at the same
// moment. They could finish in any order, so when an earlier (shorter) list
// was written last, the last few students' vouchers were wiped from the
// server and vanished on the next poll. Saves now run ONE AT A TIME, and
// each sends the latest full list, so the server always ends up with
// everything (a burst of saves also collapses into one or two requests).
let _generatedVouchersSaveChain = Promise.resolve();
let _generatedVouchersSaveQueued = false;
function saveGeneratedVouchers(list) {
    _generatedVouchersCache = list;
    if (_generatedVouchersSaveQueued) return;   // a save that has not started yet will send this list
    _generatedVouchersSaveQueued = true;
    _generatedVouchersSaveInFlight++;
    _generatedVouchersSaveChain = _generatedVouchersSaveChain
        .then(() => {
            _generatedVouchersSaveQueued = false;
            return _backendSave(API_BASE, ENDPOINTS.vouchers, 'PUT', { items: _generatedVouchersCache });
        })
        .catch(() => null)
        .finally(() => { _generatedVouchersSaveInFlight--; });
}

function voucherRecordKey(studentId, monthKey) {
    return `${studentId}::${monthKey}`;
}

/**
 * Looks up an existing voucher-generation record for a student for a given
 * month (defaults to the current month). Returns null if none exists yet —
 * this is the single source of truth the duplicate-generation guard relies on.
 */
function getVoucherRecord(studentId, monthKey = getCurrentFeeMonthKey()) {
    const key = voucherRecordKey(studentId, monthKey);
    return getGeneratedVouchers().find(r => r.key === key) || null;
}

function isVoucherGenerated(studentId, monthKey = getCurrentFeeMonthKey()) {
    return !!getVoucherRecord(studentId, monthKey);
}

/**
 * A student is billable if they're on the active roster. Graduated, dropped,
 * or otherwise inactive (e.g. suspended) students are skipped automatically
 * during generation — this is the "suspended status" edge case from the spec.
 */
function isStudentBillable(s) {
    const status = String((s && s.status) || '').trim().toLowerCase();
    return !status || status === 'active';
}

function studentStatusLabel(s) {
    const status = String((s && s.status) || '').trim().toLowerCase();
    if (!status || status === 'active') return 'Active';
    return status.charAt(0).toUpperCase() + status.slice(1);
}

/**
 * Writes a single voucher-generation record. Returns { created:boolean, record }.
 * `created` is false when a record already exists for this student+month —
 * this is the duplicate-generation guard: once a voucher exists for the
 * month, it is never regenerated/overwritten until the month rolls over
 * (monthKey changes), which also naturally covers "blocked until the last
 * date of the month" since the key stays identical for the whole month.
 */
/**
 * BUGFIX — "past arrears not carried into the next month":
 * Previously `arrears` was purely a manually-typed field (via the inline
 * voucher editor). If a student's fee went unpaid and the admin generated
 * next month's voucher, the new voucher only showed that month's fee —
 * the unpaid balance from the earlier month was silently dropped instead
 * of carrying forward.
 *
 * This walks every ALREADY-GENERATED voucher for the student (every month
 * except the one currently being generated), and for each one sums up
 * however much of that month's billed total is still unpaid (billed total
 * minus whatever was actually recorded in student.feePayments for that
 * month). The sum becomes the new month's "Previous Arrears".
 */
function computeOutstandingArrears(student) {
    const studentId = student.regNo || student.id;

    // BUGFIX — "newly added student already shows arrears": with no
    // identifier yet there is nothing safe to look up (an empty/undefined
    // studentId as a string, "undefined", could accidentally match another
    // broken record), so bail out to 0 rather than risk a false match.
    if (!studentId) return 0;

    const currentMonthKey = getCurrentFeeMonthKey();
    const payments = student.feePayments || [];

    const priorRecords = getGeneratedVouchers()
        .filter(r => String(r.studentId) === String(studentId)
                   && r.monthKey !== currentMonthKey
                   // BUGFIX — "recently added student already shows arrears":
                   // regNo/id values get reused (e.g. after an old/dropped
                   // student is removed, a brand-new admission can be handed
                   // the same identifier). Matching by ID alone let a new
                   // student silently inherit a completely unrelated,
                   // possibly-old student's unpaid balance. Every saved
                   // record also carries the student's name at the time it
                   // was generated, so require that to match too — a record
                   // only counts as this student's own history if both the
                   // ID *and* the name line up.
                   && (!r.studentName || r.studentName === student.fullName))
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey));

    // BUGFIX — "admission-time arrears never reach the first voucher":
    // a brand-new student has no prior generated vouchers yet, so this used
    // to unconditionally return 0 here — silently discarding whatever
    // opening balance the admissions form ("Arrears" field, set at New
    // Admission / Edit Student) had recorded on student.arrears. That
    // value is exactly what should seed this student's very first
    // Previous Arrears line: once the first voucher IS generated,
    // recordVoucherGeneration() below calls this same function again and
    // permanently locks whatever it returns into student.arrears / the
    // voucher snapshot — from that point on, priorRecords.length > 0 and
    // the real payment-history roll-forward below takes over, exactly as
    // before. So this only ever matters for the pre-first-voucher window.
    if (priorRecords.length === 0) return Number(student.arrears) || 0;

    // BUGFIX — arrears were compounding every month instead of carrying the
    // real outstanding balance. Each voucher's snapshotted `voucherTotal`
    // ALREADY has every earlier month's unpaid arrears rolled into it (see
    // recordVoucherGeneration, which sets student.arrears BEFORE snapshotting).
    // The old code summed (billed - paid) across EVERY historical record,
    // which re-added already-included old debt on top of itself each month
    // it stayed unpaid — e.g. Rs.1000 unpaid in month 1 became Rs.3000 of
    // "arrears" by month 3 instead of staying Rs.2000 (2 months x Rs.1000).
    // Only the most recent prior month's snapshot is needed: it already
    // represents the full running balance up to that point.
    const last = priorRecords[priorRecords.length - 1];
    const promotionCarryAmount = Number(last.snapshot && last.snapshot.promotionCarryAmount);
    if (last.snapshot && last.snapshot.promotionCarryTracking === true
            && Number.isFinite(promotionCarryAmount) && promotionCarryAmount >= 0) {
        const promotionCarryAt = last.snapshot.promotionCarryAt || last.generatedAt;
        const promotionCarryTimestamp = promotionCarryAt
            ? new Date(promotionCarryAt).getTime()
            : 0;
        const paidSincePromotionCarry = payments
            .filter(payment => {
                if (!payment.date) return false;
                const paidAt = new Date(payment.date).getTime();
                return !isNaN(paidAt) && paidAt >= promotionCarryTimestamp;
            })
            .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
        return Math.max(0, promotionCarryAmount - paidSincePromotionCarry);
    }
    const billed = Number(last.snapshot && last.snapshot.voucherTotal) || 0;

    // BUGFIX — "arrears logic": payments were only counted against a prior
    // voucher when `p.monthKey === last.monthKey` — i.e. only if the payment
    // was recorded in the exact same calendar month the voucher was FOR.
    // But a payment's monthKey is always stamped with whatever month it was
    // PAID in (see saveSimpleStudentFeePayment), not the month it's settling.
    // A student catching up late — e.g. paying off March's unpaid voucher
    // while making the payment in April, before April's voucher has even
    // been generated — had that payment tagged monthKey="April", which never
    // matched March's voucher record. The payment was effectively invisible
    // to this calculation, so March's FULL bill kept re-appearing as
    // "arrears" even though the student had already paid it. The same thing
    // happened if the admin skipped generating a voucher for a month
    // entirely — any payment made during the skipped month couldn't match
    // any voucher's monthKey at all.
    // Fix: count every payment made from the moment the last voucher was
    // generated up to now — regardless of which calendar month it happened
    // to be recorded under — since there is only ever one open balance (the
    // last generated voucher) for a student to be paying down at a time.
    const lastGeneratedAt = last.generatedAt ? new Date(last.generatedAt).getTime() : 0;
    const paidSinceLastVoucher = payments
        .filter(p => {
            if (!p.date) return p.monthKey === last.monthKey; // legacy records with no timestamp
            const paidAt = new Date(p.date).getTime();
            return !isNaN(paidAt) && paidAt >= lastGeneratedAt;
        })
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    let outstanding = Math.max(0, billed - paidSinceLastVoucher);

    // BUGFIX — see _priorMonthLedgerCache: the local payment list above is
    // empty after a reload, so it can only OVER-state what is owed. The
    // backend ledger row for that last billed month holds the real
    // remaining balance; never roll forward more than it says is unpaid.
    const priorLedger = _priorMonthLedgerCache[last.monthKey];
    const ledgerRec = priorLedger ? priorLedger[studentId] : null;
    if (ledgerRec && ledgerRec.remainingBalance != null && !isNaN(Number(ledgerRec.remainingBalance))) {
        outstanding = Math.min(outstanding, Math.max(0, Number(ledgerRec.remainingBalance)));
    }
    return outstanding;
}

/**
 * Persists an updated arrears figure onto the student's saved record, AND
 * expires any one-time custom voucher edits (Add-to-Voucher custom rows,
 * bulk discount) that belonged to the month that just ended.
 *
 * BUGFIX — "discount isn't one-time, it keeps showing on every future
 * voucher": `voucherCustomFees` / `otherFeesData` / `voucherBulkDiscount`
 * live directly on the student profile with no month attached to them, so
 * once an admin customized/discounted one month's voucher, EVERY future
 * month kept reusing those exact same rows forever — a discount meant for
 * March was silently still being charged (or discounted) in April, May,
 * June... This is also the real reason a fully-paid month could still show
 * "arrears" next month, and why totals looked doubled: the next month's
 * bill kept including a leftover custom row from the SAME fee the student
 * had already paid, on top of that same fee being charged again normally.
 * Now, the moment a new month's voucher is generated, last month's custom
 * edits are cleared so the new voucher starts from the plain base
 * tuition/transport/other fields — an admin can still add a fresh discount
 * for the new month specifically, and it will only apply to that month.
 */
function startFreshVoucherMonth(studentId, fullName, arrears) {
    const students = getRealStudents();
    const matches = s => String(s.regNo || s.id) === String(studentId);
    let idx = students.findIndex(s => matches(s) && s.fullName === fullName);
    if (idx === -1) idx = students.findIndex(matches);
    if (idx === -1) return;
    students[idx].arrears = arrears;
    students[idx].voucherCustomFees = false;
    students[idx].otherFeesData = '[]';
    students[idx].voucherBulkDiscount = 0;
    students[idx].voucherCustomFeesMonth = null;
    saveStudentsCache(students);
}

/**
 * Keeps a generated voucher's snapshot in sync with the LIVE breakdown after
 * the admin edits that month's voucher (discount, custom fees) post-
 * generation. Without this, computeOutstandingArrears() next month compares
 * against the STALE pre-edit total — so if a discount was applied, or fees
 * customized, AFTER "Generate" was clicked, a student could pay their full
 * (correct, discounted) bill and still show leftover "arrears" equal to the
 * gap the snapshot never learned about — exactly the "paid in full but
 * arrears still shows" / "7800 fee shows as 15k" symptoms.
 */
function syncVoucherSnapshotForCurrentMonth(studentId, fullName) {
    const monthKey = getCurrentFeeMonthKey();
    const key = voucherRecordKey(studentId, monthKey);
    const list = getGeneratedVouchers();
    const recIdx = list.findIndex(r => r.key === key);
    if (recIdx === -1) return;

    const students = getRealStudents();
    const student = findStudentExact(students, studentId, fullName);
    if (!student) return;

    const { payload, hasAdvance } = applyVoucherEditToRecord(list[recIdx], student, studentId, monthKey);
    saveGeneratedVouchers(list);

    // Push the edited breakdown to the backend row so the Dashboard's
    // Expected/Pending (sums Finance.netPayable) matches this voucher.
    // Same payload as recordVoucherGeneration; endpoint is idempotent.
    try {
        _backendSave(API_BASE, '/generate-voucher', 'POST', payload)
            .then(rec => _onVoucherSavedOnServer(hasAdvance, rec));
    } catch (e) { /* never block the voucher edit if the sync fails */ }
}

/** Rewrites one generated voucher record from the student's edited rows / arrears, and returns
 *  what the server's ledger must be told. Used by the single editor above and by
 *  "Edit Vouchers Together" (bulk-voucher.js), so both always bill the same way. */
function applyVoucherEditToRecord(record, student, studentId, monthKey) {
    const f = computeFeeBreakdown(student);
    // Read before the snapshot below is replaced: a discount already given in Pay Bill
    // must survive a later voucher edit.
    const spotDiscount = getSpotDiscountThisMonth(student, monthKey);
    const hasAdvance = getFeeAdvanceBalance(student) > 0 || getAdvanceUsedInMonth(student, monthKey) > 0;
    const billedCharges = (record.snapshot && record.snapshot.customCharges) || [];
    record.snapshot = {
        customCharges: billedCharges,
        // What the edited voucher charged, line by line: next month the live rows are cleared,
        // and the Pending Fees List (fee-list.js) names the arrears from these.
        ...(f.isCustom ? { editedRows: f.customRows.map(r => ({
            description: r.description || '', amount: Number(r.amount) || 0, discount: Number(r.discount) || 0
        })) } : {}),
        tuitionFee: f.tuitionFee,
        transportFee: f.transportFee,
        otherFee: f.otherFee,
        arrears: f.arrears,
        fineAmount: (f.fineAmount || 0) + (f.monthlyFineTotal || 0),
        totalDiscounts: f.totalDiscounts,
        voucherTotal: f.voucherTotal,
        totalAfterDueDate: f.totalAfterDueDate,
        dueDateStr: f.dueDateStr,
        expiryDateStr: f.expiryDateStr
    };

    return {
        hasAdvance,
        payload: {
            regNo: studentId,
            monthKey,
            // An edited voucher bills its own rows INSTEAD of tuition/transport/other. Send
            // those, or the server's total (and what it takes from an advance) would differ
            // from the voucher.
            baseTuitionFee: f.isCustom
                ? f.customRows.reduce((t, row) => t + (Number(row.amount) || 0), 0)
                : (Number(f.tuitionFee) || 0),
            transportFee: f.isCustom ? 0 : (Number(f.transportFee) || 0),
            otherCharges: (Number(f.arrears) || 0) + (f.isCustom ? 0 : (Number(f.otherFee) || 0) + customChargeTotal(f.customCharges)),
            totalDiscountApplied: (Number(f.totalDiscounts) || 0) + spotDiscount,
            totalFineCharged: (Number(f.fineAmount) || 0) + (Number(f.monthlyFineTotal) || 0)
        }
    };
}
function recordVoucherGeneration(student, source = 'individual', importPrevious = true) {
    const monthKey = getCurrentFeeMonthKey();
    const studentId = student.regNo || student.id;
    const key = voucherRecordKey(studentId, monthKey);

    const list = getGeneratedVouchers();
    const existing = list.find(r => r.key === key);
    if (existing) return { created: false, record: existing };

    // BUGFIX — "before-generation price differs from after-generation
    // price": batchGenerateVouchers() processes students in chunks of 25,
    // yielding to the event loop between chunks (setTimeout(...,0)) — long
    // enough for the 10-second live-sync poll (or another tab/admin) to
    // refresh _studentsCache in the middle of a bulk generate. The `student`
    // object passed in here is whatever was captured when the preview
    // modal opened, which can now be stale (missing a payment that was
    // just recorded, for example). Re-resolve the freshest copy straight
    // from the live cache right before computing arrears, so what gets
    // locked into the voucher always matches what's actually on record.
    const freshStudent = findStudentExact(getRealStudents(), studentId, student.fullName) || student;

    // BUGFIX — "installment fines never end": computeFeeBreakdown's fine
    // wrapper (see monthlyFineTotal above) charges every fine in
    // student.fines with fine.remainingInstallments > 0 again this month,
    // but nothing anywhere ever decremented remainingInstallments — so an
    // "N-installment" fine was actually charged forever, every month,
    // regardless of N. This is currently inert (nothing in the app writes
    // to student.fines yet), so this has no effect on anything working
    // today — it only makes the counter behave correctly the moment that
    // feature is ever wired up to add one. Ticking it down here, at the
    // same monthly-rollover point every other per-month state (arrears,
    // one-time discounts, custom voucher rows) already resets, keeps it
    // consistent with how the rest of this function treats "a new month
    // has started."
    if (Array.isArray(freshStudent.fines) && freshStudent.fines.length > 0) {
        freshStudent.fines = freshStudent.fines
            .map(fine => (Number(fine.remainingInstallments) > 0)
                ? { ...fine, remainingInstallments: Number(fine.remainingInstallments) - 1 }
                : fine)
            .filter(fine => Number(fine.remainingInstallments) !== 0 || fine.remainingInstallments == null);
    }

    // Roll forward any unpaid balance from earlier months into this
    // month's "Previous Arrears" BEFORE snapshotting, and expire any
    // one-time discount/custom-fee edits that belonged to the month that
    // just ended, so the new voucher starts clean (see startFreshVoucherMonth).
    // FEATURE — "import previous or not": the admin can opt out of this
    // roll-forward from the Generate confirmation dialog (see
    // showVoucherGenerationPreview()'s "Carry forward previous pending
    // balance" checkbox). Declining it starts this voucher at 0 arrears —
    // the earlier unpaid voucher(s) stay exactly as they are on record,
    // they just aren't added onto this new bill.
    const rolledArrears = importPrevious ? computeOutstandingArrears(freshStudent) : 0;
    freshStudent.arrears = rolledArrears;
    freshStudent.voucherCustomFees = false;
    freshStudent.otherFeesData = '[]';
    freshStudent.voucherBulkDiscount = 0;
    freshStudent.voucherCustomFeesMonth = null;
    startFreshVoucherMonth(studentId, freshStudent.fullName, rolledArrears);

    // Snapshot pulls straight from the existing, untouched calculation engine
    // so arrears / fines / discounts are captured exactly as the rest of the
    // app already computes them.
    const f = computeFeeBreakdown(freshStudent);
    const tracksPromotionCarry = list.some(record =>
        String(record.studentId) === String(studentId)
        && record.snapshot
        && record.snapshot.promotionCarryTracking === true
    );
    const generatedAt = new Date().toISOString();

    const record = {
        key,
        studentId,
        studentName: freshStudent.fullName,
        studentClass: freshStudent.studentClass,
        monthKey,
        generatedAt,
        source,
        snapshot: {
            customCharges: f.customCharges,
            tuitionFee: f.tuitionFee,
            transportFee: f.transportFee,
            otherFee: f.otherFee,
            arrears: f.arrears,
            fineAmount: (f.fineAmount || 0) + (f.monthlyFineTotal || 0),
            totalDiscounts: f.totalDiscounts,
            voucherTotal: f.voucherTotal,
            totalAfterDueDate: f.totalAfterDueDate,
            dueDateStr: f.dueDateStr,
            expiryDateStr: f.expiryDateStr,
            ...(tracksPromotionCarry ? {
                promotionCarryTracking: true,
                promotionCarryAmount: Number(f.voucherTotal) || 0,
                promotionCarryAt: generatedAt
            } : {})
        }
    };

    list.push(record);
    saveGeneratedVouchers(list);

    // Not awaited so Generate Voucher stays instant even on a slow
    // connection; refreshStudentFeeStatusCache's normal 10s poll (or the
    // next manual refresh) picks up the new row shortly after.
    // Safe even if called twice for the same student+month — the endpoint
    // is idempotent server-side (see its own comment) — but this line only
    // runs once per voucher anyway, since `if (existing) return` above
    // already short-circuits a repeat generation before reaching here.
    // _backendSave adds schoolId itself, matching every other call in this
    // file (see its definition above).
    //
    // BUGFIX — "Dashboard Pending/Generated never matches Manage Finance,
    // and an unpaid balance doesn't roll into next month's voucher
    // correctly": this used to send only { regNo, monthKey }, so the
    // backend row that the Dashboard sums (and that next month's arrears
    // roll-forward reads back) recomputed its own total from server-side
    // roster data only — with no idea about a custom fee row, a bulk
    // discount, or the admin opting OUT of the arrears carry-forward via
    // "Carry forward previous pending balance", all of which only ever
    // lived in `f` here. Sending the same breakdown `f` (computeFeeBreakdown,
    // the exact numbers on the voucher the admin/parent actually sees) lets
    // the backend persist THIS total instead of guessing its own — so the
    // Dashboard, Manage Finance, and next month's carried-forward balance
    // all agree with the one real voucher that was generated.
    const hadAdvance = getFeeAdvanceBalance(freshStudent) > 0;
    _backendSave(API_BASE, '/generate-voucher', 'POST', {
        regNo: studentId,
        monthKey,
        baseTuitionFee: Number(f.tuitionFee) || 0,
        transportFee: Number(f.transportFee) || 0,
        // Rolled-over arrears + any one-time custom fee rows, combined —
        // matches how Finance#calculateNetPayable treats `otherCharges` on
        // the backend (see its field doc: "includes rolled-over arrears").
        otherCharges: (Number(f.arrears) || 0) + (Number(f.otherFee) || 0) + customChargeTotal(f.customCharges),
        totalDiscountApplied: Number(f.totalDiscounts) || 0,
        totalFineCharged: (Number(f.fineAmount) || 0) + (Number(f.monthlyFineTotal) || 0)
    }).then(rec => _onVoucherSavedOnServer(hadAdvance, rec));

    return { created: true, record };
}

function getAllClassNames() {
    const classes = Array.isArray(_classConfigsCache) ? _classConfigsCache : [];
    return classes.map(c => (c.name || '').trim()).filter(Boolean);
}

/**
 * Returns the list of billable students in a class who are still missing a
 * voucher for the current month. Because this is always computed fresh
 * against getVoucherRecord(), calling "Generate" again after a new student
 * is admitted mid-month naturally picks up only that new student — nothing
 * special has to be done for the "late admission" case.
 */
function getPendingStudentsForClass(className) {
    const students = getRealStudents();
    const monthKey = getCurrentFeeMonthKey();
    return students
        .filter(s => feeClassMatches(s, className))
        .filter(isStudentBillable)
        .filter(s => !isVoucherGenerated(s.regNo || s.id, monthKey));
}

function getPendingStudentsSchoolWide() {
    const monthKey = getCurrentFeeMonthKey();
    const students = getRealStudents();
    return students
        .filter(isStudentBillable)
        .filter(s => !isVoucherGenerated(s.regNo || s.id, monthKey));
}

/**
 * Class-level status used for the badge shown on each class card:
 * 'done'    -> every billable student in the class has a voucher this month
 * 'partial' -> some, but not all
 * 'none'    -> no billable students have one yet (also used when class is empty)
 */
function getClassVoucherStatus(className) {
    const students = getRealStudents()
        .filter(s => feeClassMatches(s, className))
        .filter(isStudentBillable);
    if (students.length === 0) return { state: 'none', total: 0, generated: 0 };
    const monthKey = getCurrentFeeMonthKey();
    const generated = students.filter(s => isVoucherGenerated(s.regNo || s.id, monthKey)).length;
    let state = 'none';
    if (generated === students.length) state = 'done';
    else if (generated > 0) state = 'partial';
    return { state, total: students.length, generated };
}

function _classVoucherBadgeHTML(className) {
    const status = getClassVoucherStatus(className);
    if (status.total === 0) return '';
    const cls = status.state === 'done' ? 'badge-done' : (status.state === 'partial' ? 'badge-partial' : 'badge-none');
    const icon = status.state === 'done' ? 'fa-check' : (status.state === 'partial' ? 'fa-clock' : 'fa-circle');
    const title = status.state === 'done'
        ? `All ${status.total} vouchers generated this month`
        : `${status.generated}/${status.total} vouchers generated this month`;
    return `<span class="class-status-badge ${cls}" title="${SSX.esc(title)}"><i class="fas ${icon}"></i></span>`;
}

// ---------------------------------------------------------------------------
// Toast feedback
// ---------------------------------------------------------------------------
function showFinanceToast(message, type = 'success') {
    const container = document.getElementById('finance-toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `finance-toast finance-toast-${type}`;
    const icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info');
    toast.innerHTML = `<i class="fas ${icon}"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

// ---------------------------------------------------------------------------
// Progress modal (background/batched processing feedback)
// ---------------------------------------------------------------------------
function openProgressModal(title) {
    document.getElementById('progress-title').textContent = title;
    document.getElementById('progress-bar-fill').style.width = '0%';
    document.getElementById('progress-status-text').textContent = 'Preparing…';
    document.getElementById('voucher-progress-modal').style.display = 'flex';
}
function updateProgressModal(done, total) {
    const pct = total > 0 ? Math.round((done / total) * 100) : 100;
    document.getElementById('progress-bar-fill').style.width = pct + '%';
    document.getElementById('progress-status-text').textContent = `${done} of ${total} students processed…`;
}
function closeProgressModal() {
    document.getElementById('voucher-progress-modal').style.display = 'none';
}

/**
 * Generates vouchers for a list of students in small chunks, yielding back to
 * the browser between chunks so the UI (and the progress bar) never freezes
 * even with hundreds/thousands of students.
 */
function batchGenerateVouchers(students, source, onDone, importPrevious = true) {
    const total = students.length;
    if (total === 0) { onDone({ created: 0, skipped: 0 }); return; }

    openProgressModal('Generating Vouchers…');
    const CHUNK_SIZE = 25;
    let index = 0;
    let created = 0;
    let skipped = 0;

    function processChunk() {
        const end = Math.min(index + CHUNK_SIZE, total);
        for (; index < end; index++) {
            const s = students[index];
            const result = recordVoucherGeneration(s, source, importPrevious);
            if (result.created) created++; else skipped++;
        }
        updateProgressModal(index, total);

        if (index < total) {
            setTimeout(processChunk, 0); // yield to the event loop
        } else {
            setTimeout(() => {
                closeProgressModal();
                onDone({ created, skipped });
            }, 250);
        }
    }
    // Make sure last month's real ledger is loaded before arrears are locked in.
    refreshPriorMonthLedgerCache(getCurrentFeeMonthKey(), true).then(processChunk, processChunk);
}

// ---------------------------------------------------------------------------
// Preview / confirm modal ("You're about to generate X vouchers…")
// ---------------------------------------------------------------------------
let _pendingPreviewAction = null; // { students, source, label }

function showVoucherGenerationPreview(students, source, label) {
    const alreadyGenerated = countAlreadyGeneratedFor(source);
    // computeFeeBreakdown() now computes live outstanding arrears automatically
    // for any student who doesn't yet have a voucher this month (see the
    // arrears-staleness fix above), so this already matches exactly what
    // recordVoucherGeneration() will lock in on confirm.
    const totalRevenue = students.reduce((sum, s) => sum + computeFeeBreakdown(s).voucherTotal, 0);

    // FEATURE — "import previous or not": tell the admin up front how many
    // of the students about to be billed are carrying an unpaid balance
    // forward from an earlier voucher, and how much, before they decide
    // whether to carry it into this new batch (see the checkbox below).
    let prevPendingStudents = 0;
    let prevPendingAmount = 0;
    students.forEach(s => {
        const owed = computeOutstandingArrears(s);
        if (owed > 0) { prevPendingStudents++; prevPendingAmount += owed; }
    });

    document.getElementById('vp-title').textContent = `Generate Monthly Fees — ${label}`;
    document.getElementById('vp-subtitle').textContent = students.length > 0
        ? 'Please review before this is committed.'
        : 'Nothing new to generate right now.';
    document.getElementById('vp-count').textContent = students.length;
    document.getElementById('vp-skip-count').textContent = alreadyGenerated;
    document.getElementById('vp-revenue').textContent = `Rs. ${totalRevenue.toLocaleString()}`;

    const prevRow = document.getElementById('vp-prev-pending-row');
    const importRow = document.getElementById('vp-import-row');
    const importCheckbox = document.getElementById('vp-import-previous');
    if (prevPendingStudents > 0) {
        const countEl = document.getElementById('vp-prev-pending-count');
        const amtEl = document.getElementById('vp-prev-pending-amount');
        if (countEl) countEl.textContent = `${prevPendingStudents} student${prevPendingStudents === 1 ? '' : 's'}`;
        if (amtEl) amtEl.textContent = `Rs. ${prevPendingAmount.toLocaleString()}`;
        if (prevRow) prevRow.style.display = '';
        if (importRow) importRow.style.display = '';
        if (importCheckbox) importCheckbox.checked = true; // default: carry it forward, same as today's behaviour
    } else {
        if (prevRow) prevRow.style.display = 'none';
        if (importRow) importRow.style.display = 'none';
    }

    const confirmBtn = document.getElementById('vp-confirm-btn');
    const emptyNote = document.getElementById('vp-empty-note');
    if (students.length === 0) {
        confirmBtn.style.display = 'none';
        emptyNote.style.display = 'flex';
    } else {
        confirmBtn.style.display = 'inline-flex';
        emptyNote.style.display = 'none';
    }

    _pendingPreviewAction = { students, source, label };
    document.getElementById('voucher-preview-modal').style.display = 'flex';
}

function countAlreadyGeneratedFor(source) {
    const monthKey = getCurrentFeeMonthKey();
    const students = getRealStudents().filter(isStudentBillable);
    const scoped = source === 'class' && currentFeeClassName
        ? students.filter(s => feeClassMatches(s, currentFeeClassName))
        : students;
    return scoped.filter(s => isVoucherGenerated(s.regNo || s.id, monthKey)).length;
}

function closeVoucherPreviewModal() {
    document.getElementById('voucher-preview-modal').style.display = 'none';
    _pendingPreviewAction = null;
}

function confirmVoucherPreview() {
    if (!_pendingPreviewAction) { closeVoucherPreviewModal(); return; }
    const { students, source, label } = _pendingPreviewAction;
    const importCheckbox = document.getElementById('vp-import-previous');
    // If the checkbox row is hidden (no student in this batch has a previous
    // pending balance) there's nothing to import either way, so default true.
    const importPrevious = importCheckbox ? importCheckbox.checked : true;
    closeVoucherPreviewModal();

    batchGenerateVouchers(students, source, ({ created, skipped }) => {
        const importedNote = importPrevious ? '' : ' (previous pending balances were not carried forward)';
        showFinanceToast(`${label}: ${created} voucher${created === 1 ? '' : 's'} generated${skipped > 0 ? `, ${skipped} already existed` : ''}${importedNote}.`, 'success');
        renderClassCardGrid();
        if (currentFeeClassName) renderFees(currentFeeClassName);
    }, importPrevious);
}

// ---------------------------------------------------------------------------
// Entry points wired to the buttons
// ---------------------------------------------------------------------------

/** Global "Generate Monthly Fees" button — scans every class in the school. */
function handleGenerateMonthlyGlobalClick() {
    if (!checkGenerateMonthAllowed()) return;
    const pending = getPendingStudentsSchoolWide();
    showVoucherGenerationPreview(pending, 'global', 'Entire School');
}

/** Class-level "Generate Monthly Fee" button. */
function handleGenerateClassClick() {
    if (!currentFeeClassName) return;
    if (!checkGenerateMonthAllowed()) return;
    const pending = getPendingStudentsForClass(currentFeeClassName);
    showVoucherGenerationPreview(pending, 'class', feeClassTitle(currentFeeClassName));
}

/** Per-student "Generate Voucher" button in the student list. */
function handleGenerateSingleVoucher(studentId, fullName) {
    if (!checkGenerateMonthAllowed()) return;
    const students = getRealStudents();
    const student = findStudentExact(students, studentId, fullName);
    if (!student) { showFinanceToast('Student not found.', 'error'); return; }

    if (!isStudentBillable(student)) {
        showFinanceToast(`Cannot generate a voucher — student is ${studentStatusLabel(student).toLowerCase()}.`, 'error');
        return;
    }

    // Duplicate-generation guard
    if (isVoucherGenerated(student.regNo || student.id)) {
        showFinanceToast('A voucher has already been generated for this student this month.', 'info');
        if (currentFeeClassName) renderFees(currentFeeClassName);
        return;
    }

    const result = recordVoucherGeneration(student, 'individual');
    if (result.created) {
        showFinanceToast(`Voucher generated for ${student.fullName}.`, 'success');
    } else {
        showFinanceToast('A voucher already exists for this student this month.', 'info');
    }
    renderClassCardGrid();
    if (currentFeeClassName) renderFees(currentFeeClassName);
}

window.handleGenerateMonthlyGlobalClick = handleGenerateMonthlyGlobalClick;
window.handleGenerateClassClick = handleGenerateClassClick;
window.handleGenerateSingleVoucher = handleGenerateSingleVoucher;
window.confirmVoucherPreview = confirmVoucherPreview;
window.closeVoucherPreviewModal = closeVoucherPreviewModal;

/* ============================================================================
   PRINT VOUCHERS FLOW
   ============================================================================ */

/** "Include siblings" tick for the individual print jobs (All / Class / Section). The box is
 *  shown on both the first screen and the class picker; the two always match. Every opening
 *  of the Print Vouchers window starts with it off. */
let _pvIncludeSiblings = false;
let _pvPickerOnlyClass = null;   // the class the picker is limited to, if any

function setPvIncludeSiblings(on) {
    _pvIncludeSiblings = !!on;
    document.querySelectorAll('.pv-include-siblings').forEach(cb => { cb.checked = _pvIncludeSiblings; });
    // The class picker's counts depend on the tick.
    if (document.getElementById('pv-class-picker').style.display === 'block') showPrintClassPicker(_pvPickerOnlyClass);
}

function openPrintVouchersModal() {
    backToPrintModeSelect();
    setPvIncludeSiblings(false);
    document.getElementById('print-vouchers-modal').style.display = 'flex';
}
function closePrintVouchersModal() {
    document.getElementById('print-vouchers-modal').style.display = 'none';
}
function backToPrintModeSelect() {
    document.getElementById('pv-mode-select').style.display = 'block';
    document.getElementById('pv-class-picker').style.display = 'none';
    document.getElementById('pv-student-search').style.display = 'none';
}

/** Class / section picker. Every class shows "Whole class" plus one button per section;
 *  all of them print individual (single-student) vouchers. Siblings are left out of the
 *  print and the counts unless "Include siblings" is ticked. `onlyClass` limits the list
 *  to one class (the Print Vouchers button on a class page). */
function showPrintClassPicker(onlyClass) {
    _pvPickerOnlyClass = onlyClass || null;
    document.getElementById('pv-mode-select').style.display = 'none';
    document.getElementById('pv-class-picker').style.display = 'block';
    document.getElementById('pv-student-search').style.display = 'none';

    const all = getAllClassNames();
    const classes = onlyClass && all.includes(onlyClass) ? [onlyClass] : all;
    const plural = (n) => `${n} student${n === 1 ? '' : 's'}`;
    const list = document.getElementById('pv-class-list');
    list.innerHTML = classes.map(name => {
        // Only billable (active) students — dropped-out/graduated/suspended
        // students never get a voucher printed, so they aren't counted.
        const { singles: inClass, siblings } = splitOutSiblings(getRealStudents().filter(s => s.studentClass === name));
        const sections = getClassSections(name);
        const noSection = inClass.filter(s => !String(s.section || '').trim()).length;
        const chips = sections.map(sec => {
            const n = inClass.filter(s => String(s.section || '').trim().toLowerCase() === sec.toLowerCase()).length;
            return `<button type="button" class="pv-section-chip" ${n ? '' : 'disabled'}
                        onclick="printClassVouchers('${escapeForAttr(name)}', '${escapeForAttr(sec)}')">
                        Section ${escapeHtml(sec)} <span>${n}</span>
                    </button>`;
        }).join('');
        const notes = [];
        if (noSection && sections.length) notes.push(`${plural(noSection)} without a section print with the whole class`);
        if (siblings.length) notes.push(`${siblings.length} sibling${siblings.length === 1 ? '' : 's'} not included — tick the box above, or use Print Family Vouchers`);
        return `<div class="pv-class-block">
                    <button type="button" class="pv-list-item" ${inClass.length ? '' : 'disabled'} onclick="printClassVouchers('${escapeForAttr(name)}')">
                        <span><i class="fas fa-layer-group"></i> ${escapeHtml(name)} <span class="pv-list-item-sub">— whole class</span></span>
                        <span class="pv-list-item-count">${plural(inClass.length)}</span>
                    </button>
                    ${chips || notes.length ? `<div class="pv-section-row">${chips}${notes.map(n => `<span class="pv-section-note">${n}</span>`).join('')}</div>` : ''}
                </div>`;
    }).join('') || '<p class="pv-empty">No classes configured yet.</p>';
    if (onlyClass) document.getElementById('print-vouchers-modal').style.display = 'flex';
}

/** The Print Vouchers button on a class page: opens straight onto that class. */
function openPrintVouchersForClass() {
    const name = currentFeeClassName;
    backToPrintModeSelect();
    setPvIncludeSiblings(false);
    document.getElementById('print-vouchers-modal').style.display = 'flex';
    if (name && getAllClassNames().includes(name)) showPrintClassPicker(name);
}

function showPrintStudentSearch() {
    document.getElementById('pv-mode-select').style.display = 'none';
    document.getElementById('pv-class-picker').style.display = 'none';
    document.getElementById('pv-student-search').style.display = 'block';
    document.getElementById('pv-student-search-input').value = '';
    document.getElementById('pv-student-results').innerHTML = '<p class="pv-empty">Start typing to search…</p>';
    setTimeout(() => document.getElementById('pv-student-search-input').focus(), 50);
}

function filterPrintStudentResults() {
    const q = document.getElementById('pv-student-search-input').value.trim().toLowerCase();
    const results = document.getElementById('pv-student-results');
    if (!q) { results.innerHTML = '<p class="pv-empty">Start typing to search…</p>'; return; }

    // Only search active/billable students — dropped-out, graduated, or
    // suspended students should never surface here, since selecting one
    // would print/generate a voucher for a student who shouldn't get one.
    const students = getRealStudents().filter(isStudentBillable);
    const matches = students.filter(s => {
        const name = (s.fullName || '').toLowerCase();
        const id = (s.regNo || s.id || '').toLowerCase();
        return name.includes(q) || id.includes(q);
    }).slice(0, 25);

    results.innerHTML = matches.length ? matches.map(s => `
        <button type="button" class="pv-list-item" onclick="printStudentVoucher('${escapeForAttr(s.regNo || s.id)}', '${escapeForAttr(s.fullName)}')">
            <span>${escapeHtml(s.fullName)} <span class="pv-list-item-sub">(${escapeHtml(s.studentClass || '-')})</span></span>
            <span class="pv-list-item-count">${escapeHtml(s.regNo || s.id)}</span>
        </button>
    `).join('') : '<p class="pv-empty">No matching students.</p>';
}

/* ============================================================
   SIBLING DETECTION & FAMILY VOUCHER
   ------------------------------------------------------------
   Whenever two or more billable students share the same Family Code,
   they can be printed as ONE combined "Family Voucher" instead of
   one voucher per child. This is an option (see the "Combine
   siblings" toggle in the Print Vouchers modal) — students without
   a matching sibling always print exactly as before.
   ============================================================ */

/** Family key of a student: the Family Code (siblingGroupId) saved by Student
 *  Management. Finance does no sibling detection of its own, so a student who
 *  is not marked as a sibling there returns null and prints individually. */
function _familyKey(s) {
    const code = String((s && s.siblingGroupId) || '').trim().toLowerCase();
    return code ? 'family-code:' + code : null;
}

/** Whether the "Combine siblings into one Family Voucher" toggle is on.
 *  Defaults to true if the toggle isn't present in the DOM (e.g. called
 *  from outside the Print Vouchers modal). */
function _pvCombineSiblingsEnabled() {
    // The Print Vouchers screen now has separate buttons for individual vouchers and
    // Family Vouchers (no checkbox); View Voucher still shows a family's combined voucher.
    const el = document.getElementById('pv-combine-siblings');
    return el ? !!el.checked : true;
}

/** Sections of a class: the ones set up in Settings plus any found on its students. */
function getClassSections(className) {
    const set = new Map();
    const add = (v) => { const t = String(v || '').trim(); if (t && !set.has(t.toLowerCase())) set.set(t.toLowerCase(), t); };
    const cfg = (_classConfigsCache || []).find(c => c && c.name === className);
    if (cfg) {
        const secs = Array.isArray(cfg.sections) ? cfg.sections : String(cfg.sections || '').split(',');
        secs.forEach(add);
    }
    getRealStudents().filter(s => s.studentClass === className).forEach(s => add(s.section));
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Billable students who belong to a Family Voucher (2+ siblings), grouped by family. */
function getFamilyUnits() {
    const students = getRealStudents().slice()
        .sort((a, b) => (a.studentClass || '').localeCompare(b.studentClass || '') || (a.fullName || '').localeCompare(b.fullName || ''));
    return groupStudentsForPrinting(students, true).filter(u => u.type === 'family' && u.students.length > 1);
}

/** Splits students for the individual (All / Class / Section) print jobs. With "Include
 *  siblings" ticked everyone is a single. Otherwise anyone on a Family Voucher is left out,
 *  so nobody is printed twice. Families are worked out over the WHOLE
 *  school, so a child whose brother or sister is in another class is still left out here.
 *  Uses getFamilyUnits(), the same list "Print Family Vouchers" prints, so every student is
 *  on exactly one of the two. */
function splitOutSiblings(students) {
    if (_pvIncludeSiblings) return { singles: students.slice(), siblings: [] };
    const inFamily = new Set();
    getFamilyUnits().forEach(u => u.students.forEach(s => inFamily.add(s)));
    return {
        singles: students.filter(s => !inFamily.has(s)),
        siblings: students.filter(s => inFamily.has(s))
    };
}

/** Groups a flat student list into print "units" — each unit is either
 *  { type: 'single', students: [s] } or, when 2+ students share a
 *  Family Code AND combineSiblings is true, { type: 'family', students: [...] }.
 *  Order is preserved: a family unit sits at the position of the first
 *  sibling encountered. */
function groupStudentsForPrinting(students, combineSiblings) {
    if (!combineSiblings) return students.map(s => ({ type: 'single', students: [s] }));

    const unitByKey = new Map();
    const units = [];

    students.forEach(s => {
        const key = _familyKey(s);
        if (!key) {
            units.push({ type: 'single', students: [s] });
            return;
        }
        if (unitByKey.has(key)) {
            const unit = unitByKey.get(key);
            unit.students.push(s);
            unit.type = 'family';
        } else {
            const unit = { type: 'single', students: [s] };
            unitByKey.set(key, unit);
            units.push(unit);
        }
    });

    return units;
}

/** Builds one combined "Family Voucher" — same visual language and layout
 *  as the standard voucher (school-branded header, meta row, dashed
 *  School/Student copies, signature footer) but with a per-child fee
 *  breakdown for every sibling and a single grand-total due for the
 *  whole family. */
function buildFamilyVoucherHTML(studentsGroup) {
    const today = new Date();
    // Issue Date = the fee month of this voucher (see buildVoucherHTML).
    const dateStr = feeMonthDisplayLabel(getCurrentFeeMonthKey(), 'en-US', 'short');
    const guardianName = studentsGroup[0].guardianName || 'Guardian';
    const famTag = (guardianName || 'FAM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'FAM';
    const challanNo = `FV-${famTag}-${getCurrentFeeMonthKey().replace('-', '')}`;

    const breakdowns = studentsGroup.map(s => ({ student: s, f: computeFeeBreakdown(s) }));
    const dueDateStr = breakdowns[0].f.dueDateStr;
    const expiryDateStr = breakdowns[0].f.expiryDateStr;
    const lateFeeEnabled = breakdowns.some(b => b.f.lateFineEnabled);

    const grandTotal = breakdowns.reduce((sum, b) => sum + b.f.voucherTotal, 0);
    const grandTotalLate = breakdowns.reduce((sum, b) => sum + b.f.totalAfterDueDate, 0);

    const classesList = [...new Set(studentsGroup.map(s => s.studentClass || '-'))].join(', ');

    const childBlocksHTML = breakdowns.map(({ student: s, f }, idx) => {
        let rowsHTML;
        if (f.isCustom && Array.isArray(f.customRows)) {
            rowsHTML = f.customRows.map(r => {
                const amt = Number(r.amount) || 0;
                const disc = Number(r.discount) || 0;
                const net = Math.max(0, amt - disc);
                // BUGFIX — per-row discount was applied to the net amount but never
                // actually shown anywhere on the Family Voucher, so it looked like
                // the discount "didn't work". Mirror buildVoucherHTML's discount note.
                const discNote = disc > 0 ? ` <span style="color:#16a34a; font-size:0.72rem;">(- Rs. ${disc.toLocaleString()} discount)</span>` : '';
                return `<tr><td>${escapeHtml(r.description || 'Fee')}${discNote}</td><td>${escapeHtml(r.period || '-')}</td><td>Rs. ${net.toLocaleString()}</td></tr>`;
            }).join('');
            if (f.bulkDiscount > 0) {
                rowsHTML += `<tr class="voucher-row-discount"><td style="padding-left:20px;">- Bulk Discount</td><td>Concession</td><td>- Rs. ${f.bulkDiscount.toLocaleString()}</td></tr>`;
            }
        } else {
            rowsHTML = `
                ${f.tuitionFee > 0 ? `<tr><td>Tuition Fee</td><td>${SSX.esc(f.monthLabel)}</td><td>Rs. ${f.tuitionFee.toLocaleString()}</td></tr>` : ''}
                ${f.transportFee > 0 ? `<tr><td>Transportation Fee</td><td>${SSX.esc(f.monthLabel)}</td><td>Rs. ${f.transportFee.toLocaleString()}</td></tr>` : ''}
                ${f.otherFee > 0 ? `<tr><td>Other Charges</td><td>-</td><td>Rs. ${f.otherFee.toLocaleString()}</td></tr>` : ''}
                ${customChargeRowsHTML(f)}
            `;
        }

        if (f.fineAmount > 0) {
            rowsHTML += `<tr style="color:#dc2626;"><td><strong>Fine / Penalty</strong></td><td>${escapeHtml(f.fineReason || 'Disciplinary')}</td><td>Rs. ${f.fineAmount.toLocaleString()}</td></tr>`;
        }
        if (f.monthlyFineTotal > 0) {
            rowsHTML += `<tr style="color:#dc2626;"><td>Disciplinary Fines</td><td>${escapeHtml(f.fineDetails || '')}</td><td>Rs. ${f.monthlyFineTotal.toLocaleString()}</td></tr>`;
        }
        if (f.activeDiscounts.length > 0) {
            f.activeDiscounts.forEach(d => {
                rowsHTML += `<tr class="voucher-row-discount"><td style="padding-left:20px;">- ${d.label}</td><td>Concession</td><td>- Rs. ${d.amount.toLocaleString()}</td></tr>`;
            });
        }
        if (f.arrears > 0) {
            rowsHTML += `<tr class="voucher-row-arrears"><td><strong>Previous Arrears</strong></td><td>Balance B/F</td><td>Rs. ${f.arrears.toLocaleString()}</td></tr>`;
        }

        const childId = s.id || s.regNo || '';
        const childName = s.fullName || s.name || '';
        return `
            <div class="voucher-child-block">
                <div class="voucher-child-header">
                    <span class="voucher-child-index">${idx + 1}</span>
                    <div class="voucher-child-info">
                        <strong>${escapeHtml(childName)}</strong>
                        <span>${escapeHtml(f.regNo)} &middot; Class ${escapeHtml(s.studentClass || '-')}</span>
                    </div>
                    <div class="voucher-child-subtotal">Rs. ${f.voucherTotal.toLocaleString()}</div>
                    <button type="button" class="voucher-child-edit-btn no-print" title="Edit ${SSX.esc(childName)}'s voucher"
                        onclick="editFamilyVoucherChild('${escapeForAttr(childId)}','${escapeForAttr(childName)}')">
                        <i class="fas fa-pen"></i>
                    </button>
                </div>
                <table class="voucher-fee-table voucher-child-table">
                    <thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead>
                    <tbody>${rowsHTML}</tbody>
                </table>
            </div>
        `;
    }).join('');

    const copyNames = getVoucherCopyNames();
    const copy = (label, role) => `
        <div class="voucher-copy voucher-copy-family">
            <div class="voucher-copy-tag ${role === 'school' ? 'tag-blue' : 'tag-green'}">${escapeHtml(label)}</div>
            <div class="voucher-family-badge"><i class="fas fa-users"></i> Family Voucher &middot; ${studentsGroup.length} Children</div>
            ${voucherTopHtml(`<div class="voucher-meta-row">
                <div><span>Challan No.</span><strong>${challanNo}</strong></div>
                <div><span>Issue Date</span><strong>${dateStr}</strong></div>
                <div><span>Due Date</span><strong>${dueDateStr}</strong></div>
            </div>`, voucherMediaHtml())}

            <div class="voucher-divider"></div>

            <div class="voucher-student-grid">
                <div><span>Guardian / Father Name</span><strong>${escapeHtml(guardianName)}</strong></div>
                <div><span>Children Enrolled</span><strong>${studentsGroup.length} Students &middot; ${escapeHtml(classesList)}</strong></div>
            </div>

            <div class="voucher-children-summary">
                ${childBlocksHTML}
            </div>

            <table class="voucher-fee-table voucher-family-total-table">
                <tfoot>
                    <tr class="voucher-total-row voucher-total-ontime">
                        <td colspan="2"><i class="fas fa-wallet"></i> TOTAL FAMILY PAYABLE (on or before ${dueDateStr})</td>
                        <td>Rs. ${grandTotal.toLocaleString()}</td>
                    </tr>
                    ${lateFeeEnabled ? `
                    <tr class="voucher-total-row voucher-total-late">
                        <td colspan="2"><i class="fas fa-exclamation-triangle"></i> Payable After Due Date</td>
                        <td>Rs. ${grandTotalLate.toLocaleString()}</td>
                    </tr>` : ''}
                    ${buildAdvanceVoucherRows(breakdowns.map(b => ({ student: b.student, total: b.f.voucherTotal })))}
                </tfoot>
            </table>
            ${buildRepeatFineNoteHTML(breakdowns.map(b => b.f))}

            <div class="voucher-footer">
                <div class="voucher-note"><i class="fas fa-info-circle"></i> This voucher combines fees for all children of the above guardian. Please clear dues by the due date to avoid late fees.</div>
                <div class="voucher-signature">
                    <div class="sig-line"></div>
                    <span>Principal / Accounts</span>
                </div>
            </div>
        </div>
    `;

    return `<div class="voucher-sheet voucher-sheet-family">${copy(copyNames[1], 'school')}${copy(copyNames[0], 'student')}</div>`;
}

/** Whether "Reprint already-printed Family Vouchers" is ticked in the Print Vouchers modal. */
function _pvReprintPrintedEnabled() {
    const el = document.getElementById('pv-reprint-printed');
    return !!(el && el.checked);
}

/** Guards against a double-click firing two print jobs while the backend check is in flight. */
let _pvPrintInFlight = false;

/** Tells the backend the Print button was pressed for these Family Vouchers.
 *  The backend checks each family ID (guardian) against this fee month's
 *  "Printed" marks, marks the new ones Printed, and answers which to print
 *  and which to skip. Single (non-family) vouchers are never tracked.
 *  Returns { units, skippedFamilies, failed }. If the backend can't be
 *  reached, nothing is dropped (printing is never blocked) and failed=true. */
async function _pvApplyPrintedFamilyCheck(units) {
    const isFamily = u => u.type === 'family' && u.students.length > 1;
    const familyUnits = units.filter(isFamily);
    if (familyUnits.length === 0) return { units, skippedFamilies: 0, failed: false };

    const res = await _backendSave(API_BASE, ENDPOINTS.voucherPrint, 'POST', {
        monthKey: getCurrentFeeMonthKey(),
        force: _pvReprintPrintedEnabled(),
        printedAt: Date.now(),
        families: familyUnits.map(u => ({
            familyKey: _familyKey(u.students[0]),
            regNos: u.students.map(s => s.regNo || s.id),
            // When a child's voucher was last generated this month. If that is
            // later than the family's print time, the backend treats the
            // family as NOT yet printed (its printed copy is out of date).
            latestVoucherAt: _pvLatestVoucherAt(u.students)
        }))
    });
    if (!res || !Array.isArray(res.skipped)) return { units, skippedFamilies: 0, printedKeys: [], failed: true };

    const skipped = new Set(res.skipped);
    const kept = units.filter(u => !(isFamily(u) && skipped.has(_familyKey(u.students[0]))));
    return {
        units: kept,
        skippedFamilies: units.length - kept.length,
        printedKeys: Array.isArray(res.toPrint) ? res.toPrint : [],
        failed: false
    };
}

/** Latest generatedAt (ms) among these students' vouchers for the current fee month; 0 if none. */
function _pvLatestVoucherAt(students) {
    const monthKey = getCurrentFeeMonthKey();
    const ids = new Set(students.map(s => String(s.regNo || s.id)));
    let latest = 0;
    getGeneratedVouchers().forEach(r => {
        if (r.monthKey === monthKey && r.generatedAt && ids.has(String(r.studentId))) {
            const t = new Date(r.generatedAt).getTime();
            if (t > latest) latest = t;
        }
    });
    return latest;
}

/* ---- After the browser print box closes: let the user undo the "Printed" marks ----
   The marks are saved the moment Print is pressed, but the browser gives no
   way to tell "printed" from "cancelled" — so once the box closes we ask. */
function _pvShowPrintedPrompt(familyKeys) {
    const old = document.getElementById('pv-print-confirm-bar');
    if (old) old.remove();

    const n = familyKeys.length;
    const bar = document.createElement('div');
    bar.id = 'pv-print-confirm-bar';
    bar.className = 'pv-print-confirm-bar';
    bar.innerHTML = `
        <div class="pv-print-confirm-text">
            <i class="fas fa-print"></i>
            <span><strong>${n} Family Voucher${n === 1 ? '' : 's'} marked as printed.</strong> Did you cancel the print? Reset it so ${n === 1 ? 'it' : 'they'} can be printed again.</span>
        </div>
        <div class="pv-print-confirm-actions">
            <button type="button" class="pv-print-confirm-keep">Keep as printed</button>
            <button type="button" class="pv-print-confirm-reset"><i class="fas fa-undo"></i> Reset print status</button>
        </div>`;
    document.body.appendChild(bar);

    bar.querySelector('.pv-print-confirm-keep').onclick = () => bar.remove();
    bar.querySelector('.pv-print-confirm-reset').onclick = async () => {
        const res = await _backendSave(API_BASE, ENDPOINTS.voucherPrintReset, 'POST', {
            monthKey: getCurrentFeeMonthKey(),
            familyKeys: familyKeys
        });
        bar.remove();
        if (res) showFinanceToast(`Print status reset for ${res.reset} Family Voucher${res.reset === 1 ? '' : 's'}.`, 'success');
        else showFinanceToast('Could not reset print status. Please try again.', 'error');
    };
}

/** "Reset print status for this month" button in the Print Vouchers modal. */
async function resetPrintStatusForMonth() {
    const label = getCurrentFeeMonthLabel();
    const ok = await ssConfirm(
        `Reset the printed status of every Family Voucher for ${label}?\n\nThey will all be printed again the next time you press Print.`,
        { title: 'Reset Print Status', confirmLabel: 'Reset', cancelLabel: 'Cancel', danger: true }
    );
    if (!ok) return;
    const res = await _backendSave(API_BASE, ENDPOINTS.voucherPrintReset, 'POST', {
        monthKey: getCurrentFeeMonthKey()
    });
    if (res) showFinanceToast(`Print status reset for ${res.reset} Family Voucher${res.reset === 1 ? '' : 's'} (${label}).`, 'success');
    else showFinanceToast('Could not reset print status. Please try again.', 'error');
}
window.resetPrintStatusForMonth = resetPrintStatusForMonth;

/** Renders one or more students' vouchers into the hidden print area and triggers print.
 *  When combineSiblings is true (the default), students who share a guardian are
 *  merged into a single Family Voucher; everyone else prints exactly as before.
 *  Family Vouchers already marked Printed for this fee month are left out (see
 *  _pvApplyPrintedFamilyCheck) unless "Reprint" is ticked. */
async function printStudentsSequentially(students, emptyMessage, combineSiblings) {
    if (students.length === 0) {
        showFinanceToast(emptyMessage || 'No students to print.', 'info');
        return;
    }
    if (_pvPrintInFlight) return;
    if (combineSiblings === undefined) combineSiblings = _pvCombineSiblingsEnabled();

    _pvPrintInFlight = true;
    try {
        let units = groupStudentsForPrinting(students, combineSiblings);
        const check = await _pvApplyPrintedFamilyCheck(units);
        units = check.units;

        if (check.failed) {
            showFinanceToast('Could not check printed Family Vouchers — printing everything.', 'error');
        }
        if (units.length === 0) {
            showFinanceToast(
                `${check.skippedFamilies} Family Voucher${check.skippedFamilies === 1 ? ' was' : 's were'} already printed this month — nothing to print. Tick "Reprint already-printed Family Vouchers" to print again.`,
                'info'
            );
            return;
        }

        const printArea = document.getElementById('voucher-print-area');
        printArea.innerHTML = units
            .map(u => (u.type === 'family' && u.students.length > 1) ? buildFamilyVoucherHTML(u.students) : buildVoucherHTML(u.students[0]))
            .join('<div class="print-page-break"></div>');
        // Two students on one page: only a batch of single vouchers, never Family Vouchers.
        const paired = isTwoStudentsPerPage() && units.length > 1 && units.every(u => u.students.length === 1);
        if (paired) printArea.querySelectorAll('.voucher-sheet').forEach(sheet => { sheet.dataset.pvPair = '1'; });
        closePrintVouchersModal();

        const familyCount = units.filter(u => u.type === 'family' && u.students.length > 1).length;
        const singleCount = units.length - familyCount;
        let msg = familyCount > 0
            ? `Preparing ${singleCount} voucher${singleCount === 1 ? '' : 's'} + ${familyCount} family voucher${familyCount === 1 ? '' : 's'} for print…`
            : `Preparing ${units.length} voucher${units.length === 1 ? '' : 's'} for print…`;
        if (paired) msg += ' 2 students on each page.';
        if (check.skippedFamilies > 0) {
            msg += ` Skipped ${check.skippedFamilies} already-printed family voucher${check.skippedFamilies === 1 ? '' : 's'}.`;
        }
        showFinanceToast(msg, 'info');
        preparePrintLayout();

        // Once the browser print box closes (printed OR cancelled), offer to
        // reset the marks this job just saved.
        const markedKeys = check.printedKeys || [];
        let promptShown = false;
        const showPrompt = () => {
            if (promptShown || markedKeys.length === 0) return;
            promptShown = true;
            window.removeEventListener('afterprint', showPrompt);
            _pvShowPrintedPrompt(markedKeys);
        };
        window.addEventListener('afterprint', showPrompt);
        setTimeout(async () => {
            await printPrintArea('voucher', voucherPaperNow(preparePrintLayout()));
            // Fallback for browsers that don't fire afterprint reliably.
            setTimeout(showPrompt, 1000);
        }, 200);
    } finally {
        _pvPrintInFlight = false;
    }
}

/* The print buttons:
 *   Print All / Class / Section → individual vouchers of students who are NOT siblings
 *     (every student, siblings too, when "Include siblings" is ticked)
 *   Print Student Voucher → that one student's own voucher (a sibling's too, picked by name)
 *   Print Family Vouchers → only the combined Family Vouchers (every sibling, 0 fee too) */
/** Settings > Voucher Management > Print Order: { key, classWise }. key '' = Random. */
function getVoucherSortSettings() {
    const cfg = _latefeeConfigCache || {};
    let key = String(cfg.voucherSortBy || '');
    if (key.indexOf('custom_') === 0) {
        const def = getVoucherCustomFieldDefs()[key];
        if (!def || def.type !== 'number') key = '';      // the field was deleted or changed type
    } else if (key !== 'regNo' && key !== 'rollNo') key = '';
    return { key, classWise: cfg.voucherSortClassWise !== false };
}

function _voucherSortValue(s, key) {
    if (key.indexOf('custom_') !== 0) return String((key === 'regNo' ? (s.regNo || s.id) : s[key]) ?? '').trim();
    let vals = s.customFields;
    if (typeof vals === 'string') { try { vals = JSON.parse(vals); } catch (e) { vals = null; } }
    return String((vals && vals[key]) ?? '').trim();
}

/** Puts students in the chosen print order, always ascending. Numbers inside text count as numbers
 *  (2 before 10, STU-9 before STU-10), a missing number goes last, equal numbers go by name.
 *  Random = the order the students are stored in. Returns a new list. */
function _sortForPrint(students) {
    const { key, classWise } = getVoucherSortSettings();
    const text = (a, b) => String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
    const classRank = new Map(getAllClassNames().map((name, i) => [name, i]));
    const rank = s => classRank.has(String(s.studentClass || '').trim()) ? classRank.get(String(s.studentClass || '').trim()) : Infinity;
    return students.map(s => ({ s, rank: rank(s), v: key ? _voucherSortValue(s, key) : '' })).sort((a, b) => {
        if (classWise) {
            if (a.rank !== b.rank) return a.rank - b.rank;
            const c = text(a.s.studentClass, b.s.studentClass) || text(a.s.section, b.s.section);
            if (c) return c;
        }
        if (!key) return 0;
        if (!a.v !== !b.v) return a.v ? -1 : 1;
        return text(a.v, b.v) || text(a.s.fullName, b.s.fullName);
    }).map(x => x.s);
}

function printAllVouchers() {
    const { singles, siblings } = splitOutSiblings(getRealStudents());
    printStudentsSequentially(_sortForPrint(singles), siblings.length
        ? 'Every active student has a sibling — tick "Include siblings", or use Print Family Vouchers.'
        : 'No active students found to print.', false);
}

function printFamilyVouchers() {
    const families = getFamilyUnits();
    if (!families.length) {
        showFinanceToast('No siblings found — link brothers and sisters in Student Management to print Family Vouchers.', 'info');
        return;
    }
    // Every member of every family (fee 0 included) — printStudentsSequentially groups them back
    // into one Family Voucher each.
    // Families follow the chosen print order too: each one stands where its first child would.
    const place = new Map(_sortForPrint(families.flatMap(u => u.students)).map((s, i) => [s, i]));
    const first = u => Math.min(...u.students.map(s => place.get(s)));
    const members = families.slice().sort((a, b) => first(a) - first(b)).flatMap(u => u.students);
    printStudentsSequentially(members, 'No Family Vouchers to print.', true);
}

function printClassVouchers(className, section) {
    const sec = String(section || '').trim().toLowerCase();
    const { singles, siblings } = splitOutSiblings(getRealStudents()
        .filter(s => s.studentClass === className)
        .filter(s => !sec || String(s.section || '').trim().toLowerCase() === sec));
    const where = sec ? `${className} — Section ${section}` : className;
    printStudentsSequentially(_sortForPrint(singles), siblings.length
        ? `Every active student in ${where} has a sibling — tick "Include siblings", or use Print Family Vouchers.`
        : `No active students found in ${where}.`, false);
}

function printStudentVoucher(studentId, fullName) {
    const combineSiblings = false;   // a single student's own voucher; Family Vouchers have their own button
    const students = getRealStudents();
    const student = findStudentExact(students, studentId, fullName);
    if (!student) { showFinanceToast('Student not found.', 'error'); return; }

    // BUGFIX — a dropped-out/graduated/suspended student reached via the
    // Print Vouchers search could still have a voucher printed/generated
    // for them. Block it here the same way handleGenerateSingleVoucher does.
    if (!isStudentBillable(student)) {
        showFinanceToast(`Cannot print a voucher — student is ${studentStatusLabel(student).toLowerCase()}.`, 'error');
        return;
    }

    if (combineSiblings) {
        const key = _familyKey(student);
        if (key) {
            const siblings = students.filter(s => isStudentBillable(s) && _familyKey(s) === key);
            if (siblings.length > 1) {
                printStudentsSequentially(siblings, '', true);
                return;
            }
        }
    }
    printStudentsSequentially([student], '', false);
}

window.preparePrintLayout = preparePrintLayout;
window.openPrintVouchersModal = openPrintVouchersModal;
window.closePrintVouchersModal = closePrintVouchersModal;
window.backToPrintModeSelect = backToPrintModeSelect;
window.showPrintClassPicker = showPrintClassPicker;
window.showPrintStudentSearch = showPrintStudentSearch;
window.filterPrintStudentResults = filterPrintStudentResults;
window.setPvIncludeSiblings = setPvIncludeSiblings;
window.printAllVouchers = printAllVouchers;
window.printClassVouchers = printClassVouchers;
window.printFamilyVouchers = printFamilyVouchers;
window.openPrintVouchersForClass = openPrintVouchersForClass;
window.printStudentVoucher = printStudentVoucher;


/* ============================================================
   CUSTOM FEE & FEE DEFAULTER MODULE
   ============================================================ */

/* ── Helpers ─────────────────────────────────────────────── */
function _escHtml(s) { return SSX.esc(s); }
function _escAttr(s) { return SSX.jsStr(s); }
// Fee Defaulters resolves "the current month" through getCurrentFeeMonthKey(),
// the same stored billing month the rest of Manage Finance uses. It changes
// only when an admin presses "Move to Next Month" (any date) — never because
// the calendar rolled over. So unpaid vouchers of the active month stay in the
// active month, and only become past-month arrears when the admin moves on.
function _monthKey() { return typeof getCurrentFeeMonthKey === 'function' ? getCurrentFeeMonthKey() : new Date().toISOString().slice(0,7); }
function _isBillable(s) { return typeof isStudentBillable === 'function' ? isStudentBillable(s) : true; }

/**
 * BUGFIX — "student with any amount of pending fees has to show" / no more
 * fixed 27-date gate: this used to also require `new Date().getDate() >= 27`
 * before the CURRENT billing month counted as "due" at all — so a student
 * who owed money from day 1 of the month stayed completely invisible on
 * this page until the 27th, even though updateFeeStatsHeader()'s own
 * real-time Pending figure (and every other Pending total in this file)
 * already counts that same money as owed the moment it's billed. A month
 * is "due" the instant it becomes the active billing month (or has already
 * passed) — there is no separate grace-period gate here any more; any
 * pending amount, however small and however early in the month, belongs on
 * this list. Future months (only reachable if an admin has explicitly
 * pushed the billing cycle ahead via "Move to Next Month") are never due.
 */
function _isMonthDue(monthKey) {
    return monthKey <= _monthKey();
}

/**
 * FEATURE — returns the YYYY-MM the student was admitted in, or null if
 * unknown. Used to stop the Defaulters list from inventing "pending"
 * months that predate the student even joining the school (e.g. a school
 * created this month showing 6 months of fake back-dated dues).
 */
function _admissionMonthKey(student) {
    const raw = (student && (student.admissionDate || student.dateOfAdmission)) || '';
    if (!raw) return null;
    const d = new Date(raw);
    if (isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function _getStudents() { return _studentsCache; }
function _getClasses() { return Array.isArray(_classConfigsCache) ? _classConfigsCache : []; }

/**
 * BUGFIX — "arrears of past months not working properly":
 * getFeeRowFinance()/loadFeeDefaulters()/_computePendingMonths() used to
 * call computeFeeBreakdown(student) for EVERY month being checked — but
 * computeFeeBreakdown() has no month parameter and is hardwired to always
 * return only the CURRENT fee-billing month's total (it uses
 * getCurrentFeeMonthKey() internally for the voucher snapshot lookup, the
 * live arrears rollup, and the custom-fee-month check). So whenever the Fee
 * Defaulters page asked about a past month (via the month dropdown, or the
 * 6-month pending scan), it was actually comparing TODAY's cumulative,
 * arrears-inclusive total against that OTHER month's payments — never that
 * month's real bill. This produced wrong/duplicated remaining balances and
 * an inflated "pending months" list.
 *
 * Fix: for any month that isn't the current fee-billing month, look up the
 * voucher that was actually generated for that specific month (the
 * authoritative record of what was billed) and sum only the payments that
 * fall inside that voucher's own time window — from the moment it was
 * generated up to the moment the NEXT voucher was generated for this
 * student. This mirrors the same proven approach computeOutstandingArrears()
 * already uses to survive late payments recorded under a different
 * monthKey label than the bill they're actually settling (see its comments
 * for why matching by monthKey alone is unsafe near month boundaries).
 *
 * Returns null if no voucher was ever generated for that month — nothing
 * was billed, so there is nothing to be a defaulter for.
 */
function _getHistoricalMonthFinance(student, monthKey) {
    const studentId = student.regNo || student.id;
    if (!studentId) return null;

    const list = getGeneratedVouchers();
    const key = voucherRecordKey(studentId, monthKey);
    const record = list.find(r => r.key === key
        && (!r.studentName || r.studentName === student.fullName));
    if (!record) return null;

    const billed = Number(record.snapshot && record.snapshot.voucherTotal) || 0;

    // Bound the payment window using this student's OWN voucher history
    // (sorted chronologically), so a payment made after the *next* voucher
    // was generated is never miscounted against this earlier bill.
    const ownRecords = list
        .filter(r => String(r.studentId) === String(studentId)
                   && (!r.studentName || r.studentName === student.fullName))
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    const ownIdx = ownRecords.findIndex(r => r.key === key);
    const startAt = record.generatedAt ? new Date(record.generatedAt).getTime() : 0;
    const nextRecord = ownIdx >= 0 ? ownRecords[ownIdx + 1] : null;
    const endAt = (nextRecord && nextRecord.generatedAt) ? new Date(nextRecord.generatedAt).getTime() : Infinity;

    const payments = student.feePayments || [];
    const paidAmount = payments
        .filter(p => {
            if (!p.date) return p.monthKey === monthKey; // legacy records with no timestamp
            const paidAt = new Date(p.date).getTime();
            return !isNaN(paidAt) && paidAt >= startAt && paidAt < endAt;
        })
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    let remainingBalance = feeRemaining(billed, paidAmount);
    // The local payment list is empty after a reload and never holds a month paid from an
    // advance. The server's row for that month, when loaded, knows what is really unpaid.
    const ledgerRow = _priorMonthLedgerCache[monthKey] && _priorMonthLedgerCache[monthKey][studentId];
    if (ledgerRow && ledgerRow.remainingBalance != null) {
        remainingBalance = Math.min(remainingBalance, feeRemaining(ledgerRow.remainingBalance, 0));
    }

    // FEATURE — arrears/current-fee split for the Fee Defaulters breakdown
    // (see _splitFeeAndArrears below). The voucher snapshot already records
    // exactly how much of `billed` was carried-over "Previous Arrears" vs
    // this month's own charges (see recordVoucherGeneration/computeFeeBreakdown),
    // so read it straight from there rather than recomputing it — it's the
    // authoritative, locked-in figure for that specific month.
    const arrearsDue = Math.max(0, Math.min(billed, Number(record.snapshot && record.snapshot.arrears) || 0));

    return {
        regNo: studentId,
        studentName: student.fullName,
        guardianName: student.guardianName,
        remainingBalance,
        paidAmount,
        billed,
        arrearsDue,
        paymentStatus: remainingBalance <= 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending'),
        fineAmount: remainingBalance <= 0.01 ? 0 : (Number(record.snapshot && record.snapshot.fineAmount) || 0),
        fineReason: ''
    };
}

/**
 * FEATURE — splits a defaulter's bill into "current period charges" vs
 * "arrears" (unpaid balance carried over from earlier months), and splits
 * whatever's been paid the same way, so the Fee Defaulters page can show
 * real arrears-collected / arrears-remaining figures instead of one lumped
 * "remaining" number.
 *
 * Allocation rule: a payment always settles the CURRENT period's own
 * charges first; only the amount paid beyond that is treated as paying
 * down arrears. This matches how a payment is actually described to a
 * parent/admin — "this covers this month's fee" — with anything extra
 * automatically going toward the old balance. Arrears keeps shrinking this
 * way, month after month, until it reaches exactly 0 (fully paid); whatever
 * is left un-collected rolls forward into next month's voucher automatically
 * via computeOutstandingArrears()/recordVoucherGeneration(), which already
 * bakes the still-unpaid balance into the next bill.
 *
 * `billed` = full amount due for the period (current charges + arrears).
 * `arrearsDue` = how much of `billed` is carried-over arrears (0 if none).
 * `paidAmount` = total actually paid against this period's bill.
 */
function _splitFeeAndArrears(billed, arrearsDue, paidAmount) {
    const b = Math.max(0, Number(billed) || 0);
    const ar = Math.max(0, Math.min(b, Number(arrearsDue) || 0));
    const paid = Math.max(0, Number(paidAmount) || 0);
    const currentDue = Math.max(0, b - ar);

    const currentCollected = Math.min(currentDue, paid);
    const arrearsCollected = Math.min(ar, Math.max(0, paid - currentDue));
    const currentRemaining = Math.max(0, currentDue - currentCollected);
    const arrearsRemaining = Math.max(0, ar - arrearsCollected);

    return { currentDue, currentCollected, currentRemaining, arrearsDue: ar, arrearsCollected, arrearsRemaining };
}

/* ── Toast ───────────────────────────────────────────────── */
function _toast(msg, type) {
    const container = document.getElementById('finance-toast-container');
    if (!container) { showFinanceToast(msg, 'error'); return; }
    const el = document.createElement('div');
    el.className = `finance-toast toast-${type || 'success'}`;
    el.innerHTML = `<i class="fas fa-${type === 'error' ? 'exclamation-circle' : type === 'info' ? 'info-circle' : 'check-circle'}"></i> ${msg}`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));
    setTimeout(() => { el.classList.remove('visible'); setTimeout(() => el.remove(), 350); }, 3000);
}

/* ── Custom Fee Data ─────────────────────────────────────── */
function getCustomFees() { return _customFeesCache; }
function saveCustomFees(arr) {
    _customFeesCache = arr;
    _backendSave(API_BASE, ENDPOINTS.customFees, 'PUT', { items: arr });
}

/* ── Custom Fee Generate Page ────────────────────────────── */
let _cfScope = 'all';
let _cfStudentId = '';
let _cfStudentName = '';

function initCustomFeeGeneratePage() {
    const nameEl = document.getElementById('cf-fee-name');
    const amountEl = document.getElementById('cf-fee-amount');
    const descEl = document.getElementById('cf-description');
    const dueDateEl = document.getElementById('cf-due-date');
    if (nameEl) nameEl.value = '';
    if (amountEl) amountEl.value = '';
    if (descEl) descEl.value = '';
    if (dueDateEl) dueDateEl.value = '';
    _cfScope = 'all'; _cfStudentId = ''; _cfStudentName = '';
    setCfScope('all');
    _populateCfClassDropdown('cf-class-select', false);
}

function setCfScope(scope) {
    _cfScope = scope;
    ['all','class','student'].forEach(s => {
        const btn = document.getElementById('cf-scope-' + s);
        if (btn) btn.classList.toggle('active', s === scope);
    });
    const classWrap = document.getElementById('cf-class-wrap');
    const studentWrap = document.getElementById('cf-student-wrap');
    if (classWrap) classWrap.style.display = scope === 'class' ? 'block' : 'none';
    if (studentWrap) studentWrap.style.display = scope === 'student' ? 'block' : 'none';
    if (scope === 'student') { const res = document.getElementById('cf-student-results'); if (res && !res.innerHTML) filterCfStudents(); }
}

function _populateCfClassDropdown(selectId, includeAll) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const classes = _getClasses();
    const allOpt = includeAll ? '<option value="">-- All Classes --</option>' : '<option value="">-- Select Class --</option>';
    const current = sel.value;
    sel.innerHTML = allOpt + classes.map(c => `<option value="${_escHtml(c.name)}"${c.name === current ? ' selected' : ''}>${_escHtml(c.name)}</option>`).join('');
}

function filterCfStudents() {
    const q = ((document.getElementById('cf-student-search') || {}).value || '').trim().toLowerCase();
    const container = document.getElementById('cf-student-results');
    if (!container) return;

    if (!q) {
        container.innerHTML = '<p class="search-empty" style="color:var(--text-muted);font-size:0.8rem;padding:8px;"><i class="fas fa-info-circle"></i> Type student name or ID to search...</p>';
        return;
    }

    const students = _getStudents();
    const matches = students.filter(s => {
        const name = (s.fullName || s.name || '').toLowerCase();
        const id = (s.regNo || s.id || '').toLowerCase();
        const cls = (s.studentClass || '').toLowerCase();
        return name.includes(q) || id.includes(q) || cls.includes(q);
    });

    if (!matches.length) {
        container.innerHTML = '<p class="search-empty">No matching students found.</p>';
        return;
    }

    container.innerHTML = matches.map(s => {
        const id = _escAttr(s.regNo || s.id || '');
        const name = _escAttr(s.fullName || s.name || 'Unnamed');
        const cls = s.studentClass || '-';
        const active = (s.regNo || s.id) === _cfStudentId ? 'selected' : '';
        return `<div class="staff-member-item ${active}" onclick="selectCfStudent('${id}','${name}',this)">
            <div class="staff-member-info">
                <span class="staff-member-name">${_escHtml(s.fullName || s.name || 'Unnamed')}</span>
                <span class="staff-member-role"><b>ID:</b> ${_escHtml(s.regNo || s.id)} &bull; <b>Class:</b> ${_escHtml(cls)}</span>
            </div>
            <div class="staff-member-check"><i class="fas fa-check"></i></div>
        </div>`;
    }).join('');
}

function selectCfStudent(id, name, el) {
    _cfStudentId = id; _cfStudentName = name;
    document.querySelectorAll('#cf-student-results .staff-member-item').forEach(e => e.classList.remove('selected'));
    if (el) el.classList.add('selected');
}

function handleGenerateCustomFee() {
    const feeName = ((document.getElementById('cf-fee-name') || {}).value || '').trim();
    const amount = Number((document.getElementById('cf-fee-amount') || {}).value || 0);
    const description = ((document.getElementById('cf-description') || {}).value || '').trim();
    const dueDate = ((document.getElementById('cf-due-date') || {}).value || '').trim();
    if (!feeName) { _toast('Please enter a fee name.', 'error'); return; }
    if (!amount || amount < 1) { _toast('Please enter a valid amount.', 'error'); return; }

    const allStudents = _getStudents();
    let targetStudents = [], scopeLabel = 'All';

    if (_cfScope === 'all') {
        targetStudents = allStudents.filter(_isBillable);
    } else if (_cfScope === 'class') {
        const cls = (document.getElementById('cf-class-select') || {}).value;
        if (!cls) { _toast('Please select a class.', 'error'); return; }
        targetStudents = allStudents.filter(s => s.studentClass === cls && _isBillable(s));
        scopeLabel = cls;
    } else if (_cfScope === 'student') {
        if (!_cfStudentId) { _toast('Please select a student.', 'error'); return; }
        const student = allStudents.find(s => (s.regNo || s.id) === _cfStudentId);
        if (!student) { _toast('Student not found.', 'error'); return; }
        targetStudents = [student];
        scopeLabel = student.studentClass || 'N/A';
    }

    if (!targetStudents.length) { _toast('No billable students found for the selected scope.', 'error'); return; }

    const record = {
        id: 'cf_' + Date.now(), feeName, amount,
        description: description || '',
        dueDate: dueDate || '',
        monthKey: _monthKey(), generatedAt: new Date().toISOString(),
        scope: _cfScope, className: scopeLabel,
        records: targetStudents.map(s => ({
            studentId: s.regNo || s.id || '',
            studentName: s.fullName || s.name || 'Unnamed',
            studentClass: s.studentClass || '-',
            section: s.section || '-',
            guardianName: s.guardianName || '-',
            paid: false
        }))
    };

    const existing = getCustomFees();
    existing.unshift(record);
    saveCustomFees(existing);
    _toast(`"${feeName}" generated for ${targetStudents.length} student(s)!`, 'success');
    // Navigate back to workspace and auto-open the new record in detail
    setTimeout(() => {
        showPage('page-custom-fee');
        setTimeout(() => showCfDetail(record.id), 150);
    }, 700);
}

/* ── Custom Fee Records Page ─────────────────────────────── */
let _cfrMode = 'class';

function _onShowCustomFeeRecords() {
    _populateCfClassDropdown('cfr-class-select', true);
    _populateCfClassDropdown('cfr-allclass-select', false);
    const cw = document.getElementById('cfr-class-filter-wrap');
    const aw = document.getElementById('cfr-all-class-wrap');
    const sw = document.getElementById('cfr-student-filter-wrap');
    if (_cfrMode === 'class') {
        if (cw) cw.style.display = 'block';
        if (aw) aw.style.display = 'none';
        if (sw) sw.style.display = 'none';
        const btn = document.getElementById('cfr-filter-class');
        if (btn) btn.classList.add('active');
    }
    renderCustomFeeRecords();
}

let _activeCfrFeeId = null;

function renderCustomFeeRecords() {
    if (_activeCfrFeeId) {
        showCustomFeeDetail(_activeCfrFeeId);
    } else {
        showCustomFeeSummaryList();
    }
}

function showCustomFeeSummaryList() {
    _activeCfrFeeId = null;
    const summaryView = document.getElementById('cfr-summary-view');
    const detailView = document.getElementById('cfr-detail-view');
    const pageTitle = document.getElementById('cfr-page-title');
    const pageDesc = document.getElementById('cfr-page-desc');
    const backBtn = document.getElementById('cfr-main-back-btn');

    if (summaryView) summaryView.classList.remove('d-none');
    if (detailView) detailView.classList.add('d-none');
    if (pageTitle) pageTitle.textContent = 'Custom Fee Records';
    if (pageDesc) pageDesc.textContent = 'Browse all generated custom fee vouchers.';
    if (backBtn) backBtn.setAttribute('onclick', "showPage('page-custom-fee')");

    const tbody = document.getElementById('cfr-fees-summary-tbody');
    if (!tbody) return;

    const allFees = getCustomFees();
    if (!allFees.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-row">No custom fees generated yet. Use <strong>Generate Custom Fee</strong> to create one.</td></tr>`;
        return;
    }

    tbody.innerHTML = allFees.map(fee => {
        const records = fee.records || [];
        const paidCount = records.filter(r => r.paid).length;
        const pendingCount = records.length - paidCount;

        return `
        <tr>
            <td><strong style="font-size:0.95rem;">${_escHtml(fee.feeName)}</strong></td>
            <td><strong>Rs. ${Number(fee.amount).toLocaleString()}</strong></td>
            <td><span class="hrk-id-badge">${_escHtml(fee.monthKey)}</span></td>
            <td><b>${records.length}</b> Students</td>
            <td><span style="color:#16a34a; font-weight:700;">${paidCount} Paid</span></td>
            <td><span style="color:#ef4444; font-weight:700;">${pendingCount} Pending</span></td>
            <td class="fee-actions-cell">
                <button class="btn-tiny btn-primary" onclick="showCustomFeeDetail('${SSX.jsStr(fee.id)}')"><i class="fas fa-list-ul"></i> View Roster</button>
                <button class="btn-tiny" style="background:rgba(239,68,68,0.12);color:#dc2626;" onclick="deleteCustomFee('${SSX.jsStr(fee.id)}')"><i class="fas fa-trash"></i> Delete</button>
            </td>
        </tr>`;
    }).join('');
}

function showCustomFeeDetail(feeId) {
    _activeCfrFeeId = feeId;
    const summaryView = document.getElementById('cfr-summary-view');
    const detailView = document.getElementById('cfr-detail-view');
    const pageTitle = document.getElementById('cfr-page-title');
    const pageDesc = document.getElementById('cfr-page-desc');
    const backBtn = document.getElementById('cfr-main-back-btn');

    if (summaryView) summaryView.classList.add('d-none');
    if (detailView) detailView.classList.remove('d-none');
    if (backBtn) backBtn.setAttribute('onclick', "showCustomFeeSummaryList()");

    const fee = getCustomFees().find(f => f.id === feeId);
    if (!fee) { showCustomFeeSummaryList(); return; }

    if (pageTitle) pageTitle.textContent = fee.feeName;
    if (pageDesc) pageDesc.textContent = `Rs. ${Number(fee.amount).toLocaleString()} per student • Month: ${fee.monthKey}`;

    const records = fee.records || [];
    _populateCfrDetailFilters(records);
    filterCfrDetailTable();
}

function _populateCfrDetailFilters(records) {
    const classSel = document.getElementById('cfr-detail-class-filter');
    const secSel = document.getElementById('cfr-detail-section-filter');
    if (!classSel) return;

    const classes = Array.from(new Set(records.map(r => r.studentClass).filter(Boolean))).sort();
    const sections = Array.from(new Set(records.map(r => r.section).filter(s => s && s !== '-'))).sort();

    let classHtml = '<option value="">All Classes</option>';
    classes.forEach(c => { classHtml += `<option value="${SSX.esc(c)}">${_escHtml(c)}</option>`; });
    classSel.innerHTML = classHtml;

    if (secSel) {
        let secHtml = '<option value="">All Sections</option>';
        sections.forEach(s => { secHtml += `<option value="${SSX.esc(s)}">Section ${_escHtml(s)}</option>`; });
        secSel.innerHTML = secHtml;
    }
}

function filterCfrDetailTable() {
    const feeId = _activeCfrFeeId;
    if (!feeId) return;

    const fee = getCustomFees().find(f => f.id === feeId);
    if (!fee) return;

    const searchQ = ((document.getElementById('cfr-detail-search-input') || {}).value || '').trim().toLowerCase();
    const classF = (document.getElementById('cfr-detail-class-filter') || {}).value || '';
    const secF = (document.getElementById('cfr-detail-section-filter') || {}).value || '';
    const statusF = (document.getElementById('cfr-detail-status-filter') || {}).value || '';

    let filtered = (fee.records || []).filter(r => {
        if (searchQ) {
            const name = (r.studentName || '').toLowerCase();
            const id = (r.studentId || '').toLowerCase();
            if (!name.includes(searchQ) && !id.includes(searchQ)) return false;
        }
        if (classF && r.studentClass !== classF) return false;
        if (secF && r.section !== secF) return false;
        if (statusF === 'paid' && !r.paid) return false;
        if (statusF === 'pending' && r.paid) return false;
        return true;
    });

    const tbody = document.getElementById('cfr-detail-tbody');
    if (tbody) {
        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="empty-row">No student records match your filters.</td></tr>`;
        } else {
            tbody.innerHTML = filtered.map(r => `
                <tr>
                    <td><span class="hrk-id-badge">${_escHtml(r.studentId)}</span></td>
                    <td><strong>${_escHtml(r.studentName)}</strong></td>
                    <td>${_escHtml(r.studentClass)}${r.section && r.section !== '-' ? ' – Section ' + _escHtml(r.section) : ''}</td>
                    <td>${_escHtml(r.guardianName || '-')}</td>
                    <td><strong>Rs. ${Number(fee.amount).toLocaleString()}</strong></td>
                    <td><span class="fee-status-badge ${r.paid ? 'fee-paid' : 'fee-overdue'}">${r.paid ? 'Paid' : 'Pending'}</span></td>
                    <td class="fee-actions-cell">
                        <button class="btn-tiny" onclick="viewCustomFeeVoucher('${_escAttr(fee.id)}','${_escAttr(r.studentId)}')"><i class="fas fa-eye"></i> Voucher</button>
                        ${!r.paid ? `<button class="btn-tiny btn-add-fees" onclick="markCustomFeePaid('${_escAttr(fee.id)}','${_escAttr(r.studentId)}')"><i class="fas fa-check"></i> Paid</button>` : ''}
                    </td>
                </tr>
            `).join('');
        }
    }

    // Update Top Summary Bar above table
    const topSummary = document.getElementById('cfr-detail-top-summary');
    if (topSummary) {
        const totalCount = (fee.records || []).filter(r => _isBillable(r)).length || (fee.records || []).length;
        const totalBilled = totalCount * Number(fee.amount);
        const paidCount = (fee.records || []).filter(r => r.paid).length;
        const paidAmount = paidCount * Number(fee.amount);
        const pendingCount = Math.max(0, totalCount - paidCount);
        const pendingAmount = pendingCount * Number(fee.amount);

        topSummary.innerHTML = `
            <span><i class="fas fa-users"></i> Total Students: <b>${totalCount}</b></span>
            <span><i class="fas fa-coins"></i> Total Billed: <b>Rs. ${totalBilled.toLocaleString()}</b></span>
            <span style="color:#16a34a;"><i class="fas fa-check-circle"></i> Collected: <b>Rs. ${paidAmount.toLocaleString()} (${paidCount} Paid)</b></span>
            <span style="color:#ef4444;"><i class="fas fa-exclamation-triangle"></i> Pending: <b>Rs. ${pendingAmount.toLocaleString()} (${pendingCount} Pending)</b></span>
        `;
    }
}

async function deleteCustomFee(feeId) {
    const deleteFeeConfirmed = await ssConfirm(
        'Delete this custom fee record? This cannot be undone.',
        { title: 'Delete Fee Record', confirmLabel: 'Delete' }
    );
    if (!deleteFeeConfirmed) return;
    saveCustomFees(getCustomFees().filter(f => f.id !== feeId));
    _activeCfrFeeId = null;
    renderCustomFeeRecords();
    _toast('Custom fee record deleted.', 'success');
}

function markCustomFeePaid(feeId, studentId) {
    const fees = getCustomFees();
    const fee = fees.find(f => f.id === feeId);
    if (!fee) return;
    const rec = fee.records.find(r => r.studentId === studentId);
    if (rec) rec.paid = true;
    saveCustomFees(fees);
    renderCustomFeeRecords();
    _toast('Marked as paid!', 'success');
}

function viewCustomFeeVoucher(feeId, studentId) {
    const fee = getCustomFees().find(f => f.id === feeId);
    if (!fee) return;
    const rec = fee.records.find(r => r.studentId === studentId);
    if (!rec) return;
    const html = _buildCustomFeeVoucherHTML(fee, rec);
    const target = document.getElementById('voucher-render-target');
    const overlay = document.getElementById('voucher-modal-overlay');
    const editBtn = document.getElementById('edit-voucher-btn');
    if (target) { target.innerHTML = html; showVoucherCopies(target); }
    if (overlay) overlay.style.display = 'flex';
    if (editBtn) editBtn.style.display = 'none';
}

function _buildCustomFeeVoucherHTML(fee, rec) {
    const today = new Date();
    // Issue Date = the month this custom fee belongs to (not today's date).
    const _cfm = /^(\d{4})-(\d{2})$/.exec(fee.monthKey || '');
    const dateStr = _cfm
        ? new Date(Number(_cfm[1]), Number(_cfm[2]) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        : String(fee.monthKey || '');
    const challanNo = `CF-${rec.studentId}-${fee.monthKey.replace('-','')}`;
    const paidStamp = rec.paid ? `<div class="paid-stamp-overlay">PAID</div>` : '';

    // Due date row — only show if admin provided one
    const dueDateRow = fee.dueDate
        ? `<div><span>Due Date</span><strong style="color:#dc2626;">${new Date(fee.dueDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</strong></div>`
        : '';

    // Description row — only show if admin provided one
    const descriptionRow = fee.description
        ? `<tr><td colspan="2" style="color:var(--text-secondary,#64748b);font-size:0.78rem;padding-top:4px;">${_escHtml(fee.description)}</td><td></td></tr>`
        : '';

    const noteText = fee.description
        ? fee.description
        : 'Please clear dues by the due date to avoid penalties.';

    const copyNames = getVoucherCopyNames();
    // Full Student Management record (for extra details chosen in Settings), with the
    // fee record's own values as a fallback.
    const fullStudent = getRealStudents().find(x => String(x.regNo || x.id || '') === String(rec.studentId)) || {};
    const gridStudent = Object.assign({}, fullStudent, {
        regNo: rec.studentId,
        fullName: rec.studentName || fullStudent.fullName,
        studentClass: rec.studentClass || fullStudent.studentClass,
        guardianName: rec.guardianName || fullStudent.guardianName,
    });
    const copy = (label, role) => `
        <div class="voucher-copy">
            <div class="voucher-copy-tag ${role === 'school' ? 'tag-blue' : 'tag-green'}">${_escHtml(label)}</div>
            ${voucherTopHtml(`<div class="voucher-meta-row" style="grid-template-columns: repeat(${getVoucherQrImage() ? 3 : (dueDateRow ? 4 : 3)}, 1fr);">
                <div><span>Challan No.</span><strong>${_escHtml(challanNo)}</strong></div>
                <div><span>Issue Date</span><strong>${dateStr}</strong></div>
                <div><span>Month</span><strong>${_escHtml(fee.monthKey)}</strong></div>
                ${dueDateRow}
                <div><span>Fee Type</span><strong style="color:#f59e0b;">Custom</strong></div>
            </div>`, voucherMediaHtml())}
            <div class="voucher-divider"></div>
            <div class="voucher-student-grid">
                ${voucherStudentGridHTML(gridStudent)}
            </div>
            <table class="voucher-fee-table">
                <thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead>
                <tbody>
                    <tr><td><strong>${_escHtml(fee.feeName)}</strong></td><td>${_escHtml(fee.monthKey)}</td><td>Rs. ${Number(fee.amount).toLocaleString()}</td></tr>
                    ${descriptionRow}
                </tbody>
                <tfoot><tr class="voucher-total-row voucher-total-ontime"><td colspan="2"><i class="fas fa-wallet"></i> NET PAYABLE</td><td>Rs. ${Number(fee.amount).toLocaleString()}</td></tr></tfoot>
            </table>
            <div class="voucher-footer">
                <div class="voucher-note"><i class="fas fa-info-circle"></i> ${_escHtml(noteText)}</div>
                <div class="voucher-signature"><div class="sig-line"></div><span>Principal / Accounts</span></div>
            </div>
        </div>`;
    return `<div class="voucher-sheet" style="position:relative;">${copy(copyNames[1], 'school')}${copy(copyNames[0], 'student')}${paidStamp}</div>`;
}

function printCustomFeeVouchers(feeId) {
    const fee = getCustomFees().find(f => f.id === feeId);
    if (!fee) return;
    const byReg = new Map(_studentsCache.map(s => [String(s.regNo || s.id || ''), s]));
    const recordOf = new Map(fee.records.map(rec => [Object.assign({}, byReg.get(String(rec.studentId)), {
        regNo: rec.studentId, fullName: rec.studentName, studentClass: rec.studentClass
    }), rec]));
    const html = _sortForPrint([...recordOf.keys()]).map(s => _buildCustomFeeVoucherHTML(fee, recordOf.get(s))).join('<div style="page-break-after:always;"></div>');
    const printArea = document.getElementById('voucher-print-area');
    if (printArea) { printArea.innerHTML = html; printPrintArea('voucher', voucherPaperNow(preparePrintLayout())); }
}

/* ── Fee Defaulter Page ──────────────────────────────────── */
let _fdMonth = '', _fdSearch = '', _fdAllData = [];

function initFeeDefaulterPage() {
    _fdSearch = '';
    const searchEl = document.getElementById('fd-search');
    if (searchEl) searchEl.value = '';
    _populateFdMonthDropdown();
    _fdMonth = _monthKey();
    const monthSel = document.getElementById('fd-month-filter');
    if (monthSel) monthSel.value = _fdMonth;
    loadFeeDefaulters();
}

// BUGFIX — "doesn't renew when we move to next month": this built its list
// of selectable months from the raw calendar date (`new Date()`), same
// disconnect as the old _isMonthDue() above. If an admin had already
// clicked "Move to Next Month" ahead of the real calendar date, the
// dropdown's own "current month" entry still pointed at the OLD billing
// month, not the one actually active. Anchoring on _monthKey() (now the
// real fee-billing month, override included) means this list — and which
// entry represents "the current period" — moves in lockstep with the rest
// of Manage Finance the instant the billing month changes.
function _populateFdMonthDropdown() {
    const sel = document.getElementById('fd-month-filter');
    if (!sel) return;
    const opts = [];
    const sessionKeys = getSessionMonthKeysUpTo(_monthKey());
    if (sessionKeys) {
        sessionKeys.forEach(key => opts.push(`<option value="${SSX.esc(key)}">${feeMonthDisplayLabel(key)}</option>`));
    } else {
        const [curYear, curMonth] = _monthKey().split('-').map(Number);
        for (let i = 0; i < 12; i++) {
            const d = new Date(curYear, (curMonth - 1) - i, 1);
            const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
            const lbl = feeMonthDisplayLabel(key);
            opts.push(`<option value="${SSX.esc(key)}">${lbl}</option>`);
        }
    }
    sel.innerHTML = opts.join('');
}

async function loadFeeDefaulters() {
    const tbody = document.getElementById('fd-tbody');
    const countEl = document.getElementById('fd-count');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="11" class="empty-row"><i class="fas fa-spinner fa-spin"></i> Loading fee defaulters…</td></tr>`;
    if (countEl) countEl.textContent = '';

    const students = _getStudents();
    const monthKey = _fdMonth || _monthKey();

    if (!students.length) {
        tbody.innerHTML = `<tr><td colspan="11" class="empty-row">No students found. Add students from Admissions first.</td></tr>`;
        return;
    }

    // BUGFIX — "still on the 27-date logic": a selected month is only ever
    // NOT due when it's genuinely still in the future relative to the
    // active billing cycle (see _isMonthDue's own docs above) — which the
    // month dropdown never even offers (it only lists the last 12 months).
    // There is no more separate "wait until the 27th" gate blocking the
    // CURRENT billing month, so any real pending amount shows immediately.
    if (!_isMonthDue(monthKey)) {
        tbody.innerHTML = `<tr><td colspan="11" class="empty-row"><i class="fas fa-check-circle" style="color:#16a34a;"></i>&nbsp; This billing month hasn't started yet. No defaulters yet for this period.</td></tr>`;
        if (countEl) countEl.textContent = '0 defaulters found';
        _fdAllData = [];
        updateFdOverviewStats([]);
        return;
    }

    // One bulk status request for everyone, instead of one request per student.
    try { await refreshStudentFeeStatusCache(); } catch (e) { /* use local data */ }

    const defaulters = [];
    for (const s of students) {
        // BUGFIX — "student deleted from Manage Students still owes fees —
        // it should stay listed here with a Pay button until it's cleared":
        // this used to `continue` (skip entirely) the moment a student
        // wasn't on the active roster (isStudentBillable/_isBillable), so a
        // student who was dropped while they still owed money simply
        // vanished from Defaulters along with their unpaid balance — with
        // no way to ever collect or even see it again. Money already billed
        // doesn't stop being owed just because the roster status changed
        // (same reasoning as getAllStudentsForFinanceTotals() /
        // FinanceController's /status-all fix). A dropped/inactive student
        // is still blocked everywhere ACTIONABLE (a NEW voucher can't be
        // generated for them — see _hasAnyGeneratedVoucher below, which
        // only ever looks at vouchers that already exist), so this can't
        // resurrect billing for them — it only stops a real, already-billed
        // debt from being silently erased. They naturally drop off this
        // list themselves the moment their balance is actually paid off, via
        // the Pay button this page now has (see openFdPayModal below).
        //
        // FEATURE — pending fees must be tied to vouchers that have actually
        // been generated. A student with no generated voucher at all hasn't
        // been billed anything yet, so they don't belong on the Defaulters
        // list. See _hasAnyGeneratedVoucher() (backed by the DB-synced
        // getGeneratedVouchers() list, never localStorage).
        const studentIdForVoucherCheck = s.regNo || s.id;
        if (typeof _hasAnyGeneratedVoucher === 'function' && !_hasAnyGeneratedVoucher(studentIdForVoucherCheck)) continue;
        // FEATURE — a student can't owe fees for a month before they were
        // even admitted (e.g. a newly created school/newly admitted student
        // should never show months of back-dated dues that never existed).
        const admissionKey = _admissionMonthKey(s);
        if (admissionKey && monthKey < admissionKey) continue;

        // BUGFIX — "a dropped defaulter's old debt keeps compounding every
        // month forever": see _resolveFeeMonthPlan's own docs. When the
        // admin is viewing the live current month (the default tab) for a
        // student who isn't billable and wasn't billed THIS specific month,
        // this redirects to their own last real bill (whatever month that
        // was) instead of inventing a brand-new month's charge on top of
        // their frozen debt. `effectiveMonthKey` — not the raw selected
        // `monthKey` — is what actually gets stored on this row (needed so
        // the Pay button settles the RIGHT ledger entry) and shown in the
        // "Months Pending" / row context.
        const plan = _resolveFeeMonthPlan(s, monthKey);
        const effectiveMonthKey = plan.targetMonthKey || monthKey;

        let finance = null;
        try { if (typeof getFeeRowFinance === 'function') finance = await getFeeRowFinance(s, monthKey, true); } catch(e) {}
        if (!finance) {
            // Defensive fallback only — getFeeRowFinance() above already
            // implements this exact plan itself, so this only runs if it
            // threw. Mirrors the same live-vs-historical decision so the
            // two paths can never disagree with each other.
            if (!plan.useLive) {
                finance = (plan.targetMonthKey && _getHistoricalMonthFinance(s, plan.targetMonthKey)) || {
                    remainingBalance: 0, paidAmount: 0, paymentStatus: 'Paid',
                    studentName: s.fullName || s.name, guardianName: s.guardianName
                };
            } else {
                // BUGFIX — "late fee fine not working": payableNow (see
                // computeFeeBreakdown's isPastDue/payableNow BUGFIX), so a
                // student overdue past the grace period shows up here with
                // the fine actually included in what they owe.
                let feeTotal = 0, arrearsPortion = 0;
                try {
                    const fb = computeFeeBreakdown(s);
                    feeTotal = fb.payableNow;
                    // FEATURE — how much of `feeTotal` is carried-over arrears
                    // vs this month's own charges, straight from the same
                    // breakdown engine that built the total — see
                    // _splitFeeAndArrears below for how this gets used.
                    arrearsPortion = Number(fb.arrears) || 0;
                } catch(e) { feeTotal = Number(s.standardFee || 0); }
                const payments = (s.feePayments || []).filter(p => p.monthKey === effectiveMonthKey);
                const paidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
                const remaining = feeRemaining(feeTotal, paidAmount);
                finance = { remainingBalance: remaining, paidAmount, billed: feeTotal, arrearsDue: arrearsPortion, paymentStatus: remaining <= 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending'), studentName: s.fullName || s.name, guardianName: s.guardianName };
            }
        }
        // FEATURE — a currently-enrolled (billable) student's REGULAR bill
        // for the LIVE current month is paid through the normal Manage
        // Student Fees → Pay Bill flow, not from this page — that flow is
        // unaffected by anything below. This page's job for that one case
        // (billable AND it's the live current month) is narrower: surface
        // OLD, already-frozen, carried-over debt (arrears) that rolled
        // forward from a PAST month they never fully paid off. Being merely
        // late on THIS month's own bill does not make someone a "defaulter"
        // yet — that only happens the moment "Move to Next Month" freezes
        // today's unpaid balance into next month's Previous Arrears (see
        // computeOutstandingArrears/recordVoucherGeneration, which already
        // do exactly that, unchanged).
        //
        // BUGFIX — "switching the month dropdown shows a wrong/huge amount,
        // and real defaulters disappear": this used to gate the
        // arrears-only view on roster status alone (isBillableNow), for
        // EVERY month shown on this page — including a PAST month the
        // admin picked directly from the dropdown. But "pay it through
        // Manage Student Fees instead" is only actually true for the LIVE
        // current month — that page only ever shows today's bill, never an
        // old one. So a still-active student's genuinely unpaid OLD month
        // was being squeezed through the arrears-only lens too: if that old
        // month's own carried-in arrears happened to be small or zero (e.g.
        // it was an early month, or arrears had just been cleared), the
        // WHOLE unpaid bill for that month vanished from Pending — a real
        // default incorrectly "cleared" itself. And browsing a month where
        // arrears had compounded a lot showed only that raw compounded
        // figure with no accompanying context, reading as an oddly large
        // number for "one month". Fix: only apply the arrears-only,
        // pay-elsewhere view when BOTH conditions hold at once — billable
        // AND this is genuinely the live current month (plan.useLive, set
        // by _resolveFeeMonthPlan above). Any other month for ANY student —
        // active or dropped — has no other page left to pay it through, so
        // it shows the real, full remaining balance for that specific
        // month, exactly like a dropped student always has.
        const isBillableNow = _isBillable(s);
        const payableElsewhere = plan.useLive && isBillableNow;

        // FEATURE — arrears vs current-fee breakdown (see
        // _splitFeeAndArrears above). `billed` and `arrearsDue` come
        // straight from the same billed-total the rest of this row already
        // relies on; when a caller/branch didn't have them available,
        // `billed` safely defaults to the full billed amount and
        // `arrearsDue` to 0 (nothing to split — the whole amount is
        // treated as current-period charges, never invented).
        // On-the-spot discount counts as settled here, or a discounted bill stays a "defaulter".
        const collectedThisMonth = (Number(finance.paidAmount) || 0) + (Number(finance.spotDiscount) || 0);
        const fullBilled = finance.remainingBalance + collectedThisMonth;
        const billedTotal = Number(finance.billed) || fullBilled;
        const arrearsDue = Math.max(0, Math.min(billedTotal, Number(finance.arrearsDue) || 0));
        const split = _splitFeeAndArrears(billedTotal, arrearsDue, collectedThisMonth);

        // BUGFIX — "defaulter pending has to freeze until the next Move to
        // Next Month, not float with this month's own lateness": ONLY when
        // payableElsewhere is true (billable AND the live current month) is
        // this row narrowed down to ARREARS only (Pending=arrearsDue,
        // Collected=arrearsCollected, Remaining=arrearsRemaining — Remaining
        // is exactly Pending minus Collected, basic subtraction, nothing
        // else added in). Every other case (a dropped student, or ANY
        // student's genuinely past month) shows the full pending/paid/
        // remaining figures, since there is no other page where that
        // specific bill can be paid.
        const pendingTotal = payableElsewhere ? split.arrearsDue : fullBilled;
        const paidAmount = payableElsewhere ? split.arrearsCollected : collectedThisMonth;
        const remainingBalance = payableElsewhere ? feeRemaining(split.arrearsRemaining, 0) : finance.remainingBalance;
        const paymentStatus = remainingBalance <= 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Pending');

        // A row only belongs on THIS list while it still owes money under
        // whichever definition applies to it above — matching the
        // Pending/Remaining definitions chosen just above for each case.
        const stillOwesAsDefaulter = remainingBalance > 0;

        if (stillOwesAsDefaulter) {
            const pendingMonths = _computePendingMonths(s);
            defaulters.push({
                studentId: s.regNo || s.id || '',
                studentName: finance.studentName || s.fullName || 'Unnamed',
                studentClass: s.studentClass || '-', section: s.section || '',
                guardianName: finance.guardianName || s.guardianName || '-',
                // The exact ledger month this row's balance belongs to — the
                // Pay button (openFdPayModal, dropped students only) needs
                // this to settle the right month's bill. This is the
                // RESOLVED month (see _resolveFeeMonthPlan above) — a
                // dropped student's own last real bill, which can be an
                // earlier month than the one currently selected in the
                // dropdown.
                monthKey: effectiveMonthKey,
                // Surfaced so a dropped/inactive student who still owes
                // money is visibly flagged as such, rather than looking like
                // any other active student on the list. This is roster
                // status only (for the badge) — it does NOT by itself
                // decide the Pay button; see payableElsewhere below for that.
                isBillableNow,
                // Gates the Pay button (see _renderDefaultersTable): shown
                // whenever this is false — i.e. for a dropped student, OR
                // for a still-active student's genuinely PAST month, since
                // neither has any other page where this specific bill can
                // be paid. Only false — meaning "yes, pay this elsewhere,
                // no button needed here" — for a billable student's live
                // current-month row.
                payableElsewhere,
                rosterStatus: typeof studentStatusLabel === 'function' ? studentStatusLabel(s) : 'Active',
                remainingBalance, paymentStatus,
                paidAmount,
                pendingTotal,
                // Real, computed arrears breakdown — no fixed/example
                // amounts. Kept regardless of isBillableNow so the Arrears
                // column always has real numbers to show.
                arrearsDue: split.arrearsDue,
                arrearsCollected: split.arrearsCollected,
                arrearsRemaining: split.arrearsRemaining,
                currentFeeDue: split.currentDue,
                currentFeeCollected: split.currentCollected,
                currentFeeRemaining: split.currentRemaining,
                pendingMonthsList: pendingMonths, pendingMonthsCount: pendingMonths.length
            });
        }
    }
    defaulters.sort((a, b) => b.remainingBalance - a.remainingBalance);
    _fdAllData = defaulters;
    _renderDefaultersTable(defaulters);
}

function _computePendingMonths(student) {
    const pending = [];
    const admissionKey = _admissionMonthKey(student);
    const currentFeeMonthKey = getCurrentFeeMonthKey();
    // BUGFIX — "doesn't renew when we move to next month": this used to
    // scan the 6 months back from the raw calendar date. If an admin had
    // already clicked "Move to Next Month" ahead of the real calendar date,
    // the active billing month (currentFeeMonthKey) could fall outside this
    // calendar-anchored window entirely, so the one month that's actually
    // live never got checked as "the current month" branch below. Anchor
    // the scan on the billing month itself so it always includes it.
    const [curYear, curMonth] = currentFeeMonthKey.split('-').map(Number);
    for (let i = 0; i < 6; i++) {
        const d = new Date(curYear, (curMonth - 1) - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
        // FEATURE — never count a month before the student was admitted
        // (fixes new schools/students showing months of fake back-dated
        // pending fees). Months after the active billing month are skipped by
        // _isMonthDue() below; there is no day-of-month gate.
        if (admissionKey && key < admissionKey) continue;
        if (!_isMonthDue(key)) continue;
        const lbl = feeMonthDisplayLabel(key, 'en-US', 'short');

        // BUGFIX — "arrears of past months not working properly" / "a
        // dropped defaulter's old debt keeps compounding every month
        // forever": this used to call computeFeeBreakdown(student) for the
        // live current month unconditionally — always returning the SAME
        // fresh current-month total (it has no month parameter) regardless
        // of whether this specific student is actually still being billed
        // this month. Route through the same live-vs-historical decision
        // getFeeRowFinance()/_resolveFeeMonthPlan() use, so a dropped
        // student's last real bill (frozen) is checked here too instead of
        // a brand-new invented month's charge.
        let remaining;
        const plan = _resolveFeeMonthPlan(student, key);
        if (plan.useLive) {
            const payments = (student.feePayments || []).filter(p => p.monthKey === key);
            const paidAmount = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
            // BUGFIX — "late fee fine not working": payableNow, not
            // voucherTotal — see computeFeeBreakdown's isPastDue/payableNow
            // BUGFIX.
            let feeTotal = 0;
            try { feeTotal = computeFeeBreakdown(student).payableNow; } catch(e) { feeTotal = Number(student.standardFee || 0); }
            remaining = Math.max(0, feeTotal - paidAmount);
        } else {
            const hist = plan.targetMonthKey ? _getHistoricalMonthFinance(student, plan.targetMonthKey) : null;
            remaining = hist ? hist.remainingBalance : 0; // no voucher generated that month = nothing billed
        }
        if (remaining > 0) pending.push(lbl);
    }
    return pending;
}

/**
 * Paints the overview stat row at the top of the Fee Defaulters page.
 * Runs on whatever list is currently being shown (all defaulters, or a
 * filtered/searched subset), so the totals always match what's on screen.
 *
 * These three cards just sum whatever loadFeeDefaulters() already put on
 * each row — d.pendingTotal / d.paidAmount / d.remainingBalance — so they
 * automatically stay linked, per the same equation as every individual row:
 *   Pending Fees (d.pendingTotal) − Total Collected (d.paidAmount)
 *     = Total Remaining (d.remainingBalance)
 *
 * BUGFIX — "defaulter pending has to freeze until Move to Next Month, not
 * float with this month's own lateness, and only a dropped student gets a
 * Pay button here": what those three fields actually MEAN per row now
 * depends on whether that student is still on the active roster (see
 * loadFeeDefaulters' isBillableNow branch) — for a billable student they're
 * the ARREARS split only (split.arrearsDue/arrearsCollected/arrearsRemaining
 * — old, already-frozen carried-over debt; this month's own bill is paid
 * through Manage Student Fees, not this page, and doesn't count as
 * "defaulter" money until it's rolled into arrears by Move to Next Month);
 * for a dropped student — who has no other page left to pay through — it's
 * still the full billed/paid/remaining amount, exactly as before. Either
 * way, this function itself never needs to know which case it's looking
 * at: it just sums whatever's already on each row, and the equation above
 * always holds.
 */
function updateFdOverviewStats(defaulters) {
    const afterEl = document.getElementById('fd-overview-after1month');
    const colEl = document.getElementById('fd-overview-collected');
    const penEl = document.getElementById('fd-overview-pending');
    if (!afterEl || !colEl || !penEl) return;

    const list = Array.isArray(defaulters) ? defaulters : [];
    const totalPending = list.reduce((sum, d) => sum + (Number(d.pendingTotal) || 0), 0);
    const totalRemaining = list.reduce((sum, d) => sum + (Number(d.remainingBalance) || 0), 0);
    const totalCollected = list.reduce((sum, d) => sum + (Number(d.paidAmount) || 0), 0);

    afterEl.textContent = _fmtStatMoney(totalPending); afterEl.title = `Rs. ${totalPending.toLocaleString()}`;
    colEl.textContent = _fmtStatMoney(totalCollected); colEl.title = `Rs. ${totalCollected.toLocaleString()}`;
    penEl.textContent = _fmtStatMoney(totalRemaining); penEl.title = `Rs. ${totalRemaining.toLocaleString()}`;
}

function _renderDefaultersTable(defaulters) {
    updateFdOverviewStats(defaulters);

    const tbody = document.getElementById('fd-tbody');
    const countEl = document.getElementById('fd-count');
    if (!tbody) return;
    if (countEl) countEl.textContent = `${defaulters.length} defaulter${defaulters.length !== 1 ? 's' : ''} found`;
    if (!defaulters.length) {
        tbody.innerHTML = `<tr><td colspan="11" class="empty-row"><i class="fas fa-check-circle" style="color:#16a34a;"></i>&nbsp; No fee defaulters found for this period. All caught up!</td></tr>`;
        return;
    }
    // FEATURE — "Pending / Collected / Remaining" now render as three
    // distinct columns instead of one "Amount Pending" figure, so it's
    // explicit that Remaining = Pending − Collected for the period, and
    // that whatever's left in Remaining is what carries forward as next
    // month's Pending automatically (arrears roll-over — see the BUGFIX
    // note above loadFeeDefaulters' pendingTotal calc).
    tbody.innerHTML = defaulters.map(d => {
        const cls = d.studentClass + (d.section ? ' – ' + d.section : '');
        // FEATURE — a dropped/inactive student who still shows up here
        // (see the BUGFIX note above loadFeeDefaulters' student loop) is
        // now visibly flagged, so it's obvious at a glance why someone no
        // longer in Manage Students is still on this list.
        const rosterBadge = !d.isBillableNow
            ? `<span class="fee-status-badge fee-overdue" style="margin-left:6px;" title="No longer on the active roster">${_escHtml(d.rosterStatus)}</span>`
            : '';
        const monthsTitle = d.pendingMonthsList.join(', ') || 'Current month';
        const monthsHtml = d.pendingMonthsCount > 0
            ? `<div class="fd-months-badge" title="${_escHtml(monthsTitle)}"><i class="fas fa-calendar-times" style="color:#dc2626;"></i> <strong>${d.pendingMonthsCount}</strong> month${d.pendingMonthsCount !== 1 ? 's' : ''}<span class="fd-months-list">${d.pendingMonthsList.slice(0,3).map(_escHtml).join(', ')}${d.pendingMonthsCount > 3 ? '…' : ''}</span></div>`
            : `<span style="color:var(--text-secondary);">—</span>`;

        // FEATURE — Arrears column: shows the real, computed carried-over
        // balance for this student (never a fixed/example amount) as
        // "collected / owed", plus what's still remaining — so it's clear
        // at a glance how much of an old debt has actually been chipped
        // away at versus what's left to roll into next month's voucher.
        const arrearsHtml = d.arrearsDue > 0
            ? `<div class="fd-arrears-cell" title="Rs. ${d.arrearsCollected.toLocaleString()} collected of Rs. ${d.arrearsDue.toLocaleString()} owed">
                   <strong style="color:#f59e0b;">${_fmtStatMoney(d.arrearsRemaining)}</strong>
                   <span class="fd-arrears-sub">of ${_fmtStatMoney(d.arrearsDue)} owed &bull; ${_fmtStatMoney(d.arrearsCollected)} collected</span>
               </div>`
            : `<span style="color:var(--text-secondary);">—</span>`;

        // BUGFIX — "don't add a Pay button for a currently-enrolled
        // student — that's what Manage Student Fees → Pay Bill is for":
        // that's only true for a billable student's row that is ALSO the
        // live current month (payableElsewhere — see loadFeeDefaulters).
        // A dropped student, OR a still-active student's genuinely PAST
        // month, has no such other page to pay through — either way, this
        // is the only place that balance can be settled, so it gets the Pay
        // button. A live-current-month billable row clears itself
        // automatically the moment its arrears reach 0 — either because
        // 100% was paid, or because any amount paid beyond this month's own
        // tuition/current-fee due was applied to arrears first (see
        // _splitFeeAndArrears's allocation rule) — no button needed there.
        const actionCell = d.payableElsewhere
            ? `<span style="color:var(--text-secondary);font-size:0.78rem;" title="Pay this from Manage Student Fees — this page only accepts direct payment for a dropped/inactive student, or a past month's bill.">Pay via Manage Fees</span>`
            : `<button type="button" class="btn-tiny btn-add-fees"
                    onclick="openFdPayModal('${_escAttr(d.studentId)}', '${_escAttr(d.studentName)}', '${_escAttr(d.monthKey)}', ${Number(d.remainingBalance) || 0})">
                    <i class="fas fa-money-bill-wave"></i> Pay
                </button>`;

        return `<tr>
            <td><span class="hrk-id-badge">${_escHtml(d.studentId)}</span></td>
            <td><strong>${_escHtml(d.studentName)}</strong>${rosterBadge}</td>
            <td><span class="class-chip" style="background:rgba(139,92,246,0.1);color:#8b5cf6;">${_escHtml(cls)}</span></td>
            <td>${_escHtml(d.guardianName)}</td>
            <td><strong title="Rs. ${d.pendingTotal.toLocaleString()}">${_fmtStatMoney(d.pendingTotal)}</strong></td>
            <td><strong style="color:#16a34a;" title="Rs. ${d.paidAmount.toLocaleString()}">${_fmtStatMoney(d.paidAmount)}</strong></td>
            <td><strong style="color:#dc2626;font-size:1.05rem;" title="Rs. ${d.remainingBalance.toLocaleString()}">${_fmtStatMoney(d.remainingBalance)}</strong></td>
            <td>${arrearsHtml}</td>
            <td>${monthsHtml}</td>
            <td><span class="fee-status-badge ${d.paymentStatus === 'Partial' ? 'fee-pending' : 'fee-overdue'}">${_escHtml(d.paymentStatus)}</span></td>
            <td>${actionCell}</td>
        </tr>`;
    }).join('');
}

function filterFdTable() {
    _fdSearch = ((document.getElementById('fd-search') || {}).value || '').trim().toLowerCase();
    const filtered = _fdSearch
        ? _fdAllData.filter(d => (d.studentName || '').toLowerCase().includes(_fdSearch) || (d.studentId || '').toLowerCase().includes(_fdSearch) || (d.studentClass || '').toLowerCase().includes(_fdSearch) || (d.guardianName || '').toLowerCase().includes(_fdSearch))
        : _fdAllData;
    _renderDefaultersTable(filtered);
}

function onFdMonthChange() {
    _fdMonth = (document.getElementById('fd-month-filter') || {}).value || _monthKey();
    loadFeeDefaulters();
}

/* ── Fee Defaulters: Pay directly from this page ────────────
 * FEATURE — "any student with pending fees shows here with a Pay button —
 * including one deleted from Manage Students — and paying clears them."
 *
 * Deliberately does NOT reuse openAddFeesModal()/renderAddFeesModal(): that
 * flow is hardwired to computeFeeBreakdown()/getCurrentFeeMonthKey() (the
 * LIVE current billing month only) and looks the student up via
 * getRealStudents() (active roster only) — so it can neither settle an
 * older month's voucher (Defaulters can show any of the last 12 months) nor
 * find a student who has since been dropped, both of which this page must
 * support. This uses the same underlying write path instead (POST /pay +
 * a matching student.feePayments entry — see saveSimpleStudentFeePayment's
 * own BUGFIX notes on why both are needed), so a payment made here is just
 * as real/authoritative as one made from the regular Pay Bill flow, for
 * any student and any month.
 */
let _fdPayContext = null;

function _ensureFdPayModal() {
    if (document.getElementById('fd-pay-modal')) return;
    const wrap = document.createElement('div');
    wrap.id = 'fd-pay-modal';
    wrap.style.cssText = 'display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.45);align-items:center;justify-content:center;';
    wrap.innerHTML = `
        <div style="background:var(--card-bg,#fff);border-radius:12px;padding:24px;width:360px;max-width:92vw;box-shadow:0 20px 60px rgba(0,0,0,0.3);">
            <h3 style="margin:0 0 4px;font-size:1.05rem;">Pay Pending Fee</h3>
            <div id="fd-pay-student-line" style="color:var(--text-secondary);font-size:0.85rem;margin-bottom:14px;"></div>
            <label style="font-size:0.8rem;color:var(--text-secondary);">Amount (Rs.)</label>
            <input type="number" id="fd-pay-amount" min="0" step="1"
                style="width:100%;box-sizing:border-box;padding:8px 10px;margin:6px 0 16px;border:1px solid var(--border-color,#ddd);border-radius:8px;font-size:1rem;">
            <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button type="button" class="btn-tiny" onclick="closeFdPayModal()" style="background:transparent;border:1px solid var(--border-color,#ddd);">Cancel</button>
                <button type="button" class="btn-tiny btn-add-fees" onclick="submitFdPayment()">Confirm Payment</button>
            </div>
        </div>`;
    document.body.appendChild(wrap);
    // Click on the dark backdrop (not the card itself) also closes it.
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeFdPayModal(); });
}

function openFdPayModal(studentId, studentName, monthKey, remainingBalance) {
    _ensureFdPayModal();
    const balance = Math.max(0, Number(remainingBalance) || 0);
    _fdPayContext = { studentId, studentName, monthKey, remainingBalance: balance };

    const line = document.getElementById('fd-pay-student-line');
    if (line) line.textContent = `${studentName} — Rs. ${balance.toLocaleString()} pending for ${monthKey}`;

    const amountInput = document.getElementById('fd-pay-amount');
    if (amountInput) { amountInput.value = balance || ''; amountInput.max = String(balance || ''); }

    document.getElementById('fd-pay-modal').style.display = 'flex';
    if (amountInput) amountInput.focus();
}

function closeFdPayModal() {
    const modal = document.getElementById('fd-pay-modal');
    if (modal) modal.style.display = 'none';
    _fdPayContext = null;
}

async function submitFdPayment() {
    if (!_fdPayContext) return;
    const { studentId, studentName, monthKey, remainingBalance } = _fdPayContext;
    const amountInput = document.getElementById('fd-pay-amount');
    const typed = Math.max(0, parseFloat(amountInput ? amountInput.value : 0) || 0);

    if (typed <= 0) { _toast('Enter a payment amount.', 'error'); return; }
    // Never record more against this specific bill than it actually needed
    // (a slightly-over typed amount, e.g. rounding to a note denomination,
    // still only clears exactly what was owed) — matches Pay Bill's own
    // remaining-balance clamp.
    const amountToApply = remainingBalance > 0 ? Math.min(typed, remainingBalance) : typed;

    // Look up the student in the FULL roster cache (not getRealStudents(),
    // which excludes dropped/inactive students) — this page must be able to
    // settle a defaulter's balance even after they've been deleted from
    // Manage Students.
    const student = findStudentExact(_studentsCache, studentId, studentName)
        || _studentsCache.find(s => String(s.regNo || s.id) === String(studentId));
    if (!student) { _toast('Student record not found.', 'error'); return; }

    // Best-effort backend sync, same pattern as saveSimpleStudentFeePayment.
    // Not required for THIS page to update correctly — loadFeeDefaulters'
    // remaining-balance math (current month via computeFeeBreakdown, past
    // months via _getHistoricalMonthFinance) reads student.feePayments
    // directly, so the local write below is what actually clears this row.
    let saved = null;
    try {
        saved = await apiRequest("/pay", "POST", { regNo: studentId, monthKey, amount: amountToApply, discount: 0 });
    } catch (e) { /* local save below still clears it from this list */ }

    if (!Array.isArray(student.feePayments)) student.feePayments = [];
    student.feePayments.push({
        amount: amountToApply,
        monthKey,
        monthLabel: monthKey,
        feeType: 'Defaulter Payment',
        method: 'cash',
        date: new Date().toISOString(),
        notes: 'Recorded from Fee Defaulters page'
    });
    saveStudentsCache([student]);

    _toast(`Rs. ${amountToApply.toLocaleString()} recorded for ${studentName}.`, 'success');
    closeFdPayModal();
    loadFeeDefaulters();
    openFeeReceiptAfterPayment({
        items: [{ student, paid: amountToApply, discount: 0, ledger: saved }],
        monthKey, method: 'cash', notes: '', advance: 0, dateIso: _todayIsoDate()
    });
}

window.openFdPayModal = openFdPayModal;
window.closeFdPayModal = closeFdPayModal;
window.submitFdPayment = submitFdPayment;

/* ============================================================
   CUSTOM FEE WORKSPACE — Split-panel layout functions
   ============================================================ */

let _cfCurrentFeeId = null;

/**
 * Called whenever page-custom-fee is shown.
 * Populates the class filter dropdown and renders the records list.
 */
function initCfWorkspace() {
    // Populate class filter in left panel
    const filterSel = document.getElementById('cf-panel-filter');
    if (filterSel) {
        const classes = _getClasses();
        filterSel.innerHTML = '<option value="">All Classes</option>' +
            classes.map(c => `<option value="${_escHtml(c.name)}">${_escHtml(c.name)}</option>`).join('');
    }
    // Render records list (left panel)
    renderCfRecordsList();
    // Show create form (right panel default)
    showCfCreateForm();
    // Init the create form fields
    initCustomFeeGeneratePage();
}

/**
 * Renders the list of fee name cards in the left panel,
 * filtered by class dropdown and search input.
 */
/**
 * Paints the overview stat row at the top of the Custom Fee page — totals
 * across EVERY custom fee record (not month-scoped, since custom fees are
 * one-off charges that can be generated any time). Called whenever the
 * records list re-renders, so it stays in sync with new fees, deletions,
 * and payments recorded from the detail view.
 */
function updateCfOverviewStats() {
    const genEl = document.getElementById('cf-overview-generated');
    const colEl = document.getElementById('cf-overview-collected');
    const penEl = document.getElementById('cf-overview-pending');
    if (!genEl || !colEl || !penEl) return;

    const allFees = getCustomFees();
    let totalGenerated = 0, totalCollected = 0;
    allFees.forEach(fee => {
        const records = fee.records || [];
        const amount = Number(fee.amount) || 0;
        const paidCount = records.filter(r => r.paid).length;
        totalGenerated += records.length * amount;
        totalCollected += paidCount * amount;
    });
    const totalPending = Math.max(0, totalGenerated - totalCollected);

    genEl.textContent = _fmtStatMoney(totalGenerated); genEl.title = `Rs. ${totalGenerated.toLocaleString()}`;
    colEl.textContent = _fmtStatMoney(totalCollected); colEl.title = `Rs. ${totalCollected.toLocaleString()}`;
    penEl.textContent = _fmtStatMoney(totalPending); penEl.title = `Rs. ${totalPending.toLocaleString()}`;
}

function renderCfRecordsList() {
    updateCfOverviewStats();

    const container = document.getElementById('cf-records-list');
    if (!container) return;

    const allFees = getCustomFees();
    const classFilter = ((document.getElementById('cf-panel-filter') || {}).value || '').trim();
    const searchQ = ((document.getElementById('cf-panel-search-input') || {}).value || '').trim().toLowerCase();

    let filtered = allFees;

    if (classFilter) {
        filtered = filtered.filter(fee =>
            (fee.records || []).some(r => r.studentClass === classFilter)
        );
    }
    if (searchQ) {
        filtered = filtered.filter(fee =>
            (fee.feeName || '').toLowerCase().includes(searchQ)
        );
    }

    if (!filtered.length) {
        container.innerHTML = `<div class="cf-records-empty">
            <i class="fas fa-inbox"></i>
            <p>${allFees.length ? 'No records match the filter' : 'No custom fees yet'}</p>
        </div>`;
        return;
    }

    container.innerHTML = filtered.map(fee => {
        const paidCount = (fee.records || []).filter(r => r.paid).length;
        const total = (fee.records || []).length;
        const pending = total - paidCount;
        const genDate = fee.generatedAt
            ? new Date(fee.generatedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : '—';
        const isActive = fee.id === _cfCurrentFeeId;
        return `<div class="cf-record-item${isActive ? ' active' : ''}" onclick="showCfDetail('${_escAttr(fee.id)}')">
            <div class="cf-record-name"><i class="fas fa-tag"></i> ${_escHtml(fee.feeName)}</div>
            <div class="cf-record-meta">Rs. ${Number(fee.amount).toLocaleString()} &bull; ${_escHtml(genDate)}</div>
            <div class="cf-record-badges">
                <span class="cf-badge cf-badge-paid"><i class="fas fa-check"></i> ${paidCount} paid</span>
                <span class="cf-badge cf-badge-pending">${pending} pending</span>
            </div>
        </div>`;
    }).join('');
}

/**
 * Shows the detail view for a specific fee record.
 */
function showCfDetail(feeId) {
    _cfCurrentFeeId = feeId;
    const fee = getCustomFees().find(f => f.id === feeId);
    if (!fee) return;

    // Re-render list to highlight active item
    renderCfRecordsList();

    // Switch right panel to detail view
    const createView = document.getElementById('cf-create-form-view');
    const detailView = document.getElementById('cf-detail-view');
    if (createView) createView.style.display = 'none';
    if (detailView) detailView.style.display = 'block';

    // Header
    const nameEl = document.getElementById('cf-detail-name');
    const metaEl = document.getElementById('cf-detail-meta');
    if (nameEl) nameEl.textContent = fee.feeName;
    if (metaEl) {
        const genDate = fee.generatedAt
            ? new Date(fee.generatedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : '—';
        const duePart = fee.dueDate
            ? ` · Due: ${new Date(fee.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`
            : '';
        metaEl.textContent = `Generated: ${genDate} · Month: ${fee.monthKey} · Rs. ${Number(fee.amount).toLocaleString()} / student${duePart}`;
    }

    // Wire buttons
    const printBtn = document.getElementById('cf-detail-print-btn');
    const deleteBtn = document.getElementById('cf-detail-delete-btn');
    if (printBtn) printBtn.onclick = () => printCustomFeeVouchers(feeId);
    if (deleteBtn) deleteBtn.onclick = () => deleteCustomFeeFromWorkspace(feeId);

    // Reset search/filter fields in detail view
    const searchEl = document.getElementById('cf-detail-search');
    const statusEl = document.getElementById('cf-detail-status-filter');
    if (searchEl) searchEl.value = '';
    if (statusEl) statusEl.value = '';

    // Render stats + table
    _renderCfDetailFull(fee);
}

/**
 * Renders the stats bar and student table inside the detail view.
 * Applies search and status filters.
 */
function _renderCfDetailFull(fee) {
    const records = fee.records || [];
    const searchQ = ((document.getElementById('cf-detail-search') || {}).value || '').trim().toLowerCase();
    const statusFilter = ((document.getElementById('cf-detail-status-filter') || {}).value || '').trim();

    // Stats (computed on all records, not filtered)
    const paidCount = records.filter(r => r.paid).length;
    const totalStudents = records.length;
    const totalCollect = totalStudents * Number(fee.amount);
    const collected = paidCount * Number(fee.amount);
    const remaining = totalCollect - collected;

    const totalEl = document.getElementById('cf-stat-total');
    const collectedEl = document.getElementById('cf-stat-collected');
    const remainingEl = document.getElementById('cf-stat-remaining');
    if (totalEl) { totalEl.textContent = _fmtStatMoney(totalCollect); totalEl.title = `Rs. ${totalCollect.toLocaleString()}`; }
    if (collectedEl) { collectedEl.textContent = _fmtStatMoney(collected); collectedEl.title = `Rs. ${collected.toLocaleString()}`; }
    if (remainingEl) { remainingEl.textContent = _fmtStatMoney(remaining); remainingEl.title = `Rs. ${remaining.toLocaleString()}`; }

    // Apply filters to table records
    let filtered = records;
    if (searchQ) {
        filtered = filtered.filter(r =>
            (r.studentName || '').toLowerCase().includes(searchQ) ||
            (r.studentId || '').toLowerCase().includes(searchQ)
        );
    }
    if (statusFilter === 'paid') filtered = filtered.filter(r => r.paid);
    if (statusFilter === 'pending') filtered = filtered.filter(r => !r.paid);

    const tbody = document.getElementById('cf-detail-tbody');
    if (!tbody) return;

    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-row">No records match your filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(r => `
        <tr>
            <td><span class="hrk-id-badge">${_escHtml(r.studentId)}</span></td>
            <td><strong>${_escHtml(r.studentName)}</strong></td>
            <td>${_escHtml(r.studentClass)}${r.section && r.section !== '-' ? ' – ' + _escHtml(r.section) : ''}</td>
            <td>${_escHtml(r.guardianName || '-')}</td>
            <td><strong>Rs. ${Number(fee.amount).toLocaleString()}</strong></td>
            <td><span class="fee-status-badge ${r.paid ? 'fee-paid' : 'fee-overdue'}">${r.paid ? 'Paid' : 'Pending'}</span></td>
            <td class="fee-actions-cell">
                <button class="btn-tiny" onclick="viewCustomFeeVoucher('${_escAttr(fee.id)}','${_escAttr(r.studentId)}')">
                    <i class="fas fa-eye"></i> Voucher
                </button>
                ${!r.paid ? `<button class="btn-tiny btn-add-fees" onclick="markCustomFeePaidWs('${_escAttr(fee.id)}','${_escAttr(r.studentId)}')">
                    <i class="fas fa-check"></i> Paid
                </button>` : ''}
            </td>
        </tr>`).join('');
}

/** Called when search/status filter changes inside the detail view. */
function filterCfDetailTable() {
    const fee = getCustomFees().find(f => f.id === _cfCurrentFeeId);
    if (fee) _renderCfDetailFull(fee);
}

/** Switches the right panel back to the create form. */
function showCfCreateForm() {
    _cfCurrentFeeId = null;
    const createView = document.getElementById('cf-create-form-view');
    const detailView = document.getElementById('cf-detail-view');
    if (createView) createView.style.display = 'block';
    if (detailView) detailView.style.display = 'none';
    renderCfRecordsList(); // Remove active highlight
}

/**
 * Mark a custom fee record as paid (workspace version — refreshes detail view after).
 */
function markCustomFeePaidWs(feeId, studentId) {
    markCustomFeePaid(feeId, studentId);
    const fee = getCustomFees().find(f => f.id === feeId);
    if (fee) _renderCfDetailFull(fee);
    renderCfRecordsList();
}

/**
 * Delete a custom fee record from the workspace panel (with confirmation).
 */
async function deleteCustomFeeFromWorkspace(feeId) {
    const deleteFeeWsConfirmed = await ssConfirm(
        'Delete this custom fee record? This cannot be undone.',
        { title: 'Delete Fee Record', confirmLabel: 'Delete' }
    );
    if (!deleteFeeWsConfirmed) return;
    saveCustomFees(getCustomFees().filter(f => f.id !== feeId));
    _toast('Custom fee record deleted.', 'success');
    showCfCreateForm();
    renderCfRecordsList();
}

/* ============================================
   SALARY RECORDS PAGE
   ============================================ */
let _salaryRecordsOrigin = 'page-salary-teaching';
let _salaryRecordsTab = 'Teaching';

/**
 * Navigate to salary records from the salary page "Salary Records" button.
 * category: 'Teaching' | 'Non-Teaching'
 */
function showSalaryRecords(category) {
    _salaryRecordsTab = category || 'Teaching';
    _salaryRecordsOrigin = category === 'Teaching' ? 'page-salary-teaching' : 'page-salary-non-teaching';

    // Update the back button destination
    const backBtn = document.getElementById('salary-records-back-btn');
    if (backBtn) backBtn.setAttribute('onclick', `showPage('${_salaryRecordsOrigin}')`);

    showPage('page-salary-records');
}

function initSalaryRecordsPage() {
    // Populate the month filter select with available months
    _populateSalaryRecordsMonthFilter();
    // Clear search input
    const searchInput = document.getElementById('sr-search-input');
    if (searchInput) searchInput.value = '';
    // Reset status filter
    const statusFilter = document.getElementById('sr-status-filter');
    if (statusFilter) statusFilter.value = '';
    // Set the correct tab/category active
    setSalaryRecordsTab(_salaryRecordsTab || 'Teaching');
    // Update back button
    const backBtn = document.getElementById('salary-records-back-btn');
    if (backBtn) backBtn.setAttribute('onclick', `showPage('${_salaryRecordsOrigin}')`);
}

function _populateSalaryRecordsMonthFilter() {
    const sel = document.getElementById('sr-month-select');
    if (!sel) return;

    const currentMk = getCurrentMonthKey();
    const [currentYear] = currentMk.split('-').map(Number);

    // Keep one complete calendar year in the filter: January through
    // December. The previous rolling-window implementation could start in
    // the middle of a year (for example, August 2025 through July 2026),
    // which made it difficult to review a staff member's records month by
    // month within the same year.
    let months = Array.from({ length: 12 }, (_, index) =>
        `${currentYear}-${String(index + 1).padStart(2, '0')}`
    );
    // With a current session set, the filter lists the session's own months
    // (oldest first), which may cross a calendar-year boundary.
    const sessionRange = getCurrentSessionRange();
    if (sessionRange) {
        const from = _sessionMonthIndex(sessionRange.start), to = _sessionMonthIndex(sessionRange.end);
        if (from !== null && to !== null) {
            months = [];
            for (let i = from; i <= to; i++) months.push(_sessionKeyFromIndex(i));
        }
    }

    sel.innerHTML = months.map(mk => {
        const [y, m] = mk.split('-');
        const label = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        return `<option value="${mk}">${label}</option>`;
    }).join('');

    // Default to the current month; if it is outside the session, the
    // nearest session edge (session over -> last month, not started -> first).
    if (months.includes(currentMk)) sel.value = currentMk;
    else sel.value = currentMk > months[months.length - 1] ? months[months.length - 1] : months[0];
}

function setSalaryRecordsTab(category) {
    _salaryRecordsTab = category;
    // Update the category badge label
    const labelEl = document.getElementById('sr-category-label-text');
    const badgeEl = document.getElementById('sr-category-badge');
    const isTeaching = category === 'Teaching';
    if (labelEl) labelEl.textContent = isTeaching ? 'Teaching Staff' : 'Non-Teaching Staff';
    if (badgeEl) {
        const icon = badgeEl.querySelector('i');
        if (icon) icon.className = isTeaching ? 'fas fa-chalkboard-teacher' : 'fas fa-hard-hat';
    }
    renderSalaryRecordsTable();
}

function onSalaryRecordsMonthChange() {
    filterSalaryRecordsTable();
}

function filterSalaryRecordsTable() {
    renderSalaryRecordsTable();
}

function renderSalaryRecordsTable() {
    const tbody = document.getElementById('salary-records-tbody');
    if (!tbody) return;

    const category = _salaryRecordsTab || 'Teaching';
    const sel = document.getElementById('sr-month-select');
    const monthKey = sel ? sel.value : getCurrentMonthKey();

    const searchInput = document.getElementById('sr-search-input');
    const q = ((searchInput && searchInput.value) || '').trim().toLowerCase();

    const statusFilter = document.getElementById('sr-status-filter');
    const statusVal = (statusFilter && statusFilter.value) || '';

    const isCurrentMonth = monthKey === getCurrentMonthKey();
    const staff = getStaffCache(category)
        .filter(s => isStaffActiveForSalaryMonth(s, monthKey))
        .map(s => ({ staff: s, entry: getSalaryRecordForStaffMonth(s.id, monthKey) }))
        // Historical salary records are an archive, not a roster preview.
        // Do not show staff with the "No record" state for a past month.
        // The current month still shows all active staff so payroll can be
        // processed and those without a payment remain visibly Pending.
        .filter(({ entry }) => isCurrentMonth || !!entry);

    let rows = staff;

    // Apply search filter
    if (q) {
        rows = rows.filter(({ staff: s }) =>
            (s.name || '').toLowerCase().includes(q) ||
            String(s.id || '').toLowerCase().includes(q) ||
            (s.subjects || s.job || s.role || '').toLowerCase().includes(q)
        );
    }

    // Apply status filter — "Paid" means the SALARY record's own
    // paymentStatus is actually "Paid" (Pending Amount caught up to Total
    // Due), not merely that a record exists — a Partial record still
    // belongs in "Pending".
    if (statusVal) {
        rows = rows.filter(({ entry }) => {
            const isFullyPaid = !!entry && String(entry.paymentStatus || '').toLowerCase() === 'paid';
            return statusVal === 'paid'
                ? isFullyPaid
                : !isFullyPaid && (monthKey === getCurrentMonthKey() || !!entry);
        });
    }

    if (rows.length === 0) {
        const emptyMsg = q || statusVal
            ? 'No records match your search / filter.'
            : `No ${category.toLowerCase()} staff found.`;
        tbody.innerHTML = `<tr><td colspan="12" class="empty-row">${emptyMsg}</td></tr>`;
        return;
    }

    const [y, m] = monthKey.split('-');
    const monthLabel = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    tbody.innerHTML = rows.map(({ staff: s, entry }) => {
        const role = category === 'Teaching' ? (s.teacherRole || s.subjects || s.role || 'Teacher') : (s.job || 'Staff');
        const baseSalary = entry
            ? (Number(entry.baseSalary) || 0)
            : (isCurrentMonth ? (Number(s.salary) || 0) : null);
        const bonus = entry
            ? (Number(entry.bonus) || 0)
            : (isCurrentMonth ? getStaffBonusData()
                .filter(r =>
                    String(r.staffId ?? r.id) === String(s.id) &&
                    monthKeyFromDateValue(r.monthKey ?? r.month) === String(monthKey))
                .reduce((sum, r) => sum + (Number(r.amount) || 0), 0) : null);
        const finesDeducted = entry
            ? (Number(entry.fines) || 0)
            : (isCurrentMonth ? (Number(s.fines) || 0) : null);
        const secDeducted = entry ? (Number(entry.securityDeducted) || 0) : null;
        // Exact Paid Amount (advance + current payment) and Pending Amount
        // (Total Due − Paid), straight from the record calculateSalaryDue()
        // produced — never recomputed on the frontend. For staff with no
        // record yet this month, preview Pending using the same full
        // formula (bonus + security + manual/absence fines combined) that
        // getEffectiveSalaryDuePreview()/payCurrentSalary() use, so this
        // figure always matches what the badge below is based on.
        const paidAmount = entry ? (Number(entry.amountPaid) != null ? Number(entry.amountPaid) : null) : null;
        const pendingAmountVal = entry
            ? (Number(entry.pendingAmount) != null ? Number(entry.pendingAmount) : null)
            : (isCurrentMonth ? getEffectiveSalaryDuePreview(s, monthKey) : null);
        // BUGFIX — status used to be "Paid" the instant ANY record existed,
        // even a Partial one whose Pending Amount hadn't reached zero yet
        // (e.g. an advance settled but the current-month cash still owed).
        // Read the record's own paymentStatus — the single source of truth
        // computed server-side by Finance#calculateSalaryDue() — instead.
        //
        // FEATURE — "salary to give becomes RS 0 should show Paid": when
        // there's no record yet but this month's previewed Pending Amount
        // is already 0 (fines/security wiped out the base salary), there's
        // nothing left to actually pay, so treat it the same as Paid
        // instead of leaving it stuck on Pending.
        const recordStatus = entry ? String(entry.paymentStatus || '').trim() : '';
        const zeroDueNoRecord = !entry && isCurrentMonth && pendingAmountVal != null && pendingAmountVal <= 0;
        const isPaid = recordStatus.toLowerCase() === 'paid' || zeroDueNoRecord;
        const isPartial = recordStatus.toLowerCase() === 'partial';
        const statusBadge = isPaid
            ? `<span class="status-badge status-paid"><i class="fas fa-check-circle"></i> Paid</span>`
            : isPartial
                ? `<span class="status-badge status-pending"><i class="fas fa-adjust"></i> Partial</span>`
                : (entry || isCurrentMonth)
                    ? `<span class="status-badge status-pending"><i class="fas fa-clock"></i> Pending</span>`
                    : `<span class="status-badge" style="color:var(--text-secondary);"><i class="fas fa-minus-circle"></i> No record</span>`;
        const nullCell = `<span style="color:var(--text-secondary);font-size:12px;">—</span>`;
        const paidCell = paidAmount == null
            ? nullCell
            : `<strong style="color:#22c55e;">RS ${paidAmount.toLocaleString()}</strong>`;
        const pendingCell = pendingAmountVal == null
            ? nullCell
            : pendingAmountVal > 0
                ? `<strong style="color:#ef4444;">RS ${pendingAmountVal.toLocaleString()}</strong>`
                : `<span style="color:var(--text-secondary);font-size:12px;">RS 0</span>`;
        const finesCell = finesDeducted == null
            ? nullCell
            : finesDeducted > 0
            ? `<span style="color:#ef4444;font-weight:600;">− RS ${finesDeducted.toLocaleString()}</span>`
            : `<span style="color:var(--text-secondary);font-size:12px;">None</span>`;
        const secCell = secDeducted == null
            ? nullCell
            : secDeducted > 0
            ? `RS ${secDeducted.toLocaleString()}`
            : nullCell;
        return `
            <tr>
                <td><span class="hrk-id-badge">${escapeHtml(s.id)}</span></td>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${escapeHtml(role)}</td>
                <td>${baseSalary == null ? nullCell : `<strong class="salary-amount">RS ${baseSalary.toLocaleString()}</strong>`}</td>
                <td>${bonus == null ? nullCell : `<strong class="salary-amount">RS ${bonus.toLocaleString()}</strong>`}</td>
                <td>${finesCell}</td>
                <td>${secCell}</td>
                <td>${paidCell}</td>
                <td>${pendingCell}</td>
                <td><span class="salary-month-chip">${monthLabel}</span></td>
                <td>${statusBadge}</td>
                <td>${salarySlipButton(s.id, monthKey)}</td>
            </tr>`;
    }).join('');
}

/* ============================================
   INCOME / EXPENSE HUB — inline form handlers (`kind`: see OTHER_MONEY)
   ============================================ */
function _otherMoneyField(kind, name) { return document.getElementById(OTHER_MONEY[kind].form + name); }

function initExpenseHub(kind = 'expense') { clearExpenseHubForm(kind); }

function clearExpenseHubForm(kind = 'expense') {
    ['amount', 'desc'].forEach(name => { const el = _otherMoneyField(kind, name); if (el) el.value = ''; });
    setExpenseDateInput(OTHER_MONEY[kind].form + 'date');
}

/* Quick-amount chips on the form */
function setExpenseQuickAmount(val, kind = 'expense') {
    const amtEl = _otherMoneyField(kind, 'amount');
    if (!amtEl) return;
    amtEl.value = val > 0 ? val : '';
    amtEl.focus();
}
function addExpenseQuickAmount(val, kind = 'expense') {
    const amtEl = _otherMoneyField(kind, 'amount');
    if (!amtEl) return;
    amtEl.value = (Number(amtEl.value) || 0) + val;
    amtEl.focus();
}

/* SECURITY: schema-validated amount/description (see handleAddStudentFine above). */
let _otherMoneySaving = false;
async function handleExpenseSubmitHub(kind = 'expense') {
    if (_otherMoneySaving) return;      // a double click must not record the money twice
    const name = OTHER_MONEY[kind].name;
    const check = SSValidate.validate(
        {
            amount: _otherMoneyField(kind, 'amount').value,
            description: _otherMoneyField(kind, 'desc').value,
        },
        {
            amount: SSValidate.rules.money({ required: true, min: 1, max: 10000000, label: `${name} amount` }),
            description: SSValidate.rules.note({ required: true, maxLength: 300, label: `${name} description` }),
        }
    );
    if (!check.ok) {
        showFinanceToast(Object.values(check.errors).find(Boolean), 'error');
        return;
    }
    const { amount, description } = check.values;
    const dateInfo = readExpenseDate(OTHER_MONEY[kind].form + 'date');
    if (!dateInfo) {
        showFinanceToast(`Please enter a valid ${name.toLowerCase()} date.`, 'error');
        return;
    }

    _otherMoneySaving = true;
    try {
        if (!await addOtherMoneyRecord(kind, buildExpenseRecord(description, amount, dateInfo))) {
            // The form keeps what was typed, so it can be tried again.
            showFinanceToast(`${name} was not saved: the server did not accept it. Check the internet connection and try again.`, 'error');
            return;
        }
        // Show success toast and clear the form — user stays on hub
        showFeeSuccessToast(`${name} of RS ${amount.toLocaleString()} logged successfully.`);
        clearExpenseHubForm(kind);
    } finally { _otherMoneySaving = false; }
}
