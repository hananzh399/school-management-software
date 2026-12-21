/*!
 * nav-back.js — makes the phone's Back button / Back gesture (Android app + mobile web) step back through
 * the app the way people expect: close the open pop-up, or go up one level (sub-page -> page -> menu),
 * and only when nothing is open leave the screen.
 *
 * WHY
 *   Almost every screen in the app is drawn inside ONE html page (pop-ups, "stages", sub-pages of sub-pages
 *   are just hidden/shown <div>s). The browser/Android history knows nothing about them, so pressing the
 *   phone's Back button threw the user out of the whole page (or closed the app) instead of closing the
 *   pop-up or going up one level.
 *
 * HOW
 *   1. We look for the Back / Close control that is REALLY on top right now (visible, and the element
 *      under its centre point is that control, so nothing covers it).
 *   2. While such a control exists we keep ONE extra history entry ("guard") above the page.
 *   3. When the user presses Back, the guard is consumed (popstate). We tap the top control for them,
 *      then put the guard back if there is still something to go back from.
 *   4. When nothing is open the guard is removed, so the next Back press behaves normally
 *      (previous page, or leave the app).
 *   The on-screen Back/Close buttons keep working exactly as before and keep the history in sync.
 *
 * Public: window.SSNav = { top(): Element|null, back(): boolean, sync() }
 */
(function () {
  'use strict';
  if (window.__ssNavBack) return;
  window.__ssNavBack = true;

  // landing page and the hash-routed sessions page manage their own history
  var path = (location.pathname || '').toLowerCase();
  if (/(^|\/)(index|sessions)\.html$/.test(path) || /\/$/.test(path)) return;

  // "go up one level" controls
  var BACK = [
    '.back-btn', '.msc-back-btn', '.cert-back-btn', '.ex-back', '.am-back', '.pv-back-btn',
    '.fees-back-btn', '.sa-fb-back', '.st-back', '.sl-back', '.cp-back', '.sheet-back'
  ].join(',');
  // "close this pop-up" controls
  var CLOSE = [
    '.close-modal-btn', '.modal-close', '.sa-modal-close', '.report-modal__close', '.afm-close-btn',
    '.cert-viewer-close', '.agreement-close-btn', '.slc-close-btn', '.profile-close-btn', '.profile-close-action',
    '.photo-lightbox-close', '.sbp-close-btn', '.fs-close', '.drawer-close', '.sl-close', '.close-btn',
    '.action-back-btn', '.chat-sheet-btn.is-cancel', '[data-close]', '[aria-label="Close"]',
    '[aria-label="Close sidebar"]'
  ].join(',');
  // things that look like close buttons but must never be pressed by Back
  var NEVER = '.toast-close, .toast .close, .legal-back-btn, .sidebar-overlay, [data-ss-noback]';

  var GUARD = '__ssGuard';
  var guardActive = false;      // we believe the current history entry is our guard
  var guardHref = '';           // the page address while our guard is on the history stack
  var ignorePop = 0;            // popstate events caused by our own history.back()
  var skipUntil = new WeakMap(); // controls that did nothing when pressed: do not press them again for a while
  var syncTimer = 0, busyUntil = 0;
  var keepScroll = null;        // where the page was when we took our own guard entry away (see dropGuard)

  // ───────────── is a control really there for the user? ─────────────
  function visible(el) {
    if (!el.getClientRects().length) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.display === 'none' || s.opacity === '0') return false;
      if (n === el && (s.visibility === 'hidden' || s.pointerEvents === 'none')) return false;
      if (n.hasAttribute('hidden')) return false;
    }
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    return !(r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight);
  }

  // true when this control is what the finger would hit at its centre (nothing is drawn over it)
  function onTop(el) {
    var r = el.getBoundingClientRect();
    var x = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
    var y = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 1);
    var h = document.elementFromPoint(x, y);
    return !!h && (h === el || el.contains(h));
  }

  // the pop-up / fixed layer an element lives in (null = the page itself)
  function fixedRoot(el) {
    for (var n = el; n && n !== document.documentElement; n = n.parentElement) {
      if (getComputedStyle(n).position === 'fixed') return n;
    }
    return null;
  }

  // On phones the back button is part of the sub-page and scrolls away with it. The sub-page is still open
  // then, so the phone's Back must still go up one level: true when this button is only scrolled out of
  // sight and nothing (pop-up, side menu) is open above its screen.
  function scrolledAway(el) {
    if (!el.getClientRects().length) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || n.hasAttribute('hidden')) return false;
    }
    var h = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    return !!h && fixedRoot(h) === fixedRoot(el);
  }

  function layerOf(el) {
    var z = 0;
    for (var n = el; n && n !== document.documentElement; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.position !== 'static') { var v = parseInt(s.zIndex, 10); if (!isNaN(v) && v > z) z = v; }
    }
    return z;
  }

  // the control Back should press now, or null when nothing is open
  function top() {
    var now = Date.now(), best = null, bestZ = -1, bestIsBack = false;
    var list = document.querySelectorAll(BACK + ',' + CLOSE);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.matches(NEVER) || el.disabled) continue;
      var until = skipUntil.get(el);
      if (until && until > now) continue;
      var isBack = el.matches(BACK);
      if (!(visible(el) && onTop(el)) && !(isBack && scrolledAway(el))) continue;
      var z = layerOf(el);
      var better = !best || z > bestZ ||
        (z === bestZ && ((isBack && !bestIsBack) ||
          (isBack === bestIsBack && (best.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))));
      if (better) { best = el; bestZ = z; bestIsBack = isBack; }
    }
    return best;
  }

  // ───────────── keep one guard entry while something is open ─────────────
  function sync() {
    clearTimeout(syncTimer); syncTimer = 0;
    var open = !!top();
    if (open && !guardActive) {
      try { history.pushState((function () { var o = {}; o[GUARD] = 1; return o; })(), ''); guardActive = true; guardHref = location.href; } catch (e) { /* ignore */ }
    } else if (!open && guardActive) {
      guardActive = false;
      if (history.state && history.state[GUARD]) dropGuard();
    }
  }

  // Taking our own guard entry away is a history step, and the browser "restores" the scroll
  // position it remembered for the entry below - which threw the page back up while the
  // person was scrolling (a Back/Close button scrolling out of view starts this). Keep the
  // page exactly where it is instead.
  function dropGuard() {
    keepScroll = { x: window.scrollX, y: window.scrollY };
    var mode = null;
    try { mode = history.scrollRestoration; history.scrollRestoration = 'manual'; } catch (e) { mode = null; }
    ignorePop++;
    try { history.back(); } catch (e) { ignorePop--; keepScroll = null; }
    setTimeout(function () { try { if (mode) history.scrollRestoration = mode; } catch (e) { /* ignore */ } }, 400);
  }
  function restoreScroll() {
    if (!keepScroll) return;
    var k = keepScroll; keepScroll = null;
    var put = function () { try { window.scrollTo({ left: k.x, top: k.y, behavior: 'instant' }); } catch (e) { window.scrollTo(k.x, k.y); } };
    put(); requestAnimationFrame(put);
  }
  function syncSoon(ms) {
    if (syncTimer) return;
    syncTimer = setTimeout(sync, ms == null ? 120 : ms);
  }

  // press the top control (what the user's finger would do)
  var fails = new WeakMap();   // how many times in a row a control was pressed and was still there afterwards
  var mutCount = 0;            // page changes seen so far (a pressed control that changes nothing is "dead")
  function back() {
    var el = top();
    if (!el) return false;
    var tag = el, m0 = mutCount;
    try { el.click(); } catch (e) { return false; }
    setTimeout(function () {
      try {
        if (document.contains(tag) && visible(tag) && onTop(tag)) {
          var n = (fails.get(tag) || 0) + 1;
          fails.set(tag, n);
          // still there AND the page did not change at all (or it happened twice): it does nothing,
          // stop pressing it for a minute so Back can leave the screen normally
          if (mutCount === m0 || n >= 2) skipUntil.set(tag, Date.now() + 60000);
        } else { fails.delete(tag); }
      } catch (e) { /* ignore */ }
      sync();
    }, 700);
    return true;
  }

  window.addEventListener('popstate', function () {
    if (ignorePop > 0) { ignorePop--; restoreScroll(); return; }
    if (!guardActive) return;                              // somebody else's navigation (e.g. #hash)
    if (history.state && history.state[GUARD]) return;     // still on the guard: not our Back
    // The user's Back keeps the same address (the guard was pushed without changing it). A different address
    // means the page itself moved (a #hash link such as opening a paper card): that is NOT a Back press, and
    // pressing the on-screen Back arrow here is what threw people out to the main page.
    if (location.href !== guardHref) { guardActive = false; syncSoon(150); return; }
    guardActive = false;                                   // the guard was just consumed by the user's Back
    if (back()) { syncSoon(150); }                         // after the control did its job, re-arm if still open
  });

  // page restored from the back/forward cache, or we landed on a leftover guard entry
  window.addEventListener('pageshow', function () {
    guardActive = !!(history.state && history.state[GUARD]);
    syncSoon(50);
  });

  function start() {
    guardActive = !!(history.state && history.state[GUARD]);
    sync();
    if (window.MutationObserver) {
      new MutationObserver(function (recs) { mutCount += recs.length; syncSoon(); })
        .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    window.addEventListener('resize', function () { syncSoon(200); });
    document.addEventListener('click', function () { syncSoon(250); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.SSNav = { top: top, back: back, sync: sync };
})();
