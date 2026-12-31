// ═══════════════════════════════════════════════
//  EduFlow Pro — Admin Settings
//  settings.js  (updated: dark mode + attendane link)
// ═══════════════════════════════════════════════

const CLASSES_KEY     = 'edu_class_configs';
const LATEFEE_KEY     = 'edu_latefee_config';
const TEACHERS_KEY    = 'edu_teacher_configs';
const NONTEACHING_KEY = 'edu_nonteaching_configs';
const VARIABLES_KEY   = 'edu_pay_variables';
const SCHOOL_INFO_KEY  = 'edu_school_info';

// ── Pending delete state ─────────────────────
let _pendingDeleteEl   = null;
let _pendingDeleteType = '';

// ── Default data ─────────────────────────────
const DEFAULT_CLASSES = [
  { name: 'Montessori', fee: 3000, fund: 2000, sections: ['A', 'B'] },
  { name: 'Nursery',    fee: 3500, fund: 2000, sections: ['A', 'B'] },
  { name: 'Prep',       fee: 4000, fund: 2000, sections: ['A', 'B'] },
  { name: 'Grade 1',    fee: 4500, fund: 2000, sections: ['A', 'B'] },
  { name: 'Grade 2',    fee: 4800, fund: 2000, sections: ['A', 'B'] },
];

const DEFAULT_LATEFEE = {
  enabled:     true,
  deadlineDay: 10,
  billingCutoffDay: 25,
  type:        'fixed',
  amount:      200,
  grace:       0,
};

// Voucher printing (Fees & Finance › Student Fees › Voucher Management).
// copies: how many labelled copies of each voucher are printed (1–4)
// pages:  how many A4 pages those copies are shared out over (1–copies)
// manage-finance.js reads the same two values when it lays out a print job.
const DEFAULT_VOUCHER_PRINT = { copies: 2, pages: 1 };
const VOUCHER_COPY_LABELS = ['Student Copy', 'School Copy', 'Bank Copy', 'Office Copy'];

function _clampVoucherPrint(copies, pages) {
  const c = Math.min(Math.max(parseInt(copies, 10) || DEFAULT_VOUCHER_PRINT.copies, 1), 4);
  const p = Math.min(Math.max(parseInt(pages, 10) || DEFAULT_VOUCHER_PRINT.pages, 1), c);
  return { copies: c, pages: p };
}

// Student details that can be printed on a voucher (all from Student Management).
// The same catalogue is kept in manage-finance.js — keep the two in step.
const VOUCHER_STUDENT_FIELD_CATALOG = {
  regNo: 'Student ID', fullName: 'Student Name', studentClass: 'Class', section: 'Section',
  classSection: 'Class & Section', rollNo: 'Roll No', guardianName: 'Guardian',
  guardianRole: 'Guardian Relation', fatherFullName: 'Father Name', guardianCnic: 'Guardian CNIC',
  fatherCnic: 'Father CNIC', phone1: 'Phone', phone2: 'Phone 2', gender: 'Gender',
  dob: 'Date of Birth', age: 'Age', studentBform: 'B-Form No', admissionDate: 'Admission Date',
  admissionClass: 'Admission Class', permanentAddress: 'Address', mailingAddress: 'Mailing Address',
  transportMode: 'Transport', transportType: 'Transport Route', siblingGroupId: 'Family Code',
  previousSchool: 'Previous School', previousClass: 'Previous Class', orphanStatus: 'Orphan Status',
  medicalIssues: 'Medical Issues',
};

/** The admission form as set up in Manage Students > Edit Admission Form:
 *  renamed built-in fields, deleted built-in fields and the school's own (custom) fields. */
function _admissionFormSetup() {
  let cfg = _serverSettings && _serverSettings.admissionFieldConfig;
  if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
  cfg = cfg && typeof cfg === 'object' ? cfg : {};
  const renamed = {};
  if (cfg.overrides && typeof cfg.overrides === 'object') {
    Object.keys(cfg.overrides).forEach(k => {
      const l = cfg.overrides[k] && String(cfg.overrides[k].label || '').trim();
      if (l) renamed[k] = l.slice(0, 40);
    });
  }
  const deleted = new Set(Array.isArray(cfg.deleted) ? cfg.deleted : []);
  const custom = (Array.isArray(cfg.custom) ? cfg.custom : [])
    .filter(f => f && /^custom_[a-z0-9_]{1,50}$/.test(f.key || '') && String(f.label || '').trim())
    .map(f => ({ key: f.key, label: String(f.label).trim().slice(0, 40), type: f.type || 'string',
                 options: (f.config && Array.isArray(f.config.options)) ? f.config.options : [] }));
  return { renamed, deleted, custom };
}

/** Everything that can be printed on a voucher: [{ key, label, custom, type, options }].
 *  Built-in Student Management fields (with the school's own names for them) first,
 *  then the custom fields from the admission form. Deleted built-ins are left out. */
function voucherFieldCatalog() {
  const setup = _admissionFormSetup();
  const builtIn = Object.keys(VOUCHER_STUDENT_FIELD_CATALOG)
    .filter(k => !setup.deleted.has(k))
    .map(k => ({ key: k, label: setup.renamed[k] || VOUCHER_STUDENT_FIELD_CATALOG[k], custom: false }));
  return builtIn.concat(setup.custom.map(f => Object.assign({ custom: true }, f)));
}

/** Display name of a field, or '' when it no longer exists (e.g. a deleted custom field). */
function voucherFieldName(key) {
  if (VOUCHER_STUDENT_FIELD_CATALOG[key]) return _admissionFormSetup().renamed[key] || VOUCHER_STUDENT_FIELD_CATALOG[key];
  const c = _admissionFormSetup().custom.find(f => f.key === key);
  return c ? c.label : '';
}
const VOUCHER_DEFAULT_STUDENT_FIELDS = ['regNo', 'fullName', 'studentClass', 'guardianName'];
const VOUCHER_MAX_STUDENT_FIELDS = 16;
// Current list (edited in place by the Student Details editor, saved by saveAll()).
let _voucherStudentFields = VOUCHER_DEFAULT_STUDENT_FIELDS.map(key => ({ key, label: VOUCHER_STUDENT_FIELD_CATALOG[key] }));

function _voucherJson(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : null; } catch (e) { return null; }
}

/** Names of copy 1-4 as typed (an empty box = the standard name). */
function currentVoucherCopyNames() {
  return VOUCHER_COPY_LABELS.map((d, i) => {
    const el = document.getElementById('voucher-copy-name-' + (i + 1));
    const v = el ? el.value.trim() : '';
    return v ? v.slice(0, 40) : d;
  });
}

/** Student details as they will be saved (an empty label = the field's own name). */
function currentVoucherStudentFields() {
  return _voucherStudentFields.map(f => ({
    key: f.key,
    label: (f.label || '').trim().slice(0, 40) || voucherFieldName(f.key),
  }));
}

/** Shares `copies` out over `pages` as evenly as possible, earlier pages first.
 *  e.g. 3 copies on 2 pages → [[copy 1, copy 2], [copy 3]]. Same rule as manage-finance.js.
 *  Each entry is { name, index } (index 0-3 = copy 1-4, which sets its label colour). */
function voucherPagePlan(copies, pages) {
  const { copies: c, pages: p } = _clampVoucherPrint(copies, pages);
  const names = currentVoucherCopyNames();
  const all = names.slice(0, c).map((name, index) => ({ name, index }));
  const plan = [];
  let i = 0;
  for (let page = 0; page < p; page++) {
    const n = Math.ceil((c - i) / (p - page));
    plan.push(all.slice(i, i + n));
    i += n;
  }
  return plan;
}

/** Chosen paper: 'a4' | 'thermal80' | 'thermal58'. */
function currentVoucherPaper() {
  const thermal = document.getElementById('voucher-paper-thermal');
  return thermal && thermal.checked ? document.getElementById('voucher-roll').value : 'a4';
}

/** Thermal prints one slip per copy, so the A4 page choices are hidden. */
function syncVoucherPaper() {
  const thermal = currentVoucherPaper() !== 'a4';
  document.getElementById('voucher-roll-item').hidden = !thermal;
  document.getElementById('voucher-pages-item').style.display = thermal ? 'none' : '';
  document.getElementById('voucher-two-bar').style.display = thermal ? 'none' : '';
}

/** Pages can never outnumber copies: grey out the impossible choices. */
function syncVoucherPagesOptions() {
  const copiesEl = document.getElementById('voucher-copies');
  const pagesEl  = document.getElementById('voucher-pages');
  if (!copiesEl || !pagesEl) return;
  const copies = parseInt(copiesEl.value, 10) || DEFAULT_VOUCHER_PRINT.copies;
  Array.from(pagesEl.options).forEach(o => { o.disabled = parseInt(o.value, 10) > copies; });
  if ((parseInt(pagesEl.value, 10) || 1) > copies) pagesEl.value = String(copies);
}

/** "Print 2 Students on 1 Page" exists only for 2 copies: with any other number it is off and locked. */
function syncTwoPerPage() {
  const el = document.getElementById('voucher-two-per-page');
  if (!el) return;
  const ok = document.getElementById('voucher-copies').value === '2';
  if (!ok) el.checked = false;
  el.disabled = !ok;
  document.getElementById('voucher-two-bar').classList.toggle('is-off', !ok);
  document.getElementById('voucher-two-need').style.display = ok ? 'none' : '';
}

function _twoPerPageOn() {
  const el = document.getElementById('voucher-two-per-page');
  return !!(el && el.checked && !el.disabled);
}

/** Preview of a class print with two students on each page. */
function _twoPerPagePreviewHTML() {
  const names = currentVoucherCopyNames().slice(0, 2);
  const word = Tp('set.vpStudent', 'Student');
  const half = (n) => '<div class="vp-two-student"><b>' + SSX.esc(word) + ' ' + n + '</b><div>' +
    names.map((c, i) => '<div class="vp-copy vp-copy--' + (i + 1) + '">' + SSX.esc(c) + '</div>').join('') + '</div></div>';
  return '<div class="vp-pages"><div class="vp-page-wrap"><div class="vp-page vp-two">' + half(1) +
      '<div class="vp-two-line"></div>' + half(2) + '</div><div class="vp-page-cap">' + SSX.esc(Tp('set.vpPage', 'Page')) + ' 1 · A4</div></div></div>' +
    '<p class="vp-note"><i class="fas fa-scissors"></i> ' + SSX.esc(Tp('set.twoNote',
      'All students, class and section printing: the line is in the middle of the paper, so a stack can be cut in one go. A voucher too long for half a page gets its own page.')) + '</p>';
}

/** Three copies on one A4 page always print side by side (landscape). Same rule as manage-finance.js. */
function _threeSideBySide(plan) { return currentVoucherPaper() === 'a4' && plan.length === 1 && plan[0].length === 3; }

/** Small picture of the A4 pages with the copies each one will hold. */
function renderVoucherLayoutPreview() {
  const box = document.getElementById('voucher-layout-preview');
  if (!box) return;
  const paper = currentVoucherPaper();
  if (paper !== 'a4') {
    const mm = paper.slice(7);
    const names = currentVoucherCopyNames().slice(0, parseInt(document.getElementById('voucher-copies').value, 10) || DEFAULT_VOUCHER_PRINT.copies);
    box.innerHTML = '<div class="vp-pages">' + names.map((c, i) =>
      '<div class="vp-page-wrap"><div class="vp-page vp-slip vp-slip--' + mm + '"><div class="vp-copy vp-copy--' + (i + 1) + '">' + SSX.esc(c) + '</div></div>' +
      '<div class="vp-page-cap">' + mm + ' mm</div></div>').join('') + '</div>' +
      '<p class="vp-note"><i class="fas fa-receipt"></i> ' + SSX.esc(Tp('set.slipNote',
        'Each copy is its own slip, so the printer can cut between them. The student photo is not printed on thermal paper; the payment QR code is.')) + '</p>';
    return;
  }
  if (_twoPerPageOn()) { box.innerHTML = _twoPerPagePreviewHTML(); return; }
  const copies = document.getElementById('voucher-copies').value;
  const pages  = document.getElementById('voucher-pages').value;
  const plan = voucherPagePlan(copies, pages);
  const pageWord = Tp('set.vpPage', 'Page');
  const three = _threeSideBySide(plan);
  box.innerHTML =
    '<div class="vp-pages">' +
      plan.map((list, i) =>
        '<div class="vp-page-wrap">' +
          '<div class="vp-page vp-n' + list.length + (three ? ' vp-three' : '') + '">' +
            list.map(c => '<div class="vp-copy vp-copy--' + (c.index + 1) + '">' + SSX.esc(c.name) + '</div>').join('') +
          '</div>' +
          '<div class="vp-page-cap">' + SSX.esc(pageWord) + ' ' + (i + 1) + ' · A4</div>' +
        '</div>'
      ).join('') +
    '</div>' +
    '<p class="vp-note"><i class="fas fa-wand-magic-sparkles"></i> ' + SSX.esc(three ? Tp('set.vpNoteThree',
      'The 3 copies print side by side on one landscape A4 page.') : Tp('set.vpNote',
      'When printing, each page picks the arrangement that keeps the voucher largest — stacked, side by side or 2 × 2, portrait or landscape.')) + '</p>';
}

function loadVoucherPrint() {
  const s = _serverSettings || {};
  const v = _clampVoucherPrint(s.voucherCopies ?? DEFAULT_VOUCHER_PRINT.copies, s.voucherPages ?? DEFAULT_VOUCHER_PRINT.pages);
  const copiesEl = document.getElementById('voucher-copies');
  const pagesEl  = document.getElementById('voucher-pages');
  if (!copiesEl || !pagesEl) return;
  copiesEl.value = String(v.copies);
  pagesEl.value  = String(v.pages);
  const two = document.getElementById('voucher-two-per-page');
  if (two) two.checked = s.voucherTwoPerPage === true;
  syncTwoPerPage();

  const paper = /^thermal(80|58)$/.test(s.voucherPaper) ? s.voucherPaper : 'a4';
  document.getElementById(paper === 'a4' ? 'voucher-paper-a4' : 'voucher-paper-thermal').checked = true;
  if (paper !== 'a4') document.getElementById('voucher-roll').value = paper;
  syncVoucherPaper();

  // Copy names: a box shows the saved name only when it differs from the standard one,
  // so the standard name stays a placeholder.
  const names = _voucherJson(s.voucherCopyNames) || [];
  VOUCHER_COPY_LABELS.forEach((d, i) => {
    const el = document.getElementById('voucher-copy-name-' + (i + 1));
    if (!el) return;
    const v = typeof names[i] === 'string' ? names[i].trim() : '';
    el.value = v && v !== d ? v : '';
  });

  // Student details.
  const fields = _voucherJson(s.voucherStudentFields);
  _voucherStudentFields = fields
    ? fields.filter(f => f && voucherFieldName(f.key))
            .map(f => ({ key: f.key, label: String(f.label || voucherFieldName(f.key)) }))
    : VOUCHER_DEFAULT_STUDENT_FIELDS.map(key => ({ key, label: VOUCHER_STUDENT_FIELD_CATALOG[key] }));

  renderVoucherSort(s.voucherSortBy || 'random');
  const cw = document.getElementById('voucher-sort-classwise');
  if (cw) cw.checked = s.voucherSortClassWise !== false;

  // Picture box: student photo unless the QR code was switched on.
  const qrImg = String(s.voucherQrImage || '');
  _voucherQrImage = VOUCHER_QR_RE.test(qrImg) ? qrImg : '';
  const picEl = document.getElementById(s.voucherQrEnabled === true ? 'voucher-pic-qr' : 'voucher-pic-photo');
  if (picEl) picEl.checked = true;
  renderVoucherQr();

  syncVoucherPagesOptions();
  syncCopyNameBoxes();
  renderVsfList();
  renderVoucherLayoutPreview();

  // Sibling payments (off unless switched on).
  const sib = document.getElementById('sibling-combined-pay');
  if (sib) sib.checked = s.siblingCombinedPay === true;
}

// ── Print order of vouchers ──
/** What vouchers can be sorted by: [{ key, label }]. Own fields only when they hold whole numbers. */
function voucherSortOptions() {
  const cat = voucherFieldCatalog();
  const builtIn = ['regNo', 'rollNo'].filter(k => cat.some(f => f.key === k))
    .map(k => ({ key: k, label: _admissionFormSetup().renamed[k]
      || (k === 'regNo' ? Tp('set.sortReg', 'Registration Number') : Tp('set.sortRoll', 'Roll Number')) }));
  return [{ key: 'random', label: Tp('set.sortRandom', 'Random (no fixed order)') }]
    .concat(builtIn, cat.filter(f => f.custom && f.type === 'number').map(f => ({ key: f.key, label: f.label })));
}

/** `key` = the option to select; one that no longer exists (deleted field) falls back to Random. */
function renderVoucherSort(key) {
  const el = document.getElementById('voucher-sort-by');
  if (!el) return;
  const options = voucherSortOptions();
  const want = key || el.value;
  el.innerHTML = options.map(o => `<option value="${SSX.esc(o.key)}">${SSX.esc(o.label)}</option>`).join('');
  el.value = options.some(o => o.key === want) ? want : 'random';
}

// ── Picture on Voucher: student photo or the school's payment QR code ──
// The image is kept when "Student Photo" is chosen, so the QR code can be switched on again
// without uploading it a second time.
const VOUCHER_QR_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const VOUCHER_QR_MAX_CHARS = 400000;   // the server's limit
let _voucherQrImage = '';

function _voucherQrOn() {
  const el = document.getElementById('voucher-pic-qr');
  return !!(el && el.checked);
}

function renderVoucherQr() {
  const panel = document.getElementById('vq-panel');
  if (!panel) return;
  panel.hidden = !_voucherQrOn();
  document.getElementById('vq-preview').innerHTML = _voucherQrImage
    ? `<img src="${_voucherQrImage}" alt="QR code"><span>Scan to Pay</span>` : '<i class="fas fa-qrcode"></i>';
  document.getElementById('vq-upload-label').textContent = _voucherQrImage
    ? Tp('set.vqChange', 'Change QR Code') : Tp('set.vqUpload', 'Upload QR Code');
  document.getElementById('vq-remove').style.display = _voucherQrImage ? '' : 'none';
  document.getElementById('vq-warn').style.display = _voucherQrImage ? 'none' : '';
}

function _voucherQrChanged() {
  renderVoucherQr();
  mainAutoSave.schedule(150);
  refreshVoucherSampleIfOpen();
}

function removeVoucherQr() {
  _voucherQrImage = '';
  _voucherQrChanged();
}

/** Uploaded picture -> small square data URI: empty border cut off (so the code prints as large as
 *  possible), a white margin put back (scanners need one), at most about 930 px. */
async function _prepareVoucherQr(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const canvas = (cw, ch) => {
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); x.imageSmoothingQuality = 'high';
      return [c, x];
    };
    const [src, sx] = canvas(w, h);
    sx.drawImage(img, 0, 0, w, h);

    // Box around everything that differs from the top-left corner's colour.
    const d = sx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 90) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) throw new Error('blank');
    // A dark or coloured background is part of the picture: only a light border is cut.
    const light = d[0] + d[1] + d[2] > 600;
    if (!light) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (Math.min(bw, bh) < 80) throw new Error('small');

    // Keep the original pixels unless the picture is very large: resizing by a little blurs
    // the small squares and can make the code unreadable.
    const big = Math.max(bw, bh), f = Math.min(1, 800 / big);
    const cw = Math.round(bw * f), ch = Math.round(bh * f), pad = Math.round(Math.max(cw, ch) * 0.08);
    const side = Math.max(cw, ch) + pad * 2;
    const [out, ox] = canvas(side, side);
    ox.drawImage(src, x0, y0, bw, bh, Math.round((side - cw) / 2), Math.round((side - ch) / 2), cw, ch);
    let data = out.toDataURL('image/png');
    if (data.length > 120000) data = out.toDataURL('image/jpeg', 0.9);
    if (data.length > VOUCHER_QR_MAX_CHARS) throw new Error('large');
    return data;
  } finally { URL.revokeObjectURL(url); }
}

document.addEventListener('DOMContentLoaded', () => {
  const file = document.getElementById('vq-file');
  if (file) file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.value = '';                       // choosing the same file again must work
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 10 * 1024 * 1024) {
      showToast(Tp('set.vqBadType', 'Choose a PNG, JPG or WebP picture up to 10 MB.'), 'error'); return;
    }
    try { _voucherQrImage = await _prepareVoucherQr(f); }
    catch (e) {
      showToast(Tp('set.vqBad', 'This picture could not be used. Upload a clear picture of the QR code.'), 'error'); return;
    }
    _voucherQrChanged();
  });
  ['voucher-pic-photo', 'voucher-pic-qr'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderVoucherQr);   // saving is done by the page's auto-save
  });
});

/** Only the name boxes for the chosen number of copies are shown. */
function syncCopyNameBoxes() {
  const copies = parseInt((document.getElementById('voucher-copies') || {}).value, 10) || DEFAULT_VOUCHER_PRINT.copies;
  document.querySelectorAll('.vc-name').forEach(el => {
    el.style.display = parseInt(el.dataset.copy, 10) <= copies ? '' : 'none';
  });
}

// ── Student details editor ─────────────────────────────────────
function renderVsfList() {
  const list = document.getElementById('vsf-list');
  const add  = document.getElementById('vsf-add');
  if (!list || !add) return;
  const n = _voucherStudentFields.length;
  list.innerHTML = n
    ? _voucherStudentFields.map((f, i) => `
      <div class="vsf-row" data-index="${i}">
        <div class="vsf-move">
          <button type="button" class="vsf-btn" data-act="up" ${i === 0 ? 'disabled' : ''} title="${SSX.esc(Tp('set.moveUp', 'Move up'))}" aria-label="${SSX.esc(Tp('set.moveUp', 'Move up'))}"><i class="fas fa-chevron-up"></i></button>
          <button type="button" class="vsf-btn" data-act="down" ${i === n - 1 ? 'disabled' : ''} title="${SSX.esc(Tp('set.moveDown', 'Move down'))}" aria-label="${SSX.esc(Tp('set.moveDown', 'Move down'))}"><i class="fas fa-chevron-down"></i></button>
        </div>
        <input type="text" class="var-input vsf-label" maxlength="40" value="${SSX.esc(f.label)}"
               placeholder="${SSX.esc(voucherFieldName(f.key))}" aria-label="${SSX.esc(Tp('set.detailLabel', 'Label printed on the voucher'))}">
        <span class="vsf-source${f.key.indexOf('custom_') === 0 ? ' is-custom' : ''}" title="${SSX.esc(f.key.indexOf('custom_') === 0 ? Tp('set.fromAdmissionForm', 'Custom field from Edit Admission Form') : Tp('set.fromStudentMgmt', 'From Student Management'))}"><i class="fas ${f.key.indexOf('custom_') === 0 ? 'fa-pen-ruler' : 'fa-user-graduate'}"></i> ${SSX.esc(voucherFieldName(f.key))}</span>
        <button type="button" class="vsf-btn vsf-remove" data-act="remove" title="${SSX.esc(Tp('set.remove', 'Remove'))}" aria-label="${SSX.esc(Tp('set.remove', 'Remove'))}"><i class="fas fa-times"></i></button>
      </div>`).join('')
    : `<div class="vsf-empty">${SSX.esc(Tp('set.vsfEmpty', 'No student details — only the fees will be printed. Add a detail below.'))}</div>`;

  const used = new Set(_voucherStudentFields.map(f => f.key));
  const full = n >= VOUCHER_MAX_STUDENT_FIELDS;
  add.innerHTML =
    `<option value="">${SSX.esc(full ? Tp('set.vsfFull', 'Maximum details reached') : Tp('set.addDetail', '+ Add a student detail…'))}</option>` +
    (() => {
      const avail = voucherFieldCatalog().filter(f => !used.has(f.key));
      const opt = f => `<option value="${SSX.esc(f.key)}">${SSX.esc(f.label)}</option>`;
      const builtIn = avail.filter(f => !f.custom), custom = avail.filter(f => f.custom);
      return (builtIn.length ? `<optgroup label="${SSX.esc(Tp('set.grpStudentMgmt', 'Student Management'))}">${builtIn.map(opt).join('')}</optgroup>` : '')
           + (custom.length ? `<optgroup label="${SSX.esc(Tp('set.grpCustomFields', 'Custom fields (Edit Admission Form)'))}">${custom.map(opt).join('')}</optgroup>` : '');
    })();
  add.disabled = full;
}

function _vsfChanged() {
  renderVsfList();
  mainAutoSave.schedule(150);   // auto-save
  refreshVoucherSampleIfOpen();
}

function vsfResetDefaults() {
  _voucherStudentFields = VOUCHER_DEFAULT_STUDENT_FIELDS.map(key => ({ key, label: voucherFieldName(key) || VOUCHER_STUDENT_FIELD_CATALOG[key] }));
  _vsfChanged();
}

document.addEventListener('DOMContentLoaded', () => {
  const list = document.getElementById('vsf-list');
  const add  = document.getElementById('vsf-add');
  if (list) {
    // Typing a label: keep the list in step (the auto-save on the tab picks it up).
    list.addEventListener('input', (e) => {
      if (!e.target.classList.contains('vsf-label')) return;
      const i = parseInt(e.target.closest('.vsf-row').dataset.index, 10);
      if (_voucherStudentFields[i]) _voucherStudentFields[i].label = e.target.value;
      refreshVoucherSampleIfOpen();
    });
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('.vsf-btn');
      if (!btn || btn.disabled) return;
      const i = parseInt(btn.closest('.vsf-row').dataset.index, 10);
      const arr = _voucherStudentFields;
      if (btn.dataset.act === 'remove') arr.splice(i, 1);
      else if (btn.dataset.act === 'up' && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      else if (btn.dataset.act === 'down' && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
      _vsfChanged();
    });
  }
  if (add) add.addEventListener('change', () => {
    const key = add.value;
    if (!key || !voucherFieldName(key) || _voucherStudentFields.length >= VOUCHER_MAX_STUDENT_FIELDS) return;
    _voucherStudentFields.push({ key, label: voucherFieldName(key) });
    _vsfChanged();
  });
  // Copy names: refresh the page preview and the sample as they are typed.
  document.querySelectorAll('.vc-name input').forEach(el => el.addEventListener('input', () => {
    renderVoucherLayoutPreview();
    refreshVoucherSampleIfOpen();
  }));
  // Anything else on the Voucher Management page (copies, pages, cutoff…) refreshes the sample.
  const vm = document.getElementById('fin-sub-vouchers');
  if (vm) vm.addEventListener('change', refreshVoucherSampleIfOpen);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('vsample-modal')?.classList.contains('active')) closeVoucherSample();
  });
});

// ── Sample voucher ──────────────────────────────────────────────
// Invented student and fees, laid out like a printed voucher, so the admin can see the
// copy names, the student details and the page split before printing anything.
const VOUCHER_SAMPLE_STUDENT = {
  regNo: 'STU-2027-014', fullName: 'Ali Raza', studentClass: 'Class 1', section: 'A', rollNo: '14',
  guardianName: 'Muhammad Raza', guardianRole: 'Father', fatherFullName: 'Muhammad Raza',
  guardianCnic: '35202-1234567-1', fatherCnic: '35202-1234567-1', phone1: '0300-1234567', phone2: '0321-7654321',
  gender: 'Male', dob: '2019-03-14', age: '7', studentBform: '35202-7654321-3', admissionDate: '2024-04-01',
  admissionClass: 'Prep', permanentAddress: 'House 12, Street 4, Model Town', mailingAddress: 'House 12, Street 4, Model Town',
  transportMode: 'School Van', transportType: 'Route 4', siblingGroupId: '003',
  previousSchool: 'City Grammar School', previousClass: 'Nursery', orphanStatus: 'Not Orphan', medicalIssues: 'None',
};

function _sampleFieldValue(key) {
  if (key.indexOf('custom_') === 0) {
    const f = _admissionFormSetup().custom.find(x => x.key === key) || {};
    switch (f.type) {
      case 'boolean':  return 'Yes';
      case 'date':     return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      case 'number':   return '12';
      case 'decimal':  return '12.5';
      case 'phone':    return '0300-1234567';
      case 'email':    return 'parent@example.com';
      case 'dropdown': return f.options && f.options.length ? String(f.options[0]) : 'Option 1';
      case 'char':     return 'A';
      default:         return 'Sample ' + (f.label || 'text');
    }
  }
  const st = VOUCHER_SAMPLE_STUDENT;
  if (key === 'classSection') return st.studentClass + ' - ' + st.section;
  if (key === 'dob' || key === 'admissionDate') {
    return new Date(st[key]).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return st[key] || '-';
}

/** The invented fees, dates and school used by both sample vouchers. */
function _sampleVoucherData() {
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const deadline = Math.min(Math.max(parseInt(document.getElementById('latefee-deadline-day').value, 10) || 10, 1), 28);
  const due = new Date(month.getFullYear(), month.getMonth(), deadline);
  const fmt = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const monthStr = month.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const fees = [['Monthly Tuition Fee', 4500], ['Transport Fee', 1500]];
  const total = fees.reduce((a, f) => a + f[1], 0);
  const lateOn = document.getElementById('latefee-enabled').checked;
  const amt = parseFloat(document.getElementById('latefee-amount').value) || 0;
  const fine = !lateOn ? 0 : (document.getElementById('latefee-type').value === 'percent' ? Math.round(total * amt / 100) : amt);
  const rs = (n) => 'Rs. ' + n.toLocaleString();
  const schoolName = ((_serverSettings && _serverSettings.schoolName) || 'Your School Name').trim();
  const challan = 'CH-014-' + month.getFullYear() + String(month.getMonth() + 1).padStart(2, '0');
  return { month, due, fmt, monthStr, fees, total, fine, rs, schoolName, challan };
}

/** One thermal slip, laid out like pvDressSlip() / .pv-thermal in Manage Finance. */
function _sampleSlipHTML(name) {
  const { due, fmt, monthStr, fees, total, fine, rs, schoolName, challan } = _sampleVoucherData();
  const row = (a, b) => `<div><span>${SSX.esc(a)}</span><strong>${SSX.esc(b)}</strong></div>`;
  const s = _serverSettings || {};
  const contact = [s.schoolAddress, s.schoolPhone && 'Ph: ' + s.schoolPhone].filter(v => String(v || '').trim());
  return `
    <div class="ts-copy">
      <div class="ts-head"><i class="fas fa-school"></i><div class="ts-school">${SSX.esc(schoolName)}</div>
        ${contact.map(v => `<div>${SSX.esc(v)}</div>`).join('')}
        <div class="ts-title">FEE VOUCHER</div><div class="ts-tag">${SSX.esc(name)}</div></div>
      <div class="ts-rows">${row('Challan No.', challan)}${row('Issue Date', monthStr)}${row('Due Date', fmt(due))}</div>
      <div class="ts-rows">${currentVoucherStudentFields().map(f => row(f.label, _sampleFieldValue(f.key))).join('')}</div>
      <div class="ts-fees"><div><span>Description</span><span>Amount</span></div>
        ${fees.map(f => `<div><span>${f[0]}</span><i></i><span>${rs(f[1])}</span></div>`).join('')}</div>
      <div class="ts-total">NET PAYABLE<b>${rs(total)}</b><small>on or before ${fmt(due)}</small></div>
      ${fine ? `<div class="ts-fees-late"><strong>Payable After Due Date: ${rs(total + fine)}</strong></div>` : ''}
      ${_voucherQrOn() && _voucherQrImage ? `<div class="ts-qr"><img src="${_voucherQrImage}" alt="QR code">Scan to Pay</div>` : ''}
      <div class="ts-foot">Please clear dues by the due date to avoid late fees.<div class="ts-sign">Principal / Accounts</div></div>
    </div>`;
}

function _sampleVoucherCopyHTML(name, index) {
  const { due, fmt, monthStr, fees, total, fine, rs, schoolName, challan } = _sampleVoucherData();
  const grid = currentVoucherStudentFields().map(f =>
    `<div><span>${SSX.esc(f.label)}</span><strong>${SSX.esc(_sampleFieldValue(f.key))}</strong></div>`).join('');
  return `
    <div class="sv-copy">
      <div class="sv-tag sv-tag--${index + 1}">${SSX.esc(name)}</div>
      <div class="sv-top"><div class="sv-top-main">
      <div class="sv-head">
        <div class="sv-logo"><i class="fas fa-school"></i></div>
        <div class="sv-school">${SSX.esc(schoolName)}</div>
      </div>
      <div class="sv-meta">
        <div><span>Challan No.</span><strong>${challan}</strong></div>
        <div><span>Issue Date</span><strong>${monthStr}</strong></div>
        <div><span>Due Date</span><strong>${fmt(due)}</strong></div>
      </div>
      </div>${_voucherQrOn() && _voucherQrImage
        ? `<div class="sv-qr"><img src="${_voucherQrImage}" alt="QR code"><span>Scan to Pay</span></div>`
        : '<div class="sv-photo"><i class="fas fa-user"></i></div>'}</div>
      <div class="sv-divider"></div>
      ${grid ? `<div class="sv-grid">${grid}</div>` : ''}
      <table class="sv-fees">
        <thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead>
        <tbody>${fees.map(f => `<tr><td>${f[0]}</td><td>${monthStr}</td><td>${rs(f[1])}</td></tr>`).join('')}</tbody>
        <tfoot>
          <tr class="sv-total"><td colspan="2">NET PAYABLE (on or before ${fmt(due)})</td><td>${rs(total)}</td></tr>
          ${fine ? `<tr class="sv-late"><td colspan="2">Payable After Due Date</td><td>${rs(total + fine)}</td></tr>` : ''}
        </tfoot>
      </table>
      <div class="sv-foot">
        <span>Please clear dues by the due date to avoid late fees.</span>
        <span class="sv-sign">Principal / Accounts</span>
      </div>
    </div>`;
}

function renderVoucherSample() {
  const body = document.getElementById('vsample-body');
  if (!body) return;
  const plan = voucherPagePlan(document.getElementById('voucher-copies').value, document.getElementById('voucher-pages').value);
  const pageWord = Tp('set.vpPage', 'Page');
  const paper = currentVoucherPaper();
  if (paper !== 'a4') {
    body.innerHTML = plan.flat().map(c => `
      <div class="sv-page sv-slip sv-slip--${paper.slice(7)}">
        <div class="sv-page-cap">${paper.slice(7)} mm</div>
        ${_sampleSlipHTML(c.name)}
      </div>`).join('');
    return;
  }
  body.innerHTML = plan.map((list, i) => `
    <div class="sv-page${_threeSideBySide(plan) ? ' sv-three' : ''}">
      <div class="sv-page-cap">${SSX.esc(pageWord)} ${i + 1} · A4</div>
      ${list.map(c => _sampleVoucherCopyHTML(c.name, c.index)).join('')}
    </div>`).join('');
}

function openVoucherSample() {
  renderVoucherSample();
  document.getElementById('vsample-modal').classList.add('active');
}
function closeVoucherSample() {
  document.getElementById('vsample-modal').classList.remove('active');
}
function refreshVoucherSampleIfOpen() {
  const m = document.getElementById('vsample-modal');
  if (m && m.classList.contains('active')) renderVoucherSample();
}

document.addEventListener('DOMContentLoaded', () => {
  const copiesEl = document.getElementById('voucher-copies');
  const pagesEl  = document.getElementById('voucher-pages');
  if (copiesEl) copiesEl.addEventListener('change', () => { syncVoucherPagesOptions(); syncTwoPerPage(); syncCopyNameBoxes(); renderVoucherLayoutPreview(); });
  const twoEl = document.getElementById('voucher-two-per-page');
  if (twoEl) twoEl.addEventListener('change', renderVoucherLayoutPreview);
  if (pagesEl)  pagesEl.addEventListener('change', renderVoucherLayoutPreview);
  ['voucher-paper-a4', 'voucher-paper-thermal', 'voucher-roll'].forEach(id => {
    const el = document.getElementById(id);     // saving is done by the page's auto-save
    if (el) el.addEventListener('change', () => { syncVoucherPaper(); renderVoucherLayoutPreview(); });
  });
});

// ── Receipt Printing: paper of the fee receipt and the salary slip ─────────────
// The previews are the real templates (slip-templates.js) filled with invented details.
const RECEIPT_KINDS = { student: 'fee', staff: 'salary' };
let _receiptPaperTouched = false;

/** 'a4' | 'thermal80' | 'thermal58' */
function currentReceiptPaper(kind) {
  return document.getElementById('rcpt-' + kind + '-thermal').checked ? document.getElementById('rcpt-' + kind + '-roll').value : 'a4';
}

function loadReceiptPapers() {
  const s = _serverSettings || {};
  const valid = (p) => /^(a4|thermal80|thermal58)$/.test(p || '');
  Object.keys(RECEIPT_KINDS).forEach(kind => {
    const own = kind === 'student' ? s.receiptPaperStudent : s.receiptPaperStaff;
    const paper = valid(own) ? own : (valid(s.voucherPaper) ? s.voucherPaper : 'a4');   // not chosen yet: as the vouchers
    document.getElementById('rcpt-' + kind + (paper === 'a4' ? '-a4' : '-thermal')).checked = true;
    if (paper !== 'a4') document.getElementById('rcpt-' + kind + '-roll').value = paper;
  });
  renderReceiptPreviews();
}

function toggleReceiptPreview(button) {
  const box = document.getElementById(button.getAttribute('aria-controls'));
  box.hidden = !box.hidden;
  button.setAttribute('aria-expanded', String(!box.hidden));
  button.querySelector('span').textContent = box.hidden ? 'View preview' : 'Hide preview';
  if (!box.hidden) renderReceiptPreviews();          // sized now that it is on screen
}

function renderReceiptPreviews() {
  const s = _serverSettings || {};
  const adm = window.SoftSchoolAdmin && window.SoftSchoolAdmin.getCurrentSchool ? window.SoftSchoolAdmin.getCurrentSchool() || {} : {};
  const school = { name: adm.name || s.schoolName || 'Your School Name', logo: adm.logo || '' };
  const contact = [s.schoolAddress, s.schoolPhone && 'Ph: ' + s.schoolPhone].filter(v => String(v || '').trim());
  Object.keys(RECEIPT_KINDS).forEach(kind => {
    const paper = currentReceiptPaper(kind), box = document.getElementById('rcpt-' + kind + '-preview');
    document.getElementById('rcpt-' + kind + '-roll-item').hidden = paper === 'a4';
    const slip = SlipTemplates.html(RECEIPT_KINDS[kind], SlipTemplates.sample(RECEIPT_KINDS[kind], school, contact), paper);
    box.innerHTML = '<div class="rcpt-paper' + (paper === 'a4' ? ' rcpt-paper--a4' : '') + '">' + slip + '</div>';
    if (!box.clientWidth) return;                          // page not open yet: drawn again when it opens
    const sheet = box.firstElementChild;                   // real size, shrunk to fit
    sheet.style.zoom = Math.min(paper === 'a4' ? 0.8 : 1, (box.clientWidth - 32) / sheet.offsetWidth);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  // Printers of this computer (direct-print.js): one switch, shown on both pages, and a choice for each kind of paper.
  ['dp-switch-receipts', 'dp-switch-vouchers'].forEach(id => DirectPrint.mountSwitch(document.getElementById(id)));
  ['voucher', 'feeReceipt', 'salarySlip'].forEach(kind => DirectPrint.mountPicker(document.getElementById('dp-box-' + kind), kind));

  const page = document.getElementById('fin-sub-receipts');
  if (page) page.addEventListener('change', () => { _receiptPaperTouched = true; renderReceiptPreviews(); });   // saved by the page's auto-save
  window.addEventListener('resize', () => { if (page && page.classList.contains('active')) renderReceiptPreviews(); });
});

const DEFAULT_TEACHERS = [
  { name: 'Ayesha Siddiqui', subject: 'Mathematics',   salary: 28000, penaltyType: 'percent', penaltyValue: 3.5, bonus: 1500 },
  { name: 'Tariq Mehmood',   subject: 'English',       salary: 26000, penaltyType: 'percent', penaltyValue: 3,   bonus: 1000 },
  { name: 'Sana Fatima',     subject: 'Science',       salary: 27000, penaltyType: 'fixed',   penaltyValue: 500, bonus: 1200 },
];

const DEFAULT_NONTEACHING = [
  { name: 'Imran Khan',   subject: 'Accountant',     salary: 22000, penaltyType: 'percent', penaltyValue: 3, bonus: 800 },
  { name: 'Rabia Aslam',  subject: 'Receptionist',   salary: 18000, penaltyType: 'fixed',   penaltyValue: 400, bonus: 700 },
  { name: 'Abdul Rehman', subject: 'Security Guard',  salary: 16000, penaltyType: 'fixed',   penaltyValue: 350, bonus: 500 },
];

const DEFAULT_VARIABLES = {
  penaltyType:    'percent',
  penaltyValue:   3,
  bonus:          1000,
};

// School / contact details, used anywhere the school's identity is printed
// (certificates, ID cards, student lists, fee vouchers, reports).
const DEFAULT_SCHOOL_INFO = {
  name:      '',
  address:   '',
  phone:     '',
  phoneAlt:  '',
  email:     '',
  website:   '',
  principal: '',
  regNo:     '',
};

const CLASS_ICONS  = ['fa-chalkboard','fa-book','fa-pencil-alt','fa-star','fa-medal','fa-award','fa-graduation-cap','fa-bookmark'];
const CLASS_COLORS = ['#1a9e6e','#3b82f6','#8b5cf6','#f59e0b','#ef4444','#06b6d4'];

// ═══════════════════════════════════════════════
//  BACKEND API  (SchoolSettingsController)
// ═══════════════════════════════════════════════
// Same-origin relative path — works when this page is served by the same
// Spring Boot app / behind the same reverse proxy as the API. Point this
// at an absolute URL (e.g. 'https://softschool-production.up.railway.app/api/settings') if the
// frontend and backend are hosted separately.
const SETTINGS_API_BASE = 'https://thesoftschool.com/api/settings';

// Last-known settings row fetched from the backend (the single source of truth).
let _serverSettings = null;

/**
 * Every settings route is now scoped to a school: /api/settings/{schoolId}...
 * (see SchoolSettingsController). Pull the logged-in school's schoolId from
 * the session that access-control.js sets up at login — it embeds the full
 * backend School record, so `.schoolId` (e.g. "SS_77_12") is always there
 * by the time this page runs (access-control.js redirects to index.html
 * first if nobody's logged in).
 */
function _getSchoolId() {
  if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === 'function') {
    const school = window.SoftSchoolAdmin.getCurrentSchool();
    if (school && school.schoolId) return school.schoolId;
  }
  // Fallback: read the session straight out of localStorage in case
  // SoftSchoolAdmin isn't available for some reason.
  try {
    const session = JSON.parse(localStorage.getItem('softschool_session'));
    if (session && session.schoolId) return session.schoolId;
  } catch (e) { /* ignore */ }
  return null;
}

/** Builds /api/settings/{schoolId}[suffix], throwing early with a clear
 *  message instead of letting a bad URL silently 404 against the API. */
function _settingsUrl(suffix = '') {
  const schoolId = _getSchoolId();
  if (!schoolId) {
    throw new Error('No logged-in school found — please log in again before changing settings.');
  }
  return `${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}${suffix}`;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${options.method || 'GET'} ${url} failed (${res.status}) ${body}`);
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : null;
}

const apiGetSettings   = ()        => apiRequest(_settingsUrl());
const apiSaveAll       = (payload) => apiRequest(_settingsUrl(), { method: 'PUT', body: JSON.stringify(payload) });
const apiSaveTiming    = (payload) => apiRequest(_settingsUrl('/timing'), { method: 'PUT', body: JSON.stringify(payload) });
const apiResetSettings = ()        => apiRequest(_settingsUrl('/reset'), { method: 'POST' });

// ═══════════════════════════════════════════════
//  PORTAL LANGUAGE  (English / Urdu)
// ═══════════════════════════════════════════════
// WHERE THE CHOICE IS SAVED — the page does not decide this, and does not need to:
// it always sends the same request, and local-api.js (loaded on this page) decides
// where it lands based on the school's mode:
//
//   online  -> straight to the server            (PUT /api/settings/{schoolId}/language)
//   offline -> the phone's SQLite database       (local-api.js answers the request itself)
//   hybrid  -> the phone's database AND queued for upload when internet returns
//
// On top of that, admin-i18n.js keeps a copy in localStorage. That copy is only there
// so the correct language is painted on the FIRST frame of every page, before the
// settings row has been fetched. The settings row stays the source of truth: when it
// arrives and disagrees with the local copy, the saved value wins (see adoptFromSettings).

/** PUT the language on its own, so changing it can never overwrite another setting
 *  that the admin is still editing in a different tab of this page. */
const apiSaveLanguage = (lang) =>
  apiRequest(_settingsUrl('/language'), { method: 'PUT', body: JSON.stringify({ language: lang }) });

/**
 * Saves the language.
 *
 * Falls back to a whole-row PUT if the dedicated /language route answers 404 or 405,
 * so the portal keeps working on a server where the new endpoint has not been
 * deployed yet (the frontend and the backend are released separately).
 */
/** Did the row that came back actually carry the language we just sent?
 *
 *  A server whose settings table has no `language` column answers 200 to the
 *  save and then quietly drops the value - nothing fails, but nothing is
 *  stored either, and the portal reverts to English on the next device. The
 *  only way to know is to look at what the server echoed back.
 *
 *  true  = the row confirms it
 *  false = the row clearly disagrees
 *  null  = nothing to judge (no body, or not JSON) - so do not cry wolf
 */
function _confirmsLanguage(row, lang) {
  if (!row || typeof row !== 'object') return null;
  if (!('language' in row)) return false;          // the column is not there at all
  if (row.language == null || row.language === '') return false;
  return String(row.language).toLowerCase() === lang;
}

async function _persistLanguage(lang) {
  try {
    const saved = await apiSaveLanguage(lang);
    if (saved && typeof saved === 'object') _serverSettings = saved;
    return _confirmsLanguage(saved, lang);
  } catch (err) {
    const notDeployed = /\((404|405)\)/.test(String(err && err.message));
    if (!notDeployed) throw err;

    console.warn('[Settings] /language route not available, falling back to a full settings PUT.');
    // Merge onto the row we already hold so the fallback cannot blank anything out.
    const base = _serverSettings && typeof _serverSettings === 'object' ? _serverSettings : {};
    const payload = Object.assign({}, base, { language: lang });
    delete payload.id;
    delete payload.schoolId;
    delete payload.teacherPasswordHash;   // never echo a hash back to the server
    const saved = await apiSaveAll(payload);
    if (saved && typeof saved === 'object') _serverSettings = saved;
    return _confirmsLanguage(saved, lang);
  }
}

/** The wording under the cards: tells the admin whether this choice follows them
 *  to another device, which depends entirely on the school's mode. */
function _languageStorageNoteKey() {
  const M = window.SoftSchoolMode;
  const mode = M && typeof M.get === 'function' ? M.get() : 'online';
  if (mode === 'offline') return 'set.langNoteOffline';
  if (mode === 'hybrid')  return 'set.langNoteHybrid';
  return 'set.langNoteOnline';
}

function _paintLanguageCard(lang) {
  // data-state on the card drives every animation of the premium switch (see settings.css)
  const box = document.getElementById('lang-premium');
  if (box) box.setAttribute('data-state', lang === 'ur' ? 'ur' : 'en');
  document.querySelectorAll('#lang-choice-grid .lp-opt').forEach(opt => {
    const input = opt.querySelector('input[type="radio"]');
    const on = !!input && input.value === lang;
    if (input) input.checked = on;
    opt.classList.toggle('is-active', on);
  });

  const note = document.getElementById('lang-storage-note');
  const text = document.getElementById('lang-storage-note-text');
  if (note && text && window.AdminI18n) {
    text.textContent = window.AdminI18n.t(_languageStorageNoteKey());
    note.hidden = false;
  }
}

/**
 * Switches the portal language.
 *
 * The screen flips FIRST and the save happens behind it. That order is deliberate:
 * the whole point of the setting is visible immediately, and the local copy written by
 * AdminI18n.setLang() already makes the choice survive a reload. If the server cannot
 * be reached we say so plainly rather than yanking the layout back to English, which
 * would look like a bug to the person who just tapped the button.
 */
async function changePortalLanguage(lang) {
  const I = window.AdminI18n;
  if (!I) return;

  const next = lang === 'ur' ? 'ur' : 'en';
  if (next === I.getLang()) return;              // already there: nothing to save

  const grid = document.getElementById('lang-choice-grid');
  if (grid) grid.classList.add('is-busy');       // a second tap cannot queue a conflicting save

  I.setLang(next);                               // re-render + mirror the layout, right now
  _paintLanguageCard(next);
  _retranslateDynamicUi();

  const label = next === 'ur' ? 'اردو' : 'English';
  const mode  = window.SoftSchoolMode && window.SoftSchoolMode.get ? window.SoftSchoolMode.get() : 'online';

  try {
    const stored = await _persistLanguage(next);
    if (stored === false) {
      // The request succeeded but the value did not stick. Saying "saved" here
      // would be a lie the admin only finds out about on another device.
      console.warn('[Settings] The server accepted the language but did not store it. ' +
                   'The school_settings table most likely has no `language` column yet.');
      showToast(I.t('set.langNotStored'), 'warning');
    } else {
      showToast(I.t(mode === 'hybrid' ? 'set.langSavedLocal' : 'set.langSaved', { lang: label }), 'success');
    }
  } catch (err) {
    console.error('[Settings] Could not save the language:', err);
    // The choice is still live on this device (localStorage), so don't undo it.
    showToast(I.t('set.langFailed'), 'error');
  } finally {
    if (grid) grid.classList.remove('is-busy');
  }
}

/** Labels that this page builds in JavaScript have to be rebuilt after a language
 *  change, because AdminI18n.apply() can only retranslate markup it can see. */
function _retranslateDynamicUi() {
  try { if (typeof initDate === 'function') initDate(); } catch (e) { /* ignore */ }
  try { if (typeof loadClasses === 'function') loadClasses(); } catch (e) { /* ignore */ }
  try { if (typeof renderAttendanceTiming === 'function') renderAttendanceTiming(); } catch (e) { /* ignore */ }
  try { if (typeof syncLateFeePrefix === 'function') syncLateFeePrefix(); } catch (e) { /* ignore */ }
  try { if (typeof updateLateFeePreview === 'function') updateLateFeePreview(); } catch (e) { /* ignore */ }
  try { renderVoucherSort(); } catch (e) { /* ignore */ }
  try { renderVoucherQr(); } catch (e) { /* ignore */ }
  try { if (typeof retranslatePortals === 'function') retranslatePortals(); } catch (e) { /* ignore */ }
  try { if (typeof renderWebsite === 'function' && _webLoaded) renderWebsite(); } catch (e) { /* ignore */ }
}

/** Wires the two cards up. Called once, from DOMContentLoaded. */
function initLanguageCard() {
  const I = window.AdminI18n;
  if (!I) return;

  // The saved setting wins over the fast local copy: another device may have
  // changed it since this phone last looked.
  const saved = _serverSettings && _serverSettings.language;
  if (saved) I.adoptFromSettings(saved);

  _paintLanguageCard(I.getLang());

  document.querySelectorAll('#lang-choice-grid input[type="radio"]').forEach(input => {
    input.addEventListener('change', () => { if (input.checked) changePortalLanguage(input.value); });
  });

  // Keep the cards honest if some other part of the app switches language.
  window.addEventListener('softschool:lang-changed', (e) => {
    _paintLanguageCard((e.detail && e.detail.lang) || I.getLang());
  });
}


// ── Shape converters: backend (SchoolSettings.ClassFee) <-> frontend (name/sections[]) ──
function _classesApiToLocal(apiClasses) {
  return (Array.isArray(apiClasses) ? apiClasses : []).map(c => ({
    name:     c.className || '',
    fee:      c.fee  != null ? c.fee  : 0,
    fund:     c.fund != null ? c.fund : 0,
    sections: (c.sections || '').split(',').map(s => s.trim()).filter(Boolean),
    subjectSet: c.subjectSet || '',
  }));
}

function _classesLocalToApi(localClasses) {
  return (localClasses || []).map(c => ({
    className: c.name,
    fee:       c.fee,
    fund:      c.fund,
    sections:  (c.sections || []).join(','),
    subjectSet: c.subjectSet || '',
  }));
}

/**
 * Caches a SchoolSettings row from the backend into the in-memory
 * _serverSettings object. The backend is the sole source of truth;
 * no localStorage writes are made.
 */
function _mirrorServerSettingsToLocalStorage(s) {
  // Data is already stored in _serverSettings by loadSettingsFromServer().
  // This function is kept for compatibility but no longer writes to localStorage.
}

/** Fetches the settings row from the backend and caches it locally. */
async function loadSettingsFromServer() {
  try {
    const s = await apiGetSettings();
    _serverSettings = s;
    _mirrorServerSettingsToLocalStorage(s);
    return s;
  } catch (err) {
    console.warn('[Settings] Could not load settings from the server, falling back to local cache.', err);
    showToast('Could not reach the server — showing locally cached settings.', 'error');
    return null;
  }
}

// ═══════════════════════════════════════════════
//  TEXT
// ═══════════════════════════════════════════════
// Strings this file builds in JavaScript cannot carry a data-i18n attribute, so
// they go through here: Urdu when admin-i18n.js is loaded and knows the key,
// and the English that was always there otherwise.
//   Ti() - text that goes on screen  (adds the bidi isolate)
//   Tp() - a title, aria-label or value used for comparison (plain)
function Ti(key, fallback, vars) {
  const I = window.AdminI18n;
  return (I && I.has && I.has(key)) ? I.ti(key, vars) : fallback;
}
function Tp(key, fallback, vars) {
  const I = window.AdminI18n;
  return (I && I.has && I.has(key)) ? I.t(key, vars) : fallback;
}

// ═══════════════════════════════════════════════
//  DARK MODE
// ═══════════════════════════════════════════════
function _currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/**
 * Switches the theme. When the browser supports View Transitions the new theme
 * is revealed as a circle that grows out of the control that was clicked;
 * otherwise (or with "reduce motion") the colours simply cross-fade.
 */
function applyTheme(next, srcEl) {
  const html = document.documentElement;
  if (next !== 'light' && next !== 'dark') return;
  if (_currentTheme() === next) { paintThemeCard(); return; }

  const commit = () => {
    html.setAttribute('data-theme', next);
    try { localStorage.setItem('eduflow-theme', next); } catch (e) {}
    paintThemeCard();
  };

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) {
    html.classList.add('theme-fade');
    commit();
    setTimeout(() => html.classList.remove('theme-fade'), 600);
    return;
  }

  let x = window.innerWidth / 2, y = window.innerHeight / 2;
  const el = srcEl && srcEl.getBoundingClientRect ? srcEl : null;
  if (el) {
    const r = el.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  html.classList.add('theme-vt');
  const t = document.startViewTransition(commit);
  t.ready.then(() => {
    html.animate(
      { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
      { duration: 850, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  t.finished.finally(() => html.classList.remove('theme-vt'));
}

// Appearance tab: keep the premium switch in step with the real theme.
function paintThemeCard() {
  const dark = _currentTheme() === 'dark';
  const box = document.getElementById('theme-premium');
  const sw  = document.getElementById('pt-switch');
  if (box) box.setAttribute('data-state', dark ? 'dark' : 'light');
  if (sw)  sw.setAttribute('aria-checked', dark ? 'true' : 'false');
  const title = document.getElementById('pt-title');
  const desc  = document.getElementById('pt-desc');
  if (title) title.textContent = dark ? Tp('set.themeNameDark', 'Dark mode') : Tp('set.themeNameLight', 'Light mode');
  if (desc)  desc.textContent  = dark ? Tp('set.themeDarkDesc', 'Dim background, easier on the eyes.')
                                      : Tp('set.themeLightDesc', 'Bright, clean and clear in daylight.');
}

function initThemeCard() {
  paintThemeCard();
  const sw = document.getElementById('pt-switch');
  if (sw) {
    sw.addEventListener('click', () => applyTheme(_currentTheme() === 'dark' ? 'light' : 'dark', sw.querySelector('.pt-knob') || sw));
    sw.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft')  { e.preventDefault(); applyTheme('light', sw.querySelector('.pt-knob') || sw); }
      if (e.key === 'ArrowRight') { e.preventDefault(); applyTheme('dark',  sw.querySelector('.pt-knob') || sw); }
    });
  }
  window.addEventListener('softschool:lang-changed', paintThemeCard);
}

// Same behaviour as Finance/Staff/Students: dark unless "light" was saved.
// Same format as the Finance header date (e.g. "Sun, Oct 4, 2026")
function initDate() {
  const el = document.getElementById('header-date');
  if (!el) return;
  // In Urdu the weekday and month names have to come from the dictionary, not
  // from toLocaleDateString: the device's locale data is often missing or wrong
  // for ur-PK, and the rest of the portal has to agree on one set of month names.
  if (window.AdminI18n && window.AdminI18n.getLang() === 'ur') {
    el.textContent = window.AdminI18n.formatDate(new Date());
    return;
  }
  el.textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

function initDarkMode() {
  const saved = localStorage.getItem('eduflow-theme');
  document.documentElement.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
}

// ═══════════════════════════════════════════════
//  ATTENDANCE → ABSENCE FINE HELPERS
// ═══════════════════════════════════════════════

/**
 * Returns absent days for a staff member this month.
 * Attendance data is managed by the backend — this returns 0
 * as the backend handles absence fine calculations server-side.
 */
function getAbsentDaysThisMonth(staffId) {
  return 0; // Absence data is fetched from the backend, not localStorage
}

/**
 * Calculates the fine amount for a staff card based on their penalty settings
 * and attendance records for the current month.
 */
function computeAbsenceFine(salary, penaltyType, penaltyValue, staffId) {
  const absentDays = getAbsentDaysThisMonth(staffId);
  if (!absentDays) return { fine: 0, absentDays: 0 };
  let fine = 0;
  if (penaltyType === 'percent') {
    // Per-day % of monthly salary
    fine = (salary * (penaltyValue / 100)) * absentDays;
  } else {
    fine = penaltyValue * absentDays;
  }
  return { fine: Math.round(fine), absentDays };
}

/**
 * Injects an absence-deduction badge into a teacher card if there are
 * absent records this month.
 */
function injectAbsenceBadge(card, salary, penaltyType, penaltyValue, staffId) {
  // Remove any existing badge first
  const old = card.querySelector('.absence-deduction-badge');
  if (old) old.remove();
  if (!staffId) return;

  const { fine, absentDays } = computeAbsenceFine(salary, penaltyType, penaltyValue, staffId);
  if (absentDays === 0) return;

  const badge = document.createElement('div');
  badge.className = 'absence-deduction-badge';
  badge.innerHTML = `
    <i class="fas fa-calendar-times"></i>
    <span>
      <strong>${absentDays} absent day${absentDays !== 1 ? 's' : ''}</strong> this month —
      deduction: <strong>Rs ${fine.toLocaleString()}</strong>
      <span style="color:var(--text-muted);font-size:11px;">(auto from attendance)</span>
    </span>
  `;
  card.querySelector('.penalty-section').after(badge);
}

// ═══════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
  initDarkMode();
  initDate();

  // Fetch the settings row from the backend first, then render every tab
  // from that (mirrored into localStorage as a cache along the way).
  await loadSettingsFromServer();

  // The language comes first: it decides which language every tab below renders in.
  initLanguageCard();
  initThemeCard();

  loadSchoolInfo();
  loadClasses();
  loadLateFee();
  loadVariables();
  wirePayVariableLiveSync();
  syncCardsFromVariables();
  renderAttendanceTiming();
  loadPortals();

  // Sync penalty prefix in variables panel
  document.getElementById('var-penalty-type').addEventListener('change', function () {
    document.getElementById('var-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
  });

  // Sync late fee fine type prefix + live preview
  document.getElementById('latefee-type').addEventListener('change', () => {
    syncLateFeePrefix();
    updateLateFeePreview();
  });
  ['latefee-deadline-day', 'latefee-amount', 'latefee-grace', 'latefee-interval'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateLateFeePreview);
  });
  document.getElementById('latefee-repeat-enabled').addEventListener('change', updateLateFeePreview);
});

// ═══════════════════════════════════════════════
//  SIDEBAR
// ═══════════════════════════════════════════════
function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');
  document.body.style.overflow = '';
}

// ═══════════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════════
function switchTab(name, btn) {
  // Portals / Website Management are add-ons the super admin can close for a school.
  const adm = window.SoftSchoolAdmin;
  if ((name === 'portals' || name === 'website') && adm && adm.currentLocked && adm.currentLocked(name)) return;
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
  if (name === 'teacherlogin') refreshTeacherPasswordState();
  if (name === 'whatsapp' && window.waOnOpen) window.waOnOpen(); else if (window.waOnClose) window.waOnClose();
  // Clicking the Fees & Finance tab always lands on its hub (the two buttons).
  if (name === 'finance') closeFinanceSub();
  // Clicking the Portals tab always lands on the list of portals.
  if (name === 'portals') showPortalList();
  // Portals are saved with their own Save button, so the "saved automatically" bar is hidden there.
  document.body.classList.toggle('prt-tab-on', name === 'portals');
  // Website Management: lands on its menu; the content is loaded the first time it is opened.
  // Its "Reset" would not apply to the website, so the bottom bar is hidden there too.
  if (name === 'website') { closeWebsiteSub(); ensureWebsiteLoaded(); }
  document.body.classList.toggle('web-tab-on', name === 'website');
}

// ═══════════════════════════════════════════════
//  FEES & FINANCE  —  a menu of pages, opened one at a time
//    student-fees  → menu: Late Fees, Voucher Management
//      late-fees   → deadline, fine, grace days, repeat fine
//      vouchers    → billing month cutoff day
//      sibling-pay → pay all siblings' fees from one sibling (on/off)
//    staff-pay     → global pay variables (leave penalty, bonus)
//    receipts      → paper of the fee receipt and the salary slip, with a preview
//  The inputs keep their old ids, so loading and auto-save are unchanged.
// ═══════════════════════════════════════════════
const FINANCE_PAGES = {            // page → the page its Back button returns to (null = Fees & Finance menu)
  'student-fees': null,
  'late-fees':    'student-fees',
  'vouchers':     'student-fees',
  'sibling-pay':  'student-fees',
  'staff-pay':    null,
  'receipts':     null,
};

function openFinanceSub(page) {
  // Old #student-fees links land on the menu, which now lists the student pages itself.
  if (page === 'student-fees' || !(page in FINANCE_PAGES)) return closeFinanceSub();
  const hub = document.getElementById('fin-hub');
  if (hub) hub.style.display = 'none';
  Object.keys(FINANCE_PAGES).forEach(p => {
    const el = document.getElementById('fin-sub-' + p);
    if (el) el.classList.toggle('active', p === page);
  });
  if (page === 'receipts') renderReceiptPreviews();
  if (page === 'receipts' || page === 'vouchers') DirectPrint.opened();
  if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeFinanceSub() {
  const hub = document.getElementById('fin-hub');
  if (hub) hub.style.display = '';
  Object.keys(FINANCE_PAGES).forEach(p => {
    const el = document.getElementById('fin-sub-' + p);
    if (el) el.classList.remove('active');
  });
  if ((location.hash || '').replace('#', '') in FINANCE_PAGES) {
    history.replaceState(null, '', '#finance');
  }
}

// ═══════════════════════════════════════════════
//  DEEP LINK:  settings.html#classes  (also #schoolinfo, #finance, #student-fees, #late-fees,
//  #vouchers, #staff-pay, #attendance-timing, #teacherlogin, #portals, #appearance).
//  Old #latefee / #variables links still work.
//  Used by the dashboard setup card so its buttons land on the right tab.
// ═══════════════════════════════════════════════
const LEGACY_TAB_HASH = { latefee: 'late-fees', variables: 'staff-pay' };

function openTabFromHash() {
  let name = (location.hash || '').replace('#', '');
  if (LEGACY_TAB_HASH[name]) name = LEGACY_TAB_HASH[name];
  let sub = null, webSub = null;
  if (name in FINANCE_PAGES) { sub = name; name = 'finance'; }
  if (name.indexOf('website-') === 0 && WEBSITE_PAGES.indexOf(name.slice(8)) > -1) { webSub = name.slice(8); name = 'website'; }
  if (!name || !document.getElementById('tab-' + name)) return;
  const btn = Array.from(document.querySelectorAll('.tab-btn')).find(b => (b.getAttribute('onclick') || '').indexOf("'" + name + "'") > -1);
  if (btn) switchTab(name, btn);
  if (sub) openFinanceSub(sub);
  if (webSub) openWebsiteSub(webSub);
}
document.addEventListener('DOMContentLoaded', openTabFromHash);
window.addEventListener('hashchange', openTabFromHash);

// ═══════════════════════════════════════════════
//  TEACHER LOGIN  (default password + reset)
// ═══════════════════════════════════════════════
const STAFF_API_BASE = 'https://thesoftschool.com/api/staff';

function _flash(id, msg, ms = 3000) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  if (ms) setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, ms);
}

async function refreshTeacherPasswordState() {
  const el = document.getElementById('tl-state');
  if (!el) return;
  try {
    const r = await apiRequest(_settingsUrl('/teacher-password'));
    el.textContent = r && r.set
      ? Ti('set.pwdSet', '✓ A default password is set. Enter a new one to change it.')
      : Ti('set.pwdNotSet', 'Not set yet. Teachers cannot sign in until you set one.');
  } catch (e) { el.textContent = 'Could not check status.'; }
}

function toggleTeacherPassword() {
  const input = document.getElementById('tl-password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  document.getElementById('tl-eye').innerHTML = show ? '<i class="fas fa-eye-slash"></i> Hide' : '<i class="fas fa-eye"></i> Show';
}

async function saveTeacherDefaultPassword() {
  const input = document.getElementById('tl-password');
  const password = input.value.trim();
  if (password.length < 6) { _flash('tl-status', '⚠ Password must be at least 6 characters.'); return; }
  try {
    await apiRequest(_settingsUrl('/teacher-password'), { method: 'PUT', body: JSON.stringify({ password }) });
    input.value = '';
    _flash('tl-status', '✓ Default password saved.');
    refreshTeacherPasswordState();
  } catch (e) { _flash('tl-status', '⚠ Could not save. Try again.'); }
}

async function resetTeacherPassword() {
  const id = document.getElementById('tl-reset-id').value.trim();
  if (!id) { _flash('tl-reset-status', '⚠ Enter the Teacher ID.'); return; }
  try {
    await apiRequest(`${STAFF_API_BASE}/${encodeURIComponent(id)}/reset-password?schoolId=${encodeURIComponent(_getSchoolId())}`, { method: 'POST' });
    document.getElementById('tl-reset-id').value = '';
    _flash('tl-reset-status', '✓ Reset. Teacher can use the default password.');
  } catch (e) { _flash('tl-reset-status', /404/.test(e.message) ? '⚠ Teacher ID not found.' : '⚠ Could not reset. Try again.'); }
}

// ═══════════════════════════════════════════════
//  PORTALS  (Settings > Portals)
// ═══════════════════════════════════════════════
// A portal is a named role, such as "Accountant", with the admin-portal pages it may
// open and, for each page, the features it may use there.
//
// Saved in the school's settings row as one JSON text column (portalConfig):
//   { "version": 1,
//     "portals": [ { "id": "prt_k3j9x2ab",
//                    "name": "Accountant",
//                    "pages": { "finance": ["view", "collectFees"], "students": ["view"] },
//                    "createdAt": "2026-12-18T13:00:00.000Z",
//                    "updatedAt": "2026-12-18T13:00:00.000Z" } ] }
//
// Saved through its own route, PUT /api/settings/{schoolId}/portals  body { "config": "<json>" },
// so saving a portal never pushes half-edited values from the other tabs (same idea as
// /language and /admission-fields). local-api.js answers the same route in offline and
// hybrid mode.
//
// PORTAL_PAGES is the list the editor offers. Page and feature keys are stored, so never
// rename a key: add a new one instead. Labels go through admin-i18n.js:
//   page label    -> the sidebar's own nav.* key
//   feature label -> prt.<pageKey>.<featureKey>
// Settings is offered section by section (its "features" are the parts of this page), but
// never the Portals tab: a portal that could edit portals could give itself more access.
const PORTAL_PAGES = window.SoftSchoolPortalCatalog.PAGES;   // the list lives in portal-catalog.js (shared with Staff Management)
const PORTAL_PAGE_BY_KEY = window.SoftSchoolPortalCatalog.BY_KEY;
const PORTAL_MAX       = 50;     // same limits as SchoolSettingsController#validatePortalConfig
const PORTAL_NAME_MAX  = 40;
const PORTAL_ID_RE     = /^prt_[a-z0-9]{4,40}$/;

let _portals     = [];      // the saved list, as stored (unknown pages/features kept untouched)
let _portalDraft = null;    // the portal being created/edited: { id, pages: Map<pageKey, Set<featureKey>> }
let _portalDraftSig = '';   // its state when the editor opened, to spot unsaved changes
let _portalSaving = false;

const _prtPageLabel = (p) => Ti(p.nav, p.label);
const _prtFeatLabel = (p, f) => Ti('prt.' + p.key + '.' + f[0], f[1]);
const _prtCleanName = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

/** The features of a page that this editor knows, in catalog order. */
function _prtKnownFeatures(pageKey, list) {
  const p = PORTAL_PAGE_BY_KEY[pageKey];
  if (!p || !Array.isArray(list)) return [];
  const want = new Set(list);
  return p.features.map(f => f[0]).filter(k => want.has(k));
}

/** portalConfig text from the settings row -> array of portals. Anything malformed is dropped. */
function _parsePortalConfig(raw) {
  if (!raw) return [];
  let data = raw;
  if (typeof raw === 'string') { try { data = JSON.parse(raw); } catch (e) { return []; } }
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.portals) ? data.portals : []);
  return list.filter(p => p && typeof p === 'object' && PORTAL_ID_RE.test(String(p.id || ''))
                           && _prtCleanName(p.name) && p.pages && typeof p.pages === 'object');
}

function loadPortals() {
  _portals = _parsePortalConfig(_serverSettings && _serverSettings.portalConfig);
  renderPortalList();
}

// ── server ──
const apiSavePortals = (config) =>
  apiRequest(_settingsUrl('/portals'), { method: 'PUT', body: JSON.stringify({ config }) });

/** Saves the whole list. Resolves with the list as the server stored it; throws with a
 *  plain-language message when it could not be saved. */
async function _persistPortals(list) {
  const config = JSON.stringify({ version: 1, portals: list });
  let saved;
  try {
    saved = await apiSavePortals(config);
  } catch (err) {
    const msg = String(err && err.message);
    if (/\((404|405)\)/.test(msg)) {
      // The frontend and backend are released separately: this server has no /portals route yet.
      throw new Error(Tp('set.portalServerOld', 'The server has not been updated for portals yet, so the portal could not be saved.'));
    }
    if (/\(400\)/.test(msg)) throw new Error(Tp('set.portalRejected', 'The server did not accept this portal. Check the name and the pages, then try again.'));
    throw new Error(Tp('set.portalSaveFailed', 'Could not save the portal. Check your internet connection and try again.'));
  }
  if (saved && typeof saved === 'object') {
    if (!('portalConfig' in saved)) {
      // 200 but no column: the request was accepted and the value dropped.
      throw new Error(Tp('set.portalServerOld', 'The server has not been updated for portals yet, so the portal could not be saved.'));
    }
    _serverSettings = saved;
    return _parsePortalConfig(saved.portalConfig);
  }
  return list;
}

// ── views ──
function _prtShow(view) {
  const list = document.getElementById('prt-list-view');
  const editor = document.getElementById('prt-editor-view');
  if (list) list.hidden = view !== 'list';
  if (editor) editor.hidden = view !== 'editor';
}

/** Back to the list. Keeps an open editor when called by a tab click, so a half-made
 *  portal is not thrown away by tapping the Portals tab again. */
function showPortalList(opts = {}) {
  if (_portalDraft && !opts.force) return;
  _portalDraft = null;
  _prtShow('list');
  const err = document.getElementById('prt-error');
  if (err) err.hidden = true;
}

function renderPortalList() {
  const box = document.getElementById('prt-list');
  if (!box) return;
  box.textContent = '';

  if (!_portals.length) {
    const empty = document.createElement('div');
    empty.className = 'prt-empty';
    empty.innerHTML = '<span class="prt-empty-icon"><i class="fas fa-id-badge"></i></span>'
      + '<div class="prt-empty-title"></div><div class="prt-empty-sub"></div>'
      + '<button type="button" class="btn-primary"><i class="fas fa-plus"></i> <span></span></button>';
    empty.querySelector('.prt-empty-title').textContent = Ti('set.portalsEmpty', 'No portals yet');
    empty.querySelector('.prt-empty-sub').textContent = Ti('set.portalsEmptySub', 'Create a portal for a job such as Accountant or Receptionist, and give it only the pages it needs.');
    empty.querySelector('button span').textContent = Ti('set.createPortal', 'Create Portal');
    empty.querySelector('button').addEventListener('click', () => openPortalEditor());
    box.appendChild(empty);
    return;
  }

  _portals.forEach(portal => {
    const pages = PORTAL_PAGES.filter(p => _prtKnownFeatures(p.key, portal.pages[p.key]).length);
    const featureCount = pages.reduce((n, p) => n + _prtKnownFeatures(p.key, portal.pages[p.key]).length, 0);
    const name = _prtCleanName(portal.name);

    const card = document.createElement('div');
    card.className = 'prt-card';
    card.innerHTML = `
      <div class="prt-card-avatar" aria-hidden="true"></div>
      <div class="prt-card-body">
        <div class="prt-card-name"></div>
        <div class="prt-card-meta"></div>
        <div class="prt-chips"></div>
      </div>
      <div class="prt-card-actions">
        <button type="button" class="prt-icon-btn" data-act="edit"><i class="fas fa-pen"></i></button>
        <button type="button" class="prt-icon-btn prt-icon-btn--danger" data-act="delete"><i class="fas fa-trash-alt"></i></button>
      </div>`;
    card.querySelector('.prt-card-avatar').textContent = name.charAt(0).toUpperCase();
    card.querySelector('.prt-card-name').textContent = name;
    card.querySelector('.prt-card-meta').textContent =
      Ti('set.portalCount', '{pages} pages · {features} features', { pages: pages.length, features: featureCount })
        .replace('{pages}', pages.length).replace('{features}', featureCount);
    const chips = card.querySelector('.prt-chips');
    pages.forEach(p => {
      const chip = document.createElement('span');
      chip.className = 'prt-chip';
      chip.innerHTML = `<i class="fas ${p.icon}"></i> <span></span> <b></b>`;
      chip.querySelector('span').textContent = _prtPageLabel(p);
      chip.querySelector('b').textContent = _prtKnownFeatures(p.key, portal.pages[p.key]).length + '/' + p.features.length;
      chips.appendChild(chip);
    });
    const editBtn = card.querySelector('[data-act="edit"]');
    const delBtn  = card.querySelector('[data-act="delete"]');
    editBtn.title = Tp('set.portalEdit', 'Edit portal');
    delBtn.title  = Tp('set.portalDelete', 'Delete portal');
    editBtn.setAttribute('aria-label', editBtn.title + ': ' + name);
    delBtn.setAttribute('aria-label', delBtn.title + ': ' + name);
    editBtn.addEventListener('click', () => openPortalEditor(portal.id));
    delBtn.addEventListener('click', () => deletePortal(portal.id));
    box.appendChild(card);
  });
}

// ── editor ──
function _prtDraftSig() {
  if (!_portalDraft) return '';
  const nameEl = document.getElementById('prt-name');
  const pages = PORTAL_PAGES.filter(p => _portalDraft.pages.has(p.key))
    .map(p => p.key + ':' + _prtKnownFeatures(p.key, Array.from(_portalDraft.pages.get(p.key))).join(','));
  return _prtCleanName(nameEl && nameEl.value) + '|' + pages.join(';');
}
const _prtDirty = () => !!_portalDraft && _prtDraftSig() !== _portalDraftSig;

function _prtCrumb() {
  const crumb = document.getElementById('prt-editor-crumb');
  if (!crumb || !_portalDraft) return;
  const key = _portalDraft.id ? 'set.editPortal' : 'set.newPortal';
  crumb.setAttribute('data-i18n', key);
  crumb.textContent = Ti(key, _portalDraft.id ? 'Edit Portal' : 'New Portal');
}

/** Opens the editor page: empty for a new portal, or filled from the portal with this id. */
function openPortalEditor(id) {
  const existing = id ? _portals.find(p => p.id === id) : null;
  if (!existing && _portals.length >= PORTAL_MAX) {
    showToast(Tp('set.portalMax', 'You can have up to {max} portals.', { max: PORTAL_MAX }).replace('{max}', PORTAL_MAX), 'error');
    return;
  }
  const pages = new Map();
  if (existing) {
    PORTAL_PAGES.forEach(p => {
      if (Object.prototype.hasOwnProperty.call(existing.pages, p.key)) {
        pages.set(p.key, new Set(_prtKnownFeatures(p.key, existing.pages[p.key])));
      }
    });
  }
  _portalDraft = { id: existing ? existing.id : null, pages };

  const nameEl = document.getElementById('prt-name');
  nameEl.value = existing ? _prtCleanName(existing.name) : '';
  const err = document.getElementById('prt-error');
  if (err) err.hidden = true;

  _prtCrumb();
  renderPortalPages();
  _portalDraftSig = _prtDraftSig();
  _prtShow('editor');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (!existing) setTimeout(() => nameEl.focus(), 50);
}

async function closePortalEditor() {
  if (_portalSaving) return;
  if (_prtDirty()) {
    const ok = await showConfirmDialog(
      Tp('set.portalDiscardMsg', 'The changes you made to this portal have not been saved.'),
      { title: Tp('set.portalDiscardQ', 'Discard changes?'),
        confirmLabel: Tp('set.portalDiscard', 'Discard'),
        cancelLabel: Tp('set.portalKeepEditing', 'Keep editing') });
    if (!ok) return;
  }
  showPortalList({ force: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** Builds one card per page. A ticked page opens its features underneath. */
function renderPortalPages() {
  const box = document.getElementById('prt-pages');
  if (!box || !_portalDraft) return;
  box.textContent = '';
  PORTAL_PAGES.forEach(p => {
    const card = document.createElement('div');
    card.className = 'prt-page';
    card.dataset.page = p.key;
    const featId = 'prt-feats-' + p.key;
    card.innerHTML = `
      <label class="prt-page-head">
        <input type="checkbox" class="prt-check prt-page-check" aria-controls="${featId}">
        <span class="prt-page-icon"><i class="fas ${p.icon}"></i></span>
        <span class="prt-page-text">
          <span class="prt-page-title"></span>
          <span class="prt-page-sub"></span>
        </span>
        <i class="fas fa-chevron-down prt-page-caret" aria-hidden="true"></i>
      </label>
      <div class="prt-feats" id="${featId}">
        <label class="prt-selall">
          <input type="checkbox" class="prt-check prt-all-check">
          <span></span>
        </label>
        <div class="prt-feat-grid"></div>
        <div class="prt-page-warn"><i class="fas fa-triangle-exclamation"></i> <span></span></div>
      </div>`;
    card.querySelector('.prt-page-title').textContent = _prtPageLabel(p);
    card.querySelector('.prt-selall span').textContent = Ti('set.portalSelectAllFeatures', 'Select all features');
    card.querySelector('.prt-page-warn span').textContent = Ti('set.portalPickFeature', 'Choose at least one feature, or untick this page.');
    const grid = card.querySelector('.prt-feat-grid');
    p.features.forEach(f => {
      const lab = document.createElement('label');
      lab.className = 'prt-feat';
      lab.innerHTML = '<input type="checkbox" class="prt-check prt-feat-check"><span></span>';
      lab.querySelector('input').value = f[0];
      lab.querySelector('span').textContent = _prtFeatLabel(p, f);
      grid.appendChild(lab);
    });
    box.appendChild(card);
    _syncPortalCard(card);
  });
  _renderPortalSummary();
}

/** Puts one page card's boxes, counts and open/closed state in line with the draft. */
function _syncPortalCard(card) {
  const p = PORTAL_PAGE_BY_KEY[card.dataset.page];
  const on = _portalDraft.pages.has(p.key);
  const chosen = on ? _portalDraft.pages.get(p.key) : new Set();
  const total = p.features.length;
  const count = p.features.filter(f => chosen.has(f[0])).length;

  card.classList.toggle('is-on', on);
  card.classList.toggle('is-warn', on && count === 0);
  card.querySelector('.prt-page-check').checked = on;
  card.querySelector('.prt-page-check').setAttribute('aria-expanded', on ? 'true' : 'false');
  card.querySelector('.prt-feats').hidden = !on;

  const all = card.querySelector('.prt-all-check');
  all.checked = on && count === total;
  all.indeterminate = on && count > 0 && count < total;

  card.querySelectorAll('.prt-feat-check').forEach(cb => {
    cb.checked = chosen.has(cb.value);
    cb.closest('.prt-feat').classList.toggle('is-on', cb.checked);
  });

  card.querySelector('.prt-page-sub').textContent = on
    ? Ti('set.portalFeatCount', '{count} of {total} features', { count, total }).replace('{count}', count).replace('{total}', total)
    : (total === 1 ? Ti('set.portalFeatOne', '1 feature')
                   : Ti('set.portalFeatTotal', '{total} features', { total }).replace('{total}', total));
}

function _renderPortalSummary() {
  const el = document.getElementById('prt-summary');
  if (!el || !_portalDraft) return;
  let pages = 0, features = 0;
  _portalDraft.pages.forEach((set, key) => { pages++; features += _prtKnownFeatures(key, Array.from(set)).length; });
  el.textContent = pages
    ? Ti('set.portalSelected', '{pages} pages · {features} features selected', { pages, features })
        .replace('{pages}', pages).replace('{features}', features)
    : Ti('set.portalNoneSelected', 'No pages selected yet.');
  el.classList.toggle('is-empty', !pages);
}

/** Select All / Clear All for every page at once. */
function portalSelectEverything(on) {
  if (!_portalDraft) return;
  _portalDraft.pages = new Map();
  if (on) PORTAL_PAGES.forEach(p => _portalDraft.pages.set(p.key, new Set(p.features.map(f => f[0]))));
  document.querySelectorAll('#prt-pages .prt-page').forEach(_syncPortalCard);
  _renderPortalSummary();
}

document.addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('prt-pages');
  if (box) box.addEventListener('change', (e) => {
    const cb = e.target;
    const card = cb && cb.closest ? cb.closest('.prt-page') : null;
    if (!card || !_portalDraft) return;
    const p = PORTAL_PAGE_BY_KEY[card.dataset.page];

    if (cb.classList.contains('prt-page-check')) {
      // Ticking a page opens its features; unticking it takes them all away.
      if (cb.checked) _portalDraft.pages.set(p.key, new Set());
      else _portalDraft.pages.delete(p.key);
    } else if (cb.classList.contains('prt-all-check')) {
      _portalDraft.pages.set(p.key, new Set(cb.checked ? p.features.map(f => f[0]) : []));
    } else if (cb.classList.contains('prt-feat-check')) {
      const set = _portalDraft.pages.get(p.key) || new Set();
      if (cb.checked) set.add(cb.value); else set.delete(cb.value);
      _portalDraft.pages.set(p.key, set);
    } else {
      return;
    }
    _syncPortalCard(card);
    _renderPortalSummary();
    const err = document.getElementById('prt-error');
    if (err && !err.hidden) err.hidden = true;
  });

  const nameEl = document.getElementById('prt-name');
  if (nameEl) nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); savePortal(); } });

  // Leaving the page with an unsaved portal open: ask first.
  window.addEventListener('beforeunload', (e) => { if (_prtDirty()) { e.preventDefault(); e.returnValue = ''; } });
});

function _prtError(msg, focusEl) {
  const el = document.getElementById('prt-error');
  if (el) {
    el.textContent = '';
    const icon = document.createElement('i');
    icon.className = 'fas fa-circle-exclamation';
    el.appendChild(icon);
    el.appendChild(document.createTextNode(' ' + msg));
    el.hidden = false;
  }
  if (focusEl) {
    focusEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (focusEl.focus) setTimeout(() => focusEl.focus({ preventScroll: true }), 300);
  }
}

async function savePortal() {
  if (!_portalDraft || _portalSaving) return;
  const nameEl = document.getElementById('prt-name');
  const name = _prtCleanName(nameEl.value);
  nameEl.value = name;

  // ── checks (the server repeats them) ──
  if (!name) return _prtError(Tp('set.portalNeedName', 'Enter a name for the portal, for example Accountant.'), nameEl);
  if (name.length > PORTAL_NAME_MAX) return _prtError(Tp('set.portalNameLong', 'The portal name can be up to 40 characters.'), nameEl);
  const clash = _portals.find(p => p.id !== _portalDraft.id && _prtCleanName(p.name).toLowerCase() === name.toLowerCase());
  if (clash) return _prtError(Tp('set.portalNameTaken', 'A portal with this name already exists. Choose another name.'), nameEl);
  if (!_portalDraft.pages.size) {
    return _prtError(Tp('set.portalNeedPage', 'Tick at least one page this portal can open.'), document.getElementById('prt-pages'));
  }
  const emptyPages = PORTAL_PAGES.filter(p => _portalDraft.pages.has(p.key) && !_portalDraft.pages.get(p.key).size);
  if (emptyPages.length) {
    const names = emptyPages.map(p => Tp(p.nav, p.label)).join(', ');
    return _prtError(
      Tp('set.portalNeedFeature', 'Choose at least one feature for: {pages}.', { pages: names }).replace('{pages}', names),
      document.querySelector(`#prt-pages .prt-page[data-page="${emptyPages[0].key}"]`));
  }

  // ── build ──
  const now = new Date().toISOString();
  const pages = {};
  PORTAL_PAGES.forEach(p => {
    if (_portalDraft.pages.has(p.key)) pages[p.key] = _prtKnownFeatures(p.key, Array.from(_portalDraft.pages.get(p.key)));
  });
  const old = _portalDraft.id ? _portals.find(p => p.id === _portalDraft.id) : null;
  const portal = {
    id: old ? old.id : 'prt_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    name,
    pages,
    createdAt: (old && old.createdAt) || now,
    updatedAt: now,
  };
  const next = old ? _portals.map(p => (p.id === old.id ? portal : p)) : _portals.concat([portal]);

  // ── save ──
  const btn = document.getElementById('prt-save-btn');
  _portalSaving = true;
  if (btn) btn.disabled = true;
  try {
    _portals = await _persistPortals(next);
    _portalDraft = null;
    renderPortalList();
    showPortalList({ force: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(Tp('set.portalSaved', 'Portal "{name}" saved.', { name }).replace('{name}', name), 'success');
    showBadge();
  } catch (err) {
    console.error('[Settings] Could not save the portal:', err);
    _prtError(err.message);
    showToast(err.message, 'error');
  } finally {
    _portalSaving = false;
    if (btn) btn.disabled = false;
  }
}

async function deletePortal(id) {
  const portal = _portals.find(p => p.id === id);
  if (!portal) return;
  const name = _prtCleanName(portal.name);
  const ok = await showConfirmDialog(
    Tp('set.portalDeleteMsg', '"{name}" will be removed. This cannot be undone.', { name }).replace('{name}', name),
    { title: Tp('set.portalDeleteQ', 'Delete this portal?'),
      confirmLabel: Tp('set.deleteBtn', 'Delete'),
      cancelLabel: Tp('set.cancelBtn', 'Cancel') });
  if (!ok) return;
  try {
    _portals = await _persistPortals(_portals.filter(p => p.id !== id));
    renderPortalList();
    showToast(Tp('set.portalDeleted', 'Portal "{name}" deleted.', { name }).replace('{name}', name), 'success');
  } catch (err) {
    console.error('[Settings] Could not delete the portal:', err);
    showToast(err.message, 'error');
  }
}

/** After a language change: rebuild the labels this section makes in JavaScript. */
function retranslatePortals() {
  renderPortalList();
  if (_portalDraft) {
    _prtCrumb();
    document.querySelectorAll('#prt-pages .prt-page').forEach(card => {
      const p = PORTAL_PAGE_BY_KEY[card.dataset.page];
      card.querySelector('.prt-page-title').textContent = _prtPageLabel(p);
      card.querySelector('.prt-selall span').textContent = Ti('set.portalSelectAllFeatures', 'Select all features');
      card.querySelector('.prt-page-warn span').textContent = Ti('set.portalPickFeature', 'Choose at least one feature, or untick this page.');
      card.querySelectorAll('.prt-feat').forEach(lab => {
        const key = lab.querySelector('input').value;
        const f = p.features.find(x => x[0] === key);
        if (f) lab.querySelector('span').textContent = _prtFeatLabel(p, f);
      });
      _syncPortalCard(card);
    });
    _renderPortalSummary();
  }
}

// ═══════════════════════════════════════════════
//  DELETE CONFIRM MODAL
// ═══════════════════════════════════════════════
function openDeleteModal(el, type) {
  _pendingDeleteEl   = el;
  _pendingDeleteType = type;

  const titleMap = {
    class: 'Delete this class?',
    teacher: 'Remove this teacher?',
    nonteaching: 'Remove this staff member?',
  };
  const bodyMap  = {
    class:       'This will permanently remove the class and its fee configuration. Students already admitted won\'t be affected.',
    teacher:     'This will remove the teacher record and their pay configuration from this system.',
    nonteaching: 'This will remove the non-teaching staff record and their pay configuration from this system.',
  };

  document.getElementById('modal-title').textContent = titleMap[type] || 'Confirm deletion';
  document.getElementById('modal-body').textContent  = bodyMap[type]  || 'Are you sure you want to delete this item?';
  document.getElementById('confirm-modal').classList.add('active');
}

function closeModal() {
  document.getElementById('confirm-modal').classList.remove('active');
  _pendingDeleteEl   = null;
  _pendingDeleteType = '';
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('modal-confirm-btn').addEventListener('click', () => {
    if (_pendingDeleteEl) {
      if (_pendingDeleteType === 'teacher') {
        const staffId = _pendingDeleteEl.dataset && _pendingDeleteEl.dataset.staffId;
        if (staffId) {
          const shared = getSharedTeachers();
          if (shared) setSharedTeachers(shared.filter(s => s.id !== staffId));
        }
      }
      if (_pendingDeleteType === 'nonteaching') {
        const staffId = _pendingDeleteEl.dataset && _pendingDeleteEl.dataset.staffId;
        if (staffId) {
          const shared = getSharedNonTeaching();
          if (shared) setSharedNonTeaching(shared.filter(s => s.id !== staffId));
        }
      }
      _pendingDeleteEl.remove();
      updateStaffCounts();
      showToast('Item deleted.', 'success');
      if (_pendingDeleteType === 'class') mainAutoSave.schedule(150);   // auto-save: class deleted
    }
    closeModal();
  });

  document.getElementById('confirm-modal').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });
});

// ═══════════════════════════════════════════════
//  CLASSES
// ═══════════════════════════════════════════════
function loadClasses() {
  const classes = _serverSettings ? _classesApiToLocal(_serverSettings.classes) : DEFAULT_CLASSES;
  const grid  = document.getElementById('class-grid');
  grid.innerHTML = '';
  classes.forEach(c => appendClassCard(c.name, c.fee, c.fund, false, c.sections || [], c.subjectSet));
  // Fill the set dropdowns once the sets have loaded.
  SubjectSets.load().then(_fillSubjectSetSelects);
}

function _fillSubjectSetSelects() {
  document.querySelectorAll('.class-card .subject-set-select').forEach(sel =>
    SubjectSets.setOptions(sel, sel.dataset.set));
}
document.addEventListener('subjectsets:saved', _fillSubjectSetSelects);

function appendClassCard(name, fee, fund, isNew = false, sections = [], subjectSet = '') {
  const grid  = document.getElementById('class-grid');
  const div   = document.createElement('div');
  div.className = 'class-card' + (isNew ? ' is-new' : '');
  const icon  = CLASS_ICONS[grid.children.length % CLASS_ICONS.length];
  const color = CLASS_COLORS[grid.children.length % CLASS_COLORS.length];

  // Remember the name this card started with (empty for a brand-new card).
  // saveAll() compares the CURRENT input value against this at save time to
  // detect a rename and cascade it to every student already in that class —
  // see _collectClassSectionRenames()/cascadeClassSectionRenames() below.
  div.dataset.originalName = isNew ? '' : (name || '');

  div.innerHTML = `
    <button class="delete-card-btn" title="${Tp('set.removeClassTitle', 'Remove class')}">
      <i class="fas fa-times"></i>
    </button>
    <div class="class-card-header">
      <div class="class-icon" style="background:${color}22; color:${color}"><i class="fas ${icon}"></i></div>
      <span class="class-badge ${isNew ? 'new-badge' : ''}">${isNew ? Ti('set.badgeNew', 'New') : Ti('set.badgeActive', 'Active')}</span>
    </div>
    <input type="text" class="class-name-input" value="${SSX.esc(name)}" placeholder="${Tp('set.classNamePh', 'Class name (e.g. Grade 3)')}">
    <div class="fee-row">
      <div>
        <div class="fee-label">${Ti('set.monthlyTuition', 'Monthly Tuition')}</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="fee-input-field" value="${fee}" placeholder="0" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="fee-label">${Ti('set.annualFundLbl', 'Annual Fund')}</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="fund-input-field" value="${fund}" placeholder="0" min="0" style="padding-left:28px;">
        </div>
      </div>
    </div>

    <div style="margin:10px 0">
      <div class="fee-label">Subject set</div>
      <select class="class-name-select subject-set-select" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border-hover);background:var(--bg-secondary);color:var(--text-primary);font:inherit"></select>
    </div>

    <div class="sections-block">
      <div class="sections-header">
        <div class="fee-label" style="margin:0;">${Ti('set.sectionsLbl', 'Sections')} <span class="sections-count">(${sections.length})</span></div>
        <button type="button" class="btn-add-section" title="${Tp('set.addSectionTitle', 'Add section')}">
          <i class="fas fa-plus"></i> ${Ti('set.addShort', 'Add')}
        </button>
      </div>
      <div class="sections-list"></div>
      <div class="sections-empty" style="${sections.length ? 'display:none' : ''}">
        ${Ti('set.noSectionsYet', 'No sections yet. Click')} <b>${Ti('set.addShort', 'Add')}</b> ${Ti('set.noSectionsTail', 'to create one (e.g. A, B, Rose).')}
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'class');
  });

  const listEl = div.querySelector('.sections-list');
  sections.forEach(s => listEl.appendChild(buildSectionChip(s, div)));

  div.querySelector('.btn-add-section').addEventListener('click', () => {
    const chip = buildSectionChip('', div, true);
    listEl.appendChild(chip);
    chip.querySelector('input').focus();
    updateSectionsCount(div);
  });

  const setSelect = div.querySelector('.subject-set-select');
  setSelect.dataset.set = subjectSet || '';
  SubjectSets.setOptions(setSelect, subjectSet);
  setSelect.addEventListener('change', () => {
    setSelect.dataset.set = setSelect.value;
    mainAutoSave.schedule(150);
  });

  grid.appendChild(div);
}

function buildSectionChip(value, cardEl, isNew = false) {
  const chip = document.createElement('span');
  chip.className = 'section-chip' + (isNew ? ' is-new' : '');
  // Same original-value tracking as the class card, scoped to this section
  // chip — see _collectClassSectionRenames() below.
  chip.dataset.originalValue = isNew ? '' : (value || '');
  chip.innerHTML = `
    <input type="text" class="section-chip-input" value="${value || ''}" placeholder="A" maxlength="20">
    <button type="button" class="section-chip-remove" title="Remove section">
      <i class="fas fa-times"></i>
    </button>
  `;
  chip.querySelector('.section-chip-remove').addEventListener('click', () => {
    chip.remove();
    updateSectionsCount(cardEl);
    mainAutoSave.schedule(150);             // auto-save: section removed
  });
  return chip;
}

function updateSectionsCount(cardEl) {
  const n = cardEl.querySelectorAll('.section-chip').length;
  const countEl = cardEl.querySelector('.sections-count');
  if (countEl) countEl.textContent = `(${n})`;
  const emptyEl = cardEl.querySelector('.sections-empty');
  if (emptyEl) emptyEl.style.display = n ? 'none' : '';
}

function addClassCard() {
  appendClassCard('', 0, 0, true, []);
  document.querySelector('.class-grid').lastElementChild.querySelector('.class-name-input').focus();
}

// ═══════════════════════════════════════════════
//  SCHOOL INFO / CONTACT DETAILS
// ═══════════════════════════════════════════════
// Social media links (all optional): the link must be on the platform's own site.
// Same rules as SocialLinks.java on the server.
const SOCIAL_FIELDS = [
  { id: 'school-social-facebook',  key: 'socialFacebook',  name: 'Facebook',  hosts: ['facebook.com', 'fb.com', 'fb.me'],  example: 'https://facebook.com/yourschool' },
  { id: 'school-social-instagram', key: 'socialInstagram', name: 'Instagram', hosts: ['instagram.com', 'instagr.am'],      example: 'https://instagram.com/yourschool' },
  { id: 'school-social-youtube',   key: 'socialYoutube',   name: 'YouTube',   hosts: ['youtube.com', 'youtu.be'],          example: 'https://youtube.com/@yourschool' },
  { id: 'school-social-tiktok',    key: 'socialTiktok',    name: 'TikTok',    hosts: ['tiktok.com'],                       example: 'https://tiktok.com/@yourschool' },
];

/** '' when empty, the full link ("https://" added when missing), or null when it is not a link on that site. */
function socialLink(raw, hosts) {
  let v = String(raw || '').trim();
  if (!v) return '';
  if (!v.includes('://')) v = 'https://' + v;
  const m = /^https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)\/[^\s\x00-\x1f\x7f-\x9f<>"'`{}|\\^]+$/i.exec(v);
  if (!m || v.length > 300) return null;
  const host = m[1].toLowerCase();
  return hosts.some(h => host === h || host.endsWith('.' + h)) ? v : null;
}

function loadSchoolInfo() {
  const s = _serverSettings || {};
  // School name is no longer edited here — it is kept as-is on the server.
  document.getElementById('school-address').value   = s.schoolAddress   || '';
  document.getElementById('school-phone').value      = s.schoolPhone     || '';
  document.getElementById('school-phone-alt').value  = s.schoolPhoneAlt  || '';
  document.getElementById('school-email').value      = s.schoolEmail     || '';
  document.getElementById('school-website').value    = s.schoolWebsite   || '';
  document.getElementById('school-principal').value  = s.schoolPrincipal || '';
  document.getElementById('school-reg-no').value     = s.schoolRegNo     || '';
  SOCIAL_FIELDS.forEach(f => { document.getElementById(f.id).value = s[f.key] || ''; });
}

function collectSchoolInfo() {
  return {
    // School Name is not editable on this page any more; send back the stored one
    // so saving never blanks it (the server also keeps it if empty).
    name:      ((_serverSettings && _serverSettings.schoolName) || '').trim(),
    address:   document.getElementById('school-address').value.trim(),
    phone:     document.getElementById('school-phone').value.trim(),
    phoneAlt:  document.getElementById('school-phone-alt').value.trim(),
    email:     document.getElementById('school-email').value.trim(),
    website:   document.getElementById('school-website').value.trim(),
    principal: document.getElementById('school-principal').value.trim(),
    regNo:     document.getElementById('school-reg-no').value.trim(),
  };
}

function saveSchoolInfo() {
  // School info is saved to the backend via saveAll() — no localStorage write needed.
}

// ═══════════════════════════════════════════════
//  LATE FEE
// ═══════════════════════════════════════════════
function loadLateFee() {
  const s = _serverSettings || {};
  const saved = {
    enabled:     s.lateFeeEnabled !== false,
    deadlineDay: s.lateFeeDeadlineDay ?? DEFAULT_LATEFEE.deadlineDay,
    billingCutoffDay: s.billingCutoffDay ?? DEFAULT_LATEFEE.billingCutoffDay,
    type:        s.lateFeeType        ?? DEFAULT_LATEFEE.type,
    amount:      s.lateFeeAmount      ?? DEFAULT_LATEFEE.amount,
    grace:       s.lateFeeGrace       ?? DEFAULT_LATEFEE.grace,
    repeat:      s.lateFeeRepeatEnabled === true,
    interval:    s.lateFeeIntervalDays ?? 1,
  };

  document.getElementById('latefee-enabled').checked    = saved.enabled;
  document.getElementById('latefee-deadline-day').value = saved.deadlineDay;
  document.getElementById('billing-cutoff-day').value   = saved.billingCutoffDay;
  document.getElementById('latefee-type').value         = saved.type;
  document.getElementById('latefee-amount').value       = saved.amount;
  document.getElementById('latefee-grace').value        = saved.grace;
  document.getElementById('latefee-repeat-enabled').checked = saved.repeat;
  document.getElementById('latefee-interval').value     = saved.interval;

  applyLateFeeToggle(saved.enabled);
  syncLateFeePrefix();
  updateLateFeePreview();
  loadVoucherPrint();
  loadReceiptPapers();
}

function toggleLateFee() {
  const enabled = document.getElementById('latefee-enabled').checked;
  applyLateFeeToggle(enabled);
}

function applyLateFeeToggle(enabled) {
  document.getElementById('latefee-body').classList.toggle('hidden', !enabled);
  document.getElementById('latefee-disabled-msg').style.display = enabled ? 'none' : 'block';
}

function syncLateFeePrefix() {
  const type = document.getElementById('latefee-type').value;
  document.getElementById('latefee-amount-prefix').textContent = type === 'percent' ? '%' : 'Rs';
}

function updateLateFeePreview() {
  const day    = parseInt(document.getElementById('latefee-deadline-day').value, 10) || 0;
  const grace  = parseInt(document.getElementById('latefee-grace').value, 10)         || 0;
  const type   = document.getElementById('latefee-type').value;
  const amount = parseFloat(document.getElementById('latefee-amount').value)          || 0;
  const cutoff = day + grace;

  // Urdu when admin-i18n.js is loaded and knows the key, English otherwise.
  const T = (key, fallback, vars) => {
    const I = window.AdminI18n;
    return (I && I.has && I.has(key)) ? I.t(key, vars) : fallback;
  };

  const amountText = type === 'percent'
    ? T('set.previewPercent', `${amount}% of that month's tuition fee`, { n: amount })
    : T('set.previewRs', `Rs ${amount.toLocaleString()}`, { n: amount.toLocaleString() });

  const repeat   = document.getElementById('latefee-repeat-enabled').checked;
  const interval = Math.max(1, parseInt(document.getElementById('latefee-interval').value, 10) || 1);
  document.getElementById('latefee-interval-item').style.display = repeat ? '' : 'none';

  // The sentence is assembled first and wrapped once, so the whole preview reads
  // as one Urdu phrase instead of several isolates butted together.
  const sentence =
    T('set.previewMain',
      `Fees paid after day ${cutoff} of the month will be fined ${amountText}.`,
      { day: cutoff, amount: amountText }) +
    (repeat
      ? T('set.previewRepeat',
          ` The same fine is added again every ${interval} day(s) on top of the old fine until next month or until fees are paid.`,
          { n: interval })
      : '');
  const I18N = window.AdminI18n;
  document.getElementById('latefee-preview-text').textContent =
    I18N && I18N.iso ? I18N.iso(sentence) : sentence;
}

// ═══════════════════════════════════════════════
//  TEACHERS  (linked to Staff Management)
// ═══════════════════════════════════════════════
function _hasSharedStore() {
  return typeof getGlobalData === 'function' && typeof saveGlobalData === 'function';
}
function getSharedTeachers() {
  if (_hasSharedStore()) {
    const db = getGlobalData();
    if (db && db.staff && Array.isArray(db.staff['Teaching'])) {
      return db.staff['Teaching'];
    }
  }
  return null;
}
function setSharedTeachers(list) {
  if (!_hasSharedStore()) return false;
  const db = getGlobalData();
  db.staff = db.staff || { 'Teaching': [], 'Non-Teaching': [] };
  db.staff['Teaching'] = list;
  saveGlobalData(db);
  return true;
}

function _staffToTeacher(s) {
  return {
    id:           s.id || null,
    name:         s.name || '',
    subject:      s.subjects || s.subject || '',
    salary:       parseFloat(s.salary) || 0,
    penaltyType:  s.penaltyType  ?? undefined,
    penaltyValue: s.penaltyValue ?? undefined,
    bonus:        s.bonus        ?? undefined,
    _linked:      !!s.id,
  };
}

function loadTeachers() {
  _sanitizeStaffBuckets();
  const grid = document.getElementById('teacher-grid');
  grid.innerHTML = '';

  const sharedTeaching = getSharedTeachers();
  if (sharedTeaching && sharedTeaching.length) {
    sharedTeaching.forEach(s => appendTeacherCard(_staffToTeacher(s), false));
    return;
  }

  DEFAULT_TEACHERS.forEach(t => appendTeacherCard(t, false));
}

function appendTeacherCard(t = {}, isNew = true) {
  const grid = document.getElementById('teacher-grid');
  const vars = getVariables();
  const div  = document.createElement('div');
  div.className = 'teacher-card' + (isNew ? ' is-new' : '');

  if (t.id) div.dataset.staffId = t.id;

  const salary       = t.salary       ?? 25000;
  const customPType  = t.penaltyType  != null && t.penaltyType  !== '';
  const customPVal   = t.penaltyValue != null && t.penaltyValue !== '';
  const customBonus  = t.bonus        != null && t.bonus        !== '';
  const penaltyType  = customPType ? t.penaltyType  : vars.penaltyType;
  const penaltyValue = customPVal  ? t.penaltyValue : vars.penaltyValue;
  const bonus        = customBonus ? t.bonus        : vars.bonus;

  const linkedBadge = t.id
    ? `<span class="teacher-badge" style="background:var(--blue-light);color:#1d4ed8;margin-left:6px;" title="Synced from Staff Management"><i class="fas fa-link"></i> ${SSX.esc(t.id)}</span>`
    : '';

  div.innerHTML = `
    <button class="delete-card-btn" title="Remove teacher">
      <i class="fas fa-times"></i>
    </button>
    <div class="teacher-card-header">
      <div class="teacher-avatar"><i class="fas fa-user-tie"></i></div>
      <span class="teacher-badge ${isNew ? 'new-badge' : ''}">${isNew ? 'New' : 'Active'}</span>
      ${linkedBadge}
    </div>
    <input type="text" class="teacher-name-input" value="${SSX.esc(t.name || '')}" placeholder="Teacher full name">
    <input type="text" class="teacher-subject-input" value="${SSX.esc(t.subject || '')}" placeholder="Subject / Role">

    <div class="pay-grid">
      <div>
        <div class="pay-label">Monthly Salary</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="pay-input teacher-salary" value="${salary}" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="pay-label">Leave Penalty <span class="var-src-tag var-src-penaltyType">(src: pay variable)</span></div>
        <select class="penalty-type-select teacher-penalty-type">
          <option value="percent" ${penaltyType === 'percent' ? 'selected' : ''}>% per day</option>
          <option value="fixed"   ${penaltyType === 'fixed'   ? 'selected' : ''}>Rs per day</option>
        </select>
      </div>
    </div>

    <div class="penalty-section">
      <div class="penalty-section-title"><i class="fas fa-calendar-times" style="margin-right:4px;color:var(--red);"></i>Absence Deduction &amp; Attendance Bonus</div>
      <div class="pay-grid">
        <div>
          <div class="pay-label">Deduction Value <span class="var-src-tag var-src-penaltyValue">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix teacher-penalty-prefix">${penaltyType === 'percent' ? '%' : 'Rs'}</span>
            <input type="number" class="pay-input teacher-penalty-value" value="${penaltyValue}" min="0" step="0.5" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Per day of leave taken</div>
        </div>
        <div>
          <div class="bonus-label-row"><i class="fas fa-star"></i> Full-Attendance Bonus <span class="var-src-tag var-src-bonus">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix">Rs</span>
            <input type="number" class="pay-input teacher-bonus" value="${bonus}" min="0" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Paid if zero absences</div>
        </div>
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'teacher');
  });

  div.querySelector('.teacher-penalty-type').addEventListener('change', function () {
    div.querySelector('.teacher-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
    refreshAbsenceBadge(div);
  });

  // Refresh absence badge when salary/penalty changes
  ['teacher-salary', 'teacher-penalty-value'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => refreshAbsenceBadge(div));
  });

  _attachVarSync(div, 'penaltyType',  customPType);
  _attachVarSync(div, 'penaltyValue', customPVal);
  _attachVarSync(div, 'bonus',        customBonus);

  grid.appendChild(div);

  // Show absence fine from real attendance data
  if (t.id) {
    injectAbsenceBadge(div, salary, penaltyType, penaltyValue, t.id);
  }

  return div;
}

function refreshAbsenceBadge(card) {
  const staffId = card.dataset.staffId;
  if (!staffId) return;
  const salary    = parseFloat(card.querySelector('.teacher-salary')?.value) || 0;
  const ptype     = card.querySelector('.teacher-penalty-type')?.value || 'percent';
  const pval      = parseFloat(card.querySelector('.teacher-penalty-value')?.value) || 0;
  injectAbsenceBadge(card, salary, ptype, pval, staffId);
}

function addTeacherCard() {
  showToast('Add teachers from the Staff Management page.', 'success');
}

// ═══════════════════════════════════════════════
//  VARIABLES
// ═══════════════════════════════════════════════
function getVariables() {
  if (_serverSettings) {
    return {
      penaltyType:  _serverSettings.payPenaltyType  ?? DEFAULT_VARIABLES.penaltyType,
      penaltyValue: _serverSettings.payPenaltyValue ?? DEFAULT_VARIABLES.penaltyValue,
      bonus:        _serverSettings.payBonus         ?? DEFAULT_VARIABLES.bonus,
    };
  }
  return DEFAULT_VARIABLES;
}

function loadVariables() {
  const v = getVariables();
  document.getElementById('var-penalty-type').value    = v.penaltyType;
  document.getElementById('var-penalty-value').value   = v.penaltyValue;
  document.getElementById('var-penalty-prefix').textContent = v.penaltyType === 'percent' ? '%' : 'Rs';
  document.getElementById('var-bonus').value           = v.bonus;
}

// ═══════════════════════════════════════════════
//  PAY-VARIABLE LIVE SYNC
// ═══════════════════════════════════════════════
function _attachVarSync(card, fieldKey, isCustom) {
  const labelSel = {
    penaltyType:  '.var-src-penaltyType',
    penaltyValue: '.var-src-penaltyValue',
    bonus:        '.var-src-bonus',
  }[fieldKey];
  const inputSel = {
    penaltyType:  '.teacher-penalty-type',
    penaltyValue: '.teacher-penalty-value',
    bonus:        '.teacher-bonus',
  }[fieldKey];
  const input = card.querySelector(inputSel);
  const label = card.querySelector(labelSel);
  if (!input) return;
  card.dataset[fieldKey + 'Custom'] = isCustom ? '1' : '0';
  if (label) label.style.display = isCustom ? 'none' : '';
  const markCustom = () => {
    card.dataset[fieldKey + 'Custom'] = '1';
    if (label) label.style.display = 'none';
  };
  input.addEventListener('input',  markCustom);
  input.addEventListener('change', markCustom);
}

function syncCardsFromVariables() {
  const v = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value) || 0,
  };
  document.querySelectorAll('#teacher-grid .teacher-card, #nonteaching-grid .teacher-card').forEach(card => {
    const sel  = card.querySelector('.teacher-penalty-type');
    const pref = card.querySelector('.teacher-penalty-prefix');
    if (card.dataset.penaltyTypeCustom !== '1') {
      if (sel) sel.value = v.penaltyType;
      if (pref) pref.textContent = v.penaltyType === 'percent' ? '%' : 'Rs';
    } else if (sel && pref) {
      pref.textContent = sel.value === 'percent' ? '%' : 'Rs';
    }
    if (card.dataset.penaltyValueCustom !== '1') {
      const inp = card.querySelector('.teacher-penalty-value');
      if (inp) inp.value = v.penaltyValue;
    }
    if (card.dataset.bonusCustom !== '1') {
      const inp = card.querySelector('.teacher-bonus');
      if (inp) inp.value = v.bonus;
    }
    refreshAbsenceBadge(card);
  });
}

function persistVariablesLive() {
  const vars = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value) || 0,
  };
  // Variables are persisted to the backend via saveAll() — no localStorage write needed.
}

function wirePayVariableLiveSync() {
  ['var-penalty-type', 'var-penalty-value', 'var-bonus'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const handler = () => {
      if (id === 'var-penalty-type') {
        document.getElementById('var-penalty-prefix').textContent =
          el.value === 'percent' ? '%' : 'Rs';
      }
      syncCardsFromVariables();
      persistVariablesLive();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });
}

// ═══════════════════════════════════════════════
//  STAFF BUCKET SANITIZER
// ═══════════════════════════════════════════════
function _looksNonTeaching(s) {
  if (!s) return false;
  if (s.type === 'Non-Teaching') return true;
  if (s.type === 'Teaching') return false;
  if (s.role || s.job || s.startTime || s.endTime) return true;
  if (s.subjects || s.qualification || s.classes || s.incharge) return false;
  return false;
}
function _sanitizeStaffBuckets() {
  if (!_hasSharedStore()) return;
  const db = getGlobalData();
  if (!db || !db.staff) return;
  const teaching    = Array.isArray(db.staff['Teaching'])    ? db.staff['Teaching']    : [];
  const nonTeaching = Array.isArray(db.staff['Non-Teaching']) ? db.staff['Non-Teaching'] : [];
  const cleanT = [];
  const cleanNT = [...nonTeaching];
  let changed = false;
  teaching.forEach(s => {
    if (_looksNonTeaching(s)) {
      cleanNT.push({ ...s, type: 'Non-Teaching' });
      changed = true;
    } else {
      if (!s.type) changed = true;
      cleanT.push({ ...s, type: s.type || 'Teaching' });
    }
  });
  const stampedNT = cleanNT.map(s => {
    if (!s.type) { changed = true; return { ...s, type: 'Non-Teaching' }; }
    return s;
  });
  if (changed) {
    db.staff['Teaching']    = cleanT;
    db.staff['Non-Teaching'] = stampedNT;
    saveGlobalData(db);
  }
}

// ═══════════════════════════════════════════════
//  CLASS / SECTION RENAME CASCADE
// ═══════════════════════════════════════════════
// Renaming a class or section here used to only ever update this Settings
// row — every student already admitted into that class/section kept the
// OLD name on their own record, so they silently fell out of that class's
// roster, fee totals, and the promotion ladder. This detects a rename at
// save time and rewrites the old name to the new one on every matching
// student record in the backend (the single source of truth — same
// pattern manage-students.js uses, no localStorage involved).
const STUDENTS_API_BASE = 'https://thesoftschool.com/api/students';

/**
 * Compare each class card's/section chip's CURRENT value against the
 * `data-original-*` value stamped on it when the page loaded (see
 * appendClassCard/buildSectionChip). A card/chip with no original value
 * (brand new, never saved before) is never treated as a rename.
 */
function _collectClassSectionRenames() {
  const classRenames   = []; // { from, to }
  const sectionRenames = []; // { classFrom, from, to }  (classFrom = that class's ORIGINAL name)

  document.querySelectorAll('.class-card').forEach(card => {
    const originalName = (card.dataset.originalName || '').trim();
    const nameInput = card.querySelector('.class-name-input');
    const newName = nameInput ? nameInput.value.trim() : '';
    if (originalName && newName && originalName !== newName) {
      classRenames.push({ from: originalName, to: newName });
    }
    // Sections are matched against students by their class's ORIGINAL name,
    // since that's still what's stored on every student record at save time
    // — even if this same save also renames the class itself.
    const classKeyForSections = originalName || newName;

    card.querySelectorAll('.section-chip').forEach(chip => {
      const originalValue = (chip.dataset.originalValue || '').trim();
      const input = chip.querySelector('.section-chip-input');
      const newValue = input ? input.value.trim() : '';
      if (originalValue && newValue && originalValue !== newValue) {
        sectionRenames.push({ classFrom: classKeyForSections, from: originalValue, to: newValue });
      }
    });
  });

  return { classRenames, sectionRenames };
}

/** PUT a full student record back to the backend — same shape the GET returns. */
function _apiUpdateStudent(student, schoolId) {
  return apiRequest(
    `${STUDENTS_API_BASE}/${encodeURIComponent(student.regNo)}?schoolId=${encodeURIComponent(schoolId)}`,
    { method: 'PUT', body: JSON.stringify(student) }
  );
}

/**
 * Walk every student belonging to this school and rewrite any class/section
 * name that was just renamed in Settings. Also updates the graduated-
 * student archive snapshot (graduatedClass/graduatedSection) so the Archive
 * Center's filters stay in step with the school's current class names.
 * Best-effort: reports how many records were updated/failed via a toast,
 * same as the rest of this page.
 */
async function cascadeClassSectionRenames(renames) {
  const { classRenames, sectionRenames } = renames;
  if (!classRenames.length && !sectionRenames.length) return;

  let schoolId;
  try { schoolId = _getSchoolId(); } catch (e) { return; }
  if (!schoolId) return;

  let students;
  try {
    students = await apiRequest(`${STUDENTS_API_BASE}?schoolId=${encodeURIComponent(schoolId)}`);
  } catch (err) {
    console.error('[Settings] Could not load students to cascade the rename:', err);
    showToast('Renamed in Settings, but existing students could not be updated automatically.', 'error');
    return;
  }
  if (!Array.isArray(students) || !students.length) return;

  const classMap = new Map(classRenames.map(r => [r.from, r.to]));
  let updatedCount = 0;
  let failedCount  = 0;

  for (const student of students) {
    let changed = false;
    const originalClass     = student.studentClass;
    const originalGradClass = student.graduatedClass;

    if (originalClass && classMap.has(originalClass)) {
      student.studentClass = classMap.get(originalClass);
      changed = true;
    }
    const sectionRename = sectionRenames.find(r => r.classFrom === originalClass && r.from === student.section);
    if (sectionRename) {
      student.section = sectionRename.to;
      changed = true;
    }

    if (originalGradClass && classMap.has(originalGradClass)) {
      student.graduatedClass = classMap.get(originalGradClass);
      changed = true;
    }
    const gradSectionRename = sectionRenames.find(r => r.classFrom === originalGradClass && r.from === student.graduatedSection);
    if (gradSectionRename) {
      student.graduatedSection = gradSectionRename.to;
      changed = true;
    }

    if (!changed) continue;

    try {
      await _apiUpdateStudent(student, schoolId);
      updatedCount++;
    } catch (err) {
      failedCount++;
      console.error('[Settings] Failed to update student', student.regNo, 'during rename cascade:', err);
    }
  }

  if (updatedCount) {
    showToast(
      `Updated ${updatedCount} student record(s) to match the renamed class/section.` +
      (failedCount ? ` ${failedCount} could not be updated — edit the name again to retry.` : ''),
      failedCount ? 'error' : 'success'
    );
  } else if (failedCount) {
    showToast('Could not update existing students for the rename — edit the name again to retry.', 'error');
  }
}

// ═══════════════════════════════════════════════
//  SAVE ALL  (PUT /api/settings)
// ═══════════════════════════════════════════════
// Called automatically by the auto-save below (there is no Save button any more).
//   opts.silent = true  → triggered while the user is still typing: a field that does not
//                         pass validation yet is skipped quietly instead of showing a toast.
// Returns true when the settings are saved (or nothing changed), false otherwise.
let _lastSavedSig = null;          // payload of the last successful save — skip identical re-saves
let _renameChain  = Promise.resolve(); // rename cascades run one after another, never overlapping

async function saveAll(opts = {}) {
  const say = (msg) => { if (!opts.silent && typeof showToast === 'function') showToast(msg, 'error'); };

  // — Classes —
  const cards   = document.querySelectorAll('.class-card');

  // A class that is already saved must keep a name. Saving with an empty name would
  // quietly delete the class, so wait until it has a name again (or is deleted with ×).
  const blankSaved = Array.from(cards).some(c =>
    (c.dataset.originalName || '').trim() && !c.querySelector('.class-name-input').value.trim());
  if (blankSaved) {
    say('A class name cannot be empty. Type a name, or delete the class with ×.');
    return false;
  }

  // Detect renames BEFORE anything else touches the DOM below, comparing
  // against the data-original-* stamped at load time.
  const pendingRenames = _collectClassSectionRenames();
  const classes = [];
  const snapshot = []; // what each card/chip held at this save, to re-stamp the originals afterwards
  cards.forEach(card => {
    const name = card.querySelector('.class-name-input').value.trim();
    snapshot.push({
      card, name,
      chips: Array.from(card.querySelectorAll('.section-chip')).map(chip => ({
        chip, value: (chip.querySelector('.section-chip-input').value || '').trim(),
      })),
    });
    const fee  = parseFloat(card.querySelector('.fee-input-field').value)  || 0;
    const fund = parseFloat(card.querySelector('.fund-input-field').value) || 0;
    const sections = Array.from(card.querySelectorAll('.section-chip-input'))
      .map(i => i.value.trim())
      .filter(Boolean);
    const seen = new Set();
    const uniqueSections = sections.filter(s => {
      const k = s.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    const subjectSet = card.querySelector('.subject-set-select').dataset.set || '';
    if (name) classes.push({ name, fee, fund, sections: uniqueSections, subjectSet });
  });

  // — Late Fee —
  const lateFee = {
    enabled:     document.getElementById('latefee-enabled').checked,
    deadlineDay: parseInt(document.getElementById('latefee-deadline-day').value, 10) || 0,
    billingCutoffDay: (() => {
      const v = parseInt(document.getElementById('billing-cutoff-day').value, 10);
      return Number.isFinite(v) ? Math.min(Math.max(v, 0), 31) : DEFAULT_LATEFEE.billingCutoffDay;
    })(),
    type:        document.getElementById('latefee-type').value,
    amount:      parseFloat(document.getElementById('latefee-amount').value) || 0,
    grace:       parseInt(document.getElementById('latefee-grace').value, 10) || 0,
    repeat:      document.getElementById('latefee-repeat-enabled').checked,
    interval:    Math.max(1, parseInt(document.getElementById('latefee-interval').value, 10) || 1),
  };

  // — Voucher printing —
  const voucherPrint = _clampVoucherPrint(
    document.getElementById('voucher-copies').value,
    document.getElementById('voucher-pages').value);

  // — School Info —
  const schoolInfo = collectSchoolInfo();

  // SECURITY: schema-validate the school profile fields (same shared
  // library used across every other form in the app) before they're
  // sent to the backend and rendered on every page via `.school-name`
  // etc. Rejects invalid input with a toast instead of saving it.
  const schoolInfoCheck = SSValidate.validate(schoolInfo, {
    name:      SSValidate.rules.name({ required: false, maxLength: 120, label: "School name" }),
    address:   SSValidate.rules.address({ required: false, maxLength: 300, label: "School address" }),
    phone:     SSValidate.rules.phone({ required: false, label: "School phone" }),
    phoneAlt:  SSValidate.rules.phone({ required: false, label: "Alternate phone" }),
    email:     SSValidate.rules.email({ required: false, label: "School email" }),
    website:   SSValidate.rules.text({ required: false, maxLength: 200, label: "Website" }),
    principal: SSValidate.rules.name({ required: false, maxLength: 80, label: "Principal name" }),
    regNo:     SSValidate.rules.id({ required: false, maxLength: 40, label: "Registration number" }),
  });
  if (!schoolInfoCheck.ok) {
    say(Object.values(schoolInfoCheck.errors).find(Boolean));
    return false;
  }
  Object.assign(schoolInfo, schoolInfoCheck.values);

  // — Social media links — (optional; checked before saving, the box shows the full link once it is left)
  const social = {};
  for (const f of SOCIAL_FIELDS) {
    const box = document.getElementById(f.id);
    const link = socialLink(box.value, f.hosts);
    if (link === null) {
      say(Tp('set.socialBad', '{name}: paste the full link of your page, e.g. {example}').replace('{name}', f.name).replace('{example}', f.example));
      return false;
    }
    if (document.activeElement !== box && box.value !== link) box.value = link;
    social[f.key] = link;
  }

  // SECURITY: validate class name / fee / fund the same way (allow-list
  // text + non-negative money) before they're pushed into `classes`.
  const classSchema = {
    name: SSValidate.rules.name({ required: true, maxLength: 60, label: "Class name" }),
    fee:  SSValidate.rules.money({ required: false, max: 10000000, label: "Class fee" }),
    fund: SSValidate.rules.money({ required: false, max: 10000000, label: "Class fund" }),
  };
  for (const cls of classes) {
    const check = SSValidate.validate(cls, classSchema);
    if (!check.ok) {
      say(Object.values(check.errors).find(Boolean));
      return false;
    }
    Object.assign(cls, check.values);
  }

  // — Pay Variables —
  const vars = {
    penaltyType:  document.getElementById('var-penalty-type').value,
    penaltyValue: parseFloat(document.getElementById('var-penalty-value').value) || 0,
    bonus:        parseFloat(document.getElementById('var-bonus').value)          || 0,
  };

  // Build the payload exactly matching the SchoolSettings entity fields.
  const payload = {
    schoolName:      schoolInfo.name,
    schoolAddress:   schoolInfo.address,
    schoolPhone:     schoolInfo.phone,
    schoolPhoneAlt:  schoolInfo.phoneAlt,
    schoolEmail:     schoolInfo.email,
    schoolWebsite:   schoolInfo.website,
    schoolPrincipal: schoolInfo.principal,
    schoolRegNo:     schoolInfo.regNo,
    ...social,

    // NOTE: the New Admission field setup (admissionOptionalFields / admissionFieldConfig) is no
    // longer part of this page. It is edited from Student Management > "Edit Admission Form"
    // and is deliberately NOT sent here, so saving Settings can never overwrite it.

    lateFeeEnabled:     lateFee.enabled,
    lateFeeDeadlineDay: lateFee.deadlineDay,
    billingCutoffDay:   lateFee.billingCutoffDay,
    voucherCopies:      voucherPrint.copies,
    voucherPages:       voucherPrint.pages,
    siblingCombinedPay: !!(document.getElementById('sibling-combined-pay') || {}).checked,
    voucherCopyNames:     JSON.stringify(currentVoucherCopyNames()),
    voucherStudentFields: JSON.stringify(currentVoucherStudentFields()),
    // Left out while the saved settings could not be loaded, so stored choices are never wiped.
    ...(_serverSettings ? {
      voucherTwoPerPage: _twoPerPageOn(),
      voucherPaper: currentVoucherPaper(),
      receiptPaperStudent: currentReceiptPaper('student'),
      receiptPaperStaff: currentReceiptPaper('staff'),
      voucherSortBy: document.getElementById('voucher-sort-by').value || 'random',
      voucherSortClassWise: document.getElementById('voucher-sort-classwise').checked,
    } : {}),
    ...(_serverSettings || _voucherQrImage
      ? { voucherQrEnabled: _voucherQrOn(), voucherQrImage: _voucherQrImage } : {}),
    lateFeeType:        lateFee.type,
    lateFeeAmount:      lateFee.amount,
    lateFeeGrace:       lateFee.grace,
    lateFeeRepeatEnabled: lateFee.repeat,
    lateFeeIntervalDays:  lateFee.interval,

    payPenaltyType:  vars.penaltyType,
    payPenaltyValue: vars.penaltyValue,
    payBonus:        vars.bonus,

    classes: _classesLocalToApi(classes),

    // Sent on every save on purpose: a field left out of this payload is reset to
    // its default by the server (and by local-api.js offline), which would quietly
    // put an Urdu portal back into English.
    language: window.AdminI18n ? window.AdminI18n.getLang() : 'en',
  };

  const hasRenames = pendingRenames.classRenames.length || pendingRenames.sectionRenames.length;
  const sig = JSON.stringify(payload);
  if (sig === _lastSavedSig && !hasRenames) return true; // nothing changed since the last save

  try {
    const saved = await apiSaveAll(payload);
    _serverSettings = saved;
    _mirrorServerSettingsToLocalStorage(saved); // keep local cache + other pages in sync
    _lastSavedSig = sig;

    // A server that has not been updated yet silently drops the QR code: say so, not "Saved".
    if (payload.voucherQrEnabled && saved && saved.voucherQrEnabled === undefined) {
      showToast(Tp('set.vqOldServer', 'The QR code was not saved: the server has to be updated first.'), 'error');
    }

    if (payload.voucherPaper && payload.voucherPaper !== 'a4' && saved && saved.voucherPaper === undefined) {
      showToast(Tp('set.paperOldServer', 'Thermal paper was not saved: the server has to be updated first.'), 'error');
    }

    if (payload.receiptPaperStudent && saved && saved.receiptPaperStudent === undefined && _receiptPaperTouched) {
      showToast(Tp('set.rcptOldServer', 'The receipt paper was not saved: the server has to be updated first.'), 'error');
    }

    showBadge();

    // Re-stamp data-original-name/data-original-value with what was just saved, in place
    // (the cards are NOT rebuilt, so the box the user is typing in keeps its focus).
    // A second rename later in the same visit is then compared against the new names.
    snapshot.forEach(({ card, name, chips }) => {
      if (!card.isConnected || !name) return;     // unnamed new cards were not saved
      card.dataset.originalName = name;
      card.classList.remove('is-new');
      const badge = card.querySelector('.class-badge.new-badge');
      if (badge) { badge.classList.remove('new-badge'); badge.textContent = Ti('set.badgeActive', 'Active'); }
      chips.forEach(({ chip, value }) => {
        if (!chip.isConnected || !value) return;
        chip.dataset.originalValue = value;
        chip.classList.remove('is-new');
      });
    });

    // Cascade any class/section rename to existing student records. Runs only
    // after the settings save succeeds (so we never rename students for a class
    // rename that didn't actually persist). Cascades are chained so a second
    // rename never races the first one.
    if (hasRenames) {
      _renameChain = _renameChain.then(() => cascadeClassSectionRenames(pendingRenames)).catch(() => {});
    }
    return true;
  } catch (err) {
    console.error('[Settings] Auto-save failed:', err);
    showToast('Could not save to the server. Check your connection — your change will be saved on the next edit.', 'error');
    return false;
  }
}

// ═══════════════════════════════════════════════
//  RESET  (POST /api/settings/reset)
// ═══════════════════════════════════════════════
async function resetSettings() {
  const resetConfirmed = await showConfirmDialog(
    'Reset all settings to defaults?',
    { title: 'Reset Settings', confirmLabel: 'Reset', danger: false }
  );
  if (!resetConfirmed) return;
  _autoSavers.forEach(a => a.cancel());   // drop edits that were waiting to auto-save
  try {
    const fresh = await apiResetSettings();
    _lastSavedSig = null;
    _serverSettings = fresh;
    _mirrorServerSettingsToLocalStorage(fresh);

    // Old versions kept the admission-form edits in this browser; clear any leftovers.
    try {
      ['eduflow-admission-field-overrides', 'eduflow-admission-custom-fields', 'eduflow-admission-deleted-fields',
       'eduflow-admission-custom-categories', 'eduflow-admission-fee-modes'].forEach(k => localStorage.removeItem(k));
    } catch (e) { /* ignore */ }

    loadClasses();
    loadLateFee();
    loadVariables();
    loadSchoolInfo();
    renderAttendanceTiming();
    loadPortals();   // portals are kept by a reset; this just re-reads them from the fresh row

    showToast('Settings reset to defaults.', 'success');
  } catch (err) {
    console.error('[Settings] Reset failed:', err);
    showToast('Could not reset settings on the server.', 'error');
  }
}

// ═══════════════════════════════════════════════
//  UI HELPERS
// ═══════════════════════════════════════════════
function showBadge() {
  const b = document.getElementById('saved-badge');
  b.classList.add('show');
  setTimeout(() => b.classList.remove('show'), 2500);
}

function showToast(msg, type = 'success') {
  const t   = document.getElementById('toast');
  const dot = document.getElementById('toast-dot');
  document.getElementById('toast-text').textContent = msg;
  dot.className = 'toast-dot ' + type;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

/* ── Generic in-app confirm dialog (replaces window.confirm) ──
   Reuses the same .modal-overlay / .modal-box visual style as the
   existing delete-confirmation modal, but as its own overlay so it
   doesn't interfere with that modal's dedicated click handlers. */
function showConfirmDialog(message, opts = {}) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.innerHTML = `
      <div class="modal-box">
        <div class="modal-icon"><i class="fas ${opts.danger === false ? 'fa-circle-question' : 'fa-triangle-exclamation'}"></i></div>
        <h3></h3>
        <p></p>
        <div class="modal-actions">
          <button type="button" class="btn-cancel"></button>
          <button type="button" class="${opts.danger === false ? 'btn-danger' : 'btn-danger'}"></button>
        </div>
      </div>`;
    overlay.querySelector('h3').textContent = opts.title || 'Please Confirm';
    overlay.querySelector('p').textContent = message;
    overlay.querySelector('.btn-cancel').textContent = opts.cancelLabel || 'Cancel';
    const confirmBtn = overlay.querySelector('.btn-danger');
    confirmBtn.textContent = opts.confirmLabel || 'Confirm';
    if (opts.danger === false) {
      confirmBtn.style.background = 'var(--accent)';
    }

    document.body.appendChild(overlay);

    function close(result) {
      overlay.remove();
      resolve(result);
    }
    overlay.querySelector('.btn-cancel').addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    overlay.addEventListener('click', e => { if (e.target === overlay) close(false); });
  });
}

// ═══════════════════════════════════════════════
//  STAFF SUB-TABS / SEARCH / COUNTS
// ═══════════════════════════════════════════════
function switchStaffSub(name, btn) {
  document.querySelectorAll('.staff-subpanel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.staff-subtab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('staff-sub-' + name).classList.add('active');
  btn.classList.add('active');
}

function filterStaff(which, query) {
  const gridId  = which === 'teaching' ? 'teacher-grid' : 'nonteaching-grid';
  const emptyId = which === 'teaching' ? 'teaching-empty' : 'nonteaching-empty';
  const q = (query || '').trim().toLowerCase();
  const cards = document.querySelectorAll('#' + gridId + ' .teacher-card');
  let visible = 0;
  cards.forEach(card => {
    const name = (card.querySelector('.teacher-name-input')?.value || '').toLowerCase();
    const subj = (card.querySelector('.teacher-subject-input')?.value || '').toLowerCase();
    const match = !q || name.includes(q) || subj.includes(q);
    card.classList.toggle('is-hidden', !match);
    if (match) visible++;
  });
  const emptyEl = document.getElementById(emptyId);
  if (emptyEl) emptyEl.style.display = (cards.length > 0 && visible === 0) ? 'block' : 'none';
}

function updateStaffCounts() {
  const t  = document.querySelectorAll('#teacher-grid .teacher-card').length;
  const n  = document.querySelectorAll('#nonteaching-grid .teacher-card').length;
  const tc = document.getElementById('teaching-count');
  const nc = document.getElementById('nonteaching-count');
  if (tc) tc.textContent = t;
  if (nc) nc.textContent = n;
}

// ═══════════════════════════════════════════════
//  NON-TEACHING STAFF
// ═══════════════════════════════════════════════
function getSharedNonTeaching() {
  if (_hasSharedStore()) {
    const db = getGlobalData();
    if (db && db.staff && Array.isArray(db.staff['Non-Teaching'])) {
      return db.staff['Non-Teaching'];
    }
  }
  return null;
}
function setSharedNonTeaching(list) {
  if (!_hasSharedStore()) return false;
  const db = getGlobalData();
  db.staff = db.staff || { 'Teaching': [], 'Non-Teaching': [] };
  db.staff['Non-Teaching'] = list;
  saveGlobalData(db);
  return true;
}

function _staffToNonTeacher(s) {
  return {
    id:           s.id || null,
    name:         s.name || '',
    subject:      s.role || s.subjects || s.subject || '',
    salary:       parseFloat(s.salary) || 0,
    penaltyType:  s.penaltyType  ?? undefined,
    penaltyValue: s.penaltyValue ?? undefined,
    bonus:        s.bonus        ?? undefined,
    _linked:      !!s.id,
  };
}

function loadNonTeaching() {
  _sanitizeStaffBuckets();
  const grid = document.getElementById('nonteaching-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const shared = getSharedNonTeaching();
  if (shared && shared.length) {
    shared.forEach(s => appendNonTeachingCard(_staffToNonTeacher(s), false));
    return;
  }

  DEFAULT_NONTEACHING.forEach(t => appendNonTeachingCard(t, false));
}

function appendNonTeachingCard(t = {}, isNew = true) {
  const grid = document.getElementById('nonteaching-grid');
  const vars = getVariables();
  const div  = document.createElement('div');
  div.className = 'teacher-card is-nonteaching' + (isNew ? ' is-new' : '');
  if (t.id) div.dataset.staffId = t.id;

  const salary       = t.salary       ?? 20000;
  const customPType  = t.penaltyType  != null && t.penaltyType  !== '';
  const customPVal   = t.penaltyValue != null && t.penaltyValue !== '';
  const customBonus  = t.bonus        != null && t.bonus        !== '';
  const penaltyType  = customPType ? t.penaltyType  : vars.penaltyType;
  const penaltyValue = customPVal  ? t.penaltyValue : vars.penaltyValue;
  const bonus        = customBonus ? t.bonus        : vars.bonus;

  const linkedBadge = t.id
    ? `<span class="teacher-badge" style="background:var(--blue-light);color:#1d4ed8;margin-left:6px;" title="Synced from Staff Management"><i class="fas fa-link"></i> ${SSX.esc(t.id)}</span>`
    : '';

  div.innerHTML = `
    <button class="delete-card-btn" title="Remove staff member">
      <i class="fas fa-times"></i>
    </button>
    <div class="teacher-card-header">
      <div class="teacher-avatar"><i class="fas fa-user-cog"></i></div>
      <span class="teacher-badge ${isNew ? 'new-badge' : ''}">${isNew ? 'New' : 'Active'}</span>
      ${linkedBadge}
    </div>
    <input type="text" class="teacher-name-input" value="${SSX.esc(t.name || '')}" placeholder="Staff full name">
    <input type="text" class="teacher-subject-input" value="${SSX.esc(t.subject || '')}" placeholder="Role (e.g. Accountant, Driver)">

    <div class="pay-grid">
      <div>
        <div class="pay-label">Monthly Salary</div>
        <div class="input-prefix-wrap">
          <span class="input-prefix">Rs</span>
          <input type="number" class="pay-input teacher-salary" value="${salary}" min="0" style="padding-left:28px;">
        </div>
      </div>
      <div>
        <div class="pay-label">Leave Penalty <span class="var-src-tag var-src-penaltyType">(src: pay variable)</span></div>
        <select class="penalty-type-select teacher-penalty-type">
          <option value="percent" ${penaltyType === 'percent' ? 'selected' : ''}>% per day</option>
          <option value="fixed"   ${penaltyType === 'fixed'   ? 'selected' : ''}>Rs per day</option>
        </select>
      </div>
    </div>

    <div class="penalty-section">
      <div class="penalty-section-title"><i class="fas fa-calendar-times" style="margin-right:4px;color:var(--red);"></i>Absence Deduction &amp; Attendance Bonus</div>
      <div class="pay-grid">
        <div>
          <div class="pay-label">Deduction Value <span class="var-src-tag var-src-penaltyValue">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix teacher-penalty-prefix">${penaltyType === 'percent' ? '%' : 'Rs'}</span>
            <input type="number" class="pay-input teacher-penalty-value" value="${penaltyValue}" min="0" step="0.5" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Per day of leave taken</div>
        </div>
        <div>
          <div class="bonus-label-row"><i class="fas fa-star"></i> Full-Attendance Bonus <span class="var-src-tag var-src-bonus">(src: pay variable)</span></div>
          <div class="input-prefix-wrap">
            <span class="input-prefix">Rs</span>
            <input type="number" class="pay-input teacher-bonus" value="${bonus}" min="0" style="padding-left:28px;">
          </div>
          <div class="var-hint" style="font-size:11px;color:var(--text-light);margin-top:4px;">Paid if zero absences</div>
        </div>
      </div>
    </div>
  `;

  div.querySelector('.delete-card-btn').addEventListener('click', () => {
    openDeleteModal(div, 'nonteaching');
  });
  div.querySelector('.teacher-penalty-type').addEventListener('change', function () {
    div.querySelector('.teacher-penalty-prefix').textContent = this.value === 'percent' ? '%' : 'Rs';
    refreshAbsenceBadge(div);
  });
  ['teacher-salary', 'teacher-penalty-value'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => refreshAbsenceBadge(div));
  });
  ['teacher-name-input', 'teacher-subject-input'].forEach(cls => {
    const el = div.querySelector('.' + cls);
    if (el) el.addEventListener('input', () => {
      const q = document.getElementById('nonteaching-search')?.value || '';
      filterStaff('nonteaching', q);
    });
  });

  _attachVarSync(div, 'penaltyType',  customPType);
  _attachVarSync(div, 'penaltyValue', customPVal);
  _attachVarSync(div, 'bonus',        customBonus);

  grid.appendChild(div);
  updateStaffCounts();

  if (t.id) {
    injectAbsenceBadge(div, salary, penaltyType, penaltyValue, t.id);
  }

  return div;
}

function addNonTeachingCard() {
  if (_hasSharedStore()) {
    const shared  = getSharedNonTeaching() || [];
    const newId   = 'NTS-' + Math.floor(1000 + Math.random() * 9000);
    const newStaff = {
      id: newId, name: '', role: '', gender: 'Other',
      salary: 20000, joined: new Date().toISOString().slice(0, 10),
      cnic: '', phone: '', address: '',
      fines: 0, securityTotal: 0, securityMonthly: 0, securityCollected: 0,
    };
    shared.push(newStaff);
    setSharedNonTeaching(shared);
    const card = appendNonTeachingCard(_staffToNonTeacher(newStaff), true);
    card.querySelector('.teacher-name-input').focus();
    return;
  }
  const card = appendNonTeachingCard({}, true);
  card.querySelector('.teacher-name-input').focus();
}

function saveNonTeaching() {
  const cards = document.querySelectorAll('#nonteaching-grid .teacher-card');
  const list  = [];
  const sharedList = getSharedNonTeaching();
  const sharedById = {};
  if (sharedList) sharedList.forEach(s => { sharedById[s.id] = s; });
  const updatedShared = [];

  cards.forEach(card => {
    const name  = card.querySelector('.teacher-name-input').value.trim();
    const role  = card.querySelector('.teacher-subject-input').value.trim();
    const sal   = parseFloat(card.querySelector('.teacher-salary').value)        || 0;
    const ptype = card.querySelector('.teacher-penalty-type').value;
    const pval  = parseFloat(card.querySelector('.teacher-penalty-value').value) || 0;
    const bon   = parseFloat(card.querySelector('.teacher-bonus').value)         || 0;
    if (!name) return;

    const ptCust = card.dataset.penaltyTypeCustom === '1';
    const pvCust = card.dataset.penaltyValueCustom === '1';
    const bnCust = card.dataset.bonusCustom === '1';
    list.push({
      name, subject: role, salary: sal,
      penaltyType:  ptCust ? ptype : null,
      penaltyValue: pvCust ? pval  : null,
      bonus:        bnCust ? bon   : null,
    });

    if (sharedList) {
      const staffId = card.dataset.staffId;
      const base = (staffId && sharedById[staffId]) ? sharedById[staffId] : {
        id: 'NTS-' + Math.floor(1000 + Math.random() * 9000),
        gender: 'Other', joined: new Date().toISOString().slice(0, 10),
        cnic: '', phone: '', address: '', fines: 0,
        securityTotal: 0, securityMonthly: 0, securityCollected: 0,
      };
      updatedShared.push({
        ...base, name, role, type: 'Non-Teaching', salary: sal,
        penaltyType:  ptCust ? ptype : null,
        penaltyValue: pvCust ? pval  : null,
        bonus:        bnCust ? bon   : null,
      });
    }
  });
  // Non-teaching list is saved to backend via saveAll() — no localStorage write needed.
  if (sharedList) setSharedNonTeaching(updatedShared);
}

// Keep teaching counts/search live as cards are added
const _origAppendTeacherCard = appendTeacherCard;
appendTeacherCard = function (t, isNew) {
  const card = _origAppendTeacherCard(t, isNew);
  if (card) {
    ['teacher-name-input', 'teacher-subject-input'].forEach(cls => {
      const el = card.querySelector('.' + cls);
      if (el) el.addEventListener('input', () => {
        const q = document.getElementById('teaching-search')?.value || '';
        filterStaff('teaching', q);
      });
    });
  }
  updateStaffCounts();
  return card;
};
// ═══════════════════════════════════════════════
//  Attendance Setting (auto-save times + daily absent notice)
//  Two daily auto-save times: the first slot auto-saves
//  Staff attendance, the second slot auto-saves Student
//  attendance (see attendance.js's triggerSave()).
// ═══════════════════════════════════════════════
const ATT_TIMING_KEY = 'edu_attendance_timing';

// Optional: point this at your real DB endpoint. If blank, only localStorage
// is updated (eduflow-db → attendance.autoSaves[]) so the app keeps working.
const ATTENDANCE_DB_ENDPOINT = ''; // e.g. 'https://your-api.example.com/attendance/auto-save'

const DEFAULT_ATT_TIMING = {
  first:  { hour: 10, minute: 0, meridiem: 'AM', enabled: true },
  second: { hour: 2,  minute: 0, meridiem: 'PM', enabled: true },
};

function loadAttendanceTiming() {
  const s = _serverSettings || {};
  return {
    dailyAbsentNotify: s.dailyAbsentNotify === true,
    first:  Object.assign({}, DEFAULT_ATT_TIMING.first,  {
      hour:     s.autosave1Hour     ?? DEFAULT_ATT_TIMING.first.hour,
      minute:   s.autosave1Minute   ?? DEFAULT_ATT_TIMING.first.minute,
      meridiem: s.autosave1Meridiem ?? DEFAULT_ATT_TIMING.first.meridiem,
      enabled:  s.autosave1Enabled  ?? DEFAULT_ATT_TIMING.first.enabled,
    }),
    second: Object.assign({}, DEFAULT_ATT_TIMING.second, {
      hour:     s.autosave2Hour     ?? DEFAULT_ATT_TIMING.second.hour,
      minute:   s.autosave2Minute   ?? DEFAULT_ATT_TIMING.second.minute,
      meridiem: s.autosave2Meridiem ?? DEFAULT_ATT_TIMING.second.meridiem,
      enabled:  s.autosave2Enabled  ?? DEFAULT_ATT_TIMING.second.enabled,
    }),
  };
}

function renderAttendanceTiming() {
  const t = loadAttendanceTiming();
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const check = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

  set('autosave1-hour',     t.first.hour);
  set('autosave1-minute',   t.first.minute);
  set('autosave1-meridiem', t.first.meridiem);
  check('autosave1-enabled', t.first.enabled);

  set('autosave2-hour',     t.second.hour);
  set('autosave2-minute',   t.second.minute);
  set('autosave2-meridiem', t.second.meridiem);
  check('autosave2-enabled', t.second.enabled);
  check('absent-notify-enabled', t.dailyAbsentNotify);
}

function _readTimingSlot(prefix) {
  const h   = parseInt(document.getElementById(prefix + '-hour').value, 10);
  const m   = parseInt(document.getElementById(prefix + '-minute').value, 10);
  const mer = document.getElementById(prefix + '-meridiem').value;
  const en  = document.getElementById(prefix + '-enabled').checked;
  if (isNaN(h) || h < 1 || h > 12) throw new Error('Hour must be between 1 and 12');
  if (isNaN(m) || m < 0 || m > 59) throw new Error('Minutes must be between 0 and 59');
  return { hour: h, minute: m, meridiem: mer, enabled: en };
}

async function saveAttendanceTiming(opts = {}) {
  const status = document.getElementById('timing-status');
  let timing;
  try {
    timing = {
      first:  _readTimingSlot('autosave1'),
      second: _readTimingSlot('autosave2'),
    };
  } catch (e) {
    if (status) status.textContent = '⚠ ' + e.message;
    return;
  }

  const payload = {
    autosave1Hour:     timing.first.hour,
    autosave1Minute:   timing.first.minute,
    autosave1Meridiem: timing.first.meridiem,
    autosave1Enabled:  timing.first.enabled,
    autosave2Hour:     timing.second.hour,
    autosave2Minute:   timing.second.minute,
    autosave2Meridiem: timing.second.meridiem,
    autosave2Enabled:  timing.second.enabled,
    dailyAbsentNotify: !!(document.getElementById('absent-notify-enabled') || {}).checked,
  };

  try {
    const saved = await apiSaveTiming(payload);
    _serverSettings = saved;

    if (status) {
      status.textContent = '✓ Saved.';
      setTimeout(() => { if (status.textContent === '✓ Saved.') status.textContent = ''; }, 2500);
    }
    showBadge();
    window.dispatchEvent(new CustomEvent('eduflow-attendance-timing-changed', { detail: timing }));
  } catch (e) {
    if (status) status.textContent = '⚠ ' + e.message;
    if (!opts.silent && typeof showToast === 'function') showToast('Could not save attendance settings to the server.', 'error');
  }
}

// ── Scheduler ─────────────────────────────────────
function _to24Hour(hour, meridiem) {
  let h = hour % 12;
  if (meridiem === 'PM') h += 12;
  return h;
}
function _msUntil(hour24, minute) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour24, minute, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target - now;
}

// NOTE: this scheduler is not started anywhere on this page (nothing calls
// scheduleAttendanceAutoSaves()) and is kept only as a reference/fallback.
// The auto-save that actually runs lives in attendance.js's
// initAutoSaveScheduler(), which is the one running while the Attendance
// page is open. Slot "first" = Staff Attendance, slot "second" = Student
// Attendance — see the matching split in attendance.js's triggerSave().
let _attAutoSaveTimers = [];
function scheduleAttendanceAutoSaves() {
  _attAutoSaveTimers.forEach(clearTimeout);
  _attAutoSaveTimers = [];

  const t = loadAttendanceTiming();
  [['first', t.first], ['second', t.second]].forEach(([label, slot]) => {
    if (!slot.enabled) return;
    const h24 = _to24Hour(slot.hour, slot.meridiem);
    const delay = _msUntil(h24, slot.minute);
    const id = setTimeout(async function fire() {
      await runAttendanceAutoSave(label, slot);
      // reschedule for next day
      _attAutoSaveTimers.push(setTimeout(fire, 24 * 60 * 60 * 1000));
    }, delay);
    _attAutoSaveTimers.push(id);
  });
}

async function runAttendanceAutoSave(label, slot) {
  const today = new Date().toISOString().slice(0, 10);
  const attendanceType = label === 'first' ? 'staff' : 'student';
  const snapshot = {
    date: today,
    slot: label,
    type: attendanceType,
    time: `${slot.hour}:${String(slot.minute).padStart(2, '0')} ${slot.meridiem}`,
    savedAt: new Date().toISOString(),
  };

  // Push to real database if endpoint configured
  if (ATTENDANCE_DB_ENDPOINT) {
    try {
      await fetch(ATTENDANCE_DB_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
    } catch (err) {
      console.warn('[Attendance] Auto-save network error:', err);
    }
  }
  console.log(`[Attendance] Auto-saved ${attendanceType} (${label}) at`, snapshot.time);
}

// Hook into DOM ready — render inputs and start schedulers
// NOTE: renderAttendanceTiming() is called from the main DOMContentLoaded
// handler above, after loadSettingsFromServer() resolves, so the Timing
// tab reflects the backend rather than a possibly-stale local cache.
//
// Actually *executing* the auto-save (clicking the real Staff/Student Save
// buttons and writing attendance to the database) happens over in
// attendance.js, which fetches these same autosave1/autosave2 values from
// the backend (GET /api/settings/{schoolId}) whenever the Attendance page
// loads or this page dispatches 'eduflow-attendance-timing-changed'. That
// keeps a single source of truth: whatever time is saved here in Settings
// is exactly what the Attendance page acts on — slot 1 for staff, slot 2
// for student.

// ═══════════════════════════════════════════════
//  AUTO-SAVE  —  there is no Save button on this page.
//  • checkbox / dropdown / leaving a box (change)  → saved right away
//  • typing in a box (input)                        → saved ~1 s after the last key
//  • class & section NAMES and the teacher password → saved only when the box is left
//    (a half-typed class name would otherwise be cascaded onto every student, and a
//     half-typed password would become the real one)
//  Saves never overlap: a change made while a save is running is saved right after it.
// ═══════════════════════════════════════════════
const AUTOSAVE_TYPING_DELAY = 1000;
const _autoSavers = [];

function makeAutoSaver(label, fn) {
  let timer = null, running = false, again = null;
  async function run(opts) {
    clearTimeout(timer); timer = null;
    if (running) {                                   // queue one more run; a loud one wins over a silent one
      again = (again && !again.silent) ? again : (opts || {});
      return;
    }
    running = true;
    try { await fn(opts || {}); }
    catch (e) { console.error('[Settings] auto-save (' + label + ') failed:', e); }
    finally {
      running = false;
      if (again) { const o = again; again = null; run(o); }
    }
  }
  const saver = {
    schedule(delay = 150, opts = {}) { clearTimeout(timer); timer = setTimeout(() => run(opts), delay); },
    flush()   { if (timer) run({ silent: true }); },   // run a waiting save now (page is being left)
    pending() { return !!timer || running; },
    cancel()  { clearTimeout(timer); timer = null; again = null; },
  };
  _autoSavers.push(saver);
  return saver;
}

const mainAutoSave   = makeAutoSaver('settings',   (o) => saveAll(o));
const timingAutoSave = makeAutoSaver('attendance', (o) => saveAttendanceTiming(o));
const waAutoSave     = makeAutoSaver('whatsapp',   (o) => window.waSaveConfig && window.waSaveConfig(o));

const _isField = (t) => t && t.matches && t.matches('input, textarea, select');
const _isToggle = (t) => t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio';

/** Auto-save every field inside `root` through `saver`. */
function wireAutoSave(root, saver, { onlyOnLeave = () => false, ignore = () => false, typingDelay = AUTOSAVE_TYPING_DELAY } = {}) {
  if (!root) return;
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (!_isField(t) || ignore(t) || _isToggle(t) || onlyOnLeave(t)) return;  // toggles are handled by 'change'
    saver.schedule(typingDelay, { silent: true });
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (!_isField(t) || ignore(t)) return;
    saver.schedule(150, { silent: false });
  });
}

function initAutoSave() {
  const $id = (id) => document.getElementById(id);

  // School info, classes & fees, Fees & Finance (Student Fees + Staff Pay) — one settings record.
  const nameBox = (t) => t.matches('.class-name-input, .section-chip-input');
  ['tab-schoolinfo', 'tab-classes', 'tab-finance'].forEach(id =>
    wireAutoSave($id(id), mainAutoSave, { onlyOnLeave: nameBox }));
  // Pressing Enter in a class / section name box finishes it (and so saves it).
  const classGrid = $id('class-grid');
  if (classGrid) classGrid.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && nameBox(e.target)) { e.preventDefault(); e.target.blur(); }
  });

  // Attendance setting.
  wireAutoSave($id('tab-attendance-timing'), timingAutoSave);

  // WhatsApp automatic messages (the test-message number is not a setting).
  wireAutoSave($id('wa-config-card'), waAutoSave, { typingDelay: 1200 });

  // Teacher portal password: saved when the box is left or Enter is pressed.
  const pwd = $id('tl-password');
  if (pwd) {
    pwd.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pwd.blur(); } });
    pwd.addEventListener('change', () => { if (pwd.value.trim()) saveTeacherDefaultPassword(); });
  }

  // Leaving the page: save anything still waiting, and warn while a save is in progress.
  const flushAll = () => _autoSavers.forEach(a => a.flush());
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  window.addEventListener('beforeunload', (e) => {
    if (document.activeElement && _isField(document.activeElement)) document.activeElement.blur(); // commit the box being typed in
    flushAll();
    if (_autoSavers.some(a => a.pending())) { e.preventDefault(); e.returnValue = ''; }
  });
}
document.addEventListener('DOMContentLoaded', initAutoSave);

// ═══════════════════════════════════════════════
//  BACKUP  —  Settings > Backup
//
//  Export Backup → dialog with two choices:
//    • Backup to Google Drive  — needs the user's Google account. If they are not
//      signed in, the dialog asks them to sign in first, then uploads the file
//      to a "SoftSchool Backups" folder in their Drive.
//    • Local Backup            — saves the file on this device.
//
//  WHAT IS IN THE BACKUP (one .softschool-backup.json file):
//    online school  → everything on the server (GET /api/backup): students, staff,
//                     attendance, finance, exams, settings, sessions, announcements, diary
//    offline school → everything in the phone's database (SoftSchoolBackup in local-api.js)
//    hybrid school  → both of the above
//  The file keeps the same "app"/"schoolId"/"tables" fields the phone's existing
//  restore reads, so a backup made here can still be restored on the phone.
//
//  GOOGLE SIGN-IN SETUP (once):
//    1. Google Cloud Console → enable "Google Drive API".
//    2. OAuth consent screen → add the scope .../auth/drive.file.
//    3. Credentials → OAuth client ID, type "Web application"; add the site's
//       address (e.g. https://thesoftschool.com) to "Authorised JavaScript origins".
//    4. Put that client ID in GOOGLE_CLIENT_ID below.
//    5. Android app only: install @capgo/capacitor-social-login (npm i, npx cap sync)
//       and create an "Android" OAuth client with the app's package name + SHA-1.
//       Google does not allow its sign-in page inside the app's WebView, so the app
//       uses that native plugin instead.
// ═══════════════════════════════════════════════
const GOOGLE_CLIENT_ID   = '84054874759-fbmvumb1c18gjvahhtm9kjktth4hfmlv.apps.googleusercontent.com';   // ← "Web application" OAuth client ID, e.g. 1234-abcd.apps.googleusercontent.com
const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';   // only files this app creates
const BACKUP_API_URL     = 'https://thesoftschool.com/api/backup';
const DRIVE_FOLDER_NAME  = 'SoftSchool Backups';
const GOOGLE_ACCOUNT_KEY = 'softschool_google_account';   // { email, name } — remembered so the page can show it
const GOOGLE_TOKEN_KEY   = 'softschool_google_token';     // { token, expiresAt } — sessionStorage only

/** Translated text with {name} placeholders filled in; English fallback if the key is missing. */
function _bt(key, fallback, vars) {
  let s = '';
  try {
    if (window.AdminI18n && typeof AdminI18n.t === 'function') s = AdminI18n.t(key, vars) || '';
  } catch (e) { s = ''; }
  if (!s || s === key) {
    s = fallback;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  }
  return s;
}

function _backupMode() {
  try { return window.SoftSchoolMode && window.SoftSchoolMode.get ? window.SoftSchoolMode.get() : null; }
  catch (e) { return null; }
}

function _isNativeApp() {
  try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  catch (e) { return false; }
}

// ───────────── the dialog ─────────────
function showBackupView(name) {
  ['choose', 'signin', 'busy', 'done'].forEach(v => {
    const el = document.getElementById('backup-view-' + v);
    if (el) el.hidden = v !== name;
  });
}

let _backupBusy = false;

function openBackupExport() {
  showBackupView('choose');
  document.getElementById('backup-export-modal').classList.add('active');
  googleLoadScript().catch(() => {});   // so the sign-in popup can open straight from the click
}

function closeBackupExport() {
  if (_backupBusy) return;               // do not hide a backup that is still running
  document.getElementById('backup-export-modal').classList.remove('active');
  showBackupView('choose');
}

function _backupProgress(text) {
  showBackupView('busy');
  const el = document.getElementById('backup-busy-text');
  if (el) el.textContent = text;
}

function _backupResult(ok, text) {
  const icon = document.getElementById('backup-done-icon');
  if (icon) {
    icon.className = 'backup-done-icon' + (ok ? '' : ' is-error');
    icon.innerHTML = ok ? '<i class="fas fa-circle-check"></i>' : '<i class="fas fa-circle-exclamation"></i>';
  }
  const el = document.getElementById('backup-done-text');
  if (el) el.textContent = text;
  showBackupView('done');
}

// ───────────── Google account ─────────────
function _googleAccount() {
  try { return JSON.parse(localStorage.getItem(GOOGLE_ACCOUNT_KEY) || 'null'); } catch (e) { return null; }
}

function _googleToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(GOOGLE_TOKEN_KEY) || 'null');
    return t && t.token && t.expiresAt - 60000 > Date.now() ? t.token : null;   // 1 minute margin
  } catch (e) { return null; }
}

function _saveGoogleSession(token, expiresInSec, account) {
  try {
    sessionStorage.setItem(GOOGLE_TOKEN_KEY, JSON.stringify({ token, expiresAt: Date.now() + (Number(expiresInSec) || 3600) * 1000 }));
    if (account) localStorage.setItem(GOOGLE_ACCOUNT_KEY, JSON.stringify(account));
  } catch (e) { /* storage full / blocked: sign-in still works for this action */ }
  refreshGoogleAccountUI();
}

function _clearGoogleSession() {
  try { sessionStorage.removeItem(GOOGLE_TOKEN_KEY); localStorage.removeItem(GOOGLE_ACCOUNT_KEY); } catch (e) {}
  refreshGoogleAccountUI();
}

/** Signed in = a Google account is connected AND its access is still valid. */
function isGoogleSignedIn() {
  return !!(_googleAccount() && _googleToken());
}

function refreshGoogleAccountUI() {
  const acc = _googleAccount();
  const status = document.getElementById('backup-account-status');
  const btnIn = document.getElementById('backup-account-signin');
  const btnOut = document.getElementById('backup-account-signout');
  const box = document.getElementById('backup-account');
  if (!status) return;
  if (acc && acc.email) {
    status.removeAttribute('data-i18n');
    status.textContent = _bt('set.googleSignedInAs', 'Signed in as {email}', { email: acc.email });
    if (box) box.classList.add('is-connected');
    if (btnIn) btnIn.hidden = true;
    if (btnOut) btnOut.hidden = false;
  } else {
    status.setAttribute('data-i18n', 'set.googleNotSignedIn');
    status.textContent = _bt('set.googleNotSignedIn', 'Not signed in. Sign in to back up to Google Drive.');
    if (box) box.classList.remove('is-connected');
    if (btnIn) btnIn.hidden = false;
    if (btnOut) btnOut.hidden = true;
  }
}

let _gisScript = null;
/** Loads Google Identity Services (web only). */
function googleLoadScript() {
  if (_isNativeApp()) return Promise.resolve();
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (_gisScript) return _gisScript;
  _gisScript = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { _gisScript = null; reject(new Error(_bt('set.googleLoadFail', 'Could not reach Google. Check your internet connection.'))); };
    document.head.appendChild(s);
  });
  return _gisScript;
}

async function _fetchGoogleProfile(token) {
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const p = await r.json();
    return p && p.email ? { email: p.email, name: p.name || '' } : null;
  } catch (e) { return null; }
}

/** Opens Google's sign-in. Must be called straight from a click (popup blockers). */
async function googleSignIn() {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error(_bt('set.googleNotConfigured', 'Google sign-in is not set up yet. Add the Google client ID in settings.js.'));
  }

  // ── Android / iOS app: native Google sign-in (@capgo/capacitor-social-login) ──
  if (_isNativeApp()) {
    const SL = window.Capacitor.Plugins && window.Capacitor.Plugins.SocialLogin;
    if (!SL) throw new Error(_bt('set.googleAppUpdate', 'Google sign-in needs the latest version of the app.'));
    await SL.initialize({ google: { webClientId: GOOGLE_CLIENT_ID, mode: 'online' } });
    const res = await SL.login({ provider: 'google', options: { scopes: ['email', 'profile', GOOGLE_DRIVE_SCOPE] } });
    const r = (res && res.result) || {};
    const token = r.accessToken && r.accessToken.token;
    if (!token) throw new Error(_bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.'));
    const prof = r.profile || {};
    const account = prof.email ? { email: prof.email, name: prof.name || '' } : await _fetchGoogleProfile(token);
    _saveGoogleSession(token, 3600, account || { email: '', name: '' });
    return token;
  }

  // ── website / browser: Google Identity Services token popup ──
  await googleLoadScript();
  const known = _googleAccount();
  const resp = await new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile ' + GOOGLE_DRIVE_SCOPE,
      hint: known && known.email ? known.email : undefined,
      callback: (r) => {
        if (r && r.access_token) resolve(r);
        else reject(new Error(_bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.')));
      },
      error_callback: (err) => {
        const cancelled = err && (err.type === 'popup_closed' || err.type === 'popup_failed_to_open');
        reject(new Error(cancelled
          ? _bt('set.googleSignInCancelled', 'Google sign-in was closed before it finished.')
          : _bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.')));
      },
    });
    client.requestAccessToken({ prompt: known ? '' : 'consent' });
  });
  if (google.accounts.oauth2.hasGrantedAllScopes && !google.accounts.oauth2.hasGrantedAllScopes(resp, GOOGLE_DRIVE_SCOPE)) {
    throw new Error(_bt('set.googleDriveDenied', 'Please allow access to Google Drive so the backup can be saved there.'));
  }
  const account = await _fetchGoogleProfile(resp.access_token);
  _saveGoogleSession(resp.access_token, resp.expires_in, account || known || { email: '', name: '' });
  return resp.access_token;
}

async function googleSignInFromPage() {
  try {
    await googleSignIn();
    showToast(_bt('set.googleSignedIn', 'Signed in to Google.'), 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

/** Forgets the Google account on THIS device only. It does not take back Google's permission,
 *  because that would also stop the school's daily backup (turn that off with its own button). */
async function googleSignOut() {
  _clearGoogleSession();
  try {
    if (_isNativeApp()) {
      const SL = window.Capacitor.Plugins && window.Capacitor.Plugins.SocialLogin;
      if (SL) await SL.logout({ provider: 'google' });
    }
  } catch (e) { /* already signed out locally */ }
  showToast(_bt('set.googleSignedOut', 'Signed out of Google.'), 'success');
}

// ───────────── building the backup ─────────────
function _backupFileName(schoolId) {
  const d = new Date(), p = n => ('0' + n).slice(-2);
  return (schoolId || 'school') + '-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.softschool-backup.json';
}

/** Collects every record of the school into one object (see the notes at the top of this block). */
async function buildFullBackup() {
  const schoolId = _getSchoolId();
  if (!schoolId) throw new Error(_bt('set.backupLogin', 'Please log in again, then try the backup.'));
  const mode = _backupMode();
  const useDevice = (mode === 'offline' || mode === 'hybrid') && window.SoftSchoolBackup;
  const useServer = mode !== 'offline';

  let server = null, device = null, serverError = null;
  if (useServer) {
    try {
      const res = await fetch(`${BACKUP_API_URL}?schoolId=${encodeURIComponent(schoolId)}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(res.status === 401 ? _bt('set.backupLogin', 'Please log in again, then try the backup.')
                                                      : _bt('set.backupServerFail', 'Could not get the school data from the server ({status}).', { status: res.status }));
      server = await res.json();
    } catch (e) {
      serverError = e;
    }
  }
  if (useDevice) device = await window.SoftSchoolBackup.export();

  if (!server && !device) {
    throw serverError || new Error(_bt('set.backupNoData', 'There was no school data to back up.'));
  }

  const backup = {
    app: 'softschool-backup',
    format: 2,
    schoolId,
    createdAt: new Date().toISOString(),
    mode: mode || 'online',
    counts: (server && server.counts) || (device && device.counts) || {},
    data: server ? server.data : null,          // the server's records (online + hybrid)
    tables: device ? device.tables : {},        // the phone's database (offline + hybrid)
  };
  if (device) backup.schemaVersion = device.schemaVersion;
  return { backup, partial: !!(useServer && !server) };
}

function _markBackupDone() {
  try { localStorage.setItem('softschool_last_backup_' + _getSchoolId(), String(Date.now())); } catch (e) {}
}

function _countsText(c) {
  c = c || {};
  return _bt('set.backupCounts', '{students} students, {staff} staff', { students: c.students || 0, staff: c.staff || 0 });
}

// ───────────── Backup to Google Drive ─────────────
async function _driveRequest(url, token, opts = {}) {
  const res = await fetch(url, Object.assign({}, opts, {
    headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}),
  }));
  if (res.status === 401) {
    _clearGoogleSession();
    const e = new Error(_bt('set.googleExpired', 'Your Google sign-in has expired. Please sign in again.'));
    e.needsSignIn = true;
    throw e;
  }
  if (!res.ok) {
    // Google explains a refusal in the body: { error: { message, errors: [{ reason }] } }
    let reason = '', detail = '';
    try {
      const body = await res.json();
      const err = (body && body.error) || {};
      reason = (err.errors && err.errors[0] && err.errors[0].reason) || err.status || '';
      detail = err.message || '';
      if (!reason && Array.isArray(err.details)) {
        const info = err.details.find(d => d && d.reason);
        if (info) reason = info.reason;
      }
    } catch (e) { /* body was not JSON */ }
    const r = String(reason);
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(r) || /has not been used|is disabled/i.test(detail)) {
      throw new Error(_bt('set.driveApiOff', 'The Google Drive API is turned off in your Google Cloud project. Turn it on (APIs & Services > Library > Google Drive API > Enable), wait a few minutes, then try again.'));
    }
    if (/insufficientPermissions|insufficientScopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(r)) {
      _clearGoogleSession();
      const e = new Error(_bt('set.driveNoPermission', 'Google Drive permission was not given. Sign in again and tick the Google Drive box on Google\'s screen.'));
      e.needsSignIn = true;
      throw e;
    }
    if (/storageQuotaExceeded/i.test(r)) {
      throw new Error(_bt('set.driveFull', 'Your Google Drive is full. Free some space, then try again.'));
    }
    let msg = _bt('set.driveFail', 'Google Drive did not accept the backup ({status}).', { status: res.status });
    if (detail) msg += ' ' + detail;
    throw new Error(msg);
  }
  return res;
}

async function _driveFolderId(token) {
  const q = `name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const list = await (await _driveRequest(
    'https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&q=' + encodeURIComponent(q), token)).json();
  if (list.files && list.files.length) return list.files[0].id;
  const made = await (await _driveRequest('https://www.googleapis.com/drive/v3/files?fields=id', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  })).json();
  return made.id;
}

/** Resumable upload: works for large schools too (a simple upload is limited to 5 MB). */
async function _driveUpload(token, name, text) {
  const folderId = await _driveFolderId(token);
  const start = await _driveRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/json', parents: [folderId] }),
  });
  const uploadUrl = start.headers.get('Location');
  if (!uploadUrl) throw new Error(_bt('set.driveFail', 'Google Drive did not accept the backup ({status}).', { status: start.status }));
  const done = await _driveRequest(uploadUrl, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: new Blob([text], { type: 'application/json' }),
  });
  return done.json();
}

async function _runDriveBackup(token) {
  _backupBusy = true;
  try {
    _backupProgress(_bt('set.backupPreparing', 'Collecting all school records…'));
    const { backup, partial } = await buildFullBackup();
    const name = _backupFileName(backup.schoolId);
    _backupProgress(_bt('set.backupUploading', 'Uploading to Google Drive…'));
    await _driveUpload(token, name, JSON.stringify(backup));
    _markBackupDone();
    const acc = _googleAccount();
    let msg = _bt('set.backupDriveDone', 'Backup saved to Google Drive ({folder}) for {email}: {counts}.',
      { folder: DRIVE_FOLDER_NAME, email: (acc && acc.email) || 'Google', counts: _countsText(backup.counts) });
    if (partial) msg += ' ' + _bt('set.backupPartial', 'The server could not be reached, so only the data on this device was included.');
    _backupBusy = false;
    _backupResult(true, msg);
  } catch (e) {
    _backupBusy = false;
    if (e && e.needsSignIn) { showBackupView('signin'); showToast(e.message, 'error'); return; }
    _backupResult(false, (e && e.message) || _bt('set.backupFailed', 'The backup could not be made.'));
  }
}

/** "Backup to Google Drive": sign in first if needed, then upload. */
function backupToGoogleDrive() {
  if (_backupBusy) return;
  const token = isGoogleSignedIn() ? _googleToken() : null;
  if (!token) { showBackupView('signin'); return; }
  _runDriveBackup(token);
}

/** The "Sign in with Google" button inside the dialog: sign in, then carry on with the backup. */
async function googleSignInThenBackup() {
  if (_backupBusy) return;
  let token;
  try {
    token = await googleSignIn();
  } catch (e) {
    showToast(e.message, 'error');
    return;
  }
  _runDriveBackup(token);
}

// ───────────── Local Backup ─────────────
async function _saveFileOnDevice(name, text) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (_isNativeApp() && P && P.Filesystem && P.Share) {
    const w = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    try {
      await P.Share.share({ title: 'SoftSchool backup', text: name, url: w.uri, dialogTitle: _bt('set.backupSaveWhere', 'Save the backup file') });
    } catch (e) {
      if (e && /cancel/i.test(String(e.message || e))) return false;
      throw e;
    }
    return true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

async function backupToLocal() {
  if (_backupBusy) return;
  _backupBusy = true;
  try {
    _backupProgress(_bt('set.backupPreparing', 'Collecting all school records…'));
    const { backup, partial } = await buildFullBackup();
    const name = _backupFileName(backup.schoolId);
    const saved = await _saveFileOnDevice(name, JSON.stringify(backup));
    _backupBusy = false;
    if (!saved) { showBackupView('choose'); return; }
    _markBackupDone();
    let msg = _bt('set.backupLocalDone', 'Backup saved as {name}: {counts}.', { name, counts: _countsText(backup.counts) });
    if (partial) msg += ' ' + _bt('set.backupPartial', 'The server could not be reached, so only the data on this device was included.');
    _backupResult(true, msg);
  } catch (e) {
    _backupBusy = false;
    _backupResult(false, (e && e.message) || _bt('set.backupFailed', 'The backup could not be made.'));
  }
}

// ───────────── Daily backup (runs on the server, see DailyBackupService.java) ─────────────
//  The school turns it on once and signs in to Google. The server then backs up every record
//  to the school's Google Drive every day at the school's own time, which the server picks so
//  schools are spread over the day, in a queue, while people keep using the software.
const DAILY_API_URL = BACKUP_API_URL + '/daily';
let _daily = null;          // last status from the server
let _dailyPoll = null;

async function _dailyFetch(path, method, data) {
  const res = await fetch(DAILY_API_URL + (path || ''), {
    method: method || 'GET',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(data || {}) : undefined,
  });
  let body = null;
  try { body = await res.json(); } catch (e) { body = null; }
  if (!res.ok) {
    const msg = (body && body.error) || (res.status === 401
      ? _bt('set.backupLogin', 'Please log in again, then try the backup.')
      : _bt('set.dailyServerFail', 'Could not reach the server. Please try again.'));
    throw new Error(msg);
  }
  return body || {};
}

/** "07:04" → "7:04 AM" */
function _dailyTimeLabel(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h < 12 ? 'AM' : 'PM';
  return '\u2066' + ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ' ' + ap + '\u2069';
}

function _dailyZoneLabel(zone) {
  return zone === 'Asia/Karachi' ? _bt('set.dailyPkTime', 'Pakistan time') : (zone || '');
}

/** An ISO time as "Today, 7:05 AM" / "Tomorrow, 7:04 AM" / "12 Dec, 7:05 AM" in the school's time zone. */
function _dailyWhen(iso, zone) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const tz = zone || undefined;
  let time, day, today, tomorrow;
  try {
    time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
    const dayKey = x => x.toLocaleDateString('en-CA', { timeZone: tz });
    day = dayKey(d); today = dayKey(new Date()); tomorrow = dayKey(new Date(Date.now() + 86400000));
  } catch (e) {
    time = d.toLocaleTimeString(); day = d.toDateString(); today = new Date().toDateString(); tomorrow = '';
  }
  time = '\u2066' + time + '\u2069';   // keeps "7:05 AM" in one piece inside Urdu (right-to-left) text
  if (day === today) return _bt('set.dailyToday', 'Today, {time}', { time });
  if (day === tomorrow) return _bt('set.dailyTomorrow', 'Tomorrow, {time}', { time });
  let date;
  try { date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: tz }); } catch (e) { date = d.toDateString(); }
  return date + ', ' + time;
}

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function _showEl(id, show) {
  const el = document.getElementById(id);
  if (el) el.hidden = !show;
}

function renderDailyBackup(st) {
  _daily = st;
  const box = document.getElementById('backup-daily');
  if (!box) return;
  const sub = document.getElementById('backup-daily-sub');
  const badge = document.getElementById('backup-daily-badge');
  const note = document.getElementById('backup-daily-note');
  const setNote = (text, kind) => {
    if (!note) return;
    note.textContent = text || '';
    note.className = 'backup-daily-note' + (kind ? ' is-' + kind : '');
    note.hidden = !text;
  };

  // offline-only school: its data lives on the phone, not on the server
  if (_backupMode() === 'offline' || (st && st.supported === false)) {
    box.classList.remove('is-on');
    if (sub) { sub.removeAttribute('data-i18n'); sub.textContent = _bt('set.dailyOfflineOnly', 'Daily backup needs the online database. Your school keeps its data on this phone, so please use Export Backup to save a copy.'); }
    _showEl('backup-daily-rows', false);
    ['backup-daily-on', 'backup-daily-run', 'backup-daily-off'].forEach(id => _showEl(id, false));
    if (badge) badge.hidden = true;
    setNote('');
    return;
  }

  const on = !!(st && st.enabled);
  box.classList.toggle('is-on', on);
  if (badge) {
    badge.hidden = false;
    badge.textContent = on ? _bt('set.dailyBadgeOn', 'On') : _bt('set.dailyBadgeOff', 'Off');
    badge.className = 'backup-daily-badge' + (on ? ' is-on' : '');
  }
  if (sub) {
    sub.removeAttribute('data-i18n');
    sub.textContent = on
      ? _bt('set.dailySubOn', 'All school records are backed up to Google Drive every day at your school\'s time. You can keep using the software while it runs.')
      : _bt('set.dailySubOff', 'Back up all school records to Google Drive automatically every day. You can keep using the software while it runs.');
  }
  _showEl('backup-daily-rows', on);
  _showEl('backup-daily-on', !on);
  _showEl('backup-daily-run', on);
  _showEl('backup-daily-off', on);

  if (!on) {
    setNote(st && st.configured === false
      ? _bt('set.dailyNotConfigured', 'Daily backup is not set up on the server yet.')
      : '');
    return;
  }

  const zone = st.timeZone;
  _setText('backup-daily-time', _dailyTimeLabel(st.time) + (zone ? ' (' + _dailyZoneLabel(zone) + ')' : ''));
  _setText('backup-daily-email', st.googleEmail || '—');

  let last;
  if (st.lastStatus === 'running') last = _bt('set.dailyRunning', 'Backing up now…');
  else if (st.lastStatus === 'queued') last = _bt('set.dailyQueued', 'Waiting in the queue…');
  else if (st.lastSuccessAt) last = _dailyWhen(st.lastSuccessAt, zone) + (st.lastStatus === 'ok' && st.lastMessage ? ' — ' + st.lastMessage : '');
  else last = _bt('set.dailyNone', 'No backup yet');
  _setText('backup-daily-last', last);
  _setText('backup-daily-next', st.nextRunAt ? _dailyWhen(st.nextRunAt, zone) : '—');

  if (st.lastStatus === 'disconnected') {
    setNote((st.lastMessage || '') + ' ' + _bt('set.dailyReconnect', 'Press "Turn off", then turn the daily backup on again.'), 'error');
  } else if (st.lastStatus === 'failed') {
    setNote(_bt('set.dailyFailed', 'The last backup did not finish: {msg} It will be tried again automatically.', { msg: st.lastMessage || '' }), 'error');
  } else {
    setNote(_bt('set.dailyKeep', 'The last {n} daily backups are kept in the "{folder}" folder of your Google Drive.', { n: st.keep || 30, folder: DRIVE_FOLDER_NAME }));
  }

  // while a backup is waiting or running, refresh the status every 10 seconds
  clearTimeout(_dailyPoll);
  if (st.lastStatus === 'queued' || st.lastStatus === 'running') {
    _dailyPoll = setTimeout(loadDailyBackup, 10000);
  }
}

async function loadDailyBackup() {
  if (!document.getElementById('backup-daily')) return;
  if (_backupMode() === 'offline') { renderDailyBackup({ supported: false }); return; }
  try {
    renderDailyBackup(await _dailyFetch());
  } catch (e) {
    renderDailyBackup(_daily || { enabled: false });
    const note = document.getElementById('backup-daily-note');
    if (note) { note.textContent = e.message; note.className = 'backup-daily-note is-error'; note.hidden = false; }
  }
}

/** Asks Google for a one-time code that lets the SERVER back up every day (long-lived permission). */
async function _googleOfflineCode() {
  if (!GOOGLE_CLIENT_ID) throw new Error(_bt('set.googleNotConfigured', 'Google sign-in is not set up yet. Add the Google client ID in settings.js.'));
  if (_isNativeApp()) {
    const SL = window.Capacitor.Plugins && window.Capacitor.Plugins.SocialLogin;
    if (!SL) throw new Error(_bt('set.googleAppUpdate', 'Google sign-in needs the latest version of the app.'));
    await SL.initialize({ google: { webClientId: GOOGLE_CLIENT_ID, mode: 'offline' } });
    const res = await SL.login({ provider: 'google', options: { scopes: ['email', 'profile', GOOGLE_DRIVE_SCOPE] } });
    const code = res && res.result && res.result.serverAuthCode;
    // switch the plugin back so "Backup to Google Drive" keeps working on this device
    try { await SL.initialize({ google: { webClientId: GOOGLE_CLIENT_ID, mode: 'online' } }); } catch (e) {}
    if (!code) throw new Error(_bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.'));
    return { code, redirectUri: '' };
  }
  await googleLoadScript();
  const known = _googleAccount();
  const code = await new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initCodeClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile ' + GOOGLE_DRIVE_SCOPE,
      ux_mode: 'popup',
      login_hint: known && known.email ? known.email : undefined,
      callback: (r) => {
        if (r && r.code) resolve(r.code);
        else reject(new Error(_bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.')));
      },
      error_callback: (err) => {
        const cancelled = err && (err.type === 'popup_closed' || err.type === 'popup_failed_to_open');
        reject(new Error(cancelled
          ? _bt('set.googleSignInCancelled', 'Google sign-in was closed before it finished.')
          : _bt('set.googleSignInFailed', 'Google sign-in did not finish. Please try again.')));
      },
    });
    client.requestCode();
  });
  return { code, redirectUri: 'postmessage' };
}

let _dailyBusy = false;

async function turnOnDailyBackup() {
  if (_dailyBusy) return;
  if (_daily && _daily.configured === false) {
    showToast(_bt('set.dailyNotConfigured', 'Daily backup is not set up on the server yet.'), 'error');
    return;
  }
  _dailyBusy = true;
  const btn = document.getElementById('backup-daily-on');
  if (btn) btn.disabled = true;
  try {
    const { code, redirectUri } = await _googleOfflineCode();
    const st = await _dailyFetch('/connect', 'POST', { code, redirectUri });
    renderDailyBackup(st);
    showToast(_bt('set.dailyOnDone', 'Daily backup is on. Your school\'s backup time is {time}.', { time: _dailyTimeLabel(st.time) }), 'success');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    _dailyBusy = false;
    if (btn) btn.disabled = false;
  }
}

async function turnOffDailyBackup() {
  if (_dailyBusy) return;
  const ok = await showConfirmDialog(
    _bt('set.dailyOffConfirm', 'Stop the daily backup? Backups already in Google Drive stay there.'),
    { title: _bt('set.dailyTurnOff', 'Turn off'), confirmLabel: _bt('set.dailyTurnOff', 'Turn off'), cancelLabel: _bt('common.cancel', 'Cancel') });
  if (!ok) return;
  _dailyBusy = true;
  try {
    renderDailyBackup(await _dailyFetch('/disable', 'POST'));
    showToast(_bt('set.dailyOffDone', 'Daily backup is off.'), 'success');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    _dailyBusy = false;
  }
}

async function runDailyBackupNow() {
  if (_dailyBusy) return;
  _dailyBusy = true;
  try {
    renderDailyBackup(await _dailyFetch('/run', 'POST'));
    showToast(_bt('set.dailyRunQueued', 'Backup started. You can keep working; it runs in the background.'), 'success');
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    _dailyBusy = false;
  }
}

// ───────────── Import Backup ─────────────
function openBackupImport() {
  const input = document.getElementById('backup-import-file');
  if (!input) return;
  input.value = '';            // so picking the same file twice still fires "change"
  input.click();
}

document.addEventListener('DOMContentLoaded', () => {
  refreshGoogleAccountUI();
  const backupTab = document.getElementById('tab-btn-backup');
  if (backupTab) backupTab.addEventListener('click', loadDailyBackup);
  if (document.getElementById('tab-backup')?.classList.contains('active')) loadDailyBackup();
  window.addEventListener('softschool:lang-changed', refreshGoogleAccountUI);
  const input = document.getElementById('backup-import-file');
  if (input) input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    // TODO: read the file, check it, and restore the school's data from it.
    showToast(_bt('set.importSoon', 'Import from backup is coming soon.'), 'success');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('backup-export-modal')?.classList.contains('active')) closeBackupExport();
  });
});


// ═══════════════════════════════════════════════
//  WEBSITE MANAGEMENT  —  Settings > Website Management
//    details    → About Us, Why Us, School History, Vision, Mission (each up to 2 pictures),
//                 leadership messages (picture, name, designation, message),
//                 founded year, founders (name + picture), downloads (PDFs with title + description),
//                 facilities (title, optional picture, description),
//                 contact numbers (each with an ID the admin types: 1, 2, ...), address
//    faculty    → management faculty (name, title, description, optional picture) and
//                 teaching faculty (the same plus qualification)
//    gallery    → many pictures and video links, each with an optional caption
//    news       → the news popup (on/off; text, one picture or a video link) and
//                 news items (title, date, text, optional picture), newest first
//    components → Hero section: picture, up to 3 headings (H1-H6 each), 1 paragraph;
//                 Slider: many pictures, uploaded or picked from the Gallery;
//                 FAQs (question + answer); Achievements (all fields optional);
//                 Events (title required; status Upcoming / Completed, see EVENTS below)
//
//  Every list item has an Order box, a Shown/Hidden switch, Move up/down and Delete (webItemTools);
//  every section has a "Show on website" switch (WEB_SECTION_SWITCHES). Hidden things stay saved here
//  and are left out of what the public website gets (server: publicView).
//
//  Server (SchoolWebsiteController):
//    GET  /api/settings/{schoolId}/website         → { content, updatedAt }
//    PUT  /api/settings/{schoolId}/website         → body = content (cleaned and checked on the server)
//    POST /api/settings/{schoolId}/website/images  → multipart "file" → { file: "<uuid>.jpg" }
//    GET  /api/public/website/{schoolId}/images/{file}  → the picture (public, for the website itself)
//
//  `_web` (below) is the one copy of the content on this page. Every box writes into it the
//  moment it changes, and the auto-saver sends the whole object (typing → ~1 s after the last
//  key; buttons, pictures and dropdowns → right away). Nothing is saved before the content has
//  been loaded, so a failed load can never blank the website.
//  This needs the server: offline-only schools get a clear message instead.
// ═══════════════════════════════════════════════
const WEBSITE_PAGES = ['details', 'faculty', 'gallery', 'news', 'components'];
const WEBSITE_PUBLIC_BASE = 'https://thesoftschool.com/api/public/website';
// Same limits as SchoolWebsiteController.
const WEBSITE_LIMITS = {
  longText: 5000, paragraph: 2000, address: 500, shortText: 200, name: 100,
  phones: 5, phoneLen: 30, phoneIdMax: 99, founders: 10, gallery: 200, news: 100, headings: 3,
  videoUrl: 500, facilities: 30, management: 30, teaching: 200, description: 2000,
  sectionPics: 2, slides: 20,
  leaders: 20, downloads: 50, faqs: 100, achievements: 200, message: 5000, question: 400,
  pdfMb: 25, events: 200,
};
// Details text sections that can each have up to 2 pictures: [key, label key, English label].
const WEB_SECTIONS = [
  ['aboutUs', 'set.webAboutUs', 'About Us'], ['whyUs', 'set.webWhyUs', 'Why Us'],
  ['history', 'set.webHistory', 'School History'], ['vision', 'set.webVision', 'School Vision'],
  ['mission', 'set.webMission', 'School Mission'],
];
const WEB_POPUP_TYPES = ['text', 'image', 'video'];
// Sections that can be hidden from the website as a whole: [key, element inside it, where the switch goes].
// 'item' = a text section inside the About card (switch next to its label); 'card' = a whole card.
const WEB_SECTION_SWITCHES = [
  ['aboutUs', 'web-about-us', 'item'], ['whyUs', 'web-why-us', 'item'], ['history', 'web-history', 'item'],
  ['vision', 'web-vision', 'item'], ['mission', 'web-mission', 'item'],
  ['leaders', 'web-leaders', 'card'], ['founders', 'web-founders', 'card'], ['facilities', 'web-facilities', 'card'],
  ['downloads', 'web-downloads', 'card'], ['contact', 'web-phones', 'card'],
  ['management', 'web-management', 'card'], ['teaching', 'web-teaching', 'card'],
  ['gallery', 'web-gallery', 'card'], ['news', 'web-news', 'card'],
  ['hero', 'web-headings', 'card'], ['slider', 'web-slider', 'card'], ['faqs', 'web-faqs', 'card'],
  ['achievements', 'web-achievements', 'card'], ['events', 'web-events', 'card'],
];
const WEB_SECTION_KEYS = WEB_SECTION_SWITCHES.map(x => x[0]);
const WEB_HEADING_LEVELS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

let _web = null;                // the content being edited
let _webLoaded = false;
let _webLoading = null;         // the load in progress (Promise), so two opens share one request
const _webLocalPics = {};       // file name → blob: URL of a picture picked on this device (instant preview)
let _webErrorShownAt = 0;

const websiteAutoSave = makeAutoSaver('website', (o) => saveWebsite(o));

/* ───────── content shape ───────── */
function webEmptyContent() {
  return {
    version: 1,
    details: {
      aboutUs: '', whyUs: '', history: '', vision: '', mission: '', address: '', foundedYear: '',
      pictures: { aboutUs: [], whyUs: [], history: [], vision: [], mission: [] },
      phones: [], founders: [], facilities: [], leaders: [], downloads: [],
    },
    faculty: { management: [], teaching: [] },
    gallery: [],
    news: [],
    newsPopup: { enabled: false, type: 'text', heading: '', text: '', image: '', video: '' },
    components: { hero: { image: '', headings: [], paragraph: '' }, slider: [], faqs: [], achievements: [], events: [] },
    visibility: Object.fromEntries(WEB_SECTION_KEYS.map(k => [k, true])),
  };
}

/** Fills in anything missing, so the rest of the code can rely on every field existing. */
function webNormalize(c) {
  const e = webEmptyContent();
  const s = (v) => (v == null ? '' : String(v));
  const arr = (v) => (Array.isArray(v) ? v : []);
  const on = (x) => !(x && x.enabled === false);   // shown on the website unless switched off
  c = c && typeof c === 'object' ? c : {};
  const d = c.details && typeof c.details === 'object' ? c.details : {};
  const hero = (c.components && c.components.hero && typeof c.components.hero === 'object') ? c.components.hero : {};
  e.details.aboutUs = s(d.aboutUs);
  e.details.whyUs = s(d.whyUs);
  e.details.history = s(d.history);
  e.details.vision = s(d.vision);
  e.details.mission = s(d.mission);
  const dp = d.pictures && typeof d.pictures === 'object' ? d.pictures : {};
  WEB_SECTIONS.forEach(([k]) => { e.details.pictures[k] = arr(dp[k]).map(s).filter(Boolean).slice(0, WEBSITE_LIMITS.sectionPics); });
  e.details.address = s(d.address);
  e.details.foundedYear = s(d.foundedYear);
  // Numbers saved before IDs existed are plain strings: they get IDs 1, 2, 3...
  e.details.phones = arr(d.phones).slice(0, WEBSITE_LIMITS.phones).map((p, i) => (
    p && typeof p === 'object' ? { id: s(p.id), number: s(p.number), enabled: on(p) } : { id: String(i + 1), number: s(p), enabled: true }
  ));
  e.details.founders = arr(d.founders).slice(0, WEBSITE_LIMITS.founders)
    .map(f => ({ enabled: on(f), name: s(f && f.name), role: s(f && f.role), photo: s(f && f.photo) }));
  e.details.facilities = arr(d.facilities).slice(0, WEBSITE_LIMITS.facilities)
    .map(f => ({ enabled: on(f), title: s(f && f.title), image: s(f && f.image), description: s(f && f.description) }));
  e.details.leaders = arr(d.leaders).slice(0, WEBSITE_LIMITS.leaders)
    .map(f => ({ enabled: on(f), name: s(f && f.name), designation: s(f && f.designation), message: s(f && f.message), photo: s(f && f.photo) }));
  e.details.downloads = arr(d.downloads).filter(f => f && f.file).slice(0, WEBSITE_LIMITS.downloads)
    .map(f => ({ enabled: on(f), title: s(f.title), description: s(f.description), file: s(f.file), fileName: s(f.fileName), size: Number(f.size) || 0 }));
  const fac = c.faculty && typeof c.faculty === 'object' ? c.faculty : {};
  e.faculty.management = arr(fac.management).slice(0, WEBSITE_LIMITS.management)
    .map(f => ({ enabled: on(f), name: s(f && f.name), title: s(f && f.title), description: s(f && f.description), photo: s(f && f.photo) }));
  e.faculty.teaching = arr(fac.teaching).slice(0, WEBSITE_LIMITS.teaching)
    .map(f => ({ enabled: on(f), name: s(f && f.name), title: s(f && f.title), qualification: s(f && f.qualification), description: s(f && f.description), photo: s(f && f.photo) }));
  e.gallery = arr(c.gallery).map(g => {
    if (!g) return null;
    if (g.type === 'video') return g.video ? { type: 'video', video: s(g.video), caption: s(g.caption), enabled: on(g) } : null;
    return g.image ? { type: 'image', image: s(g.image), caption: s(g.caption), enabled: on(g) } : null;
  }).filter(Boolean).slice(0, WEBSITE_LIMITS.gallery);
  const pp = c.newsPopup && typeof c.newsPopup === 'object' ? c.newsPopup : {};
  e.newsPopup = {
    enabled: pp.enabled === true,
    type: WEB_POPUP_TYPES.indexOf(pp.type) > -1 ? pp.type : 'text',
    heading: s(pp.heading), text: s(pp.text), image: s(pp.image), video: s(pp.video),
  };
  e.news = arr(c.news).slice(0, WEBSITE_LIMITS.news)
    .map(n => ({ enabled: on(n), id: s(n && n.id) || webNewId(), title: s(n && n.title), date: s(n && n.date), body: s(n && n.body), image: s(n && n.image) }));
  e.components.hero.image = s(hero.image);
  const comps = c.components && typeof c.components === 'object' ? c.components : {};
  e.components.slider = arr(comps.slider).filter(x => x && x.image)
    .map(x => ({ enabled: on(x), image: s(x.image) })).slice(0, WEBSITE_LIMITS.slides);
  e.components.faqs = arr(comps.faqs).slice(0, WEBSITE_LIMITS.faqs)
    .map(f => ({ enabled: on(f), question: s(f && f.question), answer: s(f && f.answer) }));
  e.components.events = arr(comps.events).slice(0, WEBSITE_LIMITS.events).map(f => ({
    enabled: on(f),
    title: s(f && f.title), category: s(f && f.category), date: s(f && f.date), time: s(f && f.time),
    location: s(f && f.location), description: s(f && f.description), image: s(f && f.image),
    status: (f && f.status) === 'completed' ? 'completed' : 'upcoming', keepUpcoming: !!(f && f.keepUpcoming),
  }));
  e.components.achievements = arr(comps.achievements).slice(0, WEBSITE_LIMITS.achievements).map(f => ({
    enabled: on(f),
    title: s(f && f.title), category: s(f && f.category), year: s(f && f.year), awardedBy: s(f && f.awardedBy),
    recipient: s(f && f.recipient), description: s(f && f.description), image: s(f && f.image),
  }));
  e.components.hero.paragraph = s(hero.paragraph);
  e.components.hero.headings = arr(hero.headings).slice(0, WEBSITE_LIMITS.headings).map(h => ({
    enabled: on(h),
    text: s(h && h.text),
    level: WEB_HEADING_LEVELS.indexOf(s(h && h.level).toLowerCase()) > -1 ? s(h.level).toLowerCase() : 'h1',
  }));
  const vis = c.visibility && typeof c.visibility === 'object' ? c.visibility : {};
  WEB_SECTION_KEYS.forEach(k => { e.visibility[k] = vis[k] !== false; });
  return e;
}

function webNewId() {
  return 'n_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ───────── video links ───────── */
/** Same rule as the server: a full http(s) web address with a host, at most 500 characters. */
function webVideoLinkOk(link) {
  link = (link || '').trim();
  if (!link || link.length > WEBSITE_LIMITS.videoUrl || /\s/.test(link)) return false;
  try {
    const u = new URL(link);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname;
  } catch (e) {
    return false;
  }
}

/**
 * What a video link points to: YouTube and Vimeo links can be played inside the page
 * (embed address) and YouTube also gives a thumbnail picture. Other links (Facebook, a
 * direct .mp4, ...) are kept as they are and opened in a new tab.
 */
function webVideoInfo(link) {
  const out = { link: link, embed: '', thumb: '', site: '' };
  let u;
  try { u = new URL(link); } catch (e) { return out; }
  const host = u.hostname.replace(/^www\.|^m\./, '').toLowerCase();
  out.site = host;
  let yt = '';
  if (host === 'youtu.be') yt = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    if (u.pathname === '/watch') yt = u.searchParams.get('v') || '';
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      if (m) yt = m[1];
    }
  }
  if (/^[A-Za-z0-9_-]{6,20}$/.test(yt)) {
    out.site = 'YouTube';
    out.embed = 'https://www.youtube-nocookie.com/embed/' + yt;
    out.thumb = 'https://img.youtube.com/vi/' + yt + '/hqdefault.jpg';
    return out;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(\d{5,})/);
    if (m) { out.site = 'Vimeo'; out.embed = 'https://player.vimeo.com/video/' + m[1]; }
    return out;
  }
  if (/(^|\.)facebook\.com$|^fb\.watch$/.test(host)) out.site = 'Facebook';
  return out;
}

/** Fills a preview box with a playable video (YouTube / Vimeo) or a link card for other sites. */
function webFillVideoPreview(box, link) {
  if (!box) return;
  if (!webVideoLinkOk(link)) { box.hidden = true; box.replaceChildren(); return; }
  const info = webVideoInfo(link.trim());
  const current = box.dataset.link || '';
  box.hidden = false;
  if (current === link.trim() && box.childNodes.length) return;   // do not reload the player while typing elsewhere
  box.dataset.link = link.trim();
  if (info.embed) {
    box.replaceChildren(webEl('iframe', {
      src: info.embed, title: Tp('set.webVideoPreview', 'Video preview'), loading: 'lazy',
      allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen', allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    }));
  } else {
    box.replaceChildren(webEl('a', { class: 'web-video-linkcard', href: info.link, target: '_blank', rel: 'noopener noreferrer' }, [
      webIcon('fa-play-circle'),
      webEl('span', {}, [
        webEl('b', { text: info.site || Tp('set.webVideo', 'Video') }),
        webEl('small', { text: Tp('set.webVideoOpensTab', 'This video opens on its own site. Tap to check the link.') }),
      ]),
    ]));
  }
}

/* ───────── small DOM helper (user text only ever goes in through textContent / value) ───────── */
function webEl(tag, attrs, children) {
  const n = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(k => {
    const v = attrs[k];
    if (v == null || v === false) return;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'value') n.value = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  });
  (children || []).forEach(ch => { if (ch != null) n.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch); });
  return n;
}
function webIcon(cls) { return webEl('i', { class: 'fas ' + cls, 'aria-hidden': 'true' }); }

function webImageUrl(name) {
  if (!name) return '';
  if (_webLocalPics[name]) return _webLocalPics[name];
  const schoolId = _getSchoolId() || '';
  return `${WEBSITE_PUBLIC_BASE}/${encodeURIComponent(schoolId)}/images/${encodeURIComponent(name)}`;
}

/* ───────── navigation (menu ↔ section pages) ───────── */
function openWebsiteSub(page) {
  if (WEBSITE_PAGES.indexOf(page) < 0) return closeWebsiteSub();
  const hub = document.getElementById('web-hub');
  if (hub) hub.style.display = 'none';
  const apiBar = document.getElementById('web-api-bar');
  if (apiBar) apiBar.hidden = true;
  WEBSITE_PAGES.forEach(p => {
    const el = document.getElementById('web-sub-' + p);
    if (el) el.classList.toggle('active', p === page);
  });
  if (location.hash !== '#website-' + page) history.replaceState(null, '', '#website-' + page);
  ensureWebsiteLoaded();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeWebsiteSub() {
  const hub = document.getElementById('web-hub');
  if (hub) hub.style.display = '';
  const apiBar = document.getElementById('web-api-bar');
  if (apiBar) apiBar.hidden = false;
  WEBSITE_PAGES.forEach(p => {
    const el = document.getElementById('web-sub-' + p);
    if (el) el.classList.remove('active');
  });
  if ((location.hash || '').indexOf('#website-') === 0) history.replaceState(null, '', '#website');
}

/* ───────── load / save ───────── */
function webSetStatus(msg, opts = {}) {
  const box = document.getElementById('web-status');
  const txt = document.getElementById('web-status-text');
  const retry = document.getElementById('web-retry');
  if (!box) return;
  box.hidden = !msg;
  box.classList.toggle('web-status--error', !!opts.error);
  if (txt) txt.textContent = msg || '';
  if (retry) retry.hidden = !opts.retry;
  // While the content is not there, the section pages cannot be used.
  document.getElementById('tab-website').classList.toggle('web-locked', !_webLoaded);
}

function _webMode() {
  const M = window.SoftSchoolMode;
  return M && typeof M.get === 'function' ? M.get() : 'online';
}

function ensureWebsiteLoaded() {
  if (!_webApiLoaded) webLoadApi();
  if (_webLoaded || _webLoading) return _webLoading || Promise.resolve();
  return loadWebsite();
}

async function loadWebsite() {
  if (_webLoading) return _webLoading;
  if (_webMode() === 'offline') {
    webSetStatus(Tp('set.webOffline', 'Website Management needs the internet, so it is not available for schools that work offline only.'), { error: true });
    return;
  }
  webSetStatus(Tp('set.webLoading', 'Loading website content…'));
  _webLoading = (async () => {
    try {
      const res = await fetch(_settingsUrl('/website'), { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(await _webErrorText(res));
      const data = await res.json();
      _web = webNormalize(data && data.content);
      _webLoaded = true;
      webSetStatus('');
      renderWebsite();
    } catch (err) {
      console.error('[Website] load failed:', err);
      webSetStatus(Tp('set.webLoadFailed', 'Could not load the website content. Check the internet connection and try again.'), { error: true, retry: true });
    } finally {
      _webLoading = null;
    }
  })();
  return _webLoading;
}

/** The server's own words ({ error: "..." }) when it sent some, otherwise a plain status line. */
async function _webErrorText(res) {
  try {
    const t = await res.text();
    try { const j = JSON.parse(t); if (j && (j.error || j.message)) return String(j.error || j.message); } catch (e) { /* not JSON */ }
    if (res.status === 413) return Tp('set.webTooLarge', 'The file is too large.');
    return 'HTTP ' + res.status;
  } catch (e) {
    return 'HTTP ' + res.status;
  }
}

async function saveWebsite(opts = {}) {
  if (!_webLoaded || !_web) return;              // never save over content we have not seen
  try {
    const res = await fetch(_settingsUrl('/website'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webPayload()),
    });
    if (!res.ok) throw new Error(await _webErrorText(res));
    showBadge();
  } catch (err) {
    console.error('[Website] save failed:', err);
    // Shown even for quiet (typing) saves: otherwise the admin would think the text was kept.
    const now = Date.now();
    if (now - _webErrorShownAt > 4000) {
      _webErrorShownAt = now;
      showToast(Tp('set.webSaveFailed', 'Website not saved: ') + (err && err.message ? err.message : ''), 'error');
    }
    throw err;
  }
}

/**
 * What is sent to the server: the content as it is, except contact numbers that are not
 * finished yet (no ID, a wrong ID, or an ID used twice) and events without a title. Those stay on the page, marked in
 * red, and are saved as soon as they are fixed; everything else keeps saving meanwhile.
 */
function webPayload() {
  const copy = JSON.parse(JSON.stringify(_web));
  const check = webCheckPhones();
  copy.details.phones = _web.details.phones
    .map((p, i) => ({ p, i }))
    .filter(x => x.p.number.trim() && !check.bad.has(x.i))
    .map(x => ({ id: Number(x.p.id), number: x.p.number.trim(), enabled: x.p.enabled !== false }));
  // Events need a title; untitled ones stay on the page (with a hint) but are not sent.
  copy.components.events = copy.components.events.filter(ev => ev.title.trim());
  return copy;
}

function webChanged(immediate) {
  websiteAutoSave.schedule(immediate ? 150 : AUTOSAVE_TYPING_DELAY, { silent: !immediate });
}

/* ───────── pictures ───────── */
/**
 * Makes a picked photo a sensible size before it is sent: phone photos are often 4000+ px
 * and several MB. Anything wider/taller than `maxDim` or bigger than 1.5 MB is redrawn as
 * a JPEG; small pictures (and GIFs, which may be animated) are sent unchanged.
 */
async function webPrepareImage(file, maxDim) {
  if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    throw new Error(Tp('set.webBadType', 'Please choose a JPG, PNG, WebP or GIF picture.'));
  }
  if (file.type === 'image/gif') return file;
  let bmp;
  try {
    bmp = await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  } catch (e) {
    throw new Error(Tp('set.webBadPic', 'This picture could not be opened.'));
  }
  const w = bmp.naturalWidth, h = bmp.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';                     // transparent PNG areas become white, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.86));
  if (!blob) return file;
  return new File([blob], (file.name || 'picture').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
}

/** Uploads one picture and returns its stored file name. */
async function webUploadImage(file, maxDim = 2000) {
  const ready = await webPrepareImage(file, maxDim);
  if (ready.size > 10 * 1024 * 1024) throw new Error(Tp('set.webTooLarge', 'The file is too large.'));
  const fd = new FormData();
  fd.append('file', ready, ready.name || 'picture.jpg');
  const res = await fetch(_settingsUrl('/website/images'), { method: 'POST', body: fd });
  if (!res.ok) throw new Error(await _webErrorText(res));
  const data = await res.json();
  if (!data || !data.file) throw new Error('No file name returned.');
  try { _webLocalPics[data.file] = URL.createObjectURL(ready); } catch (e) { /* preview only */ }
  return data.file;
}

/** Opens the file picker for one picture and hands the stored name to `done`. */
function webPickOne(maxDim, done) {
  const input = webEl('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', hidden: true });
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    showToast(Tp('set.webUploading', 'Uploading picture…'), 'success');
    try {
      done(await webUploadImage(file, maxDim));
    } catch (err) {
      showToast(Tp('set.webUploadFailed', 'Picture not uploaded: ') + err.message, 'error');
    }
  }, { once: true });
  input.click();
}

/* ───────── render everything ───────── */
function renderWebsite() {
  if (!_web) return;
  const d = _web.details;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && el !== document.activeElement) el.value = v; };
  setVal('web-about-us', d.aboutUs);
  setVal('web-why-us', d.whyUs);
  setVal('web-history', d.history);
  setVal('web-vision', d.vision);
  setVal('web-mission', d.mission);
  setVal('web-founded-year', d.foundedYear);
  setVal('web-address', d.address);
  setVal('web-hero-paragraph', _web.components.hero.paragraph);
  const fy = document.getElementById('web-founded-year');
  if (fy) fy.max = String(new Date().getFullYear());
  document.querySelectorAll('#tab-website textarea[data-counter]').forEach(webUpdateCounter);
  renderWebSectionPics();
  renderWebFounders();
  renderWebList('facilities');
  renderWebList('leaders');
  renderWebDownloads();
  renderWebList('faqs');
  renderWebList('achievements');
  renderWebEvents();
  renderWebList('management');
  renderWebList('teaching');
  renderWebPhones();
  renderWebGallery();
  renderWebNews();
  renderWebPopup();
  renderWebHero();
  renderWebSlider();
  renderWebHubCounts();
  webSyncSectionSwitches();
}

function webUpdateCounter(ta) {
  const out = document.getElementById(ta.dataset.counter);
  if (!out) return;
  const max = Number(ta.getAttribute('maxlength')) || 0;
  out.textContent = ta.value.length + ' / ' + max;
  out.classList.toggle('web-counter--near', max && ta.value.length > max * 0.9);
}

function renderWebHubCounts() {
  const set = (id, n, one, many) => {
    const el = document.getElementById(id);
    if (el) el.textContent = n ? '(' + n + ' ' + (n === 1 ? one : many) + ')' : '';
  };
  const pics = _web.gallery.filter(g => g.type !== 'video').length;
  const vids = _web.gallery.length - pics;
  const gal = document.getElementById('web-hub-count-gallery');
  if (gal) {
    const parts = [];
    if (pics) parts.push(pics + ' ' + (pics === 1 ? Tp('set.webPicture', 'picture') : Tp('set.webPictures', 'pictures')));
    if (vids) parts.push(vids + ' ' + (vids === 1 ? Tp('set.webVideo1', 'video') : Tp('set.webVideos', 'videos')));
    gal.textContent = parts.length ? '(' + parts.join(', ') + ')' : '';
  }
  set('web-hub-count-news', _web.news.length, Tp('set.webItem', 'item'), Tp('set.webItems', 'items'));
  set('web-hub-count-details', _web.details.facilities.length, Tp('set.webFacility1', 'facility'), Tp('set.webFacilities1', 'facilities'));
  const cc = document.getElementById('web-hub-count-components');
  if (cc) {
    const k = _web.components, parts = [];
    if (k.slider.length) parts.push(k.slider.length + ' ' + (k.slider.length === 1 ? Tp('set.webSlide1', 'slide') : Tp('set.webSlides', 'slides')));
    if (k.faqs.length) parts.push(k.faqs.length + ' ' + (k.faqs.length === 1 ? Tp('set.webFaq1', 'FAQ') : Tp('set.webFaqsN', 'FAQs')));
    if (k.achievements.length) parts.push(k.achievements.length + ' ' + (k.achievements.length === 1 ? Tp('set.webAch1', 'achievement') : Tp('set.webAchN', 'achievements')));
    if (k.events.length) parts.push(k.events.length + ' ' + (k.events.length === 1 ? Tp('set.webEvent1', 'event') : Tp('set.webEventsN', 'events')));
    cc.textContent = parts.length ? '(' + parts.join(', ') + ')' : '';
  }
  const fc = document.getElementById('web-hub-count-faculty');
  if (fc) {
    const m = _web.faculty.management.length, t = _web.faculty.teaching.length;
    const parts = [];
    if (m) parts.push(m + ' ' + Tp('set.webMgmtShort', 'management'));
    if (t) parts.push(t + ' ' + (t === 1 ? Tp('set.webTeacher1', 'teacher') : Tp('set.webTeachers', 'teachers')));
    fc.textContent = parts.length ? '(' + parts.join(', ') + ')' : '';
  }
  const nw = document.getElementById('web-hub-count-news');
  if (nw && _web.newsPopup.enabled) nw.textContent = (nw.textContent ? nw.textContent + ' ' : '') + '· ' + Tp('set.webPopupOnShort', 'popup on');
}

/* ───────── Details › founders ───────── */
function renderWebFounders() {
  const box = document.getElementById('web-founders');
  if (!box) return;
  const list = _web.details.founders;
  box.replaceChildren(...list.map((f, i) => {
    const photo = webEl('button', {
      type: 'button', class: 'web-founder-photo' + (f.photo ? ' has-pic' : ''),
      title: Tp('set.webFounderPhoto', 'Upload picture'), 'aria-label': Tp('set.webFounderPhoto', 'Upload picture'),
      onclick: () => webPickOne(1000, (name) => { f.photo = name; renderWebFounders(); webChanged(true); }),
    }, [
      f.photo ? webEl('img', { src: webImageUrl(f.photo), alt: f.name || '' }) : webIcon('fa-user'),
      webEl('span', { class: 'web-founder-photo-edit' }, [webIcon('fa-camera')]),
    ]);
    const name = webEl('input', {
      type: 'text', class: 'var-input', maxlength: WEBSITE_LIMITS.name, value: f.name,
      placeholder: Tp('set.webFounderName', 'Founder name'), 'aria-label': Tp('set.webFounderName', 'Founder name'),
      oninput: (e) => { f.name = e.target.value; },
    });
    const role = webEl('input', {
      type: 'text', class: 'var-input', maxlength: WEBSITE_LIMITS.name, value: f.role,
      placeholder: Tp('set.webFounderRole', 'Title, e.g. Founder & Chairman'), 'aria-label': Tp('set.webFounderRoleAria', 'Founder title'),
      oninput: (e) => { f.role = e.target.value; },
    });
    const actions = webEl('div', { class: 'web-founder-actions' }, [
      f.photo ? webEl('button', {
        type: 'button', class: 'web-icon-btn', title: Tp('set.webRemovePhoto', 'Remove picture'),
        onclick: () => { f.photo = ''; renderWebFounders(); webChanged(true); },
      }, [webIcon('fa-image'), webEl('span', { class: 'web-x' }, ['×'])]) : null,
      webItemTools(list, i, { rerender: renderWebFounders, variant: 'row',
        confirm: ['set.webRemoveFounder', 'Remove founder', 'set.webRemoveFounderQ', 'Remove this founder from the website?'] }),
    ]);
    return webEl('div', { class: 'web-founder' + (webIsOff(f) ? ' web-item-off' : '') }, [photo,
      webEl('div', { class: 'web-founder-fields' }, [name, role, webHiddenBadge(f)]), actions]);
  }));
  const cnt = document.getElementById('web-founders-count');
  if (cnt) cnt.textContent = list.length + ' / ' + WEBSITE_LIMITS.founders;
  const empty = document.getElementById('web-founders-empty');
  if (empty) empty.hidden = list.length > 0;
  const add = document.getElementById('web-add-founder');
  if (add) add.disabled = list.length >= WEBSITE_LIMITS.founders;
}

function webAddFounder() {
  if (!_webLoaded) return;
  const list = _web.details.founders;
  if (list.length >= WEBSITE_LIMITS.founders) return;
  list.push({ name: '', role: '', photo: '' });
  renderWebFounders();
  const inputs = document.querySelectorAll('#web-founders .web-founder:last-child input');
  if (inputs[0]) inputs[0].focus();
  webChanged(true);
}

/* ───────── GET API (Website Management menu) ─────────
   1. "Get API" explains what the school's website can read: every Website Management section,
      total students and staff, all classes with standard and annual fees, and the school email.
   2. A short form: school name + ID (locked), website URL (optional now), platform and a STRONG
      API password (saved on the server only as a hash) → "Submit".
   3. Straight away (no approval) the school gets its PUBLIC KEY, the API addresses and a
      downloadable, plain-language API documentation file. The server also makes a SECRET KEY
      that is never shown; the public key only matches while the password and secret key match.
      The API gives no data until the website URL is added.
   Later the key page asks for the API password before it shows the public key. From there:
   change password, generate a new public key (new secret key), or "Forgot password?" (new
   password + new secret key). Each of these replaces the public key; the old one stops at once.
   The public key opens ONLY the read-only addresses listed below; nothing else in the app.
   Server: WebsiteApiController + SchoolWebsiteController (public routes). */
let _webApi = null;            // { schoolId, schoolName, access: null | { websiteUrl, platform, active, ... } } — never a key
let _webApiKey = '';           // the public key, only in memory after the password was entered; cleared on hide / close
let _webApiPw = '';            // the API password as the school typed it (shown next to the key); never comes from the server
let _webApiPanel = '';         // '' | 'change' | 'newkey' | 'reset' — small forms on the key page
let _webApiLoaded = false;
let _webApiLoading = null;
let _webApiPlatform = '';
let _webApiEditing = false;    // the form is open to change existing details
let _webApiShowKey = false;
let _webApiBusy = false;

// Every address the key opens: [path after /{schoolId}, title, what it gives, example answer]
const WEB_API_ENDPOINTS = [
  ['', 'All website content', 'Everything from Website Management in one answer.',
    '{ "content": { "details": {…}, "faculty": {…}, "gallery": […], "news": […], "newsPopup": {…}, "components": {…} }, "updatedAt": 1766300000000 }'],
  ['/sections/about-us', 'About Us', 'The About Us text and its pictures (up to 2).', '{ "section": "about-us", "data": { "title": "About Us", "text": "…", "pictures": ["<file>"] } }'],
  ['/sections/why-us', 'Why Us', 'The Why Us text and its pictures.', '{ "section": "why-us", "data": { "title": "Why Us", "text": "…", "pictures": [] } }'],
  ['/sections/history', 'School History', 'The history text and its pictures.', '{ "section": "history", "data": { "title": "School History", "text": "…", "pictures": [] } }'],
  ['/sections/vision', 'School Vision', 'The vision text and its pictures.', '{ "section": "vision", "data": { "title": "School Vision", "text": "…", "pictures": [] } }'],
  ['/sections/mission', 'School Mission', 'The mission text and its pictures.', '{ "section": "mission", "data": { "title": "School Mission", "text": "…", "pictures": [] } }'],
  ['/sections/leadership-messages', 'Leadership Messages', 'Messages from the principal and other leaders.', '{ "section": "leadership-messages", "data": [ { "name": "…", "designation": "Principal", "message": "…", "photo": "<file>" } ] }'],
  ['/sections/founders', 'Founders', 'Founded year and the founders.', '{ "section": "founders", "data": { "foundedYear": "1995", "founders": [ { "name": "…", "role": "…", "photo": "<file>" } ] } }'],
  ['/sections/facilities', 'Facilities', 'Facilities the school provides.', '{ "section": "facilities", "data": [ { "title": "Science Lab", "image": "<file>", "description": "…" } ] }'],
  ['/sections/downloads', 'Downloads', 'PDF files with their title and description.', '{ "section": "downloads", "data": [ { "title": "Prospectus", "description": "…", "file": "<file>.pdf", "fileName": "Prospectus.pdf", "size": 123456 } ] }'],
  ['/sections/contact', 'Contact', 'Contact numbers (with their ID) and the address.', '{ "section": "contact", "data": { "phones": [ { "id": 1, "number": "0300-1234567" } ], "address": "…" } }'],
  ['/sections/management-faculty', 'Management Faculty', 'Principal, directors and other management.', '{ "section": "management-faculty", "data": [ { "name": "…", "title": "Principal", "description": "…", "photo": "<file>" } ] }'],
  ['/sections/teaching-faculty', 'Teaching Faculty', 'Teachers with their qualification.', '{ "section": "teaching-faculty", "data": [ { "name": "…", "title": "…", "qualification": "M.Sc", "description": "…", "photo": "<file>" } ] }'],
  ['/sections/gallery', 'Gallery', 'Pictures and video links, in your order.', '{ "section": "gallery", "data": [ { "type": "image", "image": "<file>", "caption": "…" }, { "type": "video", "video": "https://youtu.be/…", "caption": "…" } ] }'],
  ['/sections/photos', 'Photos', 'Gallery pictures with a ready-to-use full link for each.', '{ "section": "photos", "data": [ { "image": "<file>", "url": "https://thesoftschool.com/api/public/website/<schoolId>/images/<file>", "caption": "Sports day" } ] }'],
  ['/sections/videos', 'Videos', 'Gallery videos with a ready embed link (YouTube / Vimeo) and thumbnail.', '{ "section": "videos", "data": [ { "video": "https://www.youtube.com/watch?v=…", "embedUrl": "https://www.youtube.com/embed/…", "thumbnail": "https://img.youtube.com/vi/…/hqdefault.jpg", "caption": "…" } ] }'],
  ['/sections/news', 'News', 'News items, newest first.', '{ "section": "news", "data": [ { "id": "n_…", "title": "…", "date": "2026-12-20", "body": "…", "image": "<file>" } ] }'],
  ['/sections/news-popup', 'News Popup', 'The popup; show it only when "enabled" is true.', '{ "section": "news-popup", "data": { "enabled": true, "type": "text", "heading": "…", "text": "…", "image": "", "video": "" } }'],
  ['/sections/hero', 'Hero Section', 'Hero picture, headings (with their H1-H6 size) and paragraph.', '{ "section": "hero", "data": { "image": "<file>", "headings": [ { "text": "Welcome", "level": "h1" } ], "paragraph": "…" } }'],
  ['/sections/slider', 'Slider', 'Slider pictures in order.', '{ "section": "slider", "data": [ { "image": "<file>" } ] }'],
  ['/sections/faqs', 'FAQs', 'Questions and answers.', '{ "section": "faqs", "data": [ { "question": "…", "answer": "…" } ] }'],
  ['/sections/achievements', 'Achievements', 'Awards and achievements (every field may be empty).', '{ "section": "achievements", "data": [ { "title": "…", "category": "…", "year": "2025", "awardedBy": "…", "recipient": "…", "description": "…", "image": "<file>" } ] }'],
  ['/sections/events', 'Events', 'Events with their status (upcoming / completed).', '{ "section": "events", "data": [ { "title": "…", "date": "2027-01-15", "time": "09:30", "location": "…", "status": "upcoming", "image": "<file>" } ] }'],
  ['/stats', 'Total students and staff', 'Counted automatically from the app.', '{ "totalStudents": 412, "totalStaff": 37 }'],
  ['/classes', 'Classes and fees', 'All classes with sections, standard (monthly) fee and annual fee.', '{ "classes": [ { "className": "Class 1", "sections": ["A", "B"], "standardFee": 2500, "annualFee": 6000 } ] }'],
  ['/school-info', 'School info (all contact details)', 'Address, phone, WhatsApp number, email, website, principal, registration number and social media links from Info & Setting, in one answer. A field you left empty is "".',
    '{ "address": "…", "phone": "057-1234567", "whatsappNumber": "0300-1234567", "email": "info@yourschool.edu.pk", "website": "www.yourschool.edu.pk", "principalName": "…", "registrationNumber": "…", "socialMedia": { "facebook": "https://facebook.com/yourschool", "instagram": "", "youtube": "", "tiktok": "" } }'],
  ['/contact-phone', 'Contact phone', 'The contact phone from Info & Setting.', '{ "phone": "057-1234567" }'],
  ['/whatsapp-number', 'Alternate / WhatsApp number', 'The alternate / WhatsApp number from Info & Setting.', '{ "whatsappNumber": "0300-1234567" }'],
  ['/address', 'School address', 'The school address from Info & Setting.', '{ "address": "Main Road, Attock" }'],
  ['/email', 'School email', 'The school email address from Info & Setting.', '{ "email": "info@yourschool.edu.pk" }'],
  ['/website-address', 'Website address', 'The website address from Info & Setting.', '{ "website": "www.yourschool.edu.pk" }'],
  ['/principal', 'Principal / head name', 'The principal / head name from Info & Setting.', '{ "principalName": "…" }'],
  ['/registration-number', 'Registration / EMIS number', 'The registration / EMIS number of the school from Info & Setting.', '{ "registrationNumber": "…" }'],
  ['/social-media', 'Social media links', 'Facebook, Instagram, YouTube and TikTok links from Info & Setting. Show only the ones that are not empty.', '{ "facebook": "https://facebook.com/yourschool", "instagram": "", "youtube": "https://youtube.com/@yourschool", "tiktok": "" }'],
  ['/result?regNo=REG_NO&name=FULL_NAME', 'Student result', 'One student\'s results by registration number AND full name (both must match). Only results you have sent to parents.',
    '{ "student": { "name": "Ali Raza", "regNo": "ABC_77001", "className": "Class 5", "section": "A" }, "results": [ { "session": "2025-2026", "term": "first-term", "termName": "First Term", "subjects": [ { "name": "Maths", "total": 100, "obtained": 88, "absent": false } ], "totalMarks": 100, "obtainedMarks": 88, "percentage": 88 } ] }'],
];

function webApiUrl(extra) { return _settingsUrl('/website/api-access' + (extra || '')); }
function webApiBase(schoolId) { return WEBSITE_PUBLIC_BASE + '/' + encodeURIComponent(schoolId || _getSchoolId() || ''); }

async function webLoadApi() {
  if (_webApiLoading) return _webApiLoading;
  if (_webMode() === 'offline') return;
  _webApiLoading = (async () => {
    try {
      const res = await fetch(webApiUrl(), { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(await _webErrorText(res));
      _webApi = await res.json();
      _webApiLoaded = true;
    } catch (err) {
      console.error('[Website API] not loaded:', err);
    } finally {
      _webApiLoading = null;
      webPaintApiButton();
    }
  })();
  return _webApiLoading;
}

/** "Get API" before the key exists; "API Keys & Docs" after. */
function webPaintApiButton() {
  const text = document.getElementById('web-api-btn-text');
  const dot = document.getElementById('web-api-dot');
  const btn = document.getElementById('web-api-btn');
  const a = _webApi && _webApi.access;
  const on = !!(a && a.active);
  if (text) text.textContent = a ? Tp('set.webApiKeysDocs', 'API Keys & Docs') : Tp('set.webGetApi', 'Get API');
  // green = working; amber = keys made but no website URL yet (the API gives no data)
  const st = a ? (a.status || (a.disabled ? 'disabled' : on ? 'on' : 'no-url')) : '';
  if (dot) { dot.hidden = !a; dot.className = 'web-api-dot' + (a ? (st === 'on' ? ' web-api-dot--approved' : st === 'disabled' ? ' web-api-dot--rejected' : ' web-api-dot--pending') : ''); }
  if (btn) {
    btn.classList.toggle('has-request', !!a);
    btn.title = a ? (on ? Tp('set.webApiBtnTitleOn', 'Your API key, documentation and addresses')
                        : Tp('set.webApiBtnTitleOff', 'API is off until you add your website URL')) : Tp('set.webApiBtnTitle', 'Connect your own website to this content');
  }
}

function webApiShowStep(step) {
  ['info', 'form', 'status'].forEach(k => {
    const el = document.getElementById('web-api-step-' + k);
    if (el) el.hidden = k !== step;
  });
  const order = ['info', 'form', 'status'];
  document.querySelectorAll('#web-api-overlay .web-api-stepdot').forEach(d => {
    d.classList.toggle('is-done', order.indexOf(d.dataset.step) < order.indexOf(step));
    d.classList.toggle('is-current', d.dataset.step === step);
  });
  if (step === 'form') webApiFillForm();
  if (step === 'status') webApiRenderStatus();
  const first = document.querySelector('#web-api-step-' + step + ' input:not([readonly]), #web-api-step-' + step + ' button');
  if (first) setTimeout(() => first.focus(), 30);
}

async function webOpenApi() {
  const ov = document.getElementById('web-api-overlay');
  if (!ov) return;
  if (_webMode() === 'offline') {
    showToast(Tp('set.webOffline', 'Website Management needs the internet, so it is not available for schools that work offline only.'), 'error');
    return;
  }
  ov.hidden = false;
  document.addEventListener('keydown', webApiKey);
  _webApiEditing = false;
  _webApiShowKey = false;
  _webApiPanel = '';
  await webLoadApi();
  if (!_webApiLoaded) { webApiShowStep('status'); return; }
  webApiShowStep(_webApi.access ? 'status' : 'info');
}

function webCloseApi() {
  const ov = document.getElementById('web-api-overlay');
  if (ov) ov.hidden = true;
  document.removeEventListener('keydown', webApiKey);
  // the public key and password are shown again only after the API password is entered
  webApiForget();
  _webApiPanel = '';
  ['web-api-pw', 'web-api-pw2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const btn = document.getElementById('web-api-btn');
  if (btn) btn.focus();
}

function webApiKey(e) { if (e.key === 'Escape') webCloseApi(); }

function webApiBack() { webApiShowStep(_webApiEditing ? 'status' : 'info'); }

function webApiPickPlatform(p) {
  _webApiPlatform = p;
  document.querySelectorAll('#web-api-platforms .web-api-plat').forEach(b => {
    const on = b.dataset.platform === p;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  const other = document.getElementById('web-api-platform-other');
  if (other) other.hidden = p !== 'other';
  document.getElementById('web-api-error').hidden = true;
}

function webApiSchoolName() {
  return (_webApi && _webApi.schoolName) || ((typeof _serverSettings !== 'undefined' && _serverSettings && _serverSettings.schoolName) || '').trim();
}

function webApiFillForm() {
  const a = _webApi && _webApi.access;
  document.getElementById('web-api-school-name').value = webApiSchoolName() || '—';
  document.getElementById('web-api-school-id').value = (_webApi && _webApi.schoolId) || _getSchoolId() || '';
  document.getElementById('web-api-url').value = a ? a.websiteUrl : '';
  document.getElementById('web-api-platform-other').value = a ? a.platformOther : '';
  webApiPickPlatform(a ? a.platform : '');
  document.getElementById('web-api-error').hidden = true;
  document.getElementById('web-api-url').classList.remove('web-invalid');
  // first time: new password + confirm + checklist; editing: only the current API password (needed to save)
  document.getElementById('web-api-pw-wrap').hidden = false;
  ['web-api-pw2-wrap', 'web-api-pw-rules-wrap'].forEach(id => { document.getElementById(id).hidden = !!a; });
  const pwLabel = document.querySelector('label[for="web-api-pw"]');
  if (pwLabel) pwLabel.textContent = a ? Tp('set.webApiPwToSave', 'Your API password (needed to save changes)') : Tp('set.webApiPassword', 'API Password');
  const pw = document.getElementById('web-api-pw');
  const pw2 = document.getElementById('web-api-pw2');
  pw.value = '';
  pw2.value = '';
  pw.type = pw2.type = 'password';
  // no saved browser password may be filled in here
  [pw, pw2].forEach(webApiNoAutofill);
  pw.classList.remove('web-invalid');
  pw2.classList.remove('web-invalid');
  if (!pw.dataset.wired) {
    pw.dataset.wired = '1';
    const upd = () => {
      webApiPaintRules('web-api-pw-rules', pw.value, pw2.value);
      pw.classList.remove('web-invalid');
      pw2.classList.remove('web-invalid');
    };
    pw.addEventListener('input', upd);
    pw2.addEventListener('input', upd);
  }
  webApiPaintRules('web-api-pw-rules', '', '');
  document.getElementById('web-api-form-title').textContent = a ? Tp('set.webApiEditTitle', 'Update your details') : Tp('set.webApiFormTitle2', 'Get your API key');
  document.getElementById('web-api-submit-text').textContent = a ? Tp('set.webApiSaveChanges', 'Save changes') : Tp('set.webSubmit', 'Submit');
}

async function webSubmitApi() {
  const err = document.getElementById('web-api-error');
  const urlEl = document.getElementById('web-api-url');
  const fail = (msg, el) => { err.textContent = msg; err.hidden = false; if (el) { el.classList.add('web-invalid'); el.focus(); } };
  const url = urlEl.value.trim();
  if (url && !webVideoLinkOk(url)) return fail(Tp('set.webApiBadUrl', 'Enter the full website address, e.g. https://www.yourschool.edu.pk — or leave it empty and add it later.'), urlEl);
  if (!_webApiPlatform) return fail(Tp('set.webApiNeedPlatform', 'Choose your website platform.'));
  const firstTime = !(_webApi && _webApi.access);
  const pwEl = document.getElementById('web-api-pw');
  const pw2El = document.getElementById('web-api-pw2');
  if (firstTime) {
    const weak = webApiWeakPassword(pwEl.value, pw2El.value);
    if (weak) return fail(weak, weak === webApiMismatchText() ? pw2El : pwEl);
  } else if (!pwEl.value) {
    return fail(Tp('set.webApiPwToSaveErr', 'Enter your API password to save the changes.'), pwEl);
  }
  const btn = document.getElementById('web-api-submit');
  btn.disabled = true;
  try {
    const res = await fetch(webApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({
        websiteUrl: url, platform: _webApiPlatform,
        platformOther: _webApiPlatform === 'other' ? document.getElementById('web-api-platform-other').value.trim() : '',
      }, { password: pwEl.value })),
    });
    if (!res.ok) throw new Error(await _webErrorText(res));
    const a = await res.json();
    const first = firstTime;
    _webApi = _webApi || { schoolId: _getSchoolId(), schoolName: document.getElementById('web-api-school-name').value };
    // the new key is not kept: it is shown (masked until then) after the eye button + API password
    if (a.publicKey) delete a.publicKey;
    webApiForget();
    _webApi.access = a;
    pwEl.value = '';
    pw2El.value = '';
    _webApiLoaded = true;
    _webApiEditing = false;
    webPaintApiButton();
    webApiShowStep('status');
    if (first) showToast(Tp('set.webApiReady2', 'Your public key is ready.'), 'success');
  } catch (e2) {
    fail(Tp('set.webApiSendFailed', 'Not saved: ') + e2.message);
  } finally {
    btn.disabled = false;
  }
}

function webApiPlatformName(a) {
  if (a.platform === 'custom') return 'Custom (HTML, CSS, JS)';
  if (a.platform === 'wordpress') return 'WordPress';
  return a.platformOther ? Tp('set.webApiOther', 'Other') + ': ' + a.platformOther : Tp('set.webApiOther', 'Other');
}

function webApiDate(ms) {
  if (!ms) return '';
  try { return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  catch (e) { return ''; }
}

async function webCopy(text) {
  try { await navigator.clipboard.writeText(text); showToast(Tp('set.webCopied', 'Copied.'), 'success'); }
  catch (e) { showToast(Tp('set.webCopyFailed', 'Could not copy. Select the text and copy it.'), 'error'); }
}

/* ── API password rules (the server checks the same ones) ── */
const WEB_API_PW_RULES = [
  ['len', 'At least 10 characters', pw => pw.length >= 10 && pw.length <= 128],
  ['upper', 'A capital letter (A-Z)', pw => /[A-Z]/.test(pw)],
  ['lower', 'A small letter (a-z)', pw => /[a-z]/.test(pw)],
  ['digit', 'A number (0-9)', pw => /[0-9]/.test(pw)],
  ['symbol', 'A symbol, e.g. ! @ # $ %', pw => /[^A-Za-z0-9\s]/.test(pw)],
  ['space', 'No spaces', pw => pw.length > 0 && !/\s/.test(pw)],
  ['school', 'Does not contain the school ID', pw => {
    const id = String((_webApi && _webApi.schoolId) || _getSchoolId() || '').toLowerCase();
    return pw.length > 0 && (!id || pw.toLowerCase().indexOf(id) < 0);
  }],
];

function webApiMismatchText() { return Tp('set.webApiPwMismatch', 'The two passwords are not the same.'); }

/** '' when strong and both boxes match, otherwise what to fix. */
function webApiWeakPassword(pw, pw2) {
  const miss = WEB_API_PW_RULES.find(r => !r[2](pw || ''));
  if (miss) return Tp('set.webApiPwWeak', 'Make the API password stronger: ') + Tp('set.webApiRule_' + miss[0], miss[1]).toLowerCase() + '.';
  if (pw !== pw2) return webApiMismatchText();
  return '';
}

/** Live checklist under a new-password box. */
function webApiPaintRules(listId, pw, pw2) {
  const ul = document.getElementById(listId);
  if (!ul) return;
  const items = WEB_API_PW_RULES.map(([k, label, test]) => [Tp('set.webApiRule_' + k, label), test(pw || '')]);
  items.push([Tp('set.webApiRule_match', 'Both passwords match'), !!pw && pw === pw2]);
  ul.replaceChildren(...items.map(([label, ok]) => webEl('li', { class: ok ? 'is-ok' : '' },
    [webIcon(ok ? 'fa-circle-check' : 'fa-circle'), ' ' + label])));
}

function webApiToggleEye(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  const show = el.type === 'password';
  el.type = show ? 'text' : 'password';
  const i = btn && btn.querySelector('i');
  if (i) i.className = 'fas ' + (show ? 'fa-eye-slash' : 'fa-eye');
}

/** A password box with an eye button, for the key page. */
/**
 * Stops the browser / password managers from filling a SAVED password (e.g. the login one) into an
 * API password box. The box is read-only until the user clicks it (browsers don't fill read-only
 * boxes), is marked for password managers to skip, and anything that appears without the user
 * typing or pasting it is removed.
 */
function webApiNoAutofill(input) {
  if (!input) return input;
  // (re)start: read-only until clicked, nothing typed yet
  input.readOnly = true;
  input.dataset.typed = '';
  const sweep = () => { if (!input.dataset.typed && input.value) input.value = ''; };
  [80, 400, 1200].forEach(ms => setTimeout(sweep, ms));
  if (input.dataset.noAutofill) return input;
  input.dataset.noAutofill = '1';
  input.setAttribute('autocomplete', 'new-password');
  input.setAttribute('data-lpignore', 'true');      // LastPass
  input.setAttribute('data-1p-ignore', 'true');     // 1Password
  input.setAttribute('data-bwignore', 'true');      // Bitwarden
  input.setAttribute('data-form-type', 'other');    // Dashlane
  const unlock = () => { input.readOnly = false; };
  input.addEventListener('pointerdown', unlock);
  input.addEventListener('focus', unlock);
  const mark = () => { input.dataset.typed = '1'; };
  input.addEventListener('keydown', mark);
  input.addEventListener('paste', mark);
  input.addEventListener('drop', mark);
  input.addEventListener('beforeinput', mark);         // real typing / phone keyboards / voice (autofill sends none)
  input.addEventListener('compositionstart', mark);
  input.addEventListener('input', sweep);
  return input;
}

function webApiPwInput(id, label) {
  return webEl('div', { class: 'var-item' }, [
    webEl('label', { for: id, text: label }),
    webEl('div', { class: 'web-api-pwbox' }, [
      webApiNoAutofill(webEl('input', { type: 'password', id, class: 'var-input', maxlength: '128' })),
      webEl('button', { type: 'button', class: 'web-api-eye', 'aria-label': 'Show password', onclick: (e) => webApiToggleEye(id, e.currentTarget) }, [webIcon('fa-eye')]),
    ]),
  ]);
}

/** POST to one of the key routes; returns the JSON or throws with the server's message. */
async function webApiPost(extra, body) {
  const res = await fetch(webApiUrl(extra), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await _webErrorText(res));
  return res.json();
}

function webApiTakeKey(a) {
  if (a.publicKey) { _webApiKey = a.publicKey; delete a.publicKey; }
  _webApi.access = a;
  webPaintApiButton();
}

/* ── Key page: everything below needs the API password ──
   Panels: unlock (eye button), change, newkey, disable, enable, delete, reset (one-time code). */
const WEB_API_MASK = '$%$%**^^%%$%$%**^^%%';

/** Forget the shown key and password (eye-slash, closing the window, after delete). */
function webApiForget() {
  _webApiKey = '';
  _webApiPw = '';
  _webApiShowKey = false;
}

/** Runs one of the password forms on the key page. */
async function webApiRun(kind) {
  if (_webApiBusy) return;
  const err = document.getElementById('web-api-panel-error');
  const v = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const fail = (msg, id) => {
    if (err) { err.textContent = msg; err.hidden = false; }
    const el = id && document.getElementById(id);
    if (el) { el.classList.add('web-invalid'); el.focus(); }
  };
  if (err) err.hidden = true;
  const pwKinds = { unlock: 1, newkey: 1, disable: 1, enable: 1, delete: 1 };
  if (pwKinds[kind] && !v('web-api-panel-pw')) return fail(Tp('set.webApiPwEnter', 'Enter your API password.'), 'web-api-panel-pw');
  let route, body, done;
  if (kind === 'unlock') {
    route = '/reveal'; body = { password: v('web-api-panel-pw') };
  } else if (kind === 'change') {
    if (!v('web-api-cur-pw')) return fail(Tp('set.webApiPwEnterCur', 'Enter your current API password.'), 'web-api-cur-pw');
    const weak = webApiWeakPassword(v('web-api-new-pw'), v('web-api-new-pw2'));
    if (weak) return fail(weak, weak === webApiMismatchText() ? 'web-api-new-pw2' : 'web-api-new-pw');
    route = '/password'; body = { currentPassword: v('web-api-cur-pw'), newPassword: v('web-api-new-pw') };
    done = Tp('set.webApiPwChanged', 'API password changed. Your public key is new — update it on your website.');
  } else if (kind === 'newkey') {
    route = '/key'; body = { password: v('web-api-panel-pw') };
    done = Tp('set.webApiNewKeyDone2', 'New public key made. Update it on your website and download the documentation again.');
  } else if (kind === 'disable' || kind === 'enable') {
    route = '/status'; body = { password: v('web-api-panel-pw'), disabled: kind === 'disable' };
    done = kind === 'disable'
      ? Tp('set.webApiDisabledDone', 'API turned off. Your website gets no data until you turn it on again.')
      : Tp('set.webApiEnabledDone', 'API turned on again. Your keys have not changed.');
  } else if (kind === 'delete') {
    const ok = await showConfirmDialog(
      Tp('set.webApiDeleteQ', 'Delete your website API access? Your public key, secret key and API password are removed and your website stops getting data. You can get a new API later.'),
      { title: Tp('set.webApiDelete', 'Delete API access'), confirmLabel: Tp('set.webApiDeleteBtn', 'Delete') });
    if (!ok) return;
    route = '/delete'; body = { password: v('web-api-panel-pw') };
  } else if (kind === 'reset') {
    if (!v('web-api-reset-code').trim()) return fail(Tp('set.webApiCodeEnter', 'Enter the one-time reset code.'), 'web-api-reset-code');
    const weak = webApiWeakPassword(v('web-api-new-pw'), v('web-api-new-pw2'));
    if (weak) return fail(weak, weak === webApiMismatchText() ? 'web-api-new-pw2' : 'web-api-new-pw');
    route = '/reset'; body = { code: v('web-api-reset-code').trim(), newPassword: v('web-api-new-pw') };
    done = Tp('set.webApiResetDone', 'New API password set. Your public key is new — update it on your website.');
  } else return;

  _webApiBusy = true;
  const btns = document.querySelectorAll('#web-api-step-status .web-api-panel button');
  btns.forEach(bn => { bn.disabled = true; });
  try {
    const out = await webApiPost(route, body);
    if (kind === 'delete') {
      _webApi.access = null;
      webApiForget();
      _webApiPanel = '';
      webPaintApiButton();
      showToast(Tp('set.webApiDeleted', 'Website API access deleted.'), 'success');
      webApiShowStep('info');
      return;
    }
    // The password was just entered, so the (new) key is shown. The password shown is the one typed:
    // the server never sends it back (it keeps only a hash).
    if (out.publicKey) {
      _webApiPw = (kind === 'unlock' || kind === 'newkey') ? body.password : body.newPassword;
      _webApiShowKey = true;
    }
    webApiTakeKey(out);
    _webApiPanel = '';
    webApiRenderStatus();
    if (done) showToast(done, 'success');
  } catch (e) {
    btns.forEach(bn => { bn.disabled = false; });
    const box = { unlock: 'web-api-panel-pw', newkey: 'web-api-panel-pw', disable: 'web-api-panel-pw', enable: 'web-api-panel-pw',
      delete: 'web-api-panel-pw', change: 'web-api-cur-pw', reset: 'web-api-reset-code' }[kind];
    fail(e.message, box);
  } finally {
    _webApiBusy = false;
  }
}

function webApiOpenPanel(kind) {
  _webApiPanel = kind;
  webApiRenderStatus();
  const first = document.querySelector('#web-api-step-status .web-api-panel input');
  if (first) setTimeout(() => first.focus(), 30);
}

/** The small password form on the key page. */
function webApiPanelNode(kind) {
  const errBox = webEl('div', { class: 'web-field-error', id: 'web-api-panel-error', role: 'alert', hidden: true });
  const cancel = webEl('button', { type: 'button', class: 'btn-outline', onclick: () => { _webApiPanel = ''; webApiRenderStatus(); } }, [Tp('set.cancelBtn', 'Cancel')]);
  const rulesLive = () => {
    const ul = webEl('ul', { class: 'web-api-rules', id: 'web-api-panel-rules', 'aria-live': 'polite' });
    setTimeout(() => {
      const a = document.getElementById('web-api-new-pw'), b = document.getElementById('web-api-new-pw2');
      if (!a || !b) return;
      const upd = () => webApiPaintRules('web-api-panel-rules', a.value, b.value);
      a.addEventListener('input', upd);
      b.addEventListener('input', upd);
      upd();
    });
    return ul;
  };
  const pwOnly = () => [webApiPwInput('web-api-panel-pw', Tp('set.webApiPassword', 'API Password'), 'current-password')];
  const P = {
    unlock: [Tp('set.webApiLocked2', 'Enter your API password to see your public key and password'),
      Tp('set.webApiLockedX2', 'Your public key, API password and the documentation download are protected by the API password you set.'),
      pwOnly, Tp('set.webApiUnlock2', 'Show'), 'fa-eye'],
    change: [Tp('set.webApiChangePw', 'Change API password'),
      Tp('set.webApiChangePwX', 'Your public key changes with the password. The old public key stops working at once.'),
      () => [webApiPwInput('web-api-cur-pw', Tp('set.webApiCurPw', 'Current API Password'), 'current-password'),
        webApiPwInput('web-api-new-pw', Tp('set.webApiNewPw', 'New API Password'), 'new-password'),
        webApiPwInput('web-api-new-pw2', Tp('set.webApiPassword2', 'Confirm API Password'), 'new-password'), rulesLive()],
      Tp('set.webApiChangePw', 'Change API password'), 'fa-lock'],
    newkey: [Tp('set.webApiNewKey2', 'Generate new public key'),
      Tp('set.webApiNewKeyX', 'A new secret key is made on the server, which gives a new public key. The current public key stops working at once, so your website needs the new one.'),
      pwOnly, Tp('set.webApiNewKey2', 'Generate new public key'), 'fa-rotate'],
    disable: [Tp('set.webApiDisable', 'Disable API'),
      Tp('set.webApiDisableX', 'Block all API access. Your website gets no data until you turn it on again. Your keys are kept.'),
      pwOnly, Tp('set.webApiDisable', 'Disable API'), 'fa-ban'],
    enable: [Tp('set.webApiEnable', 'Turn API on'),
      Tp('set.webApiEnableX', 'Allow your website to get data again with the same keys.'),
      pwOnly, Tp('set.webApiEnable', 'Turn API on'), 'fa-power-off'],
    delete: [Tp('set.webApiDelete', 'Delete API access'),
      Tp('set.webApiDeleteX', 'Removes your public key, secret key, API password and details. Your website stops getting data. You can get a new API later.'),
      pwOnly, Tp('set.webApiDelete', 'Delete API access'), 'fa-trash'],
    reset: [Tp('set.webApiForgot', 'Forgot password?'),
      Tp('set.webApiForgotX2', 'Ask SoftSchool for a one-time reset code (made in the Super Admin portal; it works once, for 15 minutes). A new secret key is made too, so your current public key stops working and your website needs the new one.'),
      () => [webEl('div', { class: 'var-item' }, [
          webEl('label', { for: 'web-api-reset-code', text: Tp('set.webApiResetCode', 'One-time reset code') }),
          webEl('input', { type: 'text', id: 'web-api-reset-code', class: 'var-input web-api-codeinput', maxlength: '20', autocomplete: 'off', placeholder: 'XXXXX-XXXXX', spellcheck: 'false', 'data-lpignore': 'true', 'data-1p-ignore': 'true' }),
        ]),
        webApiPwInput('web-api-new-pw', Tp('set.webApiNewPw', 'New API Password'), 'new-password'),
        webApiPwInput('web-api-new-pw2', Tp('set.webApiPassword2', 'Confirm API Password'), 'new-password'), rulesLive()],
      Tp('set.webApiResetBtn', 'Set new password'), 'fa-check'],
  };
  const [title, text, fields, btn, icon] = P[kind];
  const danger = kind === 'delete' || kind === 'disable';
  return webEl('div', { class: 'web-api-panel' + (danger ? ' web-api-panel--danger' : ''), 'data-panel': kind,
    onkeydown: (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); webApiRun(kind); } },
    oninput: (e) => { if (e.target.classList) e.target.classList.remove('web-invalid'); } }, [
    webEl('b', {}, [webIcon(icon), ' ' + title]),
    webEl('p', { class: 'var-hint', text }),
    webEl('div', { class: 'web-api-panel-fields' }, fields()),
    errBox,
    webEl('div', { class: 'web-row web-api-panel-btns' }, [
      kind === 'unlock'
        ? webEl('button', { type: 'button', class: 'web-link-btn', onclick: () => webApiOpenPanel('reset') }, [Tp('set.webApiForgot', 'Forgot password?')])
        : webEl('span'),
      webEl('div', { class: 'web-row' }, [
        cancel,
        webEl('button', { type: 'button', class: danger ? 'btn-primary web-btn-danger' : 'btn-primary', onclick: () => webApiRun(kind) }, [webIcon(icon), ' ' + btn]),
      ]),
    ]),
  ]);
}

/** One masked row: label, value (or $%$%**^^%%), eye button, copy (only while shown). */
function webApiSecretRow(label, value, id) {
  const shown = _webApiShowKey && !!value;
  return webEl('div', { class: 'web-api-keyrow' }, [
    webEl('span', { class: 'web-api-keylabel', text: label }),
    webEl('code', { class: 'web-api-key' + (shown ? '' : ' is-masked'), id, text: shown ? value : WEB_API_MASK }),
    webEl('button', { type: 'button', class: 'btn-outline web-btn-sm web-api-eyebtn', 'aria-label': shown ? 'Hide' : 'Show',
      onclick: () => {
        if (shown) { webApiForget(); _webApiPanel = ''; webApiRenderStatus(); }
        else webApiOpenPanel('unlock');
      } }, [webIcon(shown ? 'fa-eye-slash' : 'fa-eye'), ' ' + (shown ? Tp('set.webHide', 'Hide') : Tp('set.webShow', 'Show'))]),
    shown ? webEl('button', { type: 'button', class: 'btn-outline web-btn-sm', onclick: () => webCopy(value) }, [webIcon('fa-copy'), ' ' + Tp('set.webCopy', 'Copy')]) : null,
  ]);
}

/** Step 3: status, the keys (masked until the password is entered), documentation and every address. */
function webApiRenderStatus() {
  const box = document.getElementById('web-api-step-status');
  if (!box) return;
  if (!_webApiLoaded) {
    box.replaceChildren(webEl('div', { class: 'web-field-error' }, [Tp('set.webApiLoadFailed', 'Could not load your API details. Check the internet connection and try again.')]),
      webEl('div', { class: 'web-api-foot' }, [webEl('span'), webEl('button', { type: 'button', class: 'btn-primary', onclick: () => webOpenApi() }, [Tp('set.webRetry', 'Try again')])]));
    return;
  }
  const a = _webApi.access;
  if (!a) { webApiShowStep('info'); return; }
  const base = webApiBase(a.schoolId);
  const unlocked = _webApiShowKey && !!_webApiKey;
  const status = a.status || (a.disabled ? 'disabled' : a.active ? 'on' : 'no-url');

  let banner;
  if (status === 'disabled') {
    banner = webEl('div', { class: 'web-api-status web-api-status--rejected' }, [
      webIcon('fa-ban'),
      webEl('div', {}, [
        webEl('b', { text: Tp('set.webApiDisabledT', 'Your website API is turned off') }),
        webEl('p', { text: Tp('set.webApiDisabledX', 'All API access is blocked, so your website gets no data. Your keys are kept.') }),
        webEl('button', { type: 'button', class: 'btn-primary web-btn-sm', onclick: () => webApiOpenPanel('enable') }, [webIcon('fa-power-off'), ' ' + Tp('set.webApiEnable', 'Turn API on')]),
      ]),
    ]);
  } else if (status === 'no-url') {
    banner = webEl('div', { class: 'web-api-status web-api-status--pending' }, [
      webIcon('fa-triangle-exclamation'),
      webEl('div', {}, [
        webEl('b', { text: Tp('set.webApiOffT', 'The API is off until you add your website URL') }),
        webEl('p', { text: Tp('set.webApiOffX', 'Your keys are ready, but the API gives no data until the website URL is added.') }),
        webEl('button', { type: 'button', class: 'btn-primary web-btn-sm', onclick: () => { _webApiEditing = true; webApiShowStep('form'); setTimeout(() => document.getElementById('web-api-url').focus(), 40); } },
          [webIcon('fa-link'), ' ' + Tp('set.webApiAddUrl', 'Add website URL')]),
      ]),
    ]);
  } else {
    banner = webEl('div', { class: 'web-api-status web-api-status--approved' }, [
      webIcon('fa-circle-check'),
      webEl('div', {}, [
        webEl('b', { text: Tp('set.webApiOnT', 'Your website API is on') }),
        webEl('p', { text: Tp('set.webApiReadyX2', 'Put your School ID and public key in your website code, or give them with the documentation to whoever builds your website. Anything you hide in Website Management is not sent.') }),
      ]),
    ]);
  }

  const keyBox = webEl('div', { class: 'web-api-keybox' }, [
    webEl('div', { class: 'web-api-keyhead' }, [
      webEl('b', {}, [webIcon('fa-key'), ' ' + Tp('set.webApiYourKeys', 'Your API keys')]),
      webEl('small', { text: Tp('set.webApiKeyMade', 'Made') + ' ' + webApiDate(a.keyCreatedAt) }),
    ]),
    webEl('div', { class: 'web-api-keyrow' }, [
      webEl('span', { class: 'web-api-keylabel', text: Tp('set.webApiSchoolId', 'School ID') }),
      webEl('code', { class: 'web-api-key', text: a.schoolId }),
      webEl('button', { type: 'button', class: 'btn-outline web-btn-sm', onclick: () => webCopy(a.schoolId) }, [webIcon('fa-copy'), ' ' + Tp('set.webCopy', 'Copy')]),
    ]),
    webApiSecretRow(Tp('set.webApiPublicKey', 'Public key'), _webApiKey, 'web-api-key-value'),
    webApiSecretRow(Tp('set.webApiPassword', 'API Password'), _webApiPw, 'web-api-pw-value'),
    _webApiPanel ? webApiPanelNode(_webApiPanel) : null,
    webEl('div', { class: 'web-api-secretrow' }, [
      webIcon('fa-user-shield'),
      webEl('span', { text: Tp('set.webApiSecretNote', 'Secret key: made by SoftSchool and kept safely on the server. It is never shown. Each API call is checked against your password and this secret key.') }),
    ]),
    webEl('p', { class: 'var-hint', text: Tp('set.webApiKeyHint2', 'Your website sends the School ID (in the address) and the public key (X-Public-Key header, or ?public_key=…). Never put your API password in website code.') }),
  ]);

  const docBtn = webEl('button', { type: 'button', class: 'btn-primary web-api-docbtn', disabled: !unlocked, onclick: webDownloadApiDocs }, [
    webIcon('fa-file-arrow-down'), ' ' + Tp('set.webApiDownloadDocs', 'Download API documentation'),
  ]);

  const eps = webEl('details', { class: 'web-api-epsbox' }, [
    webEl('summary', { text: Tp('set.webApiAllAddresses', 'All API addresses ({n})').replace('{n}', WEB_API_ENDPOINTS.length) }),
    webEl('div', { class: 'web-api-endpoints' }, WEB_API_ENDPOINTS.map(([path, title, what]) => webEl('div', { class: 'web-api-ep' }, [
      webEl('span', { class: 'web-api-ep-label' }, [webEl('b', { text: title }), ' — ' + what]),
      webEl('code', { text: 'GET ' + base + path }),
      webEl('button', { type: 'button', class: 'btn-outline web-btn-sm', onclick: () => webCopy(base + path.replace(/\?.*$/, '')) }, [webIcon('fa-copy'), ' ' + Tp('set.webCopy', 'Copy')]),
    ]))),
  ]);

  const statusText = { on: Tp('set.webApiStOn', 'On'), 'no-url': Tp('set.webApiStNoUrl', 'Off — website URL not added'), disabled: Tp('set.webApiStDisabled', 'Turned off (blocked)') }[status];
  const rows = [
    [Tp('set.webApiSchoolName', 'School Name'), webApiSchoolName()],
    [Tp('set.webApiSchoolId', 'School ID'), a.schoolId],
    [Tp('set.webApiUrl', 'Website URL'), a.websiteUrl || Tp('set.webApiNoUrl2', 'Not added yet — API is off')],
    [Tp('set.webApiPlatform', 'Website Platform'), webApiPlatformName(a)],
    [Tp('set.webApiStatus', 'API status'), statusText],
  ];

  box.replaceChildren(
    banner,
    keyBox,
    webEl('div', { class: 'web-api-docrow' }, [docBtn, webEl('span', { class: 'var-hint', text: unlocked
      ? Tp('set.webApiDocHint3', 'One file with your School ID, public key, every address (website content, photos, videos, student results…), example answers and ready-to-use code.')
      : Tp('set.webApiDocLocked2', 'Press Show and enter your API password to download the documentation.') })]),
    eps,
    webEl('dl', { class: 'web-api-details' }, rows.flatMap(([k, v]) => [webEl('dt', { text: k }), webEl('dd', { text: v || '—' })])),
    webEl('div', { class: 'web-api-manage' }, [
      webEl('b', { text: Tp('set.webApiManage', 'Manage (needs your API password)') }),
      webEl('div', { class: 'web-api-manage-btns' }, [
        webEl('button', { type: 'button', class: 'btn-outline', onclick: () => { _webApiEditing = true; webApiShowStep('form'); } },
          [webIcon('fa-pen'), ' ' + (a.websiteUrl ? Tp('set.webApiEditDetails2', 'Edit website URL & platform') : Tp('set.webApiAddUrl', 'Add website URL'))]),
        webEl('button', { type: 'button', class: 'btn-outline', onclick: () => webApiOpenPanel('change') }, [webIcon('fa-lock'), ' ' + Tp('set.webApiChangePw', 'Change API password')]),
        webEl('button', { type: 'button', class: 'btn-outline', onclick: () => webApiOpenPanel('newkey') }, [webIcon('fa-rotate'), ' ' + Tp('set.webApiNewKey2', 'Generate new public key')]),
        status === 'disabled'
          ? webEl('button', { type: 'button', class: 'btn-outline', onclick: () => webApiOpenPanel('enable') }, [webIcon('fa-power-off'), ' ' + Tp('set.webApiEnable', 'Turn API on')])
          : webEl('button', { type: 'button', class: 'btn-outline web-danger', onclick: () => webApiOpenPanel('disable') }, [webIcon('fa-ban'), ' ' + Tp('set.webApiDisable', 'Disable API')]),
        webEl('button', { type: 'button', class: 'btn-outline web-danger', onclick: () => webApiOpenPanel('delete') }, [webIcon('fa-trash'), ' ' + Tp('set.webApiDelete', 'Delete API access')]),
      ]),
    ]),
    webEl('div', { class: 'web-api-foot' }, [
      webEl('span'),
      webEl('button', { type: 'button', class: 'btn-primary', onclick: webCloseApi }, [Tp('set.closeBtn', 'Close')]),
    ]),
  );
  if (_webApiPanel) {
    const pnl = box.querySelector('.web-api-panel');
    if (pnl && pnl.scrollIntoView) pnl.scrollIntoView({ block: 'nearest' });
  }
}

/* ───────── API documentation (downloaded as one HTML file that opens in any browser) ───────── */
function webDocEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function webBuildApiDocs() {
  const a = _webApi.access;
  const KEY = _webApiKey;
  const name = webApiSchoolName() || a.schoolId;
  const base = webApiBase(a.schoolId);
  const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const e = webDocEsc;
  const rowsHtml = WEB_API_ENDPOINTS.map(([path, title, what], i) =>
    `<tr><td>${i + 1}</td><td><b>${e(title)}</b><br><span class="muted">${e(what)}</span></td><td><code>${e(base + path)}</code></td></tr>`).join('');
  const detailHtml = WEB_API_ENDPOINTS.map(([path, title, what, example]) => `
    <div class="ep">
      <h3>${e(title)}</h3>
      <p>${e(what)}</p>
      <p><span class="get">GET</span> <code>${e(base + path)}</code></p>
      <p class="muted">Example answer:</p>
      <pre>${e(example)}</pre>
    </div>`).join('');
  const jsExample = `<!-- Put this in your web page -->
<div id="about"></div>
<script>
  const SCHOOL_ID = "${a.schoolId}";
  const PUBLIC_KEY = "${KEY}";
  const BASE = "https://thesoftschool.com/api/public/website/" + SCHOOL_ID;

  fetch(BASE + "/sections/about-us", { headers: { "X-Public-Key": PUBLIC_KEY } })
    .then(res => res.json())
    .then(answer => {
      document.getElementById("about").textContent = answer.data.text;
    });
</script>`;
  const resultExample = `<form id="rs">
  <input id="reg" placeholder="Registration number" required>
  <input id="nm" placeholder="Student full name" required>
  <button>Show result</button>
</form>
<div id="out"></div>
<script>
  document.getElementById("rs").onsubmit = async (ev) => {
    ev.preventDefault();
    const q = "?regNo=" + encodeURIComponent(document.getElementById("reg").value)
            + "&name=" + encodeURIComponent(document.getElementById("nm").value);
    const res = await fetch("https://thesoftschool.com/api/public/website/${a.schoolId}/result" + q,
                            { headers: { "X-Public-Key": "${KEY}" } });
    const out = document.getElementById("out");
    if (!res.ok) { out.textContent = "No result found. Check the registration number and name."; return; }
    const data = await res.json();
    out.textContent = "";
    data.results.forEach(r => {
      const p = document.createElement("p");
      p.textContent = data.student.name + " — " + r.termName + " " + r.session + ": "
                    + r.obtainedMarks + " / " + r.totalMarks + " (" + r.percentage + "%)";
      out.appendChild(p);
    });
  };
</script>`;
  const mediaExample = `const head = { headers: { "X-Public-Key": "${KEY}" } };
const BASE = "https://thesoftschool.com/api/public/website/${a.schoolId}";

// Photos: "url" is a ready picture link
const photos = (await (await fetch(BASE + "/sections/photos", head)).json()).data;
photos.forEach(p => {
  const img = document.createElement("img");
  img.src = p.url; img.alt = p.caption;
  document.getElementById("photos").appendChild(img);
});

// Videos: "embedUrl" plays inside the page (YouTube / Vimeo); otherwise link to "video"
const videos = (await (await fetch(BASE + "/sections/videos", head)).json()).data;
videos.forEach(v => {
  const f = document.createElement("iframe");
  f.src = v.embedUrl; f.width = 560; f.height = 315; f.allowFullscreen = true;
  document.getElementById("videos").appendChild(f);
});`;
  const picExample = `// Pictures: put the file name after /images/
const pictureUrl = BASE + "/images/" + item.image;      // <img src="...">

// PDF downloads: put the file name after /files/
const pdfUrl = BASE + "/files/" + item.file;            // <a href="...">`;
  const wpExample = `<?php
// WordPress: add with a code-snippets plugin, then use the shortcode [school_about] on any page.
// School ID: ${a.schoolId} (it is part of the address below).
add_shortcode('school_about', function () {
    $res = wp_remote_get('${base}/sections/about-us', array(
        'headers' => array('X-Public-Key' => '${KEY}'),   // keep the key on the server side
        'timeout' => 15,
    ));
    if (is_wp_error($res)) return '';
    $answer = json_decode(wp_remote_retrieve_body($res), true);
    return '<p>' . esc_html($answer['data']['text'] ?? '') . '</p>';
});`;
  const curlExample = `curl -H "X-Public-Key: ${KEY}" ${base}/stats`;
  const nodeExample = `// Backend (Node.js 18+): the public key stays on your server, out of the visitors' browser.
const SCHOOL_ID = "${a.schoolId}";
const PUBLIC_KEY = process.env.SOFTSCHOOL_PUBLIC_KEY;   // put the key in an environment variable

const res = await fetch("https://thesoftschool.com/api/public/website/" + SCHOOL_ID + "/classes", {
  headers: { "X-Public-Key": PUBLIC_KEY },
});
const data = await res.json();   // { classes: [ ... ] }`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(name)} — Website API documentation</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #1f2937; line-height: 1.6; margin: 0; background: #f8fafc; }
  main { max-width: 900px; margin: 0 auto; padding: 32px 24px 60px; background: #fff; }
  h1 { font-size: 28px; margin: 0 0 4px; } h2 { font-size: 21px; margin: 36px 0 10px; padding-top: 10px; border-top: 2px solid #e5e7eb; }
  h3 { font-size: 16px; margin: 0 0 4px; } p { margin: 6px 0; }
  .muted { color: #6b7280; font-size: 14px; }
  .box { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin: 12px 0; }
  .key { background: #ecfdf5; border-color: #a7f3d0; } .warn { background: #fffbeb; border-color: #fde68a; }
  code { font-family: Consolas, Menlo, monospace; font-size: 13px; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; word-break: break-all; }
  pre { font-family: Consolas, Menlo, monospace; font-size: 12.5px; background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 10px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; } th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
  th { background: #f8fafc; } ol li, ul li { margin: 4px 0; }
  .get { display: inline-block; background: #2563eb; color: #fff; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 5px; }
  .ep { border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; margin: 12px 0; page-break-inside: avoid; }
  @media print { body { background: #fff; } main { padding: 0; } pre { white-space: pre-wrap; } }
</style>
</head>
<body><main>
  <h1>${e(name)} — Website API</h1>
  <p class="muted">School ID: <b>${e(a.schoolId)}</b> · Made on ${e(today)} by SoftSchool (Settings › Website Management)</p>

  <div class="box key">
    <h3>Your keys</h3>
    <p>School ID: <code>${e(a.schoolId)}</code></p>
    <p>Public key: <code>${e(KEY)}</code></p>
    <p class="muted">One public key for every address in this document. It is checked on the server against your API password and a secret key that SoftSchool keeps and never shows.
    If you change the API password or make a new public key in Settings, this one stops working — then download this document again.</p>
  </div>
  ${a.status === 'disabled' ? `<div class="box warn"><p><b>The API is turned off:</b> press "Turn API on" in Settings › Website Management › API Keys &amp; Docs. Until then every address answers <b>403</b>.</p></div>`
    : a.active ? '' : `<div class="box warn"><p><b>The API is off:</b> add your website URL in Settings › Website Management › API Keys &amp; Docs. Until then every address answers <b>403</b> and gives no data.</p></div>`}

  <h2>1. What is this?</h2>
  <p>Your school website can show the information you manage in SoftSchool — news, events, gallery, faculty and more — automatically. When you change something in SoftSchool, your website shows the change too, without editing the website.</p>
  <p>The public key opens <b>only</b> the information in this document. Student records, fees paid, staff details, attendance and everything else in SoftSchool stay private.</p>

  <h2>2. Quick start (3 steps)</h2>
  <ol>
    <li>Choose what to show, for example <b>News</b>: <code>${e(base)}/sections/news</code></li>
    <li>Ask for it with your public key in the <code>X-Public-Key</code> header (or add <code>?public_key=YOUR_PUBLIC_KEY</code> to the address). The School ID is already in the address.</li>
    <li>You get the answer as JSON. Put the parts you need on your page.</li>
  </ol>
  <pre>${e(curlExample)}</pre>

  <h2>3. All addresses</h2>
  <p>Every address only reads information (GET). Anything you <b>hide</b> in Website Management (an item or a whole section) is left out automatically, and lists come in the order you set.</p>
  <table><thead><tr><th>#</th><th>What you get</th><th>Address</th></tr></thead><tbody>${rowsHtml}</tbody></table>

  <h2>4. Pictures and PDF files</h2>
  <p>Answers give picture and PDF <b>file names</b>. Turn them into links like this (no key needed for these):</p>
  <pre>${e(picExample.replace(/BASE/g, '"' + base + '"'))}</pre>
  <p class="muted">Picture: <code>${e(base)}/images/&lt;file&gt;</code> · PDF: <code>${e(base)}/files/&lt;file&gt;</code></p>

  <h2>5. Where to put the School ID and public key</h2>
  <ul>
    <li><b>In your website's JavaScript (frontend):</b> easiest. Visitors' browsers can see the key, but it only opens the read-only information in this document.</li>
    <li><b>In your website's server code (backend — PHP, WordPress, Node.js…):</b> recommended. The key stays hidden on your server.</li>
    <li><b>Never</b> put your API password in website code. The password is only for Settings in SoftSchool.</li>
  </ul>
  <pre>${e(nodeExample)}</pre>

  <h2>5b. Example: plain website (HTML / JavaScript)</h2>
  <pre>${e(jsExample)}</pre>

  <h2>5c. Example: student result search</h2>
  <p>Parents type the registration number and full name. Both must match (capital / small letters and extra spaces do not matter). Only results you have <b>sent to parents</b> in SoftSchool are shown.</p>
  <pre>${e(resultExample)}</pre>

  <h2>5d. Example: photos and videos</h2>
  <pre>${e(mediaExample)}</pre>

  <h2>6. Example: WordPress</h2>
  <pre>${e(wpExample)}</pre>

  <h2>7. Every address in detail</h2>
  ${detailHtml}

  <h2>8. Good to know</h2>
  <ul>
    <li><b>News popup:</b> show it only when <code>"enabled": true</code>.</li>
    <li><b>Events:</b> <code>"status"</code> is <code>upcoming</code> or <code>completed</code>; it changes to completed by itself the day after the event.</li>
    <li><b>Classes:</b> <code>standardFee</code> is the monthly fee, <code>annualFee</code> is the annual fee.</li>
    <li><b>Results:</b> only results you sent to parents (Parent Portal › Results). A held-back result is not shown.</li>
    <li><b>Photos / videos:</b> <code>/sections/photos</code> and <code>/sections/videos</code> are the gallery split into pictures and videos, ready to show. <code>/sections/gallery</code> keeps both in your order.</li>
    <li><b>Hero headings:</b> <code>"level"</code> (h1 – h6) is the heading size chosen in SoftSchool.</li>
    <li>Empty text is <code>""</code> and empty lists are <code>[]</code>, so check before showing a section.</li>
  </ul>

  <h2>9. If something goes wrong</h2>
  <table><thead><tr><th>Answer</th><th>Meaning</th><th>What to do</th></tr></thead><tbody>
    <tr><td><b>401</b></td><td>Missing or wrong public key</td><td>Check the key, or copy the current public key from Settings › Website Management › API Keys &amp; Docs (needs the API password).</td></tr>
    <tr><td><b>403</b></td><td>The website URL is not added yet, or the school turned the API off</td><td>Add the website URL, or press "Turn API on", in Settings › Website Management › API Keys &amp; Docs.</td></tr>
    <tr><td><b>404</b> (result)</td><td>No student with that registration number and name</td><td>Ask the parent to check both. After 10 wrong names for one registration number, that number is locked for an hour (<b>429</b>).</td></tr>
    <tr><td><b>404</b></td><td>Wrong school ID or section name</td><td>Copy the address from this document.</td></tr>
    <tr><td><b>429</b></td><td>Too many requests in a short time</td><td>Wait a minute; keep answers for a few minutes instead of asking on every page view.</td></tr>
  </tbody></table>

  <div class="box warn"><p><b>Keep it tidy:</b> give this file only to the person who builds your website. If the public key gets into the wrong hands, choose "Generate new public key" in Settings — the old one stops working at once.</p></div>
  <p class="muted">Tip: to keep a PDF copy, open this file in your browser and choose Print › Save as PDF.</p>
</main></body></html>`;
}

function webDownloadApiDocs() {
  if (!_webApi || !_webApi.access || !_webApiKey) return;
  const html = webBuildApiDocs();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = webEl('a', { href: url, download: 'SoftSchool-Website-API-' + String(_webApi.access.schoolId).replace(/[^A-Za-z0-9_-]/g, '') + '.html', hidden: true });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast(Tp('set.webApiDocsDownloaded', 'API documentation downloaded.'), 'success');
}

/* ───────── Shared controls for every list item ─────────
   Order box (type a number to move the item there), Shown / Hidden switch, Move up / down
   and Delete. A hidden item stays in Settings but is left out of the public website. */
function webIsOff(it) { return !!it && it.enabled === false; }

function webHiddenBadge(it) {
  return webIsOff(it) ? webEl('span', { class: 'web-off-badge' }, [webIcon('fa-eye-slash'), ' ' + Tp('set.webHiddenBadge', 'Hidden from website')]) : null;
}

/**
 * opts: rerender() redraws the list; after() runs after a change (counts); confirm =
 * [titleKey, title, questionKey, question] asks before deleting (omit to delete at once);
 * variant: 'column' (cards), 'row' (short rows) or 'tile' (pictures).
 */
function webItemTools(list, i, opts) {
  const it = list[i];
  const n = list.length;
  const variant = opts.variant || 'column';
  const horizontal = variant === 'tile';
  const done = () => { opts.rerender(); if (opts.after) opts.after(); webChanged(true); };
  const moveTo = (to) => {
    if (to < 0 || to >= n || to === i) return false;
    const [x] = list.splice(i, 1);
    list.splice(to, 0, x);
    done();
    return true;
  };
  const orderIn = webEl('input', {
    type: 'number', class: 'var-input web-order-input', min: 1, max: n, step: 1, value: i + 1, inputmode: 'numeric',
    title: Tp('set.webOrderTitle', 'Order: type a number to move it there'),
    'aria-label': Tp('set.webOrderAria', 'Order number, 1 to {n}').replace('{n}', n),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } },
    onchange: (e) => {
      const v = parseInt(e.target.value, 10);
      if (!Number.isFinite(v) || !moveTo(Math.min(Math.max(v, 1), n) - 1)) e.target.value = i + 1;
    },
  });
  const off = webIsOff(it);
  const vis = webEl('button', {
    type: 'button', class: 'web-vis-btn' + (off ? ' is-off' : ''), 'aria-pressed': off ? 'false' : 'true',
    title: off ? Tp('set.webShowItem', 'Hidden from the website. Click to show it.') : Tp('set.webHideItem', 'Shown on the website. Click to hide it (it stays saved here).'),
    onclick: () => { it.enabled = off; done(); },
  }, [webIcon(off ? 'fa-eye-slash' : 'fa-eye'), webEl('span', { text: off ? Tp('set.webHidden', 'Hidden') : Tp('set.webShown', 'Shown') })]);
  const up = webEl('button', { type: 'button', class: 'web-icon-btn', disabled: i === 0, onclick: () => moveTo(i - 1),
    title: horizontal ? Tp('set.webMoveLeft', 'Move earlier') : Tp('set.webMoveUp', 'Move up') }, [webIcon(horizontal ? 'fa-arrow-left' : 'fa-arrow-up')]);
  const down = webEl('button', { type: 'button', class: 'web-icon-btn', disabled: i === n - 1, onclick: () => moveTo(i + 1),
    title: horizontal ? Tp('set.webMoveRight', 'Move later') : Tp('set.webMoveDown', 'Move down') }, [webIcon(horizontal ? 'fa-arrow-right' : 'fa-arrow-down')]);
  const del = webEl('button', {
    type: 'button', class: 'web-icon-btn web-danger', title: opts.confirm ? Tp(opts.confirm[0], opts.confirm[1]) : Tp('set.deleteBtn', 'Delete'),
    onclick: async () => {
      if (opts.confirm) {
        const ok = await showConfirmDialog(Tp(opts.confirm[2], opts.confirm[3]),
          { title: Tp(opts.confirm[0], opts.confirm[1]), confirmLabel: Tp('set.deleteBtn', 'Delete') });
        if (!ok) return;
      }
      list.splice(i, 1);
      done();
    },
  }, [webIcon('fa-trash-alt')]);
  return webEl('div', { class: 'web-tools web-tools--' + variant }, [
    webEl('label', { class: 'web-order' }, [webEl('span', { text: Tp('set.webOrder', 'Order') }), orderIn]),
    vis, up, down, del,
  ]);
}

/* ───────── "Show on website" switch for whole sections ───────── */
function webSetupSectionSwitches() {
  WEB_SECTION_SWITCHES.forEach(([key, innerId, kind]) => {
    const inner = document.getElementById(innerId);
    if (!inner) return;
    const box = inner.closest(kind === 'item' ? '.var-item' : '.section-card');
    if (!box || box.querySelector('.web-sec-switch')) return;
    box.dataset.webSection = key;
    const input = webEl('input', { type: 'checkbox', checked: true, 'aria-label': Tp('set.webShowSection', 'Show on website'),
      onchange: (e) => {
        if (!_webLoaded) { e.target.checked = !e.target.checked; return; }
        _web.visibility[key] = e.target.checked;
        webSyncSectionSwitches();
        webChanged(true);
      } });
    const sw = webEl('label', { class: 'web-sec-switch', title: Tp('set.webShowSectionTitle', 'Turn off to hide this from the website. Nothing is deleted.') }, [
      input, webEl('span', { class: 'web-sec-switch-track' }), webEl('span', { class: 'web-sec-switch-text' }),
    ]);
    if (kind === 'item') {
      const label = box.querySelector('label');
      const row = webEl('div', { class: 'web-sec-label-row' });
      label.parentNode.insertBefore(row, label);
      row.appendChild(label);
      row.appendChild(sw);
    } else {
      const head = box.querySelector('.section-header-info');
      (head || box).appendChild(sw);
    }
  });
}

function webSyncSectionSwitches() {
  if (!_web) return;
  document.querySelectorAll('#tab-website [data-web-section]').forEach(box => {
    const on = _web.visibility[box.dataset.webSection] !== false;
    box.classList.toggle('web-section-off', !on);
    const input = box.querySelector('.web-sec-switch input');
    if (input) input.checked = on;
    const text = box.querySelector('.web-sec-switch-text');
    if (text) text.textContent = on ? Tp('set.webShowSection', 'Show on website') : Tp('set.webSectionHidden', 'Hidden from website');
  });
}

/* ───────── Details › up to 2 pictures for each text section ───────── */
function renderWebSectionPics() {
  if (!_web) return;
  document.querySelectorAll('#tab-website .web-sec-pics').forEach(box => {
    const key = box.dataset.section;
    const sec = WEB_SECTIONS.find(x => x[0] === key);
    const list = _web.details.pictures[key];
    if (!sec || !list) return;
    const label = Tp(sec[1], sec[2]);
    const thumbs = list.map((name, i) => webEl('div', { class: 'web-sec-pic' }, [
      webEl('img', { src: webImageUrl(name), alt: label + ' ' + Tp('set.webPicture', 'picture') + ' ' + (i + 1) }),
      webEl('button', {
        type: 'button', class: 'web-sec-pic-del', title: Tp('set.webRemovePhoto', 'Remove picture'),
        'aria-label': Tp('set.webRemovePhoto', 'Remove picture') + ' ' + (i + 1),
        onclick: () => { list.splice(i, 1); renderWebSectionPics(); webChanged(true); },
      }, [webIcon('fa-times')]),
    ]));
    if (list.length < WEBSITE_LIMITS.sectionPics) {
      thumbs.push(webEl('button', {
        type: 'button', class: 'web-sec-pic-add',
        'aria-label': Tp('set.webAddPicFor', 'Add picture for {s}').replace('{s}', label),
        onclick: () => webPickOne(1600, (name) => {
          if (list.length >= WEBSITE_LIMITS.sectionPics) return;
          list.push(name); renderWebSectionPics(); webChanged(true);
        }),
      }, [webIcon('fa-plus'), webEl('span', { text: Tp('set.webAddPic', 'Add picture') }),
          webEl('small', { text: list.length + ' / ' + WEBSITE_LIMITS.sectionPics })]));
    }
    box.replaceChildren(...thumbs);
  });
}

/* ───────── Components › Slider ───────── */
function renderWebSlider() {
  const box = document.getElementById('web-slider');
  if (!box || !_web) return;
  const list = _web.components.slider;
  box.replaceChildren(...list.map((sl, i) => {
    return webEl('figure', { class: 'web-gal-item web-slide' + (webIsOff(sl) ? ' web-item-off' : '') }, [
      webEl('div', { class: 'web-gal-img' }, [
        webEl('img', { src: webImageUrl(sl.image), alt: Tp('set.webSlide', 'Slide') + ' ' + (i + 1), loading: 'lazy' }),
        webEl('span', { class: 'web-slide-no', text: String(i + 1) }),
        webHiddenBadge(sl),
      ]),
      webItemTools(list, i, { rerender: renderWebSlider, after: renderWebHubCounts, variant: 'tile' }),
    ]);
  }));
  const cnt = document.getElementById('web-slider-count');
  if (cnt) cnt.textContent = list.length ? '(' + list.length + ' / ' + WEBSITE_LIMITS.slides + ')' : '';
  const empty = document.getElementById('web-slider-empty');
  if (empty) empty.hidden = list.length > 0;
  const full = list.length >= WEBSITE_LIMITS.slides;
  ['web-slider-add', 'web-slider-pick'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = full; });
}

async function webUploadSlides(files) {
  if (!_webLoaded || !files || !files.length) return;
  const room = WEBSITE_LIMITS.slides - _web.components.slider.length;
  let picked = Array.from(files);
  if (picked.length > room) {
    showToast(Tp('set.webSliderFull', 'The slider can hold {n} pictures. Only the first ones were added.').replace('{n}', WEBSITE_LIMITS.slides), 'error');
    picked = picked.slice(0, Math.max(0, room));
  }
  if (!picked.length) return;
  const bar = document.getElementById('web-slider-progress');
  let ok = 0, failed = 0, lastErr = '';
  for (let i = 0; i < picked.length; i++) {
    if (bar) {
      bar.hidden = false;
      bar.textContent = Tp('set.webUploadingN', 'Uploading picture {i} of {n}…').replace('{i}', i + 1).replace('{n}', picked.length);
    }
    try {
      _web.components.slider.push({ image: await webUploadImage(picked[i], 2400) });
      ok++;
      renderWebSlider();
    } catch (err) {
      failed++; lastErr = err.message;
    }
  }
  if (bar) bar.hidden = true;
  renderWebSlider();
  renderWebHubCounts();
  if (ok) webChanged(true);
  if (failed) showToast(Tp('set.webSomeFailed', '{n} picture(s) not uploaded: ').replace('{n}', failed) + lastErr, 'error');
  else showToast(Tp('set.webSlidesAdded', '{n} picture(s) added to the slider.').replace('{n}', ok), 'success');
}

/**
 * "Pick from Gallery": shows the gallery's pictures (not videos). The admin ticks the ones
 * they want and presses Add; those pictures are put in the slider. The same picture file is
 * used for both, so nothing is uploaded again, and removing it from one keeps it in the other.
 */
function webOpenGalleryPicker() {
  if (!_webLoaded) return;
  const slider = _web.components.slider;
  const inSlider = new Set(slider.map(x => x.image));
  const pics = _web.gallery.filter(g => g.type !== 'video');
  const chosen = [];
  const room = () => WEBSITE_LIMITS.slides - slider.length;
  let addBtn, note;

  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const refresh = () => {
    addBtn.disabled = chosen.length === 0;
    addBtn.lastChild.textContent = chosen.length
      ? Tp('set.webAddNToSlider', 'Add {n} to Slider').replace('{n}', chosen.length)
      : Tp('set.webAddToSlider', 'Add to Slider');
    note.textContent = Tp('set.webPickerRoom', 'You can add {n} more.').replace('{n}', room() - chosen.length);
  };

  let body;
  if (!pics.length) {
    body = webEl('div', { class: 'web-picker-empty' }, [
      webIcon('fa-images'),
      webEl('p', { text: Tp('set.webPickerNoPics', 'Your gallery has no pictures yet. Upload pictures in the Gallery first, or use “Upload Pictures” here.') }),
      webEl('button', { type: 'button', class: 'btn-outline', onclick: () => { close(); openWebsiteSub('gallery'); } }, [
        webIcon('fa-images'), ' ' + Tp('set.webGoGallery', 'Go to Gallery'),
      ]),
    ]);
  } else {
    body = webEl('div', { class: 'web-picker-grid' }, pics.map(g => {
      const already = inSlider.has(g.image);
      const tile = webEl('button', {
        type: 'button', class: 'web-picker-tile' + (already ? ' is-in' : ''), disabled: already,
        'aria-pressed': 'false',
        title: already ? Tp('set.webInSlider', 'Already in the slider') : (g.caption || Tp('set.webGalleryPic', 'Gallery picture')),
        onclick: () => {
          const at = chosen.indexOf(g.image);
          if (at > -1) chosen.splice(at, 1);
          else {
            if (chosen.length >= room()) { showToast(Tp('set.webSliderIsFull', 'The slider is full.'), 'error'); return; }
            chosen.push(g.image);
          }
          tile.classList.toggle('is-picked', at < 0);
          tile.setAttribute('aria-pressed', at < 0 ? 'true' : 'false');
          refresh();
        },
      }, [
        webEl('img', { src: webImageUrl(g.image), alt: g.caption || '', loading: 'lazy' }),
        webEl('span', { class: 'web-picker-check' }, [webIcon('fa-check')]),
        already ? webEl('span', { class: 'web-picker-badge', text: Tp('set.webInSliderShort', 'In slider') }) : null,
      ]);
      return tile;
    }));
  }

  note = webEl('span', { class: 'web-picker-note' });
  addBtn = webEl('button', {
    type: 'button', class: 'btn-primary', disabled: true,
    onclick: () => {
      chosen.slice(0, room()).forEach(name => slider.push({ image: name }));   // in the order they were ticked
      const n = chosen.length;
      close();
      renderWebSlider(); renderWebHubCounts(); webChanged(true);
      showToast(Tp('set.webSlidesAdded', '{n} picture(s) added to the slider.').replace('{n}', n), 'success');
    },
  }, [webIcon('fa-check'), ' ', webEl('span', { text: Tp('set.webAddToSlider', 'Add to Slider') })]);

  const overlay = webEl('div', {
    class: 'web-pop-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': Tp('set.webPickGallery', 'Pick from Gallery'),
    onclick: (e) => { if (e.target === overlay) close(); },
  }, [
    webEl('div', { class: 'web-picker' }, [
      webEl('div', { class: 'web-picker-head' }, [
        webEl('div', {}, [
          webEl('h3', { text: Tp('set.webPickGallery', 'Pick from Gallery') }),
          webEl('p', { text: Tp('set.webPickerSub', 'Tap the pictures you want in the slider.') }),
        ]),
        webEl('button', { type: 'button', class: 'web-pop-close web-picker-close', 'aria-label': Tp('set.closeBtn', 'Close'), onclick: close }, ['×']),
      ]),
      body,
      pics.length ? webEl('div', { class: 'web-picker-foot' }, [
        note,
        webEl('div', { class: 'web-row' }, [
          webEl('button', { type: 'button', class: 'btn-outline', onclick: close }, [Tp('set.cancelBtn', 'Cancel')]),
          addBtn,
        ]),
      ]) : null,
    ]),
  ]);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  if (pics.length) refresh();
  const first = overlay.querySelector('.web-picker-tile:not([disabled])') || overlay.querySelector('button');
  if (first) first.focus();
}

/* ───────── Card lists: Details › facilities, Faculty › management / teaching ─────────
   The three lists work the same way: a card per entry with an optional picture, a few
   text boxes, Move up / Move down and Delete. WEB_LISTS says what each one holds. */
const WEB_LISTS = {
  facilities: {
    items: () => _web.details.facilities,
    max: () => WEBSITE_LIMITS.facilities,
    picKey: 'image', picShape: 'wide', picMax: 1600, icon: 'fa-building',
    blank: () => ({ title: '', image: '', description: '' }),
    fields: [
      { key: 'title', max: () => WEBSITE_LIMITS.shortText, label: ['set.webFacilityTitle', 'Title'], ph: ['set.webFacilityTitlePh', 'e.g. Science Lab'] },
      { key: 'description', area: true, max: () => WEBSITE_LIMITS.description, label: ['set.webDescription', 'Description'], ph: ['set.webFacilityDescPh', 'What the facility is and how students use it.'] },
    ],
    nameOf: (it) => it.title,
    del: ['set.webRemoveFacility', 'Delete facility', 'set.webRemoveFacilityQ', 'Delete this facility from the website?'],
  },
  leaders: {
    items: () => _web.details.leaders,
    max: () => WEBSITE_LIMITS.leaders,
    picKey: 'photo', picShape: 'round', picMax: 1000, icon: 'fa-user-tie', picRequired: true,
    blank: () => ({ name: '', designation: '', message: '', photo: '' }),
    fields: [
      { key: 'name', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webName', 'Name'], ph: ['set.webNamePh', 'Full name'] },
      { key: 'designation', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webDesignation', 'Designation'], ph: ['set.webDesignationPh', 'e.g. Principal'] },
      { key: 'message', area: true, rows: 5, max: () => WEBSITE_LIMITS.message, label: ['set.webMessage', 'Message'], ph: ['set.webMessagePh', 'The message to show on the website.'] },
    ],
    // All four are needed for a complete message; an unfinished card is still saved, with a hint.
    required: [['photo', 'set.webPicture1', 'picture'], ['name', 'set.webName', 'name'], ['designation', 'set.webDesignation', 'designation'], ['message', 'set.webMessage', 'message']],
    nameOf: (it) => it.name,
    del: ['set.webRemoveLeader', 'Delete message', 'set.webRemoveLeaderQ', 'Delete this leadership message from the website?'],
  },
  faqs: {
    items: () => _web.components.faqs,
    max: () => WEBSITE_LIMITS.faqs,
    picKey: null,
    blank: () => ({ question: '', answer: '' }),
    fields: [
      { key: 'question', max: () => WEBSITE_LIMITS.question, label: ['set.webQuestion', 'Question'], ph: ['set.webQuestionPh', 'e.g. When do admissions open?'] },
      { key: 'answer', area: true, max: () => WEBSITE_LIMITS.message, label: ['set.webAnswer', 'Answer'], ph: ['set.webAnswerPh', 'The answer to the question.'] },
    ],
    required: [['question', 'set.webQuestion', 'question'], ['answer', 'set.webAnswer', 'answer']],
    nameOf: (it) => it.question,
    del: ['set.webRemoveFaq', 'Delete FAQ', 'set.webRemoveFaqQ', 'Delete this question and its answer?'],
  },
  achievements: {
    items: () => _web.components.achievements,
    max: () => WEBSITE_LIMITS.achievements,
    picKey: 'image', picShape: 'wide', picMax: 1600, icon: 'fa-trophy',
    blank: () => ({ title: '', category: '', year: '', awardedBy: '', recipient: '', description: '', image: '' }),
    fields: [
      { key: 'title', max: () => WEBSITE_LIMITS.shortText, label: ['set.webAchTitle', 'Title'], ph: ['set.webAchTitlePh', 'e.g. Best School Award'] },
      { key: 'category', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webAchCategory', 'Type / Category'], ph: ['set.webAchCategoryPh', 'e.g. Academic, Sports'] },
      { key: 'year', half: true, year: true, label: ['set.webAchYear', 'Achievement Year'], ph: ['set.webAchYearPh', 'e.g. 2025'] },
      { key: 'awardedBy', half: true, max: () => WEBSITE_LIMITS.shortText, label: ['set.webAwardedBy', 'Awarded By'], ph: ['set.webAwardedByPh', 'e.g. Board of Education'] },
      { key: 'recipient', half: true, max: () => WEBSITE_LIMITS.shortText, label: ['set.webRecipient', 'Recipient'], ph: ['set.webRecipientPh', 'e.g. The school, a student or a teacher'] },
      { key: 'description', area: true, max: () => WEBSITE_LIMITS.description, label: ['set.webDescription', 'Description'], ph: ['set.webAchDescPh', 'What the achievement was for.'] },
    ],
    nameOf: (it) => it.title,
    del: ['set.webRemoveAch', 'Delete achievement', 'set.webRemoveAchQ', 'Delete this achievement from the website?'],
  },
  management: {
    items: () => _web.faculty.management,
    max: () => WEBSITE_LIMITS.management,
    picKey: 'photo', picShape: 'round', picMax: 1000, icon: 'fa-user-tie',
    blank: () => ({ name: '', title: '', description: '', photo: '' }),
    fields: [
      { key: 'name', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webName', 'Name'], ph: ['set.webNamePh', 'Full name'] },
      { key: 'title', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webTitle', 'Title'], ph: ['set.webMgmtTitlePh', 'e.g. Principal'] },
      { key: 'description', area: true, max: () => WEBSITE_LIMITS.description, label: ['set.webDescription', 'Description'], ph: ['set.webPersonDescPh', 'A few lines about this person.'] },
    ],
    nameOf: (it) => it.name,
    del: ['set.webRemovePerson', 'Delete person', 'set.webRemovePersonQ', 'Delete this person from the website?'],
  },
  teaching: {
    items: () => _web.faculty.teaching,
    max: () => WEBSITE_LIMITS.teaching,
    picKey: 'photo', picShape: 'round', picMax: 1000, icon: 'fa-chalkboard-teacher',
    blank: () => ({ name: '', title: '', qualification: '', description: '', photo: '' }),
    fields: [
      { key: 'name', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webName', 'Name'], ph: ['set.webNamePh', 'Full name'] },
      { key: 'title', half: true, max: () => WEBSITE_LIMITS.name, label: ['set.webTitle', 'Title'], ph: ['set.webTeachTitlePh', 'e.g. Mathematics Teacher'] },
      { key: 'qualification', max: () => WEBSITE_LIMITS.shortText, label: ['set.webQualification', 'Qualification'], ph: ['set.webQualificationPh', 'e.g. M.Sc Mathematics, B.Ed'] },
      { key: 'description', area: true, max: () => WEBSITE_LIMITS.description, label: ['set.webDescription', 'Description'], ph: ['set.webPersonDescPh', 'A few lines about this person.'] },
    ],
    nameOf: (it) => it.name,
    del: ['set.webRemovePerson', 'Delete person', 'set.webRemovePersonQ', 'Delete this person from the website?'],
  },
};

function renderWebList(kind) {
  const cfg = WEB_LISTS[kind];
  const box = document.getElementById('web-' + kind);
  if (!cfg || !box || !_web) return;
  const list = cfg.items();
  box.replaceChildren(...list.map((it, i) => {
    // "Missing: ..." under cards whose list needs certain fields (leadership messages, FAQs).
    const warn = cfg.required ? webEl('div', { class: 'web-card-warn', role: 'status' }) : null;
    const updateWarn = () => {
      if (!warn) return;
      const missing = cfg.required.filter(([k]) => !String(it[k] || '').trim()).map(([, key, fb]) => Tp(key, fb).toLowerCase());
      warn.hidden = !missing.length;
      warn.textContent = missing.length ? Tp('set.webStillNeeded', 'Still needed: {list}').replace('{list}', missing.join(', ')) : '';
    };
    const pic = cfg.picKey ? it[cfg.picKey] : '';
    const picBox = !cfg.picKey ? null : webEl('button', {
      type: 'button', class: 'web-card-pic web-card-pic--' + cfg.picShape + (pic ? ' has-pic' : ''),
      title: pic ? Tp('set.webChangePic', 'Change picture') : (cfg.picRequired ? Tp('set.webAddPic', 'Add picture') : Tp('set.webAddPicOptional', 'Add picture (optional)')),
      'aria-label': pic ? Tp('set.webChangePic', 'Change picture') : (cfg.picRequired ? Tp('set.webAddPic', 'Add picture') : Tp('set.webAddPicOptional', 'Add picture (optional)')),
      onclick: () => webPickOne(cfg.picMax, (name) => { it[cfg.picKey] = name; renderWebList(kind); webChanged(true); }),
    }, [
      pic ? webEl('img', { src: webImageUrl(pic), alt: cfg.nameOf(it) || '' }) : webEl('span', { class: 'web-card-pic-empty' }, [
        webIcon(cfg.icon), webEl('small', { text: cfg.picRequired ? Tp('set.webAddPic', 'Add picture') : Tp('set.webOptionalPicShort', 'Picture (optional)') }),
      ]),
      webEl('span', { class: 'web-founder-photo-edit' }, [webIcon('fa-camera')]),
    ]);
    const picCol = !cfg.picKey ? null : webEl('div', { class: 'web-card-piccol' }, [
      picBox,
      pic ? webEl('button', {
        type: 'button', class: 'web-link-btn web-danger',
        onclick: () => { it[cfg.picKey] = ''; renderWebList(kind); webChanged(true); },
      }, [Tp('set.webRemovePhoto', 'Remove picture')]) : null,
    ]);
    const fields = webEl('div', { class: 'web-card-fields' }, cfg.fields.map(f => {
      const id = 'web-' + kind + '-' + i + '-' + f.key;
      const label = Tp(f.label[0], f.label[1]);
      let input;
      if (f.year) {
        // Only a real year (1800 to next year) is taken; anything else is flagged and not saved.
        input = webEl('input', { id, type: 'text', inputmode: 'numeric', class: 'var-input', value: it[f.key], placeholder: Tp(f.ph[0], f.ph[1]),
          oninput: (e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 4);
            if (v !== e.target.value) e.target.value = v;
            const y = Number(v), max = new Date().getFullYear() + 1;
            const good = v === '' || (v.length === 4 && y >= 1800 && y <= max);
            e.target.classList.toggle('web-invalid', !good && v.length === 4);
            if (good) it[f.key] = v;
          } });
      } else if (f.area) {
        input = webEl('textarea', { id, class: 'var-input', rows: f.rows || 3, maxlength: f.max(), value: it[f.key], placeholder: Tp(f.ph[0], f.ph[1]),
          oninput: (e) => { it[f.key] = e.target.value; updateWarn(); } });
      } else {
        input = webEl('input', { id, type: 'text', class: 'var-input', maxlength: f.max(), value: it[f.key], placeholder: Tp(f.ph[0], f.ph[1]),
          oninput: (e) => { it[f.key] = e.target.value; updateWarn(); } });
      }
      return webEl('div', { class: 'web-card-field' + (f.half ? ' web-card-field--half' : '') }, [
        webEl('label', { for: id, text: label }), input,
      ]);
    }));
    const actions = webEl('div', { class: 'web-card-actions' }, [
      webItemTools(list, i, { rerender: () => renderWebList(kind), after: renderWebHubCounts, confirm: cfg.del }),
    ]);
    if (warn) { fields.appendChild(warn); updateWarn(); }
    const hb = webHiddenBadge(it);
    if (hb) fields.insertBefore(hb, fields.firstChild);
    return webEl('div', { class: 'web-card' + (cfg.picKey ? '' : ' web-card--nopic') + (webIsOff(it) ? ' web-item-off' : ''), dataset: { index: String(i) } }, [picCol, fields, actions]);
  }));
  const cnt = document.getElementById('web-' + kind + '-count');
  if (cnt) cnt.textContent = list.length ? '(' + list.length + ' / ' + cfg.max() + ')' : '';
  const empty = document.getElementById('web-' + kind + '-empty');
  if (empty) empty.hidden = list.length > 0;
  const add = document.getElementById('web-add-' + (kind === 'facilities' ? 'facility' : kind));
  if (add) add.disabled = list.length >= cfg.max();
}

/** Adds an empty card at the end and puts the cursor in its first box. */
function webAddListItem(kind) {
  const cfg = WEB_LISTS[kind];
  if (!_webLoaded || !cfg) return;
  const list = cfg.items();
  if (list.length >= cfg.max()) return;
  list.push(cfg.blank());
  renderWebList(kind);
  renderWebHubCounts();
  const first = document.getElementById('web-' + kind + '-' + (list.length - 1) + '-' + cfg.fields[0].key);
  if (first) { first.focus(); first.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  webChanged(true);
}

/* ───────── Components › Events ─────────
   Status rules (the server applies the same ones on every save and read):
   - a new event is Upcoming;
   - an Upcoming event becomes Completed the day after its date (Pakistan time);
   - the admin can change the status at any time. Choosing Upcoming for an event whose date
     has passed sets keepUpcoming, so it is not switched back; changing the date clears it;
   - an event without a title is not saved: it stays here with a hint until it has one. */
const _webAutoCompleted = new WeakSet();   // events this page switched to Completed because of their date

function webTodayPk() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch (e) {
    const t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  }
}

/** Applies the date rule to one event; returns true if its status changed. */
function webEventAutoStatus(ev) {
  const today = webTodayPk();
  if (ev.status === 'upcoming' && ev.date && ev.date < today && !ev.keepUpcoming) {
    ev.status = 'completed';
    _webAutoCompleted.add(ev);
    return true;
  }
  // A date fixed back to today / the future undoes a switch this page made because of the old date.
  if (ev.status === 'completed' && _webAutoCompleted.has(ev) && (!ev.date || ev.date >= today)) {
    ev.status = 'upcoming';
    _webAutoCompleted.delete(ev);
    return true;
  }
  return false;
}

function webEventDateText(ev) {
  if (!ev.date) return '';
  try {
    const [y, m, d] = ev.date.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { return ev.date; }
}

function renderWebEvents() {
  const box = document.getElementById('web-events');
  if (!box || !_web) return;
  const list = _web.components.events;
  list.forEach(webEventAutoStatus);
  box.replaceChildren(...list.map((ev, i) => {
    const id = (k) => 'web-events-' + i + '-' + k;
    const field = (key, label, input, half) => webEl('div', { class: 'web-card-field' + (half ? ' web-card-field--half' : '') }, [
      webEl('label', { for: id(key), text: label }), input,
    ]);
    const text = (key, max, ph) => webEl('input', { id: id(key), type: 'text', class: 'var-input', maxlength: max, value: ev[key], placeholder: ph,
      oninput: (e) => { ev[key] = e.target.value; if (key === 'title') updateTitleWarn(); } });

    // status: select + a line explaining what will happen
    const badge = webEl('span', { class: 'web-ev-badge' });
    const note = webEl('div', { class: 'var-hint web-ev-note' });
    const statusSel = webEl('select', { id: id('status'), class: 'var-input web-ev-status',
      onchange: (e) => {
        ev.status = e.target.value;
        _webAutoCompleted.delete(ev);
        ev.keepUpcoming = ev.status === 'upcoming' && !!ev.date && ev.date < webTodayPk();
        updateStatus();
      } }, [
      webEl('option', { value: 'upcoming', text: Tp('set.webEvUpcoming', 'Upcoming') }),
      webEl('option', { value: 'completed', text: Tp('set.webEvCompleted', 'Completed') }),
    ]);
    const updateStatus = () => {
      statusSel.value = ev.status;
      badge.textContent = ev.status === 'completed' ? Tp('set.webEvCompleted', 'Completed') : Tp('set.webEvUpcoming', 'Upcoming');
      badge.className = 'web-ev-badge web-ev-badge--' + ev.status;
      let msg = '';
      if (ev.status === 'upcoming' && ev.keepUpcoming) msg = Tp('set.webEvKept', 'Kept as Upcoming even though its date has passed.');
      else if (ev.status === 'upcoming' && ev.date) msg = Tp('set.webEvAutoNote', 'Will change to Completed by itself after {d}.').replace('{d}', webEventDateText(ev));
      else if (ev.status === 'upcoming') msg = Tp('set.webEvNoDate', 'Add a date and it will change to Completed by itself after that day.');
      else if (_webAutoCompleted.has(ev)) msg = Tp('set.webEvAutoDone', 'Changed to Completed because its date has passed. You can change it back.');
      note.textContent = msg;
    };

    const dateIn = webEl('input', { id: id('date'), type: 'date', class: 'var-input', value: ev.date,
      onchange: (e) => {
        ev.date = e.target.value;
        ev.keepUpcoming = false;            // a new date: the automatic rule applies again
        webEventAutoStatus(ev);
        updateStatus();
      } });
    const timeIn = webEl('input', { id: id('time'), type: 'time', class: 'var-input', value: ev.time,
      onchange: (e) => { ev.time = e.target.value; } });

    const titleWarn = webEl('div', { class: 'web-card-warn', role: 'status' });
    const updateTitleWarn = () => {
      titleWarn.hidden = !!ev.title.trim();
      titleWarn.textContent = ev.title.trim() ? '' : Tp('set.webEvNeedTitle', 'Title is required. This event is not saved until it has a title.');
    };

    const pic = ev.image;
    const picCol = webEl('div', { class: 'web-card-piccol' }, [
      webEl('button', {
        type: 'button', class: 'web-card-pic web-card-pic--wide' + (pic ? ' has-pic' : ''),
        title: pic ? Tp('set.webChangePic', 'Change picture') : Tp('set.webAddPicOptional', 'Add picture (optional)'),
        'aria-label': pic ? Tp('set.webChangePic', 'Change picture') : Tp('set.webAddPicOptional', 'Add picture (optional)'),
        onclick: () => webPickOne(1600, (name) => { ev.image = name; renderWebEvents(); webChanged(true); }),
      }, [
        pic ? webEl('img', { src: webImageUrl(pic), alt: ev.title || '' }) : webEl('span', { class: 'web-card-pic-empty' }, [
          webIcon('fa-calendar-alt'), webEl('small', { text: Tp('set.webOptionalPicShort', 'Picture (optional)') }),
        ]),
        webEl('span', { class: 'web-founder-photo-edit' }, [webIcon('fa-camera')]),
      ]),
      pic ? webEl('button', { type: 'button', class: 'web-link-btn web-danger',
        onclick: () => { ev.image = ''; renderWebEvents(); webChanged(true); } }, [Tp('set.webRemovePhoto', 'Remove picture')]) : null,
      badge,
    ]);

    const fields = webEl('div', { class: 'web-card-fields' }, [
      field('title', Tp('set.webEvTitle', 'Title') + ' *', text('title', WEBSITE_LIMITS.shortText, Tp('set.webEvTitlePh', 'e.g. Annual Sports Day'))),
      field('category', Tp('set.webAchCategory', 'Type / Category'), text('category', WEBSITE_LIMITS.name, Tp('set.webEvCategoryPh', 'e.g. Sports, Academic, Cultural')), true),
      field('location', Tp('set.webEvLocation', 'Location'), text('location', WEBSITE_LIMITS.shortText, Tp('set.webEvLocationPh', 'e.g. School ground')), true),
      field('date', Tp('set.webEvDate', 'Event Date'), dateIn, true),
      field('time', Tp('set.webEvTime', 'Event Time'), timeIn, true),
      webEl('div', { class: 'web-card-field' }, [
        webEl('label', { for: id('status'), text: Tp('set.webEvStatus', 'Status') }),
        webEl('div', { class: 'web-ev-status-row' }, [statusSel]),
        note,
      ]),
      field('description', Tp('set.webDescription', 'Description'), webEl('textarea', { id: id('description'), class: 'var-input', rows: 3,
        maxlength: WEBSITE_LIMITS.description, value: ev.description, placeholder: Tp('set.webEvDescPh', 'What happens at the event.'),
        oninput: (e) => { ev.description = e.target.value; } })),
      titleWarn,
    ]);
    updateStatus();
    updateTitleWarn();

    const actions = webEl('div', { class: 'web-card-actions' }, [
      webItemTools(list, i, { rerender: renderWebEvents, after: renderWebHubCounts,
        confirm: ['set.webRemoveEvent', 'Delete event', 'set.webRemoveEventQ', 'Delete this event from the website?'] }),
    ]);
    const hb = webHiddenBadge(ev);
    if (hb) fields.insertBefore(hb, fields.firstChild);
    return webEl('div', { class: 'web-card web-event' + (webIsOff(ev) ? ' web-item-off' : '') }, [picCol, fields, actions]);
  }));
  const cnt = document.getElementById('web-events-count');
  if (cnt) {
    const up = list.filter(e => e.status === 'upcoming').length;
    cnt.textContent = list.length ? '(' + up + ' ' + Tp('set.webEvUpcomingLc', 'upcoming') + ', ' + (list.length - up) + ' ' + Tp('set.webEvCompletedLc', 'completed') + ')' : '';
  }
  const empty = document.getElementById('web-events-empty');
  if (empty) empty.hidden = list.length > 0;
  const add = document.getElementById('web-add-events');
  if (add) add.disabled = list.length >= WEBSITE_LIMITS.events;
}

function webAddEvent() {
  if (!_webLoaded) return;
  const list = _web.components.events;
  if (list.length >= WEBSITE_LIMITS.events) return;
  list.push({ title: '', category: '', date: '', time: '', location: '', description: '', image: '', status: 'upcoming', keepUpcoming: false, enabled: true });
  renderWebEvents();
  renderWebHubCounts();
  const first = document.getElementById('web-events-' + (list.length - 1) + '-title');
  if (first) { first.focus(); first.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

/* ───────── Details › Downloads (PDFs) ───────── */
function webPdfUrl(name) {
  const schoolId = _getSchoolId() || '';
  return `${WEBSITE_PUBLIC_BASE}/${encodeURIComponent(schoolId)}/files/${encodeURIComponent(name)}`;
}

function webFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

/** Checks one picked file is a PDF of an allowed size before it is sent. */
function webCheckPdf(file) {
  const isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''));
  if (!isPdf) throw new Error(Tp('set.webNotPdf', '{n} is not a PDF file.').replace('{n}', (file && file.name) || ''));
  if (file.size > WEBSITE_LIMITS.pdfMb * 1024 * 1024) {
    throw new Error(Tp('set.webPdfTooBig', '{n} is {s}. The largest PDF allowed is {max} MB.')
      .replace('{n}', file.name).replace('{s}', webFileSize(file.size)).replace('{max}', WEBSITE_LIMITS.pdfMb));
  }
}

async function webUploadPdf(file) {
  webCheckPdf(file);
  const fd = new FormData();
  fd.append('file', file, file.name || 'document.pdf');
  const res = await fetch(_settingsUrl('/website/files'), { method: 'POST', body: fd });
  if (!res.ok) {
    if (res.status === 413) throw new Error(Tp('set.webPdfTooBigServer', 'The PDF is too large for the server.'));
    throw new Error(await _webErrorText(res));
  }
  const data = await res.json();
  if (!data || !data.file) throw new Error('No file name returned.');
  return { file: data.file, size: Number(data.size) || file.size };
}

/** A title from the file name: "Fee_Structure-2027.pdf" -> "Fee Structure 2027". */
function webTitleFromFile(name) {
  return String(name || '').replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, WEBSITE_LIMITS.shortText);
}

function renderWebDownloads() {
  const box = document.getElementById('web-downloads');
  if (!box || !_web) return;
  const list = _web.details.downloads;
  box.replaceChildren(...list.map((dl, i) => {
    const warn = webEl('div', { class: 'web-card-warn', role: 'status' });
    const updateWarn = () => {
      warn.hidden = !!dl.title.trim();
      warn.textContent = dl.title.trim() ? '' : Tp('set.webPdfNeedsTitle', 'Give this PDF a title so visitors know what it is.');
    };
    const fileRow = webEl('div', { class: 'web-pdf-file' }, [
      webEl('span', { class: 'web-pdf-icon' }, [webIcon('fa-file-pdf')]),
      webEl('span', { class: 'web-pdf-meta' }, [
        webEl('b', { text: dl.fileName || Tp('set.webPdfFile', 'PDF file') }),
        webEl('small', { text: webFileSize(dl.size) }),
      ]),
      webEl('a', { class: 'btn-outline web-btn-sm', href: webPdfUrl(dl.file), target: '_blank', rel: 'noopener noreferrer' }, [
        webIcon('fa-external-link-alt'), ' ' + Tp('set.webOpenPdf', 'Open'),
      ]),
      webEl('button', {
        type: 'button', class: 'btn-outline web-btn-sm',
        onclick: () => webPickPdf(false, async (file) => {
          const up = await webUploadPdf(file);
          dl.file = up.file; dl.size = up.size; dl.fileName = file.name || dl.fileName;
          renderWebDownloads(); webChanged(true);
          showToast(Tp('set.webPdfReplaced', 'PDF replaced.'), 'success');
        }),
      }, [webIcon('fa-sync-alt'), ' ' + Tp('set.webReplacePdf', 'Replace PDF')]),
    ]);
    const tId = 'web-downloads-' + i + '-title', dId = 'web-downloads-' + i + '-description';
    const fields = webEl('div', { class: 'web-card-fields' }, [
      webEl('div', { class: 'web-card-field' }, [fileRow]),
      webEl('div', { class: 'web-card-field' }, [
        webEl('label', { for: tId, text: Tp('set.webPdfTitle', 'Title') }),
        webEl('input', { id: tId, type: 'text', class: 'var-input', maxlength: WEBSITE_LIMITS.shortText, value: dl.title,
          placeholder: Tp('set.webPdfTitlePh', 'e.g. Prospectus 2027'), oninput: (e) => { dl.title = e.target.value; updateWarn(); } }),
      ]),
      webEl('div', { class: 'web-card-field' }, [
        webEl('label', { for: dId, text: Tp('set.webDescriptionOptional', 'Description (optional)') }),
        webEl('textarea', { id: dId, class: 'var-input', rows: 2, maxlength: WEBSITE_LIMITS.description, value: dl.description,
          placeholder: Tp('set.webPdfDescPh', 'What is in this file?'), oninput: (e) => { dl.description = e.target.value; } }),
      ]),
      warn,
    ]);
    updateWarn();
    const actions = webEl('div', { class: 'web-card-actions' }, [
      webItemTools(list, i, { rerender: renderWebDownloads,
        confirm: ['set.webRemovePdf', 'Delete PDF', 'set.webRemovePdfQ', 'Delete this PDF from the website?'] }),
    ]);
    const hb = webHiddenBadge(dl);
    if (hb) fields.insertBefore(hb, fields.firstChild);
    return webEl('div', { class: 'web-card web-card--nopic web-pdf' + (webIsOff(dl) ? ' web-item-off' : '') }, [fields, actions]);
  }));
  const cnt = document.getElementById('web-downloads-count');
  if (cnt) cnt.textContent = list.length ? '(' + list.length + ' / ' + WEBSITE_LIMITS.downloads + ')' : '';
  const empty = document.getElementById('web-downloads-empty');
  if (empty) empty.hidden = list.length > 0;
  const add = document.getElementById('web-add-downloads');
  if (add) add.disabled = list.length >= WEBSITE_LIMITS.downloads;
}

/** Opens a PDF picker; `one` = replace a single file. */
function webPickPdf(multiple, done) {
  const input = webEl('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, multiple: multiple || null });
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    showToast(Tp('set.webUploadingPdf', 'Uploading PDF…'), 'success');
    try { await done(file); } catch (err) { showToast(Tp('set.webPdfFailed', 'PDF not uploaded: ') + err.message, 'error'); }
  }, { once: true });
  input.click();
}

async function webUploadPdfs(files) {
  if (!_webLoaded || !files || !files.length) return;
  const room = WEBSITE_LIMITS.downloads - _web.details.downloads.length;
  let picked = Array.from(files);
  if (picked.length > room) {
    showToast(Tp('set.webDownloadsFull', 'Downloads can hold {n} PDFs. Only the first ones were added.').replace('{n}', WEBSITE_LIMITS.downloads), 'error');
    picked = picked.slice(0, Math.max(0, room));
  }
  if (!picked.length) return;
  const bar = document.getElementById('web-downloads-progress');
  const btn = document.getElementById('web-add-downloads');
  if (btn) btn.disabled = true;
  let ok = 0;
  const errors = [];
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i];
    if (bar) {
      bar.hidden = false;
      bar.textContent = Tp('set.webUploadingPdfN', 'Uploading PDF {i} of {n}: {name} ({size})… Large files can take a minute.')
        .replace('{i}', i + 1).replace('{n}', picked.length).replace('{name}', f.name).replace('{size}', webFileSize(f.size));
    }
    try {
      const up = await webUploadPdf(f);
      _web.details.downloads.push({ title: webTitleFromFile(f.name), description: '', file: up.file, fileName: f.name, size: up.size });
      ok++;
      renderWebDownloads();
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (bar) bar.hidden = true;
  renderWebDownloads();
  if (ok) webChanged(true);
  if (errors.length) showToast(Tp('set.webPdfsFailed', '{n} PDF(s) not uploaded: ').replace('{n}', errors.length) + errors[0], 'error');
  else showToast(Tp('set.webPdfsAdded', '{n} PDF(s) added. Check each title.').replace('{n}', ok), 'success');
}

/* ───────── Details › contact numbers (each with an ID) ───────── */
/** Which rows are not ready to save, and why (shown under the list). */
function webCheckPhones() {
  const list = _web ? _web.details.phones : [];
  const bad = new Set(), badId = new Set(), badNum = new Set();
  const reasons = [];
  const seen = {};
  list.forEach((p, i) => {
    const num = p.number.trim(), id = String(p.id).trim();
    if (!num && !id) return;                                   // an empty new row: nothing to save yet
    if (!num) { bad.add(i); badNum.add(i); reasons.push(Tp('set.webPhoneNeedNumber', 'Enter the number for ID {id}.').replace('{id}', id)); return; }
    if (!id) { bad.add(i); badId.add(i); reasons.push(Tp('set.webPhoneNeedId', 'Enter an ID (like 1 or 2) for {n}.').replace('{n}', num)); return; }
    const n = Number(id);
    if (!/^\d+$/.test(id) || n < 1 || n > WEBSITE_LIMITS.phoneIdMax) {
      bad.add(i); badId.add(i); reasons.push(Tp('set.webPhoneBadId', 'The ID for {n} must be a number from 1 to {max}.').replace('{n}', num).replace('{max}', WEBSITE_LIMITS.phoneIdMax));
      return;
    }
    if (seen[n] != null) {
      bad.add(i); bad.add(seen[n]); badId.add(i); badId.add(seen[n]);
      reasons.push(Tp('set.webPhoneDupId', 'ID {id} is used more than once. Each number needs its own ID.').replace('{id}', n));
      return;
    }
    seen[n] = i;
  });
  return { bad, badId, badNum, reasons: Array.from(new Set(reasons)) };
}

/** Marks unfinished rows red and explains under the list that they are not saved yet. */
function webShowPhoneErrors() {
  const box = document.getElementById('web-phones');
  const err = document.getElementById('web-phones-error');
  if (!box || !_web) return;
  const { badId, badNum, reasons } = webCheckPhones();
  box.querySelectorAll('.web-phone').forEach((row, i) => {
    const idEl = row.querySelector('.web-phone-id'), numEl = row.querySelector('.web-phone-num');
    if (idEl) idEl.classList.toggle('web-invalid', badId.has(i));
    if (numEl) numEl.classList.toggle('web-invalid', badNum.has(i));
  });
  if (err) {
    err.hidden = !reasons.length;
    err.textContent = reasons.length ? reasons.join(' ') + ' ' + Tp('set.webPhoneNotSaved', '(Not saved until fixed.)') : '';
  }
}

function renderWebPhones() {
  const box = document.getElementById('web-phones');
  if (!box) return;
  const list = _web.details.phones;
  box.replaceChildren(...list.map((p, i) => webEl('div', { class: 'web-phone' }, [
    webEl('input', {
      type: 'text', class: 'var-input web-phone-id', inputmode: 'numeric', maxlength: 2, value: p.id,
      placeholder: Tp('set.webPhoneId', 'ID'), 'aria-label': Tp('set.webPhoneIdAria', 'ID of contact number') + ' ' + (i + 1),
      oninput: (e) => {
        const clean = e.target.value.replace(/\D/g, '').slice(0, 2);
        if (clean !== e.target.value) e.target.value = clean;
        p.id = clean;
        webShowPhoneErrors();
      },
    }),
    webEl('input', {
      type: 'tel', class: 'var-input web-phone-num', maxlength: WEBSITE_LIMITS.phoneLen, value: p.number, inputmode: 'tel',
      placeholder: Tp('set.webPhonePh', 'e.g. 0300-1234567'), 'aria-label': Tp('set.webPhoneAria', 'Contact number') + ' ' + (i + 1),
      oninput: (e) => {
        const clean = e.target.value.replace(/[^0-9+()\-\s]/g, '');
        if (clean !== e.target.value) e.target.value = clean;
        p.number = clean;
        webShowPhoneErrors();
      },
    }),
    webItemTools(list, i, { rerender: renderWebPhones, variant: 'row' }),
  ])));
  box.querySelectorAll('.web-phone').forEach((row, i) => row.classList.toggle('web-item-off', webIsOff(list[i])));
  const head = document.getElementById('web-phone-head');
  if (head) head.hidden = list.length === 0;
  const add = document.getElementById('web-add-phone');
  if (add) add.disabled = list.length >= WEBSITE_LIMITS.phones;
  webShowPhoneErrors();
}

function webAddPhone() {
  if (!_webLoaded) return;
  const list = _web.details.phones;
  if (list.length >= WEBSITE_LIMITS.phones) return;
  list.push({ id: '', number: '' });                         // the admin types the ID
  renderWebPhones();
  const ids = document.querySelectorAll('#web-phones .web-phone-id');
  if (ids.length) ids[ids.length - 1].focus();
}

function webNextPhoneId() {
  const used = new Set(_web.details.phones.map(p => Number(p.id)).filter(Boolean));
  let id = 1;
  while (used.has(id)) id++;
  return String(id);
}

/** Fills the contact numbers and address from Info & Setting (only empty ones are filled). */
function webCopyFromSchoolInfo() {
  if (!_webLoaded) return;
  const val = (id) => ((document.getElementById(id) || {}).value || '').trim();
  const d = _web.details;
  let changed = false;
  [val('school-phone'), val('school-phone-alt')].forEach(p => {
    p = p.replace(/[^0-9+()\-\s]/g, '').slice(0, WEBSITE_LIMITS.phoneLen);
    if (p && !d.phones.some(x => x.number.trim() === p) && d.phones.length < WEBSITE_LIMITS.phones) {
      d.phones.push({ id: webNextPhoneId(), number: p });     // copied numbers get the next free ID; it can be changed
      changed = true;
    }
  });
  const addr = val('school-address').slice(0, WEBSITE_LIMITS.address);
  if (addr && !d.address.trim()) { d.address = addr; changed = true; }
  if (!changed) {
    showToast(Tp('set.webNothingToCopy', 'Nothing new to copy from Info & Setting.'), 'success');
    return;
  }
  renderWebsite();
  webChanged(true);
}

/* ───────── Gallery ───────── */
function renderWebGallery() {
  const box = document.getElementById('web-gallery');
  if (!box) return;
  const list = _web.gallery;
  box.replaceChildren(...list.map((g, i) => {
    const isVideo = g.type === 'video';
    let media;
    if (isVideo) {
      const info = webVideoInfo(g.video);
      media = webEl('a', {
        class: 'web-gal-video', href: g.video, target: '_blank', rel: 'noopener noreferrer',
        title: Tp('set.webPlayVideo', 'Play video (opens in a new tab)'),
      }, [
        info.thumb ? webEl('img', { src: info.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null,
        webEl('span', { class: 'web-gal-play' }, [webIcon('fa-play')]),
        webEl('span', { class: 'web-gal-site', text: info.site || Tp('set.webVideo', 'Video') }),
      ]);
    } else {
      media = webEl('img', { src: webImageUrl(g.image), alt: g.caption || Tp('set.webGalleryPic', 'Gallery picture') + ' ' + (i + 1), loading: 'lazy' });
    }
    return webEl('figure', { class: 'web-gal-item' + (isVideo ? ' web-gal-item--video' : '') + (webIsOff(g) ? ' web-item-off' : '') }, [
      webEl('div', { class: 'web-gal-img' }, [media, webHiddenBadge(g)]),
      webItemTools(list, i, { rerender: renderWebGallery, after: renderWebHubCounts, variant: 'tile',
        confirm: isVideo
          ? ['set.webRemoveVideo', 'Remove video', 'set.webRemoveVideoQ', 'Remove this video from the gallery?']
          : ['set.webRemovePic', 'Remove picture', 'set.webRemovePicQ', 'Remove this picture from the gallery?'] }),
      webEl('input', {
        type: 'text', class: 'var-input web-gal-caption', maxlength: WEBSITE_LIMITS.shortText, value: g.caption,
        placeholder: Tp('set.webCaptionPh', 'Caption (optional)'), 'aria-label': Tp('set.webCaption', 'Caption'),
        oninput: (e) => { g.caption = e.target.value; },
      }),
    ]);
  }));
  const cnt = document.getElementById('web-gallery-count');
  if (cnt) cnt.textContent = list.length ? '(' + list.length + ' / ' + WEBSITE_LIMITS.gallery + ')' : '';
  const empty = document.getElementById('web-gallery-empty');
  if (empty) empty.hidden = list.length > 0;
  const full = list.length >= WEBSITE_LIMITS.gallery;
  const add = document.getElementById('web-gallery-add');
  if (add) add.disabled = full;
  const addV = document.getElementById('web-gallery-add-video');
  if (addV) addV.disabled = full;
}

/* ───────── Gallery › add a video by its link ───────── */
function webOpenVideoForm() {
  if (!_webLoaded || _web.gallery.length >= WEBSITE_LIMITS.gallery) return;
  const form = document.getElementById('web-video-form');
  if (!form) return;
  form.hidden = false;
  document.getElementById('web-video-link').value = '';
  document.getElementById('web-video-caption').value = '';
  document.getElementById('web-video-error').hidden = true;
  webFillVideoPreview(document.getElementById('web-video-form-preview'), '');
  document.getElementById('web-video-link').focus();
}

function webCloseVideoForm() {
  const form = document.getElementById('web-video-form');
  if (form) form.hidden = true;
  webFillVideoPreview(document.getElementById('web-video-form-preview'), '');
}

/** "Save Video": checks the link, adds the video to the gallery and saves straight away. */
function webSaveGalleryVideo() {
  if (!_webLoaded) return;
  const linkEl = document.getElementById('web-video-link');
  const err = document.getElementById('web-video-error');
  const link = linkEl.value.trim();
  const fail = (msg) => { err.textContent = msg; err.hidden = false; linkEl.classList.add('web-invalid'); linkEl.focus(); };
  if (!link) return fail(Tp('set.webVideoNeedLink', 'Paste the video link first.'));
  if (!webVideoLinkOk(link)) return fail(Tp('set.webVideoBadLink', 'This is not a full video link. It should start with https://, e.g. https://www.youtube.com/watch?v=...'));
  if (_web.gallery.some(g => g.type === 'video' && g.video === link)) return fail(Tp('set.webVideoDup', 'This video is already in the gallery.'));
  if (_web.gallery.length >= WEBSITE_LIMITS.gallery) return fail(Tp('set.webGalleryIsFull', 'The gallery is full.'));
  const caption = document.getElementById('web-video-caption').value.trim().slice(0, WEBSITE_LIMITS.shortText);
  _web.gallery.push({ type: 'video', video: link, caption });
  webCloseVideoForm();
  renderWebGallery();
  renderWebHubCounts();
  webChanged(true);
  showToast(Tp('set.webVideoAdded', 'Video added to the gallery.'), 'success');
}

async function webUploadGallery(files) {
  if (!_webLoaded || !files || !files.length) return;
  const room = WEBSITE_LIMITS.gallery - _web.gallery.length;
  let picked = Array.from(files);
  if (picked.length > room) {
    showToast(Tp('set.webGalleryFull', 'The gallery can hold {n} pictures. Only the first ones were added.', { n: WEBSITE_LIMITS.gallery })
      .replace('{n}', WEBSITE_LIMITS.gallery), 'error');
    picked = picked.slice(0, Math.max(0, room));
  }
  if (!picked.length) return;
  const bar = document.getElementById('web-gallery-progress');
  const btn = document.getElementById('web-gallery-add');
  if (btn) btn.disabled = true;
  let ok = 0, failed = 0, lastErr = '';
  for (let i = 0; i < picked.length; i++) {
    if (bar) {
      bar.hidden = false;
      bar.textContent = Tp('set.webUploadingN', 'Uploading picture {i} of {n}…', { i: i + 1, n: picked.length })
        .replace('{i}', i + 1).replace('{n}', picked.length);
    }
    try {
      const name = await webUploadImage(picked[i], 2000);
      _web.gallery.push({ type: 'image', image: name, caption: '' });
      ok++;
      renderWebGallery();
    } catch (err) {
      failed++; lastErr = err.message;
      console.error('[Website] gallery upload failed:', err);
    }
  }
  if (bar) bar.hidden = true;
  renderWebGallery();
  renderWebHubCounts();
  if (ok) webChanged(true);
  if (failed) {
    showToast(Tp('set.webSomeFailed', '{n} picture(s) not uploaded: ', { n: failed }).replace('{n}', failed) + lastErr, 'error');
  } else {
    showToast(Tp('set.webPicsAdded', '{n} picture(s) added.', { n: ok }).replace('{n}', ok), 'success');
  }
}

/* ───────── News ───────── */
function renderWebNews() {
  const box = document.getElementById('web-news');
  if (!box) return;
  const list = _web.news;
  box.replaceChildren(...list.map((n, i) => {
    const pic = webEl('div', { class: 'web-news-pic' + (n.image ? ' has-pic' : '') }, [
      n.image ? webEl('img', { src: webImageUrl(n.image), alt: n.title || '' }) : webEl('span', { class: 'web-news-pic-empty' }, [webIcon('fa-image'), ' ' + Tp('set.webOptionalPic', 'Picture (optional)')]),
    ]);
    const picBtns = webEl('div', { class: 'web-row' }, [
      webEl('button', {
        type: 'button', class: 'btn-outline web-btn-sm',
        onclick: () => webPickOne(1600, (name) => { n.image = name; renderWebNews(); webChanged(true); }),
      }, [webIcon('fa-upload'), ' ' + (n.image ? Tp('set.webChangePic', 'Change picture') : Tp('set.webAddPic', 'Add picture'))]),
      n.image ? webEl('button', {
        type: 'button', class: 'btn-outline web-btn-sm web-danger',
        onclick: () => { n.image = ''; renderWebNews(); webChanged(true); },
      }, [webIcon('fa-times'), ' ' + Tp('set.webRemovePhoto', 'Remove picture')]) : null,
    ]);
    const fields = webEl('div', { class: 'web-news-fields' }, [
      webEl('div', { class: 'web-news-top' }, [
        webEl('input', {
          type: 'text', class: 'var-input web-news-title', maxlength: WEBSITE_LIMITS.shortText, value: n.title,
          placeholder: Tp('set.webNewsTitle', 'News title'), 'aria-label': Tp('set.webNewsTitle', 'News title'),
          oninput: (e) => { n.title = e.target.value; },
        }),
        webEl('input', {
          type: 'date', class: 'var-input web-news-date', value: n.date, 'aria-label': Tp('set.webNewsDate', 'Date'),
          onchange: (e) => { n.date = e.target.value; },
        }),
      ]),
      webEl('textarea', {
        class: 'var-input', rows: 4, maxlength: WEBSITE_LIMITS.longText, value: n.body,
        placeholder: Tp('set.webNewsBody', 'Write the news here…'), 'aria-label': Tp('set.webNewsBodyAria', 'News text'),
        oninput: (e) => { n.body = e.target.value; },
      }),
      picBtns,
    ]);
    const tools = webItemTools(list, i, { rerender: renderWebNews, after: renderWebHubCounts,
      confirm: ['set.webRemoveNews', 'Delete news', 'set.webRemoveNewsQ', 'Delete this news item from the website?'] });
    const hb = webHiddenBadge(n);
    if (hb) fields.insertBefore(hb, fields.firstChild);
    return webEl('div', { class: 'web-news-item' + (webIsOff(n) ? ' web-item-off' : '') }, [pic, fields, tools]);
  }));
  const cnt = document.getElementById('web-news-count');
  if (cnt) cnt.textContent = list.length ? '(' + list.length + ')' : '';
  const empty = document.getElementById('web-news-empty');
  if (empty) empty.hidden = list.length > 0;
  const add = document.getElementById('web-news-add');
  if (add) add.disabled = list.length >= WEBSITE_LIMITS.news;
}

function webAddNews() {
  if (!_webLoaded) return;
  if (_web.news.length >= WEBSITE_LIMITS.news) return;
  const t = new Date();
  const today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  _web.news.unshift({ id: webNewId(), title: '', date: today, body: '', image: '' });
  renderWebNews();
  renderWebHubCounts();
  const first = document.querySelector('#web-news .web-news-title');
  if (first) first.focus();
  webChanged(true);
}

/* ───────── News › News popup ───────── */
function webPopupHasContent(pp) {
  if (pp.type === 'image') return !!pp.image;
  if (pp.type === 'video') return webVideoLinkOk(pp.video);
  return !!(pp.heading.trim() || pp.text.trim());
}

function renderWebPopup() {
  if (!_web) return;
  const pp = _web.newsPopup;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && el !== document.activeElement) el.value = v; };
  const en = document.getElementById('web-popup-enabled');
  if (en) en.checked = !!pp.enabled;
  setVal('web-popup-heading', pp.heading);
  setVal('web-popup-text', pp.text);
  setVal('web-popup-video', pp.video);
  const ta = document.getElementById('web-popup-text');
  if (ta) webUpdateCounter(ta);
  document.querySelectorAll('#web-popup-type .web-seg-btn').forEach(b => {
    const on = b.dataset.type === pp.type;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  document.querySelectorAll('#web-popup-card [data-popup-for]').forEach(el => { el.hidden = el.dataset.popupFor !== pp.type; });
  const hh = document.getElementById('web-popup-heading-hint');
  if (hh) hh.textContent = pp.type === 'text'
    ? Tp('set.webPopupHeadingHintText', 'Shown at the top of the popup.')
    : Tp('set.webPopupHeadingHint', 'Shown at the top of the popup (optional for picture and video).');
  const img = document.getElementById('web-popup-pic-img');
  if (img) { img.hidden = !pp.image; if (pp.image) img.src = webImageUrl(pp.image); else img.removeAttribute('src'); }
  const empty = document.getElementById('web-popup-pic-empty');
  if (empty) empty.hidden = !!pp.image;
  const rm = document.getElementById('web-popup-pic-remove');
  if (rm) rm.hidden = !pp.image;
  const lbl = document.getElementById('web-popup-upload-label');
  if (lbl) lbl.textContent = pp.image ? Tp('set.webChangePic', 'Change picture') : Tp('set.webUploadHero', 'Upload Picture');
  webPopupVideoState();
  webPopupStatus();
}

/** The On/Off label next to the title, and a warning when it is on but has nothing to show. */
function webPopupStatus() {
  const pp = _web.newsPopup;
  const pill = document.getElementById('web-popup-pill');
  if (pill) {
    pill.textContent = pp.enabled ? Tp('set.webOn', 'On') : Tp('set.webOff', 'Off');
    pill.classList.toggle('web-pill--on', !!pp.enabled);
  }
  const warn = document.getElementById('web-popup-warn');
  if (warn) {
    const show = pp.enabled && !webPopupHasContent(pp);
    warn.hidden = !show;
    warn.textContent = show ? ({
      text: Tp('set.webPopupWarnText', 'The popup is on, but it has no heading or text yet, so visitors will not see it.'),
      image: Tp('set.webPopupWarnImage', 'The popup is on, but no picture is uploaded yet, so visitors will not see it.'),
      video: Tp('set.webPopupWarnVideo', 'The popup is on, but there is no correct video link yet, so visitors will not see it.'),
    })[pp.type] : '';
  }
  renderWebHubCounts();
}

/** Video link box: only a correct link is taken into the content; a wrong one is flagged. */
function webPopupVideoState() {
  const el = document.getElementById('web-popup-video');
  if (!el) return;
  const v = el.value.trim();
  const ok = !v || webVideoLinkOk(v);
  el.classList.toggle('web-invalid', !ok);
  const hint = document.getElementById('web-popup-video-hint');
  if (hint) {
    hint.textContent = ok ? Tp('set.webVideoLinkHint', 'Paste the full link of a YouTube, Vimeo or Facebook video.')
      : Tp('set.webVideoBadLink', 'This is not a full video link. It should start with https://, e.g. https://www.youtube.com/watch?v=...');
    hint.classList.toggle('web-hint-error', !ok);
  }
  webFillVideoPreview(document.getElementById('web-popup-video-preview'), ok ? v : '');
  return ok;
}

function webPickPopupImage() {
  if (!_webLoaded) return;
  // Only one picture: a new upload replaces the old one.
  webPickOne(1600, (name) => { _web.newsPopup.image = name; renderWebPopup(); webChanged(true); });
}

function webRemovePopupImage() {
  if (!_webLoaded) return;
  _web.newsPopup.image = '';
  renderWebPopup();
  webChanged(true);
}

/** Opens the popup roughly as visitors will see it. */
function webPreviewPopup() {
  if (!_webLoaded) return;
  const pp = _web.newsPopup;
  const body = webEl('div', { class: 'web-pop-body' });
  if (pp.heading.trim()) body.appendChild(webEl('h2', { class: 'web-pop-heading', text: pp.heading }));
  if (pp.type === 'text' && pp.text.trim()) body.appendChild(webEl('p', { class: 'web-pop-text', text: pp.text }));
  if (pp.type === 'image' && pp.image) body.appendChild(webEl('img', { class: 'web-pop-img', src: webImageUrl(pp.image), alt: pp.heading || '' }));
  if (pp.type === 'video' && webVideoLinkOk(pp.video)) {
    const box = webEl('div', { class: 'web-video-preview web-pop-video' });
    webFillVideoPreview(box, pp.video);
    body.appendChild(box);
  }
  if (!body.childNodes.length) {
    body.appendChild(webEl('p', { class: 'web-pop-empty', text: Tp('set.webPopupEmpty', 'The popup is empty. Add a heading, text, picture or video link first.') }));
  }
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const overlay = webEl('div', { class: 'web-pop-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': Tp('set.webPreviewPopup', 'Preview Popup'),
    onclick: (e) => { if (e.target === overlay) close(); } }, [
    webEl('div', { class: 'web-pop' }, [
      webEl('button', { type: 'button', class: 'web-pop-close', 'aria-label': Tp('set.closeBtn', 'Close'), onclick: close }, ['×']),
      body,
    ]),
  ]);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  overlay.querySelector('.web-pop-close').focus();
}

/* ───────── Components › Hero section ───────── */
function renderWebHero() {
  const hero = _web.components.hero;
  const img = document.getElementById('web-hero-pic-img');
  const empty = document.getElementById('web-hero-pic-empty');
  const remove = document.getElementById('web-hero-remove');
  const label = document.getElementById('web-hero-upload-label');
  if (img) { img.hidden = !hero.image; if (hero.image) img.src = webImageUrl(hero.image); else img.removeAttribute('src'); }
  if (empty) empty.hidden = !!hero.image;
  if (remove) remove.hidden = !hero.image;
  if (label) label.textContent = hero.image ? Tp('set.webChangePic', 'Change picture') : Tp('set.webUploadHero', 'Upload Picture');

  const box = document.getElementById('web-headings');
  if (box) {
    box.replaceChildren(...hero.headings.map((h, i) => webEl('div', { class: 'web-heading' }, [
      webEl('select', {
        class: 'var-input web-heading-level', 'aria-label': Tp('set.webHeadingLevel', 'Heading size'),
        onchange: (e) => { h.level = e.target.value; renderWebHeroPreview(); },
      }, WEB_HEADING_LEVELS.map(l => {
        const o = webEl('option', { value: l, text: l.toUpperCase() });
        if (l === h.level) o.selected = true;
        return o;
      })),
      webEl('input', {
        type: 'text', class: 'var-input', maxlength: WEBSITE_LIMITS.shortText, value: h.text,
        placeholder: Tp('set.webHeadingPh', 'Heading {n}').replace('{n}', i + 1), 'aria-label': Tp('set.webHeadingPh', 'Heading {n}').replace('{n}', i + 1),
        oninput: (e) => { h.text = e.target.value; renderWebHeroPreview(); },
      }),
      webItemTools(hero.headings, i, { rerender: renderWebHero, variant: 'row' }),
    ])));
    box.querySelectorAll('.web-heading').forEach((row, i) => row.classList.toggle('web-item-off', webIsOff(hero.headings[i])));
  }
  const add = document.getElementById('web-add-heading');
  if (add) add.disabled = hero.headings.length >= WEBSITE_LIMITS.headings;
  renderWebHeroPreview();
}

function webAddHeading() {
  if (!_webLoaded) return;
  const hs = _web.components.hero.headings;
  if (hs.length >= WEBSITE_LIMITS.headings) return;
  hs.push({ text: '', level: WEB_HEADING_LEVELS[Math.min(hs.length, 2)] });   // h1, then h2, then h3
  renderWebHero();
  const inputs = document.querySelectorAll('#web-headings input');
  if (inputs.length) inputs[inputs.length - 1].focus();
  webChanged(true);
}

function webRemoveHeroImage() {
  if (!_webLoaded) return;
  _web.components.hero.image = '';
  renderWebHero();
  webChanged(true);
}

/** The preview builds real <h1>…<h6> elements, so the chosen sizes are what the admin sees. */
function renderWebHeroPreview() {
  const box = document.getElementById('web-hero-preview');
  if (!box || !_web) return;
  const hero = _web.components.hero;
  box.classList.toggle('has-pic', !!hero.image);
  box.style.backgroundImage = hero.image ? 'url("' + webImageUrl(hero.image).replace(/"/g, '%22') + '")' : '';
  const inner = webEl('div', { class: 'web-hero-preview-inner' });
  hero.headings.forEach(h => { if (h.text.trim() && !webIsOff(h)) inner.appendChild(webEl(h.level, { text: h.text })); });
  if (hero.paragraph.trim()) inner.appendChild(webEl('p', { text: hero.paragraph }));
  if (!inner.childNodes.length) {
    inner.appendChild(webEl('div', { class: 'web-hero-preview-empty', text: Tp('set.webPreviewEmpty', 'Add a picture, headings and a paragraph to see the preview.') }));
  }
  box.replaceChildren(inner);
}

/* ───────── wiring (static boxes + auto-save) ───────── */
function initWebsite() {
  const root = document.getElementById('tab-website');
  if (!root) return;
  webSetupSectionSwitches();
  root.classList.add('web-locked');

  const bind = (id, apply) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { if (_webLoaded) apply(el.value); });
  };
  bind('web-about-us', v => { _web.details.aboutUs = v; });
  bind('web-why-us', v => { _web.details.whyUs = v; });
  bind('web-history', v => { _web.details.history = v; });
  bind('web-vision', v => { _web.details.vision = v; });
  bind('web-mission', v => { _web.details.mission = v; });
  bind('web-address', v => { _web.details.address = v; });
  bind('web-hero-paragraph', v => { _web.components.hero.paragraph = v; renderWebHeroPreview(); });

  // Founded year: only a real year (1800 - this year) is taken; anything else is flagged and not saved.
  const fy = document.getElementById('web-founded-year');
  if (fy) fy.addEventListener('input', () => {
    if (!_webLoaded) return;
    const v = fy.value.trim();
    const y = Number(v);
    const ok = v === '' || (/^\d{4}$/.test(v) && y >= 1800 && y <= new Date().getFullYear());
    fy.classList.toggle('web-invalid', !ok);
    const hint = document.getElementById('web-founded-hint');
    if (hint) {
      hint.textContent = ok ? Tp('set.webFoundedYearHint', 'The year the school opened.')
        : Tp('set.webFoundedYearBad', 'Enter a year between 1800 and {y}.').replace('{y}', new Date().getFullYear());
      hint.classList.toggle('web-hint-error', !ok);
    }
    if (ok) _web.details.foundedYear = v;
  });

  root.querySelectorAll('textarea[data-counter]').forEach(ta => ta.addEventListener('input', () => webUpdateCounter(ta)));

  // Get API window
  document.querySelectorAll('#web-api-platforms .web-api-plat').forEach(b => b.addEventListener('click', () => webApiPickPlatform(b.dataset.platform)));
  const apiUrl = document.getElementById('web-api-url');
  if (apiUrl) apiUrl.addEventListener('input', () => { apiUrl.classList.remove('web-invalid'); document.getElementById('web-api-error').hidden = true; });

  // News popup
  const popEn = document.getElementById('web-popup-enabled');
  if (popEn) popEn.addEventListener('change', () => { if (_webLoaded) { _web.newsPopup.enabled = popEn.checked; webPopupStatus(); } });
  bind('web-popup-heading', v => { _web.newsPopup.heading = v; webPopupStatus(); });
  bind('web-popup-text', v => { _web.newsPopup.text = v; webPopupStatus(); });
  const popVid = document.getElementById('web-popup-video');
  if (popVid) popVid.addEventListener('input', () => {
    if (!_webLoaded) return;
    if (webPopupVideoState()) _web.newsPopup.video = popVid.value.trim();
    webPopupStatus();
  });
  document.querySelectorAll('#web-popup-type .web-seg-btn').forEach(b => b.addEventListener('click', () => {
    if (!_webLoaded || _web.newsPopup.type === b.dataset.type) return;
    _web.newsPopup.type = b.dataset.type;
    renderWebPopup();
    webChanged(true);
  }));

  // Gallery video form: live preview of the link; a wrong link is flagged only on Save
  const vLink = document.getElementById('web-video-link');
  if (vLink) vLink.addEventListener('input', () => {
    vLink.classList.remove('web-invalid');
    document.getElementById('web-video-error').hidden = true;
    webFillVideoPreview(document.getElementById('web-video-form-preview'), vLink.value);
  });

  const galInput = document.getElementById('web-gallery-input');
  if (galInput) galInput.addEventListener('change', () => {
    const files = Array.from(galInput.files || []);
    galInput.value = '';                         // the same files can be picked again later
    webUploadGallery(files);
  });

  const pdfInput = document.getElementById('web-pdf-input');
  if (pdfInput) pdfInput.addEventListener('change', () => {
    const files = Array.from(pdfInput.files || []);
    pdfInput.value = '';
    webUploadPdfs(files);
  });

  const slideInput = document.getElementById('web-slider-input');
  if (slideInput) slideInput.addEventListener('change', () => {
    const files = Array.from(slideInput.files || []);
    slideInput.value = '';
    webUploadSlides(files);
  });

  const heroInput = document.getElementById('web-hero-input');
  if (heroInput) heroInput.addEventListener('change', async () => {
    const file = heroInput.files && heroInput.files[0];
    heroInput.value = '';
    if (!file || !_webLoaded) return;
    showToast(Tp('set.webUploading', 'Uploading picture…'), 'success');
    try {
      _web.components.hero.image = await webUploadImage(file, 2400);
      renderWebHero();
      webChanged(true);
    } catch (err) {
      showToast(Tp('set.webUploadFailed', 'Picture not uploaded: ') + err.message, 'error');
    }
  });

  // Typing → saved ~1 s after the last key; dropdowns / dates / leaving a box → right away.
  // File pickers are not settings: their result is saved by the upload code above.
  wireAutoSave(root, websiteAutoSave, {
    ignore: (t) => !_webLoaded || t.type === 'file'
      || (t.id === 'web-founded-year' && t.classList.contains('web-invalid'))
      || (t.id === 'web-popup-video' && t.classList.contains('web-invalid'))
      || !!t.closest('#web-video-form')
      || !!t.closest('#web-api-overlay'),
  });
}
document.addEventListener('DOMContentLoaded', initWebsite);
