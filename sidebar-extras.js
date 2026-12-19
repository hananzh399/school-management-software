/* Sidebar extras (include on every admin page):
   1. Makes sure the single "Diary" link exists in the menu (Timetable lives inside the Diary page).
   2. Shows a small bouncing arrow + fade at the bottom of the menu while there is more to scroll. */
(function () {
  'use strict';

  // One menu entry: Diary. The Timetable is reached from the button at the top right of the Diary page.
  var LINKS = [{ href: 'diary.html', icon: 'fa-book-open', text: 'Diary' }];

  function ensureLinks(nav) {
    var file = (location.pathname.split('/').pop() || '').toLowerCase();
    nav.querySelectorAll('a[href="timetable.html"]').forEach(function (a) { a.remove(); });   // old separate entry
    var before = nav.querySelector('a[href="sessions.html"]') || nav.querySelector('a[href="settings.html"]');
    LINKS.forEach(function (l) {
      if (nav.querySelector('a[href="' + l.href + '"]')) return;
      var a = document.createElement('a');
      a.href = l.href; a.className = 'nav-link' + (file === l.href ? ' active' : '');
      a.innerHTML = '<i class="fas ' + l.icon + '"></i><span>' + l.text + '</span>';
      if (before) nav.insertBefore(a, before); else nav.appendChild(a);
    });
  }

  function addStyle() {
    if (document.getElementById('ssx-style')) return;
    var st = document.createElement('style'); st.id = 'ssx-style';
    st.textContent =
      '.ssx-more{position:absolute;left:0;right:0;bottom:0;height:64px;display:flex;align-items:flex-end;justify-content:center;' +
      'padding-bottom:8px;pointer-events:none;z-index:5;opacity:0;transition:opacity .2s ease;' +
      'background:linear-gradient(to top,var(--bg-sidebar,#0f1117) 22%,transparent)}' +
      '.ssx-more.on{opacity:1}' +
      '.ssx-more button{pointer-events:auto;width:30px;height:30px;border-radius:50%;border:1px solid var(--border-subtle,rgba(128,128,128,.3));' +
      'background:var(--bg-sidebar,#0f1117);color:var(--text-secondary,#9aa4b2);cursor:pointer;display:flex;align-items:center;justify-content:center;' +
      'font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.25);animation:ssx-bob 1.4s ease-in-out infinite}' +
      '.ssx-more button:hover{color:var(--text-primary,#fff)}' +
      '@keyframes ssx-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}' +
      '@media (prefers-reduced-motion:reduce){.ssx-more button{animation:none}}';
    document.head.appendChild(st);
  }

  function addHint(sidebar, nav) {
    if (sidebar.querySelector('.ssx-more')) return;
    var hint = document.createElement('div'); hint.className = 'ssx-more';
    hint.innerHTML = '<button type="button" aria-label="Scroll menu down" title="More below"><i class="fas fa-chevron-down"></i></button>';
    sidebar.appendChild(hint);
    function update() {
      var more = nav.scrollHeight - nav.clientHeight - nav.scrollTop > 6;
      hint.classList.toggle('on', more);
    }
    nav.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    if (window.ResizeObserver) { var ro = new ResizeObserver(update); ro.observe(nav); if (nav.firstElementChild) ro.observe(nav.firstElementChild); }
    if (window.MutationObserver) new MutationObserver(update).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    hint.querySelector('button').addEventListener('click', function () {
      nav.scrollBy({ top: Math.max(120, nav.clientHeight * 0.6), behavior: 'smooth' });
    });
    sidebar.addEventListener('transitionend', update);   // sidebar slides in on mobile
    setTimeout(update, 50); setTimeout(update, 600);
    update();
  }

  function init() {
    var sidebar = document.getElementById('sidebar'), nav = sidebar && sidebar.querySelector('.sidebar-nav');
    if (!sidebar || !nav) return;
    ensureLinks(nav); addStyle(); addHint(sidebar, nav);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
