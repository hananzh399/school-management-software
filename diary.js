/* Diary (+ Timetable switch).
   - One diary template; the dropdown picks the class (classes come from Settings). Subjects of each class are editable.
   - Every class must be linked to its own WhatsApp group once. The link is never shown again, only "Group linked".
   - "Send diary to group" turns the template into a picture and posts it to that class's group.
     "Share to all classes" does the same for every class, each into its own group.
   Saved on the server: subjects + group link per class (GET/PUT {API}/diary/classes).
   Kept in this browser: the diary text of the day. */
(function () {
  'use strict';

  var ORIGIN = (typeof window.SOFTSCHOOL_API_ORIGIN === 'string' && window.SOFTSCHOOL_API_ORIGIN.trim())
    ? window.SOFTSCHOOL_API_ORIGIN.trim().replace(/\/+$/, '')
    : (window.location.port === '8080' ? '' : 'https://thesoftschool.com');
  var API = window.DIARY_WA_API || (ORIGIN + '/api/whatsapp');
  var KEY = 'ss_diary_v2';
  var FALLBACK_CLASSES = ['Play Group', 'Nursery', 'Prep', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
    'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  var SAMPLE_SUBJECTS = ['English', 'Urdu', 'Mathematics', 'Science', 'Islamiat', 'Social Studies'];
  var COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#be185d', '#4f46e5'];
  var LINK_RE = /^https?:\/\/chat\.whatsapp\.com\/(?:invite\/)?[A-Za-z0-9_-]{16,32}\/?(\?.*)?$/;
  var MAX_NOTE = 400;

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
  function parseDate(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function prettyDate(s) { return parseDate(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function linkOk(l) { return LINK_RE.test(String(l || '').trim()); }

  // The server only accepts requests that carry the school login token. Other pages get it from
  // shared-data.js, which the diary page does not load — so the diary adds it itself.
  function apiToken() {
    try { return sessionStorage.getItem('softschool_api_token') || localStorage.getItem('softschool_api_token_keep') || ''; } catch (e) { return ''; }
  }
  function authFetch(url, opts) {
    opts = opts || {};
    var headers = new Headers(opts.headers || {});
    var t = apiToken();
    if (t && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + t);
    return fetch(url, Object.assign({}, opts, { headers: headers }));
  }
  var SESSION_MSG = 'Your login session has expired. Please log out and log in again, then try again.';

  function school() {
    try { if (window.SoftSchoolAdmin && window.SoftSchoolAdmin.getCurrentSchool) { var s = window.SoftSchoolAdmin.getCurrentSchool(); if (s) return s; } } catch (e) { /* ignore */ }
    try { var x = JSON.parse(localStorage.getItem('softschool_session') || 'null'); if (x && x.school) return x.school; } catch (e) { /* ignore */ }
    return {};
  }
  function schoolName() {
    var s = school(), el = document.querySelector('.school-name');
    return String(s.name || s.schoolName || (el && el.textContent) || 'School').trim();
  }
  function schoolId() { var s = school(); return s.schoolId || s.id || s.username || ''; }

  // ───────────────────────── state ─────────────────────────
  var S = { date: todayStr(), cls: '', data: null, busy: false, editLink: false };

  function newClass() {
    return { subjects: SAMPLE_SUBJECTS.map(function (n) { return { id: uid(), name: n }; }), link: '', sent: {} };
  }
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    if (!d || typeof d !== 'object') d = {};
    d.classes = d.classes || {};   // name -> { subjects:[{id,name}], link, sent:{date:ts} }
    d.entries = d.entries || {};   // date -> name -> subjectId|'_note' -> text
    d.order = Array.isArray(d.order) && d.order.length ? d.order : FALLBACK_CLASSES.slice();
    S.data = d; ensureClasses();
    S.cls = d.order.indexOf(d.last) > -1 ? d.last : d.order[0];
  }
  function ensureClasses() { S.data.order.forEach(function (n) { if (!S.data.classes[n]) S.data.classes[n] = newClass(); }); }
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
    e[S.date] = e[S.date] || {}; e[S.date][cls] = e[S.date][cls] || {};
    return e[S.date][cls];
  }
  function peek(cls) { return ((S.data.entries[S.date] || {})[cls]) || {}; }
  function C() { return S.data.classes[S.cls]; }
  function filledItems(cls) {
    var c = S.data.classes[cls], en = peek(cls);
    return c.subjects.map(function (s, i) {
      return { name: (s.name || '').trim() || 'Subject', text: String(en[s.id] || '').trim(), color: COLORS[i % COLORS.length] };
    }).filter(function (x) { return x.text; });
  }

  // ───────────────────────── page parts ─────────────────────────
  function renderSelects() {
    var opts = S.data.order.map(function (n) { return '<option value="' + esc(n) + '"' + (n === S.cls ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    $('dy-class').innerHTML = opts; $('tt-class').innerHTML = opts;
  }
  function paperHtml() {
    var c = C(), en = peek(S.cls), d = parseDate(S.date);
    var rows = c.subjects.map(function (s, i) {
      return '<div class="dy-row" data-sid="' + s.id + '" style="--ac:' + COLORS[i % COLORS.length] + '">' +
        '<div class="dy-row-top"><input class="dy-subj-name" value="' + esc(s.name) + '" maxlength="40" placeholder="Subject name" aria-label="Subject name">' +
        '<button type="button" class="dy-icon-btn" data-act="del-subj" title="Remove subject" aria-label="Remove subject"><i class="fas fa-trash-alt"></i></button></div>' +
        '<textarea data-act="text" maxlength="1200" placeholder="Today\u2019s diary for ' + esc(s.name || 'this subject') + '\u2026" aria-label="Diary text">' + esc(en[s.id] || '') + '</textarea></div>';
    }).join('');
    return '<div class="dy-ph"><div><div class="dy-ph-kick">DAILY DIARY</div><div class="dy-ph-school">' + esc(schoolName()) + '</div>' +
      '<span class="dy-ph-class">' + esc(S.cls) + '</span></div>' +
      '<div class="dy-badge"><b>' + d.getDate() + '</b><span>' + d.toLocaleDateString('en-GB', { month: 'short' }) + ' ' + d.getFullYear() + '</span><span>' +
      d.toLocaleDateString('en-GB', { weekday: 'long' }) + '</span></div></div>' +
      '<div class="dy-pb">' + rows +
      '<button type="button" class="dy-add" data-act="add-subj"><i class="fas fa-plus"></i> Add subject</button>' +
      '<div class="dy-note"><label for="dy-note">NOTE FOR PARENTS (OPTIONAL)</label><textarea id="dy-note" data-act="note" maxlength="' + MAX_NOTE + '" placeholder="e.g. Tomorrow is a half day.">' + esc(en._note || '') + '</textarea></div></div>' +
      '<div class="dy-pf"><span>Please check the diary daily and sign.</span><span>Parent\u2019s signature: ____________</span></div>';
  }
  function renderPaper() { $('dy-paper').innerHTML = paperHtml(); }

  function sideHtml() {
    var c = C(), linked = linkOk(c.link), sentAt = c.sent[S.date], n = filledItems(S.cls).length;
    var h = '<div class="dy-card"><h3><i class="fab fa-whatsapp"></i> WhatsApp group of ' + esc(S.cls) + '</h3>';
    if (linked && !S.editLink) {
      h += '<div class="dy-state ok"><i class="fas fa-check-circle"></i><div>Group linked' +
        '<small>' + (sentAt ? 'Last sent ' + new Date(sentAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Ready to send') + '</small></div></div>' +
        '<div class="dy-actions"><button type="button" class="dy-btn wa block" data-act="send"><i class="fab fa-whatsapp"></i> Send diary to group</button>' +
        '<button type="button" class="dy-btn block" data-act="preview"><i class="fas fa-image"></i> Preview picture</button></div>' +
        '<div class="dy-row-links"><button type="button" class="dy-linkbtn" data-act="change-link">Change group</button>' +
        '<button type="button" class="dy-linkbtn" data-act="unlink">Unlink</button></div>';
      if (!n) h += '<div class="dy-hint" style="margin-top:8px;text-align:center">Write at least one subject to send.</div>';
    } else {
      h += '<div class="dy-state no"><i class="fas fa-link"></i><div>' + (S.editLink ? 'Choose a new group' : 'No group linked yet') +
        '<small>Each class sends to its own group.</small></div></div>' +
        '<p>Paste the invite link of this class\u2019s WhatsApp group. It is saved for this class and not shown again.</p>' +
        '<input class="dy-link-in" id="dy-link-in" type="url" inputmode="url" autocomplete="off" placeholder="https://chat.whatsapp.com/\u2026" aria-label="WhatsApp group invite link">' +
        '<div class="dy-hint" id="dy-link-hint"></div>' +
        '<div class="dy-actions"><button type="button" class="dy-btn pri block" data-act="save-link"><i class="fas fa-link"></i> Link group</button>' +
        (S.editLink ? '<button type="button" class="dy-btn block ghost" data-act="cancel-link">Cancel</button>' : '') + '</div>' +
        '<p style="margin:10px 0 0;font-size:.76rem">The school\u2019s WhatsApp number must already be a member of the group.</p>';
    }
    h += '</div>';
    // all classes at a glance
    var linkedCount = S.data.order.filter(function (x) { return linkOk(S.data.classes[x].link); }).length;
    h += '<div class="dy-card"><h3><i class="fas fa-layer-group" style="color:var(--dy-accent)"></i> All classes</h3>' +
      '<div class="dy-count">' + linkedCount + ' of ' + S.data.order.length + ' classes linked to a group</div><div class="dy-chips">' +
      S.data.order.map(function (x) {
        var cc = S.data.classes[x], ok = linkOk(cc.link);
        return '<button type="button" class="dy-chip' + (x === S.cls ? ' on' : '') + '" data-pick="' + esc(x) + '" title="' + (ok ? 'Group linked' : 'Not linked') + '">' + esc(x) +
          '<i class="fas ' + (cc.sent[S.date] ? 'fa-check-double s' : ok ? 'fa-circle l' : 'fa-circle n') + '"></i></button>';
      }).join('') + '</div>' +
      '<div class="dy-actions" style="margin-top:12px"><button type="button" class="dy-btn wa block" data-act="send-all"><i class="fab fa-whatsapp"></i> Share to all classes</button></div></div>';
    return h;
  }
  function renderSide() { $('dy-side').innerHTML = sideHtml(); }
  function renderAll() { renderSelects(); renderPaper(); renderSide(); }

  // ───────────────────────── toast / modal ─────────────────────────
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'dy-toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3400);
  }
  function modal(title, bodyHtml, buttons, wide) {
    closeModal(true);
    var o = document.createElement('div'); o.className = 'dy-overlay'; o.id = 'dy-modal';
    o.innerHTML = '<div class="dy-modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h3>' + esc(title) +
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
  function closeModal(force) { var m = $('dy-modal'); if (m && (force === true || !S.busy)) m.remove(); }

  // ───────────────────────── the picture ─────────────────────────
  var FONT = '"Segoe UI","Inter","Noto Sans","Noto Nastaliq Urdu","Noto Naskh Arabic",Tahoma,Arial,sans-serif';
  var RTL = /[\u0590-\u08FF]/;

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  /** Splits text into lines that fit maxW (uses the font already set on ctx). Each line knows if it is right-to-left. */
  function wrap(ctx, text, maxW) {
    var out = [];
    String(text).split(/\r?\n/).forEach(function (par) {
      var rtl = RTL.test(par);
      if (!par.trim()) { out.push({ t: '', rtl: false }); return; }
      var line = '';
      par.trim().split(/\s+/).forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width <= maxW) { line = test; return; }
        if (line) { out.push({ t: line, rtl: rtl }); line = ''; }
        if (ctx.measureText(w).width > maxW) {            // one very long word: break it
          var chunk = '';
          Array.from(w).forEach(function (ch) {
            if (ctx.measureText(chunk + ch).width > maxW) { out.push({ t: chunk, rtl: rtl }); chunk = ch; } else chunk += ch;
          });
          line = chunk;
        } else line = w;
      });
      if (line) out.push({ t: line, rtl: rtl });
    });
    return out;
  }
  function put(ctx, t, x, y, rtl, rightX) {
    ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = rtl ? 'right' : 'left';
    ctx.fillText(t, rtl ? rightX : x, y);
    ctx.direction = 'ltr'; ctx.textAlign = 'left';
  }

  /** Draws (or only measures, when draw=false) the whole diary. Returns the height it needs. */
  function layout(ctx, d, fs, draw) {
    var W = 1080, PAD = 44, CW = W - PAD * 2, IN = CW - 10 - 30 - 28;
    ctx.textBaseline = 'top';
    // ---- header ----
    var nameW = W - PAD * 2 - 210;
    ctx.font = '800 46px ' + FONT;
    var nameLines = wrap(ctx, d.school.toUpperCase(), nameW).slice(0, 3);
    var hh = 40 + 22 + 14 + nameLines.length * 56 + 16 + 56 + 40;
    if (draw) {
      var g = ctx.createLinearGradient(0, 0, W, hh); g.addColorStop(0, '#0c4a45'); g.addColorStop(.55, '#17716A'); g.addColorStop(1, '#1f8f84');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, hh);
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '700 22px ' + FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '7px';
      ctx.fillText('DAILY DIARY', PAD, 40);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.fillStyle = '#fff'; ctx.font = '800 46px ' + FONT;
      nameLines.forEach(function (l, i) { put(ctx, l.t, PAD, 40 + 22 + 14 + i * 56, l.rtl, PAD + nameW); });
      ctx.font = '800 34px ' + FONT;
      var cw = Math.ceil(ctx.measureText(d.cls).width) + 56, cy = 40 + 22 + 14 + nameLines.length * 56 + 16;
      ctx.fillStyle = '#fff'; rrect(ctx, PAD, cy, cw, 56, 28); ctx.fill();
      ctx.fillStyle = '#0f5a54'; put(ctx, d.cls, PAD + 28, cy + 9, RTL.test(d.cls), PAD + cw - 28);
      // date badge
      var bx = W - PAD - 170, by = (hh - 196) / 2;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#fff'; rrect(ctx, bx, by, 170, 196, 24); ctx.fill(); ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f5a54'; ctx.font = '800 82px ' + FONT; ctx.fillText(String(d.day), bx + 85, by + 14);
      ctx.fillStyle = '#334155'; ctx.font = '800 26px ' + FONT; ctx.fillText(d.month.toUpperCase() + ' ' + d.year, bx + 85, by + 112);
      ctx.fillStyle = '#64748b'; ctx.font = '700 22px ' + FONT; ctx.fillText(d.weekday, bx + 85, by + 150);
      ctx.textAlign = 'left';
    }
    // ---- subject cards ----
    var y = hh + 34, lh = Math.round(fs * 1.5);
    d.items.forEach(function (it) {
      ctx.font = '400 ' + fs + 'px ' + FONT;
      var lines = wrap(ctx, it.text, IN);
      var h = 22 + (fs + 8) + 10 + lines.length * lh + 22;
      if (draw) {
        ctx.save(); ctx.shadowColor = 'rgba(15,23,42,.10)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#fff'; rrect(ctx, PAD, y, CW, h, 20); ctx.fill(); ctx.restore();
        ctx.save(); rrect(ctx, PAD, y, CW, h, 20); ctx.clip(); ctx.fillStyle = it.color; ctx.fillRect(PAD, y, 10, h); ctx.restore();
        ctx.fillStyle = it.color; ctx.font = '800 ' + (fs + 2) + 'px ' + FONT;
        put(ctx, it.name, PAD + 40, y + 20, RTL.test(it.name), PAD + CW - 28);
        ctx.fillStyle = '#1e293b'; ctx.font = '400 ' + fs + 'px ' + FONT;
        lines.forEach(function (l, i) { put(ctx, l.t, PAD + 40, y + 20 + fs + 18 + i * lh, l.rtl, PAD + CW - 28); });
      }
      y += h + 20;
    });
    // ---- note ----
    if (d.note) {
      ctx.font = '400 ' + fs + 'px ' + FONT;
      var nl = wrap(ctx, d.note, CW - 56), nh = 22 + 30 + 8 + nl.length * lh + 22;
      if (draw) {
        ctx.fillStyle = '#fff8e1'; rrect(ctx, PAD, y, CW, nh, 20); ctx.fill();
        ctx.strokeStyle = '#f2d675'; ctx.lineWidth = 2; rrect(ctx, PAD, y, CW, nh, 20); ctx.stroke();
        ctx.fillStyle = '#a16207'; ctx.font = '800 22px ' + FONT;
        if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
        ctx.fillText('NOTE FOR PARENTS', PAD + 28, y + 22);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.fillStyle = '#422006'; ctx.font = '400 ' + fs + 'px ' + FONT;
        nl.forEach(function (l, i) { put(ctx, l.t, PAD + 28, y + 22 + 30 + 8 + i * lh, l.rtl, PAD + CW - 28); });
      }
      y += nh + 20;
    }
    // ---- footer ----
    var fy = y + 14;
    if (draw) {
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(PAD, fy); ctx.lineTo(W - PAD, fy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#64748b'; ctx.font = '500 24px ' + FONT;
      ctx.fillText('Please check the diary daily and sign.', PAD, fy + 26);
      ctx.textAlign = 'right'; ctx.fillText('Parent\u2019s signature: ____________', W - PAD, fy + 26); ctx.textAlign = 'left';
    }
    return fy + 26 + 24 + 40;
  }

  /** Builds the picture of one class's diary. Resolves to a JPEG data URL. */
  async function buildPicture(cls) {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* ignore */ }
    var dt = parseDate(S.date), en = peek(cls);
    var d = {
      school: schoolName(), cls: cls, day: dt.getDate(), year: dt.getFullYear(),
      month: dt.toLocaleDateString('en-GB', { month: 'short' }), weekday: dt.toLocaleDateString('en-GB', { weekday: 'long' }),
      items: filledItems(cls), note: String(en._note || '').trim()
    };
    var canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 400;
    var ctx = canvas.getContext('2d');
    var sizes = [30, 28, 26, 24, 22], fs = sizes[sizes.length - 1], H = 0, i;
    for (i = 0; i < sizes.length; i++) {            // biggest letters that still keep the page reasonably short
      H = layout(ctx, d, sizes[i], false); fs = sizes[i];
      if (H <= 2100) break;
    }
    H = Math.max(1350, Math.ceil(H));
    canvas.width = 1080; canvas.height = H;          // resizing clears the canvas
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f3f6f5'; ctx.fillRect(0, 0, 1080, H);
    layout(ctx, d, fs, true);
    return canvas.toDataURL('image/jpeg', 0.9);
  }
  function captionOf(cls) { return '\uD83D\uDCD2 Diary \u2014 ' + cls + '\n\uD83D\uDCC5 ' + prettyDate(S.date); }

  // ───────────────────────── sending ─────────────────────────
  function problem(cls) {
    if (!filledItems(cls).length) return 'Nothing written';
    if (!linkOk(S.data.classes[cls].link)) return 'No group linked';
    return '';
  }
  async function postGroup(cls) {
    var pic = await buildPicture(cls);
    var res = await authFetch(API + '/send/group', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupLink: S.data.classes[cls].link.trim(), image: pic, caption: captionOf(cls), className: cls, date: S.date })
    });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not json */ }
    if (res.status === 401) throw new Error(SESSION_MSG);
    if (!res.ok) throw new Error(data.error || (res.status === 404 ? 'Group sending is not enabled on the server yet.' : 'Request failed (' + res.status + ')'));
    return data;
  }
  function markSent(cls) { S.data.classes[cls].sent[S.date] = Date.now(); save(true); }

  async function showPreview(cls, withSend) {
    if (!filledItems(cls).length) { toast('Write at least one subject first.'); return; }
    var btns = [{ html: 'Close', fn: closeModal }];
    var pic = '';
    btns.push({ html: '<i class="fas fa-download"></i> Download', cls: '', id: 'dy-dl', fn: function () {
      if (!pic) return; var a = document.createElement('a'); a.href = pic; a.download = 'diary-' + cls.replace(/[^A-Za-z0-9]+/g, '-') + '-' + S.date + '.jpg'; a.click();
    } });
    if (withSend && linkOk(S.data.classes[cls].link)) btns.push({ id: 'dy-go', cls: 'wa', html: '<i class="fab fa-whatsapp"></i> Send to group', fn: function () { doSend(cls); } });
    modal('Diary picture \u2014 ' + cls, '<div id="dy-pic-box" class="dy-hint">Preparing picture\u2026</div>', btns, true);
    try {
      pic = await buildPicture(cls);
      var box = $('dy-pic-box'); if (box) { box.className = ''; box.innerHTML = '<img class="dy-pic" alt="Diary picture" src="' + pic + '">'; }
    } catch (e) { var b2 = $('dy-pic-box'); if (b2) b2.textContent = 'Could not make the picture: ' + (e.message || e); }
  }

  async function doSend(cls) {
    var btn = $('dy-go'); S.busy = true; if (btn) { btn.disabled = true; btn.textContent = 'Sending\u2026'; }
    try { await postGroup(cls); markSent(cls); S.busy = false; closeModal(true); renderSide(); toast(cls + ' diary sent to its group.'); }
    catch (e) { S.busy = false; if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fab fa-whatsapp"></i> Try again'; } toast(e.message || 'Could not send.'); }
  }
  function sendOne(cls) {
    var p = problem(cls);
    if (p) { toast(cls + ': ' + p.toLowerCase() + '.'); return; }
    showPreview(cls, true);
  }

  function sendAll() {
    var rows = S.data.order.map(function (c) { return { cls: c, why: problem(c) }; });
    var ready = rows.filter(function (r) { return !r.why; });
    var list = rows.map(function (r) {
      return '<li data-c="' + esc(r.cls) + '" class="' + (r.why ? 'skip' : '') + '"><span class="nm">' + esc(r.cls) + '</span><span class="st">' + (r.why ? 'Skipped \u2014 ' + r.why : 'Ready') + '</span></li>';
    }).join('');
    var btns = [{ html: 'Close', fn: closeModal }];
    if (ready.length) btns.push({ id: 'dy-go', cls: 'wa', html: '<i class="fab fa-whatsapp"></i> Send ' + ready.length + (ready.length === 1 ? ' diary' : ' diaries'), fn: async function () {
      var btn = $('dy-go'); S.busy = true; btn.disabled = true;
      var ok = 0, bad = 0;
      for (var i = 0; i < ready.length; i++) {
        var cls = ready[i].cls, li = document.querySelector('#dy-modal li[data-c="' + String(cls).replace(/["\\]/g, '\\$&') + '"]');
        li.querySelector('.st').textContent = 'Sending\u2026';
        try { await postGroup(cls); markSent(cls); li.className = 'ok'; li.querySelector('.st').textContent = 'Sent'; ok++; }
        catch (e) { li.className = 'err'; li.querySelector('.st').textContent = e.message || 'Failed'; bad++; }
      }
      S.busy = false; btn.innerHTML = 'Done: ' + ok + ' sent' + (bad ? ', ' + bad + ' failed' : ''); renderSide();
    } });
    modal('Share to all classes', '<div>Each class\u2019s diary goes as a picture to <b>its own</b> group. ' +
      (ready.length ? ready.length + ' of ' + rows.length + ' classes are ready.' : 'No class is ready yet: it needs a linked group and at least one subject written.') +
      '</div><ul class="dy-queue">' + list + '</ul>', btns);
  }

  // ───────────────────────── school account sync ─────────────────────────
  var pulled = false, canPush = false, pushTimer = null;
  function setSync(t, bad) { var e = $('dy-sync'); if (e) { e.textContent = t; e.style.color = bad ? 'var(--dy-amber)' : ''; } }
  function setupPayload() {
    return { classes: S.data.order.map(function (n) {
      var c = S.data.classes[n];
      return { className: n, groupLink: linkOk(c.link) ? c.link.trim() : '',
        subjects: c.subjects.map(function (x) { return x.name.trim(); }).filter(Boolean) };
    }) };
  }
  function setupChanged() {
    if (!canPush) { setSync(pulled ? 'Saved on this device only' : 'Offline: saved on this device only', true); return; }
    clearTimeout(pushTimer); setSync('Saving\u2026');
    pushTimer = setTimeout(pushSetup, 800);
  }
  async function pushSetup() {
    try {
      var r = await authFetch(API + '/diary/classes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(setupPayload()) });
      var d = {}; try { d = await r.json(); } catch (e) { /* not json */ }
      if (r.status === 401) throw new Error(SESSION_MSG);
      if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
      setSync('Saved to school account');
    } catch (e) { setSync('Could not save to school account: ' + (e.message || 'offline'), true); }
  }
  async function fetchSettingsClasses() {
    var sid = schoolId(); if (!sid) return null;
    try {
      var r = await authFetch(ORIGIN + '/api/settings/' + encodeURIComponent(sid), { headers: { Accept: 'application/json' } });
      if (!r.ok) return null;
      var seen = {}, list = [];
      (((await r.json()) || {}).classes || []).forEach(function (c) {
        var n = c && String(c.className || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; list.push(n); }
      });
      return list.length ? list : null;
    } catch (e) { return null; }
  }
  async function fetchSetup() {
    try {
      var r = await authFetch(API + '/diary/classes');
      if (!r.ok) return null;
      return ((await r.json()).classes) || [];
    } catch (e) { return null; }
  }
  async function syncAll() {
    setSync('Loading\u2026');
    var res = await Promise.all([fetchSettingsClasses(), fetchSetup()]);
    var fromSettings = res[0], server = res[1];
    if (fromSettings) S.data.order = fromSettings;
    else if (server && server.length) S.data.order = server.map(function (r) { return r.className; });
    ensureClasses();
    if (server) {
      server.forEach(function (row) {
        var c = S.data.classes[row.className]; if (!c) return;
        var old = c.subjects;
        if ((row.subjects || []).length) c.subjects = row.subjects.map(function (name) {
          return old.filter(function (o) { return o.name === name; })[0] || { id: uid(), name: name };
        });
        c.link = row.groupLink || '';
      });
      pulled = true;
    }
    canPush = !!(server && (fromSettings || server.length));
    if (S.data.order.indexOf(S.cls) < 0) S.cls = S.data.order[0];
    S.data.last = S.cls; save(true); renderAll();
    if (!server) setSync('Offline: saved on this device only', true);
    else if (!canPush) setSync('Class list not found in Settings: saved on this device only', true);
    else {
      var names = server.map(function (r) { return r.className; }).join('\n');
      if (names !== S.data.order.join('\n')) pushSetup(); else setSync('Saved to school account');
    }
  }

  // ───────────────────────── events ─────────────────────────
  function subjOf(t) {
    var el = t.closest('.dy-row'); if (!el) return null;
    var id = el.getAttribute('data-sid');
    return C().subjects.filter(function (s) { return s.id === id; })[0] || null;
  }
  function pickClass(n) {
    if (!S.data.classes[n]) return;
    S.cls = n; S.data.last = n; S.editLink = false; save(true); renderAll();
  }
  function showView(v) {
    var tt = v === 'timetable';
    $('view-diary').hidden = tt; $('view-timetable').hidden = !tt;
    $('dy-title').innerHTML = tt ? '<i class="fas fa-table"></i> Timetable' : '<i class="fas fa-book-open"></i> Diary';
    $('dy-subtitle').textContent = tt ? 'Default timetable layout. The full timetable builder comes next.' : 'Write the class diary, then send it as a picture to that class\u2019s WhatsApp group.';
    $('dy-switch').innerHTML = tt ? '<i class="fas fa-book-open"></i> Diary' : '<i class="fas fa-table"></i> Timetable';
    document.title = tt ? 'Timetable' : 'Diary';
  }
  function bind() {
    var paper = $('dy-paper'), side = $('dy-side');

    paper.addEventListener('input', function (e) {
      var t = e.target, c = C();
      if (t.matches('textarea[data-act="text"]')) {
        var s = subjOf(t); entry(S.cls)[s.id] = t.value; delete c.sent[S.date]; save();
      } else if (t.matches('textarea[data-act="note"]')) {
        entry(S.cls)._note = t.value; delete c.sent[S.date]; save();
      } else if (t.classList.contains('dy-subj-name')) {
        var s2 = subjOf(t); s2.name = t.value; save(); setupChanged();
      }
    });
    paper.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var c = C(), act = b.getAttribute('data-act');
      if (act === 'add-subj') {
        var s = { id: uid(), name: '' }; c.subjects.push(s); save(true); renderPaper(); setupChanged();
        var el = document.querySelector('.dy-row[data-sid="' + s.id + '"] .dy-subj-name'); if (el) el.focus();
      } else if (act === 'del-subj') {
        var sub = subjOf(b); if (!sub) return;
        if (String(entry(S.cls)[sub.id] || '').trim() && !confirm('Remove "' + (sub.name || 'this subject') + '" and the text written in it?')) return;
        c.subjects = c.subjects.filter(function (x) { return x.id !== sub.id; }); save(true); renderPaper(); setupChanged();
      }
    });

    side.addEventListener('click', function (e) {
      var pick = e.target.closest('[data-pick]');
      if (pick) { pickClass(pick.getAttribute('data-pick')); return; }
      var b = e.target.closest('[data-act]'); if (!b) return;
      var act = b.getAttribute('data-act'), c = C();
      if (act === 'save-link') {
        var v = ($('dy-link-in').value || '').trim();
        if (!linkOk(v)) { $('dy-link-in').classList.add('bad'); $('dy-link-hint').className = 'dy-hint bad'; $('dy-link-hint').textContent = 'That is not a WhatsApp group invite link (https://chat.whatsapp.com/\u2026).'; return; }
        c.link = v; S.editLink = false; save(true); setupChanged(); renderSide(); toast('Group linked to ' + S.cls + '.');
      } else if (act === 'change-link') { S.editLink = true; renderSide(); var i = $('dy-link-in'); if (i) i.focus(); }
      else if (act === 'cancel-link') { S.editLink = false; renderSide(); }
      else if (act === 'unlink') {
        if (!confirm('Unlink the WhatsApp group of ' + S.cls + '? You can link another one afterwards.')) return;
        c.link = ''; save(true); setupChanged(); renderSide();
      }
      else if (act === 'send') sendOne(S.cls);
      else if (act === 'preview') showPreview(S.cls, false);
      else if (act === 'send-all') sendAll();
    });
    side.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'dy-link-in') { e.preventDefault(); side.querySelector('[data-act="save-link"]').click(); } });
    side.addEventListener('input', function (e) {
      if (e.target.id === 'dy-link-in') { e.target.classList.remove('bad'); var h = $('dy-link-hint'); if (h) { h.className = 'dy-hint'; h.textContent = ''; } }
    });

    $('dy-class').addEventListener('change', function (e) { pickClass(e.target.value); });
    $('tt-class').addEventListener('change', function (e) { pickClass(e.target.value); });
    $('dy-date').addEventListener('change', function (e) { if (e.target.value) { S.date = e.target.value; renderPaper(); renderSide(); } });
    $('dy-switch').addEventListener('click', function () { location.hash = $('view-timetable').hidden ? 'timetable' : 'diary'; });
    window.addEventListener('hashchange', function () { showView(location.hash === '#timetable' ? 'timetable' : 'diary'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    window.addEventListener('online', function () { if (!pulled) syncAll(); });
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
    pageControls(); bind(); renderAll();
    showView(location.hash === '#timetable' ? 'timetable' : 'diary');
    syncAll();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
