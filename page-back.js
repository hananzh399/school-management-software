/*!
 * page-back.js - one Back button on EVERY screen of the app (phone, tablet, desktop / Windows app).
 * Replaces phone-back.js.
 *
 * WHAT
 *   - Admin pages, teacher portal, super admin:  a Back button is built INTO the page header, first item on
 *     the left (right in right-to-left languages), same height / shape / colours as the menu button beside it,
 *     so it lines up with the title instead of floating over the page.
 *   - Parent portal: the arrow that every page already has in its top bar keeps its place, but now returns to
 *     the page the parent really came from (it used to jump to a fixed page).
 *
 * WHAT IT DOES WHEN TAPPED (one level up each time)
 *   1. an open pop-up / sub-page            -> closed through nav-back.js (SSNav.back)
 *   2. teacher portal                        -> sub-view back, otherwise the Home tab
 *   3. super admin sub-page (#hash)          -> history.back()
 *   4. otherwise                             -> the previous page (history.back()), or - when this page was
 *                                               opened directly - the dashboard of this part of the app
 *
 * WHEN IT IS HIDDEN
 *   - on the home screens (dashboard, teacher Home tab, super-admin school list, login pages)
 *   - while the screen already shows its own working Back control for a sub-view (no second arrow)
 *
 * Load it AFTER nav-back.js:   <script src="page-back.js?v=1"></script>
 *                              (parent portal pages: ../page-back.js?v=1)
 */
(function () {
  'use strict';
  if (window.__pageBack) return;
  window.__pageBack = true;

  var path = (location.pathname || '').toLowerCase();
  var file = path.split('/').pop() || '';
  var inParent = /\/parent-portal\//.test(path);
  var inTeacher = /teacher-portal/.test(path);
  var inSuper = /superadmin/.test(path);

  // login / entry screens: nothing to go back to
  if (file === '' || file === 'index.html' || file === 'parent-portal-index.html') return;

  var HOME_URL = inParent ? 'parent-portal-dashboard.html' : (inTeacher ? 'teacher-portal.html' : (inSuper ? 'superadmin.html' : 'main.html'));

  function sameOriginReferrer() {
    try {
      if (!document.referrer || history.length < 2) return false;
      var u = new URL(document.referrer);
      if (u.origin !== location.origin) return false;
      return u.pathname.toLowerCase() !== path;            // a reload / same page is not "the previous page"
    } catch (e) { return false; }
  }

  // ═════════════ PARENT PORTAL: make the existing arrow go to the previous page ═════════════
  if (inParent) {
    var PARENT_BACK = 'a[data-i18n-aria^="back"], a.cp-back, a.st-back, header a[aria-label^="Back"]';
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var a = e.target.closest && e.target.closest(PARENT_BACK);
      if (!a) return;
      var came = '';
      try { came = document.referrer ? new URL(document.referrer).pathname.toLowerCase() : ''; } catch (err) { came = ''; }
      // only step back through the parent portal itself (never out to the login page or another site)
      if (sameOriginReferrer() && /\/parent-portal\/parent-portal-(?!index)/.test(came)) {
        e.preventDefault();
        history.back();
      }
    }, false);
    return;                                                  // the parent portal already has its own header arrow
  }

  var mq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;
  function phone() { return !!(mq && mq.matches); }

  // Sub-view Back buttons that mobile-ui.css floats at the top-left on phones. There the header arrow takes
  // over (they stay on the page, invisible, and the header arrow forwards the tap to the one on top).
  var FLOATING = '.back-btn, .msc-back-btn, .cert-back-btn, .ex-back, .am-back';
  // (checked each time: on some pages mobile-ui.js is loaded after this script)
  function floatingMode() { return phone() && !!document.querySelector('script[src*="mobile-ui"]'); }

  // a sub-view's own Back control that is already on screen => we do not add a second arrow
  var BACKISH = [
    '.pv-back-btn', '.fees-back-btn', '.sa-fb-back', '.fin-back-btn', '[data-qback]', '[data-classback]',
    '[data-chatback]', '.legal-back-btn', '#btnFeedbackBack'
  ].join(',');
  var NEVER = '.pgb-btn, [data-ss-noback]';

  // where the button lives: the first of these that is on screen
  var HOSTS = ['.main-header .header-left', '.top-header .header-left', '.appbar', '.sa-topbar'];

  // ───────────── style (injected, so no page needs another stylesheet) ─────────────
  var css = [
    '.pgb-btn{display:none;flex:0 0 auto;align-items:center;justify-content:center;box-sizing:border-box;align-self:center;',
    ' width:40px;height:40px;min-width:40px;padding:0;margin:0;border-radius:12px;cursor:pointer;',
    ' border:1px solid var(--border-subtle,var(--border-color,rgba(148,163,184,.35)));',
    ' background:var(--bg-card,#1e293b);color:var(--text-primary,#f1f5f9);line-height:1;',
    ' -webkit-tap-highlight-color:transparent;transition:transform .12s,background .15s,border-color .15s}',
    '.pgb-btn.pgb-on{display:inline-flex}',
    '.pgb-btn:hover{border-color:var(--accent,#3b82f6)}',
    '.pgb-btn:active{transform:scale(.94)}',
    '.pgb-btn:focus-visible{outline:2px solid var(--accent,#3b82f6);outline-offset:2px;position:relative;z-index:1}',
    '.pgb-btn svg{width:20px;height:20px;pointer-events:none}',
    '[data-theme="light"] .pgb-btn{background:#fff;color:#1e293b}',
    'html[dir="rtl"] .pgb-btn svg,body[dir="rtl"] .pgb-btn svg{transform:scaleX(-1)}',
    // header: the name may shrink (and cut with ...) but can never be pushed over the buttons
    '.main-header .header-left,.top-header .header-left{min-width:0;align-items:center}',
    '.main-header .school-branding,.top-header .school-branding{min-width:0;flex:1 1 auto}',
    '.main-header .school-name,.top-header .school-name{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.main-header .header-right,.top-header .header-right{flex:0 0 auto}',
    '@media (max-width:768px){',
    ' .main-header .school-name,.top-header .school-name{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.2;overflow-wrap:anywhere}',
    '}',
    // the side menu is slightly see-through: give it a solid base so the school name / page text can't show through it
    '.sidebar{background:linear-gradient(var(--bg-sidebar,rgba(13,20,40,.94)),var(--bg-sidebar,rgba(13,20,40,.94))),#0d1428}',
    '[data-theme="light"] .sidebar{background:linear-gradient(var(--bg-sidebar,rgba(255,255,255,.96)),var(--bg-sidebar,rgba(255,255,255,.96))),#ffffff}',
    // not inside a header (fallback): pinned top-left
    '.pgb-btn.pgb-float{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:10px;z-index:98;margin:0;',
    ' box-shadow:0 2px 10px rgba(0,0,0,.28)}'
  ].join('');
  var st = document.createElement('style');
  st.setAttribute('data-page-back', '1');
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
  var btn = null;
  function ensureBtn() {
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pgb-btn';
    btn.setAttribute('aria-label', 'Back');
    btn.setAttribute('title', 'Back');
    btn.setAttribute('data-ss-noback', '1');
    btn.innerHTML = SVG;
    btn.addEventListener('click', goUp);
    return btn;
  }

  // ───────────── helpers ─────────────
  function shown(el) {
    if (!el || !el.getClientRects().length) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      if (n.hasAttribute('hidden')) return false;
    }
    var r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  }

  // really on screen and tappable (nothing drawn over it)
  function tappable(el) {
    if (!shown(el)) return false;
    var r = el.getBoundingClientRect();
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
    var x = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
    var y = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 1);
    var h = document.elementFromPoint(x, y);
    return !!h && (h === el || el.contains(h));
  }

  function firstTappable(sel) {
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      if (list[i].matches(NEVER)) continue;
      if (tappable(list[i])) return list[i];
    }
    return null;
  }

  function teacherTab() {
    var a = document.querySelector('.tab.active');
    return a ? a.getAttribute('data-tab') : 'home';
  }

  function atHome() {
    if (inTeacher) return teacherTab() === 'home';
    if (inSuper) return !location.hash || location.hash === '#';
    return file === 'main.html';
  }

  function findHost() {
    for (var i = 0; i < HOSTS.length; i++) {
      var list = document.querySelectorAll(HOSTS[i]);
      for (var j = 0; j < list.length; j++) if (shown(list[j])) return list[j];
    }
    return null;
  }

  // the menu button that sits in the header
  function menuIn(host) {
    var m = host && host.querySelector('.menu-toggle,.menu-toggle-btn,#open-sidebar');
    return m && shown(m) ? m : null;
  }

  // Back and menu become ONE joined control: same height, centred on the same line, one shared divider.
  // (Two separate boxes side by side is what squeezed the school name.)
  function joinWith(menu, host) {
    var r = menu.getBoundingClientRect();
    var h = Math.round(r.height);
    if (h < 28 || h > 56) h = 40;
    var rad = getComputedStyle(menu).borderTopLeftRadius || '12px';
    var rtl = getComputedStyle(host).direction === 'rtl';
    btn.style.width = btn.style.minWidth = btn.style.height = h + 'px';
    btn.style.borderRadius = rtl ? '0 ' + rad + ' ' + rad + ' 0' : rad + ' 0 0 ' + rad;
    btn.style.borderRightWidth = rtl ? '' : '0';
    btn.style.borderLeftWidth = rtl ? '0' : '';
    var gap = parseFloat(getComputedStyle(host).columnGap) || 0;     // cancel the header's own gap between them
    btn.style.margin = '0';
    btn.style[rtl ? 'marginLeft' : 'marginRight'] = (-gap) + 'px';
    if (menu.getAttribute('data-pgb-radius') == null) menu.setAttribute('data-pgb-radius', menu.style.borderRadius || '-');
    menu.style.borderRadius = rtl ? rad + ' 0 0 ' + rad : '0 ' + rad + ' ' + rad + ' 0';
    menu.style.alignSelf = 'center';
    menu.style.height = h + 'px';
    menu.style.minHeight = h + 'px';
    menu.setAttribute('data-pgb-joined', '1');
  }
  function unjoin() {
    document.querySelectorAll('[data-pgb-joined]').forEach(function (m) {
      var o = m.getAttribute('data-pgb-radius');
      m.style.borderRadius = (o && o !== '-') ? o : '';
      m.style.height = m.style.minHeight = m.style.alignSelf = '';
      m.removeAttribute('data-pgb-joined'); m.removeAttribute('data-pgb-radius');
    });
  }

  // the floating sub-view Back that is on top right now (phones with mobile-ui.js)
  function floatingTop() {
    if (!floatingMode()) return null;
    var list = document.querySelectorAll(FLOATING);
    for (var i = list.length - 1; i >= 0; i--) {
      if (!list[i].classList.contains('mu-back-hidden') && shown(list[i])) return list[i];
    }
    return null;
  }

  // ───────────── show / hide / place ─────────────
  var timer = 0;
  function sync() {
    clearTimeout(timer); timer = 0;
    if (!document.body) return;
    var b = ensureBtn();

    var want = !atHome();
    var float = floatingTop();
    if (want && !float) {
      // a sub-view's own Back or an open pop-up already covers "go back" => no second arrow
      var own = firstTappable(BACKISH);
      var popup = window.SSNav && window.SSNav.top && window.SSNav.top();
      if (own || popup) want = false;
      // on a desktop, the labelled Back that sits inside the page is the one to use
      if (want && !floatingMode() && firstTappable(FLOATING)) want = false;
    }
    if (!want) { b.classList.remove('pgb-on'); unjoin(); return; }

    var host = findHost();
    if (host) {
      var menu = inTeacher ? null : menuIn(host);
      if (menu) {
        if (b.nextSibling !== menu || b.parentNode !== menu.parentNode) menu.parentNode.insertBefore(b, menu);
      } else if (b.parentNode !== host || host.firstChild !== b) {
        host.insertBefore(b, host.firstChild);
      }
      b.classList.remove('pgb-float');
      b.classList.add('pgb-on');                 // visible first, so it can be measured
      if (menu) joinWith(menu, host);
      else {
        unjoin();
        var ref = host.querySelector('.icon-btn');
        if (ref && shown(ref)) {                 // teacher bar: same look as the profile button
          var rr = ref.getBoundingClientRect(), cs = getComputedStyle(ref);
          btn.style.width = btn.style.minWidth = btn.style.height = Math.round(rr.height) + 'px';
          btn.style.background = cs.backgroundColor; btn.style.color = cs.color;
          btn.style.borderRadius = cs.borderRadius; btn.style.border = cs.border;
          btn.style.margin = '0 10px 0 0';
        }
      }
    } else {
      if (b.parentNode !== document.body) document.body.appendChild(b);
      b.classList.add('pgb-float', 'pgb-on');
    }
  }
  function soon(ms) { if (!timer) timer = setTimeout(sync, ms == null ? 120 : ms); }

  // ───────────── go up one level ─────────────
  function goUp() {
    // 0. a sub-view of this page is open (phones): its own Back handles it
    var fl = floatingTop();
    if (fl) { fl.click(); soon(250); return; }

    // 1. an open pop-up / sub-page that nav-back.js knows about
    if (window.SSNav && window.SSNav.top && window.SSNav.top() && window.SSNav.back()) { soon(250); return; }

    // 2. teacher portal: a sub-view first, then the Home tab
    if (inTeacher) {
      var sub = firstTappable('[data-qback],[data-classback],[data-chatback]');
      if (sub) { sub.click(); soon(250); return; }
      var home = document.querySelector('.tab[data-tab="home"]');
      if (home && teacherTab() !== 'home') { home.click(); soon(250); return; }
    }

    // 3. super admin pages are hash-routed
    if (inSuper && location.hash) { history.back(); soon(250); return; }

    // 4. the page before, otherwise the dashboard of this part of the app
    if (sameOriginReferrer()) { history.back(); return; }
    location.href = HOME_URL;
  }

  // ───────────── keep it right while the screen changes ─────────────
  function start() {
    sync();
    if (window.MutationObserver) {
      new MutationObserver(function () { soon(); })
        .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    window.addEventListener('resize', function () { soon(200); });
    window.addEventListener('hashchange', function () { soon(50); });
    window.addEventListener('pageshow', function () { soon(50); });
    document.addEventListener('click', function () { soon(300); }, true);
    setTimeout(sync, 600); setTimeout(sync, 1800);           // late-rendered screens
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.SSPageBack = { sync: sync, up: goUp };
})();
