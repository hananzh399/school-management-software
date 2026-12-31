/*!
 * portal-guard.js - limits the admin pages for a STAFF PORTAL user (Accountant, Receptionist ...).
 *
 * Loaded on every admin page, right after access-control.js. Does nothing for the school
 * admin. For a portal user (session.school.portal, set by the Portal tab of the login form):
 *
 *   1. a page they cannot open      -> they are sent to the first page they can open,
 *   2. side panel                   -> links to those pages are removed,
 *   3. a component they cannot use  -> covered by a red glass layer; clicks, taps, typing and
 *                                      focus are blocked; hovering (or tapping) it says
 *                                      "Not accessible for you" and who it IS accessible to
 *                                      ("Admin, Accountant"),
 *   4. on every page load the role and access are re-read from the server
 *      (GET /api/school/portal-me), so the admin's changes apply on the next page opened,
 *      and a removed account is signed out.
 *
 * The server enforces the same limits for changes (PortalAccessGuard); this file is what
 * the person sees. Component lists are in RULES below: page key -> [selector, features].
 * A component is locked when the person has NONE of its features.
 */
(function () {
  'use strict';

  var SESSION_KEY = 'softschool_session';
  var TOKEN_KEY = 'softschool_api_token';
  var TOKEN_KEEP = 'softschool_api_token_keep';
  var TAB_PORTAL_KEY = 'softschool_portal';             // this tab's own copy of the portal user (sessionStorage)
  var API = 'https://thesoftschool.com/api/school/portal-me';

  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; }
  }
  function readJSON(store, key) { try { return JSON.parse(store.getItem(key)) || null; } catch (e) { return null; } }
  function tabToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEEP) || null; } catch (e) { return null; }
  }
  function b64d(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return decodeURIComponent(escape(atob(s)));
  }
  /** The sign-in name inside this tab's session key ("admin1", or "portal:<staffId>:<tag>"). */
  function tokenUser(t) {
    if (!t) return null;
    try {
      var outer = b64d(t.slice(0, t.lastIndexOf('.'))).split('.');
      return outer.length === 3 ? b64d(outer[1]) : null;
    } catch (e) { return null; }
  }

  // WHO IS SIGNED IN IN THIS TAB decides, not the record shared by every tab of the browser:
  // the school admin signing in in another tab must never lift a portal user's limits here,
  // and a portal user signing in elsewhere must never limit the admin here.
  var session = readSession();
  var shared = session && session.school && session.school.portal;
  var tUser = tokenUser(tabToken());
  var portalTab = !!(tUser && tUser.indexOf('portal:') === 0);
  if (tUser && !portalTab) { window.__ssPortalMode = false; return; }      // this tab is the school admin
  var portal = null, pending = false;
  if (portalTab) {
    var sid = tUser.split(':')[1];
    var own = readJSON(sessionStorage, TAB_PORTAL_KEY);
    portal = (own && own.staffId === sid) ? own : (shared && shared.staffId === sid ? shared : null);
    if (!portal) { pending = true; portal = { staffId: sid, roleName: '', access: {}, whoHas: {} }; }   // ask the server first
  } else {
    portal = shared;                                     // no key in this tab: go by the saved sign-in
    if (!portal) { window.__ssPortalMode = false; return; }               // the school admin: nothing to limit
  }
  window.__ssPortalMode = true;
  try { sessionStorage.setItem(TAB_PORTAL_KEY, JSON.stringify(portal)); } catch (e) { /* ignore */ }

  // ── pages ──
  var PAGE_BY_FILE = {
    'main.html': 'dashboard', 'manage-students.html': 'students', 'manage-staff.html': 'staff',
    'attendance.html': 'attendance', 'manage-finance.html': 'finance', 'reports.html': 'reports',
    'announcements.html': 'announcements', 'examination.html': 'examination',
    'sessions.html': 'sessions', 'settings.html': 'settings'
  };
  var ORDER = ['dashboard', 'students', 'staff', 'attendance', 'finance', 'reports', 'announcements', 'examination', 'sessions', 'settings'];
  var FILE_BY_PAGE = {};
  Object.keys(PAGE_BY_FILE).forEach(function (f) { FILE_BY_PAGE[PAGE_BY_FILE[f]] = f; });
  var LABEL = {
    dashboard: 'Dashboard', students: 'Student Management', staff: 'Staff Management', attendance: 'Attendance',
    finance: 'Fees & Finance', reports: 'Reports & Analytics', announcements: 'Announcements',
    examination: 'Examination', sessions: 'Sessions', settings: 'Settings'
  };
  var file = (location.pathname.split('/').pop() || '').toLowerCase();
  var page = PAGE_BY_FILE[file] || null;

  function features(pg) { var a = portal.access && portal.access[pg]; return Array.isArray(a) ? a : []; }
  function canOpen(pg) { return features(pg).length > 0; }
  function hasAny(pg, list) { var f = features(pg); return list.some(function (x) { return f.indexOf(x) > -1; }); }
  function firstPage() { for (var i = 0; i < ORDER.length; i++) if (canOpen(ORDER[i])) return ORDER[i]; return null; }

  function signOut() {
    var mine = tabToken();
    try {
      // the saved sign-in is only cleared when it is this portal user's (never the admin's from another tab)
      var s = readSession();
      if (s && s.school && s.school.portal && s.school.portal.staffId === portal.staffId) {
        if (window.SoftSchoolAdmin && window.SoftSchoolAdmin.clearSession) window.SoftSchoolAdmin.clearSession();
        localStorage.removeItem(SESSION_KEY);
      }
      if (mine && localStorage.getItem(TOKEN_KEEP) === mine) localStorage.removeItem(TOKEN_KEEP);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TAB_PORTAL_KEY);
    } catch (e) { /* ignore */ }
    location.replace('index.html');
  }

  // 1. a page they cannot open: leave before it is drawn
  function leaveIfDenied() {
    if (!page || canOpen(page)) return false;
    var to = firstPage();
    if (!to) { signOut(); return true; }
    location.replace(FILE_BY_PAGE[to] + '?denied=' + encodeURIComponent(page));
    return true;
  }
  if (!pending && leaveIfDenied()) return;

  // ── text (Urdu when the portal is in Urdu) ──
  function T(key, en, vars) {
    var I = window.AdminI18n, s = (I && I.has && I.has(key)) ? I.t(key, vars) : en;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }
  function pageName(pg) {
    var I = window.AdminI18n, key = 'nav.' + pg;
    return (I && I.has && I.has(key)) ? I.t(key) : LABEL[pg];
  }

  /** Names of the roles that can use something: always the admin, then every portal that has it. */
  function whoCan(pg, list) {
    var names = [T('pg.admin', 'Admin')];
    var byFeature = (portal.whoHas && portal.whoHas[pg]) || {};
    var feats = list || Object.keys(byFeature);
    feats.forEach(function (f) {
      (byFeature[f] || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    });
    return names;
  }

  // ── components: page -> [selector, features (any one unlocks), adminOnly] ──
  var ADMIN = 'ADMIN_ONLY';
  var RULES = {
    students: [
      ['#card-add-student', ['add']],
      ['#card-view-db', ['view', 'update', 'promote', 'idCards', 'print']],
      ['.btn-icon.view', ['view', 'update', 'print']],
      ['.sam-update, .sam-danger, .btn-icon.edit, .btn-icon.delete', ['update']],
      ['#promote-all-btn, #vo-promote-all-btn', ['promote']],
      ['#card-bulk-transfer', ['transfer']],
      ['#card-archive, .btn-icon.reactivate', ['archive']],
      ['#card-certificates', ['certificates']],
      ['#vo-idcard-btn', ['idCards']],
      ['.btn-print-profile, .btn-print-admission, .sam-record, .sam-admission', ['print']],
      ['#card-data-io', ['export', 'import']],
      ['.data-export-card', ['export']],
      ['.data-import-card', ['import']],
      ['#adm-ed-open-btn', ['admissionForm']]
    ],
    staff: [
      ['#add-staff-btn', ['add']],
      ['.profile-view .btn-edit', ['update']],
      ['#deactivate-btn', ['archive']],
      ['#reactivate-btn', ['reactivate']],
      ['#archive-center-btn', ['archive', 'reactivate']],
      ['#generate-staff-idcards-btn', ['idCards']],
      ['#generate-certificate-btn', ['certificates']],
      ['.btn-view-agreement', ['agreements']],
      ['#spa', ADMIN]                                         // giving portals is for the admin only
    ],
    attendance: [
      ['#save-btn', ['markStudent']],
      ['#staff-save-btn, #link-biometric-btn', ['markStaff']],
      ['#open-scanner-btn', ['markStudent', 'markStaff']],
      ['#table-view-attendance-btn, #staff-view-attendance-btn', ['view']],
      ['#open-report-btn, #open-student-report-btn, #open-staff-report-btn, #open-staff-individual-report-btn, ' +
       '#staff-monthly-print-btn, #staff-monthly-share-btn, #view-print-btn, #view-share-btn', ['reports']],
      ['.send-report-btn', ['sendReport']]
    ],
    finance: [
      ['.finance-card[onclick*="page-student-fees"]', ['generateFees', 'printVouchers', 'editVouchers', 'collectFees', 'waiveFine', 'customFees', 'defaulters']],
      ['#btn-generate-monthly-global, #btn-generate-class, #btn-reset-next-month', ['generateFees']],
      ['#btn-print-vouchers-global, #btn-print-class, .pv-option-btn', ['printVouchers']],
      ['#btn-fee-list-global, #btn-fee-list-class, .card-feelist', ['printVouchers', 'defaulters']],
      ['#edit-voucher-btn, #btn-bulk-edit-global, #btn-bulk-edit-class', ['editVouchers']],
      ['.afm-pay-btn', ['collectFees']],
      ['#afm-waive-form, .afm-waive-undo-btn', ['waiveFine']],
      ['.btn-customfee-global', ['customFees']],
      ['.btn-defaulter-global', ['defaulters']],
      ['.finance-card[onclick*="page-student-fine"]', ['studentFines', 'staffFines']],
      ['#fine-tab-student, [onclick^="handleAddStudentFine"]', ['studentFines']],
      ['#fine-tab-staff, [onclick^="handleAddStaffFine"]', ['staffFines']],
      ['.finance-card[onclick*="page-other-money"], .finance-card[onclick*="page-expense-hub"], .finance-card[onclick*="page-income-hub"]', ['viewExpenses', 'addExpenses']],
      ['[onclick*="page-view-expenses"], [onclick*="page-view-income"]', ['viewExpenses']],
      ['.expense-log-btn, [onclick^="handleExpenseSubmit"]', ['addExpenses']],
      ['.finance-card[onclick*="page-salary-hub"]', ['paySalary', 'advanceSalary', 'bonus']],
      ['#sbp-pay-salary-btn', ['paySalary']],
      ['#sbp-toggle-advance-btn, [onclick^="payAdvanceSalary"]', ['advanceSalary']],
      ['#sbp-add-bonus-btn, #sbp-inline-bonus-wrap', ['bonus']]
    ],
    announcements: [
      ['#am-new, #an-new, #cm-send, [data-sa="edit"]', ['send']],
      ['#an-yes, #cf-yes, [data-sa="del"]', ['delete']]
    ],
    examination: [
      ['[data-go="paper"], a[href^="#paper"]', ['papers']],
      ['[data-go="results"], a[href^="#results"]', ['results']],
      ['[data-go="datesheet"], a[href^="#datesheet"]', ['dateSheet']],
      ['[data-go="cards"], a[href^="#cards"]', ['reportCards']],
      ['[data-go="parents"], a[href^="#parents"]', ['publish']],
      ['[data-go="analysis"], a[href^="#analysis"]', ['analysis']],
      ['[data-go="grading"], a[href^="#grading"]', ['grading']]
    ],
    sessions: [
      ['#add-session-btn', ['add']],
      ['#save-session-btn', ['add', 'update']],
      ['[data-action="edit"], [data-action="current"]', ['update']],
      ['[data-action="delete"]', ['delete']]
    ],
    settings: [
      ['.tab-btn[onclick*="\'schoolinfo\'"], #tab-schoolinfo', ['schoolInfo']],
      ['.tab-btn[onclick*="\'classes\'"], #tab-classes', ['classes']],
      ['.tab-btn[onclick*="\'finance\'"]', ['lateFees', 'vouchers', 'siblingPay', 'staffPay']],
      ['[onclick*="openFinanceSub(\'receipts\')"], #fin-sub-receipts', ['vouchers', 'staffPay']],
      ['[onclick*="openFinanceSub(\'student-fees\')"], #fin-sub-student-fees', ['lateFees', 'vouchers', 'siblingPay']],
      ['[onclick*="openFinanceSub(\'late-fees\')"], #fin-sub-late-fees', ['lateFees', 'staffPay']],
      ['[onclick*="openFinanceSub(\'vouchers\')"], #fin-sub-vouchers', ['vouchers']],
      ['[onclick*="openFinanceSub(\'sibling-pay\')"], #fin-sub-sibling-pay', ['siblingPay']],
      ['#fine-half-student', ['lateFees']],
      ['#fine-half-staff', ['staffPay']],
      ['.tab-btn[onclick*="\'attendance-timing\'"], #tab-attendance-timing', ['attendance']],
      ['.tab-btn[onclick*="\'whatsapp\'"], #tab-whatsapp', ['whatsapp']],
      ['.tab-btn[onclick*="\'teacherlogin\'"], #tab-teacherlogin', ['teacherLogin']],
      ['.tab-btn[onclick*="\'appearance\'"], #tab-appearance', ['appearance']],
      ['.tab-btn[onclick*="\'backup\'"]', ['backupExport', 'backupImport']],
      ['[onclick="openBackupExport()"], #backup-daily, #backup-account', ['backupExport']],
      ['[onclick="openBackupImport()"]', ['backupImport']],
      ['.tab-btn[onclick*="\'portals\'"], #tab-portals', ADMIN],
      ['.save-bar [onclick^="resetSettings"]', ADMIN]
    ]
  };

  // ── styles ──
  var LOCK_SVG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23ef4444'%3E%3Cpath d='M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3H9z'/%3E%3C/svg%3E\")";
  var css =
    '.pg-locked{cursor:not-allowed!important;user-select:none!important;}' +
    '.pg-rel{position:relative!important;}' +
    '.pg-locked::after{content:""!important;display:block!important;position:absolute!important;inset:0!important;z-index:30!important;' +
      'border-radius:inherit;pointer-events:auto!important;cursor:not-allowed!important;' +
      'background:linear-gradient(135deg,rgba(239,68,68,.24),rgba(220,38,38,.14)) ,' + LOCK_SVG + ' no-repeat right 8px top 8px / 14px 14px!important;' +
      'border:1px solid rgba(239,68,68,.55)!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 0 0 1px rgba(239,68,68,.15)!important;' +
      '-webkit-backdrop-filter:blur(.6px) saturate(.7);backdrop-filter:blur(.6px) saturate(.7);opacity:1!important;transform:none!important;}' +
    '.pg-locked > *{filter:grayscale(.35);}' +
    '.pg-hidden{display:none!important;}' +
    '#pg-tip{position:fixed;z-index:2147483000;max-width:280px;padding:10px 12px;border-radius:12px;pointer-events:none;' +
      'background:rgba(24,12,14,.94);color:#fff;border:1px solid rgba(239,68,68,.6);box-shadow:0 12px 30px rgba(0,0,0,.35);' +
      'font:500 12.5px/1.45 Inter,system-ui,sans-serif;opacity:0;transform:translateY(4px);transition:opacity .12s,transform .12s;}' +
    '#pg-tip.show{opacity:1;transform:none;}' +
    '#pg-tip b{display:flex;align-items:center;gap:6px;color:#fca5a5;font-size:13px;margin-bottom:3px;}' +
    '#pg-tip span{color:#e5e7eb;}' +
    '.pg-role-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font:600 12.5px Inter,sans-serif;' +
      'background:rgba(59,130,246,.14);color:#60a5fa;border:1px solid rgba(59,130,246,.3);white-space:nowrap;}' +
    '.pg-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483001;padding:11px 16px;border-radius:12px;' +
      'background:rgba(24,12,14,.95);color:#fff;border:1px solid rgba(239,68,68,.6);font:500 13px Inter,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.35);}';
  if (pending) {
    // Not known yet who this is allowed to be: show nothing until the server answers (refresh below).
    css += 'html.pg-pending body{visibility:hidden!important;}';
    document.documentElement.classList.add('pg-pending');
  }
  function addStyle() {
    if (document.getElementById('pg-style')) return;
    var st = document.createElement('style');
    st.id = 'pg-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  addStyle();

  // ── locking ──
  function lock(el, who) {
    if (!el || el.nodeType !== 1) return;
    if (!el.classList.contains('pg-locked')) {
      el.classList.add('pg-locked');
      try { if (getComputedStyle(el).position === 'static') el.classList.add('pg-rel'); } catch (e) { /* ignore */ }
      el.setAttribute('aria-disabled', 'true');
      if (el.hasAttribute('title') && !el.hasAttribute('data-pg-title')) {
        el.setAttribute('data-pg-title', el.getAttribute('title'));
        el.removeAttribute('title');
      }
    }
    el.setAttribute('data-pg-who', who.join(', '));
  }
  function unlockAll() {
    document.querySelectorAll('.pg-locked').forEach(function (el) {
      el.classList.remove('pg-locked', 'pg-rel');
      el.removeAttribute('aria-disabled');
      el.removeAttribute('data-pg-who');
      if (el.hasAttribute('data-pg-title')) { el.setAttribute('title', el.getAttribute('data-pg-title')); el.removeAttribute('data-pg-title'); }
    });
    document.querySelectorAll('.pg-hidden').forEach(function (el) { el.classList.remove('pg-hidden'); });
  }

  function applyNav() {
    ORDER.forEach(function (pg) {
      if (canOpen(pg)) return;
      var href = FILE_BY_PAGE[pg];
      document.querySelectorAll('a[href="' + href + '"], a[href^="' + href + '?"], a[href^="' + href + '#"]').forEach(function (a) {
        // side panel / app bars: removed. Elsewhere on the page (dashboard shortcuts ...): locked.
        if (a.closest('.sidebar, .sidebar-nav, nav, aside, .app-bar, .bottom-bar, .bottom-nav, .mobile-nav') || a.classList.contains('nav-link')) {
          a.classList.add('pg-hidden');
        } else {
          lock(a, whoCan(pg));
        }
      });
    });
  }

  function applyRules() {
    var rules = RULES[page] || [];
    rules.forEach(function (r) {
      var adminOnly = r[1] === ADMIN;
      if (!adminOnly && hasAny(page, r[1])) return;
      var who = adminOnly ? [T('pg.admin', 'Admin')] : whoCan(page, r[1]);
      var els;
      try { els = document.querySelectorAll(r[0]); } catch (e) { return; }
      els.forEach(function (el) { lock(el, who); });
    });
  }

  var applying = false;
  function apply() {
    if (applying) return;
    applying = true;
    try { applyNav(); if (page) applyRules(); } finally { applying = false; }
  }

  // ── blocking every way of using a locked component ──
  function lockedFrom(t) { return t && t.closest ? t.closest('.pg-locked') : null; }
  function block(e) {
    var el = lockedFrom(e.target);
    if (!el) return;
    if (e.type === 'keydown' && ['Enter', ' ', 'Spacebar'].indexOf(e.key) < 0 && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (e.type === 'click' || e.type === 'touchend') showTip(el, e, true);
  }
  ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'keypress', 'input', 'change', 'submit', 'contextmenu'].forEach(function (type) {
    window.addEventListener(type, block, { capture: true, passive: false });
  });
  window.addEventListener('focusin', function (e) {
    if (lockedFrom(e.target) && e.target.blur) e.target.blur();
  }, true);

  // ── tooltip ──
  var tip = null, tipTimer = 0;
  function showTip(el, e, sticky) {
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'pg-tip';
      tip.setAttribute('role', 'tooltip');
      tip.innerHTML = '<b></b><span></span>';
      document.body.appendChild(tip);
    }
    tip.querySelector('b').textContent = '🔒 ' + T('pg.notForYou', 'Not accessible for you');
    tip.querySelector('span').textContent = T('pg.accessibleTo', 'Accessible to: {who}', { who: el.getAttribute('data-pg-who') || T('pg.admin', 'Admin') });
    var x, y;
    var pt = e && (e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0] || e);
    if (pt && typeof pt.clientX === 'number' && (pt.clientX || pt.clientY)) { x = pt.clientX; y = pt.clientY; }
    else { var r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
    tip.classList.add('show');
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(Math.max(8, x + 14), window.innerWidth - w - 8);
    var top = y + 18 + h > window.innerHeight ? y - h - 12 : y + 18;
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, top) + 'px';
    clearTimeout(tipTimer);
    if (sticky) tipTimer = setTimeout(hideTip, 2600);
  }
  function hideTip() { if (tip) tip.classList.remove('show'); }
  document.addEventListener('mousemove', function (e) {
    var el = lockedFrom(e.target);
    if (el) showTip(el, e, false); else if (tip && tip.classList.contains('show') && !tipTimer) hideTip();
  }, true);
  document.addEventListener('mouseout', function (e) {
    if (lockedFrom(e.target) && !lockedFrom(e.relatedTarget)) { tipTimer = 0; hideTip(); }
  }, true);

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'pg-toast';
    t.setAttribute('role', 'status');
    t.textContent = '🔒 ' + msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }

  // ── page specifics ──
  function settingsTabLocked(btn) { return btn && btn.classList.contains('pg-locked'); }
  function fixSettings() {
    if (page !== 'settings') return;
    // never sit on a section they cannot use: move to the first one they can
    var active = document.querySelector('.tab-btn.active');
    if (active && settingsTabLocked(active)) {
      var first = Array.prototype.find.call(document.querySelectorAll('.tab-btn'), function (b) { return !settingsTabLocked(b) && !b.hidden && b.offsetParent !== null; });
      if (first && typeof window.__pgSwitchTab === 'function') {
        var m = /switchTab\('([^']+)'/.exec(first.getAttribute('onclick') || '');
        if (m) window.__pgSwitchTab(m[1], first);
      }
    }
  }
  function wrapSettings() {
    if (page !== 'settings' || typeof window.switchTab !== 'function' || window.__pgSwitchTab) return;
    window.__pgSwitchTab = window.switchTab;
    window.switchTab = function (name, btn) {
      var b = btn || document.querySelector('.tab-btn[onclick*="\'' + name + '\'"]');
      if (b && settingsTabLocked(b)) { toast(T('pg.notForYou', 'Not accessible for you')); return; }
      return window.__pgSwitchTab.apply(this, arguments);
    };
    if (typeof window.openFinanceSub === 'function') {
      var openSub = window.openFinanceSub;
      window.openFinanceSub = function (sub) {
        var c = document.querySelector('[onclick*="openFinanceSub(\'' + sub + '\')"]');
        if (c && c.classList.contains('pg-locked')) { toast(T('pg.notForYou', 'Not accessible for you')); return; }
        return openSub.apply(this, arguments);
      };
    }
  }
  var EXAM_ROUTE = { paper: 'papers', results: 'results', datesheet: 'dateSheet', cards: 'reportCards', parents: 'publish', analysis: 'analysis', grading: 'grading' };
  function guardExamRoute() {
    if (page !== 'examination') return;
    var r = (location.hash || '').replace('#', '').split('/')[0];
    if (EXAM_ROUTE[r] && !hasAny('examination', [EXAM_ROUTE[r]])) {
      history.replaceState(null, '', location.pathname + location.search);
      try { window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { /* ignore */ }
      toast(T('pg.notForYou', 'Not accessible for you'));
    }
  }
  if (page === 'examination') { window.addEventListener('hashchange', guardExamRoute, true); guardExamRoute(); }

  function roleChip() {
    var host = document.querySelector('.header-actions, .header-right');
    if (!host || document.getElementById('pg-role-chip')) return;
    var chip = document.createElement('span');
    chip.id = 'pg-role-chip';
    chip.className = 'pg-role-chip';
    chip.title = portal.staffName || '';
    chip.textContent = portal.roleName || '';
    host.insertBefore(chip, host.firstChild);
  }

  function deniedNotice() {
    var m = /[?&]denied=([a-z]+)/.exec(location.search);
    if (!m || !LABEL[m[1]]) return;
    toast(T('pg.pageDenied', '{page} is not accessible for you.', { page: pageName(m[1]) }));
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignore */ }
  }

  // ── start ──
  var started = false;
  function start() {
    addStyle();
    if (pending || started) return;          // refresh() starts the page once the server has answered
    started = true;
    apply();
    wrapSettings();
    setTimeout(fixSettings, 0);
    roleChip();
    deniedNotice();
    // pages draw most of their buttons with JavaScript, later: lock those as they appear
    var pendingApply = 0;
    new MutationObserver(function () {
      if (pendingApply) return;
      pendingApply = requestAnimationFrame(function () { pendingApply = 0; apply(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // ── keep role and access current ──
  function startWhenReady() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  function refresh() {
    var token = tabToken();
    if (!token) { if (pending) signOut(); return; }
    fetch(API, { headers: { 'Authorization': 'Bearer ' + token } })
      .then(function (res) {
        if (res.status === 401) { signOut(); return null; }
        return res.ok ? res.json() : null;
      })
      .then(function (fresh) {
        if (!fresh || !fresh.access) { if (pending) signOut(); return; }
        var before = JSON.stringify(portal);
        try { sessionStorage.setItem(TAB_PORTAL_KEY, JSON.stringify(fresh)); } catch (e) { /* ignore */ }
        var s = readSession();
        if (s && s.school && (!s.school.portal || s.school.portal.staffId === fresh.staffId)) {
          s.school.portal = fresh;                 // the saved sign-in is this person's: keep it current too
          try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
        }
        portal = fresh;
        if (pending) {
          pending = false;
          if (leaveIfDenied()) return;
          document.documentElement.classList.remove('pg-pending');
          startWhenReady();
          return;
        }
        if (JSON.stringify(fresh) === before) return;
        if (leaveIfDenied()) return;
        unlockAll(); apply(); fixSettings();
        var chip = document.getElementById('pg-role-chip'); if (chip) chip.textContent = portal.roleName || '';
      })
      .catch(function () { if (pending) signOut(); /* otherwise offline: keep what we have */ });
  }
  refresh();

  window.SoftSchoolPortalGuard = { portal: function () { return portal; }, canOpen: canOpen, hasAny: hasAny };
})();
