/*!
 * staff-portal.js - Staff Management > Add / Edit (Teaching and Non-Teaching) > "Portal Access".
 *
 * Lets the admin give one staff member a portal made in Settings > Portals (Accountant,
 * Receptionist ...), change that person's access on top of the portal (take features away
 * or add extra ones, for this person only), and set their sign-in username and password.
 *
 * WHERE IT IS SAVED (server, StaffController):
 *   GET    /api/staff/portal-username-available?schoolId=&username=&staffId=   while typing
 *   PUT    /api/staff/{staffId}/portal-account?schoolId=                        after the staff save
 *   DELETE /api/staff/{staffId}/portal-account?schoolId=                        "No portal"
 * The staff row stores: portalId, portalAccess (this person's changes, see below),
 * portalUsername, and a hash of the password (never sent back; portalHasPassword says
 * whether one is set).
 *
 * portalAccess holds CHANGES, not a copy:  { "add": {page:[features]}, "remove": {page:[features]} }
 * so a later edit to the portal in Settings still reaches this person, and their own
 * extra / removed features stay as the admin set them.
 *
 * Usernames are unique across ALL schools (and never equal to a school's own login
 * username); the form checks while the admin types and the server checks again on save.
 * There is deliberately no "password already used" check: answering it would tell the
 * admin someone else's password.
 *
 * Loaded after manage-staff.js; it wraps renderFormFields, openEditForm, handleFormSubmit,
 * apiSaveStaff and showProfileView (the last definitions in that file).
 */
(function () {
  'use strict';

  var CAT = window.SoftSchoolPortalCatalog;
  if (!CAT) { console.warn('[staff-portal] portal-catalog.js is not loaded'); return; }

  var USERNAME_RE = /^[A-Za-z0-9._-]{4,30}$/;
  var PASSWORD_MIN = 8, PASSWORD_MAX = 128;

  // ── text: admin-i18n.js key when it exists, English otherwise ──
  function T(key, en, vars) {
    var I = window.AdminI18n;
    var s = (I && I.has && I.has(key)) ? I.ti(key, vars) : en;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function schoolMode() {
    var M = window.SoftSchoolMode;
    return M && typeof M.get === 'function' ? M.get() : 'online';
  }

  // ── state for the form that is open ──
  var portals = [];            // from Settings > Portals
  var portalsLoaded = false;   // true once the list has come from the server at least once
  var st = null;               // { staff, portalId, base:{page:Set}, eff:{page:Set}, open:{page:true}, nameState, nameChecked, nameTimer }

  // ── server ──
  async function call(method, url, body) {
    var res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { ok: res.ok, status: res.status, data: data };
  }
  function schoolId() { return typeof getCurrentSchoolId === 'function' ? getCurrentSchoolId() : ''; }
  function staffBase() { return typeof STAFF_API_BASE !== 'undefined' ? STAFF_API_BASE : 'https://thesoftschool.com/api/staff'; }
  function settingsBase() { return typeof SETTINGS_API_BASE !== 'undefined' ? SETTINGS_API_BASE : 'https://thesoftschool.com/api/settings'; }

  function parsePortals(raw) {
    if (!raw) return [];
    var d = raw;
    if (typeof raw === 'string') { try { d = JSON.parse(raw); } catch (e) { return []; } }
    var list = Array.isArray(d) ? d : (d && Array.isArray(d.portals) ? d.portals : []);
    return list.filter(function (p) { return p && p.id && p.name && p.pages && typeof p.pages === 'object'; });
  }

  async function loadPortals() {
    // last known list first (fetched with the class list when the page opened), then a fresh copy
    try { if (typeof SCHOOL_INFO_CACHE !== 'undefined' && SCHOOL_INFO_CACHE) portals = parsePortals(SCHOOL_INFO_CACHE.portalConfig); } catch (e) { /* ignore */ }
    var id = schoolId();
    if (!id) return portals;
    try {
      var r = await call('GET', settingsBase() + '/' + encodeURIComponent(id));
      if (r.ok && r.data) { portals = parsePortals(r.data.portalConfig); portalsLoaded = true; }
    } catch (e) { /* offline: keep what we have */ }
    return portals;
  }

  // ── access maths ──
  function toSets(pages) {
    var out = {};
    CAT.PAGES.forEach(function (p) {
      var list = CAT.known(p.key, pages && pages[p.key]);
      if (list.length) out[p.key] = new Set(list);
    });
    return out;
  }
  function parseAccess(raw) {
    var d = raw;
    if (typeof raw === 'string') { try { d = JSON.parse(raw); } catch (e) { d = null; } }
    return { add: (d && d.add) || {}, remove: (d && d.remove) || {} };
  }
  /** portal features + this person's additions - this person's removals */
  function effective(base, access) {
    var out = {};
    CAT.PAGES.forEach(function (p) {
      var set = new Set(base[p.key] ? Array.from(base[p.key]) : []);
      CAT.known(p.key, access.add[p.key]).forEach(function (f) { set.add(f); });
      CAT.known(p.key, access.remove[p.key]).forEach(function (f) { set.delete(f); });
      if (set.size) out[p.key] = set;
    });
    return out;
  }
  /** what differs from the portal -> { add, remove, count } */
  function diff() {
    var add = {}, remove = {}, count = 0;
    CAT.PAGES.forEach(function (p) {
      var b = st.base[p.key] || new Set(), e = st.eff[p.key] || new Set();
      var a = p.features.map(function (f) { return f[0]; }).filter(function (k) { return e.has(k) && !b.has(k); });
      var r = p.features.map(function (f) { return f[0]; }).filter(function (k) { return b.has(k) && !e.has(k); });
      if (a.length) { add[p.key] = a; count += a.length; }
      if (r.length) { remove[p.key] = r; count += r.length; }
    });
    return { add: add, remove: remove, count: count };
  }
  function totalFeatures(map) {
    var n = 0; Object.keys(map).forEach(function (k) { n += map[k].size; }); return n;
  }

  // ── markup ──
  function sectionHtml() {
    return '' +
      '<div class="form-group full-width spa" id="spa">' +
        '<div class="spa-head"><i class="fas fa-id-badge"></i> <span>' + esc(T('spa.title', 'Portal Access')) + '</span>' +
          ' <em>' + esc(T('spa.optional', '(optional)')) + '</em></div>' +
        '<div class="spa-offline" id="spa-offline" hidden><i class="fas fa-wifi"></i> <span>' +
          esc(T('spa.offline', 'Portal accounts need an internet connection, so they cannot be given in offline mode.')) + '</span></div>' +
        '<label for="spa-portal">' + esc(T('spa.provide', 'Provide Portal')) + '</label>' +
        '<select id="spa-portal"><option value="">' + esc(T('spa.loading', 'Loading portals…')) + '</option></select>' +
        '<div class="spa-note" id="spa-note" hidden></div>' +
        '<div class="spa-body" id="spa-body" hidden>' +
          '<div class="spa-sub">' +
            '<div><div class="spa-sub-title">' + esc(T('spa.accessTitle', 'Access for this person')) + '</div>' +
            '<div class="spa-sub-hint">' + esc(T('spa.accessHint', 'Starts with the portal\'s access. Untick to limit it, or tick more to give extra access - for this person only.')) + '</div></div>' +
            '<button type="button" class="spa-reset" id="spa-reset"><i class="fas fa-rotate-left"></i> <span>' + esc(T('spa.reset', 'Reset to portal')) + '</span></button>' +
          '</div>' +
          '<div class="spa-summary" id="spa-summary"></div>' +
          '<div class="spa-pages" id="spa-pages"></div>' +
          '<div class="spa-cred">' +
            '<div class="spa-field">' +
              '<label for="spa-username">' + esc(T('spa.username', 'Username')) + '</label>' +
              '<input type="text" id="spa-username" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(T('spa.usernamePh', 'e.g. ali.accounts')) + '">' +
              '<div class="spa-status" id="spa-username-status" aria-live="polite"></div>' +
            '</div>' +
            '<div class="spa-field">' +
              '<label for="spa-password">' + esc(T('spa.password', 'Password')) + '</label>' +
              '<div class="spa-pw"><input type="password" id="spa-password" maxlength="' + PASSWORD_MAX + '" autocomplete="new-password">' +
              '<button type="button" class="spa-eye" id="spa-eye" aria-label="' + esc(T('spa.showPassword', 'Show password')) + '"><i class="fas fa-eye"></i></button></div>' +
              '<div class="spa-hint" id="spa-password-hint"></div>' +
            '</div>' +
            '<div class="spa-field">' +
              '<label for="spa-password2">' + esc(T('spa.password2', 'Confirm Password')) + '</label>' +
              '<input type="password" id="spa-password2" maxlength="' + PASSWORD_MAX + '" autocomplete="new-password">' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function $(id) { return document.getElementById(id); }

  function fillSelect() {
    var sel = $('spa-portal');
    if (!sel) return;
    var want = st.portalId || '';
    var html = '<option value="">' + esc(T('spa.none', 'No portal')) + '</option>';
    portals.forEach(function (p) { html += '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; });
    sel.innerHTML = html;
    var exists = portals.some(function (p) { return p.id === want; });
    sel.value = exists ? want : '';
    var note = $('spa-note');
    if (want && !exists) {
      note.hidden = false;
      note.className = 'spa-note spa-note--warn';
      note.textContent = T('spa.portalGone', 'The portal this person had was deleted in Settings. Choose another portal, or leave "No portal" to remove their access.');
    } else if (!portals.length) {
      note.hidden = false;
      note.className = 'spa-note';
      note.textContent = T('spa.noPortals', 'No portals yet. Create one in Settings > Portals first (for example Accountant).');
    } else {
      note.hidden = true;
    }
  }

  function renderPages() {
    var box = $('spa-pages');
    if (!box) return;
    var base = st.base, eff = st.eff;
    box.innerHTML = '';
    CAT.PAGES.forEach(function (p) {
      var e = eff[p.key] || new Set(), b = base[p.key] || new Set();
      var total = p.features.length, count = e.size;
      var plus = 0, minus = 0;
      p.features.forEach(function (f) {
        if (e.has(f[0]) && !b.has(f[0])) plus++;
        if (b.has(f[0]) && !e.has(f[0])) minus++;
      });
      var row = document.createElement('div');
      row.className = 'spa-page' + (count ? ' is-on' : '') + (st.open[p.key] ? ' is-open' : '');
      row.dataset.page = p.key;
      row.innerHTML =
        '<div class="spa-page-head">' +
          '<input type="checkbox" class="spa-page-check" aria-label="' + esc(CAT.pageLabel(p)) + '">' +
          '<button type="button" class="spa-page-toggle" aria-expanded="' + (st.open[p.key] ? 'true' : 'false') + '">' +
            '<i class="fas ' + esc(p.icon) + ' spa-page-icon"></i>' +
            '<span class="spa-page-title"></span>' +
            '<span class="spa-page-count">' + count + '/' + total + '</span>' +
            (plus ? '<span class="spa-tag spa-tag--add">+' + plus + '</span>' : '') +
            (minus ? '<span class="spa-tag spa-tag--remove">−' + minus + '</span>' : '') +
            '<i class="fas fa-chevron-down spa-caret"></i>' +
          '</button>' +
        '</div>' +
        '<div class="spa-feats"></div>';
      row.querySelector('.spa-page-title').textContent = CAT.pageLabel(p);
      var pc = row.querySelector('.spa-page-check');
      pc.checked = count === total;
      pc.indeterminate = count > 0 && count < total;
      var feats = row.querySelector('.spa-feats');
      p.features.forEach(function (f) {
        var lab = document.createElement('label');
        var on = e.has(f[0]), inBase = b.has(f[0]);
        lab.className = 'spa-feat' + (on ? ' is-on' : '') + (on && !inBase ? ' is-added' : '') + (!on && inBase ? ' is-removed' : '');
        lab.innerHTML = '<input type="checkbox" value="' + esc(f[0]) + '"' + (on ? ' checked' : '') + '><span class="spa-feat-text"></span>' +
          (on && !inBase ? '<em>' + esc(T('spa.added', 'Extra')) + '</em>' : '') +
          (!on && inBase ? '<em>' + esc(T('spa.removed', 'Removed')) + '</em>' : '');
        lab.querySelector('.spa-feat-text').textContent = CAT.featureLabel(p, f);
        feats.appendChild(lab);
      });
      box.appendChild(row);
    });
    renderSummary();
  }

  function renderSummary() {
    var el = $('spa-summary');
    if (!el) return;
    var d = diff();
    var pages = Object.keys(st.eff).length, feats = totalFeatures(st.eff);
    var text = T('spa.summary', '{pages} pages · {features} features', { pages: pages, features: feats });
    text += d.count
      ? ' · ' + T('spa.changes', '{n} changes from the portal', { n: d.count })
      : ' · ' + T('spa.same', 'same as the portal');
    el.textContent = text;
    el.classList.toggle('is-changed', d.count > 0);
    el.classList.toggle('is-empty', feats === 0);
  }

  function setPasswordHint() {
    var hint = $('spa-password-hint');
    if (!hint || !st) return;
    var keep = st.staff && st.staff.portalHasPassword && st.staff.portalId && st.portalId === st.staff.portalId;
    hint.textContent = keep
      ? T('spa.pwKeep', 'Leave blank to keep the current password. At least 8 characters for a new one.')
      : T('spa.pwNew', 'At least 8 characters.');
  }

  // ── username check while typing ──
  function setNameStatus(state, text) {
    st.nameState = state;   // '', 'checking', 'ok', 'taken', 'invalid', 'error'
    var el = $('spa-username-status');
    if (!el) return;
    el.className = 'spa-status' + (state ? ' is-' + state : '');
    var icon = { checking: 'fa-spinner fa-spin', ok: 'fa-circle-check', taken: 'fa-circle-xmark', invalid: 'fa-circle-exclamation', error: 'fa-circle-exclamation' }[state];
    el.innerHTML = state ? '<i class="fas ' + icon + '"></i> <span></span>' : '';
    if (state) el.querySelector('span').textContent = text;
  }

  function nameFormatError(name) {
    if (!name) return T('spa.userNeed', 'Enter a username.');
    if (name.length < 4) return T('spa.userShort', 'At least 4 characters.');
    if (!USERNAME_RE.test(name)) return T('spa.userChars', 'Use only letters, numbers, dot ( . ), dash ( - ) or underscore ( _ ), no spaces.');
    return '';
  }

  async function checkName(name) {
    var err = nameFormatError(name);
    if (err) { setNameStatus('invalid', err); return 'invalid'; }
    // unchanged username of this same person: nothing to check
    if (st.staff && st.staff.portalUsername && st.staff.portalUsername.toLowerCase() === name.toLowerCase()) {
      setNameStatus('ok', T('spa.userCurrent', 'Current username'));
      st.nameChecked = name; return 'ok';
    }
    setNameStatus('checking', T('spa.userChecking', 'Checking…'));
    var url = staffBase() + '/portal-username-available?schoolId=' + encodeURIComponent(schoolId()) +
      '&username=' + encodeURIComponent(name) + (st.staffId ? '&staffId=' + encodeURIComponent(st.staffId) : '');
    var r;
    try { r = await call('GET', url); } catch (e) { r = null; }
    if (!st || ($('spa-username') || {}).value.trim() !== name) return 'stale';   // typed on meanwhile
    if (!r || !r.ok || !r.data) {
      setNameStatus('error', r && r.status === 501 ? T('spa.offline', 'Portal accounts need an internet connection, so they cannot be given in offline mode.')
                                                   : T('spa.userCheckFailed', 'Could not check the username. Check the internet connection.'));
      return 'error';
    }
    if (r.data.available) { setNameStatus('ok', T('spa.userFree', 'Available')); st.nameChecked = name; return 'ok'; }
    if (r.data.reason === 'invalid') { setNameStatus('invalid', T('spa.userChars', 'Use only letters, numbers, dot ( . ), dash ( - ) or underscore ( _ ), no spaces.')); return 'invalid'; }
    setNameStatus('taken', T('spa.userTaken', 'Already taken. Choose another username.'));
    return 'taken';
  }

  // ── wiring ──
  function choosePortal(id, keepPersonal) {
    st.portalId = id || '';
    var portal = portals.find(function (p) { return p.id === st.portalId; });
    var body = $('spa-body');
    if (!portal) { body.hidden = true; return; }
    st.base = toSets(portal.pages);
    // Same portal the person already has: show their saved changes. Another portal: start from it.
    var personal = keepPersonal && st.staff && st.staff.portalId === portal.id ? parseAccess(st.staff.portalAccess) : { add: {}, remove: {} };
    st.eff = effective(st.base, personal);
    st.open = {};
    body.hidden = false;
    renderPages();
    setPasswordHint();
  }

  function wire() {
    $('spa-portal').addEventListener('change', function () { choosePortal(this.value, true); });
    $('spa-reset').addEventListener('click', function () {
      st.eff = effective(st.base, { add: {}, remove: {} });
      renderPages();
    });
    $('spa-pages').addEventListener('click', function (e) {
      var t = e.target.closest('.spa-page-toggle');
      if (!t) return;
      var row = t.closest('.spa-page'), key = row.dataset.page;
      st.open[key] = !st.open[key];
      row.classList.toggle('is-open', !!st.open[key]);
      t.setAttribute('aria-expanded', st.open[key] ? 'true' : 'false');
    });
    $('spa-pages').addEventListener('change', function (e) {
      var cb = e.target, row = cb.closest('.spa-page');
      if (!row) return;
      var p = CAT.BY_KEY[row.dataset.page];
      var set = st.eff[p.key] ? new Set(Array.from(st.eff[p.key])) : new Set();
      if (cb.classList.contains('spa-page-check')) {
        // whole page on / off ("select all" for this page)
        set = cb.checked ? new Set(p.features.map(function (f) { return f[0]; })) : new Set();
        if (cb.checked) st.open[p.key] = true;
      } else {
        if (cb.checked) set.add(cb.value); else set.delete(cb.value);
      }
      if (set.size) st.eff[p.key] = set; else delete st.eff[p.key];
      renderPages();
    });
    var u = $('spa-username');
    u.addEventListener('input', function () {
      clearTimeout(st.nameTimer);
      st.nameChecked = '';
      var name = u.value.trim();
      if (!name) { setNameStatus('', ''); return; }
      st.nameTimer = setTimeout(function () { checkName(name); }, 450);
    });
    u.addEventListener('blur', function () {
      var name = u.value.trim();
      if (name && st.nameChecked !== name && st.nameState !== 'checking') { clearTimeout(st.nameTimer); checkName(name); }
    });
    $('spa-eye').addEventListener('click', function () {
      var show = $('spa-password').type === 'password';
      ['spa-password', 'spa-password2'].forEach(function (id) { $(id).type = show ? 'text' : 'password'; });
      this.innerHTML = '<i class="fas ' + (show ? 'fa-eye-slash' : 'fa-eye') + '"></i>';
      this.setAttribute('aria-label', show ? T('spa.hidePassword', 'Hide password') : T('spa.showPassword', 'Show password'));
    });
  }

  /** Called after the form markup is (re)built: add the section and start it empty. */
  function mount(staff) {
    var grid = $('form-dynamic-fields');
    if (!grid || $('spa')) return;
    grid.insertAdjacentHTML('beforeend', sectionHtml());
    st = { staff: staff || null, staffId: staff ? staff.id : '', portalId: staff && staff.portalId ? staff.portalId : '',
           base: {}, eff: {}, open: {}, nameState: '', nameChecked: '', nameTimer: 0 };
    wire();
    if (staff && staff.portalUsername) { $('spa-username').value = staff.portalUsername; setNameStatus('ok', T('spa.userCurrent', 'Current username')); st.nameChecked = staff.portalUsername; }

    var offline = schoolMode() === 'offline';
    $('spa-offline').hidden = !offline;
    $('spa-portal').disabled = offline;
    if (offline) { fillSelect(); return; }

    var mine = st;
    loadPortals().then(function () {
      if (st !== mine) return;                  // the form was closed / reopened meanwhile
      fillSelect();
      if ($('spa-portal').value) choosePortal($('spa-portal').value, true);
    });
  }

  /** What the admin chose, checked. Returns { action:'none'|'delete'|'save', body } or { error, focus }. */
  async function collect() {
    if (!st || !$('spa')) return { action: 'none' };
    // Portals add-on closed by the super admin: the section is hidden, so never change the account.
    var adm = window.SoftSchoolAdmin;
    if (adm && adm.currentLocked && adm.currentLocked('portals')) return { action: 'none' };
    var had = !!(st.staff && st.staff.portalId);
    var id = ($('spa-portal') || {}).value || '';
    if (schoolMode() === 'offline') return { action: 'none' };
    if (!id) return { action: had ? 'delete' : 'none' };

    if (!totalFeatures(st.eff)) return { error: T('spa.needFeature', 'Give this person at least one feature, or choose "No portal".'), focus: 'spa-pages' };

    var name = $('spa-username').value.trim();
    var fmt = nameFormatError(name);
    if (fmt) { setNameStatus('invalid', fmt); return { error: fmt, focus: 'spa-username' }; }
    if (st.nameChecked !== name || st.nameState !== 'ok') {
      clearTimeout(st.nameTimer);
      var r = await checkName(name);
      if (r === 'taken') return { error: T('spa.userTaken', 'Already taken. Choose another username.'), focus: 'spa-username' };
      if (r !== 'ok') return { error: st.nameState === 'error' ? $('spa-username-status').textContent.trim() : fmt || T('spa.userChars', 'Use only letters, numbers, dot ( . ), dash ( - ) or underscore ( _ ), no spaces.'), focus: 'spa-username' };
    }

    var pw = $('spa-password').value, pw2 = $('spa-password2').value;
    var canKeep = !!(st.staff && st.staff.portalHasPassword && st.staff.portalId);
    if (!pw && !canKeep) return { error: T('spa.pwNeed', 'Set a password for this person\'s portal sign-in.'), focus: 'spa-password' };
    if (pw && pw.length < PASSWORD_MIN) return { error: T('spa.pwShort', 'The password must be at least 8 characters.'), focus: 'spa-password' };
    if (pw && pw !== pw2) return { error: T('spa.pwMismatch', 'The two passwords do not match.'), focus: 'spa-password2' };

    var d = diff();
    var body = { portalId: id, access: JSON.stringify({ add: d.add, remove: d.remove }), username: name };
    if (pw) body.password = pw;

    // Nothing changed on an existing account: skip the save.
    if (had && st.staff.portalId === id && !pw && (st.staff.portalUsername || '') === name) {
      var old = parseAccess(st.staff.portalAccess);
      var same = canon(effective(st.base, old)) === canon(st.eff);
      if (same) return { action: 'none' };
    }
    return { action: 'save', body: body };
  }
  /** A page map as text, in catalog order, so two maps can be compared. */
  function canon(map) {
    return CAT.PAGES.map(function (p) { return p.key + ':' + CAT.known(p.key, map[p.key] ? Array.from(map[p.key]) : []).join(','); }).join(';');
  }

  function findStaff(staffId) {
    var lists = [].concat(staffData['Teaching'] || [], staffData['Non-Teaching'] || [], archivedStaff || []);
    return lists.find(function (s) { return s.id === staffId; }) || null;
  }

  var ERR = {
    username_taken:   function () { return T('spa.userTaken', 'Already taken. Choose another username.'); },
    portal_not_found: function () { return T('spa.errPortal', 'That portal no longer exists. Open Edit and choose another one.'); },
    password_required:function () { return T('spa.pwNeed', 'Set a password for this person\'s portal sign-in.'); },
    bad_password:     function () { return T('spa.pwShort', 'The password must be at least 8 characters.'); },
    bad_username:     function () { return T('spa.userChars', 'Use only letters, numbers, dot ( . ), dash ( - ) or underscore ( _ ), no spaces.'); },
    staff_not_found:  function () { return T('spa.errNotSynced', 'This staff member is not on the server yet. Open Edit and save the portal again in a minute.'); }
  };

  /** Runs after the staff record itself was saved. */
  async function apply(staffId, plan, name) {
    if (!plan || plan.action === 'none' || !schoolId()) return;
    var url = staffBase() + '/' + encodeURIComponent(staffId) + '/portal-account?schoolId=' + encodeURIComponent(schoolId());
    var r;
    try { r = await call(plan.action === 'delete' ? 'DELETE' : 'PUT', url, plan.action === 'delete' ? undefined : plan.body); }
    catch (e) { r = null; }
    if (!r || !r.ok) {
      var code = r && r.data && r.data.error;
      var msg = (code && ERR[code]) ? ERR[code]() : T('spa.errSave', 'Could not save the portal access. Check the internet connection, then open Edit and try again.');
      showToast(msg, 'error', T('spa.errTitle', 'Portal access not saved'));
      return;
    }
    var rec = findStaff(staffId);
    if (rec && r.data) {
      rec.portalId = r.data.portalId || null;
      rec.portalAccess = r.data.portalAccess || null;
      rec.portalUsername = r.data.portalUsername || null;
      rec.portalHasPassword = !!r.data.portalHasPassword;
    }
    showToast(plan.action === 'delete'
      ? T('spa.removedToast', 'Portal access removed for {name}.', { name: name })
      : T('spa.savedToast', 'Portal access saved for {name}.', { name: name }), 'success', T('spa.title', 'Portal Access'));
    if (typeof currentProfileId !== 'undefined' && currentProfileId === staffId) {
      var pv = $('profile-view');
      if (pv && !pv.classList.contains('d-none') && typeof showProfileView === 'function') showProfileView(staffId, currentCategory);
    }
  }

  // ── hook into manage-staff.js ──
  var _render = window.renderFormFields;
  window.renderFormFields = function (category) {
    _render.apply(this, arguments);
    mount(null);
  };

  var _openEdit = window.openEditForm;
  window.openEditForm = function () {
    _openEdit.apply(this, arguments);
    var staff = (typeof _getStaff === 'function') ? _getStaff(currentCategory, currentProfileId) : null;
    var old = $('spa');
    if (old) old.remove();
    mount(staff || null);
  };

  // Set by the submit wrapper; taken by the first apiSaveStaff call of that submit.
  var pending = null;
  var _apiSave = window.apiSaveStaff;
  window.apiSaveStaff = function (obj) {
    var job = pending; pending = null;
    var p = _apiSave.apply(this, arguments);
    if (job && obj && obj.id) {
      p.then(function () { return apply(obj.id, job.plan, obj.name || ''); })
       .catch(function () {
         if (job.plan.action !== 'none') showToast(T('spa.errSave', 'Could not save the portal access. Check the internet connection, then open Edit and try again.'), 'error', T('spa.errTitle', 'Portal access not saved'));
       });
    }
    return p;
  };

  var _submit = window.handleFormSubmit;
  var submitting = false;
  window.handleFormSubmit = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    if (submitting) return;
    submitting = true;
    var btn = document.querySelector('#staff-form button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      var plan = await collect();
      if (plan.error) {
        showToast(plan.error, 'error', T('spa.title', 'Portal Access'));
        var f = $(plan.focus);
        if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (f.focus) setTimeout(function () { f.focus({ preventScroll: true }); }, 250); }
        return;
      }
      pending = { plan: plan };
      _submit.call(this, { preventDefault: function () {} });
    } finally {
      pending = null;            // the form stopped before saving (a check failed): nothing to do
      submitting = false;
      if (btn) btn.disabled = false;
    }
  };

  // Profile: show the portal and username under the other details.
  var _profile = window.showProfileView;
  window.showProfileView = function (staffId, category) {
    _profile.apply(this, arguments);
    var staff = (typeof _getStaff === 'function') ? _getStaff(category, staffId) : null;
    var grid = $('profile-details-grid');
    if (!staff || !grid) return;
    var old = grid.querySelector('.spa-profile');
    if (old) old.remove();
    if (!staff.portalId) return;
    var portal = portals.find(function (p) { return p.id === staff.portalId; });
    var portalName = portal ? portal.name : (portalsLoaded ? T('spa.portalDeleted', 'Deleted portal') : '');
    var item = document.createElement('div');
    item.className = 'detail-item spa-profile';
    item.innerHTML = '<span class="detail-label"></span><span class="detail-value"></span>';
    item.querySelector('.detail-label').textContent = T('spa.title', 'Portal Access');
    item.querySelector('.detail-value').textContent =
      [portalName, staff.portalUsername].filter(Boolean).join(' · ');
    grid.appendChild(item);
  };
  // the portal names are needed by the profile; fetch them once the page is ready
  document.addEventListener('DOMContentLoaded', function () { setTimeout(loadPortals, 1500); });
})();
