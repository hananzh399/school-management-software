/**
 * EDUFLOW - STAFF MANAGEMENT LOGIC
 * Handles: sidebar toggle, counter animation, ripple, date display
 */

/* ═══════════════════════════════════════════════════════════════════════════
 * LABELS THIS FILE WRITES INLINE
 * ═══════════════════════════════════════════════════════════════════════════
 * The add/edit staff form and the staff profile view build their labels in
 * JavaScript, so they cannot carry a data-i18n attribute. TL() looks the
 * English up and returns the Urdu for it.
 *
 * Keyed on the English text because the form is built by createInput() and
 * the profile by createItem(): translating at those two chokepoints covers
 * every field at once, including all three renderFormFields variants in this
 * file. A label with no entry comes back unchanged, so a partial translation
 * shows English rather than a blank.
 * ═══════════════════════════════════════════════════════════════════════════ */
const SF_KEYS = {
    'Add Teacher': 'sf.addTeacher',
    'Add Non-Teaching Staff': 'sf.addNonTeaching',
    'Edit Teacher': 'sf.editTeacher',
    'Edit Non-Teaching Staff': 'sf.editNonTeaching',
    'Teacher ID': 'sf.teacherId',
    'Teacher Name': 'sf.teacherName',
    'Staff ID': 'sf.staffId',
    'Staff Name': 'sf.staffName',
    'Qualification': 'sf.qualification',
    'Subjects': 'sf.subjects',
    'Classes': 'sf.classes',
    'Class Incharge': 'sf.classIncharge',
    'Salary': 'sf.salary',
    'Date Joined': 'sf.dateJoined',
    'CNIC': 'sf.cnic',
    'Phone Number': 'sf.phoneNumber',
    'Address': 'sf.address',
    'Job Title': 'sf.jobTitle',
    'Start Time': 'sf.startTime',
    'End Time': 'sf.endTime',
    'Total Security Amount (PKR)': 'sf.securityTotal',
    'Monthly Deduction (PKR)': 'sf.securityMonthly',
    'Teacher Portal Password (blank = unchanged)': 'sf.portalPassword',
    'Gender': 'sf.gender',
    'Subjects & Classes': 'sf.subjectsClasses',
    'Staff Agreement': 'sf.staffAgreement',
    'View Agreement': 'sf.viewAgreement',
    'No agreement uploaded.': 'sf.noAgreement',
    'Father Name': 'sf.fatherNameSuffix',
    'Mother Name': 'sf.motherNameSuffix',
    'Guardian Name': 'sf.guardianNameSuffix',
    'Date of Leaving': 'sf.dateOfLeaving',
    'Experience Certificate': 'sf.experienceCert',
    'Choose Photo': 'sf.choosePhoto',
    'Choose File': 'sf.chooseFile',
    'CNIC (Pakistani 13-digit)': 'sf.cnicPakistani',
    'Male': 'sf.male',
    'Female': 'sf.female',
    'Other': 'sf.other',
    'Husband Name': 'sf.husbandName',
    'No file selected': 'sf.noFileSelected',
    'Remove': 'sf.remove',
    'PDF (max 200KB), or JPG/PNG — auto-optimized to ~40KB': 'sf.uploadHint',
    'Enter father name': 'sf.enterFatherName',
    'Enter husband name': 'sf.enterHusbandName',
    'Format: 13 digits — auto-adds dashes': 'sf.cnicHint',
    'JPG / PNG — auto-optimized to ~40KB': 'sf.photoHint',
    'Save Details': 'sf.saveDetails'
};

/* A stored value that is one of a fixed set - a gender, a relation, an orphan
 * status - is an enumeration, not free text, so it is shown in Urdu too. Only
 * the DISPLAY changes: the value saved in the database stays the English one,
 * so searching, sorting and every comparison in this file keep working. A value
 * that is not in this list (a name, an address) is returned untouched. */
const VALUE_KEYS = {
    'Male': 'val.Male',
    'Female': 'val.Female',
    'Other': 'val.Other',
    'Orphan': 'val.Orphan',
    'Not Orphan': 'val.NotOrphan',
    'Father': 'val.Father',
    'Mother': 'val.Mother',
    'Brother': 'val.Brother',
    'Sister': 'val.Sister',
    'Uncle': 'val.Uncle',
    'Grandparent': 'val.Grandparent',
    'Legal Guardian': 'val.LegalGuardian',
    'Husband': 'val.Husband',
    'Active': 'val.Active',
    'Dropped': 'val.Dropped',
    'Graduated': 'val.Graduated',
    'None': 'val.None',
    'N/A': 'val.NA',
    'Teaching': 'val.Teaching',
    'Non-Teaching': 'val.NonTeaching'
};

function TV(v) {
    const raw = String(v == null ? '' : v).trim();
    const key = VALUE_KEYS[raw];
    const I = window.AdminI18n;
    return (key && I && I.has && I.has(key)) ? I.ti(key) : v;
}

function TL(en) {
    const raw = String(en == null ? '' : en);
    const bare = raw.replace(/\s*:\s*$/, '');
    const hadColon = bare !== raw;
    const key = SF_KEYS[bare];
    const I = window.AdminI18n;
    const out = (key && I && I.has && I.has(key)) ? I.ti(key) : bare;
    return hadColon ? out + ':' : out;
}

// ============================================================================
// PLAN ENFORCEMENT — feature locks + subscription expiry (mirrors the same
// block in manage-students.js so both pages behave identically). Driven by
// the School record Super Admin configured for this school: `locks` and
// `expiryDate`. Staff has no numeric usage limit (School has no
// staffLimit field), so there's no limit banner here — just feature locks
// and the expiry badge.
// ============================================================================

/** Days before School.expiryDate the blinking subscription badge starts showing. */
const STAFF_EXPIRY_WARNING_DAYS = 30;

/** The logged-in school's record (School.java shape, via access-control.js). */
function getCurrentSchoolRecord() {
    try {
        if (window.SoftSchoolAdmin) return window.SoftSchoolAdmin.getCurrentSchool();
    } catch (e) { /* ignore — demo / no session */ }
    return null;
}

/**
 * True if ANY of a comma-separated list of feature keys is locked for this
 * school. Delegates to SoftSchoolAdmin.isFeatureLocked (access-control.js) —
 * the same check every other page uses.
 */
function isFeatureLocked(keysCsv) {
    const school = getCurrentSchoolRecord();
    if (!school) return false;
    const keys = String(keysCsv || '').split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
    if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.isFeatureLocked === 'function') {
        return keys.some(k => window.SoftSchoolAdmin.isFeatureLocked(school, k));
    }
    // Fallback if access-control.js somehow isn't loaded.
    const raw = String(school.locks || '');
    const locked = new Set(raw.split(',').map(k => k.trim().toLowerCase()).filter(Boolean));
    return keys.some(k => locked.has(k));
}

/**
 * Blur/fade every data-feature element locked for this plan — currently
 * just the Staff Agreement upload (data-feature="staff_agreement_pic" in
 * buildAgreementField()), matching the "staff_agreement_pic" key in
 * superadmin.js's FEATURES catalog. Since the form markup is rebuilt from
 * scratch every time openAddForm()/openEditForm() runs, this needs to be
 * re-applied after every renderFormFields() call, not just once on load.
 */
function applyFeatureLocks() {
    document.querySelectorAll('[data-feature]').forEach(el => {
        if (!isFeatureLocked(el.dataset.feature)) return;
        el.classList.add('feature-locked');
        el.setAttribute('data-tooltip', 'Not available in this plan');
        el.onclick = null;
        el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); }, true);
        el.querySelectorAll('input, button, select, textarea').forEach(ctrl => { ctrl.disabled = true; });
    });
}

/**
 * Small blinking badge, fixed to the corner of the viewport, warning that
 * the school's subscription is about to expire. Identical logic to
 * manage-students.js's renderSubscriptionExpiryBadge() so the warning is
 * consistent everywhere in the app.
 */
function renderSubscriptionExpiryBadge() {
    const badge = document.getElementById('subscription-expiry-badge');
    const text  = document.getElementById('subscription-expiry-text');
    if (!badge || !text) return;

    const school = getCurrentSchoolRecord();
    if (!school || !school.expiryDate) { badge.style.display = 'none'; return; }

    const expiry = new Date(school.expiryDate + 'T00:00:00');
    if (isNaN(expiry.getTime())) { badge.style.display = 'none'; return; }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

    if (daysLeft < 0) {
        text.textContent = 'Subscription expired';
        badge.style.display = 'flex';
    } else if (daysLeft <= STAFF_EXPIRY_WARNING_DAYS) {
        text.textContent = daysLeft === 0
            ? 'Subscription expires today'
            : `Subscription expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }
}

// ============================================================================
// STAFF LIMIT ENFORCEMENT — School.staffLimit caps how many staff (Teaching
// + Non-Teaching combined) a school can have. Fires a "beautiful" floating
// badge once seats are down to their last 10%, and blocks the Add button
// with a toast (instead of opening the form) once the cap is hit. Mirrors
// the subscription-expiry badge above so both live comfortably on screen
// together.
// ============================================================================

/** Show the near-limit badge once usage is at/above this percentage of the cap. */
const STAFF_LIMIT_WARNING_PERCENT = 90;

/**
 * Current usage against the school's staff cap, or null when no limit is
 * configured for this school (unlimited plan) or there's no school session.
 */
function getStaffLimitInfo() {
    const school = getCurrentSchoolRecord();
    const limit = school ? Number(school.staffLimit) : NaN;
    if (!school || !limit || isNaN(limit) || limit <= 0) return null;

    const used = (staffData['Teaching'] || []).length + (staffData['Non-Teaching'] || []).length;
    const remaining = Math.max(0, limit - used);
    const percentUsed = Math.min(100, (used / limit) * 100);

    return {
        limit,
        used,
        remaining,
        percentUsed,
        isNearLimit: percentUsed >= STAFF_LIMIT_WARNING_PERCENT && used < limit,
        isFull: used >= limit
    };
}

/**
 * Floating badge (bottom-right, above the subscription badge if both are
 * visible) that warns when staff seats are almost gone or completely used
 * up. Call after anything that can change the roster size — hooked into
 * loadStaffCounts() so every add/edit/delete/sync path picks it up for
 * free.
 */
function renderStaffLimitBanner() {
    const badge = document.getElementById('staff-limit-badge');
    const text = document.getElementById('staff-limit-badge-text');
    const sub = document.getElementById('staff-limit-badge-sub');
    if (!badge || !text || !sub) return;

    const info = getStaffLimitInfo();
    if (!info || (!info.isNearLimit && !info.isFull)) {
        badge.classList.add('d-none');
        badge.classList.remove('warning', 'critical');
        updateAddButtonLimitState(info);
        return;
    }

    badge.classList.remove('d-none');
    if (info.isFull) {
        badge.classList.add('critical');
        badge.classList.remove('warning');
        text.textContent = 'Staff limit reached';
        sub.textContent = `${info.used} / ${info.limit} seats used`;
    } else {
        badge.classList.add('warning');
        badge.classList.remove('critical');
        text.textContent = `Only ${info.remaining} staff seat${info.remaining === 1 ? '' : 's'} left`;
        sub.textContent = `${info.used} / ${info.limit} seats used`;
    }

    // Stack above the subscription-expiry badge instead of overlapping it.
    const expiryBadge = document.getElementById('subscription-expiry-badge');
    const expiryVisible = expiryBadge && expiryBadge.style.display !== 'none';
    badge.classList.toggle('has-expiry-sibling', !!expiryVisible);

    updateAddButtonLimitState(info);
}

/** Mute the Add Staff button once the cap is hit — stays clickable so the toast can explain why. */
function updateAddButtonLimitState(info) {
    const addBtn = document.getElementById('add-staff-btn');
    if (!addBtn) return;
    addBtn.classList.toggle('limit-reached', !!(info && info.isFull));
}

/**
 * Small glassmorphism toast, top-center, auto-dismissing. Used for the
 * "staff limit reached" alert (openAddForm) but generic enough for any
 * quick, non-blocking notice.
 */
function showToast(message, type = 'error', title) {
    const container = document.getElementById('toast-container');
    if (!container) { alert(message); return; }

    const icons = { error: 'fa-circle-exclamation', warning: 'fa-triangle-exclamation', success: 'fa-circle-check' };
    const titles = { error: 'Limit reached', warning: 'Heads up', success: 'Done' };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <div class="toast-icon"><i class="fas ${icons[type] || icons.error}"></i></div>
        <div class="toast-body">
            <span class="toast-title">${title || titles[type] || 'Notice'}</span>
            <span class="toast-message">${SSX.esc(message)}</span>
        </div>
        <button type="button" class="toast-close" aria-label="Dismiss"><i class="fas fa-xmark"></i></button>
    `;

    const dismiss = () => {
        toast.classList.add('toast-out');
        setTimeout(() => toast.remove(), 300);
    };
    toast.querySelector('.toast-close').addEventListener('click', dismiss);
    const autoDismiss = setTimeout(dismiss, 5000);
    toast.addEventListener('click', () => clearTimeout(autoDismiss));

    container.appendChild(toast);
}

// ============================================================================
// BACKEND SYNC — StaffController.java exposes CRUD under this base, scoped
// by schoolId exactly like StudentController does for students (see
// manage-students.js's identical apiRequest/toApiPayload/syncWithBackend).
// ============================================================================
const STAFF_API_BASE = 'https://thesoftschool.com/api/staff';

/**
 * The logged-in school's real School ID (School.schoolId, e.g. "SS_77_1") —
 * StaffController scopes every read/write by this value. Returns '' when no
 * school session exists (demo / superadmin mode) — callers should treat
 * that as "can't sync yet".
 */
function getCurrentSchoolId() {
    const school = getCurrentSchoolRecord();
    return (school && school.schoolId) ? school.schoolId : '';
}

const STAFF_NUMERIC_FIELDS = ['salary', 'securityTotal', 'securityCollected', 'securityMonthly', 'fines'];

/** Thin fetch() wrapper that throws a readable error on non-2xx responses. */
async function staffApiRequest(method, url, body) {
    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`${SSX.esc(method)} ${url} -> ${SSX.esc(res.status)} ${text}`);
    }
    const contentType = res.headers.get('content-type') || '';
    return contentType.includes('application/json') ? res.json() : null;
}

/**
 * Build a payload safe to POST to the Spring Boot API.
 * - Renames the frontend's display `id` (e.g. "PSC_S_1") to `staffId` — the
 *   Java Staff entity's `id` is an auto-generated Long primary key, so
 *   sending the string under `id` would fail deserialization. The backend
 *   re-associates the correct row using (schoolId, staffId) — see
 *   StaffController.save().
 * - Packs the `agreement` object ({name, type, data}) into a single JSON
 *   string column (agreementData), since Staff has no nested-object column.
 * - Stamps schoolId so every school's staff stay in their own records.
 * - Coerces numeric-looking strings into real numbers for the Double fields.
 */
function toApiStaffPayload(staffObj) {
    const payload = Object.assign({}, staffObj);
    payload.staffId = payload.id;
    delete payload.id;

    payload.agreementData = payload.agreement ? JSON.stringify(payload.agreement) : null;
    delete payload.agreement;

    STAFF_NUMERIC_FIELDS.forEach(f => {
        if (payload[f] !== undefined && payload[f] !== null && payload[f] !== '') {
            const n = parseFloat(payload[f]);
            payload[f] = isNaN(n) ? 0 : n;
        }
    });

    payload.schoolId = getCurrentSchoolId();
    return payload;
}

/** Turn a Staff row from the backend back into the shape the frontend uses everywhere. */
function fromApiStaffRecord(row) {
    const staff = Object.assign({}, row);
    staff.id = row.staffId;
    delete staff.staffId;
    delete staff.schoolId;

    if (row.agreementData) {
        try { staff.agreement = JSON.parse(row.agreementData); } catch (e) { staff.agreement = null; }
    } else {
        staff.agreement = null;
    }
    delete staff.agreementData;

    // Recompute the display-only alias the form still reads in a couple of places.
    staff.fatherName = staff.guardianType === 'Father' ? (staff.guardianName || '') : '';

    return staff;
}

/** Save (create or update) a staff member in MySQL. Fire-and-forget from the caller's point of view. */
async function apiSaveStaff(staffObj) {
    const saved = await staffApiRequest('POST', STAFF_API_BASE, toApiStaffPayload(staffObj));
    return saved ? fromApiStaffRecord(saved) : null;
}

/** Remove a staff member on the backend. */
function apiDeleteStaff(staffId) {
    const schoolId = getCurrentSchoolId();
    return staffApiRequest('DELETE', `${STAFF_API_BASE}/${encodeURIComponent(staffId)}?schoolId=${encodeURIComponent(schoolId)}`);
}

/**
 * Pull the current staff roster from MySQL on page load and refresh the
 * in-memory `staffData` store so counts/directory reflect the database
 * instead of whatever was last held in the browser. Server rows are merged
 * ON TOP OF the in-memory cache (matched by id) so nothing local-only (e.g.
 * an edit still in flight) gets wiped, then re-split into the Teaching /
 * Non-Teaching buckets the rest of this file expects. Nothing here touches
 * localStorage — `staffData` is a plain in-memory object for the lifetime
 * of this page load, hydrated from and written back to the backend only.
 */
async function syncStaffWithBackend() {
    try {
        const schoolId = getCurrentSchoolId();
        if (!schoolId) {
            // No school session (demo / superadmin preview) — nothing to
            // scope the request to, so stay on the in-memory cache instead
            // of sending a schoolId-less request the backend will reject.
            console.warn('syncStaffWithBackend: no logged-in school, staying on in-memory cache.');
            return;
        }
        const serverRows = await staffApiRequest('GET', `${STAFF_API_BASE}?schoolId=${encodeURIComponent(schoolId)}`);
        if (!Array.isArray(serverRows)) return;

        const localById = new Map(
            [].concat(staffData['Teaching'] || [], staffData['Non-Teaching'] || []).map(s => [s.id, s])
        );

        const merged = serverRows.map(fromApiStaffRecord).map(srv =>
            Object.assign({}, localById.get(srv.id) || {}, srv)
        );

        staffData['Teaching']     = merged.filter(s => s.type !== 'Non-Teaching');
        staffData['Non-Teaching'] = merged.filter(s => s.type === 'Non-Teaching');

        loadStaffCounts(false);
        if (currentCategory && !document.getElementById('directory-view').classList.contains('d-none')) {
            populateDirectory(currentCategory);
        }
    } catch (err) {
        // Backend not reachable (e.g. Spring Boot not running) — keep working
        // off the in-memory cache instead of breaking the page.
        console.warn('syncStaffWithBackend: could not reach the server, using in-memory cache.', err.message);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initSidebar();
    initDate();
    loadStaffCounts();

    // NOTE: the sidebar brand logo (.brand-logo) is the fixed SoftSchool
    // product logo and must never be swapped for the school's own logo —
    // the school's logo/name belongs in the header (.school-branding),
    // which access-control.js already populates from the Super Admin record.

    // Pull the live roster from MySQL as soon as the page loads, so the
    // counters/directory reflect the database instead of a stale local cache.
    syncStaffWithBackend();

    // Pull class configs (for the class-assignment / incharge pickers on
    // the Add/Edit form) from the backend Settings API.
    fetchClassConfigsFromServer();

    // ── PLAN ENFORCEMENT: initial pass ──────────────────────────────────
    applyFeatureLocks();
    renderSubscriptionExpiryBadge();
    // Re-run after the expiry badge so the staff-limit badge knows whether
    // to stack above it (avoids a one-tick mis-position on first load).
    renderStaffLimitBanner();
});

/* ============================================
   THEME TOGGLE
   ============================================ */
function initTheme() {
    const root = document.documentElement;
    const readTheme = () => {
        let saved = null;
        try { saved = localStorage.getItem('eduflow-theme'); } catch (e) {}
        return saved === 'light' ? 'light' : 'dark';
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

    // Create overlay element for mobile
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
    const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
    dateEl.textContent = now.toLocaleDateString('en-US', options);
}



/* ============================================
   STAFF BUCKET SANITIZER
   ============================================ */
function _looksNonTeachingMS(s) {
    if (!s) return false;
    if (s.type === 'Non-Teaching') return true;
    if (s.type === 'Teaching') return false;
    if (s.role || s.job || s.startTime || s.endTime) return true;
    if (s.subjects || s.qualification || s.classes || s.incharge) return false;
    return false;
}
function sanitizeStaffBuckets() {
    if (!staffData) return;
    const teaching = Array.isArray(staffData['Teaching']) ? staffData['Teaching'] : [];
    const nonTeaching = Array.isArray(staffData['Non-Teaching']) ? staffData['Non-Teaching'] : [];
    const cleanT = [];
    const cleanNT = [...nonTeaching];
    teaching.forEach(s => {
        if (_looksNonTeachingMS(s)) {
            cleanNT.push({ ...s, type: 'Non-Teaching' });
        } else {
            cleanT.push({ ...s, type: s.type || 'Teaching' });
        }
    });
    const stampedNT = cleanNT.map(s => s.type ? s : { ...s, type: 'Non-Teaching' });
    staffData['Teaching'] = cleanT;
    staffData['Non-Teaching'] = stampedNT;
}

/* ============================================
   LOAD & COUNT STAFF
   ============================================ */
function loadStaffCounts(animate = true) {
    // Repair any cross-bucket leakage before counting.
    sanitizeStaffBuckets();
    const teachingCount = staffData['Teaching'].length;
    const nonTeachingCount = staffData['Non-Teaching'].length;
    const total = teachingCount + nonTeachingCount;

    if (animate) {
        document.getElementById('teaching-count').setAttribute('data-target', teachingCount);
        document.getElementById('nonteaching-count').setAttribute('data-target', nonTeachingCount);
        animateCounter('teaching-count', teachingCount);
        animateCounter('nonteaching-count', nonTeachingCount);
    } else {
        document.getElementById('teaching-count').textContent = teachingCount;
        document.getElementById('nonteaching-count').textContent = nonTeachingCount;
    }

    // Update summary bar
    setTimeout(() => {
        document.getElementById('total-count').textContent = total;
        document.getElementById('summary-teaching').textContent = teachingCount;
        document.getElementById('summary-nonteaching').textContent = nonTeachingCount;
    }, animate ? 400 : 0);

    // Staff limit badge + Add button state — every path that can change the
    // roster size (add/edit/delete/sync) already calls loadStaffCounts(),
    // so this stays correct everywhere for free.
    renderStaffLimitBanner();
}


/* ============================================
   COUNTER ANIMATION
   ============================================ */
function animateCounter(elementId, target) {
    const el = document.getElementById(elementId);
    if (target === 0) {
        el.textContent = '0';
        return;
    }

    let current = 0;
    const duration = 1200; // ms
    const stepTime = Math.max(Math.floor(duration / target), 30);
    const increment = Math.max(1, Math.floor(target / (duration / stepTime)));

    const timer = setInterval(() => {
        current += increment;
        if (current >= target) {
            current = target;
            clearInterval(timer);
        }
        el.textContent = current;
    }, stepTime);
}


/* ============================================
   CARD CLICK HANDLER -> SHOW DIRECTORY
   ============================================ */
let currentCategory = '';

function onCardClick(category) {
    currentCategory = category;

    // Create ripple effect
    const cardId = category === 'Teaching' ? 'teaching-card' : 'nonteaching-card';
    const card = document.getElementById(cardId);
    createRipple(card, event);

    setTimeout(() => {
        showDirectoryView(category);
    }, 400);
}

/* ============================================
   VIEW MANAGEMENT
   ============================================ */
function showCardsView() {
    currentCategory = '';
    
    // Ensure counters are up to date when returning to cards view
    loadStaffCounts(false);

    document.querySelector('.page-title-section').classList.remove('d-none');
    document.querySelector('.staff-cards-container').classList.remove('d-none');
    document.getElementById('summary-bar').classList.remove('d-none');
    
    document.getElementById('directory-view').classList.add('d-none');
    document.getElementById('profile-view').classList.add('d-none');
}

function showDirectoryView(category) {
    currentCategory = category;
    document.querySelector('.page-title-section').classList.add('d-none');
    document.querySelector('.staff-cards-container').classList.add('d-none');
    document.getElementById('summary-bar').classList.add('d-none');
    document.getElementById('profile-view').classList.add('d-none');
    
    // Clear search
    document.getElementById('staff-search').value = '';

    const dirView = document.getElementById('directory-view');
    dirView.classList.remove('d-none');
    dirView.classList.add('fade-in');
    
    document.getElementById('directory-title').textContent = `${category} Staff Directory`;

    // Update Add button text based on category
    const addBtn = document.getElementById('add-staff-btn');
    if (addBtn) {
        addBtn.innerHTML = category === 'Teaching'
            ? '<i class="fas fa-plus"></i> Add Teacher'
            : '<i class="fas fa-plus"></i> Add Non-Teaching Staff';
    }

    // Reset animation
    setTimeout(() => dirView.classList.remove('fade-in'), 400);

    populateDirectory(category);
    renderStaffLimitBanner();
}

/* ============================================
   SAMPLE DATA & TABLE POPULATION
   ============================================ */
// In-memory only — hydrated from the backend by syncStaffWithBackend() on
// page load (see DOMContentLoaded below) and kept current by every
// add/edit/delete after that. Never read from or written to localStorage.
let staffData = { 'Teaching': [], 'Non-Teaching': [] };
// Former staff (moved to the Archive Center). Kept out of staffData so they
// never count toward the staff limit, directory, ID cards, etc.
let archivedStaff = [];

let currentProfileId = null;

function populateDirectory(category, filterText = '') {
    const thead = document.getElementById('directory-thead');
    const tbody = document.getElementById('directory-tbody');
    
    // Set headers
    if (category === 'Teaching') {
        thead.innerHTML = `<tr>
            <th>Teacher ID</th><th>Teacher Name</th><th>Qualification</th>
            <th>Subjects</th><th>Classes</th><th>Class Incharge</th>
        </tr>`;
    } else {
        thead.innerHTML = `<tr>
            <th>Staff ID</th><th>Staff Name</th><th>Job Title</th>
            <th>Start Time</th><th>End Time</th>
        </tr>`;
    }

    tbody.innerHTML = '';
    
    const rawList = staffData[category] || [];
    // Defensive filter: hide cross-bucket records.
    const staffList = rawList.filter(s => {
        const looksNT = _looksNonTeachingMS(s);
        return category === 'Teaching' ? !looksNT : true;
    });
    const lowerFilter = filterText.toLowerCase();

    staffList.forEach(s => {
        // Search Filter
        const searchableText = Object.values(s).join(' ').toLowerCase();
        if (filterText && !searchableText.includes(lowerFilter)) return;

        const tr = document.createElement('tr');
        tr.onclick = () => showProfileView(s.id, category);
        
        if (category === 'Teaching') {
            tr.innerHTML = `
                <td><span class="id-badge">${SSValidate.escapeHtml(s.id)}</span></td>
                <td class="td-bold">${SSValidate.escapeHtml(s.name)}</td>
                <td>${SSValidate.escapeHtml(s.qualification)}</td>
                <td>${SSValidate.escapeHtml(s.subjects)}</td>
                <td>${SSValidate.escapeHtml(s.classes)}</td>
                <td>${SSValidate.escapeHtml(s.incharge)}</td>
            `;
        } else {
            tr.innerHTML = `
                <td><span class="id-badge">${SSValidate.escapeHtml(s.id)}</span></td>
                <td class="td-bold">${SSValidate.escapeHtml(s.name)}</td>
                <td>${SSValidate.escapeHtml(s.job)}</td>
                <td>${SSValidate.escapeHtml(s.startTime)}</td>
                <td>${SSValidate.escapeHtml(s.endTime)}</td>
            `;
        }
        tbody.appendChild(tr);
    });
}

function filterDirectory() {
    const val = document.getElementById('staff-search').value;
    populateDirectory(currentCategory, val);
}

/* ============================================
   PROFILE VIEW
   ============================================ */
function showProfileView(staffId, category) {
    const staff = staffData[category].find(s => s.id === staffId);
    if (!staff) return;
    
    currentProfileId = staff.id;

    // Update back button
    const backBtn = document.querySelector('.profile-view .back-btn');
    backBtn.setAttribute('onclick', `showDirectoryView('${category}')`);

    // Hide directory, show profile
    document.getElementById('directory-view').classList.add('d-none');
    const profileView = document.getElementById('profile-view');
    profileView.classList.remove('d-none');
    profileView.classList.add('fade-in');
    
    setTimeout(() => profileView.classList.remove('fade-in'), 400);

    // Get initials
    const nameParts = staff.name.split(' ');
    const initials = nameParts.length > 1 ? nameParts[0][0] + nameParts[1][0] : nameParts[0][0];

    // Populate header
    document.getElementById('profile-initials').textContent = initials.toUpperCase();
    document.getElementById('profile-name').textContent = staff.name;
    document.getElementById('profile-id').textContent = staff.id;
    
    // Populate Grid
    const grid = document.getElementById('profile-details-grid');
    grid.innerHTML = '';

    // SECURITY: `val` is stored staff data (typed in via the Add/Edit
    // Staff form) — HTML-escape it before it goes into innerHTML so a
    // value like `<img src=x onerror=...>` can't execute as markup.
    const createItem = (label, val, fullWidth = false) => {
        return `<div class="detail-item ${fullWidth ? 'full-width' : ''}">
            <span class="detail-label">${TL(label)}</span>
            <span class="detail-value">${SSValidate.escapeHtml(val)}</span>
        </div>`;
    };

    if (category === 'Teaching') {
        grid.innerHTML += createItem('Qualification', staff.qualification);
        grid.innerHTML += createItem('Subjects', staff.subjects);
        grid.innerHTML += createItem('Classes', staff.classes);
        grid.innerHTML += createItem('Class Incharge', staff.incharge);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Date Joined', staff.joined);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += buildSecurityHTML(staff);
    } else {
        grid.innerHTML += createItem('Job Title', staff.job);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Start Time', staff.startTime);
        grid.innerHTML += createItem('End Time', staff.endTime);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += buildSecurityHTML(staff);
    }
}

/* ============================================
   REMOVE ACTIONS
   ============================================ */
function confirmRemove() {
    const staff = staffData[currentCategory].find(s => s.id === currentProfileId);
    if (!staff) return;
    
    // Update modal title based on category
    const modalTitle = document.getElementById('confirm-modal-title');
    if (currentCategory === 'Teaching') {
        modalTitle.textContent = 'Remove Teacher';
    } else {
        modalTitle.textContent = 'Remove Non-Teaching Staff';
    }

    document.getElementById('remove-target-name').textContent = staff.name;
    document.getElementById('confirm-modal').classList.remove('d-none');
}

function closeConfirmModal() {
    document.getElementById('confirm-modal').classList.add('d-none');
}

function executeRemove() {
    const removedId = currentProfileId;

    // Remove from the in-memory roster
    staffData[currentCategory] = staffData[currentCategory].filter(s => s.id !== removedId);

    // Delete on the backend — this is the real persistence now (no localStorage).
    if (getCurrentSchoolId()) {
        apiDeleteStaff(removedId).catch(err =>
            console.warn('apiDeleteStaff failed, removal kept in-memory only until next sync:', err.message));
    }

    // Update counts silently
    loadStaffCounts(false);

    closeConfirmModal();
    // Go back to directory
    showDirectoryView(currentCategory);
}


/* ============================================
   RIPPLE EFFECT
   ============================================ */
function createRipple(card, e) {
    // Remove any existing ripple
    const existingRipple = card.querySelector('.ripple');
    if (existingRipple) existingRipple.remove();

    const ripple = document.createElement('span');
    ripple.className = 'ripple';

    const rect = card.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;

    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
    ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';

    card.appendChild(ripple);

    // Clean up after animation
    ripple.addEventListener('animationend', () => ripple.remove());
}

/* ============================================
   ADD / EDIT FORMS LOGIC
   ============================================ */
let isEditMode = false;

function renderFormFields(category) {
    const grid = document.getElementById('form-dynamic-fields');
    grid.innerHTML = '';

    const createInput = (id, label, type='text', fullWidth=false, required=true, readonly=false) => {
        return `
            <div class="form-group ${fullWidth ? 'full-width' : ''}">
                <label for="${SSX.esc(id)}">${TL(label)}</label>
                <input type="${SSX.esc(type)}" id="${SSX.esc(id)}" name="${SSX.esc(id)}" ${required ? 'required' : ''} ${type === 'number' ? 'min="0"' : ''} ${readonly ? 'readonly' : ''}>
            </div>
        `;
    };

    if (category === 'Teaching') {
        grid.innerHTML += createInput('f-staff-id', 'Teacher ID', 'text', false, false, true);
        grid.innerHTML += createInput('f-name', 'Teacher Name');
        grid.innerHTML += createInput('f-qualification', 'Qualification');
        grid.innerHTML += createInput('f-subjects', 'Subjects');
        grid.innerHTML += createInput('f-classes', 'Classes');
        grid.innerHTML += createInput('f-incharge', 'Class Incharge');
        grid.innerHTML += `
            <div class="form-group">
                <label for="f-gender">${TL('Gender')}</label>
                <select id="f-gender" name="f-gender">
                    <option value="Male">${TL('Male')}</option>
                    <option value="Female">${TL('Female')}</option>
                    <option value="Other">${TL('Other')}</option>
                </select>
            </div>
        `;
        grid.innerHTML += createInput('f-salary', 'Salary');
        grid.innerHTML += createInput('f-joined', 'Date Joined');
        grid.innerHTML += createInput('f-cnic', 'CNIC');
        grid.innerHTML += createInput('f-phone', 'Phone Number');
        grid.innerHTML += createInput('f-address', 'Address', 'text', true);
        grid.innerHTML += `
            <div class="form-group security-section-divider full-width">
                <div class="security-divider-label"><i class="fas fa-shield-alt"></i> Security Deposit (Optional)</div>
            </div>
        `;
        grid.innerHTML += createInput('f-security-total', 'Total Security Amount (PKR)', 'number', false, false);
        grid.innerHTML += createInput('f-security-monthly', 'Monthly Deduction (PKR)', 'number', false, false);
    } else {
        grid.innerHTML += createInput('f-staff-id', 'Staff ID', 'text', false, false, true);
        grid.innerHTML += createInput('f-name', 'Staff Name');
        grid.innerHTML += createInput('f-job', 'Job Title');
        grid.innerHTML += createInput('f-startTime', 'Start Time');
        grid.innerHTML += createInput('f-endTime', 'End Time');
        grid.innerHTML += `
            <div class="form-group">
                <label for="f-gender">${TL('Gender')}</label>
                <select id="f-gender" name="f-gender">
                    <option value="Male">${TL('Male')}</option>
                    <option value="Female">${TL('Female')}</option>
                    <option value="Other">${TL('Other')}</option>
                </select>
            </div>
        `;
        grid.innerHTML += createInput('f-salary', 'Salary');
        grid.innerHTML += createInput('f-cnic', 'CNIC');
        grid.innerHTML += createInput('f-phone', 'Phone Number');
        grid.innerHTML += createInput('f-address', 'Address', 'text', true);
        grid.innerHTML += `
            <div class="form-group security-section-divider full-width">
                <div class="security-divider-label"><i class="fas fa-shield-alt"></i> Security Deposit (Optional)</div>
            </div>
        `;
        grid.innerHTML += createInput('f-security-total', 'Total Security Amount (PKR)', 'number', false, false);
        grid.innerHTML += createInput('f-security-monthly', 'Monthly Deduction (PKR)', 'number', false, false);
    }
}

function openAddForm() {
    isEditMode = false;
    const title = currentCategory === 'Teaching' ? TL('Add Teacher') : TL('Add Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);
    document.getElementById('staff-form').reset();
    // Show the auto-generated staff ID before saving
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = generateStaffId();
    document.getElementById('form-modal').classList.remove('d-none');
}

function openEditForm() {
    isEditMode = true;
    const title = currentCategory === 'Teaching' ? TL('Edit Teacher') : TL('Edit Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);
    
    // Prefill data
    const staff = staffData[currentCategory].find(s => s.id === currentProfileId);
    if (!staff) return;

    // Show existing staff ID (read-only)
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = staff.id;

    document.getElementById('f-name').value = staff.name;
    document.getElementById('f-gender').value = staff.gender;
    document.getElementById('f-salary').value = staff.salary;
    document.getElementById('f-phone').value = staff.phone;
    document.getElementById('f-address').value = staff.address;

    if (currentCategory === 'Teaching') {
        document.getElementById('f-qualification').value = staff.qualification;
        document.getElementById('f-subjects').value = staff.subjects;
        document.getElementById('f-classes').value = staff.classes;
        document.getElementById('f-incharge').value = staff.incharge;
        document.getElementById('f-joined').value = staff.joined;
        document.getElementById('f-cnic').value = staff.cnic;
    } else {
        document.getElementById('f-job').value = staff.job;
        document.getElementById('f-startTime').value = staff.startTime;
        document.getElementById('f-endTime').value = staff.endTime;
        document.getElementById('f-cnic').value = staff.cnic;
    }

    // Prefill security deposit
    if (staff.securityTotal) document.getElementById('f-security-total').value = staff.securityTotal;
    if (staff.securityMonthly) document.getElementById('f-security-monthly').value = staff.securityMonthly;

    document.getElementById('form-modal').classList.remove('d-none');
}

function closeFormModal() {
    document.getElementById('form-modal').classList.add('d-none');
}

function handleFormSubmit(e) {
    e.preventDefault();

    let newData = {
        name: document.getElementById('f-name').value,
        gender: document.getElementById('f-gender').value,
        salary: document.getElementById('f-salary').value,
        phone: document.getElementById('f-phone').value,
        address: document.getElementById('f-address').value
    };

    // Security deposit fields
    const secTotal = parseFloat(document.getElementById('f-security-total').value) || 0;
    const secMonthly = parseFloat(document.getElementById('f-security-monthly').value) || 0;
    if (secTotal > 0) {
        newData.securityTotal = secTotal;
        newData.securityMonthly = secMonthly > 0 ? secMonthly : 0;
        // In edit mode keep existing collected amount; in add mode start at 0
        if (!isEditMode) {
            newData.securityCollected = 0;
        }
    } else {
        newData.securityTotal = 0;
        newData.securityMonthly = 0;
        if (!isEditMode) {
            newData.securityCollected = 0;
        }
    }

    if (currentCategory === 'Teaching') {
        newData.qualification = document.getElementById('f-qualification').value;
        newData.subjects = document.getElementById('f-subjects').value;
        newData.classes = document.getElementById('f-classes').value;
        newData.incharge = document.getElementById('f-incharge').value;
        newData.joined = document.getElementById('f-joined').value;
        newData.cnic = document.getElementById('f-cnic').value;
    } else {
        newData.job = document.getElementById('f-job').value;
        newData.startTime = document.getElementById('f-startTime').value;
        newData.endTime = document.getElementById('f-endTime').value;
        newData.cnic = document.getElementById('f-cnic').value;
    }

    if (isEditMode) {
        // Update existing — preserve securityCollected from existing record
        let index = staffData[currentCategory].findIndex(s => s.id === currentProfileId);
        if (index > -1) {
            const existing = staffData[currentCategory][index];
            newData.securityCollected = existing.securityCollected || 0;
            staffData[currentCategory][index] = { ...existing, ...newData };
        }
        // Update profile view text
        showProfileView(currentProfileId, currentCategory);
    } else {
        // Add new — use the ID shown in the form if still available, otherwise regenerate
        const displayedId = document.getElementById('f-staff-id')?.value || '';
        const allIds = []
            .concat(staffData['Teaching'] || [])
            .concat(staffData['Non-Teaching'] || [])
            .map(s => s.id);
        newData.id = resolveFreshStaffId(displayedId, allIds, newData.joined);
        newData.fines = 0;
        newData.type = currentCategory; // tag for bucket integrity
        staffData[currentCategory].push(newData);
    }

    // Save to global state
    const db = getGlobalData();
    db.staff = staffData;
    saveGlobalData(db);

    // Refresh directory table and update counts silently
    populateDirectory(currentCategory);
    loadStaffCounts(false);
    closeFormModal();
}


/* ============================================
   SECURITY DEPOSIT HELPERS
   ============================================ */

/**
 * Format a number as PKR currency string.
 */
function formatCurrency(val) {
    const n = parseFloat(val);
    if (isNaN(n)) return val || '—';
    return 'PKR ' + n.toLocaleString('en-PK');
}

/**
 * Calculate security deposit status for a staff member.
 * Returns { total, monthly, collected, remaining, monthsLeft, isDone }
 */
function getSecurityStatus(staff) {
    const total     = parseFloat(staff.securityTotal)    || 0;
    const monthly   = parseFloat(staff.securityMonthly)  || 0;
    const collected = parseFloat(staff.securityCollected)|| 0;
    const remaining = Math.max(0, total - collected);
    const isDone    = total > 0 && collected >= total;
    const monthsLeft = (monthly > 0 && !isDone) ? Math.ceil(remaining / monthly) : 0;
    return { total, monthly, collected, remaining, monthsLeft, isDone };
}

/**
 * Build the security deposit HTML block for the profile view.
 */
function buildSecurityHTML(staff) {
    const s = getSecurityStatus(staff);

    // No security configured
    if (s.total === 0) {
        return `
        <div class="security-block full-width">
            <div class="security-header">
                <i class="fas fa-shield-alt"></i>
                <span>Security Deposit</span>
            </div>
            <p class="security-none">No security deposit configured for this staff member.</p>
        </div>`;
    }

    const pct = Math.min(100, Math.round((s.collected / s.total) * 100));
    const statusClass = s.isDone ? 'status-done' : 'status-active';
    const statusText  = s.isDone ? 'Fully Collected' : 'In Progress';
    const netSalary   = parseFloat(staff.salary) - (s.isDone ? 0 : s.monthly);

    return `
    <div class="security-block full-width">
        <div class="security-header">
            <i class="fas fa-shield-alt"></i>
            <span>Security Deposit</span>
            <span class="security-status-badge ${statusClass}">${statusText}</span>
        </div>

        <div class="security-stats-grid">
            <div class="sec-stat">
                <span class="sec-stat-label">Total Security</span>
                <span class="sec-stat-value">${formatCurrency(s.total)}</span>
            </div>
            <div class="sec-stat">
                <span class="sec-stat-label">Monthly Deduction</span>
                <span class="sec-stat-value deduction">${s.isDone ? '—' : formatCurrency(s.monthly)}</span>
            </div>
            <div class="sec-stat">
                <span class="sec-stat-label">Amount Collected</span>
                <span class="sec-stat-value collected">${formatCurrency(s.collected)}</span>
            </div>
            <div class="sec-stat">
                <span class="sec-stat-label">Remaining</span>
                <span class="sec-stat-value remaining">${s.isDone ? 'PKR 0' : formatCurrency(s.remaining)}</span>
            </div>
            <div class="sec-stat">
                <span class="sec-stat-label">Gross Salary</span>
                <span class="sec-stat-value">${formatCurrency(staff.salary)}</span>
            </div>
            <div class="sec-stat">
                <span class="sec-stat-label">Net Salary (This Month)</span>
                <span class="sec-stat-value net-salary">${formatCurrency(netSalary)}</span>
            </div>
        </div>

        <div class="security-progress-wrap">
            <div class="security-progress-labels">
                <span>Collection Progress</span>
                <span>${pct}% collected${!s.isDone ? ` · ~${s.monthsLeft} month${s.monthsLeft !== 1 ? 's' : ''} left` : ''}</span>
            </div>
            <div class="security-progress-bar">
                <div class="security-progress-fill ${s.isDone ? 'progress-done' : ''}" style="width:${pct}%"></div>
            </div>
        </div>

        ${!s.isDone ? `
        <button class="btn btn-deduct-month" onclick="deductSecurityMonth('${SSX.jsStr(staff.id)}')">
            <i class="fas fa-calendar-check"></i> Apply This Month's Deduction (${formatCurrency(s.monthly)})
        </button>` : `
        <div class="security-complete-notice">
            <i class="fas fa-check-circle"></i> Security deposit fully collected — no further deductions.
        </div>`}
    </div>`;
}

/**
 * Apply one month's security deduction for a staff member.
 */
function deductSecurityMonth(staffId) {
    const idx = staffData[currentCategory].findIndex(s => s.id === staffId);
    if (idx === -1) return;

    const staff = staffData[currentCategory][idx];
    const s = getSecurityStatus(staff);
    if (s.isDone || s.monthly <= 0) return;

    // Deduct — don't exceed total
    const deductAmount = Math.min(s.monthly, s.remaining);
    staffData[currentCategory][idx].securityCollected = (s.collected + deductAmount);

    // Persist to the backend (no localStorage — this is the real save now).
    if (getCurrentSchoolId()) {
        apiSaveStaff(staffData[currentCategory][idx]).catch(err =>
            console.warn('apiSaveStaff failed, security deduction kept in-memory only until next sync:', err.message));
    }

    // Refresh profile
    showProfileView(staffId, currentCategory);
}


/* ============================================================
   ============================================================
   EXTENSIONS: Photo upload, CNIC 13 blocks, Class-Section
   incharge picker (sourced from settings), avatar in profile
   & directory rows. Defined LAST so they override earlier
   declarations of the same function names.
   ============================================================
   ============================================================ */

// ============================================================================
// CLASS CONFIGS — sourced from the backend Settings API instead of
// localStorage (SchoolSettingsController, GET /api/settings/{schoolId}).
// Fetched once on page load (and refreshed whenever syncStaffWithBackend()
// runs) into this in-memory cache; getSettingsClasses() below just reads it.
// ============================================================================
const SETTINGS_API_BASE = 'https://thesoftschool.com/api/settings';
let CLASS_CONFIGS_CACHE = [];

// The school's contact details (address/phone) live on the same
// SchoolSettings backend row as the class configs above — mirrors
// manage-students.js's identical SCHOOL_INFO_CACHE, so the Staff ID Card
// Generator's back side can stamp the school's real address/phone, the
// same way student ID cards already do.
let SCHOOL_INFO_CACHE = {};
function getSchoolInfo() {
    return (SCHOOL_INFO_CACHE && typeof SCHOOL_INFO_CACHE === 'object') ? SCHOOL_INFO_CACHE : {};
}
function getSchoolContactPhone() {
    const info    = getSchoolInfo();
    // The server row (and the Settings page) names these schoolPhone / schoolPhoneAlt;
    // older code paths used phone / phoneAlt — accept either so nothing shows "Not set".
    const primary = String(info.schoolPhone    || info.phone    || '').trim();
    const alt     = String(info.schoolPhoneAlt || info.phoneAlt || '').trim();
    if (primary && alt && primary !== alt) return `${primary} / ${alt}`;
    return primary || alt;
}
function getSchoolContactAddress() {
    const info = getSchoolInfo();
    return String(info.schoolAddress || info.address || '').trim();
}

/**
 * Make sure the school's contact details are loaded BEFORE an ID card / certificate
 * is drawn. If the cache is empty (page just opened, or the first fetch was slow /
 * failed), fetch the Settings row now. Safe to call repeatedly; waits at most ~6s.
 */
async function ensureSchoolInfoLoaded() {
    if (getSchoolContactPhone() && getSchoolContactAddress()) return;
    try {
        await Promise.race([
            fetchClassConfigsFromServer(),
            new Promise(r => setTimeout(r, 6000))
        ]);
    } catch (e) { /* keep whatever we have */ }
}

/** Convert backend SchoolSettings.ClassFee shape into {name, sections:[]}. */
function _classConfigsApiToLocal(apiClasses) {
    return (Array.isArray(apiClasses) ? apiClasses : []).map(c => ({
        name:     c.className || c.name || '',
        sections: (c.sections || '').split(',').map(s => s.trim()).filter(Boolean),
    })).filter(c => c.name);
}

/** Fetch this school's class configs from the backend into CLASS_CONFIGS_CACHE. */
async function fetchClassConfigsFromServer() {
    try {
        const schoolId = getCurrentSchoolId();
        if (!schoolId) return;
        const settings = await staffApiRequest('GET', `${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}`);
        CLASS_CONFIGS_CACHE = _classConfigsApiToLocal(settings && settings.classes);
        SCHOOL_INFO_CACHE = (settings && typeof settings === 'object') ? settings : {};
    } catch (err) {
        console.warn('fetchClassConfigsFromServer: could not reach the server, keeping last known classes.', err.message);
    }
}

/* ---- Read classes (with sections) — backed by CLASS_CONFIGS_CACHE, no localStorage ---- */
function getSettingsClasses() {
    return CLASS_CONFIGS_CACHE;
}

/* ---- CNIC single input with auto-formatting (xxxxx-xxxxxxx-x) ---- */
function formatCnic(digits) {
    digits = String(digits || '').replace(/\D/g, '').slice(0, 13);
    if (digits.length <= 5) return digits;
    if (digits.length <= 12) return digits.slice(0, 5) + '-' + digits.slice(5);
    return digits.slice(0, 5) + '-' + digits.slice(5, 12) + '-' + digits.slice(12);
}
function buildCnicField(idPrefix, existing = '') {
    const val = formatCnic(existing);
    return `
        <input type="text" id="${idPrefix}" class="cnic-input"
               placeholder="xxxxx-xxxxxxx-x"
               maxlength="15"
               inputmode="numeric"
               autocomplete="off"
               value="${val}">
        <div class="cnic-hint">${TL('Format: 13 digits — auto-adds dashes')}</div>`;
}
function wireCnicField(idPrefix) {
    const inp = document.getElementById(idPrefix);
    if (!inp) return;
    inp.addEventListener('input', () => {
        const pos = inp.selectionStart;
        const before = inp.value;
        const formatted = formatCnic(before);
        inp.value = formatted;
        // best-effort caret restore
        const diff = formatted.length - before.length;
        try { inp.setSelectionRange(pos + diff, pos + diff); } catch (e) {}
    });
}
function readCnicField(idPrefix) {
    const inp = document.getElementById(idPrefix);
    if (!inp) return '';
    return formatCnic(inp.value);
}

/* ---- Photo upload helpers ---- */
let _pendingPhoto = '';
function buildPhotoField(existing = '') {
    _pendingPhoto = existing || '';
    const inner = existing
        ? `<img src="${SSX.url(existing)}" alt="Staff photo">`
        : `<i class="fas fa-user"></i>`;
    return `
    <div class="form-group full-width photo-upload-group">
        <div class="photo-upload-preview" id="f-photo-preview">${inner}</div>
        <div class="photo-upload-actions">
            <label for="f-photo" class="btn-photo-pick"><i class="fas fa-camera"></i> ${TL('Choose Photo')}</label>
            <input type="file" id="f-photo" accept="image/*">
            <button type="button" class="btn-photo-remove" onclick="clearStaffPhoto()"><i class="fas fa-times"></i> ${TL('Remove')}</button>
        </div>
    </div>`;
}
function wirePhotoField() {
    const input = document.getElementById('f-photo');
    if (!input) return;
    input.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            _pendingPhoto = ev.target.result;
            const prev = document.getElementById('f-photo-preview');
            prev.innerHTML = `<img src="${SSX.url(_pendingPhoto)}" alt="Staff photo">`;
        };
        reader.readAsDataURL(file);
    });
}
function clearStaffPhoto() {
    _pendingPhoto = '';
    const prev = document.getElementById('f-photo-preview');
    if (prev) prev.innerHTML = '<i class="fas fa-user"></i>';
    const input = document.getElementById('f-photo');
    if (input) input.value = '';
}

/* ---- Smart Class Incharge Dropdown Picker ---- */

/**
 * Holds the current incharge assignments as an array of { cls, section } objects.
 * section is '' when the class has no sections.
 */
let _inchargeAssignments = [];

function buildInchargePicker(existing = '') {
    const classes = getSettingsClasses();

    // Parse existing value back to assignment objects
    // Format stored: "Grade 2 - A, Grade 3 - B" or "Prep" (no section)
    _inchargeAssignments = [];
    if (existing) {
        String(existing).split(',').map(s => s.trim()).filter(Boolean).forEach(val => {
            const dashIdx = val.lastIndexOf(' - ');
            if (dashIdx !== -1) {
                const cls = val.slice(0, dashIdx).trim();
                const sec = val.slice(dashIdx + 3).trim();
                // Only add if the class still exists in settings
                if (classes.find(c => c.name === cls)) {
                    _inchargeAssignments.push({ cls, section: sec });
                }
            } else {
                if (classes.find(c => c.name === val)) {
                    _inchargeAssignments.push({ cls: val, section: '' });
                }
            }
        });
    }

    const noClassMsg = !classes.length
        ? '<span class="incharge-no-assignment">No classes defined in Settings yet.</span>'
        : '';

    return `
    <div class="form-group full-width" id="f-incharge-group">
        <label>Class Incharge</label>
        <div class="incharge-smart-wrap" id="f-incharge-smart">
            ${noClassMsg}
            ${classes.length ? `
            <div class="incharge-select-row">
                <div>
                    <span class="incharge-select-label">Class</span>
                    <select id="f-incharge-cls-sel" onchange="onInchargeClassChange()">
                        <option value="">— Select Class —</option>
                        ${classes.map(c => `<option value="${SSX.esc(c.name)}">${SSX.esc(c.name)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <span class="incharge-select-label">Section</span>
                    <select id="f-incharge-sec-sel" disabled>
                        <option value="">— Select Class first —</option>
                    </select>
                </div>
            </div>
            <button type="button" class="incharge-add-btn" onclick="addInchargeAssignment()">
                <i class="fas fa-plus"></i> Assign
            </button>
            ` : ''}
            <div class="incharge-assignment-display" id="f-incharge-chips">
                ${_renderInchargeChips()}
            </div>
        </div>
    </div>`;
}

function _renderInchargeChips() {
    if (!_inchargeAssignments.length) {
        return '<span class="incharge-no-assignment">No class assigned yet.</span>';
    }
    return _inchargeAssignments.map((a, i) => {
        const label = a.section ? `${a.cls} — Section ${a.section}` : a.cls;
        return `<span class="incharge-chip">
            ${label}
            <button type="button" class="incharge-chip-remove" onclick="removeInchargeAssignment(${i})" title="Remove">
                <i class="fas fa-times"></i>
            </button>
        </span>`;
    }).join('');
}

function _refreshInchargeChips() {
    const el = document.getElementById('f-incharge-chips');
    if (el) el.innerHTML = _renderInchargeChips();
}

function onInchargeClassChange() {
    const clsSel = document.getElementById('f-incharge-cls-sel');
    const secSel = document.getElementById('f-incharge-sec-sel');
    if (!clsSel || !secSel) return;

    const chosenClass = clsSel.value;
    if (!chosenClass) {
        secSel.innerHTML = '<option value="">— Select Class first —</option>';
        secSel.disabled = true;
        return;
    }

    const classes = getSettingsClasses();
    const cfg = classes.find(c => c.name === chosenClass);
    const sections = (cfg && Array.isArray(cfg.sections)) ? cfg.sections.filter(Boolean) : [];

    if (!sections.length) {
        // No sections for this class — disable section dropdown, set to none
        secSel.innerHTML = '<option value="">No sections</option>';
        secSel.disabled = true;
    } else {
        secSel.innerHTML = '<option value="">— Select Section —</option>' +
            sections.map(s => `<option value="${SSX.esc(s)}">Section ${SSX.esc(s)}</option>`).join('');
        secSel.disabled = false;
    }
}

function addInchargeAssignment() {
    const clsSel = document.getElementById('f-incharge-cls-sel');
    const secSel = document.getElementById('f-incharge-sec-sel');
    if (!clsSel) return;

    const cls = clsSel.value;
    if (!cls) {
        clsSel.focus();
        return;
    }

    const classes = getSettingsClasses();
    const cfg = classes.find(c => c.name === cls);
    const hasSections = cfg && Array.isArray(cfg.sections) && cfg.sections.filter(Boolean).length > 0;

    let section = '';
    if (hasSections) {
        section = secSel ? secSel.value : '';
        if (!section) {
            if (secSel) secSel.focus();
            return;
        }
    }

    // Avoid exact duplicates
    const exists = _inchargeAssignments.some(a => a.cls === cls && a.section === section);
    if (!exists) {
        _inchargeAssignments.push({ cls, section });
        _refreshInchargeChips();
    }

    // Reset dropdowns
    clsSel.value = '';
    if (secSel) { secSel.innerHTML = '<option value="">— Select Class first —</option>'; secSel.disabled = true; }
}

function removeInchargeAssignment(idx) {
    _inchargeAssignments.splice(idx, 1);
    _refreshInchargeChips();
}

function wireInchargePicker() {
    // No extra wiring needed — all events are inline
}

function readInchargePicker() {
    return _inchargeAssignments.map(a => a.section ? `${a.cls} - ${a.section}` : a.cls).join(', ');
}

/* ---- OVERRIDE: renderFormFields ---- */
function renderFormFields(category) {
    const grid = document.getElementById('form-dynamic-fields');
    grid.innerHTML = '';

    const createInput = (id, label, type='text', fullWidth=false, required=true, readonly=false) => `
        <div class="form-group ${fullWidth ? 'full-width' : ''}">
            <label for="${SSX.esc(id)}">${TL(label)}</label>
            <input type="${SSX.esc(type)}" id="${SSX.esc(id)}" name="${SSX.esc(id)}" ${required ? 'required' : ''} ${type === 'number' ? 'min="0"' : ''} ${readonly ? 'readonly' : ''}>
        </div>`;

    // Photo first (both categories)
    grid.innerHTML += buildPhotoField('');

    if (category === 'Teaching') {
        grid.innerHTML += createInput('f-staff-id', 'Teacher ID', 'text', false, false, true);
        grid.innerHTML += createInput('f-name', 'Teacher Name');
        grid.innerHTML += createInput('f-qualification', 'Qualification');
        grid.innerHTML += createInput('f-subjects', 'Subjects');
        grid.innerHTML += createInput('f-classes', 'Classes');
        grid.innerHTML += buildInchargePicker('');
        grid.innerHTML += `
            <div class="form-group">
                <label for="f-gender">${TL('Gender')}</label>
                <select id="f-gender" name="f-gender">
                    <option value="Male">${TL('Male')}</option>
                    <option value="Female">${TL('Female')}</option>
                    <option value="Other">${TL('Other')}</option>
                </select>
            </div>`;
        grid.innerHTML += createInput('f-salary', 'Salary', 'number');
        grid.innerHTML += createInput('f-joined', 'Date Joined', 'date');
        grid.innerHTML += createInput('f-portal-password', 'Teacher Portal Password (blank = unchanged)', 'password', false);
        grid.innerHTML += `
            <div class="form-group full-width">
                <label for="f-cnic">${TL('CNIC (Pakistani 13-digit)')}</label>
                ${buildCnicField('f-cnic')}
            </div>`;
        grid.innerHTML += createInput('f-phone', 'Phone Number');
        grid.innerHTML += createInput('f-address', 'Address', 'text', true);
    } else {
        grid.innerHTML += createInput('f-staff-id', 'Staff ID', 'text', false, false, true);
        grid.innerHTML += createInput('f-name', 'Staff Name');
        grid.innerHTML += createInput('f-job', 'Job Title');
        grid.innerHTML += createInput('f-startTime', 'Start Time', 'time');
        grid.innerHTML += createInput('f-endTime', 'End Time', 'time');
        grid.innerHTML += `
            <div class="form-group">
                <label for="f-gender">${TL('Gender')}</label>
                <select id="f-gender" name="f-gender">
                    <option value="Male">${TL('Male')}</option>
                    <option value="Female">${TL('Female')}</option>
                    <option value="Other">${TL('Other')}</option>
                </select>
            </div>`;
        grid.innerHTML += createInput('f-salary', 'Salary', 'number');
        grid.innerHTML += `
            <div class="form-group full-width">
                <label for="f-cnic">${TL('CNIC (Pakistani 13-digit)')}</label>
                ${buildCnicField('f-cnic')}
            </div>`;
        grid.innerHTML += createInput('f-phone', 'Phone Number');
        grid.innerHTML += createInput('f-address', 'Address', 'text', true);
    }

    // Security deposit section (unchanged)
    grid.innerHTML += `
        <div class="form-group security-section-divider full-width">
            <div class="security-divider-label"><i class="fas fa-shield-alt"></i> Security Deposit (Optional)</div>
        </div>`;
    grid.innerHTML += createInput('f-security-total', 'Total Security Amount (PKR)', 'number', false, false);
    grid.innerHTML += createInput('f-security-monthly', 'Monthly Deduction (PKR)', 'number', false, false);

    // Wire dynamic widgets
    wirePhotoField();
    wireCnicField('f-cnic');
    wireInchargePicker();
}

/* ---- OVERRIDE: openEditForm to prefill new widgets ---- */
function openEditForm() {
    isEditMode = true;
    const title = currentCategory === 'Teaching' ? TL('Edit Teacher') : TL('Edit Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);

    const staff = staffData[currentCategory].find(s => s.id === currentProfileId);
    if (!staff) return;

    // Photo
    if (staff.photo) {
        _pendingPhoto = staff.photo;
        const prev = document.getElementById('f-photo-preview');
        if (prev) prev.innerHTML = `<img src="${SSX.url(staff.photo)}" alt="Staff photo">`;
    }

    // CNIC single input
    const cnicInput = document.getElementById('f-cnic');
    if (cnicInput) cnicInput.value = formatCnic(staff.cnic || '');

    // Show existing staff ID (read-only)
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = staff.id || '';

    // Common
    document.getElementById('f-name').value = staff.name || '';
    document.getElementById('f-gender').value = staff.gender || 'Male';
    document.getElementById('f-salary').value = staff.salary || '';
    document.getElementById('f-phone').value = staff.phone || '';
    document.getElementById('f-address').value = staff.address || '';

    if (currentCategory === 'Teaching') {
        document.getElementById('f-qualification').value = staff.qualification || '';
        document.getElementById('f-subjects').value = staff.subjects || '';
        document.getElementById('f-classes').value = staff.classes || '';
        document.getElementById('f-joined').value = staff.joined || '';

        // Incharge - re-render the picker with prefilled selections
        const pickerWrap = document.getElementById('f-incharge-picker');
        if (pickerWrap && pickerWrap.parentElement) {
            const formGroup = pickerWrap.parentElement;
            const tmp = document.createElement('div');
            tmp.innerHTML = buildInchargePicker(staff.incharge || '');
            const fresh = tmp.firstElementChild;
            formGroup.replaceWith(fresh);
            wireInchargePicker();
        }
    } else {
        document.getElementById('f-job').value = staff.job || '';
        document.getElementById('f-startTime').value = staff.startTime || '';
        document.getElementById('f-endTime').value = staff.endTime || '';
    }

    if (staff.securityTotal) document.getElementById('f-security-total').value = staff.securityTotal;
    if (staff.securityMonthly) document.getElementById('f-security-monthly').value = staff.securityMonthly;

    document.getElementById('form-modal').classList.remove('d-none');
}

/* ---- OVERRIDE: openAddForm to reset photo state ---- */
function openAddForm() {
    isEditMode = false;
    _pendingPhoto = '';
    const title = currentCategory === 'Teaching' ? TL('Add Teacher') : TL('Add Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);
    document.getElementById('staff-form').reset();
    // Show the auto-generated staff ID before saving
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = generateStaffId();
    document.getElementById('form-modal').classList.remove('d-none');
}

/* ---- OVERRIDE: handleFormSubmit to include photo, CNIC blocks, incharge picker ---- */
function handleFormSubmit(e) {
    e.preventDefault();

    let newData = {
        name: document.getElementById('f-name').value,
        gender: document.getElementById('f-gender').value,
        salary: document.getElementById('f-salary').value,
        phone: document.getElementById('f-phone').value,
        address: document.getElementById('f-address').value,
        photo: _pendingPhoto || '',
        cnic: readCnicField('f-cnic')
    };

    const secTotal = parseFloat(document.getElementById('f-security-total').value) || 0;
    const secMonthly = parseFloat(document.getElementById('f-security-monthly').value) || 0;
    if (secTotal > 0) {
        newData.securityTotal = secTotal;
        newData.securityMonthly = secMonthly > 0 ? secMonthly : 0;
        if (!isEditMode) newData.securityCollected = 0;
    } else {
        newData.securityTotal = 0;
        newData.securityMonthly = 0;
        if (!isEditMode) newData.securityCollected = 0;
    }

    if (currentCategory === 'Teaching') {
        newData.qualification = document.getElementById('f-qualification').value;
        newData.subjects = document.getElementById('f-subjects').value;
        newData.classes = document.getElementById('f-classes').value;
        newData.incharge = readInchargePicker();
        newData.joined = document.getElementById('f-joined').value;
        // Save first assignment as assignedClass/assignedSection for student management integration
        if (_inchargeAssignments.length > 0) {
            newData.assignedClass   = _inchargeAssignments[0].cls;
            newData.assignedSection = _inchargeAssignments[0].section || '';
        } else {
            newData.assignedClass   = '';
            newData.assignedSection = '';
        }
        // Store full list as JSON for multi-class teachers
        newData.inchargeAssignments = JSON.stringify(_inchargeAssignments);
    } else {
        newData.job = document.getElementById('f-job').value;
        newData.startTime = document.getElementById('f-startTime').value;
        newData.endTime = document.getElementById('f-endTime').value;
    }

    if (isEditMode) {
        let index = staffData[currentCategory].findIndex(s => s.id === currentProfileId);
        if (index > -1) {
            const existing = staffData[currentCategory][index];
            newData.securityCollected = existing.securityCollected || 0;
            staffData[currentCategory][index] = { ...existing, ...newData };
        }
        showProfileView(currentProfileId, currentCategory);
    } else {
        // Add new — use the ID shown in the form if still available, otherwise regenerate
        const displayedId = document.getElementById('f-staff-id')?.value || '';
        const allIds = []
            .concat(staffData['Teaching'] || [])
            .concat(staffData['Non-Teaching'] || [])
            .map(s => s.id);
        newData.id = resolveFreshStaffId(displayedId, allIds, newData.joined);
        newData.fines = 0;
        newData.type = currentCategory;
        staffData[currentCategory].push(newData);
    }

    const db = getGlobalData();
    db.staff = staffData;
    saveGlobalData(db);

    populateDirectory(currentCategory);
    loadStaffCounts(false);
    closeFormModal();
}

/* ---- OVERRIDE: showProfileView to show photo + incharge sections ---- */
function showProfileView(staffId, category) {
    const staff = staffData[category].find(s => s.id === staffId);
    if (!staff) return;

    currentProfileId = staff.id;

    const backBtn = document.querySelector('.profile-view .back-btn');
    backBtn.setAttribute('onclick', `showDirectoryView('${category}')`);

    document.getElementById('directory-view').classList.add('d-none');
    const profileView = document.getElementById('profile-view');
    profileView.classList.remove('d-none');
    profileView.classList.add('fade-in');
    setTimeout(() => profileView.classList.remove('fade-in'), 400);

    const nameParts = (staff.name || '?').split(' ');
    const initials = nameParts.length > 1 ? nameParts[0][0] + nameParts[1][0] : nameParts[0][0];

    // Avatar — photo if available, else initials
    const avatarEl = document.querySelector('.profile-avatar');
    const initialsEl = document.getElementById('profile-initials');
    initialsEl.textContent = initials.toUpperCase();
    // remove any previous img
    const oldImg = avatarEl.querySelector('img');
    if (oldImg) oldImg.remove();
    if (staff.photo) {
        avatarEl.classList.add('has-photo');
        const img = document.createElement('img');
        img.src = staff.photo;
        img.alt = staff.name || 'Staff photo';
        avatarEl.appendChild(img);
    } else {
        avatarEl.classList.remove('has-photo');
    }

    document.getElementById('profile-name').textContent = staff.name;
    document.getElementById('profile-id').textContent = staff.id;

    const grid = document.getElementById('profile-details-grid');
    grid.innerHTML = '';

    // SECURITY: escape stored staff data before it reaches innerHTML.
    const createItem = (label, val, fullWidth = false) => `
        <div class="detail-item ${fullWidth ? 'full-width' : ''}">
            <span class="detail-label">${TL(label)}</span>
            <span class="detail-value">${val ? SSValidate.escapeHtml(val) : '—'}</span>
        </div>`;

    if (category === 'Teaching') {
        grid.innerHTML += createItem('Qualification', staff.qualification);
        grid.innerHTML += createItem('Subjects', staff.subjects);
        grid.innerHTML += createItem('Classes', staff.classes);
        // Display incharge assignments nicely
        let inchargeDisplay = staff.incharge || '—';
        if (staff.inchargeAssignments) {
            try {
                const arr = JSON.parse(staff.inchargeAssignments);
                if (Array.isArray(arr) && arr.length) {
                    inchargeDisplay = arr.map(a => a.section ? `${a.cls} — Section ${a.section}` : a.cls).join(', ');
                }
            } catch(e) {}
        }
        grid.innerHTML += createItem('Class Incharge', inchargeDisplay, true);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Date Joined', staff.joined);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += buildSecurityHTML(staff);
    } else {
        grid.innerHTML += createItem('Job Title', staff.job);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Start Time', staff.startTime);
        grid.innerHTML += createItem('End Time', staff.endTime);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += buildSecurityHTML(staff);
    }
}

/* ---- OVERRIDE: populateDirectory to include avatar in name cell ---- */
/* ---- Role / Rank chip shown next to a staff member's name ---- */
function _staffRoleLabel(s, category) {
    if (!s) return '';
    const v = category === 'Teaching' ? (s.teacherRole || '') : (s.job || '');
    return String(v).trim();
}
function _staffRoleChipHTML(s, category) {
    const label = _staffRoleLabel(s, category);
    if (!label) return '';
    const cls = category === 'Teaching' ? 'staff-role-chip staff-role-teaching' : 'staff-role-chip staff-role-rank';
    return `<span class="${cls}">${SSValidate.escapeHtml(label)}</span>`;
}

function populateDirectory(category, filterText = '') {
    const thead = document.getElementById('directory-thead');
    const tbody = document.getElementById('directory-tbody');

    if (category === 'Teaching') {
        thead.innerHTML = `<tr>
            <th>Teacher ID</th><th>Teacher Name</th><th>Qualification</th>
            <th>Subjects</th><th>Classes</th><th>Class Incharge</th>
        </tr>`;
    } else {
        thead.innerHTML = `<tr>
            <th>Staff ID</th><th>Staff Name</th><th>Job Title</th>
            <th>Start Time</th><th>End Time</th>
        </tr>`;
    }

    tbody.innerHTML = '';
    const rawList = staffData[category] || [];
    const staffList = rawList.filter(s => {
        const looksNT = _looksNonTeachingMS(s);
        return category === 'Teaching' ? !looksNT : true;
    });
    const lowerFilter = filterText.toLowerCase();

    staffList.forEach(s => {
        const searchableText = Object.values(s).join(' ').toLowerCase();
        if (filterText && !searchableText.includes(lowerFilter)) return;

        const tr = document.createElement('tr');
        tr.onclick = () => showProfileView(s.id, category);

        const initials = (s.name || '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
        const avatarHTML = s.photo
            ? `<img class="row-avatar" src="${SSX.url(s.photo)}" alt="">`
            : `<span class="row-avatar-fallback">${initials}</span>`;

        // SECURITY: escape every stored field before it lands in
        // innerHTML — these are all values typed into the Add/Edit
        // Staff form (see createItem() above for the same treatment
        // on the profile view).
        const esc = SSValidate.escapeHtml;
        if (category === 'Teaching') {
            tr.innerHTML = `
                <td><span class="id-badge">${esc(s.id)}</span></td>
                <td class="td-bold">${avatarHTML}<span class="staff-name-wrap">${esc(s.name)}${_staffRoleChipHTML(s, 'Teaching')}</span></td>
                <td>${esc(s.qualification || '')}</td>
                <td>${esc(s.subjects || '')}</td>
                <td>${esc(s.classes || '')}</td>
                <td>${esc(s.incharge || '')}</td>
            `;
        } else {
            tr.innerHTML = `
                <td><span class="id-badge">${esc(s.id)}</span></td>
                <td class="td-bold">${avatarHTML}<span class="staff-name-wrap">${esc(s.name)}${_staffRoleChipHTML(s, 'Non-Teaching')}</span></td>
                <td>${esc(s.job || '')}</td>
                <td>${esc(s.startTime || '')}</td>
                <td>${esc(s.endTime || '')}</td>
            `;
        }
        // RESPONSIVE: tag each cell with its column header so the CSS can
        // turn rows into labelled cards on phones (see manage-staff.css).
        const _labels = Array.from(thead.querySelectorAll('th')).map(th => th.textContent.trim());
        Array.from(tr.children).forEach((td, i) => { if (_labels[i]) td.setAttribute('data-label', _labels[i]); });
        tbody.appendChild(tr);
    });
}

/* ============================================================
   ============================================================
   V2 UPGRADE BLOCK
   Uploads (200KB limit), conditional guardian field,
   dynamic class assignment tags, class-incharge toggle.
   Declared LAST so these definitions win.
   ============================================================
   ============================================================ */

const MAX_UPLOAD_BYTES = 200 * 1024;

/* Shared state for the new widgets */
let _pendingAgreement   = null;   // { name, type, data }
let _classAssignments   = [];     // [{ cls, section }]  (derived from subject assignments on save)
let _subjectAssignments = [];     // [{ subject, cls, section }]
let _guardianType       = 'Father';
let _inchargeOn         = false;

/* ---- Class/section source (Settings) ---- */
function getAssignClasses() {
    return getSettingsClasses();
}
function getSectionsFor(clsName) {
    const cfg = getAssignClasses().find(c => c.name === clsName);
    return (cfg && Array.isArray(cfg.sections)) ? cfg.sections.filter(Boolean) : [];
}
function _esc(v) {
    return SSX.esc(v);
}
function _fillSectionSelect(secSel, clsName, placeholder) {
    if (!secSel) return;
    if (!clsName) {
        secSel.innerHTML = `<option value="">${placeholder}</option>`;
        secSel.disabled = true;
        return;
    }
    const sections = getSectionsFor(clsName);
    if (!sections.length) {
        secSel.innerHTML = '<option value="">No sections</option>';
        secSel.disabled = true;
    } else {
        secSel.innerHTML = '<option value="">— Select Section —</option>' +
            sections.map(s => `<option value="${_esc(s)}">Section ${_esc(s)}</option>`).join('');
        secSel.disabled = false;
    }
}

/* ============================================
   FILE UPLOADS — 200KB LIMIT (non-image files, e.g. PDF agreements)
   ============================================ */
function _setUploadError(errorElId, msg) {
    const el = document.getElementById(errorElId);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('visible', !!msg);
}
function _isOverLimit(file) {
    return !!file && file.size > MAX_UPLOAD_BYTES;
}
function _kb(bytes) {
    return Math.round(bytes / 1024) + 'KB';
}

/* ============================================
   IMAGE AUTO-OPTIMIZATION — every uploaded photo/agreement image is
   re-encoded client-side to land at ~TARGET_IMAGE_BYTES (40KB) before it's
   ever turned into a data URL, so what actually gets stored in the DB
   (Staff.photo / agreement.data, both LONGTEXT) is always small — no more
   raw multi-MB camera photos bloating the staff table.
   ============================================ */
const TARGET_IMAGE_BYTES  = 40 * 1024;  // ~40KB target for stored images
const MAX_IMAGE_DIMENSION = 900;        // starting max width/height (px) before compression

function _loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
        img.src = url;
    });
}

// Approximate decoded byte size of a base64 data URL (base64 is ~4/3 the size of the raw bytes)
function _dataURLBytes(dataURL) {
    const base64 = (dataURL.split(',')[1]) || '';
    return Math.floor(base64.length * 3 / 4);
}

/**
 * Compress an image File down to roughly `targetBytes` by iteratively
 * lowering JPEG quality and, if quality alone isn't enough, shrinking the
 * pixel dimensions and trying again. Resolves to a JPEG data URL string.
 */
async function compressImageToTarget(file, targetBytes = TARGET_IMAGE_BYTES) {
    const img = await _loadImageFromFile(file);

    let width  = img.naturalWidth  || img.width;
    let height = img.naturalHeight || img.height;

    if (Math.max(width, height) > MAX_IMAGE_DIMENSION) {
        const scale = MAX_IMAGE_DIMENSION / Math.max(width, height);
        width  = Math.round(width  * scale);
        height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    let bestDataURL = '';
    let totalAttempts = 0;
    const MAX_ATTEMPTS = 25;

    while (totalAttempts < MAX_ATTEMPTS && width >= 40 && height >= 40) {
        canvas.width = width;
        canvas.height = height;
        // JPEG has no alpha channel — flatten transparent PNGs onto white first
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.85;
        let hitTarget = false;
        while (quality >= 0.1 && totalAttempts < MAX_ATTEMPTS) {
            bestDataURL = canvas.toDataURL('image/jpeg', quality);
            totalAttempts++;
            if (_dataURLBytes(bestDataURL) <= targetBytes) {
                hitTarget = true;
                break;
            }
            quality -= 0.1;
        }

        if (hitTarget) return bestDataURL;

        // Still too big even at lowest quality — shrink dimensions and retry
        width  = Math.round(width  * 0.8);
        height = Math.round(height * 0.8);
    }

    // Best effort: return whatever the smallest attempt produced
    return bestDataURL;
}

/* ---- Staff photo (override) ---- */
function buildPhotoField(existing = '') {
    _pendingPhoto = existing || '';
    const inner = existing
        ? `<img src="${_esc(existing)}" alt="Staff photo">`
        : `<i class="fas fa-user"></i>`;
    return `
    <div class="form-group full-width photo-upload-group">
        <div class="photo-upload-preview" id="f-photo-preview">${inner}</div>
        <div class="photo-upload-actions">
            <label for="f-photo" class="btn-photo-pick"><i class="fas fa-camera"></i> ${TL('Choose Photo')}</label>
            <input type="file" id="f-photo" accept="image/*">
            <button type="button" class="btn-photo-remove" onclick="clearStaffPhoto()"><i class="fas fa-times"></i> ${TL('Remove')}</button>
            <div class="upload-hint">${TL('JPG / PNG — auto-optimized to ~40KB')}</div>
            <div class="upload-error" id="f-photo-error"></div>
        </div>
    </div>`;
}
function wirePhotoField() {
    const input = document.getElementById('f-photo');
    if (!input) return;
    input.addEventListener('change', async (e) => {
        _setUploadError('f-photo-error', '');
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (!/^image\//.test(file.type)) {
            input.value = '';
            _setUploadError('f-photo-error', 'Please choose an image file (JPG or PNG).');
            return;
        }
        const prev = document.getElementById('f-photo-preview');
        if (prev) prev.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
        try {
            _pendingPhoto = await compressImageToTarget(file);
            if (prev) prev.innerHTML = `<img src="${SSX.url(_pendingPhoto)}" alt="Staff photo">`;
        } catch (err) {
            input.value = '';
            if (prev) prev.innerHTML = '<i class="fas fa-user"></i>';
            _setUploadError('f-photo-error', 'Could not process that image. Please try another file.');
        }
    });
}
function clearStaffPhoto() {
    _pendingPhoto = '';
    const prev = document.getElementById('f-photo-preview');
    if (prev) prev.innerHTML = '<i class="fas fa-user"></i>';
    const input = document.getElementById('f-photo');
    if (input) input.value = '';
    _setUploadError('f-photo-error', '');
}

/* ---- Staff agreement ---- */
function buildAgreementField(existing = null) {
    _pendingAgreement = existing || null;
    return `
    <div class="form-group full-width agreement-upload-group" data-feature="staff_agreement_pic">
        <label>${TL('Staff Agreement')}</label>
        <div class="agreement-row">
            <label for="f-agreement" class="btn-photo-pick"><i class="fas fa-file-upload"></i> ${TL('Choose File')}</label>
            <input type="file" id="f-agreement" accept="application/pdf,image/*">
            <span class="agreement-file-name" id="f-agreement-name">${_pendingAgreement ? _esc(_pendingAgreement.name) : TL('No file selected')}</span>
            <button type="button" class="btn-photo-remove" onclick="clearStaffAgreement()"><i class="fas fa-times"></i> ${TL('Remove')}</button>
        </div>
        <div class="upload-hint">${TL('PDF (max 200KB), or JPG/PNG — auto-optimized to ~40KB')}</div>
        <div class="upload-error" id="f-agreement-error"></div>
    </div>`;
}
function wireAgreementField() {
    const input = document.getElementById('f-agreement');
    if (!input) return;
    input.addEventListener('change', async (e) => {
        _setUploadError('f-agreement-error', '');
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const isImage = /^image\//.test(file.type);
        const isPdf = file.type === 'application/pdf';
        if (!isImage && !isPdf) {
            input.value = '';
            _setUploadError('f-agreement-error', 'Unsupported file type. Upload a PDF or an image.');
            return;
        }

        const nameEl = document.getElementById('f-agreement-name');

        if (isImage) {
            // Agreement photos (e.g. a snapped picture of a signed page) get
            // the same auto-optimization as the staff photo.
            if (nameEl) nameEl.textContent = 'Optimizing…';
            try {
                const data = await compressImageToTarget(file);
                _pendingAgreement = { name: file.name, type: 'image/jpeg', data };
                if (nameEl) nameEl.textContent = file.name;
            } catch (err) {
                input.value = '';
                if (nameEl) nameEl.textContent = TL('No file selected');
                _setUploadError('f-agreement-error', 'Could not process that image. Please try another file.');
            }
            return;
        }

        // PDF — not something we can safely re-encode client-side, so keep
        // the existing hard size cap instead of trying to compress it.
        if (_isOverLimit(file)) {
            input.value = '';
            _setUploadError('f-agreement-error', `File too large (${_kb(file.size)}). Maximum size is 200KB.`);
            return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
            _pendingAgreement = { name: file.name, type: file.type, data: ev.target.result };
            if (nameEl) nameEl.textContent = file.name;
        };
        reader.readAsDataURL(file);
    });
}
function clearStaffAgreement() {
    _pendingAgreement = null;
    const input = document.getElementById('f-agreement');
    if (input) input.value = '';
    const nameEl = document.getElementById('f-agreement-name');
    if (nameEl) nameEl.textContent = TL('No file selected');
    _setUploadError('f-agreement-error', '');
}

/* ============================================
   GENDER + CONDITIONAL GUARDIAN FIELD
   ============================================ */
function buildGenderField(value = 'Male') {
    return `
    <div class="form-group">
        <label for="f-gender">${TL('Gender')}</label>
        <select id="f-gender" name="f-gender" onchange="onGenderChange()">
            <option value="Male"${value === 'Male' ? ' selected' : ''}>${TL('Male')}</option>
            <option value="Female"${value === 'Female' ? ' selected' : ''}>${TL('Female')}</option>
            <option value="Other"${value === 'Other' ? ' selected' : ''}>${TL('Other')}</option>
        </select>
    </div>`;
}
function buildGuardianField(type = 'Father', name = '') {
    _guardianType = (type === 'Husband') ? 'Husband' : 'Father';
    return `
    <div class="form-group guardian-group" id="f-guardian-group">
        <div class="guardian-toggle collapsible" id="f-guardian-toggle">
            <button type="button" class="guardian-opt${_guardianType === 'Father' ? ' active' : ''}"
                    id="f-guardian-opt-father" onclick="setGuardianType('Father')">${TL('Father Name')}</button>
            <button type="button" class="guardian-opt${_guardianType === 'Husband' ? ' active' : ''}"
                    id="f-guardian-opt-husband" onclick="setGuardianType('Husband')">${TL('Husband Name')}</button>
        </div>
        <label for="f-guardian-name" id="f-guardian-label">${TL(_guardianType + ' Name')}</label>
        <input type="text" id="f-guardian-name" name="f-guardian-name" value="${_esc(name)}">
    </div>`;
}
function setGuardianType(type) {
    _guardianType = (type === 'Husband') ? 'Husband' : 'Father';
    const label = document.getElementById('f-guardian-label');
    if (label) label.textContent = TL(_guardianType + ' Name');
    const input = document.getElementById('f-guardian-name');
    if (input) input.placeholder = TL('Enter ' + _guardianType.toLowerCase() + ' name');
    const f = document.getElementById('f-guardian-opt-father');
    const h = document.getElementById('f-guardian-opt-husband');
    if (f) f.classList.toggle('active', _guardianType === 'Father');
    if (h) h.classList.toggle('active', _guardianType === 'Husband');
}
function onGenderChange() {
    const gender = (document.getElementById('f-gender') || {}).value || 'Male';
    const toggle = document.getElementById('f-guardian-toggle');
    if (!toggle) return;
    const isFemale = gender === 'Female';
    toggle.classList.toggle('open', isFemale);
    if (!isFemale) setGuardianType('Father');
}

/* ============================================
   SUBJECT -> CLASS ASSIGNMENT (green tags)
   Every subject a teacher teaches must be tied to the class (and
   section) it is taught in. Stored as `subjectAssignments`, a JSON
   array of { subject, cls, section }. `subjects`, `classes` and
   `classAssignments` are derived from it on save, so everything that
   already reads those (attendance, certificates, portal) keeps working.
   ============================================ */
const SUBJECT_NAME_PATTERN = /^[\p{L}\p{M}0-9 .&'()\-\/+]+$/u;

function _parseAssignArray(v) {
    try {
        const a = typeof v === 'string' ? JSON.parse(v || '[]') : v;
        return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
}
function _splitClassLabel(label) {
    const parts = String(label || '').trim().split(/\s+-\s+/);
    return { cls: (parts[0] || '').trim(), section: (parts[1] || '').trim() };
}
function _sameAssignment(a, b) {
    return String(a.subject || '').toLowerCase() === String(b.subject || '').toLowerCase()
        && String(a.cls || '').toLowerCase() === String(b.cls || '').toLowerCase()
        && String(a.section || '').toLowerCase() === String(b.section || '').toLowerCase();
}

/* Build the editable list for a staff record. Records saved before this
   feature only have a plain `subjects` string plus a separate class list;
   those are expanded to subject x class (which is exactly how the portal
   treated them) so the admin can trim them to what is really taught. */
function loadSubjectAssignments(staff) {
    staff = staff || {};
    const out = [];
    const push = a => { if (!out.some(x => _sameAssignment(x, a))) out.push(a); };

    _parseAssignArray(staff.subjectAssignments).forEach(a => {
        if (a && (a.subject || a.cls)) {
            push({ subject: String(a.subject || '').trim(), cls: String(a.cls || '').trim(), section: String(a.section || '').trim() });
        }
    });
    if (out.length) return out;

    const subs = String(staff.subjects || '').split(',').map(x => x.trim()).filter(Boolean);
    let classes = _parseAssignArray(staff.classAssignments)
        .filter(a => a && a.cls).map(a => ({ cls: String(a.cls).trim(), section: String(a.section || '').trim() }));
    if (!classes.length) {
        classes = String(staff.classes || '').split(',').map(x => x.trim()).filter(Boolean).map(_splitClassLabel);
    }
    if (subs.length && classes.length) {
        subs.forEach(sub => classes.forEach(c => push({ subject: sub, cls: c.cls, section: c.section })));
    } else if (subs.length) {
        subs.forEach(sub => push({ subject: sub, cls: '', section: '' }));
    } else {
        classes.forEach(c => push({ subject: '', cls: c.cls, section: c.section }));
    }
    return out;
}

function _knownSubjectNames() {
    const seen = {}, list = [];
    (staffData['Teaching'] || []).forEach(t => {
        String(t.subjects || '').split(',').map(x => x.trim()).filter(Boolean).forEach(n => {
            if (!seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; list.push(n); }
        });
    });
    return list.sort((a, b) => a.localeCompare(b));
}

function buildSubjectClassPicker(list) {
    _subjectAssignments = Array.isArray(list) ? list.slice() : [];
    const classes = getAssignClasses();
    return `
    <div class="form-group full-width class-assign-group" id="f-classassign-group">
        <label>Subjects &amp; Classes</label>
        <div class="subject-assign-list" id="f-class-tags">${_renderSubjectAssignments(true)}</div>
        ${classes.length ? `
        <button type="button" class="add-class-btn" onclick="toggleClassAssignBox()">
            <i class="fas fa-plus"></i> Add Subject
        </button>
        <div class="class-assign-box collapsible" id="f-classassign-box">
            <div class="class-assign-row subject-assign-row">
                <div>
                    <span class="assign-select-label">Subject</span>
                    <input type="text" id="f-assign-subject" list="f-assign-subject-list" maxlength="50"
                           placeholder="e.g. Mathematics" autocomplete="off"
                           onkeydown="if(event.key==='Enter'){event.preventDefault();addSubjectAssignment();}">
                    <datalist id="f-assign-subject-list">${_knownSubjectNames().map(n => `<option value="${_esc(n)}"></option>`).join('')}</datalist>
                </div>
                <div>
                    <span class="assign-select-label">Class</span>
                    <select id="f-assign-cls" onchange="onAssignClassChange()">
                        <option value="">— Select Class —</option>
                        ${classes.map(c => `<option value="${_esc(c.name)}">${_esc(c.name)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <span class="assign-select-label">Section</span>
                    <select id="f-assign-sec" disabled>
                        <option value="">— Select Class first —</option>
                    </select>
                </div>
                <button type="button" class="assign-add-btn" onclick="addSubjectAssignment()">Add</button>
            </div>
            <div class="upload-error" id="f-assign-error"></div>
            <p class="assign-hint">Choose the class this teacher will teach the subject in. Add the same subject again for each additional class.</p>
        </div>` : '<span class="incharge-no-assignment">No classes defined in Settings yet — add classes in Settings before assigning subjects.</span>'}
    </div>`;
}

function _assignTagText(a) {
    if (!a.cls) return 'Class not set';
    return a.section ? `${_esc(a.cls)} — ${_esc(a.section)}` : _esc(a.cls);
}
function _groupSubjectAssignments(list) {
    const groups = [];
    list.forEach((a, i) => {
        const key = String(a.subject || '').toLowerCase();
        let g = groups.find(x => x.key === key);
        if (!g) { g = { key, subject: a.subject || '', items: [] }; groups.push(g); }
        g.items.push({ a, i });
    });
    return groups;
}
function _renderSubjectAssignments(editable) {
    if (!_subjectAssignments.length) {
        return '<span class="incharge-no-assignment">No subject assigned yet.</span>';
    }
    return _groupSubjectAssignments(_subjectAssignments).map(g => `
        <div class="subject-group">
            <span class="subject-group-name">${g.subject ? _esc(g.subject) : '<em>No subject</em>'}</span>
            <span class="class-tags">${g.items.map(({ a, i }) => {
                const bad = !a.cls || !a.subject;
                return `<span class="class-tag${bad ? ' incomplete' : ''}"
                    ${bad ? `onclick="fixSubjectAssignment(${i})" title="Click to complete"` : ''}>${_assignTagText(a)}<button type="button" class="class-tag-remove"
                    onclick="event.stopPropagation();removeSubjectAssignment(${i})" title="Remove">&times;</button></span>`;
            }).join('')}</span>
        </div>`).join('');
}
function _refreshClassTags() {
    const el = document.getElementById('f-class-tags');
    if (el) el.innerHTML = _renderSubjectAssignments(true);
}
function toggleClassAssignBox(force) {
    const box = document.getElementById('f-classassign-box');
    if (!box) return;
    const open = (typeof force === 'boolean') ? force : !box.classList.contains('open');
    box.classList.toggle('open', open);
    if (open) { const i = document.getElementById('f-assign-subject'); if (i && !i.value) i.focus(); }
}
function onAssignClassChange() {
    const clsSel = document.getElementById('f-assign-cls');
    const secSel = document.getElementById('f-assign-sec');
    _fillSectionSelect(secSel, clsSel ? clsSel.value : '', '— Select Class first —');
    if (clsSel && clsSel.value && secSel && getSectionsFor(clsSel.value).length > 1) {
        secSel.insertBefore(new Option('All sections', '__all__'), secSel.options[1]);
    }
}
function addSubjectAssignment() {
    const subInput = document.getElementById('f-assign-subject');
    const clsSel = document.getElementById('f-assign-cls');
    const secSel = document.getElementById('f-assign-sec');
    _setUploadError('f-assign-error', '');

    const check = SSValidate.validate(
        { subject: subInput ? subInput.value : '' },
        { subject: SSValidate.rules.text({ required: true, maxLength: 50, label: 'Subject',
            pattern: SUBJECT_NAME_PATTERN, patternMessage: 'Subject can only contain letters, numbers and basic punctuation (no commas).' }) }
    );
    if (!check.ok) {
        _setUploadError('f-assign-error', Object.values(check.errors).find(Boolean) || 'Enter the subject.');
        return;
    }
    let subject = check.values.subject;
    if (!clsSel || !clsSel.value) {
        _setUploadError('f-assign-error', 'Select the class this subject will be taught in.');
        return;
    }
    // Re-use the spelling already on this teacher / school so "maths" and "Maths" don't split.
    const existing = _subjectAssignments.find(a => a.subject && a.subject.toLowerCase() === subject.toLowerCase());
    if (existing) subject = existing.subject;

    const cls = clsSel.value;
    const sections = getSectionsFor(cls);
    let targets;
    if (!sections.length) {
        targets = [''];
    } else {
        const picked = secSel ? secSel.value : '';
        if (!picked) { _setUploadError('f-assign-error', 'Select the section.'); return; }
        targets = picked === '__all__' ? sections.slice() : [picked];
    }

    let added = 0;
    targets.forEach(section => {
        const entry = { subject, cls, section };
        if (_subjectAssignments.some(a => _sameAssignment(a, entry))) return;
        // This completes an earlier incomplete entry (subject w/o class, or class w/o subject).
        _subjectAssignments = _subjectAssignments.filter(a =>
            !((!a.cls && a.subject.toLowerCase() === subject.toLowerCase()) ||
              (!a.subject && a.cls === cls && a.section === section)));
        _subjectAssignments.push(entry);
        added++;
    });
    if (!added) { _setUploadError('f-assign-error', 'This subject is already assigned to that class.'); return; }

    _refreshClassTags();
    clsSel.value = '';
    _fillSectionSelect(secSel, '', '— Select Class first —');
    // keep the subject typed so more classes can be added quickly
}
function removeSubjectAssignment(idx) {
    _subjectAssignments.splice(idx, 1);
    _refreshClassTags();
}
function fixSubjectAssignment(idx) {
    const a = _subjectAssignments[idx];
    if (!a) return;
    toggleClassAssignBox(true);
    const subInput = document.getElementById('f-assign-subject');
    const clsSel = document.getElementById('f-assign-cls');
    if (subInput) subInput.value = a.subject || '';
    if (clsSel && a.cls) { clsSel.value = a.cls; onAssignClassChange(); }
}
/* Returns an error message, or '' when the subject/class list is ready to save. */
function validateSubjectAssignments() {
    const pending = ((document.getElementById('f-assign-subject') || {}).value || '').trim();
    if (pending) {
        return `"${_esc(pending)}" has not been added yet. Select its class and press <b>Add</b> (or clear the subject box).`;
    }
    const bad = _subjectAssignments.find(a => !a.subject || !a.cls);
    if (bad) {
        return bad.subject
            ? `Select the class for <b>${_esc(bad.subject)}</b> (or remove it).`
            : `Enter the subject taught in <b>${_esc(bad.cls)}</b> (or remove it).`;
    }
    return '';
}
/* Everything the rest of the app reads, derived from the subject/class pairs. */
function readSubjectAssignmentFields() {
    const list = _subjectAssignments.filter(a => a.subject && a.cls)
        .map(a => ({ subject: a.subject, cls: a.cls, section: a.section || '' }));
    const subjects = [], seenSub = {};
    const classes = [], seenCls = {};
    list.forEach(a => {
        const sk = a.subject.toLowerCase();
        if (!seenSub[sk]) { seenSub[sk] = 1; subjects.push(a.subject); }
        const ck = (a.cls + '|' + a.section).toLowerCase();
        if (!seenCls[ck]) { seenCls[ck] = 1; classes.push({ cls: a.cls, section: a.section }); }
    });
    _classAssignments = classes;
    return {
        subjects: subjects.join(', '),
        classes: classes.map(c => c.section ? `${c.cls} - ${c.section}` : c.cls).join(', '),
        classAssignments: JSON.stringify(classes),
        subjectAssignments: JSON.stringify(list)
    };
}
function readClassAssignments() { return readSubjectAssignmentFields().classes; }
/* Read-only version for the profile view. */
function buildSubjectClassReadonly(staff) {
    const list = loadSubjectAssignments(staff);
    if (!list.length) return '';
    return `<div class="subject-assign-list readonly">` + _groupSubjectAssignments(list).map(g => `
        <div class="subject-group">
            <span class="subject-group-name">${g.subject ? _esc(g.subject) : '<em>No subject</em>'}</span>
            <span class="class-tags readonly">${g.items.map(({ a }) =>
                `<span class="class-tag static${(!a.cls || !a.subject) ? ' incomplete' : ''}">${_assignTagText(a)}</span>`).join('')}</span>
        </div>`).join('') + `</div>`;
}

/* ============================================
   CLASS INCHARGE TOGGLE
   ============================================ */
function buildInchargePicker(existingCls = '', existingSec = '') {
    _inchargeOn = !!existingCls;
    _inchargeAssignments = _inchargeOn ? [{ cls: existingCls, section: existingSec || '' }] : [];
    const classes = getAssignClasses();
    return `
    <div class="form-group full-width incharge-group" id="f-incharge-group">
        <label class="incharge-switch">
            <input type="checkbox" id="f-incharge-toggle" ${_inchargeOn ? 'checked' : ''} onchange="onInchargeToggle()">
            <span class="incharge-switch-track"><span class="incharge-switch-thumb"></span></span>
            <span class="incharge-switch-text">Make Class Incharge</span>
        </label>
        <div class="incharge-fields collapsible${_inchargeOn ? ' open' : ''}" id="f-incharge-fields">
            <div class="class-assign-row">
                <div>
                    <span class="assign-select-label">Class</span>
                    <select id="f-incharge-cls" onchange="onInchargeClsChange()">
                        <option value="">— Select Class —</option>
                        ${classes.map(c => `<option value="${_esc(c.name)}"${c.name === existingCls ? ' selected' : ''}>${_esc(c.name)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <span class="assign-select-label">Section</span>
                    <select id="f-incharge-sec" disabled>
                        <option value="">— Select Class first —</option>
                    </select>
                </div>
            </div>
        </div>
    </div>`;
}
function wireInchargePicker(existingCls = '', existingSec = '') {
    if (existingCls) {
        _fillSectionSelect(document.getElementById('f-incharge-sec'), existingCls, '— Select Class first —');
        const secSel = document.getElementById('f-incharge-sec');
        if (secSel && existingSec) secSel.value = existingSec;
    }
}
function onInchargeToggle() {
    const cb = document.getElementById('f-incharge-toggle');
    const box = document.getElementById('f-incharge-fields');
    _inchargeOn = !!(cb && cb.checked);
    if (box) box.classList.toggle('open', _inchargeOn);
}
function onInchargeClsChange() {
    const clsSel = document.getElementById('f-incharge-cls');
    _fillSectionSelect(document.getElementById('f-incharge-sec'), clsSel ? clsSel.value : '', '— Select Class first —');
}
function readIncharge() {
    if (!_inchargeOn) return { cls: '', section: '', label: '' };
    const cls = (document.getElementById('f-incharge-cls') || {}).value || '';
    const secSel = document.getElementById('f-incharge-sec');
    const section = (secSel && !secSel.disabled) ? (secSel.value || '') : '';
    return { cls, section, label: cls ? (section ? `${cls} - ${section}` : cls) : '' };
}

/* ---- OVERRIDE: renderFormFields ---- */
function renderFormFields(category) {
    const grid = document.getElementById('form-dynamic-fields');
    grid.innerHTML = '';

    const createInput = (id, label, type='text', fullWidth=false, required=true, readonly=false) => `
        <div class="form-group ${fullWidth ? 'full-width' : ''}">
            <label for="${SSX.esc(id)}">${TL(label)}</label>
            <input type="${SSX.esc(type)}" id="${SSX.esc(id)}" name="${SSX.esc(id)}" ${required ? 'required' : ''} ${type === 'number' ? 'min="0"' : ''} ${readonly ? 'readonly' : ''}>
        </div>`;

    let html = buildPhotoField('');

    if (category === 'Teaching') {
        html += createInput('f-staff-id', 'Teacher ID', 'text', false, false, true);
        html += createInput('f-name', 'Teacher Name');
        html += buildGenderField('Male');
        html += buildGuardianField('Father', '');
        html += createInput('f-qualification', 'Qualification');
        html += createInput('f-teacher-role', 'Role (optional)', 'text', false, false);
        html += buildSubjectClassPicker([]);
        html += buildInchargePicker('', '');
        html += createInput('f-salary', 'Salary', 'number');
        html += createInput('f-joined', 'Date Joined', 'date');
        html += `
            <div class="form-group full-width">
                <label for="f-cnic">${TL('CNIC (Pakistani 13-digit)')}</label>
                ${buildCnicField('f-cnic')}
            </div>`;
        html += createInput('f-phone', 'Phone Number');
        html += createInput('f-address', 'Address', 'text', true);
    } else {
        html += createInput('f-staff-id', 'Staff ID', 'text', false, false, true);
        html += createInput('f-name', 'Staff Name');
        html += buildGenderField('Male');
        html += buildGuardianField('Father', '');
        html += createInput('f-job', 'Job Title / Rank');
        html += createInput('f-startTime', 'Start Time', 'time');
        html += createInput('f-endTime', 'End Time', 'time');
        html += createInput('f-joined', 'Date Joined', 'date', false, false);
        html += createInput('f-salary', 'Salary', 'number');
        html += `
            <div class="form-group full-width">
                <label for="f-cnic">${TL('CNIC (Pakistani 13-digit)')}</label>
                ${buildCnicField('f-cnic')}
            </div>`;
        html += createInput('f-phone', 'Phone Number');
        html += createInput('f-address', 'Address', 'text', true);
    }

    html += buildAgreementField(null);

    html += `
        <div class="form-group security-section-divider full-width">
            <div class="security-divider-label"><i class="fas fa-shield-alt"></i> Security Deposit (Optional)</div>
        </div>`;
    html += createInput('f-security-total', 'Total Security Amount (PKR)', 'number', false, false);
    html += createInput('f-security-monthly', 'Monthly Deduction (PKR)', 'number', false, false);

    grid.innerHTML = html;

    wirePhotoField();
    wireAgreementField();
    wireCnicField('f-cnic');
    wireInchargePicker();
    onGenderChange();

    // Re-apply plan feature locks — this markup (incl. the Staff Agreement
    // upload, data-feature="staff_agreement_pic") is rebuilt from scratch
    // every time this function runs, so the lock has to be re-applied too.
    applyFeatureLocks();
}

/* ---- OVERRIDE: openAddForm ---- */
function openAddForm() {
    // Staff limit enforcement: once the school has hit School.staffLimit
    // (Teaching + Non-Teaching combined), block the form entirely and just
    // explain why — no silent no-op.
    const limitInfo = getStaffLimitInfo();
    if (limitInfo && limitInfo.isFull) {
        showToast(
            `This school has reached its staff limit (${limitInfo.used}/${limitInfo.limit}). Ask the Super Admin to raise the plan's staff limit to add more.`,
            'error',
            'Staff limit reached'
        );
        return;
    }

    isEditMode = false;
    _pendingPhoto = '';
    _pendingAgreement = null;
    _classAssignments = [];
    _subjectAssignments = [];
    _inchargeOn = false;
    const title = currentCategory === 'Teaching' ? TL('Add Teacher') : TL('Add Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);
    // Show the auto-generated staff ID before saving
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = generateStaffId();
    document.getElementById('form-modal').classList.remove('d-none');
}

/* ---- OVERRIDE: openEditForm ---- */
function openEditForm() {
    isEditMode = true;
    const title = currentCategory === 'Teaching' ? TL('Edit Teacher') : TL('Edit Non-Teaching Staff');
    document.getElementById('form-modal-title').textContent = title;
    renderFormFields(currentCategory);

    const staff = _getStaff(currentCategory, currentProfileId);
    if (!staff) return;

    // Photo
    if (staff.photo) {
        _pendingPhoto = staff.photo;
        const prev = document.getElementById('f-photo-preview');
        if (prev) prev.innerHTML = `<img src="${SSX.url(staff.photo)}" alt="Staff photo">`;
    }

    // Agreement
    if (staff.agreement && staff.agreement.data) {
        _pendingAgreement = staff.agreement;
        const nameEl = document.getElementById('f-agreement-name');
        if (nameEl) nameEl.textContent = staff.agreement.name || 'Agreement file';
    }

    const cnicInput = document.getElementById('f-cnic');
    if (cnicInput) cnicInput.value = formatCnic(staff.cnic || '');

    // Show existing staff ID (read-only)
    const idField = document.getElementById('f-staff-id');
    if (idField) idField.value = staff.id || '';

    document.getElementById('f-name').value    = staff.name || '';
    document.getElementById('f-gender').value  = staff.gender || 'Male';
    document.getElementById('f-salary').value  = staff.salary || '';
    document.getElementById('f-phone').value   = staff.phone || '';
    document.getElementById('f-address').value = staff.address || '';

    // Guardian
    onGenderChange();
    setGuardianType(staff.guardianType || 'Father');
    const gName = document.getElementById('f-guardian-name');
    if (gName) gName.value = staff.guardianName || '';

    if (currentCategory === 'Teaching') {
        document.getElementById('f-qualification').value = staff.qualification || '';
        const _trEl = document.getElementById('f-teacher-role'); if (_trEl) _trEl.value = staff.teacherRole || '';
        document.getElementById('f-joined').value = staff.joined || '';

        // Subjects & the classes they are taught in
        const assignGroup = document.getElementById('f-classassign-group');
        if (assignGroup) {
            const tmp = document.createElement('div');
            tmp.innerHTML = buildSubjectClassPicker(loadSubjectAssignments(staff));
            assignGroup.replaceWith(tmp.firstElementChild);
        }

        // Incharge
        const inchargeGroup = document.getElementById('f-incharge-group');
        if (inchargeGroup) {
            const tmp2 = document.createElement('div');
            tmp2.innerHTML = buildInchargePicker(staff.assignedClass || '', staff.assignedSection || '');
            inchargeGroup.replaceWith(tmp2.firstElementChild);
            wireInchargePicker(staff.assignedClass || '', staff.assignedSection || '');
        }
    } else {
        document.getElementById('f-job').value = staff.job || '';
        document.getElementById('f-startTime').value = staff.startTime || '';
        document.getElementById('f-endTime').value = staff.endTime || '';
        const _nj = document.getElementById('f-joined'); if (_nj) _nj.value = staff.joined || '';
    }

    if (staff.securityTotal) document.getElementById('f-security-total').value = staff.securityTotal;
    if (staff.securityMonthly) document.getElementById('f-security-monthly').value = staff.securityMonthly;

    document.getElementById('form-modal').classList.remove('d-none');
}

/* SECURITY: shared schema validation (allow-list text + length
   limits) for every free-typed staff field, per OWASP Input
   Validation Cheat Sheet — same library/pattern used on the login
   and student-admission forms. Dropdowns (gender, guardian type,
   category) are left to the existing <select> constraints. */
const STAFF_FORM_SCHEMA = {
    name:          SSValidate.rules.name({ required: true, maxLength: 80, label: "Staff name" }),
    guardianName:  SSValidate.rules.name({ required: false, maxLength: 80, label: "Guardian name" }),
    phone:         SSValidate.rules.phone({ required: true, label: "Phone number" }),
    address:       SSValidate.rules.address({ required: false, maxLength: 300, label: "Address" }),
    salary:        SSValidate.rules.money({ required: false, max: 100000000, label: "Salary" }),
    qualification: SSValidate.rules.text({ required: false, maxLength: 150, label: "Qualification" }),
    subjects:      SSValidate.rules.text({ required: false, maxLength: 200, label: "Subjects" }),
    job:           SSValidate.rules.text({ required: false, maxLength: 100, label: "Job title / rank" }),
    teacherRole:   SSValidate.rules.text({ required: false, maxLength: 100, label: "Role" }),
};

/* ---- OVERRIDE: handleFormSubmit ---- */
function handleFormSubmit(e) {
    e.preventDefault();

    const _pw = ((document.getElementById('f-portal-password') || {}).value || '').trim();
    if (_pw && _pw.length < 6) { alert('Teacher portal password must be at least 6 characters.'); return; }

    // A subject must always come with the class it is taught in.
    if (currentCategory === 'Teaching') {
        const assignError = validateSubjectAssignments();
        if (assignError) { showToast(assignError, 'error', 'Subject needs a class'); return; }
    }

    const guardianInput = document.getElementById('f-guardian-name');

    // SECURITY: validate the free-typed fields before they're merged
    // into newData / sent to apiSaveStaff(). Rejects (does not
    // silently truncate) invalid input and reuses the page's own
    // showToast() so the failure reads like every other validation
    // message already on this page.
    const staffCheck = SSValidate.validate(
        {
            name: document.getElementById('f-name').value,
            guardianName: guardianInput ? guardianInput.value : '',
            phone: document.getElementById('f-phone').value,
            address: document.getElementById('f-address').value,
            salary: document.getElementById('f-salary').value,
            qualification: currentCategory === 'Teaching' ? document.getElementById('f-qualification').value : '',
            job: currentCategory !== 'Teaching' ? document.getElementById('f-job').value : '',
            teacherRole: currentCategory === 'Teaching' ? ((document.getElementById('f-teacher-role') || {}).value || '') : '',
        },
        STAFF_FORM_SCHEMA
    );
    if (!staffCheck.ok) {
        const firstError = Object.values(staffCheck.errors).find(Boolean);
        showToast(firstError, 'error', 'Check the form');
        return;
    }

    let newData = {
        name: staffCheck.values.name,
        gender: document.getElementById('f-gender').value,
        guardianType: _guardianType,
        guardianName: staffCheck.values.guardianName,
        salary: document.getElementById('f-salary').value,
        phone: staffCheck.values.phone,
        address: staffCheck.values.address,
        photo: _pendingPhoto || '',
        agreement: _pendingAgreement || null,
        cnic: readCnicField('f-cnic')
    };
    // Backwards compatible alias
    newData.fatherName = _guardianType === 'Father' ? newData.guardianName : '';

    const secTotal = parseFloat(document.getElementById('f-security-total').value) || 0;
    const secMonthly = parseFloat(document.getElementById('f-security-monthly').value) || 0;
    newData.securityTotal = secTotal > 0 ? secTotal : 0;
    newData.securityMonthly = secTotal > 0 && secMonthly > 0 ? secMonthly : 0;
    if (!isEditMode) newData.securityCollected = 0;

    if (currentCategory === 'Teaching') {
        newData.qualification = document.getElementById('f-qualification').value;
        newData.teacherRole = (staffCheck.values.teacherRole || '').trim();
        newData.joined = document.getElementById('f-joined').value;

        // Subject -> class pairs (+ the derived subjects / classes fields)
        Object.assign(newData, readSubjectAssignmentFields());

        // Class incharge
        const inc = readIncharge();
        newData.isClassIncharge = !!inc.label;
        newData.incharge = inc.label;
        newData.assignedClass = inc.cls;
        newData.assignedSection = inc.section;
        newData.inchargeAssignments = JSON.stringify(inc.label ? [{ cls: inc.cls, section: inc.section }] : []);
    } else {
        newData.job = document.getElementById('f-job').value;
        newData.startTime = document.getElementById('f-startTime').value;
        newData.endTime = document.getElementById('f-endTime').value;
        newData.joined = (document.getElementById('f-joined') || {}).value || '';
    }

    // Archived staff: the edit form also carries the Date of Leaving.
    const _lv = document.getElementById('f-leaving-date');
    if (_lv) {
        if (!_lv.value) { showToast('Please choose the date of leaving.', 'error', 'Date required'); return; }
        if (newData.joined && _lv.value < newData.joined) {
            showToast('Date of leaving cannot be before the date of joining.', 'error', 'Check the date'); return;
        }
        newData.leavingDate = _lv.value;
    }

    if (isEditMode) {
        let index = staffData[currentCategory].findIndex(s => s.id === currentProfileId);
        if (index > -1) {
            const existing = staffData[currentCategory][index];
            newData.securityCollected = existing.securityCollected || 0;
            staffData[currentCategory][index] = { ...existing, ...newData };
        } else {
            const ai = archivedStaff.findIndex(s => s.id === currentProfileId);
            if (ai > -1) {
                const existing = archivedStaff[ai];
                newData.securityCollected = existing.securityCollected || 0;
                archivedStaff[ai] = { ...existing, ...newData };
            }
        }
        showProfileView(currentProfileId, currentCategory);
    } else {
        // Add new — use the ID shown in the form if still available, otherwise regenerate
        const displayedId = document.getElementById('f-staff-id')?.value || '';
        const allIds = []
            .concat(staffData['Teaching'] || [])
            .concat(staffData['Non-Teaching'] || [])
            .map(s => s.id);
        newData.id = resolveFreshStaffId(displayedId, allIds, newData.joined);
        newData.fines = 0;
        newData.type = currentCategory;
        staffData[currentCategory].push(newData);
    }

    // Push the full, merged record to MySQL. This is now the sole source of
    // truth — nothing is written to localStorage. The change is reflected
    // in the in-memory `staffData` immediately (below), and persisted here;
    // if this fails, syncStaffWithBackend() will reconcile on next load.
    const savedId = isEditMode ? currentProfileId : newData.id;
    const finalRecord = _getStaff(currentCategory, savedId);
    const portalPw = ((document.getElementById('f-portal-password') || {}).value || '').trim();
    if (finalRecord && getCurrentSchoolId()) {
        apiSaveStaff(finalRecord)
            .then(() => portalPw && staffApiRequest('POST',
                `${STAFF_API_BASE}/${encodeURIComponent(savedId)}/password?schoolId=${encodeURIComponent(getCurrentSchoolId())}`,
                { password: portalPw }))
            .catch(err =>
                console.warn('apiSaveStaff failed, change kept in-memory only until next sync:', err.message));
    }

    populateDirectory(currentCategory);
    loadStaffCounts(false);
    closeFormModal();
}

/* ---- OVERRIDE: showProfileView (adds guardian, tags, agreement) ---- */
function showProfileView(staffId, category) {
    const staff = _getStaff(category, staffId);
    if (!staff) return;

    currentProfileId = staff.id;

    const backBtn = document.querySelector('.profile-view .back-btn');
    backBtn.setAttribute('onclick', `showDirectoryView('${category}')`);

    document.getElementById('directory-view').classList.add('d-none');
    const profileView = document.getElementById('profile-view');
    profileView.classList.remove('d-none');
    profileView.classList.add('fade-in');
    setTimeout(() => profileView.classList.remove('fade-in'), 400);

    const nameParts = (staff.name || '?').split(' ');
    const initials = (nameParts.length > 1 ? nameParts[0][0] + nameParts[1][0] : nameParts[0][0]).toUpperCase();

    const avatarEl = document.querySelector('.profile-avatar');
    document.getElementById('profile-initials').textContent = initials;
    const oldImg = avatarEl.querySelector('img');
    if (oldImg) oldImg.remove();
    if (staff.photo) {
        avatarEl.classList.add('has-photo');
        const img = document.createElement('img');
        img.src = staff.photo;
        img.alt = staff.name || 'Staff photo';
        avatarEl.appendChild(img);
    } else {
        avatarEl.classList.remove('has-photo');
    }

    const _pn = document.getElementById('profile-name');
    _pn.textContent = staff.name;
    _pn.insertAdjacentHTML('beforeend', _staffRoleChipHTML(staff, category));
    document.getElementById('profile-id').textContent = staff.id;

    const grid = document.getElementById('profile-details-grid');
    grid.innerHTML = '';

    // SECURITY: escape stored staff data before it reaches innerHTML.
    // isHtml=true is used ONLY for values we've already built ourselves as
    // safe markup (class tags / agreement button), where any staff-entered
    // text inside them has already been run through _esc at build time —
    // never for raw staff-entered text.
    const createItem = (label, val, fullWidth = false, isHtml = false) => `
        <div class="detail-item ${fullWidth ? 'full-width' : ''}">
            <span class="detail-label">${TL(label)}</span>
            <span class="detail-value">${val ? (isHtml ? val : SSValidate.escapeHtml(val)) : '—'}</span>
        </div>`;

    const guardianLabel = TL((staff.guardianType || 'Father') + ' Name');

    const agreementHTML = (staff.agreement && staff.agreement.data)
        ? `<button type="button" class="btn btn-view-agreement" onclick="openAgreementModal('${SSX.jsStr(staff.id)}')">
             <i class="fas fa-file-contract"></i> ${TL('View Agreement')}</button>
           <span class="agreement-file-label">${_esc(staff.agreement.name || 'agreement')}</span>`
        : `<span class="agreement-none">${TL('No agreement uploaded.')}</span>`;

    if (category === 'Teaching') {
        grid.innerHTML += createItem('Qualification', staff.qualification);
        grid.innerHTML += createItem('Role', staff.teacherRole);
        grid.innerHTML += createItem('Subjects & Classes', buildSubjectClassReadonly(staff), true, true);
        grid.innerHTML += createItem('Class Incharge', staff.incharge || 'Not assigned', true);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem(guardianLabel, staff.guardianName || staff.fatherName);
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Date Joined', staff.joined);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += createItem('Staff Agreement', agreementHTML, true, true);
        grid.innerHTML += buildSecurityHTML(staff);
    } else {
        grid.innerHTML += createItem('Job Title / Rank', staff.job);
        grid.innerHTML += createItem('Gender', TV(staff.gender));
        grid.innerHTML += createItem(guardianLabel, staff.guardianName || staff.fatherName);
        grid.innerHTML += createItem('Salary', formatCurrency(staff.salary));
        grid.innerHTML += createItem('Start Time', staff.startTime);
        grid.innerHTML += createItem('End Time', staff.endTime);
        grid.innerHTML += createItem('Date Joined', staff.joined);
        grid.innerHTML += createItem('CNIC', staff.cnic);
        grid.innerHTML += createItem('Phone Number', staff.phone);
        grid.innerHTML += createItem('Address', staff.address, true);
        grid.innerHTML += createItem('Staff Agreement', agreementHTML, true, true);
        grid.innerHTML += buildSecurityHTML(staff);
    }
}


/* ============================================================
   ============================================================
   STAFF AGREEMENT VIEWER — view / print / download / share
   Declared LAST so it always wins.
   ============================================================
   ============================================================ */

let _currentAgreementStaff = null; // { id, category, agreement }

/**
 * Find a staff record by id across both categories (so the modal
 * doesn't depend on currentCategory being correct).
 */
function _findStaffById(staffId) {
    const cats = ['Teaching', 'Non-Teaching'];
    for (const cat of cats) {
        const list = (staffData && staffData[cat]) || [];
        const found = list.find(s => s.id === staffId);
        if (found) return { staff: found, category: cat };
    }
    const arch = (archivedStaff || []).find(s => s.id === staffId);
    if (arch) return { staff: arch, category: arch.type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching' };
    return null;
}

function openAgreementModal(staffId) {
    const found = _findStaffById(staffId);
    if (!found || !found.staff.agreement || !found.staff.agreement.data) return;

    const staff = found.staff;
    _currentAgreementStaff = { id: staff.id, name: staff.name, agreement: staff.agreement };

    document.getElementById('agreement-modal-title').textContent = `${staff.name} — Staff Agreement`;

    const body = document.getElementById('agreement-modal-body');
    const isPdf = (staff.agreement.type || '').toLowerCase() === 'application/pdf'
        || /\.pdf$/i.test(staff.agreement.name || '');

    if (isPdf) {
        body.innerHTML = `<iframe class="agreement-pdf-frame" id="agreement-pdf-frame" src="${SSX.url(staff.agreement.data)}"></iframe>`;
    } else {
        body.innerHTML = `<img class="agreement-img-preview" id="agreement-img-preview" src="${SSX.url(staff.agreement.data)}" alt="Staff agreement">`;
    }

    document.getElementById('agreement-modal').classList.remove('d-none');
}

function closeAgreementModal() {
    document.getElementById('agreement-modal').classList.add('d-none');
    document.getElementById('agreement-modal-body').innerHTML = '';
    _currentAgreementStaff = null;
}

/**
 * Convert a base64 data URL into a Blob (used for share/download fallbacks).
 */
function _dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const meta = parts[0];
    const mimeMatch = meta.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const byteString = atob(parts[1]);
    const arr = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) arr[i] = byteString.charCodeAt(i);
    return new Blob([arr], { type: mime });
}

/**
 * Download the currently viewed agreement file to the device.
 */
function downloadAgreementFile() {
    if (!_currentAgreementStaff) return;
    const { agreement, name } = _currentAgreementStaff;
    const a = document.createElement('a');
    a.href = agreement.data;
    a.download = agreement.name || `${name || 'staff'}-agreement`;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

/**
 * Print the agreement — opens a dedicated print window sized to the file
 * so the rest of the app UI never ends up in the printout.
 */
function printAgreement() {
    if (!_currentAgreementStaff) return;
    const { agreement, name } = _currentAgreementStaff;
    const isPdf = (agreement.type || '').toLowerCase() === 'application/pdf'
        || /\.pdf$/i.test(agreement.name || '');

    const printWin = window.open('', '_blank');
    if (!printWin) return; // popup blocked

    if (isPdf) {
        printWin.document.write(`
            <html><head><title>${_esc(name || 'Staff Agreement')}</title>
            <style>html,body{margin:0;height:100%;} iframe{border:0;width:100%;height:100%;}</style>
            </head><body>
            <iframe src="${SSX.url(agreement.data)}" onload="setTimeout(function(){window.focus();window.print();},300)"></iframe>
            </body></html>`);
    } else {
        printWin.document.write(`
            <html><head><title>${_esc(name || 'Staff Agreement')}</title>
            <style>
                html,body{margin:0;padding:0;display:flex;align-items:center;justify-content:center;background:#fff;}
                img{max-width:100%;max-height:100vh;}
                @media print { img{width:100%;height:auto;} }
            </style>
            </head><body>
            <img src="${SSX.url(agreement.data)}" onload="setTimeout(function(){window.focus();window.print();},300)">
            </body></html>`);
    }
    printWin.document.close();
}

/**
 * Share the agreement to WhatsApp (or any installed share target) using
 * the native Web Share API when available (works on most mobile browsers
 * and shares the actual file/image). Falls back to opening WhatsApp Web
 * with a text message plus triggering a download, since browsers cannot
 * attach a file to wa.me links directly.
 */
async function shareAgreementWhatsApp() {
    if (!_currentAgreementStaff) return;
    const { agreement, name } = _currentAgreementStaff;
    const fileName = agreement.name || `${name || 'staff'}-agreement`;

    try {
        const blob = _dataUrlToBlob(agreement.data);
        const file = new File([blob], fileName, { type: blob.type });

        if (window.SoftSchoolShare) {
            await window.SoftSchoolShare.shareBlob(blob, fileName, {
                title: `${name || 'Staff'} — Agreement`,
                text: `Staff agreement for ${name || ''}`
            });
            return;
        }
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
            await navigator.share({
                files: [file],
                title: `${name || 'Staff'} — Agreement`,
                text: `Staff agreement for ${name || ''}`
            });
            return;
        }
    } catch (err) {
        // fall through to fallback below (user cancel also lands here on some browsers)
        if (err && err.name === 'AbortError') return; // user cancelled share sheet, do nothing
    }

    // Fallback: download the file locally and open WhatsApp with a text prompt,
    // since a plain link cannot carry file bytes into WhatsApp.
    downloadAgreementFile();
    const msg = encodeURIComponent(`Staff agreement for ${name || ''} — file downloaded, please attach it in WhatsApp.`);
    window.open(`https://wa.me/?text=${msg}`, '_blank');
}

/* ============================================================
   ============================================================
   EXPERIENCE CERTIFICATE GENERATOR (Teaching staff only)
   Builds an A4 certificate from the provided school-letterhead
   template, auto-filled with staff + school data, gender-aware
   pronouns, and editable position/date fields. Supports print,
   PNG download, and WhatsApp share. Declared LAST so it wins.
   ============================================================
   ============================================================ */

let _certStaffId = null;
let _certPosition = 'Teacher';

/**
 * In-memory only (NOT localStorage) holder for school address/phone, kept
 * for the lifetime of this page load. Neither field is wired to a backend
 * column yet and neither is currently rendered anywhere (see
 * _getSchoolIdentity/_saveSchoolContact below) — once the school record's
 * API gains address/phone fields, replace this cache with a real fetch.
 */
let _schoolContactCache = { address: '', phone: '' };

/**
 * Pull the school's name & logo for THIS logged-in school. Prioritizes the
 * authoritative Super Admin record (window.SoftSchoolAdmin.getCurrentSchool(),
 * set up by access-control.js) — the same source manage-students.js already
 * uses for prefixes/branding — so certificates always match whatever the
 * super admin actually configured, instead of stale/guessed localStorage
 * keys or the demo default. Older fallbacks are kept afterwards purely for
 * single-school / no-super-admin demo setups. Address & phone aren't shown
 * anywhere in the app yet; they're held in _schoolContactCache for this
 * session only (see note above) instead of localStorage.
 */
function _getSchoolIdentity() {
    let logo = '';
    let name = '';

    try {
        // Authoritative (and now only) source: the school record from Super
        // Admin, via the same window.SoftSchoolAdmin API access-control.js
        // exposes. No localStorage fallback — if this page has no school
        // session, the caller just gets the default name below.
        if (window.SoftSchoolAdmin) {
            const currentSchool = window.SoftSchoolAdmin.getCurrentSchool();
            if (currentSchool) {
                if (currentSchool.logo) logo = currentSchool.logo;
                if (currentSchool.name) name = currentSchool.name;
            }
        }
    } catch (e) { console.warn("Search interrupted:", e); }

    // Last Resort: previously fell back to the sidebar's .brand-logo,
    //    but that element is always the fixed SoftSchool product logo now,
    //    never the school's own logo — so there is nothing useful to read
    //    from it. Leave logo blank if not found above; callers already
    //    handle an empty logo gracefully.

    const contact = _schoolContactCache;

    return { 
        name: name || document.querySelector('.school-name')?.textContent?.trim() || 'ST. LAWRENCE INTERNATIONAL SCHOOL', 
        logo: logo || '', 
        address: contact.address || getSchoolContactAddress(), 
        phone: contact.phone || getSchoolContactPhone() 
    };
}

/** Kept for callers that want to set contact details for this session — no
 *  longer persisted anywhere (was localStorage before). Lives only in
 *  _schoolContactCache and resets on page reload. */
function _saveSchoolContact(address, phone) {
    _schoolContactCache = { address: address || '', phone: phone || '' };
}

/** Gender-aware pronoun set. */
function _pronouns(gender) {
    if (gender === 'Female') return { subj: 'she', obj: 'her', poss: 'her' };
    if (gender === 'Other') return { subj: 'they', obj: 'them', poss: 'their' };
    return { subj: 'he', obj: 'him', poss: 'his' };
}

function _todayLong() {
    return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
function _formatDateLong(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val; // already a display string
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}


/* ---- Logo safety: html2canvas chokes on a missing/blocked logo file.
   We preload it once, cache it as a data URL, and fall back to an inline
   SVG crest so the certificate always renders. ---- */
let _certLogoDataURL = null;

const _CERT_FALLBACK_CREST = `<div class="certificate-logo-fallback"><svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
  <path d="M32 3 58 12v22c0 15-11 24-26 27C17 58 6 49 6 34V12L32 3z" fill="#2f8f7d"/>
  <path d="M32 3 58 12v22c0 15-11 24-26 27V3z" fill="#1f6f74"/>
  <path d="M18 24h13v18H18zM33 24h13v18H33z" fill="#f7faf9"/>
  <path d="M32 22v20" stroke="#1f6f74" stroke-width="2"/>
</svg></div>`;
window._CERT_FALLBACK_CREST = _CERT_FALLBACK_CREST;

function _preloadCertLogo(src) {
    _certLogoDataURL = null;

    // Log the actual source found for debugging
    console.log("Attempting to load certificate logo from:", src);

    if (!src || src === "" || src.includes('placeholder')) {
        console.warn("Logo source is empty or placeholder. Using fallback crest.");
        refreshCertificatePreview();
        return;
    }

    // If it's Base64 (Data URL), it's safe and fast
    if (src.startsWith('data:image')) {
        _certLogoDataURL = src;
        refreshCertificatePreview();
        return;
    }

    // If it's a URL/Path, we must convert it
    const img = new Image();
    // This line is vital for ERR_CONNECTION issues
    img.setAttribute('crossOrigin', 'anonymous'); 
    
    img.onload = function() {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        try {
            _certLogoDataURL = canvas.toDataURL('image/png');
            console.log("Logo successfully converted to DataURL.");
        } catch (e) {
            console.error("Canvas export failed. Using raw path.");
            _certLogoDataURL = src;
        }
        refreshCertificatePreview();
    };

    img.onerror = function() {
        console.error("Failed to load image resource at:", src);
        _certLogoDataURL = null; // Show the green SVG shield instead
        refreshCertificatePreview();
    };

    // Add a timestamp to bypass browser cache
    img.src = src + (src.includes('?') ? '&' : '?') + 't=' + new Date().getTime();
}

/**
 * Open the certificate modal for a Teaching staff member and render
 * the first preview using smart defaults pulled from their record.
 */
function openCertificateModal() {
    const _f = _findStaffById(currentProfileId);
    const staff = _f && _f.staff;
    if (!staff) return;
    _certStaffId = staff.id;
    const _isNT = _f.category === 'Non-Teaching';

    const school = _getSchoolIdentity();
    const position = _isNT
        ? (staff.job || 'Staff Member')
        : (staff.subjects ? staff.subjects.split(',')[0].trim() + ' Teacher' : 'Teacher');
    _certPosition = position;

    document.getElementById('certificate-modal-title').textContent = `Experience Certificate — ${staff.name}`;

    // Setup the options fields
    const opts = document.getElementById('certificate-options');
    opts.innerHTML = `
        <div class="form-group">
            <label for="cert-start">Start Date</label>
            <input type="date" id="cert-start" value="${_esc(staff.joined || '')}" oninput="refreshCertificatePreview()">
        </div>
        <div class="form-group">
            <label for="cert-end">End Date</label>
            <input type="date" id="cert-end" value="${_esc(staff.leavingDate || new Date().toISOString().slice(0,10))}" oninput="refreshCertificatePreview()">
        </div>
    `;

    // CRITICAL FIX: Pre-load the logo first, THEN refresh the preview
    document.getElementById('certificate-modal-body').innerHTML = '<div style="color:white;text-align:center;padding:50px;">Loading Certificate Template...</div>';
    
    _preloadCertLogo(school.logo); // This function calls refreshCertificatePreview inside itself
    document.getElementById('certificate-modal').classList.remove('d-none');
}

/**
 * Rebuild the A4 certificate markup from current staff data + the
 * editable option fields, and persist the school contact details.
 */
function refreshCertificatePreview() {
    const _fr = _findStaffById(_certStaffId);
    const staff = _fr && _fr.staff;
    if (!staff) return;
    const isNT = _fr.category === 'Non-Teaching';

    const school = _getSchoolIdentity();
    const p = _pronouns(staff.gender);

    const position = _certPosition || 'Teacher';
    const startDate = _formatDateLong((document.getElementById('cert-start') || {}).value);
    const endDate = _formatDateLong((document.getElementById('cert-end') || {}).value);
    const classes = staff.classes || '';

    const guardianType = staff.guardianType || 'Father';
    const guardianName = staff.guardianName || staff.fatherName || '';
    const guardianLine = guardianName
        ? `${guardianType === 'Husband' ? 'w/o' : 's/o'} ${_esc(guardianName)}, `
        : '';

    const subjectsLine = staff.subjects ? _esc(staff.subjects) : position;
    const classesLine = classes ? _esc(classes) : '—';
    const logoSrc = _certLogoDataURL || school.logo || '';
    const logoInner = logoSrc
        ? `<img src="${_esc(logoSrc)}" alt="School logo" onerror="this.outerHTML = _CERT_FALLBACK_CREST;">`
        : _CERT_FALLBACK_CREST;
    const logoHTML = `<div class="certificate-logo-wrap">${logoInner}<div class="certificate-logo-ring"></div></div>`;

    // Keep the school name on a single line: shrink the font size a bit for
    // longer names instead of letting it wrap under the logo.
    const nameLen = (school.name || '').length;
    const nameFontSize = nameLen > 42 ? 14 : nameLen > 34 ? 16 : nameLen > 26 ? 19 : 22;

    const html = `
    <div class="certificate-page" id="certificate-page">
        <div class="certificate-border">
            <div class="corner-flourish corner-tl"></div>
            <div class="corner-flourish corner-tr"></div>
            <div class="corner-flourish corner-bl"></div>
            <div class="corner-flourish corner-br"></div>

            <div class="certificate-header">
                <div class="certificate-brand">
                    ${logoHTML}
                    <div class="certificate-school-name" style="font-size:${nameFontSize}px;">${_esc(school.name)}</div>
                </div>
            </div>

            <div class="certificate-divider"></div>
            <div class="certificate-title">Experience Certificate</div>
            <div class="certificate-divider"></div>

            <div class="certificate-body">
                <p>This is to certify that <strong>${_esc(staff.name)}</strong>, ${guardianLine}has served as
                an <strong>${_esc(position)}</strong> from <strong>${startDate}</strong> to <strong>${endDate}</strong>.</p>

                ${isNT ? `<p>During ${SSX.esc(p.poss)} tenure with us, ${p.subj} carried out the duties of
                <strong>${_esc(position)}</strong> with diligence and responsibility.</p>

                <p>During ${SSX.esc(p.poss)} employment, we found ${p.obj} to be hardworking, dedicated, punctual, and
                highly professional. ${p.subj.charAt(0).toUpperCase() + p.subj.slice(1)} maintained good
                professional relationships with colleagues, students, and parents.</p>`
                : `<p>During ${SSX.esc(p.poss)} tenure with us, ${p.subj} taught <strong>${subjectsLine}</strong>
                to classes <strong>${classesLine}</strong>.</p>

                <p>During ${SSX.esc(p.poss)} employment, we found ${p.obj} to be hardworking, dedicated, punctual, and
                highly professional. ${p.subj.charAt(0).toUpperCase() + p.subj.slice(1)} possesses excellent
                classroom management skills and maintains strong professional relationships with students,
                colleagues, and parents.</p>`}

                <p>We appreciate ${SSX.esc(p.poss)} contributions to our institution and wish ${p.obj} all the best
                and success in future endeavors.</p>
            </div>

            <div class="certificate-footer">
                <div>
                    <div class="certificate-date">Date: ${_todayLong()}</div>
                    <div class="certificate-corner"></div>
                </div>
                <div class="certificate-signature">
                    <div class="sig-line">&nbsp;</div>
                    <div>(Name)</div>
                    <div>(Position)</div>
                    <div>Principal, ${_esc(school.name)}</div>
                </div>
            </div>
        </div>
    </div>`;

    document.getElementById('certificate-modal-body').innerHTML = html;
}

function closeCertificateModal() {
    document.getElementById('certificate-modal').classList.add('d-none');
    document.getElementById('certificate-modal-body').innerHTML = '';
    _certStaffId = null;
}

/* Self-contained certificate CSS, inlined directly into the print popup.
   We used to <link> to the app's main manage-staff.css from the popup, but
   that external load would silently fail in a lot of environments (opening
   the app as a local file, popups treated as a separate origin, slow/blocked
   requests, etc). When it failed there was NO styling at all in the popup,
   which is why the printout came out as plain unstyled text instead of the
   certificate template. Everything the certificate needs (colors, borders,
   corner flourishes as inline SVG data-URIs) is self-contained, so inlining
   it here removes that external dependency completely and makes printing
   reliable everywhere. Keep this in sync with the .certificate-* rules in
   manage-staff.css if the certificate design changes. */
const _CERT_PRINT_CSS = `
@page { size: A4; margin: 0; }
html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    width: 100%;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: Georgia, 'Times New Roman', serif;
}
.certificate-page {
    width: 794px;
    min-height: 1123px;
    background: #f7faf9;
    color: #1a2e2c;
    font-family: Georgia, 'Times New Roman', serif;
    height: 1123px;
    position: relative;
    box-shadow: none !important;
    flex-shrink: 0;
    padding: 34px;
    box-sizing: border-box;
    margin: 0 auto;
    display: flex;
}
.certificate-border {
    border: 3px double #2f7d6b;
    border-radius: 4px;
    flex: 1 1 auto;
    width: 100%;
    min-height: 0;
    padding: 46px 56px;
    position: relative;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
}
.certificate-border::before {
    content: '';
    position: absolute;
    inset: 10px;
    border: 1px solid #2f7d6b;
    opacity: 0.5;
    pointer-events: none;
}
.corner-flourish {
    position: absolute;
    width: 88px;
    height: 88px;
    background-image: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20100%20100'%3E%3Cg%20fill='none'%20stroke='%232f7d6b'%20stroke-width='1.3'%3E%3Cpath%20d='M4,4%20Q4,46%2046,46%20Q88,46%2088,4'%20opacity='0.55'/%3E%3Cpath%20d='M4,16%20Q4,58%2058,58%20Q98,58%2098,18'%20opacity='0.3'/%3E%3Cpath%20d='M4,28%20Q4,4%2028,4'%20opacity='0.7'/%3E%3Cpath%20d='M12,4%20Q26,4%2026,18%20Q26,30%2012,28%20Q2,26%206,16%20Q10,8%2018,10'%20opacity='0.6'/%3E%3C/g%3E%3Ccircle%20cx='4'%20cy='4'%20r='2.6'%20fill='%232f7d6b'%20opacity='0.7'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-size: contain;
    pointer-events: none;
    z-index: 0;
}
.corner-tl { top: 4px; left: 4px; }
.corner-tr { top: 4px; right: 4px; transform: scaleX(-1); }
.corner-bl { bottom: 4px; left: 4px; transform: scaleY(-1); }
.corner-br { bottom: 4px; right: 4px; transform: scale(-1, -1); }
.certificate-header,
.certificate-divider,
.certificate-title,
.certificate-body,
.certificate-footer {
    position: relative;
    z-index: 1;
}
.certificate-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
}
.certificate-brand {
    display: flex;
    align-items: center;
    gap: 16px;
}
.certificate-logo-wrap {
    position: relative;
    flex-shrink: 0;
    width: 56px;
    height: 56px;
}
.certificate-brand img {
    width: 56px;
    height: 56px;
    object-fit: cover;
    border-radius: 50%;
    background: #fff;
    border: 2px solid #fff;
    box-shadow: 0 4px 14px rgba(47, 125, 107, 0.35);
    position: relative;
    z-index: 1;
    display: block;
}
.certificate-logo-ring {
    position: absolute;
    top: -4px;
    left: -4px;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 2px solid rgba(47, 125, 107, 0.35);
    pointer-events: none;
}
.certificate-logo-fallback {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: #f2f8f6;
    border: 2px solid #fff;
    box-shadow: 0 4px 14px rgba(47, 125, 107, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    z-index: 1;
}
.certificate-school-name {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.5px;
    color: #1f4e42;
    text-transform: uppercase;
    line-height: 1.25;
    white-space: nowrap;
}
.certificate-contact {
    text-align: right;
    font-size: 12.5px;
    color: #2f5b52;
    line-height: 1.6;
    white-space: pre-line;
}
.certificate-divider {
    height: 2px;
    background: #2f7d6b;
    margin: 22px 0;
    opacity: 0.7;
}
.certificate-title {
    text-align: center;
    font-size: 30px;
    letter-spacing: 3px;
    font-weight: 700;
    color: #1f4e42;
    text-transform: uppercase;
    margin: 6px 0 22px;
}
.certificate-body p {
    font-size: 15.5px;
    line-height: 1.9;
    text-align: justify;
    text-align-last: center;
    text-justify: inter-word;
    word-spacing: 1px;
    color: #223330;
    margin: 0 0 20px;
}
.certificate-body { flex: 1 1 auto; }
.certificate-body strong { color: #1f4e42; }
.certificate-footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-top: auto;
    padding-top: 40px;
}
.certificate-date { font-size: 14px; color: #223330; }
.certificate-signature {
    text-align: center;
    font-size: 13px;
    color: #223330;
    line-height: 1.5;
}
.certificate-signature .sig-line {
    font-family: 'Brush Script MT', cursive;
    font-size: 24px;
    color: #1f4e42;
    border-bottom: 1px solid #2f7d6b;
    padding: 0 10px 6px;
    margin-bottom: 6px;
    min-width: 180px;
}
.certificate-corner {
    margin-top: 18px;
    width: 130px;
    height: 40px;
    opacity: 0.65;
    background-image: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20260%2070'%3E%3Cg%20fill='none'%20stroke='%232f7d6b'%20stroke-width='1.4'%3E%3Cpath%20d='M4,50%20Q40,10%2080,40%20Q110,62%20130,35'/%3E%3Cpath%20d='M130,35%20Q150,8%20180,30%20Q210,55%20250,20'/%3E%3Ccircle%20cx='4'%20cy='50'%20r='3'%20fill='%232f7d6b'%20stroke='none'/%3E%3Ccircle%20cx='250'%20cy='20'%20r='3'%20fill='%232f7d6b'%20stroke='none'/%3E%3C/g%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-size: contain;
    background-position: left center;
}
@media print {
    .certificate-page {
        width: 210mm;
        height: 297mm;
        min-height: 297mm;
        margin: 0;
        padding: 10mm;
        box-shadow: none !important;
        display: flex;
    }
}
`;

/** Print via a dedicated A4-sized print window (keeps app chrome out of the printout). */
function printCertificate() {
    const page = document.getElementById('certificate-page');
    if (!page) return;
    const printWin = window.open('', '_blank');
    if (!printWin) return; // popup blocked

    printWin.document.write(`
        <html><head><title>Experience Certificate</title>
        <style>${_CERT_PRINT_CSS}</style>
        </head><body>${page.outerHTML}</body></html>`);
    printWin.document.close();

    // No external resources (CSS, fonts, images) are loaded anymore — the
    // logo is always a data URL/inline SVG and the styles above are inlined
    // — so we don't need to wait on printWin.onload for a stylesheet fetch.
    // A short delay is still kept purely to let the popup finish its own
    // initial layout/paint before the print dialog opens.
    setTimeout(() => { printWin.focus(); printWin.print(); }, 250);
}

/** Rasterize the certificate to a PNG blob using html2canvas. */
async function _renderCertificateBlob() {
    const page = document.getElementById('certificate-page');
    if (!page || typeof html2canvas === 'undefined') return null;
    const canvas = await html2canvas(page, {
        scale: 2,
        backgroundColor: '#f7faf9',
        useCORS: true,
        allowTaint: false,
        imageTimeout: 3000,
        logging: false,
        // Drop any image that failed to load so html2canvas never errors on it.
        onclone: (doc) => {
            doc.querySelectorAll('#certificate-page img').forEach(img => {
                const ok = img.complete && img.naturalWidth > 0;
                if (!ok) img.outerHTML = _CERT_FALLBACK_CREST;
            });
        }
    });
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

async function downloadCertificateImage() {
    const staff = (_findStaffById(_certStaffId) || {}).staff;
    const blob = await _renderCertificateBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(staff && staff.name) || 'staff'}-experience-certificate.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function shareCertificateWhatsApp() {
    const staff = (_findStaffById(_certStaffId) || {}).staff;
    const name = (staff && staff.name) || 'Staff';
    const blob = await _renderCertificateBlob();
    if (!blob) return;
    const fileName = `${name}-experience-certificate.png`;

    try {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (window.SoftSchoolShare) {
            await window.SoftSchoolShare.shareBlob(blob, fileName, {
                title: `${name} — Experience Certificate`,
                text: `Experience certificate for ${name}`
            });
            return;
        }
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
            await navigator.share({
                files: [file],
                title: `${name} — Experience Certificate`,
                text: `Experience certificate for ${name}`
            });
            return;
        }
    } catch (err) {
        if (err && err.name === 'AbortError') return; // user cancelled share sheet
    }

    // Fallback: download locally, then open WhatsApp with a text prompt
    // (a plain wa.me link can't carry file bytes into WhatsApp).
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    const msg = encodeURIComponent(`Experience certificate for ${name} — file downloaded, please attach it in WhatsApp.`);
    window.open(`https://wa.me/?text=${msg}`, '_blank');
}

/* ---- OVERRIDE: showProfileView — reveal the certificate button for Teaching only ---- */
const _showProfileView_beforeCertificate = showProfileView;
showProfileView = function(staffId, category) {
    _showProfileView_beforeCertificate(staffId, category);
    const certBtn = document.getElementById('generate-certificate-btn');
    if (!certBtn) return;
    certBtn.classList.toggle('d-none', !(category === 'Teaching' || _isArchivedProfile(staffId)));
}

/* ============================================
   STAFF ID GENERATION (linked to access-control.js)
   Uses the school prefix the Super Admin set, e.g. PSC_S_1, PSC_S_2
   ============================================ */
/**
 * @param {string} [joinedDateStr] The staff member's "Date Joined" (Teaching
 *   form only — Non-Teaching has no such field). Determines the 2-digit
 *   appointment-year segment in the generated ID; falls back to today's
 *   year when omitted/invalid (see getStaffIdYearSuffix in access-control.js).
 */
function generateStaffId(joinedDateStr) {
    const all = []
        .concat(staffData['Teaching'] || [])
        .concat(staffData['Non-Teaching'] || [])
        .concat(archivedStaff || []);
    const ids = all.map(s => s && s.id).filter(Boolean);

    if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.nextStaffId === 'function') {
        return window.SoftSchoolAdmin.nextStaffId(ids, joinedDateStr);
    }

    // Fallback when no school is registered yet in Super Admin
    const prefix = 'SCH';
    let yearDate = joinedDateStr ? new Date(joinedDateStr) : new Date();
    if (isNaN(yearDate.getTime())) yearDate = new Date();
    const yearSuffix = String(yearDate.getFullYear()).slice(-2);
    const re = new RegExp('^' + prefix + '_' + yearSuffix + '_S_(\\d+)$', 'i');
    let max = 0;
    ids.forEach(id => {
        const m = re.exec(String(id).trim());
        if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
    });
    return prefix + '_' + yearSuffix + '_S_' + (max + 1);
}

/**
 * Like manage-students.js's resolveFreshRegNo(): the staff ID badge shown
 * when the Add form opens is generated BEFORE "Date Joined" is filled in
 * (Teaching only — Non-Teaching has no such field), using today's year as
 * a placeholder. If the user then picks a joining date in a different
 * year, that badge's year segment would silently be wrong. This
 * re-validates the badge against the final joined date right before it's
 * actually used, and regenerates a fresh ID (for the correct year) if the
 * displayed one is stale or already taken.
 */
function resolveFreshStaffId(displayedId, allIds, joinedDateStr) {
    const prefix = (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getSchoolPrefix === 'function')
        ? window.SoftSchoolAdmin.getSchoolPrefix() : 'SCH';
    let yearDate = joinedDateStr ? new Date(joinedDateStr) : new Date();
    if (isNaN(yearDate.getTime())) yearDate = new Date();
    const yearSuffix = String(yearDate.getFullYear()).slice(-2);
    const expectedYearSegment = prefix + '_' + yearSuffix + '_S_';
    const yearMatches = !!displayedId && displayedId.toUpperCase().indexOf(expectedYearSegment) === 0;
    const taken = !!displayedId && (allIds.includes(displayedId) || (archivedStaff || []).some(a => a.id === displayedId));
    return (displayedId && yearMatches && !taken) ? displayedId : generateStaffId(joinedDateStr);
}

/* ============================================================
   STAFF ID CARD GENERATOR (blue theme)
   Triggered by the "Generate ID Cards" button next to Add Staff/Add
   Teacher. Same pattern, layout, and QR (front) / barcode (back)
   placement as the Student ID Card Generator in Manage Students — just
   themed blue (see the .sidc-* rules in manage-staff.css) and filled
   with staff fields instead of student fields. Builds one printable ID
   card per staff member in whichever list is currently open (Teaching
   or Non-Teaching), at 638 x 1012 px (vertical CR80 card size @ 300
   DPI), with options to download every card as one PDF or print them
   on ready-to-cut sheets.
   ============================================================ */

const SIDC_CARD_PIXEL_WIDTH  = 638;  // 2.125in @ 300 DPI (vertical CR80 card)
const SIDC_CARD_PIXEL_HEIGHT = 1012; // 3.375in @ 300 DPI
const SIDC_CAPTURE_SCALE     = 3;    // render the ~300x476 on-screen card 3x, then resize to the exact target below

// The list of staff the generator was last opened for, kept around so
// Download PDF / Print All / a single card's download button don't need
// to re-derive the Teaching/Non-Teaching filter after the modal is open.
let sidcCurrentStaff = [];

/** Resolve the staff currently shown in the open Teaching/Non-Teaching
 *  directory — mirrors populateDirectory()'s own defensive bucket filter
 *  (_looksNonTeachingMS) so the generator never mixes the two lists, and
 *  ignores the directory's free-text search box, same as the student
 *  version: the generator always produces cards for the WHOLE list. */
function sidcGetStaffForCurrentCategory() {
    const category = currentCategory || 'Teaching';
    const rawList = staffData[category] || [];
    const list = rawList.filter(s => {
        const looksNT = _looksNonTeachingMS(s);
        return category === 'Teaching' ? !looksNT : true;
    });
    return list.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

/**
 * Build a REAL, scannable Code 128 barcode as an inline SVG string from an
 * ID string (the staff member's Staff/Teacher ID). Identical to the
 * student card's barcode builder — see manage-students.js for the full
 * explanation. Falls back to a decorative (non-scannable) bar pattern if
 * JsBarcode failed to load or the text can't be encoded.
 */
function sidcBuildBarcodeSvg(text) {
    const VIEW_H = 60, QUIET = 10;
    const str = String(text || '').trim() || '0';

    let binary = '';
    try {
        if (typeof JsBarcode !== 'undefined') {
            const out = {};
            JsBarcode(out, str, { format: 'CODE128' });
            binary = out.encodings.map(e => e.data).join('');
        }
    } catch (err) {
        console.error('Code 128 encoding failed for', str, err);
    }

    if (binary) {
        let bars = '';
        let i = 0;
        while (i < binary.length) {
            if (binary[i] === '1') {
                let j = i;
                while (j < binary.length && binary[j] === '1') j++;
                bars += `<rect x="${QUIET + i}" y="0" width="${j - i}" height="${VIEW_H}" fill="#000000"/>`;
                i = j;
            } else {
                i++;
            }
        }
        const viewW = binary.length + QUIET * 2;
        return `<svg viewBox="0 0 ${viewW} ${VIEW_H}" preserveAspectRatio="none" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
    }

    // Fallback: decorative only (not scannable).
    const VIEW_W = 480;
    let seed = 0;
    for (let k = 0; k < str.length; k++) seed = (seed * 131 + str.charCodeAt(k) + 7) >>> 0;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    let bars = '';
    let x = 0;
    while (x < VIEW_W) {
        const w = 2 + Math.floor(rand() * 6);
        if (rand() > 0.42) bars += `<rect x="${x}" y="0" width="${w}" height="${VIEW_H}" fill="#0f172a"/>`;
        x += w;
    }
    return `<svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
}

/** Build the inner HTML for one ID card (front side) from a staff record. */
function sidcBuildCardHtml(s, category, qrPlaceholderId) {
    const esc = SSValidate.escapeHtml;

    const schoolEl   = document.querySelector('.school-name');
    const identity   = (typeof _getSchoolIdentity === 'function') ? _getSchoolIdentity() : {};
    const schoolName = identity.name || (schoolEl ? schoolEl.textContent.trim() : 'ST. LAWRENCE INTERNATIONAL SCHOOL');
    const logoUrl    = identity.logo || (typeof getSchoolLogoUrl === 'function' ? getSchoolLogoUrl() : '');

    const photoSrc      = s.photo || '';
    const displayId     = s.id || '—';
    const designation   = category === 'Teaching' ? 'Teacher' : (s.job || 'Staff');
    const contactNumber = s.phone || '—';
    const address       = s.address || '—';

    const logoInner = logoUrl
        ? `<img src="${esc(logoUrl)}" alt="Logo">`
        : `<i class="fas fa-graduation-cap"></i>`;
    const photoInner = photoSrc
        ? `<img data-photo-src="${esc(photoSrc)}" alt="${esc(s.name)}" crossorigin="anonymous" decoding="async">`
        : `<i class="fas fa-user"></i>`;

    return `
        <div class="sidc-card-header">
            <div class="sidc-card-logo">${logoInner}</div>
            <div class="sidc-card-header-text">
                <div class="sidc-card-school-name">${esc(schoolName)}</div>
                <div class="sidc-card-doc-label">Staff Identity Card</div>
            </div>
        </div>
        <div class="sidc-card-body">
            <div class="sidc-card-photo">${photoInner}</div>
            <div class="sidc-card-info">
                <div class="sidc-card-name">${esc(s.name || '—')}</div>
                <span class="sidc-card-idbadge">ID: ${esc(displayId)}</span>
                <div class="sidc-card-rows">
                    <div class="sidc-card-row"><span class="sidc-label">Designation:</span><span class="sidc-value">${esc(designation)}</span></div>
                    <div class="sidc-card-row"><span class="sidc-label">Department:</span><span class="sidc-value">${esc(category)}</span></div>
                    <div class="sidc-card-row"><span class="sidc-label">CNIC:</span><span class="sidc-value">${esc(s.cnic || '—')}</span></div>
                    <div class="sidc-card-row"><span class="sidc-label">Contact:</span><span class="sidc-value">${esc(contactNumber)}</span></div>
                    <div class="sidc-card-row sidc-row-clamp"><span class="sidc-label">Address:</span><span class="sidc-value sidc-value-clamp">${esc(address)}</span></div>
                </div>
            </div>
        </div>
        <div class="sidc-card-barcode-wrap">
            <div class="sidc-card-barcode-label">Scan for Attendance</div>
            <div class="sidc-card-front-qr-box" id="${qrPlaceholderId}"><i class="fas fa-qrcode sidc-card-front-qr-fallback"></i></div>
            <div class="sidc-card-barcode-text">${esc(displayId)}</div>
        </div>
    `;
}

/** Build the inner HTML for the BACK of one ID card — school contact
 *  details plus a "for attendance" barcode along the bottom (the mirror
 *  of the QR strip on the front). Identical layout to the student card's
 *  back side. */
function sidcBuildBackCardHtml(s) {
    const esc = SSValidate.escapeHtml;

    const schoolEl   = document.querySelector('.school-name');
    const identity   = (typeof _getSchoolIdentity === 'function') ? _getSchoolIdentity() : {};
    const schoolName = identity.name || (schoolEl ? schoolEl.textContent.trim() : 'ST. LAWRENCE INTERNATIONAL SCHOOL');
    const logoUrl        = identity.logo || (typeof getSchoolLogoUrl === 'function' ? getSchoolLogoUrl() : '');
    const schoolPhone    = getSchoolContactPhone() || 'Not set in Settings';
    const schoolAddress  = getSchoolContactAddress() || 'Not set in Settings';
    const displayId      = s.id || '—';

    const logoInner = logoUrl
        ? `<img src="${esc(logoUrl)}" alt="Logo">`
        : `<i class="fas fa-graduation-cap"></i>`;

    return `
        <div class="sidc-card-header">
            <div class="sidc-card-logo">${logoInner}</div>
            <div class="sidc-card-header-text">
                <div class="sidc-card-school-name">${esc(schoolName)}</div>
                <div class="sidc-card-doc-label">School Contact &amp; Attendance</div>
            </div>
        </div>
        <div class="sidc-card-back-body">
            <div class="sidc-back-contact-col">
                <div class="sidc-back-section-label">School Address</div>
                <div class="sidc-back-line"><i class="fas fa-map-marker-alt"></i><span>${esc(schoolAddress)}</span></div>
                <div class="sidc-back-section-label" style="margin-top:2px;">Contact Number</div>
                <div class="sidc-back-line"><i class="fas fa-phone"></i><span>${esc(schoolPhone)}</span></div>
                <div class="sidc-back-note">If found, please return this card to the school address above. This card remains the property of ${esc(schoolName)}.</div>
            </div>
        </div>
        <div class="sidc-card-barcode-wrap">
            <div class="sidc-card-barcode-label">Scan for Attendance</div>
            ${sidcBuildBarcodeSvg(displayId)}
            <div class="sidc-card-barcode-text">${esc(displayId)}</div>
        </div>
        <div class="sidc-software-brand">
            <span class="sidc-software-logo">S</span>
            <span>Powered by <strong>SoftSchool</strong></span>
        </div>
    `;
}

/** Sanitize a staff member's ID for safe use as a DOM id / attribute. */
function sidcSafeId(staffId) {
    return String(staffId).replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Populate the ID card grid for a given list of staff and show the overlay. */
function sidcRenderGrid(staffList, category) {
    const grid  = document.getElementById('sidc-cards-grid');
    const empty = document.getElementById('sidc-empty-state');
    if (!grid) return;

    if (staffList.length === 0) {
        grid.innerHTML = '';
        if (empty) empty.style.display = 'block';
        return;
    }
    if (empty) empty.style.display = 'none';

    grid.innerHTML = staffList.map((s, idx) => {
        const displayId = s.id || `row${idx}`;
        const safeId    = sidcSafeId(displayId);
        const safeName  = SSValidate.escapeHtml(`${s.name || 'Unnamed'} — ${category}`);
        const qrId      = `sidc-qr-${safeId}`;
        return `
            <div class="sidc-pair" data-reg="${safeId}">
                <div class="sidc-pair-header">
                    <span class="sidc-pair-name" title="${safeName}">${safeName}</span>
                    <button type="button" class="sidc-pair-download-btn" onclick="downloadStaffIdCardPair('${safeId}')">
                        <i class="fas fa-download"></i> Both Sides
                    </button>
                </div>
                <div class="sidc-pair-row">
                    <div class="sidc-card-thumb" data-reg="${safeId}" data-side="front">
                        <span class="sidc-side-tag">Front</span>
                        <button type="button" class="sidc-card-thumb-download" title="Download front side" onclick="downloadSingleStaffIdCard('${safeId}','front')">
                            <i class="fas fa-download"></i>
                        </button>
                        <div class="sidc-card" id="sidc-card-front-${safeId}">
                            ${sidcBuildCardHtml(s, category, qrId)}
                        </div>
                    </div>
                    <div class="sidc-card-thumb" data-reg="${safeId}" data-side="back">
                        <span class="sidc-side-tag">Back</span>
                        <button type="button" class="sidc-card-thumb-download" title="Download back side" onclick="downloadSingleStaffIdCard('${safeId}','back')">
                            <i class="fas fa-download"></i>
                        </button>
                        <div class="sidc-card sidc-card-back" id="sidc-card-back-${safeId}">
                            ${sidcBuildBackCardHtml(s)}
                        </div>
                    </div>
                </div>
            </div>`;
    }).join('');

    // Everything heavy is LAZY (only cards near the screen get their QR + photo),
    // so opening the grid is instant and scrolling never freezes.
    sidcSetupLazyPrepare(grid);
}

let sidcPairObserver = null;

function sidcSetupLazyPrepare(grid) {
    if (sidcPairObserver) { sidcPairObserver.disconnect(); sidcPairObserver = null; }

    if (window.IdPhotoAlign) IdPhotoAlign.applyToCards(grid); // photos: lazy + queued inside the module

    // Fit long names on one line (now, and again once fonts have loaded).
    requestAnimationFrame(() => sidcFitNames(grid));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => sidcFitNames(grid));
    else grid.querySelectorAll('img[data-photo-src]').forEach(im => { im.onerror = () => { const i = document.createElement('i'); i.className = 'fas fa-user'; im.replaceWith(i); }; im.src = im.getAttribute('data-photo-src'); });

    const pairs = grid.querySelectorAll('.sidc-pair');
    if (!('IntersectionObserver' in window)) {
        let i = 0;
        (function step() {
            const end = Math.min(pairs.length, i + 4);
            for (; i < end; i++) sidcPrepareQrForPair(pairs[i]);
            if (i < pairs.length) setTimeout(step, 30);
        })();
        return;
    }
    sidcPairObserver = new IntersectionObserver(entries => {
        entries.forEach(e => {
            if (!e.isIntersecting) return;
            sidcPairObserver.unobserve(e.target);
            sidcPrepareQrForPair(e.target);
        });
    }, { root: (window.IdPhotoAlign ? IdPhotoAlign.scrollParent(pairs[0]) : null), rootMargin: '600px 0px' });
    pairs.forEach(p => sidcPairObserver.observe(p));
}

function sidcPrepareQrForPair(pairEl) {
    if (!pairEl || pairEl.dataset.qr === '1') return;
    pairEl.dataset.qr = '1';
    sidcFitNames(pairEl);
    const st = sidcFindStaff(pairEl.dataset.reg);
    if (st) sidcInitQrCodes([st]);
}

/** Make sure ONE card is fully ready (QR drawn + photo aligned) before it is captured. */

/**
 * Long names: shrink the font (down to a floor) until the whole name fits on ONE line,
 * instead of being cut off with "…". Short names keep the normal size.
 */
function sidcFitName(el) {
    if (!el) return;
    el.style.fontSize = '';                                  // start from the normal size
    const boxW = el.clientWidth;
    if (!boxW) return;                                       // not laid out yet (hidden) — will be retried
    if (el.scrollWidth <= boxW) return;                      // already fits
    const MIN = 7.5;
    const base = parseFloat(getComputedStyle(el).fontSize) || 15;
    let size = Math.max(MIN, Math.floor(base * (boxW / el.scrollWidth) * 2) / 2);
    el.style.fontSize = size + 'px';
    while (el.scrollWidth > el.clientWidth && size > MIN) { // fine-tune for rounding
        size -= 0.5;
        el.style.fontSize = size + 'px';
    }
}
function sidcFitNames(root) {
    (root || document).querySelectorAll('.sidc-card-name').forEach(sidcFitName);
}

async function sidcPrepareCard(cardEl) {
    const pair = cardEl && cardEl.closest ? cardEl.closest('.sidc-pair') : null;
    if (!pair) return;
    sidcPrepareQrForPair(pair);
    sidcFitNames(pair);                      // long names → smaller font, one line
    if (window.IdPhotoAlign) await IdPhotoAlign.ensure(pair, 10000);
}

/**
 * Draw the "for attendance" QR code into each FRONT card's placeholder.
 * Runs after sidcRenderGrid() has inserted the markup into the DOM, since
 * QRCode.js draws directly into a live element rather than returning a
 * string. The QR simply encodes the staff member's ID — the same value an
 * attendance scanner would look up — so it stays scannable and useful,
 * not just decorative like the back's barcode.
 */
function sidcInitQrCodes(staffList) {
    if (typeof QRCode === 'undefined') return; // library failed to load (e.g. offline) — CSS fallback icon stays visible
    staffList.forEach(s => {
        const displayId = s.id;
        if (!displayId) return;
        const el = document.getElementById(`sidc-qr-${sidcSafeId(displayId)}`);
        if (!el) return;
        el.innerHTML = ''; // clear the fallback icon before drawing
        try {
            new QRCode(el, {
                text: String(displayId),
                width: 240,
                height: 240,
                colorDark: '#1e293b',   // near-black navy: high contrast so it scans from further away
                colorLight: '#ffffff',
                correctLevel: QRCode.CorrectLevel.L   // lowest error correction = fewest modules = each module printed larger
            });
        } catch (err) {
            console.error('QR generation failed for', displayId, err);
            el.innerHTML = '<i class="fas fa-qrcode sidc-card-front-qr-fallback"></i>';
        }
    });
}

/** "Generate ID Cards" button next to Add Staff/Add Teacher. */
window.openStaffIdCardGenerator = async function() {
    await ensureSchoolInfoLoaded(); // school phone/address must be loaded before the back of the card is drawn
    const category = currentCategory || 'Teaching';
    sidcCurrentStaff = sidcGetStaffForCurrentCategory();

    const label = document.getElementById('sidc-toolbar-label');
    if (label) label.textContent = `Staff ID Cards — ${category} (${sidcCurrentStaff.length})`;

    const downloadBtn = document.getElementById('sidc-download-all-btn');
    const printBtn    = document.getElementById('sidc-print-all-btn');
    const hasStaff    = sidcCurrentStaff.length > 0;
    if (downloadBtn) downloadBtn.style.display = hasStaff ? '' : 'none';
    if (printBtn)    printBtn.style.display    = hasStaff ? '' : 'none';

    if (!hasStaff) {
        showToast('No Staff', `There is no ${category.toLowerCase()} staff in this list to generate ID cards for.`, 'warning');
    }

    sidcRenderGrid(sidcCurrentStaff, category);

    const overlay = document.getElementById('sidc-overlay');
    if (overlay) overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
};

window.closeStaffIdCardGenerator = function() {
    const overlay = document.getElementById('sidc-overlay');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = 'auto';
};

/**
 * Capture one .sidc-card DOM node (rendered on-screen at ~300x476) and
 * return a canvas at the exact print resolution (638 x 1012 px / vertical
 * CR80 @ 300 DPI), regardless of how large the on-screen preview is.
 * html2canvas renders at SIDC_CAPTURE_SCALE for crisp text/edges, then a
 * plain <canvas> resize step stretches that render to the exact final
 * pixel dimensions so every downloaded/printed card is pixel-identical
 * in size.
 */

async function sidcCaptureCardCanvas(cardEl) {
    if (!cardEl || typeof html2canvas === 'undefined') return null;
    await sidcPrepareCard(cardEl); // QR + aligned photo ready (cards off-screen are prepared on demand)
    const rawCanvas = await html2canvas(cardEl, {
        scale: SIDC_CAPTURE_SCALE,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        imageTimeout: 8000,
        // html2canvas copies the whole page before drawing; with hundreds of cards that copy took seconds per
            // download. Skip every element that is not this card (or its parent/child) — identical image, ~50x faster.
            ignoreElements: (n) => { if (!document.body.contains(n)) return false; return !(n === cardEl || cardEl.contains(n) || n.contains(cardEl)); }
    });
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width  = SIDC_CARD_PIXEL_WIDTH;
    finalCanvas.height = SIDC_CARD_PIXEL_HEIGHT;
    const ctx = finalCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rawCanvas, 0, 0, SIDC_CARD_PIXEL_WIDTH, SIDC_CARD_PIXEL_HEIGHT);
    return finalCanvas;
}

async function sidcCaptureCardBlob(cardEl) {
    const canvas = await sidcCaptureCardCanvas(cardEl);
    if (!canvas) return null;
    return new Promise(res => canvas.toBlob(res, 'image/png'));
}

function sidcFilenameFor(s, side) {
    const safeName = String(s.name || 'Staff').replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
    const safeId   = String(s.id || '').replace(/[^a-z0-9]+/gi, '_');
    const sidePart = side === 'back' ? 'Back' : 'Front';
    return `ID_Card_${sidePart}_${safeName}${safeId ? '_' + safeId : ''}.png`;
}

function sidcTriggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sidcFindStaff(safeId) {
    return sidcCurrentStaff.find(x => sidcSafeId(x.id) === safeId);
}

function sidcCardElFor(safeId, side) {
    return document.getElementById(`sidc-card-${side}-${safeId}`);
}

/** Small per-card download button inside the grid — one side at a time. */
window.downloadSingleStaffIdCard = async function(safeId, side) {
    const s = sidcFindStaff(safeId);
    const cardEl = sidcCardElFor(safeId, side);
    if (!s || !cardEl) return;
    try {
        const blob = await sidcCaptureCardBlob(cardEl);
        if (!blob) throw new Error('capture failed');
        sidcTriggerDownload(blob, sidcFilenameFor(s, side));
    } catch (err) {
        console.error('Staff ID card capture failed', err);
        showToast(`Could not generate the ${side} of the ID card for ${s.name || 'this staff member'}.`, 'error', 'Generation Failed');
    }
};

/** "Both Sides" button on a single staff member's pair header. */
window.downloadStaffIdCardPair = async function(safeId) {
    const s = sidcFindStaff(safeId);
    if (!s) return;
    const frontEl = sidcCardElFor(safeId, 'front');
    const backEl  = sidcCardElFor(safeId, 'back');
    try {
        const frontBlob = await sidcCaptureCardBlob(frontEl);
        if (frontBlob) sidcTriggerDownload(frontBlob, sidcFilenameFor(s, 'front'));
        await new Promise(r => setTimeout(r, 200));
        const backBlob = await sidcCaptureCardBlob(backEl);
        if (backBlob) sidcTriggerDownload(backBlob, sidcFilenameFor(s, 'back'));
    } catch (err) {
        console.error('Staff ID card capture failed', err);
        showToast(`Could not generate the ID card for ${s.name || 'this staff member'}.`, 'error', 'Generation Failed');
    }
};

/** Toolbar "Download PDF" — captures the front and back of every card in the
 *  current list and saves them together as ONE PDF. Each page is exactly
 *  one card (2.125in x 3.375in, vertical CR80) holding the 638x1012 px
 *  image, front then back for each staff member, so the file can go
 *  straight to a card printer or be printed on any printer at true size. */
window.downloadAllStaffIdCards = async function() {
    if (!sidcCurrentStaff.length) return;

    const PDFCtor = window.jspdf && window.jspdf.jsPDF;
    if (!PDFCtor) {
        showToast('The PDF library did not load. Check your internet connection and reload the page.', 'error', 'PDF Library Missing');
        return;
    }

    const btn = document.getElementById('sidc-download-all-btn');
    const progress = document.getElementById('sidc-progress');
    const progressText = document.getElementById('sidc-progress-text');
    if (btn) btn.disabled = true;
    if (progress) progress.style.display = 'flex';

    const CARD_W_IN = 2.125, CARD_H_IN = 3.375;
    const doc = new PDFCtor({ orientation: 'portrait', unit: 'in', format: [CARD_W_IN, CARD_H_IN], compress: true });
    let pageCount = 0, failed = 0;
    const total = sidcCurrentStaff.length * 2;
    let done = 0;

    for (const s of sidcCurrentStaff) {
        const safeId = sidcSafeId(s.id);
        for (const side of ['front', 'back']) {
            done++;
            if (progressText) progressText.textContent = `Adding card ${done} of ${total} to PDF…`;
            try {
                const canvas = await sidcCaptureCardCanvas(sidcCardElFor(safeId, side));
                if (!canvas) throw new Error('capture failed');
                const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
                if (pageCount > 0) doc.addPage([CARD_W_IN, CARD_H_IN], 'portrait');
                doc.addImage(dataUrl, 'JPEG', 0, 0, CARD_W_IN, CARD_H_IN, undefined, 'FAST');
                pageCount++;
            } catch (err) {
                console.error('Staff ID card capture failed for', safeId, side, err);
                failed++;
            }
            await new Promise(r => setTimeout(r, 0)); // let the browser repaint the progress text
        }
    }

    if (pageCount > 0) {
        if (progressText) progressText.textContent = 'Building PDF…';
        await new Promise(r => setTimeout(r, 0));
        const category = currentCategory || 'Teaching';
        const safeScope = String(category).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
        doc.save(`Staff_ID_Cards_${safeScope}.pdf`);
    }

    if (progress) progress.style.display = 'none';
    if (btn) btn.disabled = false;

    if (pageCount === 0) {
        showToast('Could not generate any ID cards for the PDF.', 'error', 'PDF Failed');
    } else if (failed === 0) {
        showToast(`Downloaded 1 PDF with ${pageCount} pages (front + back for ${sidcCurrentStaff.length} staff member${sidcCurrentStaff.length === 1 ? '' : 's'}).`, 'success', 'PDF Ready');
    } else {
        showToast(`${pageCount} pages saved; ${failed} card${failed === 1 ? '' : 's'} could not be generated.`, 'warning', 'PDF Downloaded With Gaps');
    }
};

/** Toolbar "Print All" — opens the print window immediately with a loading
 *  screen (so there's no blank/frozen-looking wait before anything
 *  appears), then captures each staff member's front and back one at a
 *  time, yielding back to the browser between each so the tab actually
 *  repaints and the "Preparing X of Y" progress stays visibly live.
 *  Groups staff onto pages (2 or 3 per page, per the "Per page"
 *  selector), each page showing that staff member's front and back side
 *  by side so a printed sheet can be cut straight into complete,
 *  ready-to-use cards. Every card prints at its true physical size
 *  (2.125in x 3.375in = 638x1012px @ 300 DPI, vertical CR80). */
window.printAllStaffIdCards = async function() {
    if (!sidcCurrentStaff.length) return;

    const printWin = window.open('', '_blank', 'width=1000,height=800');
    if (!printWin) {
        showToast('Please allow pop-ups to print the ID cards.', 'error', 'Pop-up Blocked');
        return;
    }
    printWin.document.write(`
<!DOCTYPE html>
<html>
<head>
<title>Staff ID Cards — Print</title>
<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: Arial, sans-serif;
        color: #475569;
        background: #f8fafc;
    }
    .sidc-loading { text-align: center; }
    .sidc-loading-spinner {
        width: 34px; height: 34px;
        margin: 0 auto 14px;
        border: 4px solid #dbeafe;
        border-top-color: #2563eb;
        border-radius: 50%;
        animation: sidc-spin 0.8s linear infinite;
    }
    @keyframes sidc-spin { to { transform: rotate(360deg); } }
    #sidc-loading-text { font-size: 14px; font-weight: 600; }
</style>
</head>
<body>
    <div class="sidc-loading">
        <div class="sidc-loading-spinner"></div>
        <div id="sidc-loading-text">Preparing your ID cards for printing…</div>
    </div>
</body>
</html>`);
    printWin.document.close();

    // Give the browser an actual chance to paint that loading screen before
    // the (CPU-heavy, single-threaded) card capturing below starts.
    await new Promise(r => setTimeout(r, 60));

    const btn = document.getElementById('sidc-print-all-btn');
    const progress = document.getElementById('sidc-progress');
    const progressText = document.getElementById('sidc-progress-text');
    const perPageSelect = document.getElementById('sidc-print-per-page');
    const perPage = Math.max(1, parseInt(perPageSelect && perPageSelect.value, 10) || 3);
    if (btn) btn.disabled = true;
    if (progress) progress.style.display = 'flex';

    const total = sidcCurrentStaff.length * 2;
    let done = 0;
    const updateProgressLabel = () => {
        const label = `Preparing ${done} of ${total}…`;
        if (progressText) progressText.textContent = label;
        try {
            const loadingEl = printWin.document.getElementById('sidc-loading-text');
            if (loadingEl) loadingEl.textContent = label;
        } catch (err) { /* print window may already be mid-navigation; ignore */ }
    };

    const captureDataUrl = async (cardEl) => {
        if (!cardEl) return null;
        try {
            const blob = await sidcCaptureCardBlob(cardEl);
            if (!blob) return null;
            return await new Promise(res => {
                const reader = new FileReader();
                reader.onload = () => res(reader.result);
                reader.readAsDataURL(blob);
            });
        } catch (err) {
            console.error(err);
            return null;
        }
    };

    const pairs = [];
    for (const s of sidcCurrentStaff) {
        const safeId = sidcSafeId(s.id);
        const [front, back] = await Promise.all([
            captureDataUrl(sidcCardElFor(safeId, 'front')),
            captureDataUrl(sidcCardElFor(safeId, 'back'))
        ]);
        done += 2;
        updateProgressLabel();
        if (front || back) pairs.push({ front, back, name: s.name || 'Staff' });
        await new Promise(r => setTimeout(r, 0)); // yield so the browser can repaint before the next card
    }

    if (progress) progress.style.display = 'none';
    if (btn) btn.disabled = false;

    if (pairs.length === 0) {
        showToast('Could not generate any ID cards to print.', 'error', 'Print Failed');
        try { printWin.close(); } catch (err) { /* ignore */ }
        return;
    }

    const pages = [];
    for (let i = 0; i < pairs.length; i += perPage) pages.push(pairs.slice(i, i + perPage));

    const cardImg = (src, label) => src
        ? `<img class="sidc-print-card" src="${SSX.url(src)}" alt="${label}">`
        : `<div class="sidc-print-card sidc-print-card-missing">${label} unavailable</div>`;

    const pagesHtml = pages.map((group, pageIdx) => {
        const rows = group.map(p => `${cardImg(p.front, 'Front')}${cardImg(p.back, 'Back')}`).join('');
        const isLast = pageIdx === pages.length - 1;
        return `
<div class="sidc-print-page${isLast ? '' : ' sidc-print-page-break'}">
    <div class="sidc-print-page-label">Front &amp; Back — ${group.map(p => SSValidate.escapeHtml(p.name)).join(', ')}</div>
    <div class="sidc-print-grid">${rows}</div>
</div>`;
    }).join('');

    printWin.document.open();
    printWin.document.write(`
<!DOCTYPE html>
<html>
<head>
<title>Staff ID Cards — Print</title>
<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A4; margin: 6mm; }
    body { background: #fff; }
    .sidc-print-page { padding-top: 2mm; }
    .sidc-print-page-break { break-after: page; page-break-after: always; }
    .sidc-print-page-label {
        font-family: Arial, sans-serif;
        font-size: 10px;
        font-weight: 700;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 3mm;
    }
    .sidc-print-grid {
        display: grid;
        grid-template-columns: repeat(2, 2.125in);
        grid-auto-rows: 3.375in;
        column-gap: 10mm;
        row-gap: 6mm;
        justify-content: center;
    }
    .sidc-print-card {
        width: 2.125in;
        height: 3.375in;
        object-fit: contain;
        border: 1px dashed #cbd5e1;
    }
    .sidc-print-card-missing {
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: Arial, sans-serif;
        font-size: 11px;
        color: #94a3b8;
        border: 1px dashed #cbd5e1;
    }
    @media print {
        .sidc-print-card, .sidc-print-card-missing { border-color: #e2e8f0; }
    }
</style>
</head>
<body>
${pagesHtml}
    <script>
        window.onload = function() {
            setTimeout(function() { window.focus(); window.print(); }, 300);
        };
    <\/script>
</body>
</html>`);
    printWin.document.close();
};


/* ============================================================
   ============================================================
   ARCHIVE CENTER — former staff (teaching + non-teaching)
   Declared LAST so these definitions win.

   A staff member is "archived" when their record has archived = true
   and a leavingDate. Persisted through the same /api/staff endpoint
   (apiSaveStaff), so the backend Staff entity needs two extra fields:
   `archived` (Boolean) and `leavingDate` (String).
   ============================================================
   ============================================================ */

let _archiveFilter = 'All';

function _isArchivedProfile(id) {
    return (archivedStaff || []).some(s => s.id === id);
}

function _isArchivedRow(s) {
    return s && (s.archived === true || s.archived === 'true' || s.archived === 1);
}

function _arcFmtDate(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ---- OVERRIDE: syncStaffWithBackend — same as before, but archived
   rows are split out of the active Teaching / Non-Teaching lists ---- */
async function syncStaffWithBackend() {
    try {
        const schoolId = getCurrentSchoolId();
        if (!schoolId) {
            console.warn('syncStaffWithBackend: no logged-in school, staying on in-memory cache.');
            return;
        }
        const serverRows = await staffApiRequest('GET', `${STAFF_API_BASE}?schoolId=${encodeURIComponent(schoolId)}`);
        if (!Array.isArray(serverRows)) return;

        const localById = new Map(
            [].concat(staffData['Teaching'] || [], staffData['Non-Teaching'] || [], archivedStaff || [])
              .map(s => [s.id, s])
        );

        const merged = serverRows.map(fromApiStaffRecord).map(srv =>
            Object.assign({}, localById.get(srv.id) || {}, srv)
        );

        const active = merged.filter(s => !_isArchivedRow(s));
        archivedStaff = merged.filter(_isArchivedRow);

        staffData['Teaching']     = active.filter(s => s.type !== 'Non-Teaching');
        staffData['Non-Teaching'] = active.filter(s => s.type === 'Non-Teaching');

        loadStaffCounts(false);
        if (currentCategory && !document.getElementById('directory-view').classList.contains('d-none')) {
            populateDirectory(currentCategory);
        }
        if (!document.getElementById('archive-center').classList.contains('d-none')) renderArchiveTable();
    } catch (err) {
        console.warn('syncStaffWithBackend: could not reach the server, using in-memory cache.', err.message);
    }
}

/* ---- Move to Archive (from a staff profile) ---- */
function openArchiveModal() {
    const staff = (staffData[currentCategory] || []).find(s => s.id === currentProfileId);
    if (!staff) return;
    document.getElementById('archive-modal-title').textContent =
        currentCategory === 'Teaching' ? 'Deactivate Teacher' : 'Deactivate Non-Teaching Staff';
    document.getElementById('archive-target-name').textContent = staff.name || '';

    const dateEl = document.getElementById('archive-leaving-date');
    const today = new Date();
    const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    dateEl.max = iso;
    dateEl.min = /^\d{4}-\d{2}-\d{2}$/.test(staff.joined || '') ? staff.joined : '';
    dateEl.value = iso;
    document.getElementById('archive-modal').classList.remove('d-none');
}

function closeArchiveModal() {
    document.getElementById('archive-modal').classList.add('d-none');
}

function executeArchive() {
    const list = staffData[currentCategory] || [];
    const staff = list.find(s => s.id === currentProfileId);
    if (!staff) return;

    const dateEl = document.getElementById('archive-leaving-date');
    const leaving = dateEl.value;
    if (!leaving) {
        showToast('Please choose the date of leaving.', 'error', 'Date required');
        return;
    }
    if (staff.joined && /^\d{4}-\d{2}-\d{2}$/.test(staff.joined) && leaving < staff.joined) {
        showToast('Date of leaving cannot be before the date of joining.', 'error', 'Check the date');
        return;
    }

    const record = Object.assign({}, staff, {
        archived: true,
        leavingDate: leaving,
        type: currentCategory
    });

    staffData[currentCategory] = list.filter(s => s.id !== staff.id);
    archivedStaff = archivedStaff.filter(s => s.id !== staff.id).concat(record);

    if (getCurrentSchoolId()) {
        apiSaveStaff(record).catch(err =>
            console.warn('apiSaveStaff (archive) failed, archive kept in-memory only until next sync:', err.message));
    }

    loadStaffCounts(false);
    closeArchiveModal();
    showDirectoryView(currentCategory);
    showToast(`${staff.name} was deactivated and moved to the Archive Center.`, 'success', 'Deactivated');
}

/* ---- Archive Center screen ---- */
function openArchiveCenter(keepFilter) {
    // Same header as the main page (school name/logo/date), re-cloned on
    // every open so it always reflects what access-control.js filled in.
    const src = document.querySelector('.main-header');
    const slot = document.getElementById('archive-header-slot');
    if (src && slot) {
        const clone = src.cloneNode(true);
        clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        clone.querySelectorAll('.menu-toggle, .theme-toggle').forEach(el => el.remove());
        clone.classList.add('archive-header');
        slot.innerHTML = '';
        slot.appendChild(clone);
    }

    _archiveFilter = (currentCategory === 'Non-Teaching') ? 'Non-Teaching' : 'Teaching';
    document.getElementById('archive-search').value = '';
    renderArchiveTable();

    const view = document.getElementById('archive-center');
    view.classList.remove('d-none');
    view.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', _archiveEscHandler);
}

function closeArchiveCenter() {
    document.getElementById('archive-center').classList.add('d-none');
    document.body.style.overflow = '';
    document.removeEventListener('keydown', _archiveEscHandler);
}

function _archiveEscHandler(e) {
    if (e.key === 'Escape') closeArchiveCenter();
}

function setArchiveFilter(cat) {
    _archiveFilter = cat;
    renderArchiveTable();
}

function renderArchiveTable() {
    const esc = SSValidate.escapeHtml;
    const tbody = document.getElementById('archive-tbody');
    const q = (document.getElementById('archive-search').value || '').trim().toLowerCase();

    document.querySelectorAll('#archive-tabs .archive-tab').forEach(btn =>
        btn.classList.toggle('active', btn.dataset.cat === _archiveFilter));

    const label = _archiveFilter === 'Teaching' ? 'Teaching Staff Archive Center'
                : 'Non-Teaching Staff Archive Center';
    document.getElementById('archive-title').textContent = label;
    document.getElementById('archive-subject-th').textContent =
        _archiveFilter === 'Teaching' ? 'Subject' : _archiveFilter === 'Non-Teaching' ? 'Job Title' : 'Subject / Job Title';

    const rows = archivedStaff
        .filter(s => _archiveFilter === 'All' || (s.type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching') === _archiveFilter)
        .filter(s => !q || [s.id, s.name, s.subjects, s.job].join(' ').toLowerCase().includes(q))
        .sort((a, b) => String(b.leavingDate || '').localeCompare(String(a.leavingDate || '')));

    tbody.innerHTML = '';
    rows.forEach(s => {
        const isNT = s.type === 'Non-Teaching';
        const initials = (s.name || '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
        const photo = s.photo
            ? `<img class="row-avatar archive-photo" src="${esc(s.photo)}" alt="">`
            : `<span class="row-avatar-fallback archive-photo">${esc(initials)}</span>`;
        const subject = isNT ? (s.job || '') : (s.subjects || '');

        const tr = document.createElement('tr');
        tr.onclick = () => openArchivedProfile(s.id);
        tr.innerHTML = `
            <td data-label="Photo">${photo}</td>
            <td data-label="Staff ID"><span class="id-badge">${esc(s.id)}</span></td>
            <td data-label="Name" class="td-bold">${esc(s.name || '')}</td>
            <td data-label="Subject / Job Title">${esc(subject) || '—'}</td>
            <td data-label="Date of Joining">${_arcFmtDate(s.joined)}</td>
            <td data-label="Date of Leaving">${_arcFmtDate(s.leavingDate)}</td>`;
        tbody.appendChild(tr);
    });

    const empty = document.getElementById('archive-empty');
    empty.classList.toggle('d-none', rows.length > 0);
    document.getElementById('archive-empty-text').textContent =
        archivedStaff.length === 0 ? 'No archived staff yet.' : 'No archived staff match your search.';
}


/* ============================================================
   ARCHIVED STAFF PROFILE — same full preview as an active staff
   member (Edit, Experience Certificate) but with Reactivate in
   place of Move to Archive / Remove.
   ============================================================ */
let _viewingArchived = false;

/** Find a staff record in the active list first, then in the archive. */
function _getStaff(category, id) {
    const active = (staffData[category] || []).find(s => s.id === id);
    if (active) return active;
    return (archivedStaff || []).find(s => s.id === id &&
        (category === 'Non-Teaching' ? s.type === 'Non-Teaching' : s.type !== 'Non-Teaching')) || null;
}

function openArchivedProfile(id) {
    const s = archivedStaff.find(x => x.id === id);
    if (!s) return;
    const cat = s.type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching';
    currentCategory = cat;
    closeArchiveCenter();
    document.getElementById('directory-view').classList.add('d-none');
    showProfileView(id, cat);
    window.scrollTo(0, 0);
}

function backToArchiveCenter() {
    showDirectoryView(currentCategory);
    openArchiveCenter(true);
}

/* Label the Archive Center button per category */
const _showDirectoryView_beforeArchiveLabel = showDirectoryView;
showDirectoryView = function(category) {
    _showDirectoryView_beforeArchiveLabel(category);
    const b = document.getElementById('archive-center-btn');
    if (b) b.innerHTML = '<i class="fas fa-box-archive"></i> ' +
        (category === 'Teaching' ? 'Teaching Archive Center' : 'Non-Teaching Archive Center');
};

/* ---- OVERRIDE: showProfileView — archived-aware buttons / details ---- */
const _showProfileView_beforeArchive = showProfileView;
showProfileView = function(staffId, category) {
    _showProfileView_beforeArchive(staffId, category);

    const isActive = (staffData[category] || []).some(s => s.id === staffId);
    const arch = isActive ? null : (archivedStaff || []).find(s => s.id === staffId);
    _viewingArchived = !!arch;

    const pv = document.getElementById('profile-view');
    pv.classList.toggle('is-archived', _viewingArchived);
    document.getElementById('reactivate-btn').classList.toggle('d-none', !_viewingArchived);
    document.querySelectorAll('.profile-actions .btn-deactivate')
        .forEach(b => b.classList.toggle('d-none', _viewingArchived));

    if (arch) {
        document.querySelector('.profile-view .back-btn').setAttribute('onclick', 'backToArchiveCenter()');
        document.querySelector('.profile-view .back-btn').innerHTML = '<i class="fas fa-arrow-left"></i> Back to Archive Center';
        document.getElementById('profile-id').textContent = arch.id + ' • Archived';
        document.getElementById('profile-details-grid').insertAdjacentHTML('afterbegin',
            `<div class="detail-item"><span class="detail-label">Date of Leaving</span>
             <span class="detail-value">${_arcFmtDate(arch.leavingDate)}</span></div>`);
    } else {
        document.querySelector('.profile-view .back-btn').innerHTML = '<i class="fas fa-arrow-left"></i> Back to Directory';
    }
};

/* ---- OVERRIDE: openEditForm — archived staff also get Date of Leaving ---- */
const _openEditForm_beforeArchive = openEditForm;
openEditForm = function() {
    _openEditForm_beforeArchive();
    if (!_viewingArchived) return;
    const staff = _getStaff(currentCategory, currentProfileId);
    const grid = document.getElementById('form-dynamic-fields');
    if (!staff || !grid || document.getElementById('f-leaving-date')) return;
    const wrap = document.createElement('div');
    wrap.className = 'form-group';
    wrap.innerHTML = `<label for="f-leaving-date">Date of Leaving</label>
        <input type="date" id="f-leaving-date" name="f-leaving-date" required value="${_esc(staff.leavingDate || '')}">`;
    grid.appendChild(wrap);
};

/* ---- Reactivate ---- */
function openReactivateModal() {
    const staff = _getStaff(currentCategory, currentProfileId);
    if (!staff) return;
    document.getElementById('reactivate-target-name').textContent = staff.name || '';
    document.getElementById('reactivate-modal').classList.remove('d-none');
}

function closeReactivateModal() {
    document.getElementById('reactivate-modal').classList.add('d-none');
}

function executeReactivate() {
    const staff = archivedStaff.find(s => s.id === currentProfileId);
    if (!staff) return;

    const limitInfo = getStaffLimitInfo();
    if (limitInfo && limitInfo.isFull) {
        closeReactivateModal();
        showToast(
            `This school has reached its staff limit (${limitInfo.used}/${limitInfo.limit}). Ask the Super Admin to raise the plan's staff limit before reactivating.`,
            'error', 'Staff limit reached');
        return;
    }

    const cat = staff.type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching';
    const record = Object.assign({}, staff, { archived: false, leavingDate: '', type: cat });

    archivedStaff = archivedStaff.filter(s => s.id !== staff.id);
    staffData[cat].push(record);

    if (getCurrentSchoolId()) {
        apiSaveStaff(record).catch(err =>
            console.warn('apiSaveStaff (reactivate) failed, change kept in-memory only until next sync:', err.message));
    }

    currentCategory = cat;
    loadStaffCounts(false);
    closeReactivateModal();
    if (!document.getElementById('archive-center').classList.contains('d-none')) {
        renderArchiveTable();
        showToast(`${staff.name} is active again.`, 'success', 'Reactivated');
        return;
    }
    showDirectoryView(cat);
    showToast(`${staff.name} is active again.`, 'success', 'Reactivated');
}
