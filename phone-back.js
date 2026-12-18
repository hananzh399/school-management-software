/*!
 * phone-back.js - guarantees that EVERY screen of the app has a visible Back button on phones.
 *
 * WHY
 *   Several pages and many sub-pages (dashboard, reports, settings, super admin, teacher portal,
 *   parent portal, hidden sub-views ...) had no on-screen Back button on a phone, or had one that is
 *   hidden / covered. nav-back.js already makes the phone's own Back gesture work; this file adds the
 *   visible button so the screen can also be left with a tap.
 *
 * HOW
 *   - Phones only (max-width: 768px). Desktop / Windows app is untouched.
 *   - If the screen already shows a usable Back (or Close) control, we do NOTHING (no duplicates).
 *   - Otherwise a small round button is pinned at the upper-left, styled like the existing ones
 *     (see mobile-ui.css). Tapping it goes up ONE level:
 *       1. an open pop-up / sub-page      -> closed through nav-back.js (SSNav.back)
 *       2. teacher portal                 -> sub-view back, otherwise the Home tab
 *       3. parent portal                  -> previous page, otherwise the dashboard
 *       4. admin pages                    -> previous page, otherwise the dashboard (main.html)
 *   - It is never shown on a "home" screen (login, dashboard, teacher Home tab, parent dashboard,
 *     super-admin schools list) because there is nothing above them.
 *
 * Load it AFTER nav-back.js:   <script src="phone-back.js?v=1"></script>
 */
(function () {
  'use strict';
  if (window.__phoneBack) return;
  window.__phoneBack = true;

  var mq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;
  if (!mq) return;

  var path = (location.pathname || '').toLowerCase();
  var file = path.split('/').pop() || '';
  var inParent = /\/parent-portal\//.test(path);
  var inTeacher = /teacher-portal/.test(path);
  var inSuper = /superadmin/.test(path);

  // screens that are the very top of the app: no Back there
  if (file === '' || file === 'index.html' || file === 'sessions.html' || file === 'parent-portal-index.html') return;

  // anything that already counts as "a Back control" on this app's screens
  var BACKISH = [
    '.back-btn', '.msc-back-btn', '.cert-back-btn', '.ex-back', '.am-back', '.pv-back-btn', '.fees-back-btn',
    '.sa-fb-back', '.st-back', '.sl-back', '.cp-back', '.fin-back-btn', '.back', '.back-ic',
    '[data-qback]', '[data-classback]', '[data-chatback]', '.legal-back-btn',
    '[aria-label^="Back"]', '[aria-label="Go back"]'
  ].join(',');
  var NEVER = '.pb-btn, [data-ss-noback]';

  var HOME_URL = inParent ? 'parent-portal-dashboard.html' : (inTeacher ? 'teacher-portal.html' : (inSuper ? 'superadmin.html' : 'main.html'));

  // ───────────── style (injected, so no page needs another stylesheet) ─────────────
  var css = [
    '.pb-btn{display:none}',
    '@media (max-width:768px){',
    ' .pb-btn.pb-on{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:10px;z-index:98;',
    '  width:36px;height:36px;padding:0;margin:0;display:inline-flex;align-items:center;justify-content:center;',
    '  border-radius:50%;border:1px solid var(--border-subtle,rgba(148,163,184,.35));',
    '  background:var(--bg-card,#1e293b);color:var(--text-primary,#f1f5f9);font-size:14px;line-height:1;',
    '  box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer;-webkit-tap-highlight-color:transparent}',
    ' [data-theme="light"] .pb-btn.pb-on{background:#fff;color:#1e293b}',
    ' .pb-btn.pb-on:active{transform:scale(.92)}',
    ' .pb-btn.pb-on i{pointer-events:none}',
    // leave room at the left of the page header for the pinned button
    ' body.pb-has-back .main-header,body.pb-has-back .top-header,body.pb-has-back .app-topbar,',
    ' body.pb-has-back .appbar,body.pb-has-back .sa-topbar{padding-left:54px!important}',
    '}'
  ].join('');
  var st = document.createElement('style');
  st.setAttribute('data-phone-back', '1');
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  var btn = null;
  function ensureBtn() {
    if (btn && document.body.contains(btn)) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pb-btn';
    btn.setAttribute('aria-label', 'Back');
    btn.setAttribute('data-ss-noback', '1');
    btn.innerHTML = '<i class="fas fa-arrow-left" aria-hidden="true"></i>';
    btn.addEventListener('click', goUp);
    document.body.appendChild(btn);
    return btn;
  }

  // ───────────── helpers ─────────────
  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.display === 'none' || s.opacity === '0') return false;
      if (n === el && (s.visibility === 'hidden' || s.pointerEvents === 'none')) return false;
      if (n.hasAttribute('hidden')) return false;
    }
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
    var x = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
    var y = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 1);
    var h = document.elementFromPoint(x, y);
    return !!h && (h === el || el.contains(h));        // really tappable, nothing drawn over it
  }

  function firstVisible(sel) {
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      if (list[i].matches(NEVER)) continue;
      if (visible(list[i])) return list[i];
    }
    return null;
  }

  function teacherTab() {
    var a = document.querySelector('.tab.active');
    return a ? a.getAttribute('data-tab') : 'home';
  }

  function sameOriginReferrer() {
    try { return !!document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1; }
    catch (e) { return false; }
  }

  // ───────────── is this a home screen (nothing above it)? ─────────────
  function atHome() {
    if (inTeacher) return teacherTab() === 'home';
    if (inParent) return /parent-portal-dashboard\.html$/.test(path);
    if (inSuper) return !location.hash || location.hash === '#';
    return file === 'main.html';
  }

  // ───────────── show / hide ─────────────
  var timer = 0;
  function sync() {
    clearTimeout(timer); timer = 0;
    if (!document.body) return;
    var b = ensureBtn();
    var show = false;
    if (mq.matches && !atHome()) {
      // a Back / Close control that already works on this screen => no second button
      var already = firstVisible(BACKISH) || (window.SSNav && window.SSNav.top && window.SSNav.top());
      show = !already;
    }
    b.classList.toggle('pb-on', show);
    document.body.classList.toggle('pb-has-back', show);
  }
  function soon(ms) { if (!timer) timer = setTimeout(sync, ms == null ? 120 : ms); }

  // ───────────── go up one level ─────────────
  function goUp() {
    // 1. an open pop-up / sub-page that nav-back.js knows about
    if (window.SSNav && window.SSNav.top && window.SSNav.top() && window.SSNav.back()) { soon(250); return; }

    // 2. teacher portal: a sub-view first, then the Home tab
    if (inTeacher) {
      var sub = firstVisible('[data-qback],[data-classback],[data-chatback]');
      if (sub) { sub.click(); soon(250); return; }
      var home = document.querySelector('.tab[data-tab="home"]');
      if (home && teacherTab() !== 'home') { home.click(); soon(250); return; }
    }

    // 3. super admin pages are hash-routed
    if (inSuper && location.hash) { history.back(); soon(250); return; }

    // 4. the page before, otherwise the dashboard of this part of the app
    if (sameOriginReferrer() && !inTeacher) { history.back(); return; }
    location.href = HOME_URL;
  }

  // ───────────── keep it right while the screen changes ─────────────
  function start() {
    ensureBtn();
    sync();
    if (window.MutationObserver) {
      new MutationObserver(function () { soon(); })
        .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    window.addEventListener('resize', function () { soon(200); });
    window.addEventListener('hashchange', function () { soon(50); });
    window.addEventListener('pageshow', function () { soon(50); });
    document.addEventListener('click', function () { soon(300); }, true);
    if (mq.addEventListener) mq.addEventListener('change', function () { soon(0); });
    setTimeout(sync, 600); setTimeout(sync, 1800);   // late-rendered screens
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.SSPhoneBack = { sync: sync, up: goUp };
})();
