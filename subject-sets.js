/* Class subject sets (Settings > Classes & Fees > Class subjects).
   A class with a set offers only its subjects (common + set); a class without one keeps free typing.
   To limit a subject box, give the input data-subject-class="Class 5"
   or data-subject-from="#the-class-field". */
(function () {
  const BASE = 'https://thesoftschool.com/api/settings';
  const DEFAULT = { version: 1, commonSubjects: ['English', 'Urdu', 'Mathematics', 'Islamiat', 'Pakistan Studies'], sets: [] };
  const SUGGESTED = DEFAULT.commonSubjects.concat(['General Science', 'Computer', 'Physics', 'Chemistry', 'Biology', 'Social Studies', 'Nazra Quran', 'Drawing']);
  let config = DEFAULT, classes = [];

  const norm = v => String(v || '').trim().toLowerCase();
  const url = suffix => {
    const school = window.SoftSchoolAdmin && window.SoftSchoolAdmin.getCurrentSchool && window.SoftSchoolAdmin.getCurrentSchool();
    if (!school || !school.schoolId) throw new Error('Please log in again.');
    return BASE + '/' + encodeURIComponent(school.schoolId) + suffix;
  };

  async function load() {
    try {
      const res = await fetch(url(''), { headers: { 'Content-Type': 'application/json' } });
      if (!res.ok) return;
      const row = await res.json();
      classes = row.classes || [];
      config = row.subjectSetConfig ? JSON.parse(row.subjectSetConfig) : DEFAULT;
      scan();
    } catch (e) { /* subject boxes stay as normal text boxes */ }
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
  const button = (text, onclick, primary) => el('button', { type: 'button', textContent: text, onclick, className: primary ? 'ss-btn primary' : 'ss-btn' });

  function picker(chosen) {
    const list = el('div', { className: 'ss-list' });
    const add = (name, checked) => {
      const found = [...list.querySelectorAll('input')].find(i => norm(i.value) === norm(name));
      if (found) { found.checked = found.checked || checked; return; }
      list.append(el('label', {}, el('input', { type: 'checkbox', value: name, checked }), ' ' + name));
    };
    chosen.forEach(s => add(s, true));
    SUGGESTED.forEach(s => add(s, false));
    const other = el('input', { className: 'ss-text', placeholder: 'Other subject', maxLength: 80 });
    const root = el('div', {}, list, other, ' ', button('Add subject', () => {
      if (other.value.trim()) add(other.value.trim(), true);
      other.value = '';
    }));
    root.value = () => [...list.querySelectorAll('input:checked')].map(i => i.value);
    return root;
  }

  const CSS = '.ss-dialog{width:min(640px,92vw);max-height:88vh;overflow:auto;padding:24px;border-radius:18px;' +
    'border:1px solid var(--border-hover,#ccc);background:var(--bg-secondary,#fff);color:var(--text-primary,#111);font:inherit}' +
    '.ss-dialog::backdrop{background:rgba(0,0,0,.6)}.ss-dialog h3{margin:18px 0 6px}.ss-dialog fieldset{border:1px solid var(--border-hover,#ccc);border-radius:12px;padding:12px;margin:0 0 12px}' +
    '.ss-list{display:flex;flex-wrap:wrap;gap:8px 16px;margin:8px 0 12px}.ss-text{padding:8px 12px;border-radius:10px;border:1px solid var(--border-hover,#ccc);background:var(--bg-input,#fff);color:inherit;font:inherit}' +
    '.ss-btn{padding:8px 14px;border-radius:10px;border:1px solid var(--border-hover,#ccc);background:transparent;color:inherit;font:inherit;cursor:pointer}.ss-btn.primary{background:#3b82f6;border-color:#3b82f6;color:#fff}';

  async function open() {
    await load();
    const dialog = el('dialog', { className: 'ss-dialog' });
    const status = el('p', { role: 'status' });
    const common = picker(config.commonSubjects);
    const rows = [], box = el('div', {});
    function addSet(set) {
      const name = el('input', { className: 'ss-text', value: set.name, placeholder: 'Set name', maxLength: 60 });
      const row = { id: set.id, name, subjects: picker(set.subjects) };
      const field = el('fieldset', {}, name, ' ', button('Delete set', () => { rows.splice(rows.indexOf(row), 1); field.remove(); }), row.subjects);
      rows.push(row);
      box.append(field);
    }
    config.sets.forEach(addSet);
    async function save() {
      try {
        const res = await fetch(url('/subject-sets'), {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: 1, commonSubjects: common.value(),
            sets: rows.map(r => ({ id: r.id, name: r.name.value, subjects: r.subjects.value() })) })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((data && (data.error || data.message)) || 'Could not save. Try again.');
        config = data;
        status.textContent = 'Saved. Now pick a set on each class card.';
        document.dispatchEvent(new CustomEvent('subjectsets:saved', { detail: data }));
      } catch (e) { status.textContent = e.message; }
    }
    dialog.append(el('style', { textContent: CSS }),
      el('h2', { textContent: 'Class subjects' }),
      el('h3', { textContent: 'Common subjects (added to every set)' }), common,
      el('h3', { textContent: 'Subject sets' }), box,
      button('New set', () => addSet({ id: 'set_' + Date.now().toString(36), name: 'Set ' + (rows.length + 1), subjects: [] })),
      status, button('Save sets', save, true), ' ', button('Close', () => dialog.close()));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }

  window.SubjectSets = { open, load, setOptions, subjectsFor };

  let queued = false;
  const later = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; scan(); }, 0); } };
  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
  ['change', 'click', 'input'].forEach(t => document.addEventListener(t, later, true));
  load();
})();
