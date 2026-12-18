/*! pull-refresh.js - swipe down from the top of any logged-in page to refresh it (Android app), like YouTube. */
/* ── PULL TO REFRESH (Android app, logged-in pages) ──
   Swipe down from the top of any page to reload it, like the YouTube app.
   Not active on the login page (index.html). */
(function () {
  var C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== "function" || !C.isNativePlatform()) return;
  if (/(^|\/)(index\.html)?$/.test(location.pathname)) return;   // login page
  if (window.__ptrLoaded) return;
  window.__ptrLoaded = true;

  // Pull down = refresh the data. Pages that can update themselves (window.softRefresh) do it without a reload;
  // the others reload. The spinner stays a moment so the user sees it worked.
  function refreshNow() {
    var soft = false;
    try {
      if (typeof window.softRefresh === 'function') { window.softRefresh(); soft = true; }
    } catch (e) { soft = false; }
    if (soft) { setTimeout(function () { busy = false; reset(); }, 900); }
    else location.reload();
  }

  var THRESHOLD = 70;   // how far to pull (px) before it refreshes
  var MAX_PULL = 130;
  var SIZE = 42;

  var css = document.createElement("style");
  css.textContent =
    "html,body{overscroll-behavior-y:contain;}" +
    "#ptr{position:fixed;left:50%;top:0;width:" + SIZE + "px;height:" + SIZE + "px;margin-left:-" + (SIZE / 2) + "px;" +
    "border-radius:50%;z-index:2147483000;display:flex;align-items:center;justify-content:center;" +
    "box-shadow:0 4px 14px rgba(0,0,0,.28);opacity:0;pointer-events:none;will-change:transform,opacity;}" +
    "#ptr i{display:block;width:22px;height:22px;border-radius:50%;border:3px solid #1E8F86;border-top-color:transparent;box-sizing:border-box;}" +
    "#ptr.spin i{animation:ptrSpin .7s linear infinite;}" +
    "@keyframes ptrSpin{to{transform:rotate(360deg);}}";
  document.head.appendChild(css);

  var box = document.createElement("div");
  box.id = "ptr";
  box.setAttribute("aria-hidden", "true");
  var ring = document.createElement("i");
  box.appendChild(ring);

  function mount() { if (!box.parentNode && document.body) document.body.appendChild(box); }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);

  var startY = 0, startX = 0, pull = 0, tracking = false, pulling = false, busy = false, atTop = false;

  function safeTop() {
    // sit just below the notch / status area (0 when the webview already starts below it)
    var d = document.createElement("div");
    d.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden;";
    document.body.appendChild(d);
    var h = d.offsetHeight; d.remove();
    return h || 0;
  }

  function pageIsDark() {
    var els = [document.body, document.documentElement];
    for (var i = 0; i < els.length; i++) {
      var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(els[i]).backgroundColor || "");
      if (m) {
        var p = m[1].split(",").map(parseFloat);
        if (p.length < 4 || p[3] > 0.5) return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] < 140;
      }
    }
    return false;
  }

  function scrolledUp(el) {
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.scrollTop > 0) return true;
      el = el.parentElement;
    }
    var mains = document.querySelectorAll("main, .main-content, #main-content, .content-area, .page-content");
    for (var i = 0; i < mains.length; i++) if (mains[i].scrollTop > 0) return true;
    return (window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0) > 0;
  }

  function blocked(el) {
    if (!el || !el.closest) return false;
    if (el.closest("input, textarea, select, [contenteditable='true'], .modal-overlay.open, [role='dialog'], .login-loader.open")) return true;
    return false;
  }

  function draw(y, rotateDeg, opacity, animate) {
    box.style.transition = animate ? "transform .25s ease, opacity .2s ease" : "none";
    box.style.transform = "translateY(" + y + "px) rotate(" + rotateDeg + "deg)";
    box.style.opacity = opacity;
  }

  function reset() {
    pulling = false; pull = 0;
    box.classList.remove("spin");
    draw(-SIZE, 0, 0, true);
  }

  document.addEventListener("touchstart", function (e) {
    if (busy || e.touches.length !== 1) { tracking = false; return; }
    var t = e.target;
    if (blocked(t)) { tracking = false; return; }
    atTop = !scrolledUp(t);
    tracking = atTop;
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    pull = 0; pulling = false;
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!tracking || busy) return;
    var dy = e.touches[0].clientY - startY;
    var dx = e.touches[0].clientX - startX;

    if (!pulling) {
      if (dy < 8) { if (dy < -8) tracking = false; return; }          // scrolling up / not pulling
      if (Math.abs(dx) > dy) { tracking = false; return; }            // mostly sideways (tables, sliders)
      if (scrolledUp(e.target)) { tracking = false; return; }
      pulling = true;
      mount();
      box.style.background = pageIsDark() ? "#1F2937" : "#FFFFFF";
      ring.style.borderColor = "#1E8F86"; ring.style.borderTopColor = "transparent";
    }

    if (e.cancelable) e.preventDefault();
    pull = Math.min(MAX_PULL, dy * 0.5);
    var progress = Math.min(1, pull / THRESHOLD);
    var y = safeTop() + 8 + pull * 0.7 - SIZE * (1 - progress);
    draw(y, progress * 270, progress, false);
  }, { passive: false });

  function end() {
    if (!tracking && !pulling) return;
    tracking = false;
    if (!pulling) return;
    if (pull >= THRESHOLD && !busy) {
      busy = true;
      box.classList.add("spin");
      draw(safeTop() + 8 + 30, 0, 1, true);
      setTimeout(refreshNow, 450);
    } else {
      reset();
    }
  }
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });

  draw(-SIZE, 0, 0, false);
})();
