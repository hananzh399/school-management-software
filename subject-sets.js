/* Class subject sets (Settings > Classes & Fees > Class subjects).
   A class with a set offers only its subjects (common + set); a class without one keeps free typing.
   To limit a subject box, give the input data-subject-class="Class 5"
   or data-subject-from="#the-class-field". */
(function () {
  const BASE = 'https://thesoftschool.com/api/settings';
  const DEFAULT = { version: 1, commonSubjects: ['English', 'Urdu', 'Mathematics', 'Islamiat', 'Pakistan Studies'], sets: [] };
  const SUGGESTED = DEFAULT.commonSubjects.concat(['General Science', 'Computer', 'Physics', 'Chemistry', 'Biology', 'Social Studies', 'Nazra Quran', 'Drawing']);
  let config = DEFAULT, classes = [], loaded = false, pending = null;

  const norm = v => String(v || '').trim().toLowerCase();
  const url = suffix => {
    const school = window.SoftSchoolAdmin && window.SoftSchoolAdmin.getCurrentSchool && window.SoftSchoolAdmin.getCurrentSchool();
    if (!school || !school.schoolId) throw new Error('Please log in again.');
    return BASE + '/' + encodeURIComponent(school.schoolId) + suffix;
  };

  const school = () => window.SoftSchoolAdmin && window.SoftSchoolAdmin.getCurrentSchool && window.SoftSchoolAdmin.getCurrentSchool();
  const cacheKey = () => 'ss-subject-sets-' + ((school() || {}).schoolId || '');

  function remember() {
    try { localStorage.setItem(cacheKey(), JSON.stringify({ config, classes: classes.map(c => ({ className: c.className, subjectSet: c.subjectSet })) })); } catch (e) { /* storage full or off */ }
  }
  try {
    const kept = JSON.parse(localStorage.getItem(cacheKey()));
    if (kept && kept.config) { config = kept.config; classes = kept.classes || []; loaded = true; }
  } catch (e) { /* nothing kept yet */ }

  /* Callers that ask while a request is running share it. */
  function load() {
    if (!pending) pending = (async () => {
      try {
        const res = await fetch(url(''), { headers: { 'Content-Type': 'application/json' } });
        if (!res.ok) return false;
        const row = await res.json();
        classes = row.classes || [];
        config = row.subjectSetConfig ? JSON.parse(row.subjectSetConfig) : DEFAULT;
        loaded = true;
        remember();
        scan();
        return true;
      } catch (e) { return false; /* subject boxes stay as they are */ }
    })().finally(() => { pending = null; });
    return pending;
  }

  /* Allowed subjects for "Class 5" / "Class 5 - A" / "Class 5 (A)"; null = no set, so no limit. */
  function subjectsFor(label) {
    const tries = [label, String(label || '').replace(/\s+-\s+[^-]*$|\s*\([^)]*\)$/, '')];
    let row;
    tries.some(t => (row = classes.find(c => norm(c.className) === norm(t))));
    const set = row && config.sets.find(s => s.id === row.subjectSet);
    if (!set) return null;
    const out = new Map();
    config.commonSubjects.concat(set.subjects).forEach(s => { if (!out.has(norm(s))) out.set(norm(s), s); });
    return [...out.values()];
  }

  /* Puts a dropdown in place of each limited subject box. The box stays (hidden) and
     receives the chosen value, so the page's own code keeps reading it. */
  function upgrade(input) {
    let cls = input.getAttribute('data-subject-class');
    const from = input.getAttribute('data-subject-from');
    if (from) { const f = document.querySelector(from); cls = f ? f.value : ''; }
    const list = subjectsFor(cls);
    let select = input._subjectSelect;
    if (!list) {
      if (select) { select.remove(); input._subjectSelect = null; input.style.display = ''; }
      return;
    }
    if (from && input._cls !== undefined && input._cls !== cls && input.value && !list.some(s => norm(s) === norm(input.value))) {
      input.value = '';
    }
    input._cls = cls;
    if (!select) {
      select = input._subjectSelect = document.createElement('select');
      select.className = input.className;
      select.setAttribute('aria-label', 'Subject');
      select.onchange = () => {
        input.value = select.value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      input.after(select);
      input.style.display = 'none';
    }
    const match = list.find(s => norm(s) === norm(input.value));
    const options = [['', 'Select subject'], ...list.map(s => [s, s])];
    if (input.value && !match) options.push([input.value, input.value + ' (not in this class\u2019s set)']);
    const key = JSON.stringify(options);
    if (select._key !== key) {
      select._key = key;
      select.replaceChildren(...options.map(o => new Option(o[1], o[0])));
    }
    select.value = match || input.value;
  }

  function scan() {
    document.querySelectorAll('input[data-subject-class], input[data-subject-from]').forEach(upgrade);
  }

  function setOptions(select, current) {
    select.replaceChildren(new Option('No subject set', ''), ...config.sets.map(s => new Option(s.name, s.id)));
    select.value = config.sets.some(s => s.id === current) ? current : '';
  }

  function el(tag, props, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  }
  const button = (text, onclick, kind) => el('button', { type: 'button', textContent: text, onclick, className: 'ss-btn' + (kind ? ' ' + kind : '') });

  /* Subjects as tap-to-select chips, plus a box for a new one. */
  function picker(chosen, hide = []) {
    const list = el('div', { className: 'ss-list' });
    const add = (name, checked) => {
      const found = [...list.querySelectorAll('input')].find(i => norm(i.value) === norm(name));
      if (found) { found.checked = found.checked || checked; return; }
      list.append(el('label', { className: 'ss-chip' }, el('input', { type: 'checkbox', value: name, checked }), el('span', { textContent: name })));
    };
    chosen.forEach(s => add(s, true));
    SUGGESTED.filter(s => !hide.some(h => norm(h) === norm(s))).forEach(s => add(s, false));
    const other = el('input', { className: 'ss-text', placeholder: 'Other subject', maxLength: 80 });
    const addOther = () => { if (other.value.trim()) add(other.value.trim(), true); other.value = ''; };
    other.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addOther(); } };
    const root = el('div', {}, list, el('div', { className: 'ss-row' }, other, button('Add', addOther)));
    root.value = () => [...list.querySelectorAll('input:checked')].map(i => i.value);
    return root;
  }

  /* margin:auto is needed because the pages reset every margin to 0, which un-centres a dialog. */
  const CSS = `
.ss-dialog{position:fixed;inset:0;margin:auto;width:min(720px,calc(100vw - 24px));height:fit-content;max-height:min(86vh,calc(100vh - 24px));padding:0;overflow:hidden;border-radius:20px;border:1px solid var(--border-hover,#d5dae5);background:var(--bg-secondary,#fff);color:var(--text-primary,#111827);font:inherit;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.ss-dialog[open]{display:flex;flex-direction:column}
.ss-dialog::backdrop{background:rgba(3,7,18,.65)}
.ss-head,.ss-foot{display:flex;align-items:center;gap:12px;padding:18px 24px;flex:none}
.ss-head{justify-content:space-between;border-bottom:1px solid var(--border-hover,#d5dae5)}
.ss-head h2{font-size:1.25rem}
.ss-head p,.ss-hint,.ss-status{color:var(--text-secondary,#64748b);font-size:.85rem}
.ss-body{overflow:auto;padding:20px 24px;min-height:0}
.ss-body h3{font-size:1rem;margin:0 0 4px}
.ss-section+.ss-section{margin-top:26px}
.ss-list{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.ss-chip{position:relative;cursor:pointer}
.ss-chip input{position:absolute;opacity:0;width:1px;height:1px}
.ss-chip span{display:inline-block;padding:7px 14px;border-radius:999px;border:1px solid var(--border-hover,#d5dae5);font-size:.9rem;user-select:none}
.ss-chip input:checked+span{background:#3b82f6;border-color:#3b82f6;color:#fff}
.ss-chip input:checked+span::before{content:"\\2713  "}
.ss-chip input:focus-visible+span,.ss-btn:focus-visible,.ss-text:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}
.ss-row{display:flex;gap:8px;align-items:center}
.ss-text{flex:1;min-width:0;padding:10px 14px;border-radius:10px;border:1px solid var(--border-hover,#d5dae5);background:var(--bg-input,#fff);color:inherit;font:inherit}
.ss-card{border:1px solid var(--border-hover,#d5dae5);border-radius:14px;background:var(--bg-card,#f8fafc);padding:14px;margin-top:12px}
.ss-empty{margin-top:12px;padding:18px;text-align:center;border:1px dashed var(--border-hover,#d5dae5);border-radius:14px}
.ss-btn{padding:10px 16px;border-radius:10px;border:1px solid var(--border-hover,#d5dae5);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.ss-btn.primary{background:#3b82f6;border-color:#3b82f6;color:#fff}
.ss-btn.danger{color:#ef4444}
.ss-btn:disabled{opacity:.55;cursor:wait}
.ss-foot{border-top:1px solid var(--border-hover,#d5dae5);flex-wrap:wrap}
.ss-status{flex:1;min-width:0}`;

  function open() {
    if (document.querySelector('.ss-dialog')) return;
    const status = el('p', { className: 'ss-status', role: 'status' });
    const body = el('div', { className: 'ss-body' });
    let common, box, rows = [];

    const empty = el('p', { className: 'ss-hint ss-empty', textContent: 'No sets yet. Press New set to make your first one.' });
    function addSet(set) {
      const name = el('input', { className: 'ss-text', value: set.name, placeholder: 'Set name', maxLength: 60 });
      const row = { id: set.id, name, subjects: picker(set.subjects, config.commonSubjects) };
      const card = el('div', { className: 'ss-card' });
      card.append(el('div', { className: 'ss-row' }, name, button('Delete', () => {
        rows.splice(rows.indexOf(row), 1); card.remove(); empty.hidden = rows.length > 0;
      }, 'danger')), row.subjects);
      rows.push(row);
      box.append(card);
      empty.hidden = true;
      return card;
    }
    function draw() {
      rows = [];
      common = picker(config.commonSubjects);
      box = el('div', {});
      empty.hidden = false;
      config.sets.forEach(addSet);
      body.replaceChildren(
        el('div', { className: 'ss-section' }, el('h3', { textContent: 'Common subjects' }),
          el('p', { className: 'ss-hint', textContent: 'Added to every set.' }), common),
        el('div', { className: 'ss-section' }, el('h3', { textContent: 'Subject sets' }),
          el('p', { className: 'ss-hint', textContent: 'After saving, choose a set on each class card.' }), empty, box));
    }

    const newButton = button('New set', () => {
      const card = addSet({ id: 'set_' + Date.now().toString(36), name: 'Set ' + (rows.length + 1), subjects: [] });
      card.scrollIntoView({ block: 'nearest' });
      card.querySelector('input').select();
    });
    const saveButton = button('Save sets', async () => {
      saveButton.disabled = true;
      status.textContent = 'Saving\u2026';
      try {
        const res = await fetch(url('/subject-sets'), {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: 1, commonSubjects: common.value(),
            sets: rows.map(r => ({ id: r.id, name: r.name.value, subjects: r.subjects.value() })) })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((data && (data.error || data.message)) || 'Could not save. Try again.');
        config = data;
        remember();
        status.textContent = 'Sets saved.';
        document.dispatchEvent(new CustomEvent('subjectsets:saved', { detail: data }));
      } catch (e) { status.textContent = e.message; }
      saveButton.disabled = false;
    }, 'primary');

    const dialog = el('dialog', { className: 'ss-dialog' });
    dialog.append(el('style', { textContent: CSS }),
      el('div', { className: 'ss-head' }, el('div', {}, el('h2', { textContent: 'Class subjects' }),
        el('p', { textContent: 'Group subjects into sets for your classes.' })), button('Close', () => dialog.close())),
      body, el('div', { className: 'ss-foot' }, status, newButton, saveButton));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);

    // Open straight away with the saved copy, then take in anything newer from the server.
    const enable = on => { newButton.disabled = saveButton.disabled = !on; };
    let edited = false;
    body.addEventListener('input', () => { edited = true; });
    body.addEventListener('click', e => { if (e.target.closest('button, input')) edited = true; });
    newButton.addEventListener('click', () => { edited = true; });
    enable(loaded);
    if (loaded) draw(); else body.replaceChildren(el('p', { className: 'ss-hint', textContent: 'Loading your subjects\u2026' }));
    dialog.showModal();
    const before = JSON.stringify(config);
    load().then(ok => {
      if (!dialog.isConnected) return;
      if (ok && !edited && (!common || JSON.stringify(config) !== before)) { draw(); enable(true); }
      else if (!ok && !loaded) body.replaceChildren(el('p', { className: 'ss-hint', textContent: 'Could not load your subjects. Check the connection and open this window again.' }));
    });
  }

  window.SubjectSets = { open, load, setOptions, subjectsFor };

  let queued = false;
  const later = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; scan(); }, 0); } };
  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
  ['change', 'click', 'input'].forEach(t => document.addEventListener(t, later, true));
  load();
})();
