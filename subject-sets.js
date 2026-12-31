/* Class subject sets. Include with <script src="subject-sets.js"></script>, then:
   SubjectSets.init({ apiBase: '', schoolId: 'SS_77_12', fetch: yourAuthFetch }); */
(function () {
  let cfg = { apiBase: '', schoolId: '', fetch: (u, o) => window.fetch(u, o) };
  const SUGGESTED = ['English', 'Urdu', 'Mathematics', 'Islamiat', 'Pakistan Studies', 'General Science',
    'Computer', 'Physics', 'Chemistry', 'Biology', 'Social Studies', 'Nazra Quran', 'Drawing'];

  async function api(path, method, body) {
    const res = await cfg.fetch(`${cfg.apiBase}/api/settings/${encodeURIComponent(cfg.schoolId)}${path}`,
      { method: method || 'GET', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error) || 'Could not save or load. Try again.');
    return data;
  }

  function el(tag, props, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  }
  const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick });

  function setOptions(select, sets, current) {
    select.replaceChildren(new Option('No set (common subjects only)', ''), ...sets.map(s => new Option(s.name, s.id)));
    select.value = current || '';
  }

  /* The "subject set" dropdown in the Add Class form. */
  async function fillSetDropdown(select, current) {
    setOptions(select, (await api('/subject-sets')).sets, current);
  }

  /* Any "subject" dropdown: call again whenever its class changes. */
  async function fillSubjectSelect(select, className, current) {
    select.replaceChildren(new Option('Select subject', ''));
    if (!className) return;
    const { subjects } = await api('/class-subjects?className=' + encodeURIComponent(className));
    subjects.forEach(s => select.add(new Option(s, s)));
    if (current && !subjects.includes(current)) select.add(new Option(current + ' (not in this class\u2019s set)', current));
    select.value = current || '';
  }

  /* One group of checkboxes plus a box for typing a new subject. */
  function picker(chosen, pool) {
    const list = el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px 14px;margin:6px 0' });
    const add = (name, checked) => {
      const found = [...list.querySelectorAll('input')].find(i => i.value.toLowerCase() === name.toLowerCase());
      if (found) { found.checked = found.checked || checked; return; }
      list.append(el('label', {}, el('input', { type: 'checkbox', value: name, checked }), ' ' + name));
    };
    chosen.forEach(s => add(s, true));
    pool.forEach(s => add(s, false));
    const input = el('input', { placeholder: 'Other subject', maxLength: 80 });
    const root = el('div', {}, list, input, ' ', button('Add subject', () => {
      if (input.value.trim()) add(input.value.trim(), true);
      input.value = '';
    }));
    root.value = () => [...list.querySelectorAll('input:checked')].map(i => i.value);
    return root;
  }

  /* The "Class subjects" window opened from Settings, next to Add Class. */
  async function open() {
    const [data, classes] = await Promise.all([api('/subject-sets'), api('/classes')]);
    const dialog = el('dialog', { style: 'width:min(640px,92vw);max-height:88vh;overflow:auto' });
    const status = el('p', { role: 'status' });
    const common = picker(data.commonSubjects, SUGGESTED);
    const rows = [];
    const setBox = el('div', {});
    function addSet(set) {
      const name = el('input', { value: set.name, placeholder: 'Set name', maxLength: 60 });
      const subjects = picker(set.subjects, SUGGESTED);
      const row = { id: set.id, name, subjects };
      const box = el('fieldset', {}, name, ' ', button('Delete set', () => {
        rows.splice(rows.indexOf(row), 1); box.remove();
      }), subjects);
      rows.push(row);
      setBox.append(box);
    }
    data.sets.forEach(addSet);

    const assign = el('div', {});
    function drawAssign(sets) {
      assign.replaceChildren(...classes.map(c => {
        const select = el('select', {});
        setOptions(select, sets, c.subjectSet);
        select.onchange = async () => {
          try {
            await api('/class-subject-set', 'PUT', { className: c.className, setId: select.value });
            c.subjectSet = select.value;
            status.textContent = 'Saved set for ' + c.className + '.';
          } catch (e) { status.textContent = e.message; select.value = c.subjectSet || ''; }
        };
        return el('p', {}, c.className + ' ', select);
      }));
    }
    drawAssign(data.sets);

    async function save() {
      try {
        const saved = await api('/subject-sets', 'PUT', {
          version: 1, commonSubjects: common.value(),
          sets: rows.map(r => ({ id: r.id, name: r.name.value, subjects: r.subjects.value() }))
        });
        classes.forEach(c => { if (!saved.sets.some(s => s.id === c.subjectSet)) c.subjectSet = ''; });
        drawAssign(saved.sets);
        status.textContent = 'Subject sets saved.';
        document.dispatchEvent(new CustomEvent('subjectsets:saved', { detail: saved }));
      } catch (e) { status.textContent = e.message; }
    }

    dialog.append(
      el('h2', { textContent: 'Class subjects' }),
      el('h3', { textContent: 'Common subjects (every class gets these)' }), common,
      el('h3', { textContent: 'Subject sets' }), setBox,
      button('New set', () => addSet({ id: 'set_' + Date.now().toString(36), name: 'Set ' + (rows.length + 1), subjects: [] })),
      ' ', button('Save sets', save),
      el('h3', { textContent: 'Set for each class' }), assign,
      status, button('Close', () => dialog.close()));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }

  window.SubjectSets = { init: o => { cfg = { ...cfg, ...o }; }, open, fillSetDropdown, fillSubjectSelect };
})();
