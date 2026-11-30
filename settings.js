// ═══════════════════════════════════════════════
//  EduFlow Pro — Admin Settings
//  settings.js  (updated: dark mode + attendane link)
// ═══════════════════════════════════════════════

const CLASSES_KEY     = 'edu_class_configs';
const LATEFEE_KEY     = 'edu_latefee_config';
const TEACHERS_KEY    = 'edu_teacher_configs';
const NONTEACHING_KEY = 'edu_nonteaching_configs';
const VARIABLES_KEY   = 'edu_pay_variables';
const SCHOOL_INFO_KEY  = 'edu_school_info';

// ── Pending delete state ─────────────────────
let _pendingDeleteEl   = null;
let _pendingDeleteType = '';

// ── Default data ─────────────────────────────
const DEFAULT_CLASSES = [
  { name: 'Montessori', fee: 3000, fund: 2000, sections: ['A', 'B'] },
  { name: 'Nursery',    fee: 3500, fund: 2000, sections: ['A', 'B'] },
  { name: 'Prep',       fee: 4000, fund: 2000, sections: ['A', 'B'] },
  { name: 'Grade 1',    fee: 4500, fund: 2000, sections: ['A', 'B'] },
  { name: 'Grade 2',    fee: 4800, fund: 2000, sections: ['A', 'B'] },
];

const DEFAULT_LATEFEE = {
  enabled:     true,
  deadlineDay: 10,
  type:        'fixed',
  amount:      200,
  grace:       0,
};

const DEFAULT_TEACHERS = [
  { name: 'Ayesha Siddiqui', subject: 'Mathematics',   salary: 28000, penaltyType: 'percent', penaltyValue: 3.5, bonus: 1500 },
  { name: 'Tariq Mehmood',   subject: 'English',       salary: 26000, penaltyType: 'percent', penaltyValue: 3,   bonus: 1000 },
  { name: 'Sana Fatima',     subject: 'Science',       salary: 27000, penaltyType: 'fixed',   penaltyValue: 500, bonus: 1200 },
];

const DEFAULT_NONTEACHING = [
  { name: 'Imran Khan',   subject: 'Accountant',     salary: 22000, penaltyType: 'percent', penaltyValue: 3, bonus: 800 },
  { name: 'Rabia Aslam',  subject: 'Receptionist',   salary: 18000, penaltyType: 'fixed',   penaltyValue: 400, bonus: 700 },
  { name: 'Abdul Rehman', subject: 'Security Guard',  salary: 16000, penaltyType: 'fixed',   penaltyValue: 350, bonus: 500 },
];

const DEFAULT_VARIABLES = {
  penaltyType:    'percent',
  penaltyValue:   3,
  bonus:          1000,
};

// School / contact details, used anywhere the school's identity is printed
// (certificates, ID cards, student lists, fee vouchers, reports).
const DEFAULT_SCHOOL_INFO = {
  name:      '',
  address:   '',
  phone:     '',
  phoneAlt:  '',
  email:     '',
  website:   '',
  principal: '',
  regNo:     '',
};

const CLASS_ICONS  = ['fa-chalkboard','fa-book','fa-pencil-alt','fa-star','fa-medal','fa-award','fa-graduation-cap','fa-bookmark'];
const CLASS_COLORS = ['#1a9e6e','#3b82f6','#8b5cf6','#f59e0b','#ef4444','#06b6d4'];

// ═══════════════════════════════════════════════
//  BACKEND API  (SchoolSettingsController)
// ═══════════════════════════════════════════════
// Same-origin relative path — works when this page is served by the same
// Spring Boot app / behind the same reverse proxy as the API. Point this
// at an absolute URL (e.g. 'https://softschool-production.up.railway.app/api/settings') if the
// frontend and backend are hosted separately.
const SETTINGS_API_BASE = 'https://thesoftschool.com/api/settings';

// Last-known settings row fetched from the backend (the single source of truth).
let _serverSettings = null;

/**
 * Every settings route is now scoped to a school: /api/settings/{schoolId}...
 * (see SchoolSettingsController). Pull the logged-in school's schoolId from
 * the session that access-control.js sets up at login — it embeds the full
 * backend School record, so `.schoolId` (e.g. "SS_77_12") is always there
 * by the time this page runs (access-control.js redirects to index.html
 * first if nobody's logged in).
 */
function _getSchoolId() {
  if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === 'function') {
    const school = window.SoftSchoolAdmin.getCurrentSchool();
    if (school && school.schoolId) return school.schoolId;
  }
  // Fallback: read the session straight out of localStorage in case
  // SoftSchoolAdmin isn't available for some reason.
  try {
    const session = JSON.parse(localStorage.getItem('softschool_session'));
    if (session && session.schoolId) return session.schoolId;
  } catch (e) { /* ignore */ }
  return null;
}

/** Builds /api/settings/{schoolId}[suffix], throwing early with a clear
 *  message instead of letting a bad URL silently 404 against the API. */
function _settingsUrl(suffix = '') {
  const schoolId = _getSchoolId();
  if (!schoolId) {
    throw new Error('No logged-in school found — please log in again before changing settings.');
  }
  return `${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}${suffix}`;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${options.method || 'GET'} ${url} failed (${res.status}) ${body}`);
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : null;
}

const apiGetSettings   = ()        => apiRequest(_settingsUrl());
const apiSaveAll       = (payload) => apiRequest(_settingsUrl(), { method: 'PUT', body: JSON.stringify(payload) });
const apiSaveTiming    = (payload) => apiRequest(_settingsUrl('/timing'), { method: 'PUT', body: JSON.stringify(payload) });
const apiResetSettings = ()        => apiRequest(_settingsUrl('/reset'), { method: 'POST' });

// ═══════════════════════════════════════════════
//  PORTAL LANGUAGE  (English / Urdu)
// ═══════════════════════════════════════════════
// WHERE THE CHOICE IS SAVED — the page does not decide this, and does not need to:
// it always sends the same request, and local-api.js (loaded on this page) decides
// where it lands based on the school's mode:
//
//   online  -> straight to the server            (PUT /api/settings/{schoolId}/language)
//   offline -> the phone's SQLite database       (local-api.js answers the request itself)
//   hybrid  -> the phone's database AND queued for upload when internet returns
//
// On top of that, admin-i18n.js keeps a copy in localStorage. That copy is only there
// so the correct language is painted on the FIRST frame of every page, before the
// settings row has been fetched. The settings row stays the source of truth: when it
// arrives and disagrees with the local copy, the saved value wins (see adoptFromSettings).

/** PUT the language on its own, so changing it can never overwrite another setting
 *  that the admin is still editing in a different tab of this page. */
const apiSaveLanguage = (lang) =>
  apiRequest(_settingsUrl('/language'), { method: 'PUT', body: JSON.stringify({ language: lang }) });

/**
 * Saves the language.
 *
 * Falls back to a whole-row PUT if the dedicated /language route answers 404 or 405,
 * so the portal keeps working on a server where the new endpoint has not been
 * deployed yet (the frontend and the backend are released separately).
 */
/** Did the row that came back actually carry the language we just sent?
 *
 *  A server whose settings table has no `language` column answers 200 to the
 *  save and then quietly drops the value - nothing fails, but nothing is
 *  stored either, and the portal reverts to English on the next device. The
 *  only way to know is to look at what the server echoed back.
 *
 *  true  = the row confirms it
 *  false = the row clearly disagrees
 *  null  = nothing to judge (no body, or not JSON) - so do not cry wolf
 */
function _confirmsLanguage(row, lang) {
  if (!row || typeof row !== 'object') return null;
  if (!('language' in row)) return false;          // the column is not there at all
  if (row.language == null || row.language === '') return false;
  return String(row.language).toLowerCase() === lang;
}

async function _persistLanguage(lang) {
  try {
    const saved = await apiSaveLanguage(lang);
    if (saved && typeof saved === 'object') _serverSettings = saved;
    return _confirmsLanguage(saved, lang);
  } catch (err) {
    const notDeployed = /\((404|405)\)/.test(String(err && err.message));
    if (!notDeployed) throw err;

    console.warn('[Settings] /language route not available, falling back to a full settings PUT.');
    // Merge onto the row we already hold so the fallback cannot blank anything out.
    const base = _serverSettings && typeof _serverSettings === 'object' ? _serverSettings : {};
    const payload = Object.assign({}, base, { language: lang });
    delete payload.id;
    delete payload.schoolId;
    delete payload.teacherPasswordHash;   // never echo a hash back to the server
    const saved = await apiSaveAll(payload);
    if (saved && typeof saved === 'object') _serverSettings = saved;
    return _confirmsLanguage(saved, lang);
  }
}

/** The wording under the cards: tells the admin whether this choice follows them
 *  to another device, which depends entirely on the school's mode. */
function _languageStorageNoteKey() {
  const M = window.SoftSchoolMode;
  const mode = M && typeof M.get === 'function' ? M.get() : 'online';
  if (mode === 'offline') return 'set.langNoteOffline';
  if (mode === 'hybrid')  return 'set.langNoteHybrid';
  return 'set.langNoteOnline';
}

function _paintLanguageCard(lang) {
  document.querySelectorAll('#lang-choice-grid .lang-option').forEach(opt => {
    const input = opt.querySelector('input[type="radio"]');
    const on = !!input && input.value === lang;
    if (input) input.checked = on;
    opt.classList.toggle('is-active', on);
    opt.setAttribute('aria-checked', on ? 'true' : 'false');
  });

  const note = document.getElementById('lang-storage-note');
  const text = document.getElementById('lang-storage-note-text');
  if (note && text && window.AdminI18n) {
    text.textContent = window.AdminI18n.t(_languageStorageNoteKey());
    note.hidden = false;
  }
}

/**
 * Switches the portal language.
 *
 * The screen flips FIRST and the save happens behind it. That order is deliberate:
 * the whole point of the setting is visible immediately, and the local copy written by
 * AdminI18n.setLang() already makes the choice survive a reload. If the server cannot
 * be reached we say so plainly rather than yanking the layout back to English, which
 * would look like a bug to the person who just tapped the button.
 */
async function changePortalLanguage(lang) {
  const I = window.AdminI18n;
  if (!I) return;

  const next = lang === 'ur' ? 'ur' : 'en';
  if (next === I.getLang()) return;              // already there: nothing to save

  const grid = document.getElementById('lang-choice-grid');
  if (grid) grid.classList.add('is-busy');       // a second tap cannot queue a conflicting save

  I.setLang(next);                               // re-render + mirror the layout, right now
  _paintLanguageCard(next);
  _retranslateDynamicUi();

  const label = next === 'ur' ? 'اردو' : 'English';
  const mode  = window.SoftSchoolMode && window.SoftSchoolMode.get ? window.SoftSchoolMode.get() : 'online';

  try {
    const stored = await _persistLanguage(next);
    if (stored === false) {
      // The request succeeded but the value did not stick. Saying "saved" here
      // would be a lie the admin only finds out about on another device.
      console.warn('[Settings] The server accepted the language but did not store it. ' +
                   'The school_settings table most likely has no `language` column yet.');
      showToast(I.t('set.langNotStored'), 'warning');
    } else {
      showToast(I.t(mode === 'hybrid' ? 'set.langSavedLocal' : 'set.langSaved', { lang: label }), 'success');
    }
  } catch (err) {
    console.error('[Settings] Could not save the language:', err);
    // The choice is still live on this device (localStorage), so don't undo it.
    showToast(I.t('set.langFailed'), 'error');
  } finally {
    if (grid) grid.classList.remove('is-busy');
  }
}

/** Labels that this page builds in JavaScript have to be rebuilt after a language
 *  change, because AdminI18n.apply() can only retranslate markup it can see. */
function _retranslateDynamicUi() {
  try { if (typeof initDate === 'function') initDate(); } catch (e) { /* ignore */ }
  try { if (typeof loadClasses === 'function') loadClasses(); } catch (e) { /* ignore */ }
  try { if (typeof renderAttendanceTiming === 'function') renderAttendanceTiming(); } catch (e) { /* ignore */ }
  try { if (typeof syncLateFeePrefix === 'function') syncLateFeePrefix(); } catch (e) { /* ignore */ }
  try { if (typeof updateLateFeePreview === 'function') updateLateFeePreview(); } catch (e) { /* ignore */ }
  try { if (typeof renderAdmissionFields === 'function') renderAdmissionFields(); } catch (e) { /* ignore */ }
}

/** Wires the two cards up. Called once, from DOMContentLoaded. */
function initLanguageCard() {
  const I = window.AdminI18n;
  if (!I) return;

  // The saved setting wins over the fast local copy: another device may have
  // changed it since this phone last looked.
  const saved = _serverSettings && _serverSettings.language;
  if (saved) I.adoptFromSettings(saved);

  _paintLanguageCard(I.getLang());

  document.querySelectorAll('#lang-choice-grid input[type="radio"]').forEach(input => {
    input.addEventListener('change', () => { if (input.checked) changePortalLanguage(input.value); });
  });

  // Keep the cards honest if some other part of the app switches language.
  window.addEventListener('softschool:lang-changed', (e) => {
    _paintLanguageCard((e.detail && e.detail.lang) || I.getLang());
  });
}


// ── Shape converters: backend (SchoolSettings.ClassFee) <-> frontend (name/sections[]) ──
function _classesApiToLocal(apiClasses) {
  return (Array.isArray(apiClasses) ? apiClasses : []).map(c => ({
    name:     c.className || '',
    fee:      c.fee  != null ? c.fee  : 0,
    fund:     c.fund != null ? c.fund : 0,
    sections: (c.sections || '').split(',').map(s => s.trim()).filter(Boolean),
  }));
}

function _classesLocalToApi(localClasses) {
  return (localClasses || []).map(c => ({
    className: c.name,
    fee:       c.fee,
    fund:      c.fund,
    sections:  (c.sections || []).join(','),
  }));
}

/**
 * Caches a SchoolSettings row from the backend into the in-memory
 * _serverSettings object. The backend is the sole source of truth;
 * no localStorage writes are made.
 */
function _mirrorServerSettingsToLocalStorage(s) {
  // Data is already stored in _serverSettings by loadSettingsFromServer().
  // This function is kept for compatibility but no longer writes to localStorage.
}

/** Fetches the settings row from the backend and caches it locally. */
async function loadSettingsFromServer() {
  try {
    const s = await apiGetSettings();
    _serverSettings = s;
    _mirrorServerSettingsToLocalStorage(s);
    return s;
  } catch (err) {
    console.warn('[Settings] Could not load settings from the server, falling back to local cache.', err);
    showToast('Could not reach the server — showing locally cached settings.', 'error');
    return null;
  }
}

// ═══════════════════════════════════════════════
//  TEXT
// ═══════════════════════════════════════════════
// Strings this file builds in JavaScript cannot carry a data-i18n attribute, so
// they go through here: Urdu when admin-i18n.js is loaded and knows the key,
// and the English that was always there otherwise.
//   Ti() - text that goes on screen  (adds the bidi isolate)
//   Tp() - a title, aria-label or value used for comparison (plain)
function Ti(key, fallback, vars) {
  const I = window.AdminI18n;
  return (I && I.has && I.has(key)) ? I.ti(key, vars) : fallback;
}
function Tp(key, fallback, vars) {
  const I = window.AdminI18n;
  return (I && I.has && I.has(key)) ? I.t(key, vars) : fallback;
}

// ═══════════════════════════════════════════════
//  DARK MODE
// ═══════════════════════════════════════════════
function toggleDarkMode() {
  const html = document.documentElement;
  const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('eduflow-theme', next);
}

// Same behaviour as Finance/Staff/Students: dark unless "light" was saved.
// Same format as the Finance header date (e.g. "Sun, Oct 4, 2026")
function initDate() {
  const el = document.getElementById('header-date');
  if (!el) return;
  // In Urdu the weekday and month names have to come from the dictionary, not
  // from toLocaleDateString: the device's locale data is often missing or wrong
  // for ur-PK, and the rest of the portal has to agree on one set of month names.
  if (window.AdminI18n && window.AdminI18n.getLang() === 'ur') {
    el.textContent = window.AdminI18n.formatDate(new Date());
    return;
  }
  el.textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

function initDarkMode() {
  const saved = localStorage.getItem('eduflow-theme');
  document.documentElement.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
}

// ═══════════════════════════════════════════════
//  ATTENDANCE → ABSENCE FINE HELPERS
// ═══════════════════════════════════════════════

/**
 * Returns absent days for a staff member this month.
 * Attendance data is managed by the backend — this returns 0
 * as the backend handles absence fine calculations server-side.
 */
function getAbsentDaysThisMonth(staffId) {
  return 0; // Absence data is fetched from the backend, not localStorage
}

/**
 * Calculates the fine amount for a staff card based on their penalty settings
 * and attendance records for the current month.
 */
function computeAbsenceFine(salary, penaltyType, penaltyValue, staffId) {
  const absentDays = getAbsentDaysThisMonth(staffId);
  if (!absentDays) return { fine: 0, absentDays: 0 };
  let fine = 0;
  if (penaltyType === 'percent') {
    // Per-day % of monthly salary
    fine = (salary * (penaltyValue / 100)) * absentDays;
  } else {
    fine = penaltyValue * absentDays;
  }
  return { fine: Math.round(fine), absentDays };
}

/**
 * Injects an absence-deduction badge into a teacher card if there are
 * absent records this month.
 */
function injectAbsenceBadge(card, salary, penaltyType, penaltyValue, staffId) {
  // Remove any existing badge first
  const old = card.querySelector('.absence-deduction-badge');
  if (old) old.remove();
  if (!staffId) return;

  const { fine, absentDays } = computeAbsenceFine(salary, penaltyType, penaltyValue, staffId);
  if (absentDays === 0) return;

  const badge = document.createElement('div');
  badge.className = 'absence-deduction-badge';
  badge.innerHTML = `
    <i class="fas fa-calendar-times"></i>
    <span>
      <strong>${absentDays} absent day${absentDays !== 1 ? 's' : ''}</strong> this month —
      deduction: <strong>Rs ${fine.toLocaleString()}</strong>
      <span style="color:var(--text-muted);font-size:11px;">(auto from attendance)</span>
    </span>
  `;
  card.querySelector('.penalty-section').after(badge);
}

// ═══════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
  initDarkMode();
  initDate();

  // Fetch the settings row from the backend first, then render every tab
  // from that (mirrored into localStorage as a cache along the way).
  await loadSettingsFromServer();

  // The language comes first: it decides which language every tab below renders in.
  initLanguageCard();

  loadSchoolInfo();
  loadClasses();
  loadLateFee();
  loadVariables();
  wirePayVariableLiveSync();
  syncCardsFromVariables();
  renderAttendanceTiming();

  // Sync penalty prefix in variables panel
  document.getElementById('var-penalty-type').addEventListener('change', function () {
    document.getElementById('var-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
  });

  // Sync late fee fine type prefix + live preview
  document.getElementById('latefee-type').addEventListener('change', () => {
    syncLateFeePrefix();
    updateLateFeePreview();
  });
  ['latefee-deadline-day', 'latefee-amount', 'latefee-grace', 'latefee-interval'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateLateFeePreview);
  });
  document.getElementById('latefee-repeat-enabled').addEventListener('change', updateLateFeePreview);
});

// ═══════════════════════════════════════════════
//  SIDEBAR
// ═══════════════════════════════════════════════
function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');
  document.body.style.overflow = '';
}

// ═══════════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════════
function switchTab(name, btn) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
  if (name === 'teacherlogin') refreshTeacherPasswordState();
  if (name === 'whatsapp' && window.waOnOpen) window.waOnOpen(); else if (window.waOnClose) window.waOnClose();
}

// ═══════════════════════════════════════════════
//  DEEP LINK:  settings.html#classes  (also #schoolinfo, #latefee, #variables, #attendance-timing, #teacherlogin, #admission)
//  Used by the dashboard setup card so its buttons land on the right tab.
// ═══════════════════════════════════════════════
function openTabFromHash() {
  const name = (location.hash || '').replace('#', '');
  if (!name || !document.getElementById('tab-' + name)) return;
  const btn = Array.from(document.querySelectorAll('.tab-btn')).find(b => (b.getAttribute('onclick') || '').indexOf("'" + name + "'") > -1);
  if (btn) switchTab(name, btn);
}
document.addEventListener('DOMContentLoaded', openTabFromHash);
window.addEventListener('hashchange', openTabFromHash);

// ═══════════════════════════════════════════════
//  TEACHER LOGIN  (default password + reset)
// ═══════════════════════════════════════════════
const STAFF_API_BASE = 'https://thesoftschool.com/api/staff';

function _flash(id, msg, ms = 3000) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  if (ms) setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, ms);
}

async function refreshTeacherPasswordState() {
  const el = document.getElementById('tl-state');
  if (!el) return;
  try {
    const r = await apiRequest(_settingsUrl('/teacher-password'));
    el.textContent = r && r.set
      ? Ti('set.pwdSet', '✓ A default password is set. Enter a new one to change it.')
      : Ti('set.pwdNotSet', 'Not set yet. Teachers cannot sign in until you set one.');
  } catch (e) { el.textContent = 'Could not check status.'; }
}

function toggleTeacherPassword() {
  const input = document.getElementById('tl-password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  document.getElementById('tl-eye').innerHTML = show ? '<i class="fas fa-eye-slash"></i> Hide' : '<i class="fas fa-eye"></i> Show';
}

async function saveTeacherDefaultPassword() {
  const input = document.getElementById('tl-password');
  const password = input.value.trim();
  if (password.length < 6) { _flash('tl-status', '⚠ Password must be at least 6 characters.'); return; }
  try {
    await apiRequest(_settingsUrl('/teacher-password'), { method: 'PUT', body: JSON.stringify({ password }) });
    input.value = '';
    _flash('tl-status', '✓ Default password saved.');
    refreshTeacherPasswordState();
  } catch (e) { _flash('tl-status', '⚠ Could not save. Try again.'); }
}

async function resetTeacherPassword() {
  const id = document.getElementById('tl-reset-id').value.trim();
  if (!id) { _flash('tl-reset-status', '⚠ Enter the Teacher ID.'); return; }
  try {
    await apiRequest(`${STAFF_API_BASE}/${encodeURIComponent(id)}/reset-password?schoolId=${encodeURIComponent(_getSchoolId())}`, { method: 'POST' });
    document.getElementById('tl-reset-id').value = '';
    _flash('tl-reset-status', '✓ Reset. Teacher can use the default password.');
  } catch (e) { _flash('tl-reset-status', /404/.test(e.message) ? '⚠ Teacher ID not found.' : '⚠ Could not reset. Try again.'); }
}

// ═══════════════════════════════════════════════
//  DELETE CONFIRM MODAL
// ═══════════════════════════════════════════════
function openDeleteModal(el, type) {
  _pendingDeleteEl   = el;
  _pendingDeleteType = type;

  const titleMap = {
    class: 'Delete this class?',
    teacher: 'Remove this teacher?',
    nonteaching: 'Remove this staff member?',
  };
  const bodyMap  = {
    class:       'This will permanently remove the class and its fee configuration. Students already admitted won\'t be affected.',
    teacher:     'This will remove the teacher record and their pay configuration from this system.',
    nonteaching: 'This will remove the non-teaching staff record and their pay configuration from this system.',
  };

  document.getElementById('modal-title').textContent = titleMap[type] || 'Confirm deletion';
  document.getElementById('modal-body').textContent  = bodyMap[type]  || 'Are you sure you want to delete this item?';
  document.getElementById('confirm-modal').classList.add('active');
}

function closeModal() {
  document.getElementById('confirm-modal').classList.remove('active');
  _pendingDeleteEl   = null;
  _pendingDeleteType = '';
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('modal-confirm-btn').addEventListener('click', () => {
    if (_pendingDeleteEl) {
      if (_pendingDeleteType === 'teacher') {
        const staffId = _pendingDeleteEl.dataset && _pendingDeleteEl.dataset.staffId;
        if (staffId) {
          const shared = getSharedTeachers();
          if (shared) setSharedTeachers(shared.filter(s => s.id !== staffId));
        }
      }
      if (_pendingDeleteType === 'nonteaching') {
        const staffId = _pendingDeleteEl.dataset && _pendingDeleteEl.dataset.staffId;
        if (staffId) {
          const shared = getSharedNonTeaching();
          if (shared) setSharedNonTeaching(shared.filter(s => s.id !== staffId));
        }
      }
      _pendingDeleteEl.remove();
      updateStaffCounts();
      showToast('Item deleted.', 'success');
    }
    closeModal();
  });

  document.getElementById('confirm-modal').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });
});

// ═══════════════════════════════════════════════
//  CLASSES
// ═══════════════════════════════════════════════
function loadClasses() {
  const classes = _serverSettings ? _classesApiToLocal(_serverSettings.classes) : DEFAULT_CLASSES;
  const grid  = document.getElementById('class-grid');
  grid.innerHTML = '';
  classes.forEach(c => appendClassCard(c.name, c.fee, c.fund, false, c.sections || []));
}

function appendClassCard(name, fee, fund, isNew = false, sections = []) {
  const grid  = document.getElementById('class-grid');
  const div   = document.createElement('div');
  div.className = 'class-card' + (isNew ? ' is-new' : '');
  const icon  = CLASS_ICONS[grid.children.length % CLASS_ICONS.length];
  const color = CLASS_COLORS[grid.children.length % CLASS_COLORS.length];

  // Remember the name this card started with (empty for a brand-new card).
  // saveAll() compares the CURRENT input value against this at save time to
  // detect a rename and cascade it to every student already in that class —
  // see _collectClassSectionRenames()/cascadeClassSectionRenames() below.
  div.dataset.originalName = isNew ? '' : (name || '');

  div.innerHTML = `
    <button class="delete-card-btn" title="${Tp('set.removeClassTitle', 'Remove class')}">
      <i class="fas fa-times"></i>
    </button>
    <div class="class-card-header">
      <div class="class-icon" style="background:${color}22; color:${color}"><i class="fas ${icon}"></i></div>
      <span class="class-badge ${isNew ? 'new-badge' : ''}">${isNew ? Ti('set.badgeNew', 'New') : Ti('set.badgeActive', 'Active')}</span>
    </div>
    <input type="text" class="class-name-input" value="${SSX.esc(name)}" placeholder="${Tp('set.classNamePh', 'Class name (e.g. Grade 3)')}">
    <div class="fee-row">
      <div>
        <div class="fee-label">${Ti('set.monthlyTuition', 'Monthly Tuition')}</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="fee-input-field" value="${fee}" placeholder="0" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="fee-label">${Ti('set.annualFundLbl', 'Annual Fund')}</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="fund-input-field" value="${fund}" placeholder="0" min="0" style="padding-left:28px;">
        </div>
      </div>
    </div>

    <div class="sections-block">
      <div class="sections-header">
        <div class="fee-label" style="margin:0;">${Ti('set.sectionsLbl', 'Sections')} <span class="sections-count">(${sections.length})</span></div>
        <button type="button" class="btn-add-section" title="${Tp('set.addSectionTitle', 'Add section')}">
          <i class="fas fa-plus"></i> ${Ti('set.addShort', 'Add')}
        </button>
      </div>
      <div class="sections-list"></div>
      <div class="sections-empty" style="${sections.length ? 'display:none' : ''}">
        ${Ti('set.noSectionsYet', 'No sections yet. Click')} <b>${Ti('set.addShort', 'Add')}</b> ${Ti('set.noSectionsTail', 'to create one (e.g. A, B, Rose).')}
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'class');
  });

  const listEl = div.querySelector('.sections-list');
  sections.forEach(s => listEl.appendChild(buildSectionChip(s, div)));

  div.querySelector('.btn-add-section').addEventListener('click', () => {
    const chip = buildSectionChip('', div, true);
    listEl.appendChild(chip);
    chip.querySelector('input').focus();
    updateSectionsCount(div);
  });

  grid.appendChild(div);
}

function buildSectionChip(value, cardEl, isNew = false) {
  const chip = document.createElement('span');
  chip.className = 'section-chip' + (isNew ? ' is-new' : '');
  // Same original-value tracking as the class card, scoped to this section
  // chip — see _collectClassSectionRenames() below.
  chip.dataset.originalValue = isNew ? '' : (value || '');
  chip.innerHTML = `
    <input type="text" class="section-chip-input" value="${value || ''}" placeholder="A" maxlength="20">
    <button type="button" class="section-chip-remove" title="Remove section">
      <i class="fas fa-times"></i>
    </button>
  `;
  chip.querySelector('.section-chip-remove').addEventListener('click', () => {
    chip.remove();
    updateSectionsCount(cardEl);
  });
  return chip;
}

function updateSectionsCount(cardEl) {
  const n = cardEl.querySelectorAll('.section-chip').length;
  const countEl = cardEl.querySelector('.sections-count');
  if (countEl) countEl.textContent = `(${n})`;
  const emptyEl = cardEl.querySelector('.sections-empty');
  if (emptyEl) emptyEl.style.display = n ? 'none' : '';
}

function addClassCard() {
  appendClassCard('', 0, 0, true, []);
  document.querySelector('.class-grid').lastElementChild.querySelector('.class-name-input').focus();
}

// ═══════════════════════════════════════════════
//  SCHOOL INFO / CONTACT DETAILS
// ═══════════════════════════════════════════════
function loadSchoolInfo() {
  const s = _serverSettings || {};
  // School name is no longer edited here — it is kept as-is on the server.
  document.getElementById('school-address').value   = s.schoolAddress   || '';
  document.getElementById('school-phone').value      = s.schoolPhone     || '';
  document.getElementById('school-phone-alt').value  = s.schoolPhoneAlt  || '';
  document.getElementById('school-email').value      = s.schoolEmail     || '';
  document.getElementById('school-website').value    = s.schoolWebsite   || '';
  document.getElementById('school-principal').value  = s.schoolPrincipal || '';
  document.getElementById('school-reg-no').value     = s.schoolRegNo     || '';
  _admInitFromServer();
  renderAdmissionFields();
}

function collectSchoolInfo() {
  return {
    // School Name is not editable on this page any more; send back the stored one
    // so saving never blanks it (the server also keeps it if empty).
    name:      ((_serverSettings && _serverSettings.schoolName) || '').trim(),
    address:   document.getElementById('school-address').value.trim(),
    phone:     document.getElementById('school-phone').value.trim(),
    phoneAlt:  document.getElementById('school-phone-alt').value.trim(),
    email:     document.getElementById('school-email').value.trim(),
    website:   document.getElementById('school-website').value.trim(),
    principal: document.getElementById('school-principal').value.trim(),
    regNo:     document.getElementById('school-reg-no').value.trim(),
  };
}

function saveSchoolInfo() {
  // School info is saved to the backend via saveAll() — no localStorage write needed.
}

// ═══════════════════════════════════════════════
//  NEW ADMISSION — MANDATORY FIELD SWITCHES
//  Each switch = the red "*" on that field of the New Admission form in
//  Student Management. ON = mandatory (default), OFF = optional.
//  Saved as a comma-separated list of the OFF keys (admissionOptionalFields).
//  Keys are the form input `name`s used by manage-students.js / the backend.
// ═══════════════════════════════════════════════
const ADMISSION_FIELD_GROUPS = [
  { title: 'Academic & System', icon: 'fa-university', fields: [
    { key: 'admissionDate', label: 'Admission Date' },
    { key: 'studentClass',  label: 'Class / Grade', note: 'Also drives roll number & tuition fee' },
    { key: 'section',       label: 'Section', note: 'Only applies when the class has sections' },
  ]},
  { title: 'Personal Information', icon: 'fa-user', fields: [
    { key: 'fullName',     label: 'Student Full Name' },
    { key: 'gender',       label: 'Gender' },
    { key: 'dob',          label: 'Date of Birth' },
    { key: 'studentBform', label: 'Student B-Form / CNIC Number' },
    { key: 'orphanStatus', label: 'Orphan Status' },
  ]},
  { title: 'Guardian Information', icon: 'fa-users', fields: [
    { key: 'guardianName', label: 'Guardian Full Name' },
    { key: 'guardianRole', label: 'Guardian Relation' },
    { key: 'guardianCnic', label: 'Guardian CNIC Number' },
  ]},
  { title: 'Contact & Documentation', icon: 'fa-phone-alt', fields: [
    { key: 'phone1',           label: 'Primary Phone' },
    { key: 'phone2',           label: 'WhatsApp Number' },
    { key: 'permanentAddress', label: 'Permanent Address' },
    { key: 'mailingAddress',   label: 'Mailing Address' },
  ]},
];
const ADMISSION_ALL_KEYS = ADMISSION_FIELD_GROUPS.flatMap(g => g.fields.map(f => f.key));

// ── Field edits, custom fields & deleted fields — FRONTEND ONLY ────────
// Everything below lives in this browser's localStorage. Nothing is sent to
// the backend. Other pages can read the merged result with
// window.getAdmissionFieldConfig().
const ADMISSION_OVERRIDES_KEY = 'eduflow-admission-field-overrides'; // { key: {label,type,config} } for built-in fields
const ADMISSION_CUSTOM_KEY    = 'eduflow-admission-custom-fields';   // [ {key,label,category,type,required,config} ]
const ADMISSION_DELETED_KEY   = 'eduflow-admission-deleted-fields';  // [ built-in keys that were deleted ]
const ADMISSION_CATS_KEY      = 'eduflow-admission-custom-categories'; // [ {id:'cat_x', title} ] sections made by the admin
const ADMISSION_FEEMODES_KEY  = 'eduflow-admission-fee-modes';      // { standardFee:'auto'|'manual', netPayable:'auto'|'manual' }
const ADMISSION_FEE_FIELDS    = [
  { key: 'standardFee', label: 'Standard Tuition Fee', autoHint: 'Filled in from the class fee in Settings → Classes' },
  { key: 'netPayable',  label: 'Net Payable',          autoHint: 'Calculated from the fees and discounts' },
];
const ADMISSION_MAX_CUSTOM    = 50;
const ADMISSION_MAX_CATS      = 15;

const ADMISSION_CATEGORIES = ADMISSION_FIELD_GROUPS
  .map(g => ({ id: g.title, title: g.title, icon: g.icon }))
  .concat([
    { id: 'Fees & Payments', title: 'Fees & Payments', icon: 'fa-money-bill-wave' },
    { id: 'Other',           title: 'Other',           icon: 'fa-ellipsis' },
  ]);

const ADMISSION_FIELD_TYPES = [
  { value: 'string',  label: 'String (text)',        icon: 'fa-font' },
  { value: 'char',    label: 'Char (single letter)', icon: 'fa-a' },
  { value: 'text',    label: 'Long text',            icon: 'fa-align-left' },
  { value: 'number',  label: 'Number (integer)',     icon: 'fa-hashtag' },
  { value: 'decimal', label: 'Decimal',              icon: 'fa-percent' },
  { value: 'boolean', label: 'Boolean (Yes / No)',   icon: 'fa-toggle-on' },
  { value: 'date',    label: 'Date',                 icon: 'fa-calendar-day' },
  { value: 'email',   label: 'Email',                icon: 'fa-envelope' },
  { value: 'phone',   label: 'Phone',                icon: 'fa-phone' },
  { value: 'dropdown', label: 'Dropdown (choose from a list)', icon: 'fa-list' },
];

// Built-in fields whose type can be changed (the New Admission form supports it for these).
const ADMISSION_TYPE_EDITABLE = ['fullName', 'gender', 'guardianName', 'guardianRole'];

const ADMISSION_MAX_OPTIONS = 50;   // options per dropdown
const ADMISSION_MAX_OPTION_LEN = 60;

/** Type-specific settings ("config") kept next to each field:
 *    dropdown       → { options: ['A','B',...] }
 *    string / text  → { maxLength: n }
 *    number/decimal → { min: n, max: n }
 *    date           → { noFuture: true }
 *  Anything that does not belong to the field's type is dropped. */
function _admCleanConfig(type, cfg) {
  cfg = cfg && typeof cfg === 'object' ? cfg : {};
  const out = {};
  const num = v => {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
  };
  if (type === 'dropdown') {
    const seen = new Set();
    const opts = [];
    (Array.isArray(cfg.options) ? cfg.options : []).forEach(o => {
      const s = String(o == null ? '' : o).replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, ADMISSION_MAX_OPTION_LEN);
      if (!s || seen.has(s.toLowerCase())) return;
      seen.add(s.toLowerCase());
      opts.push(s);
    });
    out.options = opts.slice(0, ADMISSION_MAX_OPTIONS);
  } else if (type === 'string' || type === 'text') {
    const n = num(cfg.maxLength);
    if (n != null && n >= 1) out.maxLength = Math.min(Math.floor(n), 5000);
  } else if (type === 'number' || type === 'decimal') {
    let mn = num(cfg.min), mx = num(cfg.max);
    if (type === 'number') { if (mn != null) mn = Math.trunc(mn); if (mx != null) mx = Math.trunc(mx); }
    if (mn != null) out.min = mn;
    if (mx != null) out.max = mx;
  } else if (type === 'date') {
    if (cfg.noFuture === true) out.noFuture = true;
  }
  return out;
}

/** Short human text for a field's config, e.g. "4 options", "max 50 chars", "0 – 100". */
function _admConfigSummary(type, cfg) {
  cfg = cfg || {};
  if (type === 'dropdown') {
    const n = (cfg.options || []).length;
    return n + ' option' + (n === 1 ? '' : 's');
  }
  if (cfg.maxLength) return 'max ' + cfg.maxLength + ' chars';
  if (cfg.min != null && cfg.max != null) return cfg.min + ' – ' + cfg.max;
  if (cfg.min != null) return '≥ ' + cfg.min;
  if (cfg.max != null) return '≤ ' + cfg.max;
  if (cfg.noFuture) return 'no future dates';
  return '';
}

const ADMISSION_DEFAULT_TYPES = {
  admissionDate: 'date', studentClass: 'string', section: 'string',
  fullName: 'string', gender: 'string', dob: 'date', studentBform: 'string', orphanStatus: 'boolean',
  guardianName: 'string', guardianRole: 'string', guardianCnic: 'string',
  phone1: 'phone', phone2: 'phone', permanentAddress: 'text', mailingAddress: 'text',
};

/** Built-in sections + the ones the admin created. Built-in ids are their titles; custom ids are 'cat_…'. */
function getAdmissionCategories() {
  const base = ADMISSION_CATEGORIES.slice(0, -1);              // everything but 'Other'
  const mine = loadAdmissionCategories().map(c => ({ id: c.id, title: c.title, icon: 'fa-layer-group', custom: true }));
  return base.concat(mine, ADMISSION_CATEGORIES.slice(-1));    // 'Other' stays last
}
window.getAdmissionCategories = getAdmissionCategories;

function _admEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function _admTypeInfo(value) {
  return ADMISSION_FIELD_TYPES.find(t => t.value === value) || ADMISSION_FIELD_TYPES[0];
}
function _admCategoryInfo(id) {
  const all = getAdmissionCategories();
  return all.find(c => c.id === id) || all[all.length - 1];
}
function _admFieldDef(key) {
  for (const g of ADMISSION_FIELD_GROUPS) {
    const f = g.fields.find(x => x.key === key);
    if (f) return f;
  }
  return null;
}
function _admRead(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
  catch (e) { return fallback; }
}
function _admWrite(key, value, isEmpty) {
  try {
    if (isEmpty) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { return false; }
  if (!_admSyncMuted) _admScheduleSync();   // every edit is also stored on the server
  return true;
}

// ── Backend sync (SchoolSettings.admissionFieldConfig) ─────────────────
// The server holds the real copy, so every admin / device of the school sees the
// same form. localStorage stays as a write-through cache, because other pages
// (e.g. manage-students.js) read window.getAdmissionFieldConfig() synchronously.
let _admSyncMuted = false;
let _admSyncTimer = null;

const apiSaveAdmissionFields = (blob) =>
  apiRequest(_settingsUrl('/admission-fields'), { method: 'PUT', body: JSON.stringify({ config: blob }) });

/** The three stored pieces as one JSON string (never blank, so "saved but empty" differs from "never saved"). */
function _admBuildBlob() {
  return JSON.stringify({
    v: 1,
    overrides: loadAdmissionOverrides(),
    custom:    loadAdmissionCustomFields(),
    deleted:   loadAdmissionDeleted(),
    categories: loadAdmissionCategories(),
    feeModes:  (() => { const m = loadAdmissionFeeModes(), o = {}; ADMISSION_FEE_FIELDS.forEach(f => { if (m[f.key] === 'manual') o[f.key] = 'manual'; }); return o; })(),
  });
}

/** Server → local cache. Returns true when the server had a usable config. */
function _admMirrorFromServer(raw) {
  let cfg;
  try { cfg = JSON.parse(raw); } catch (e) { return false; }
  if (!cfg || typeof cfg !== 'object') return false;
  _admSyncMuted = true;                       // mirroring must not echo back to the server
  try {
    const ov = cfg.overrides && typeof cfg.overrides === 'object' && !Array.isArray(cfg.overrides) ? cfg.overrides : {};
    const cu = Array.isArray(cfg.custom) ? cfg.custom : [];
    const de = Array.isArray(cfg.deleted) ? cfg.deleted : [];
    const fm = cfg.feeModes && typeof cfg.feeModes === 'object' && !Array.isArray(cfg.feeModes) ? cfg.feeModes : {};
    _admWrite(ADMISSION_FEEMODES_KEY, fm, !Object.keys(fm).length);
    const ca = Array.isArray(cfg.categories) ? cfg.categories : [];
    _admWrite(ADMISSION_CATS_KEY,      ca, !ca.length);   // before the fields, which are checked against it
    _admWrite(ADMISSION_OVERRIDES_KEY, ov, !Object.keys(ov).length);
    _admWrite(ADMISSION_CUSTOM_KEY,    cu, !cu.length);
    _admWrite(ADMISSION_DELETED_KEY,   de, !de.length);
  } finally { _admSyncMuted = false; }
  return true;
}

/** Called when the Admission tab is built. Server wins; a school that only has
 *  browser-local edits (made before this existed) gets them uploaded once. */
function _admInitFromServer() {
  if (!_serverSettings) return;               // server unreachable: keep working from the local cache
  const raw = _serverSettings.admissionFieldConfig;
  if (raw && String(raw).trim()) { _admMirrorFromServer(raw); return; }
  const hasLocal = loadAdmissionCustomFields().length || loadAdmissionCategories().length || Object.keys(_admRead(ADMISSION_FEEMODES_KEY, {})).length || loadAdmissionDeleted().length
                || Object.keys(loadAdmissionOverrides()).length;
  if (hasLocal) _admScheduleSync();
}

function _admScheduleSync() {
  clearTimeout(_admSyncTimer);
  _admSyncTimer = setTimeout(_admPushToServer, 300);
}

async function _admPushToServer() {
  const blob = _admBuildBlob();
  try {
    let saved;
    try {
      saved = await apiSaveAdmissionFields(blob);
    } catch (err) {
      // Backend without the new route yet: fall back to a whole-row save (like the language save does).
      if (!/\((404|405)\)/.test(String(err && err.message))) throw err;
      const base = _serverSettings && typeof _serverSettings === 'object' ? _serverSettings : {};
      const payload = Object.assign({}, base, { admissionFieldConfig: blob });
      delete payload.id; delete payload.schoolId; delete payload.teacherPasswordHash;
      saved = await apiSaveAll(payload);
    }
    if (saved && typeof saved === 'object') _serverSettings = saved;
  } catch (err) {
    console.error('[Settings] Could not save the admission fields to the server:', err);
    if (typeof showToast === 'function') showToast('Admission field changes could not be saved to the server.', 'error');
  }
}

// — edits to built-in fields —
function loadAdmissionOverrides() {
  const raw = _admRead(ADMISSION_OVERRIDES_KEY, {});
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.keys(raw).forEach(k => {
    if (!ADMISSION_ALL_KEYS.includes(k) || !raw[k] || typeof raw[k] !== 'object') return;
    const label = typeof raw[k].label === 'string' ? raw[k].label.trim().slice(0, 60) : '';
    const type  = ADMISSION_FIELD_TYPES.some(t => t.value === raw[k].type) ? raw[k].type : '';
    const config = _admCleanConfig(type || ADMISSION_DEFAULT_TYPES[k] || 'string', raw[k].config);
    if (label || type || Object.keys(config).length) out[k] = { label, type, config };
  });
  return out;
}
function saveAdmissionOverrides(map) {
  return _admWrite(ADMISSION_OVERRIDES_KEY, map, !Object.keys(map).length);
}

// — fee fields: calculated automatically, or editable by the user —
function loadAdmissionFeeModes() {
  const raw = _admRead(ADMISSION_FEEMODES_KEY, {});
  const out = {};
  ADMISSION_FEE_FIELDS.forEach(f => { out[f.key] = raw && raw[f.key] === 'manual' ? 'manual' : 'auto'; });
  return out;
}
function saveAdmissionFeeModes(modes) {
  const slim = {};
  ADMISSION_FEE_FIELDS.forEach(f => { if (modes[f.key] === 'manual') slim[f.key] = 'manual'; });   // 'auto' is the default
  return _admWrite(ADMISSION_FEEMODES_KEY, slim, !Object.keys(slim).length);
}
window.getAdmissionFeeModes = loadAdmissionFeeModes;

// — custom categories (sections) —
function loadAdmissionCategories() {
  const raw = _admRead(ADMISSION_CATS_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set(ADMISSION_CATEGORIES.map(c => c.title.toLowerCase()));
  const out = [];
  raw.forEach(c => {
    if (!c || typeof c !== 'object') return;
    const id = String(c.id || '');
    const title = String(c.title || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!/^cat_[a-z0-9_]{1,40}$/.test(id) || !title || seen.has(title.toLowerCase())) return;
    seen.add(title.toLowerCase());
    out.push({ id, title });
  });
  return out.slice(0, ADMISSION_MAX_CATS);
}
function saveAdmissionCategories(list) {
  return _admWrite(ADMISSION_CATS_KEY, list, !list.length);
}
function _admNewCategoryId(title) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'section';
  const used = new Set(loadAdmissionCategories().map(c => c.id));
  let id = 'cat_' + slug, i = 0;
  while (used.has(id)) { i++; id = 'cat_' + slug + '_' + i; }
  return id;
}
/** Create (or rename, when id is given) a section. Returns '' on success, otherwise the error text. */
function saveAdmissionCategory(title, id) {
  title = String(title || '').replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (!title) return 'Category name cannot be empty.';
  if (title.length > 40) return 'Category name is too long (max 40).';
  const list = loadAdmissionCategories();
  if (getAdmissionCategories().some(c => c.id !== id && c.title.toLowerCase() === title.toLowerCase())) {
    return '"' + title + '" already exists.';
  }
  if (id) { const c = list.find(x => x.id === id); if (c) c.title = title; }
  else {
    if (list.length >= ADMISSION_MAX_CATS) return 'Category limit reached (' + ADMISSION_MAX_CATS + ').';
    list.push({ id: _admNewCategoryId(title), title });
  }
  return saveAdmissionCategories(list) ? '' : 'Could not save in this browser (storage blocked).';
}

// — custom fields —
function loadAdmissionCustomFields() {
  const raw = _admRead(ADMISSION_CUSTOM_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  raw.forEach(f => {
    if (!f || typeof f !== 'object') return;
    const key = String(f.key || '');
    const label = String(f.label || '').trim().slice(0, 60);
    if (!/^custom_[a-z0-9_]{1,50}$/.test(key) || seen.has(key) || !label) return;
    seen.add(key);
    const type = ADMISSION_FIELD_TYPES.some(t => t.value === f.type) ? f.type : 'string';
    out.push({
      key, label,
      category: getAdmissionCategories().some(c => c.id === f.category) ? f.category : 'Other',
      type,
      required: f.required === true,
      config: _admCleanConfig(type, f.config),
    });
  });
  return out.slice(0, ADMISSION_MAX_CUSTOM);
}
function saveAdmissionCustomFields(list) {
  return _admWrite(ADMISSION_CUSTOM_KEY, list, !list.length);
}
function _admNewKey(label) {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'field';
  const used = new Set(loadAdmissionCustomFields().map(f => f.key));
  let key = 'custom_' + slug, i = 0;
  while (used.has(key)) { i++; key = 'custom_' + slug + '_' + i; }
  return key;
}
/** Custom fields are frontend-only, so their mandatory switch is stored straight away. */
function persistAdmissionCustomRequired() {
  const state = {};
  document.querySelectorAll('#admission-fields-list .adm-toggle').forEach(cb => {
    if (cb.dataset.key.indexOf('custom_') === 0) state[cb.dataset.key] = cb.checked;
  });
  const list = loadAdmissionCustomFields();
  list.forEach(f => { if (f.key in state) f.required = state[f.key]; });
  saveAdmissionCustomFields(list);
}

// — deleted built-in fields —
function loadAdmissionDeleted() {
  const raw = _admRead(ADMISSION_DELETED_KEY, []);
  return Array.isArray(raw) ? raw.filter(k => ADMISSION_ALL_KEYS.includes(k)) : [];
}
function saveAdmissionDeleted(list) {
  return _admWrite(ADMISSION_DELETED_KEY, list, !list.length);
}

/** Active (not deleted) fields, built-in + custom, merged with every edit:
 *  [{ key, label, type, config, category, required, custom, edited, defaultLabel, defaultType }]
 *  config.options (string[]) is set when type === 'dropdown' - the New Admission form
 *  should render a <select> from it. */
function getAdmissionFieldConfig() {
  const ov = loadAdmissionOverrides();
  const deleted = new Set(loadAdmissionDeleted());
  const optional = new Set(String((_serverSettings || {}).admissionOptionalFields || '')
    .split(',').map(k => k.trim()).filter(Boolean));
  const out = [];
  ADMISSION_FIELD_GROUPS.forEach(g => g.fields.forEach(f => {
    if (deleted.has(f.key)) return;
    const o = ov[f.key] || {};
    const defaultType = ADMISSION_DEFAULT_TYPES[f.key] || 'string';
    const type = o.type || defaultType;
    out.push({
      key: f.key, label: o.label || f.label, type, config: _admCleanConfig(type, o.config),
      category: g.title, required: !optional.has(f.key), custom: false,
      edited: !!(o.label || o.type || (o.config && Object.keys(o.config).length)),
      defaultLabel: f.label, defaultType, note: f.note || '',
    });
  }));
  loadAdmissionCustomFields().forEach(f => out.push({
    key: f.key, label: f.label, type: f.type, config: f.config || {}, category: f.category, required: f.required,
    custom: true, edited: false, defaultLabel: f.label, defaultType: f.type, note: '',
  }));
  return out;
}
window.getAdmissionFieldConfig = getAdmissionFieldConfig;

function _ensureAdmissionToolbar(deletedCount) {
  const bulk = document.querySelector('#admission-fields-card .adm-bulk');
  if (!bulk) return;
  let add = document.getElementById('adm-add-btn');
  if (!add) {
    add = document.createElement('button');
    add.type = 'button'; add.id = 'adm-add-btn'; add.className = 'adm-bulk-btn adm-add-btn';
    add.innerHTML = '<i class="fas fa-plus"></i> <span>Add Field</span>';
    add.addEventListener('click', () => openAdmissionFieldEditor(null));
    bulk.insertBefore(add, bulk.firstChild);
  }
  if (!document.getElementById('adm-addcat-btn')) {
    const ac = document.createElement('button');
    ac.type = 'button'; ac.id = 'adm-addcat-btn'; ac.className = 'adm-bulk-btn';
    ac.innerHTML = '<i class="fas fa-layer-group"></i> <span>Add Category</span>';
    ac.addEventListener('click', () => openAdmissionCategoryEditor(null));
    const addBtn = document.getElementById('adm-add-btn');
    bulk.insertBefore(ac, addBtn ? addBtn.nextSibling : bulk.firstChild);
  }
  let rs = document.getElementById('adm-restore-btn');
  if (!rs) {
    rs = document.createElement('button');
    rs.type = 'button'; rs.id = 'adm-restore-btn'; rs.className = 'adm-bulk-btn';
    rs.innerHTML = '<i class="fas fa-rotate-left"></i> <span></span>';
    rs.addEventListener('click', () => {
      saveAdmissionDeleted([]);
      renderAdmissionFields();
      if (typeof showToast === 'function') showToast('Deleted fields restored.', 'success');
    });
    bulk.appendChild(rs);
  }
  rs.style.display = deletedCount ? '' : 'none';
  rs.querySelector('span').textContent = 'Restore deleted (' + deletedCount + ')';
}

/** The "Fee fields" card above the field list: each fee is either calculated for the user or typed by the user. */
function _ensureAdmissionFeeModes(host) {
  let box = document.getElementById('adm-fee-modes');
  if (!box) {
    box = document.createElement('div');
    box.id = 'adm-fee-modes';
    box.className = 'adm-fee-modes';
    host.parentNode.insertBefore(box, host);
  }
  const modes = loadAdmissionFeeModes();
  box.innerHTML = '<div class="adm-group-title"><i class="fas fa-calculator"></i> Fee fields on the admission form</div>' +
    ADMISSION_FEE_FIELDS.map(f => `
      <div class="adm-row">
        <div class="adm-row-text">
          <div class="adm-row-label">${_admEsc(f.label)}</div>
          <div class="adm-row-note" data-hint="${_admEsc(f.key)}"></div>
        </div>
        <select class="adm-edit-input adm-fee-mode" data-fee="${_admEsc(f.key)}" aria-label="${_admEsc(f.label)}">
          <option value="auto">Automatic (calculated)</option>
          <option value="manual">Editable (user can change)</option>
        </select>
      </div>`).join('');
  box.querySelectorAll('.adm-fee-mode').forEach(sel => {
    const f = ADMISSION_FEE_FIELDS.find(x => x.key === sel.dataset.fee);
    const hint = () => {
      box.querySelector('[data-hint="' + f.key + '"]').textContent = sel.value === 'manual'
        ? 'The value is still suggested automatically, but whoever fills the form can overwrite it.'
        : f.autoHint + '. It cannot be edited on the form.';
    };
    sel.value = modes[f.key];
    hint();
    sel.addEventListener('change', () => {
      const m = loadAdmissionFeeModes();
      m[f.key] = sel.value;
      hint();
      if (saveAdmissionFeeModes(m) && typeof showToast === 'function') showToast(f.label + ': ' + (sel.value === 'manual' ? 'editable' : 'automatic') + '.', 'success');
    });
  });
}

function renderAdmissionFields() {
  const host = document.getElementById('admission-fields-list');
  if (!host) return;
  _ensureAdmissionFeeModes(host);
  // Keep unsaved toggle changes of built-in fields when we only re-render after an edit.
  const live = {};
  host.querySelectorAll('.adm-toggle').forEach(cb => { live[cb.dataset.key] = cb.checked; });
  const cfg = getAdmissionFieldConfig();
  _ensureAdmissionToolbar(loadAdmissionDeleted().length);

  const rowHtml = c => {
    const checked = (!c.custom && c.key in live) ? live[c.key] : c.required;
    const t = _admTypeInfo(c.type);
    const summary = _admConfigSummary(c.type, c.config);
    const optList = (c.type === 'dropdown' && c.config && c.config.options && c.config.options.length)
      ? 'Options: ' + c.config.options.slice(0, 6).join(', ') + (c.config.options.length > 6 ? ' …' : '')
      : '';
    return `
      <div class="adm-row" data-key="${_admEsc(c.key)}">
        <div class="adm-row-text">
          <div class="adm-row-label">${_admEsc(c.label)} <span class="adm-star">*</span>
            ${c.custom ? '<span class="adm-edited adm-custom" title="Custom field">custom</span>'
              : (c.edited ? '<span class="adm-edited" title="Customised in this browser">edited</span>' : '')}
          </div>
          ${c.note ? `<div class="adm-row-note">${_admEsc(c.note)}</div>` : ''}
          ${optList ? `<div class="adm-row-note">${_admEsc(optList)}</div>` : ''}
        </div>
        <span class="adm-type" title="Field type"><i class="fas ${t.icon}"></i> ${_admEsc(t.label.split(' (')[0])}${summary ? ' · ' + _admEsc(summary) : ''}</span>
        <button type="button" class="adm-edit-btn" data-act="edit" data-key="${_admEsc(c.key)}" title="Edit field"><i class="fas fa-pen"></i></button>
        <button type="button" class="adm-edit-btn adm-del-btn" data-act="del" data-key="${_admEsc(c.key)}" title="Delete field"><i class="fas fa-trash"></i></button>
        <span class="adm-state"></span>
        <label class="toggle-switch" title="Mandatory on/off">
          <input type="checkbox" class="adm-toggle" data-key="${_admEsc(c.key)}" ${checked ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>`;
  };

  host.innerHTML = getAdmissionCategories().map(cat => {
    const rows = cfg.filter(f => f.category === cat.id);
    if (!rows.length && !cat.custom) return '';
    const tools = cat.custom ? `
        <span class="adm-cat-tools">
          <button type="button" class="adm-edit-btn" data-act="cat-edit" data-cat="${_admEsc(cat.id)}" title="Rename category"><i class="fas fa-pen"></i></button>
          <button type="button" class="adm-edit-btn adm-del-btn" data-act="cat-del" data-cat="${_admEsc(cat.id)}" title="Delete category"><i class="fas fa-trash"></i></button>
        </span>` : '';
    return `
    <div class="adm-group">
      <div class="adm-group-title"><i class="fas ${cat.icon}"></i> ${_admEsc(cat.title)}${cat.custom ? ' <span class="adm-edited adm-custom">custom</span>' : ''}${tools}</div>
      ${rows.length ? rows.map(rowHtml).join('') : '<div class="adm-empty adm-empty-cat">No fields yet. Use “Add Field” and pick this category.</div>'}
    </div>`;
  }).join('') || '<div class="adm-empty">No fields. Use “Add Field”, or “Restore deleted” to bring the original fields back.</div>';

  host.querySelectorAll('.adm-toggle').forEach(cb => cb.addEventListener('change', () => {
    refreshAdmissionRowStates();
    if (cb.dataset.key.indexOf('custom_') === 0) persistAdmissionCustomRequired();
  }));
  host.querySelectorAll('.adm-edit-btn').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.act === 'cat-edit') openAdmissionCategoryEditor(b.dataset.cat);
    else if (b.dataset.act === 'cat-del') deleteAdmissionCategory(b.dataset.cat);
    else if (b.dataset.act === 'del') deleteAdmissionField(b.dataset.key);
    else openAdmissionFieldEditor(b.dataset.key);
  }));
  refreshAdmissionRowStates();
}

async function deleteAdmissionField(key) {
  const f = getAdmissionFieldConfig().find(x => x.key === key);
  if (!f) return;
  const ok = await showConfirmDialog(
    f.custom
      ? 'Delete the custom field "' + f.label + '"? This cannot be undone.'
      : 'Remove "' + f.label + '" from the admission fields? You can bring it back with "Restore deleted".',
    { title: 'Delete Field', confirmLabel: 'Delete' }
  );
  if (!ok) return;
  if (f.custom) {
    saveAdmissionCustomFields(loadAdmissionCustomFields().filter(x => x.key !== key));
  } else {
    const del = loadAdmissionDeleted();
    if (!del.includes(key)) del.push(key);
    saveAdmissionDeleted(del);
  }
  renderAdmissionFields();
  if (typeof showToast === 'function') showToast('Field deleted.', 'success');
}

// ── Category dialog ───────────────────────────────────────────────────
function openAdmissionCategoryEditor(id) {
  const cur = id ? loadAdmissionCategories().find(c => c.id === id) : null;
  let ov = document.getElementById('adm-cat-modal');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.id = 'adm-cat-modal';
    ov.innerHTML = `
      <div class="modal-box adm-edit-box" role="dialog" aria-modal="true" aria-labelledby="adm-cat-title">
        <h3 id="adm-cat-title"></h3>
        <p class="adm-edit-sub">A category becomes its own section on the New Admission form and on the student profile.</p>
        <label class="adm-edit-lbl" for="adm-cat-name">Category name</label>
        <input type="text" id="adm-cat-name" class="adm-edit-input" maxlength="40" autocomplete="off" placeholder="e.g. Transport, Medical, Fees">
        <div class="adm-edit-err" id="adm-cat-err"></div>
        <div class="modal-actions adm-edit-actions">
          <button type="button" class="btn-cancel" id="adm-cat-cancel">Cancel</button>
          <button type="button" class="btn-save" id="adm-cat-apply"><span></span></button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const close = () => ov.classList.remove('active');
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    document.getElementById('adm-cat-cancel').addEventListener('click', close);
    document.addEventListener('keydown', e => {
      if (!ov.classList.contains('active')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Enter' && e.target.id === 'adm-cat-name') { e.preventDefault(); document.getElementById('adm-cat-apply').click(); }
    });
  }
  const nameEl = document.getElementById('adm-cat-name');
  const errEl  = document.getElementById('adm-cat-err');
  document.getElementById('adm-cat-title').textContent = cur ? 'Rename Category' : 'Add Category';
  nameEl.value = cur ? cur.title : '';
  errEl.textContent = '';
  const apply = document.getElementById('adm-cat-apply');
  const apply2 = apply.cloneNode(true); apply.replaceWith(apply2);
  apply2.querySelector('span').textContent = cur ? 'Save' : 'Add Category';
  apply2.addEventListener('click', () => {
    const err = saveAdmissionCategory(nameEl.value, cur ? cur.id : null);
    if (err) { errEl.textContent = err; return; }
    ov.classList.remove('active');
    renderAdmissionFields();
    if (typeof showToast === 'function') showToast(cur ? 'Category renamed.' : 'Category added.', 'success');
  });
  ov.classList.add('active');
  setTimeout(() => { nameEl.focus(); nameEl.select(); }, 30);
}

async function deleteAdmissionCategory(id) {
  const cat = loadAdmissionCategories().find(c => c.id === id);
  if (!cat) return;
  const fields = loadAdmissionCustomFields().filter(f => f.category === id);
  const ok = await showConfirmDialog(
    fields.length
      ? 'Delete the category "' + cat.title + '"? Its ' + fields.length + ' field(s) will move to "Other".'
      : 'Delete the empty category "' + cat.title + '"?',
    { title: 'Delete Category', confirmLabel: 'Delete' }
  );
  if (!ok) return;
  const list = loadAdmissionCustomFields();
  list.forEach(f => { if (f.category === id) f.category = 'Other'; });
  saveAdmissionCustomFields(list);
  saveAdmissionCategories(loadAdmissionCategories().filter(c => c.id !== id));
  renderAdmissionFields();
  if (typeof showToast === 'function') showToast('Category deleted.', 'success');
}

// ── Add / Edit dialog ─────────────────────────────────────────────────
function _ensureAdmissionEditor() {
  let ov = document.getElementById('adm-edit-modal');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.id = 'adm-edit-modal';
  ov.innerHTML = `
    <div class="modal-box adm-edit-box" role="dialog" aria-modal="true" aria-labelledby="adm-edit-title">
      <h3 id="adm-edit-title">Edit Field</h3>
      <p class="adm-edit-sub" id="adm-edit-sub"></p>
      <label class="adm-edit-lbl" for="adm-edit-label">Field name</label>
      <input type="text" id="adm-edit-label" class="adm-edit-input" maxlength="60" autocomplete="off">
      <div id="adm-edit-cat-wrap">
        <label class="adm-edit-lbl" for="adm-edit-cat">Category</label>
        <select id="adm-edit-cat" class="adm-edit-input">
          ${ADMISSION_CATEGORIES.map(c => `<option value="${_admEsc(c.id)}">${_admEsc(c.title)}</option>`).join('')}
        </select>
      </div>
      <label class="adm-edit-lbl" for="adm-edit-type">Data type</label>
      <select id="adm-edit-type" class="adm-edit-input">
        ${ADMISSION_FIELD_TYPES.map(t => `<option value="${t.value}">${_admEsc(t.label)}</option>`).join('')}
      </select>
      <div id="adm-edit-extra" class="adm-edit-extra"></div>
      <div id="adm-edit-req-wrap">
        <label class="adm-edit-lbl" for="adm-edit-req">Requirement</label>
        <select id="adm-edit-req" class="adm-edit-input">
          <option value="optional">Optional</option>
          <option value="mandatory">Mandatory</option>
        </select>
      </div>
      <div class="adm-edit-err" id="adm-edit-err"></div>
      <div class="adm-edit-note"><i class="fas fa-circle-info"></i> Saved in this browser only &mdash; the server is not changed.</div>
      <div class="modal-actions adm-edit-actions">
        <button type="button" class="btn-cancel" id="adm-edit-reset">Reset</button>
        <button type="button" class="btn-cancel" id="adm-edit-cancel">Cancel</button>
        <button type="button" class="btn-primary" id="adm-edit-apply"><i class="fas fa-check"></i> <span>Apply</span></button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', e => { if (e.target === ov) closeAdmissionFieldEditor(); });
  document.addEventListener('keydown', e => {
    if (!ov.classList.contains('active')) return;
    if (e.key === 'Escape') closeAdmissionFieldEditor();
    if (e.key === 'Enter' && e.target.id === 'adm-edit-label') {
      e.preventDefault(); document.getElementById('adm-edit-apply').click();
    }
  });
  document.getElementById('adm-edit-cancel').addEventListener('click', closeAdmissionFieldEditor);
  // The extra inputs follow the selected data type.
  document.getElementById('adm-edit-type').addEventListener('change', e => {
    _admCaptureExtra();
    _admRenderExtra(e.target.value);
  });
  return ov;
}

// ── Type-specific inputs ──────────────────────────────────────────────
// _admEditDraft keeps every extra value typed so far, so switching the type
// back and forth does not lose what was entered.
let _admEditDraft = {};

function _admCaptureExtra() {
  const g = id => document.getElementById(id);
  const d = _admEditDraft;
  if (g('adm-cfg-options')) d.options  = g('adm-cfg-options').value.split(/\r?\n/);
  if (g('adm-cfg-maxlen'))  d.maxLength = g('adm-cfg-maxlen').value;
  if (g('adm-cfg-min'))     d.min = g('adm-cfg-min').value;
  if (g('adm-cfg-max'))     d.max = g('adm-cfg-max').value;
  if (g('adm-cfg-nofuture')) d.noFuture = g('adm-cfg-nofuture').checked;
}

function _admRenderExtra(type) {
  const host = document.getElementById('adm-edit-extra');
  if (!host) return;
  const d = _admEditDraft;
  const v = x => (x == null ? '' : _admEsc(x));
  let html = '';
  if (type === 'dropdown') {
    const lines = Array.isArray(d.options) ? d.options.join('\n') : '';
    html = `
      <label class="adm-edit-lbl" for="adm-cfg-options">Dropdown options</label>
      <textarea id="adm-cfg-options" class="adm-edit-input adm-edit-textarea" rows="5"
        placeholder="One option per line&#10;e.g.&#10;Male&#10;Female&#10;Other">${_admEsc(lines)}</textarea>
      <div class="adm-edit-hint" id="adm-cfg-options-count"></div>`;
  } else if (type === 'string' || type === 'text') {
    html = `
      <label class="adm-edit-lbl" for="adm-cfg-maxlen">Maximum length (optional)</label>
      <input type="number" id="adm-cfg-maxlen" class="adm-edit-input" min="1" max="5000" step="1"
        placeholder="No limit" value="${v(d.maxLength)}">`;
  } else if (type === 'number' || type === 'decimal') {
    const step = type === 'number' ? '1' : 'any';
    html = `
      <div class="adm-edit-row2">
        <div>
          <label class="adm-edit-lbl" for="adm-cfg-min">Minimum (optional)</label>
          <input type="number" id="adm-cfg-min" class="adm-edit-input" step="${step}" placeholder="None" value="${v(d.min)}">
        </div>
        <div>
          <label class="adm-edit-lbl" for="adm-cfg-max">Maximum (optional)</label>
          <input type="number" id="adm-cfg-max" class="adm-edit-input" step="${step}" placeholder="None" value="${v(d.max)}">
        </div>
      </div>`;
  } else if (type === 'date') {
    html = `
      <label class="adm-edit-check">
        <input type="checkbox" id="adm-cfg-nofuture" ${d.noFuture ? 'checked' : ''}>
        <span>Do not allow future dates</span>
      </label>`;
  } else {
    const msg = {
      char: 'Accepts a single letter or character.',
      boolean: 'Shown as a Yes / No choice.',
      email: 'Checked as an email address.',
      phone: 'Checked as a phone number.',
    }[type] || 'No extra settings for this type.';
    html = `<div class="adm-edit-hint"><i class="fas fa-circle-info"></i> ${_admEsc(msg)}</div>`;
  }
  host.innerHTML = html;

  const ta = document.getElementById('adm-cfg-options');
  if (ta) {
    const upd = () => {
      const n = _admCleanConfig('dropdown', { options: ta.value.split(/\r?\n/) }).options.length;
      document.getElementById('adm-cfg-options-count').textContent =
        n + ' option' + (n === 1 ? '' : 's') + ' · one per line, at least 2, up to ' + ADMISSION_MAX_OPTIONS;
    };
    ta.addEventListener('input', upd);
    upd();
  }
}

function closeAdmissionFieldEditor() {
  const ov = document.getElementById('adm-edit-modal');
  if (ov) ov.classList.remove('active');
}

/** key = null → add a new custom field; otherwise edit that field. */
function openAdmissionFieldEditor(key) {
  const isAdd = !key;
  const c = isAdd ? null : getAdmissionFieldConfig().find(x => x.key === key);
  if (!isAdd && !c) return;
  if (isAdd && loadAdmissionCustomFields().length >= ADMISSION_MAX_CUSTOM) {
    if (typeof showToast === 'function') showToast('Custom field limit reached (' + ADMISSION_MAX_CUSTOM + ').', 'error');
    return;
  }
  const isCustom = isAdd || c.custom;
  const ov = _ensureAdmissionEditor();
  const labelEl = document.getElementById('adm-edit-label');
  const catEl   = document.getElementById('adm-edit-cat');
  const typeEl  = document.getElementById('adm-edit-type');
  const reqEl   = document.getElementById('adm-edit-req');
  const errEl   = document.getElementById('adm-edit-err');

  document.getElementById('adm-edit-title').textContent = isAdd ? 'Add Field' : 'Edit Field';
  document.getElementById('adm-edit-sub').textContent = isAdd
    ? 'Create a new field for the New Admission form.'
    : (c.custom ? 'Custom field' : 'Original: ' + c.defaultLabel + ' · ' + _admTypeInfo(c.defaultType).label);
  document.getElementById('adm-edit-cat-wrap').style.display = isCustom ? '' : 'none';
  document.getElementById('adm-edit-req-wrap').style.display = isCustom ? '' : 'none';
  labelEl.value = isAdd ? '' : c.label;
  catEl.innerHTML = getAdmissionCategories().map(x => `<option value="${_admEsc(x.id)}">${_admEsc(x.title)}</option>`).join('');
  catEl.value   = isAdd ? 'Personal Information' : c.category;
  typeEl.value  = isAdd ? 'string' : c.type;
  reqEl.value   = (!isAdd && c.required) ? 'mandatory' : 'optional';
  errEl.textContent = '';

  // Start the type-specific inputs from this field's saved settings.
  _admEditDraft = isAdd ? {} : Object.assign({}, c.config);
  _admRenderExtra(typeEl.value);

  // Built-in fields with special behaviour on the admission form (class, dates, CNIC and phone
  // checks, orphan status…) keep their type: only their name can change. Custom fields and the
  // four fields below take any type (Gender / Guardian Relation: Dropdown replaces their options).
  const typeLocked = !isCustom && !ADMISSION_TYPE_EDITABLE.includes(key);
  const typeLblEl = document.querySelector('label[for="adm-edit-type"]');
  const extraEl   = document.getElementById('adm-edit-extra');
  if (typeLblEl) typeLblEl.style.display = typeLocked ? 'none' : '';
  typeEl.style.display = typeLocked ? 'none' : '';
  if (extraEl) extraEl.style.display = typeLocked ? 'none' : '';
  if (typeLocked) {
    typeEl.value = c.defaultType;
    document.getElementById('adm-edit-sub').textContent += ' · This field has built-in behaviour, so only its name can be changed.';
  }

  // Fresh buttons on every open so handlers always point at this field.
  const apply = document.getElementById('adm-edit-apply');
  const reset = document.getElementById('adm-edit-reset');
  const apply2 = apply.cloneNode(true); apply.replaceWith(apply2);
  const reset2 = reset.cloneNode(true); reset.replaceWith(reset2);
  apply2.querySelector('span').textContent = isAdd ? 'Add Field' : 'Apply';
  reset2.style.display = (!isAdd && !c.custom) ? '' : 'none';

  apply2.addEventListener('click', () => {
    const label = labelEl.value.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
    if (!label) { errEl.textContent = 'Field name cannot be empty.'; return; }
    if (label.length > 60) { errEl.textContent = 'Field name is too long (max 60).'; return; }
    const dup = getAdmissionFieldConfig().find(x => x.key !== key && x.label.toLowerCase() === label.toLowerCase());
    if (dup) { errEl.textContent = '"' + dup.label + '" is already used by another field.'; return; }

    _admCaptureExtra();
    if (typeLocked) { typeEl.value = c.defaultType; _admEditDraft = {}; }
    const config = _admCleanConfig(typeEl.value, _admEditDraft);
    if (typeEl.value === 'dropdown' && config.options.length < 2) {
      errEl.textContent = 'A dropdown needs at least 2 different options (one per line).'; return;
    }
    if (config.min != null && config.max != null && config.min > config.max) {
      errEl.textContent = 'Minimum cannot be greater than maximum.'; return;
    }

    let ok = true;
    if (isCustom) {
      const list = loadAdmissionCustomFields();
      const data = { label, category: catEl.value, type: typeEl.value, required: reqEl.value === 'mandatory', config };
      if (isAdd) list.push(Object.assign({ key: _admNewKey(label) }, data));
      else { const f = list.find(x => x.key === key); if (f) Object.assign(f, data); }
      ok = saveAdmissionCustomFields(list);
    } else {
      const map = loadAdmissionOverrides();
      const entry = {
        label: label !== c.defaultLabel ? label : '',
        type:  typeEl.value !== c.defaultType ? typeEl.value : '',
        config,
      };
      if (entry.label || entry.type || Object.keys(config).length) map[key] = entry; else delete map[key];
      ok = saveAdmissionOverrides(map);
    }
    if (!ok) { errEl.textContent = 'Could not save in this browser (storage blocked).'; return; }
    closeAdmissionFieldEditor();
    renderAdmissionFields();
    if (typeof showToast === 'function') showToast(isAdd ? 'Field added.' : 'Field updated.', 'success');
  });

  reset2.addEventListener('click', () => {
    const map = loadAdmissionOverrides();
    delete map[key];
    saveAdmissionOverrides(map);
    closeAdmissionFieldEditor();
    renderAdmissionFields();
    if (typeof showToast === 'function') showToast('Field reset to default.', 'success');
  });

  ov.classList.add('active');
  setTimeout(() => { labelEl.focus(); labelEl.select(); }, 30);
}

function refreshAdmissionRowStates() {
  document.querySelectorAll('#admission-fields-list .adm-row').forEach(row => {
    const on = row.querySelector('.adm-toggle').checked;
    row.classList.toggle('is-optional', !on);
    const st = row.querySelector('.adm-state');
    st.textContent = on ? 'Mandatory' : 'Optional';
    st.className = 'adm-state ' + (on ? 'on' : 'off');
  });
}

function setAllAdmissionFields(required) {
  document.querySelectorAll('#admission-fields-list .adm-toggle').forEach(cb => { cb.checked = required; });
  refreshAdmissionRowStates();
  persistAdmissionCustomRequired();
}

/** Comma-separated keys of the built-in fields switched OFF (optional).
 *  Custom fields are frontend-only and never sent. Built-in fields that were
 *  deleted here keep whatever the server already has for them. */
function collectAdmissionOptionalFields() {
  const server = String((_serverSettings || {}).admissionOptionalFields || '')
    .split(',').map(k => k.trim()).filter(Boolean);
  const rendered = new Set();
  const off = [];
  document.querySelectorAll('#admission-fields-list .adm-toggle').forEach(cb => {
    const k = cb.dataset.key;
    if (k.indexOf('custom_') === 0) return;
    rendered.add(k);
    if (!cb.checked) off.push(k);
  });
  server.forEach(k => { if (!rendered.has(k) && !off.includes(k)) off.push(k); });
  return off.join(',');
}

// ═══════════════════════════════════════════════
//  LATE FEE
// ═══════════════════════════════════════════════
function loadLateFee() {
  const s = _serverSettings || {};
  const saved = {
    enabled:     s.lateFeeEnabled !== false,
    deadlineDay: s.lateFeeDeadlineDay ?? DEFAULT_LATEFEE.deadlineDay,
    type:        s.lateFeeType        ?? DEFAULT_LATEFEE.type,
    amount:      s.lateFeeAmount      ?? DEFAULT_LATEFEE.amount,
    grace:       s.lateFeeGrace       ?? DEFAULT_LATEFEE.grace,
    repeat:      s.lateFeeRepeatEnabled === true,
    interval:    s.lateFeeIntervalDays ?? 1,
  };

  document.getElementById('latefee-enabled').checked    = saved.enabled;
  document.getElementById('latefee-deadline-day').value = saved.deadlineDay;
  document.getElementById('latefee-type').value         = saved.type;
  document.getElementById('latefee-amount').value       = saved.amount;
  document.getElementById('latefee-grace').value        = saved.grace;
  document.getElementById('latefee-repeat-enabled').checked = saved.repeat;
  document.getElementById('latefee-interval').value     = saved.interval;

  applyLateFeeToggle(saved.enabled);
  syncLateFeePrefix();
  updateLateFeePreview();
}

function toggleLateFee() {
  const enabled = document.getElementById('latefee-enabled').checked;
  applyLateFeeToggle(enabled);
}

function applyLateFeeToggle(enabled) {
  document.getElementById('latefee-body').classList.toggle('hidden', !enabled);
  document.getElementById('latefee-disabled-msg').style.display = enabled ? 'none' : 'block';
}

function syncLateFeePrefix() {
  const type = document.getElementById('latefee-type').value;
  document.getElementById('latefee-amount-prefix').textContent = type === 'percent' ? '%' : 'Rs';
}

function updateLateFeePreview() {
  const day    = parseInt(document.getElementById('latefee-deadline-day').value, 10) || 0;
  const grace  = parseInt(document.getElementById('latefee-grace').value, 10)         || 0;
  const type   = document.getElementById('latefee-type').value;
  const amount = parseFloat(document.getElementById('latefee-amount').value)          || 0;
  const cutoff = day + grace;

  // Urdu when admin-i18n.js is loaded and knows the key, English otherwise.
  const T = (key, fallback, vars) => {
    const I = window.AdminI18n;
    return (I && I.has && I.has(key)) ? I.t(key, vars) : fallback;
  };

  const amountText = type === 'percent'
    ? T('set.previewPercent', `${amount}% of that month's tuition fee`, { n: amount })
    : T('set.previewRs', `Rs ${amount.toLocaleString()}`, { n: amount.toLocaleString() });

  const repeat   = document.getElementById('latefee-repeat-enabled').checked;
  const interval = Math.max(1, parseInt(document.getElementById('latefee-interval').value, 10) || 1);
  document.getElementById('latefee-interval-item').style.display = repeat ? '' : 'none';

  // The sentence is assembled first and wrapped once, so the whole preview reads
  // as one Urdu phrase instead of several isolates butted together.
  const sentence =
    T('set.previewMain',
      `Fees paid after day ${cutoff} of the month will be fined ${amountText}.`,
      { day: cutoff, amount: amountText }) +
    (repeat
      ? T('set.previewRepeat',
          ` The same fine is added again every ${interval} day(s) on top of the old fine until next month or until fees are paid.`,
          { n: interval })
      : '');
  const I18N = window.AdminI18n;
  document.getElementById('latefee-preview-text').textContent =
    I18N && I18N.iso ? I18N.iso(sentence) : sentence;
}

// ═══════════════════════════════════════════════
//  TEACHERS  (linked to Staff Management)
// ═══════════════════════════════════════════════
function _hasSharedStore() {
  return typeof getGlobalData === 'function' && typeof saveGlobalData === 'function';
}
function getSharedTeachers() {
  if (_hasSharedStore()) {
    const db = getGlobalData();
    if (db && db.staff && Array.isArray(db.staff['Teaching'])) {
      return db.staff['Teaching'];
    }
  }
  return null;
}
function setSharedTeachers(list) {
  if (!_hasSharedStore()) return false;
  const db = getGlobalData();
  db.staff = db.staff || { 'Teaching': [], 'Non-Teaching': [] };
  db.staff['Teaching'] = list;
  saveGlobalData(db);
  return true;
}

function _staffToTeacher(s) {
  return {
    id:           s.id || null,
    name:         s.name || '',
    subject:      s.subjects || s.subject || '',
    salary:       parseFloat(s.salary) || 0,
    penaltyType:  s.penaltyType  ?? undefined,
    penaltyValue: s.penaltyValue ?? undefined,
    bonus:        s.bonus        ?? undefined,
    _linked:      !!s.id,
  };
}

function loadTeachers() {
  _sanitizeStaffBuckets();
  const grid = document.getElementById('teacher-grid');
  grid.innerHTML = '';

  const sharedTeaching = getSharedTeachers();
  if (sharedTeaching && sharedTeaching.length) {
    sharedTeaching.forEach(s => appendTeacherCard(_staffToTeacher(s), false));
    return;
  }

  DEFAULT_TEACHERS.forEach(t => appendTeacherCard(t, false));
}

function appendTeacherCard(t = {}, isNew = true) {
  const grid = document.getElementById('teacher-grid');
  const vars = getVariables();
  const div  = document.createElement('div');
  div.className = 'teacher-card' + (isNew ? ' is-new' : '');

  if (t.id) div.dataset.staffId = t.id;

  const salary       = t.salary       ?? 25000;
  const customPType  = t.penaltyType  != null && t.penaltyType  !== '';
  const customPVal   = t.penaltyValue != null && t.penaltyValue !== '';
  const customBonus  = t.bonus        != null && t.bonus        !== '';
  const penaltyType  = customPType ? t.penaltyType  : vars.penaltyType;
  const penaltyValue = customPVal  ? t.penaltyValue : vars.penaltyValue;
  const bonus        = customBonus ? t.bonus        : vars.bonus;

  const linkedBadge = t.id
    ? `<span class="teacher-badge" style="background:var(--blue-light);color:#1d4ed8;margin-left:6px;" title="Synced from Staff Management"><i class="fas fa-link"></i> ${SSX.esc(t.id)}</span>`
    : '';

  div.innerHTML = `
    <button class="delete-card-btn" title="Remove teacher">
      <i class="fas fa-times"></i>
    </button>
    <div class="teacher-card-header">
      <div class="teacher-avatar"><i class="fas fa-user-tie"></i></div>
      <span class="teacher-badge ${isNew ? 'new-badge' : ''}">${isNew ? 'New' : 'Active'}</span>
      ${linkedBadge}
    </div>
    <input type="text" class="teacher-name-input" value="${SSX.esc(t.name || '')}" placeholder="Teacher full name">
    <input type="text" class="teacher-subject-input" value="${SSX.esc(t.subject || '')}" placeholder="Subject / Role">

    <div class="pay-grid">
      <div>
        <div class="pay-label">Monthly Salary</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="pay-input teacher-salary" value="${salary}" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="pay-label">Leave Penalty <span class="var-src-tag var-src-penaltyType">(src: pay variable)</span></div>
        <select class="penalty-type-select teacher-penalty-type">
          <option value="percent" ${penaltyType === 'percent' ? 'selected' : ''}>% per day</option>
          <option value="fixed"   ${penaltyType === 'fixed'   ? 'selected' : ''}>Rs per day</option>
        </select>
      </div>
    </div>

    <div class="penalty-section">
      <div class="penalty-section-title"><i class="fas fa-calendar-times" style="margin-right:4px;color:var(--red);"></i>Absence Deduction &amp; Attendance Bonus</div>
      <div class="pay-grid">
        <div>
          <div class="pay-label">Deduction Value <span class="var-src-tag var-src-penaltyValue">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix teacher-penalty-prefix">${penaltyType === 'percent' ? '%' : 'Rs'}</span>
            <input type="number" class="pay-input teacher-penalty-value" value="${penaltyValue}" min="0" step="0.5" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Per day of leave taken</div>
        </div>
        <div>
          <div class="bonus-label-row"><i class="fas fa-star"></i> Full-Attendance Bonus <span class="var-src-tag var-src-bonus">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix">Rs</span>
            <input type="number" class="pay-input teacher-bonus" value="${bonus}" min="0" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Paid if zero absences</div>
        </div>
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'teacher');
  });

  div.querySelector('.teacher-penalty-type').addEventListener('change', function () {
    div.querySelector('.teacher-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
    refreshAbsenceBadge(div);
  });

  // Refresh absence badge when salary/penalty changes
  ['teacher-salary', 'teacher-penalty-value'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => refreshAbsenceBadge(div));
  });

  _attachVarSync(div, 'penaltyType',  customPType);
  _attachVarSync(div, 'penaltyValue', customPVal);
  _attachVarSync(div, 'bonus',        customBonus);

  grid.appendChild(div);

  // Show absence fine from real attendance data
  if (t.id) {
    injectAbsenceBadge(div, salary, penaltyType, penaltyValue, t.id);
  }

  return div;
}

function refreshAbsenceBadge(card) {
  const staffId = card.dataset.staffId;
  if (!staffId) return;
  const salary    = parseFloat(card.querySelector('.teacher-salary')?.value) || 0;
  const ptype     = card.querySelector('.teacher-penalty-type')?.value || 'percent';
  const pval      = parseFloat(card.querySelector('.teacher-penalty-value')?.value) || 0;
  injectAbsenceBadge(card, salary, ptype, pval, staffId);
}

function addTeacherCard() {
  showToast('Add teachers from the Staff Management page.', 'success');
}

// ═══════════════════════════════════════════════
//  VARIABLES
// ═══════════════════════════════════════════════
function getVariables() {
  if (_serverSettings) {
    return {
      penaltyType:  _serverSettings.payPenaltyType  ?? DEFAULT_VARIABLES.penaltyType,
      penaltyValue: _serverSettings.payPenaltyValue ?? DEFAULT_VARIABLES.penaltyValue,
      bonus:        _serverSettings.payBonus         ?? DEFAULT_VARIABLES.bonus,
    };
  }
  return DEFAULT_VARIABLES;
}

function loadVariables() {
  const v = getVariables();
  document.getElementById('var-penalty-type').value    = v.penaltyType;
  document.getElementById('var-penalty-value').value   = v.penaltyValue;
  document.getElementById('var-penalty-prefix').textContent = v.penaltyType === 'percent' ? '%' : 'Rs';
  document.getElementById('var-bonus').value           = v.bonus;
}

// ═══════════════════════════════════════════════
//  PAY-VARIABLE LIVE SYNC
// ═══════════════════════════════════════════════
function _attachVarSync(card, fieldKey, isCustom) {
  const labelSel = {
    penaltyType:  '.var-src-penaltyType',
    penaltyValue: '.var-src-penaltyValue',
    bonus:        '.var-src-bonus',
  }[fieldKey];
  const inputSel = {
    penaltyType:  '.teacher-penalty-type',
    penaltyValue: '.teacher-penalty-value',
    bonus:        '.teacher-bonus',
  }[fieldKey];
  const input = card.querySelector(inputSel);
  const label = card.querySelector(labelSel);
  if (!input) return;
  card.dataset[fieldKey + 'Custom'] = isCustom ? '1' : '0';
  if (label) label.style.display = isCustom ? 'none' : '';
  const markCustom = () => {
    card.dataset[fieldKey + 'Custom'] = '1';
    if (label) label.style.display = 'none';
  };
  input.addEventListener('input',  markCustom);
  input.addEventListener('change', markCustom);
}

function syncCardsFromVariables() {
  const v = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value) || 0,
  };
  document.querySelectorAll('#teacher-grid .teacher-card, #nonteaching-grid .teacher-card').forEach(card => {
    const sel  = card.querySelector('.teacher-penalty-type');
    const pref = card.querySelector('.teacher-penalty-prefix');
    if (card.dataset.penaltyTypeCustom !== '1') {
      if (sel) sel.value = v.penaltyType;
      if (pref) pref.textContent = v.penaltyType === 'percent' ? '%' : 'Rs';
    } else if (sel && pref) {
      pref.textContent = sel.value === 'percent' ? '%' : 'Rs';
    }
    if (card.dataset.penaltyValueCustom !== '1') {
      const inp = card.querySelector('.teacher-penalty-value');
      if (inp) inp.value = v.penaltyValue;
    }
    if (card.dataset.bonusCustom !== '1') {
      const inp = card.querySelector('.teacher-bonus');
      if (inp) inp.value = v.bonus;
    }
    refreshAbsenceBadge(card);
  });
}

function persistVariablesLive() {
  const vars = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value) || 0,
  };
  // Variables are persisted to the backend via saveAll() — no localStorage write needed.
}

function wirePayVariableLiveSync() {
  ['var-penalty-type', 'var-penalty-value', 'var-bonus'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const handler = () => {
      if (id === 'var-penalty-type') {
        document.getElementById('var-penalty-prefix').textContent =
          el.value === 'percent' ? '%' : 'Rs';
      }
      syncCardsFromVariables();
      persistVariablesLive();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });
}

// ═══════════════════════════════════════════════
//  STAFF BUCKET SANITIZER
// ═══════════════════════════════════════════════
function _looksNonTeaching(s) {
  if (!s) return false;
  if (s.type === 'Non-Teaching') return true;
  if (s.type === 'Teaching') return false;
  if (s.role || s.job || s.startTime || s.endTime) return true;
  if (s.subjects || s.qualification || s.classes || s.incharge) return false;
  return false;
}
function _sanitizeStaffBuckets() {
  if (!_hasSharedStore()) return;
  const db = getGlobalData();
  if (!db || !db.staff) return;
  const teaching    = Array.isArray(db.staff['Teaching'])    ? db.staff['Teaching']    : [];
  const nonTeaching = Array.isArray(db.staff['Non-Teaching']) ? db.staff['Non-Teaching'] : [];
  const cleanT = [];
  const cleanNT = [...nonTeaching];
  let changed = false;
  teaching.forEach(s => {
    if (_looksNonTeaching(s)) {
      cleanNT.push({ ...s, type: 'Non-Teaching' });
      changed = true;
    } else {
      if (!s.type) changed = true;
      cleanT.push({ ...s, type: s.type || 'Teaching' });
    }
  });
  const stampedNT = cleanNT.map(s => {
    if (!s.type) { changed = true; return { ...s, type: 'Non-Teaching' }; }
    return s;
  });
  if (changed) {
    db.staff['Teaching']    = cleanT;
    db.staff['Non-Teaching'] = stampedNT;
    saveGlobalData(db);
  }
}

// ═══════════════════════════════════════════════
//  CLASS / SECTION RENAME CASCADE
// ═══════════════════════════════════════════════
// Renaming a class or section here used to only ever update this Settings
// row — every student already admitted into that class/section kept the
// OLD name on their own record, so they silently fell out of that class's
// roster, fee totals, and the promotion ladder. This detects a rename at
// save time and rewrites the old name to the new one on every matching
// student record in the backend (the single source of truth — same
// pattern manage-students.js uses, no localStorage involved).
const STUDENTS_API_BASE = 'https://thesoftschool.com/api/students';

/**
 * Compare each class card's/section chip's CURRENT value against the
 * `data-original-*` value stamped on it when the page loaded (see
 * appendClassCard/buildSectionChip). A card/chip with no original value
 * (brand new, never saved before) is never treated as a rename.
 */
function _collectClassSectionRenames() {
  const classRenames   = []; // { from, to }
  const sectionRenames = []; // { classFrom, from, to }  (classFrom = that class's ORIGINAL name)

  document.querySelectorAll('.class-card').forEach(card => {
    const originalName = (card.dataset.originalName || '').trim();
    const nameInput = card.querySelector('.class-name-input');
    const newName = nameInput ? nameInput.value.trim() : '';
    if (originalName && newName && originalName !== newName) {
      classRenames.push({ from: originalName, to: newName });
    }
    // Sections are matched against students by their class's ORIGINAL name,
    // since that's still what's stored on every student record at save time
    // — even if this same save also renames the class itself.
    const classKeyForSections = originalName || newName;

    card.querySelectorAll('.section-chip').forEach(chip => {
      const originalValue = (chip.dataset.originalValue || '').trim();
      const input = chip.querySelector('.section-chip-input');
      const newValue = input ? input.value.trim() : '';
      if (originalValue && newValue && originalValue !== newValue) {
        sectionRenames.push({ classFrom: classKeyForSections, from: originalValue, to: newValue });
      }
    });
  });

  return { classRenames, sectionRenames };
}

/** PUT a full student record back to the backend — same shape the GET returns. */
function _apiUpdateStudent(student, schoolId) {
  return apiRequest(
    `${STUDENTS_API_BASE}/${encodeURIComponent(student.regNo)}?schoolId=${encodeURIComponent(schoolId)}`,
    { method: 'PUT', body: JSON.stringify(student) }
  );
}

/**
 * Walk every student belonging to this school and rewrite any class/section
 * name that was just renamed in Settings. Also updates the graduated-
 * student archive snapshot (graduatedClass/graduatedSection) so the Archive
 * Center's filters stay in step with the school's current class names.
 * Best-effort: reports how many records were updated/failed via a toast,
 * same as the rest of this page.
 */
async function cascadeClassSectionRenames(renames) {
  const { classRenames, sectionRenames } = renames;
  if (!classRenames.length && !sectionRenames.length) return;

  let schoolId;
  try { schoolId = _getSchoolId(); } catch (e) { return; }
  if (!schoolId) return;

  let students;
  try {
    students = await apiRequest(`${STUDENTS_API_BASE}?schoolId=${encodeURIComponent(schoolId)}`);
  } catch (err) {
    console.error('[Settings] Could not load students to cascade the rename:', err);
    showToast('Renamed in Settings, but existing students could not be updated automatically.', 'error');
    return;
  }
  if (!Array.isArray(students) || !students.length) return;

  const classMap = new Map(classRenames.map(r => [r.from, r.to]));
  let updatedCount = 0;
  let failedCount  = 0;

  for (const student of students) {
    let changed = false;
    const originalClass     = student.studentClass;
    const originalGradClass = student.graduatedClass;

    if (originalClass && classMap.has(originalClass)) {
      student.studentClass = classMap.get(originalClass);
      changed = true;
    }
    const sectionRename = sectionRenames.find(r => r.classFrom === originalClass && r.from === student.section);
    if (sectionRename) {
      student.section = sectionRename.to;
      changed = true;
    }

    if (originalGradClass && classMap.has(originalGradClass)) {
      student.graduatedClass = classMap.get(originalGradClass);
      changed = true;
    }
    const gradSectionRename = sectionRenames.find(r => r.classFrom === originalGradClass && r.from === student.graduatedSection);
    if (gradSectionRename) {
      student.graduatedSection = gradSectionRename.to;
      changed = true;
    }

    if (!changed) continue;

    try {
      await _apiUpdateStudent(student, schoolId);
      updatedCount++;
    } catch (err) {
      failedCount++;
      console.error('[Settings] Failed to update student', student.regNo, 'during rename cascade:', err);
    }
  }

  if (updatedCount) {
    showToast(
      `Updated ${updatedCount} student record(s) to match the renamed class/section.` +
      (failedCount ? ` ${failedCount} could not be updated — try Save again.` : ''),
      failedCount ? 'error' : 'success'
    );
  } else if (failedCount) {
    showToast('Could not update existing students for the rename — try Save again.', 'error');
  }
}

// ═══════════════════════════════════════════════
//  SAVE ALL  (PUT /api/settings)
// ═══════════════════════════════════════════════
async function saveAll() {
  // — Classes —
  const cards   = document.querySelectorAll('.class-card');
  // Detect renames BEFORE anything else touches the DOM below, comparing
  // against the data-original-* stamped at load time.
  const pendingRenames = _collectClassSectionRenames();
  const classes = [];
  cards.forEach(card => {
    const name = card.querySelector('.class-name-input').value.trim();
    const fee  = parseFloat(card.querySelector('.fee-input-field').value)  || 0;
    const fund = parseFloat(card.querySelector('.fund-input-field').value) || 0;
    const sections = Array.from(card.querySelectorAll('.section-chip-input'))
      .map(i => i.value.trim())
      .filter(Boolean);
    const seen = new Set();
    const uniqueSections = sections.filter(s => {
      const k = s.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    if (name) classes.push({ name, fee, fund, sections: uniqueSections });
  });

  // — Late Fee —
  const lateFee = {
    enabled:     document.getElementById('latefee-enabled').checked,
    deadlineDay: parseInt(document.getElementById('latefee-deadline-day').value, 10) || 0,
    type:        document.getElementById('latefee-type').value,
    amount:      parseFloat(document.getElementById('latefee-amount').value) || 0,
    grace:       parseInt(document.getElementById('latefee-grace').value, 10) || 0,
    repeat:      document.getElementById('latefee-repeat-enabled').checked,
    interval:    Math.max(1, parseInt(document.getElementById('latefee-interval').value, 10) || 1),
  };

  // — School Info —
  const schoolInfo = collectSchoolInfo();

  // SECURITY: schema-validate the school profile fields (same shared
  // library used across every other form in the app) before they're
  // sent to the backend and rendered on every page via `.school-name`
  // etc. Rejects invalid input with a toast instead of saving it.
  const schoolInfoCheck = SSValidate.validate(schoolInfo, {
    name:      SSValidate.rules.name({ required: false, maxLength: 120, label: "School name" }),
    address:   SSValidate.rules.address({ required: false, maxLength: 300, label: "School address" }),
    phone:     SSValidate.rules.phone({ required: false, label: "School phone" }),
    phoneAlt:  SSValidate.rules.phone({ required: false, label: "Alternate phone" }),
    email:     SSValidate.rules.email({ required: false, label: "School email" }),
    website:   SSValidate.rules.text({ required: false, maxLength: 200, label: "Website" }),
    principal: SSValidate.rules.name({ required: false, maxLength: 80, label: "Principal name" }),
    regNo:     SSValidate.rules.id({ required: false, maxLength: 40, label: "Registration number" }),
  });
  if (!schoolInfoCheck.ok) {
    const firstError = Object.values(schoolInfoCheck.errors).find(Boolean);
    if (typeof showToast === 'function') showToast(firstError, 'error');
    return;
  }
  Object.assign(schoolInfo, schoolInfoCheck.values);

  // SECURITY: validate class name / fee / fund the same way (allow-list
  // text + non-negative money) before they're pushed into `classes`.
  const classSchema = {
    name: SSValidate.rules.name({ required: true, maxLength: 60, label: "Class name" }),
    fee:  SSValidate.rules.money({ required: false, max: 10000000, label: "Class fee" }),
    fund: SSValidate.rules.money({ required: false, max: 10000000, label: "Class fund" }),
  };
  for (const cls of classes) {
    const check = SSValidate.validate(cls, classSchema);
    if (!check.ok) {
      const firstError = Object.values(check.errors).find(Boolean);
      if (typeof showToast === 'function') showToast(firstError, 'error');
      return;
    }
    Object.assign(cls, check.values);
  }

  // — Pay Variables —
  const vars = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value)          || 0,
  };

  // Build the payload exactly matching the SchoolSettings entity fields.
  const payload = {
    schoolName:      schoolInfo.name,
    schoolAddress:   schoolInfo.address,
    schoolPhone:     schoolInfo.phone,
    schoolPhoneAlt:  schoolInfo.phoneAlt,
    schoolEmail:     schoolInfo.email,
    schoolWebsite:   schoolInfo.website,
    schoolPrincipal: schoolInfo.principal,
    schoolRegNo:     schoolInfo.regNo,

    admissionOptionalFields: collectAdmissionOptionalFields(),
    // Only sent when the server row was loaded, so an unreachable server can never be
    // overwritten with a stale browser copy.
    ...(_serverSettings ? { admissionFieldConfig: _admBuildBlob() } : {}),

    lateFeeEnabled:     lateFee.enabled,
    lateFeeDeadlineDay: lateFee.deadlineDay,
    lateFeeType:        lateFee.type,
    lateFeeAmount:      lateFee.amount,
    lateFeeGrace:       lateFee.grace,
    lateFeeRepeatEnabled: lateFee.repeat,
    lateFeeIntervalDays:  lateFee.interval,

    payPenaltyType:  vars.penaltyType,
    payPenaltyValue: vars.penaltyValue,
    payBonus:        vars.bonus,

    classes: _classesLocalToApi(classes),

    // Sent on every save on purpose: a field left out of this payload is reset to
    // its default by the server (and by local-api.js offline), which would quietly
    // put an Urdu portal back into English.
    language: window.AdminI18n ? window.AdminI18n.getLang() : 'en',
  };

  try {
    const saved = await apiSaveAll(payload);
    _serverSettings = saved;
    _mirrorServerSettingsToLocalStorage(saved); // keep local cache + other pages in sync

    showBadge();
    showToast('All configurations saved successfully.', 'success');

    // Rebuild the class cards from what was actually saved — this also
    // re-stamps data-original-name/data-original-value against the NEW
    // names, so a second rename later in the same visit is detected
    // correctly instead of being compared against stale values.
    loadClasses();

    // Cascade any class/section rename to existing student records. Runs
    // after the settings save succeeds (so we never rename students for a
    // class rename that didn't actually persist) and after loadClasses()
    // rebuilds the cards, so the DOM value used for `pendingRenames` above
    // — which was captured before the rebuild — is still correct here.
    cascadeClassSectionRenames(pendingRenames);
  } catch (err) {
    console.error('[Settings] Save All failed:', err);
    showToast('Could not save to the server. Check your connection and try again.', 'error');
  }
}

// ═══════════════════════════════════════════════
//  RESET  (POST /api/settings/reset)
// ═══════════════════════════════════════════════
async function resetSettings() {
  const resetConfirmed = await showConfirmDialog(
    'Reset all settings to defaults?',
    { title: 'Reset Settings', confirmLabel: 'Reset', danger: false }
  );
  if (!resetConfirmed) return;
  try {
    const fresh = await apiResetSettings();
    _serverSettings = fresh;
    _mirrorServerSettingsToLocalStorage(fresh);

    try {
      localStorage.removeItem(ADMISSION_OVERRIDES_KEY);
      localStorage.removeItem(ADMISSION_CUSTOM_KEY);
      localStorage.removeItem(ADMISSION_DELETED_KEY);
    } catch (e) { /* ignore */ }

    loadClasses();
    loadLateFee();
    loadVariables();
    loadSchoolInfo();
    renderAttendanceTiming();

    showToast('Settings reset to defaults.', 'success');
  } catch (err) {
    console.error('[Settings] Reset failed:', err);
    showToast('Could not reset settings on the server.', 'error');
  }
}

// ═══════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════
function showBadge() {
  const b = document.getElementById('saved-badge');
  b.classList.add('show');
  setTimeout(() => b.classList.remove('show'), 2500);
}

function showToast(msg, type = 'success') {
  const t   = document.getElementById('toast');
  const dot = document.getElementById('toast-dot');
  document.getElementById('toast-text').textContent = msg;
  dot.className = 'toast-dot ' + type;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

/* ── Generic in-app confirm dialog (replaces window.confirm) ──
   Reuses the same .modal-overlay / .modal-box visual style as the
   existing delete-confirmation modal, but as its own overlay so it
   doesn't interfere with that modal's dedicated click handlers. */
function showConfirmDialog(message, opts = {}) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.innerHTML = `
      <div class="modal-box">
        <div class="modal-icon"><i class="fas ${opts.danger === false ? 'fa-circle-question' : 'fa-triangle-exclamation'}"></i></div>
        <h3></h3>
        <p></p>
        <div class="modal-actions">
          <button type="button" class="btn-cancel"></button>
          <button type="button" class="${opts.danger === false ? 'btn-danger' : 'btn-danger'}"></button>
        </div>
      </div>`;
    overlay.querySelector('h3').textContent = opts.title || 'Please Confirm';
    overlay.querySelector('p').textContent = message;
    overlay.querySelector('.btn-cancel').textContent = opts.cancelLabel || 'Cancel';
    const confirmBtn = overlay.querySelector('.btn-danger');
    confirmBtn.textContent = opts.confirmLabel || 'Confirm';
    if (opts.danger === false) {
      confirmBtn.style.background = 'var(--accent)';
    }

    document.body.appendChild(overlay);

    function close(result) {
      overlay.remove();
      resolve(result);
    }
    overlay.querySelector('.btn-cancel').addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    overlay.addEventListener('click', e => { if (e.target === overlay) close(false); });
  });
}

// ═══════════════════════════════════════════════
//  STAFF SUB-TABS / SEARCH / COUNTS
// ═══════════════════════════════════════════════
function switchStaffSub(name, btn) {
  document.querySelectorAll('.staff-subpanel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.staff-subtab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('staff-sub-' + name).classList.add('active');
  btn.classList.add('active');
}

function filterStaff(which, query) {
  const gridId  = which === 'teaching' ? 'teacher-grid' : 'nonteaching-grid';
  const emptyId = which === 'teaching' ? 'teaching-empty' : 'nonteaching-empty';
  const q = (query || '').trim().toLowerCase();
  const cards = document.querySelectorAll('#' + gridId + ' .teacher-card');
  let visible = 0;
  cards.forEach(card => {
    const name = (card.querySelector('.teacher-name-input')?.value || '').toLowerCase();
    const subj = (card.querySelector('.teacher-subject-input')?.value || '').toLowerCase();
    const match = !q || name.includes(q) || subj.includes(q);
    card.classList.toggle('is-hidden', !match);
    if (match) visible++;
  });
  const emptyEl = document.getElementById(emptyId);
  if (emptyEl) emptyEl.style.display = (cards.length > 0 && visible === 0) ? 'block' : 'none';
}

function updateStaffCounts() {
  const t  = document.querySelectorAll('#teacher-grid .teacher-card').length;
  const n  = document.querySelectorAll('#nonteaching-grid .teacher-card').length;
  const tc = document.getElementById('teaching-count');
  const nc = document.getElementById('nonteaching-count');
  if (tc) tc.textContent = t;
  if (nc) nc.textContent = n;
}

// ═══════════════════════════════════════════════
//  NON-TEACHING STAFF
// ═══════════════════════════════════════════════
function getSharedNonTeaching() {
  if (_hasSharedStore()) {
    const db = getGlobalData();
    if (db && db.staff && Array.isArray(db.staff['Non-Teaching'])) {
      return db.staff['Non-Teaching'];
    }
  }
  return null;
}
function setSharedNonTeaching(list) {
  if (!_hasSharedStore()) return false;
  const db = getGlobalData();
  db.staff = db.staff || { 'Teaching': [], 'Non-Teaching': [] };
  db.staff['Non-Teaching'] = list;
  saveGlobalData(db);
  return true;
}

function _staffToNonTeacher(s) {
  return {
    id:           s.id || null,
    name:         s.name || '',
    subject:      s.role || s.subjects || s.subject || '',
    salary:       parseFloat(s.salary) || 0,
    penaltyType:  s.penaltyType  ?? undefined,
    penaltyValue: s.penaltyValue ?? undefined,
    bonus:        s.bonus        ?? undefined,
    _linked:      !!s.id,
  };
}

function loadNonTeaching() {
  _sanitizeStaffBuckets();
  const grid = document.getElementById('nonteaching-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const shared = getSharedNonTeaching();
  if (shared && shared.length) {
    shared.forEach(s => appendNonTeachingCard(_staffToNonTeacher(s), false));
    return;
  }

  DEFAULT_NONTEACHING.forEach(t => appendNonTeachingCard(t, false));
}

function appendNonTeachingCard(t = {}, isNew = true) {
  const grid = document.getElementById('nonteaching-grid');
  const vars = getVariables();
  const div  = document.createElement('div');
  div.className = 'teacher-card is-nonteaching' + (isNew ? ' is-new' : '');
  if (t.id) div.dataset.staffId = t.id;

  const salary       = t.salary       ?? 20000;
  const customPType  = t.penaltyType  != null && t.penaltyType  !== '';
  const customPVal   = t.penaltyValue != null && t.penaltyValue !== '';
  const customBonus  = t.bonus        != null && t.bonus        !== '';
  const penaltyType  = customPType ? t.penaltyType  : vars.penaltyType;
  const penaltyValue = customPVal  ? t.penaltyValue : vars.penaltyValue;
  const bonus        = customBonus ? t.bonus        : vars.bonus;

  const linkedBadge = t.id
    ? `<span class="teacher-badge" style="background:var(--blue-light);color:#1d4ed8;margin-left:6px;" title="Synced from Staff Management"><i class="fas fa-link"></i> ${SSX.esc(t.id)}</span>`
    : '';

  div.innerHTML = `
    <button class="delete-card-btn" title="Remove staff member">
      <i class="fas fa-times"></i>
    </button>
    <div class="teacher-card-header">
      <div class="teacher-avatar"><i class="fas fa-user-cog"></i></div>
      <span class="teacher-badge ${isNew ? 'new-badge' : ''}">${isNew ? 'New' : 'Active'}</span>
      ${linkedBadge}
    </div>
    <input type="text" class="teacher-name-input" value="${SSX.esc(t.name || '')}" placeholder="Staff full name">
    <input type="text" class="teacher-subject-input" value="${SSX.esc(t.subject || '')}" placeholder="Role (e.g. Accountant, Driver)">

    <div class="pay-grid">
      <div>
        <div class="pay-label">Monthly Salary</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="pay-input teacher-salary" value="${salary}" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="pay-label">Leave Penalty <span class="var-src-tag var-src-penaltyType">(src: pay variable)</span></div>
        <select class="penalty-type-select teacher-penalty-type">
          <option value="percent" ${penaltyType === 'percent' ? 'selected' : ''}>% per day</option>
          <option value="fixed"   ${penaltyType === 'fixed'   ? 'selected' : ''}>Rs per day</option>
        </select>
      </div>
    </div>

    <div class="penalty-section">
      <div class="penalty-section-title"><i class="fas fa-calendar-times" style="margin-right:4px;color:var(--red);"></i>Absence Deduction &amp; Attendance Bonus</div>
      <div class="pay-grid">
        <div>
          <div class="pay-label">Deduction Value <span class="var-src-tag var-src-penaltyValue">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix teacher-penalty-prefix">${penaltyType === 'percent' ? '%' : 'Rs'}</span>
            <input type="number" class="pay-input teacher-penalty-value" value="${penaltyValue}" min="0" step="0.5" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Per day of leave taken</div>
        </div>
        <div>
          <div class="bonus-label-row"><i class="fas fa-star"></i> Full-Attendance Bonus <span class="var-src-tag var-src-bonus">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix">Rs</span>
            <input type="number" class="pay-input teacher-bonus" value="${bonus}" min="0" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Paid if zero absences</div>
        </div>
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'nonteaching');
  });
  div.querySelector('.teacher-penalty-type').addEventListener('change', function () {
    div.querySelector('.teacher-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
    refreshAbsenceBadge(div);
  });
  ['teacher-salary', 'teacher-penalty-value'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => refreshAbsenceBadge(div));
  });
  ['teacher-name-input', 'teacher-subject-input'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => {
      const q = document.getElementById('nonteaching-search')?.value || '';
      filterStaff('nonteaching', q);
    });
  });

  _attachVarSync(div, 'penaltyType',  customPType);
  _attachVarSync(div, 'penaltyValue', customPVal);
  _attachVarSync(div, 'bonus',        customBonus);

  grid.appendChild(div);
  updateStaffCounts();

  if (t.id) {
    injectAbsenceBadge(div, salary, penaltyType, penaltyValue, t.id);
  }

  return div;
}

function addNonTeachingCard() {
  if (_hasSharedStore()) {
    const shared  = getSharedNonTeaching() || [];
    const newId   = 'NTS-' + Math.floor(1000 + Math.random() * 9000);
    const newStaff = {
      id: newId, name: '', role: '', gender: 'Other',
      salary: 20000, joined: new Date().toISOString().slice(0, 10),
      cnic: '', phone: '', address: '',
      fines: 0, securityTotal: 0, securityMonthly: 0, securityCollected: 0,
    };
    shared.push(newStaff);
    setSharedNonTeaching(shared);
    const card = appendNonTeachingCard(_staffToNonTeacher(newStaff), true);
    card.querySelector('.teacher-name-input').focus();
    return;
  }
  const card = appendNonTeachingCard({}, true);
  card.querySelector('.teacher-name-input').focus();
}

function saveNonTeaching() {
  const cards = document.querySelectorAll('#nonteaching-grid .teacher-card');
  const list  = [];
  const sharedList = getSharedNonTeaching();
  const sharedById = {};
  if (sharedList) sharedList.forEach(s => { sharedById[s.id] = s; });
  const updatedShared = [];

  cards.forEach(card => {
    const name  = card.querySelector('.teacher-name-input').value.trim();
    const role  = card.querySelector('.teacher-subject-input').value.trim();
    const sal   = parseFloat(card.querySelector('.teacher-salary').value)        || 0;
    const ptype = card.querySelector('.teacher-penalty-type').value;
    const pval  = parseFloat(card.querySelector('.teacher-penalty-value').value) || 0;
    const bon   = parseFloat(card.querySelector('.teacher-bonus').value)         || 0;
    if (!name) return;

    const ptCust = card.dataset.penaltyTypeCustom === '1';
    const pvCust = card.dataset.penaltyValueCustom === '1';
    const bnCust = card.dataset.bonusCustom === '1';
    list.push({
      name, subject: role, salary: sal,
      penaltyType:  ptCust ? ptype : null,
      penaltyValue: pvCust ? pval  : null,
      bonus:        bnCust ? bon   : null,
    });

    if (sharedList) {
      const staffId = card.dataset.staffId;
      const base = (staffId && sharedById[staffId]) ? sharedById[staffId] : {
        id: 'NTS-' + Math.floor(1000 + Math.random() * 9000),
        gender: 'Other', joined: new Date().toISOString().slice(0, 10),
        cnic: '', phone: '', address: '', fines: 0,
        securityTotal: 0, securityMonthly: 0, securityCollected: 0,
      };
      updatedShared.push({
        ...base, name, role, type: 'Non-Teaching', salary: sal,
        penaltyType:  ptCust ? ptype : null,
        penaltyValue: pvCust ? pval  : null,
        bonus:        bnCust ? bon   : null,
      });
    }
  });
  // Non-teaching list is saved to backend via saveAll() — no localStorage write needed.
  if (sharedList) setSharedNonTeaching(updatedShared);
}

// Keep teaching counts/search live as cards are added
const _origAppendTeacherCard = appendTeacherCard;
appendTeacherCard = function (t, isNew) {
  const card = _origAppendTeacherCard(t, isNew);
  if (card) {
    ['teacher-name-input', 'teacher-subject-input'].forEach(cls => {
      const el = card.querySelector('.' + cls);
      if (el) el.addEventListener('input', () => {
        const q = document.getElementById('teaching-search')?.value || '';
        filterStaff('teaching', q);
      });
    });
  }
  updateStaffCounts();
  return card;
};
// ═══════════════════════════════════════════════
//  Attendance Setting (auto-save times + daily absent notice)
//  Two daily auto-save times: the first slot auto-saves
//  Staff attendance, the second slot auto-saves Student
//  attendance (see attendance.js's triggerSave()).
// ═══════════════════════════════════════════════
const ATT_TIMING_KEY = 'edu_attendance_timing';

// Optional: point this at your real DB endpoint. If blank, only localStorage
// is updated (eduflow-db → attendance.autoSaves[]) so the app keeps working.
const ATTENDANCE_DB_ENDPOINT = ''; // e.g. 'https://your-api.example.com/attendance/auto-save'

const DEFAULT_ATT_TIMING = {
  first:  { hour: 10, minute: 0, meridiem: 'AM', enabled: true },
  second: { hour: 2,  minute: 0, meridiem: 'PM', enabled: true },
};

function loadAttendanceTiming() {
  const s = _serverSettings || {};
  return {
    dailyAbsentNotify: s.dailyAbsentNotify === true,
    first:  Object.assign({}, DEFAULT_ATT_TIMING.first,  {
      hour:     s.autosave1Hour     ?? DEFAULT_ATT_TIMING.first.hour,
      minute:   s.autosave1Minute   ?? DEFAULT_ATT_TIMING.first.minute,
      meridiem: s.autosave1Meridiem ?? DEFAULT_ATT_TIMING.first.meridiem,
      enabled:  s.autosave1Enabled  ?? DEFAULT_ATT_TIMING.first.enabled,
    }),
    second: Object.assign({}, DEFAULT_ATT_TIMING.second, {
      hour:     s.autosave2Hour     ?? DEFAULT_ATT_TIMING.second.hour,
      minute:   s.autosave2Minute   ?? DEFAULT_ATT_TIMING.second.minute,
      meridiem: s.autosave2Meridiem ?? DEFAULT_ATT_TIMING.second.meridiem,
      enabled:  s.autosave2Enabled  ?? DEFAULT_ATT_TIMING.second.enabled,
    }),
  };
}

function renderAttendanceTiming() {
  const t = loadAttendanceTiming();
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const check = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

  set('autosave1-hour',     t.first.hour);
  set('autosave1-minute',   t.first.minute);
  set('autosave1-meridiem', t.first.meridiem);
  check('autosave1-enabled', t.first.enabled);

  set('autosave2-hour',     t.second.hour);
  set('autosave2-minute',   t.second.minute);
  set('autosave2-meridiem', t.second.meridiem);
  check('autosave2-enabled', t.second.enabled);
  check('absent-notify-enabled', t.dailyAbsentNotify);
}

function _readTimingSlot(prefix) {
  const h   = parseInt(document.getElementById(prefix + '-hour').value, 10);
  const m   = parseInt(document.getElementById(prefix + '-minute').value, 10);
  const mer = document.getElementById(prefix + '-meridiem').value;
  const en  = document.getElementById(prefix + '-enabled').checked;
  if (isNaN(h) || h < 1 || h > 12) throw new Error('Hour must be between 1 and 12');
  if (isNaN(m) || m < 0 || m > 59) throw new Error('Minutes must be between 0 and 59');
  return { hour: h, minute: m, meridiem: mer, enabled: en };
}

async function saveAttendanceTiming() {
  const status = document.getElementById('timing-status');
  let timing;
  try {
    timing = {
      first:  _readTimingSlot('autosave1'),
      second: _readTimingSlot('autosave2'),
    };
  } catch (e) {
    if (status) status.textContent = '⚠ ' + e.message;
    return;
  }

  const payload = {
    autosave1Hour:     timing.first.hour,
    autosave1Minute:   timing.first.minute,
    autosave1Meridiem: timing.first.meridiem,
    autosave1Enabled:  timing.first.enabled,
    autosave2Hour:     timing.second.hour,
    autosave2Minute:   timing.second.minute,
    autosave2Meridiem: timing.second.meridiem,
    autosave2Enabled:  timing.second.enabled,
    dailyAbsentNotify: !!(document.getElementById('absent-notify-enabled') || {}).checked,
  };

  try {
    const saved = await apiSaveTiming(payload);
    _serverSettings = saved;

    if (status) {
      status.textContent = '✓ Saved.';
      setTimeout(() => (status.textContent = ''), 2500);
    }
    window.dispatchEvent(new CustomEvent('eduflow-attendance-timing-changed', { detail: timing }));
    if (typeof showToast === 'function') showToast('Attendance settings saved.', 'success');
  } catch (e) {
    if (status) status.textContent = '⚠ ' + e.message;
    if (typeof showToast === 'function') showToast('Could not save attendance settings to the server.', 'error');
  }
}

// ── Scheduler ─────────────────────────────────────
function _to24Hour(hour, meridiem) {
  let h = hour % 12;
  if (meridiem === 'PM') h += 12;
  return h;
}
function _msUntil(hour24, minute) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour24, minute, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target - now;
}

// NOTE: this scheduler is not started anywhere on this page (nothing calls
// scheduleAttendanceAutoSaves()) and is kept only as a reference/fallback.
// The auto-save that actually runs lives in attendance.js's
// initAutoSaveScheduler(), which is the one running while the Attendance
// page is open. Slot "first" = Staff Attendance, slot "second" = Student
// Attendance — see the matching split in attendance.js's triggerSave().
let _attAutoSaveTimers = [];
function scheduleAttendanceAutoSaves() {
  _attAutoSaveTimers.forEach(clearTimeout);
  _attAutoSaveTimers = [];

  const t = loadAttendanceTiming();
  [['first', t.first], ['second', t.second]].forEach(([label, slot]) => {
    if (!slot.enabled) return;
    const h24 = _to24Hour(slot.hour, slot.meridiem);
    const delay = _msUntil(h24, slot.minute);
    const id = setTimeout(async function fire() {
      await runAttendanceAutoSave(label, slot);
      // reschedule for next day
      _attAutoSaveTimers.push(setTimeout(fire, 24 * 60 * 60 * 1000));
    }, delay);
    _attAutoSaveTimers.push(id);
  });
}

async function runAttendanceAutoSave(label, slot) {
  const today = new Date().toISOString().slice(0, 10);
  const attendanceType = label === 'first' ? 'staff' : 'student';
  const snapshot = {
    date: today,
    slot: label,
    type: attendanceType,
    time: `${slot.hour}:${String(slot.minute).padStart(2, '0')} ${slot.meridiem}`,
    savedAt: new Date().toISOString(),
  };

  // Push to real database if endpoint configured
  if (ATTENDANCE_DB_ENDPOINT) {
    try {
      await fetch(ATTENDANCE_DB_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
    } catch (err) {
      console.warn('[Attendance] Auto-save network error:', err);
    }
  }
  console.log(`[Attendance] Auto-saved ${attendanceType} (${label}) at`, snapshot.time);
}

// Hook into DOM ready — render inputs and start schedulers
// NOTE: renderAttendanceTiming() is called from the main DOMContentLoaded
// handler above, after loadSettingsFromServer() resolves, so the Timing
// tab reflects the backend rather than a possibly-stale local cache.
//
// Actually *executing* the auto-save (clicking the real Staff/Student Save
// buttons and writing attendance to the database) happens over in
// attendance.js, which fetches these same autosave1/autosave2 values from
// the backend (GET /api/settings/{schoolId}) whenever the Attendance page
// loads or this page dispatches 'eduflow-attendance-timing-changed'. That
// keeps a single source of truth: whatever time is saved here in Settings
// is exactly what the Attendance page acts on — slot 1 for staff, slot 2
// for student.