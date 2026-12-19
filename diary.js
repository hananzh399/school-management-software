/* Diary — one card per class, each with editable subjects, and a WhatsApp group link per class.
   "Send" posts that class's diary to ITS OWN group; "Send all" goes class by class to each class's group.

   Storage: localStorage (key below). Sending: POST {API}/send/group  { groupLink, text, className, date }
   -> the WhatsApp gateway (Baileys) must accept group invite links; see the notes in DIARY_README.md. */
(function () {
  'use strict';

  var API = window.DIARY_WA_API || 'https://thesoftschool.com/api/whatsapp';
  var KEY = 'ss_diary_v1';
  var DEFAULT_CLASSES = ['Play Group', 'Nursery', 'Prep', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
    'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  var SAMPLE_SUBJECTS = ['English', 'Urdu', 'Mathematics', 'Science', 'Islamiat', 'Social Studies'];
  var MAX_TEXT = 6000;   // same ceiling as the server
  var LINK_RE = /^https?:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{16,32}\/?(\?.*)?$/;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var uid = function () { return 's' + Math.random().toString(36).slice(2, 9); };
  var todayStr = function () {
    var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  var prettyDate = function (s) {
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  var schoolName = function () {
    try {
      var s = JSON.parse(localStorage.getItem('softschool_session') || 'null');
      return (s && s.school && (s.school.name || s.school.schoolName)) || '';
    } catch (e) { return ''; }
  };

  // ───────────────────────── state ─────────────────────────
  var S = { date: todayStr(), classes: [], data: null, busy: false };

  function newClass() {
    return { subjects: SAMPLE_SUBJECTS.map(function (n) { return { id: uid(), name: n }; }), link: '', sent: {} };
  }
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    if (!d || typeof d !== 'object') d = {};
    d.classes = d.classes || {};   // name -> { subjects:[{id,name}], link, sent:{date:ts} }
    d.entries = d.entries || {};   // date -> name -> subjectId -> text
    d.order = Array.isArray(d.order) && d.order.length ? d.order : DEFAULT_CLASSES.slice();
    d.order.forEach(function (n) { if (!d.classes[n]) d.classes[n] = newClass(); });
    S.data = d;
  }
  var saveTimer = null;
  function save(now) {
    clearTimeout(saveTimer);
    var run = function () {
      try { localStorage.setItem(KEY, JSON.stringify(S.data)); }
      catch (e) { toast('Could not save (browser storage is full or blocked).'); }
    };
    if (now) run(); else saveTimer = setTimeout(run, 250);
  }
  function entry(cls) {
    var e = S.data.entries;
    e[S.date] = e[S.date] || {};
    e[S.date][cls] = e[S.date][cls] || {};
    return e[S.date][cls];
  }
  function filledCount(cls) {
    var en = (S.data.entries[S.date] || {})[cls] || {};
    return S.data.classes[cls].subjects.filter(function (s) { return String(en[s.id] || '').trim(); }).length;
  }

  // ───────────────────────── message ─────────────────────────
  function buildMessage(cls) {
    var c = S.data.classes[cls], en = (S.data.entries[S.date] || {})[cls] || {};
    var parts = c.subjects.map(function (s) {
      var t = String(en[s.id] || '').trim();
      return t ? '*' + (s.name.trim() || 'Subject') + '*\n' + t : '';
    }).filter(Boolean);
    if (!parts.length) return '';
    var head = '\uD83D\uDCD2 *Diary \u2014 ' + cls + '*\n\uD83D\uDCC5 ' + prettyDate(S.date);
    var sn = schoolName();
    return head + '\n\n' + parts.join('\n\n') + (sn ? '\n\n_' + sn + '_' : '');
  }
  function linkOk(l) { return LINK_RE.test(String(l || '').trim()); }

  // ───────────────────────── render ─────────────────────────
  function cardHtml(cls) {
    var c = S.data.classes[cls], en = (S.data.entries[S.date] || {})[cls] || {};
    var done = filledCount(cls), total = c.subjects.length;
    var sentAt = c.sent[S.date];
    var linkVal = c.link || '';
    var subj = c.subjects.map(function (s) {
      return '<div class="dy-subj" data-sid="' + s.id + '">' +
        '<div class="dy-subj-row">' +
        '<input class="dy-subj-name" value="' + esc(s.name) + '" maxlength="40" placeholder="Subject name" aria-label="Subject name">' +
        '<button type="button" class="dy-icon-btn" data-act="del-subj" title="Remove subject" aria-label="Remove subject"><i class="fas fa-trash-alt"></i></button>' +
        '</div>' +
        '<textarea data-act="text" maxlength="1500" placeholder="Write today\u2019s diary for ' + esc(s.name || 'this subject') + '\u2026" aria-label="Diary text">' + esc(en[s.id] || '') + '</textarea>' +
        '</div>';
    }).join('');
    return '<article class="dy-card' + (sentAt ? ' sent' : '') + '" data-cls="' + esc(cls) + '">' +
      '<div class="dy-card-top"><h3 class="dy-card-title" title="' + esc(cls) + '">' + esc(cls) + '</h3>' +
      '<span class="dy-pill' + (sentAt ? ' ok' : '') + '" data-role="pill">' + (sentAt ? '<i class="fas fa-check"></i> Sent' : done + '/' + total + ' written') + '</span></div>' +
      '<div class="dy-card-body">' + subj +
      '<button type="button" class="dy-btn sm ghost dy-add-subj" data-act="add-subj"><i class="fas fa-plus"></i> Add subject</button>' +
      '<div class="dy-link"><label for="lnk-' + esc(cls) + '"><i class="fab fa-whatsapp"></i> WhatsApp group link</label>' +
      '<input id="lnk-' + esc(cls) + '" data-act="link" type="url" inputmode="url" autocomplete="off" value="' + esc(linkVal) + '" placeholder="https://chat.whatsapp.com/\u2026">' +
      '<div class="dy-hint" data-role="hint"></div></div></div>' +
      '<div class="dy-card-foot"><button type="button" class="dy-btn sm" data-act="clear"><i class="fas fa-eraser"></i> Clear</button>' +
      '<button type="button" class="dy-btn sm wa" data-act="send"><i class="fab fa-whatsapp"></i> Send this class</button></div>' +
      (sentAt ? '<div class="dy-last">Last sent ' + new Date(sentAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + '</div>' : '') +
      '</article>';
  }
  function render() {
    var d = S.data;
    $('dy-grid').innerHTML = d.order.length
      ? d.order.map(cardHtml).join('')
      : '<div class="dy-empty">No classes yet. Add one above.</div>';
    d.order.forEach(refreshHint);
    refreshStats();
  }
  function cardEl(cls) {
    var els = document.querySelectorAll('.dy-card');
    for (var i = 0; i < els.length; i++) if (els[i].getAttribute('data-cls') === cls) return els[i];
    return null;
  }
  function refreshHint(cls) {
    var el = cardEl(cls); if (!el) return;
    var inp = el.querySelector('[data-act="link"]'), hint = el.querySelector('[data-role="hint"]');
    var v = inp.value.trim();
    inp.classList.toggle('bad', !!v && !linkOk(v));
    hint.className = 'dy-hint' + (v && !linkOk(v) ? ' bad' : '');
    hint.textContent = !v ? 'Paste this class\u2019s group invite link to enable sending.'
      : linkOk(v) ? 'Group linked.' : 'That doesn\u2019t look like a WhatsApp group invite link.';
  }
  function refreshCard(cls) {
    var el = cardEl(cls); if (!el) return;
    var pill = el.querySelector('[data-role="pill"]');
    if (!S.data.classes[cls].sent[S.date]) pill.textContent = filledCount(cls) + '/' + S.data.classes[cls].subjects.length + ' written';
    refreshStats();
  }
  function refreshStats() {
    var o = S.data.order, w = 0, l = 0;
    o.forEach(function (c) { if (filledCount(c)) w++; if (linkOk(S.data.classes[c].link)) l++; });
    $('dy-stats').innerHTML = '<span><b>' + w + '</b> of ' + o.length + ' classes written</span><span><b>' + l + '</b> groups linked</span>';
  }

  // ───────────────────────── modal / toast ─────────────────────────
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'dy-toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3200);
  }
  function modal(title, bodyHtml, buttons) {
    closeModal();
    var o = document.createElement('div'); o.className = 'dy-overlay'; o.id = 'dy-modal';
    o.innerHTML = '<div class="dy-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h3>' + esc(title) +
      '</h3><button type="button" class="dy-icon-btn" data-m="close" aria-label="Close"><i class="fas fa-times"></i></button></header>' +
      '<div class="dy-mbody">' + bodyHtml + '</div><footer></footer></div>';
    var f = o.querySelector('footer');
    buttons.forEach(function (b) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'dy-btn ' + (b.cls || '');
      el.innerHTML = b.html; el.onclick = b.fn; if (b.id) el.id = b.id; f.appendChild(el);
    });
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-m="close"]')) closeModal(); });
    document.body.appendChild(o);
    return o;
  }
  function closeModal() { var m = $('dy-modal'); if (m && !S.busy) m.remove(); }

  // ───────────────────────── sending ─────────────────────────
  async function postGroup(cls) {
    var c = S.data.classes[cls];
    var res = await fetch(API + '/send/group', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupLink: c.link.trim(), text: buildMessage(cls), className: cls, date: S.date })
    });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not json */ }
    if (!res.ok) throw new Error(data.error || (res.status === 404 ? 'Group sending is not enabled on the server yet.' : 'Request failed (' + res.status + ')'));
    return data;
  }
  function problem(cls) {
    var c = S.data.classes[cls];
    var msg = buildMessage(cls);
    if (!msg) return 'Nothing written';
    if (msg.length > MAX_TEXT) return 'Too long (' + msg.length + '/' + MAX_TEXT + ' characters)';
    if (!c.link.trim()) return 'No group link';
    if (!linkOk(c.link)) return 'Invalid group link';
    return '';
  }
  function markSent(cls) { S.data.classes[cls].sent[S.date] = Date.now(); save(true); }

  function sendOne(cls) {
    var p = problem(cls);
    if (p) { toast(cls + ': ' + p.toLowerCase() + '.'); return; }
    var body = '<div>Will be posted to the <b>' + esc(cls) + '</b> WhatsApp group:</div><div class="dy-preview">' + esc(buildMessage(cls)) + '</div>';
    var m = modal('Send ' + cls + ' diary', body, [
      { html: 'Cancel', fn: closeModal },
      { id: 'dy-go', cls: 'wa', html: '<i class="fab fa-whatsapp"></i> Send now', fn: async function () {
        var btn = $('dy-go'); S.busy = true; btn.disabled = true; btn.textContent = 'Sending\u2026';
        try { await postGroup(cls); markSent(cls); S.busy = false; closeModal(); render(); toast(cls + ' diary sent.'); }
        catch (e) { S.busy = false; btn.disabled = false; btn.innerHTML = '<i class="fab fa-whatsapp"></i> Try again'; toast(e.message || 'Could not send.'); }
      } }
    ]);
    return m;
  }

  function sendAll() {
    var rows = S.data.order.map(function (c) { return { cls: c, why: problem(c) }; });
    var ready = rows.filter(function (r) { return !r.why; });
    if (!ready.length) { toast('No class is ready: each needs diary text and a valid group link.'); return; }
    var list = rows.map(function (r) {
      return '<li data-c="' + esc(r.cls) + '" class="' + (r.why ? 'skip' : '') + '"><span class="nm">' + esc(r.cls) + '</span><span class="st">' + (r.why ? 'Skipped \u2014 ' + r.why : 'Ready') + '</span></li>';
    }).join('');
    modal('Send all diaries', '<div>Each class\u2019s diary goes only to <b>its own</b> group. ' + ready.length + ' of ' + rows.length + ' classes are ready.</div><ul class="dy-queue">' + list + '</ul>', [
      { html: 'Cancel', fn: closeModal },
      { id: 'dy-go', cls: 'wa', html: '<i class="fab fa-whatsapp"></i> Send ' + ready.length + ' diaries', fn: async function () {
        var btn = $('dy-go'); S.busy = true; btn.disabled = true;
        var ok = 0, bad = 0;
        for (var i = 0; i < ready.length; i++) {
          var cls = ready[i].cls, li = document.querySelector('#dy-modal li[data-c="' + cssEsc(cls) + '"]');
          li.querySelector('.st').textContent = 'Sending\u2026';
          try { await postGroup(cls); markSent(cls); li.className = 'ok'; li.querySelector('.st').textContent = 'Sent'; ok++; }
          catch (e) { li.className = 'err'; li.querySelector('.st').textContent = e.message || 'Failed'; bad++; }
        }
        S.busy = false; btn.textContent = 'Done: ' + ok + ' sent' + (bad ? ', ' + bad + ' failed' : '');
        render();
      } }
    ]);
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }


  // ───────────────────────── school account sync ─────────────────────────
  // Subjects + group links are kept on the server (GET/PUT {API}/diary/classes) so they follow the school
  // to every computer. The diary text of the day stays in this browser and is only sent, never stored.
  var pulled = false, pushTimer = null;
  function setSync(t, bad) { var e = $('dy-sync'); if (e) { e.textContent = t; e.style.color = bad ? 'var(--dy-amber)' : ''; } }
  function setupPayload() {
    return { classes: S.data.order.map(function (n) {
      var c = S.data.classes[n];
      return { className: n, groupLink: linkOk(c.link) ? c.link.trim() : '',
        subjects: c.subjects.map(function (x) { return x.name.trim(); }).filter(Boolean) };
    }) };
  }
  function setupChanged() {
    if (!pulled) { setSync('Saved on this device only', true); return; }
    clearTimeout(pushTimer); setSync('Saving\u2026');
    pushTimer = setTimeout(pushSetup, 800);
  }
  async function pushSetup() {
    try {
      var r = await fetch(API + '/diary/classes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(setupPayload()) });
      var d = {}; try { d = await r.json(); } catch (e) { /* not json */ }
      if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
      setSync('Saved to school account');
    } catch (e) { setSync('Could not save to school account: ' + (e.message || 'offline'), true); }
  }
  async function pullSetup() {
    try {
      var r = await fetch(API + '/diary/classes');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var list = ((await r.json()).classes) || [];
      if (!list.length) { pulled = true; pushSetup(); return; }          // first time: store what is on this screen
      var serverNames = {};
      list.forEach(function (row) {
        var n = row.className; serverNames[n] = true;
        var c = S.data.classes[n] || (S.data.classes[n] = newClass());
        var old = c.subjects;
        c.subjects = (row.subjects || []).map(function (name) {
          return old.filter(function (o) { return o.name === name; })[0] || { id: uid(), name: name };
        });
        c.link = row.groupLink || '';
      });
      var localOnly = S.data.order.filter(function (n) { return !serverNames[n]; });
      S.data.order = list.map(function (row) { return row.className; }).concat(localOnly);
      pulled = true; save(true); render(); setSync('Saved to school account');
      if (localOnly.length) pushSetup();
    } catch (e) { setSync('Offline: saved on this device only', true); }
  }

  // ───────────────────────── events ─────────────────────────
  function clsOf(t) { var c = t.closest('.dy-card'); return c ? c.getAttribute('data-cls') : null; }
  function subjOf(cls, t) {
    var el = t.closest('.dy-subj'); if (!el) return null;
    var id = el.getAttribute('data-sid');
    return S.data.classes[cls].subjects.filter(function (s) { return s.id === id; })[0] || null;
  }

  function bind() {
    var grid = $('dy-grid');

    grid.addEventListener('input', function (e) {
      var cls = clsOf(e.target); if (!cls) return;
      var c = S.data.classes[cls];
      if (e.target.matches('textarea[data-act="text"]')) {
        var s = subjOf(cls, e.target);
        entry(cls)[s.id] = e.target.value; delete c.sent[S.date]; save(); refreshCard(cls);
      } else if (e.target.classList.contains('dy-subj-name')) {
        var s2 = subjOf(cls, e.target); s2.name = e.target.value; save(); setupChanged();
      } else if (e.target.matches('[data-act="link"]')) {
        c.link = e.target.value.trim(); save(); refreshHint(cls); refreshStats(); setupChanged();
      }
    });

    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var act = b.getAttribute('data-act'), cls = clsOf(b); if (!cls) return;
      var c = S.data.classes[cls];
      if (act === 'add-subj') {
        var s = { id: uid(), name: '' }; c.subjects.push(s); save(true); render(); setupChanged();
        var el = document.querySelector('.dy-subj[data-sid="' + s.id + '"] .dy-subj-name'); if (el) el.focus();
      } else if (act === 'del-subj') {
        var sub = subjOf(cls, b); if (!sub) return;
        var has = String((entry(cls)[sub.id]) || '').trim();
        if (has && !confirm('Remove "' + (sub.name || 'this subject') + '" and the text written in it?')) return;
        c.subjects = c.subjects.filter(function (x) { return x.id !== sub.id; }); save(true); render(); setupChanged();
      } else if (act === 'clear') {
        if (!filledCount(cls) || confirm('Clear all diary text for ' + cls + ' on ' + prettyDate(S.date) + '?')) {
          delete S.data.entries[S.date][cls]; delete c.sent[S.date]; save(true); render();
        }
      } else if (act === 'send') { sendOne(cls); }
    });

    $('dy-date').addEventListener('change', function (e) { if (e.target.value) { S.date = e.target.value; render(); } });
    $('dy-send-all').addEventListener('click', sendAll);
    $('dy-add-class').addEventListener('click', function () {
      var inp = $('dy-new-class'), n = inp.value.trim().slice(0, 40);
      if (!n) { inp.focus(); return; }
      if (S.data.classes[n]) { toast(n + ' already exists.'); return; }
      S.data.classes[n] = newClass(); S.data.order.push(n); inp.value = ''; save(true); render(); setupChanged();
    });
    $('dy-new-class').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('dy-add-class').click(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  }

  // ───────────────────────── sidebar / theme (same as other pages) ─────────────────────────
  function pageControls() {
    var root = document.documentElement;
    window.addEventListener('storage', function (e) {
      if (e.key === 'eduflow-theme') root.setAttribute('data-theme', e.newValue === 'light' ? 'light' : 'dark');
    });
    var sidebar = $('sidebar'), openBtn = $('open-sidebar'), closeBtn = $('close-sidebar');
    if (!sidebar || !openBtn || !closeBtn) return;
    var overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) { overlay = document.createElement('div'); overlay.className = 'sidebar-overlay'; document.body.appendChild(overlay); }
    function shut() { sidebar.classList.remove('active'); overlay.classList.remove('active'); }
    openBtn.addEventListener('click', function () { sidebar.classList.add('active'); overlay.classList.add('active'); });
    closeBtn.addEventListener('click', shut); overlay.addEventListener('click', shut);
    sidebar.querySelectorAll('.nav-link').forEach(function (l) { l.addEventListener('click', shut); });
  }

  function init() {
    load();
    $('dy-date').value = S.date;
    pageControls(); bind(); render(); setSync('Loading\u2026'); pullSetup();
    window.addEventListener('online', function () { if (!pulled) pullSetup(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
