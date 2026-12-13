/*!
 * admission-form-editor.js — "Edit Admission Form" (Student Management)
 *
 * This used to be the "Admission Management" tab on the Settings page. It now lives
 * on the New Admission form itself: the button at the top of the form opens this editor.
 *
 * What the user can do here
 *   • rename any field                           • delete any field (and restore it later)
 *   • add custom fields of any type              • make a field mandatory / optional
 *   • add / rename / delete sections             • choose whether Standard Fee and
 *                                                  Net Payable are calculated or editable
 *
 * Where it is stored (same place as before, so existing schools keep their setup):
 *   SchoolSettings.admissionFieldConfig   JSON: { overrides, custom, deleted, categories, feeModes, siblingMatch }
 *     siblingMatch = keys of the fields that must ALL match to detect a sibling
 *                    (built-in and/or custom_*); default fatherFullName + fatherCnic
 *   SchoolSettings.admissionOptionalFields comma list of built-in keys switched to "optional"
 * Both are written in ONE call:  PUT /api/settings/{schoolId}/admission-fields
 *
 * Nothing is kept in localStorage. The editor works on a private copy of the settings and
 * only changes the form (and the server) when "Save Changes" is pressed, so a half-finished
 * edit can never leave the form in a broken state.
 *
 * Depends on manage-students.js, which must load first: it exposes window.ssAdmissionHooks
 * and already knows how to draw the form from this configuration.
 */
(function () {
  'use strict';

  // ── Static definitions ────────────────────────────────────────────────
  // Built-in fields: keys are the form input `name`s used by manage-students.js and the backend.
  const FIELD_GROUPS = [
    { title: 'Academic & System', icon: 'fa-university', fields: [
      { key: 'admissionDate', label: 'Admission Date' },
      { key: 'studentClass',  label: 'Class / Grade', note: 'Also drives roll number & tuition fee' },
      { key: 'section',       label: 'Section', note: 'Only applies when the class has sections' },
    ]},
    { title: 'Personal Information', icon: 'fa-user', fields: [
      { key: 'fullName',     label: 'Student Full Name' },
      { key: 'gender',       label: 'Gender' },
      { key: 'dob',          label: 'Date of Birth' },
      { key: 'studentBform', label: 'Student B-Form / CNIC Number' },
      { key: 'orphanStatus', label: 'Orphan Status' },
    ]},
    { title: 'Guardian Information', icon: 'fa-users', fields: [
      { key: 'guardianName', label: 'Guardian Full Name' },
      { key: 'guardianRole', label: 'Guardian Relation' },
      { key: 'guardianCnic', label: 'Guardian CNIC Number' },
    ]},
    { title: 'Contact & Documentation', icon: 'fa-phone-alt', fields: [
      { key: 'phone1',           label: 'Primary Phone' },
      { key: 'phone2',           label: 'WhatsApp Number' },
      { key: 'permanentAddress', label: 'Permanent Address' },
      { key: 'mailingAddress',   label: 'Mailing Address' },
    ]},
  ];
  const BUILTIN_KEYS = FIELD_GROUPS.flatMap(g => g.fields.map(f => f.key));

  const BASE_CATEGORIES = FIELD_GROUPS
    .map(g => ({ id: g.title, title: g.title, icon: g.icon }))
    .concat([
      { id: 'Fees & Payments', title: 'Fees & Payments', icon: 'fa-file-invoice-dollar' },
      { id: 'Other',           title: 'Other',           icon: 'fa-ellipsis' },
    ]);

  const FIELD_TYPES = [
    { value: 'string',   label: 'String (text)',                 icon: 'fa-font' },
    { value: 'char',     label: 'Char (single letter)',          icon: 'fa-a' },
    { value: 'text',     label: 'Long text',                     icon: 'fa-align-left' },
    { value: 'number',   label: 'Number (integer)',              icon: 'fa-hashtag' },
    { value: 'decimal',  label: 'Decimal',                       icon: 'fa-percent' },
    { value: 'boolean',  label: 'Boolean (Yes / No)',            icon: 'fa-toggle-on' },
    { value: 'date',     label: 'Date',                          icon: 'fa-calendar-day' },
    { value: 'email',    label: 'Email',                         icon: 'fa-envelope' },
    { value: 'phone',    label: 'Phone',                         icon: 'fa-phone' },
    { value: 'dropdown', label: 'Dropdown (choose from a list)', icon: 'fa-list' },
  ];
  const DEFAULT_TYPES = {
    admissionDate: 'date', studentClass: 'string', section: 'string',
    fullName: 'string', gender: 'string', dob: 'date', studentBform: 'string', orphanStatus: 'boolean',
    guardianName: 'string', guardianRole: 'string', guardianCnic: 'string',
    phone1: 'phone', phone2: 'phone', permanentAddress: 'text', mailingAddress: 'text',
  };
  // Built-ins whose type can change; every other built-in keeps its special behaviour
  // (CNIC / phone masks, date logic, class → roll number…) and can only be renamed.
  const TYPE_EDITABLE = ['fullName', 'gender', 'guardianName', 'guardianRole'];
  // Class drives roll numbers, fees and class rosters, so it can never be removed.
  const NEVER_DELETE = ['studentClass'];

  // Fields whose calculation can be switched between automatic and editable.
  const FEE_FIELDS = [
    { key: 'standardFee', label: 'Standard Tuition Fee', autoHint: 'Filled in from the class fee in Settings → Classes' },
    { key: 'netPayable',  label: 'Net Payable',          autoHint: 'Calculated from the fees, arrears and discounts' },
  ];
  // Every fee field of the form: each school can rename it (Tuition Fee, Monthly Fee, School Fee …)
  // or hide the ones it does not charge. Same storage as the other fields: overrides[key].label + deleted[].
  const FEE_LABELS = [
    { key: 'standardFee',       label: 'Standard Tuition Fee' },
    { key: 'admissionFee',      label: 'Admission Fee' },
    { key: 'transportFee',      label: 'Transport Monthly Fee' },
    { key: 'arrears',           label: 'Arrears' },
    { key: 'tuitionDiscount',   label: 'Tuition Discount' },
    { key: 'transportDiscount', label: 'Transport Discount' },
    { key: 'siblingDiscount',   label: 'Sibling Discount' },
    { key: 'netPayable',        label: 'Net Payable (First Month)' },
  ];

  const MAX_CUSTOM = 50, MAX_CATS = 15, MAX_OPTIONS = 50;

  // ── Small helpers ─────────────────────────────────────────────────────
  const H = () => window.ssAdmissionHooks;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Translated text when the Urdu/English table has the key, otherwise the English fallback. */
  const T = (key, fallback) => {
    try {
      const I = window.AdminI18n;
      if (I && I.has && I.has(key)) { const s = I.t(key); if (s) return s; }
    } catch (e) { /* ignore */ }
    return fallback;
  };
  const toast = (title, body, type) => {
    if (typeof window.showToast === 'function') window.showToast(title, body, type || 'success');
  };
  const typeInfo = v => FIELD_TYPES.find(t => t.value === v) || FIELD_TYPES[0];
  const cleanCfg = (type, cfg) => H().cleanConfig(type, cfg);
  const cleanText = (v, max) => String(v == null ? '' : v)
    .replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const slugOf = (txt, fb) => String(txt).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || fb;
  const uniq = () => Date.now().toString(36).slice(-4);

  function configSummary(type, cfg) {
    cfg = cfg || {};
    if (type === 'dropdown') { const n = (cfg.options || []).length; return n + ' option' + (n === 1 ? '' : 's'); }
    if (cfg.maxLength) return 'max ' + cfg.maxLength + ' chars';
    if (cfg.min != null && cfg.max != null) return cfg.min + ' – ' + cfg.max;
    if (cfg.min != null) return '≥ ' + cfg.min;
    if (cfg.max != null) return '≤ ' + cfg.max;
    if (cfg.noFuture) return 'no future dates';
    return '';
  }

  // ── Working copy ──────────────────────────────────────────────────────
  // st = { overrides:{}, custom:[], deleted:[], categories:[], feeModes:{}, optional:Set }
  let st = null;
  let dirty = false;
  let saving = false;

  function readState() {
    const S = H().settings();
    return {
      overrides:  JSON.parse(JSON.stringify(S.overrides || {})),
      custom:     (S.custom || []).map(f => ({
        key: f.key, label: f.label, category: f.category, type: f.type,
        required: f.required === true, config: Object.assign({}, f.config || {}),
      })),
      deleted:    Array.from(S.deleted || []),
      categories: (S.categories || []).map(c => ({ id: c.id, title: c.title })),
      feeModes:   { standardFee: H().feeMode('standardFee'), netPayable: H().feeMode('netPayable') },
      optional:   new Set(Array.from(H().optional())),
      siblingMatch: H().siblingMatchSaved ? H().siblingMatchSaved() : ['fatherFullName', 'fatherCnic'],
    };
  }

  function categories() {
    const mine = st.categories.map(c => ({ id: c.id, title: c.title, icon: 'fa-layer-group', custom: true }));
    return BASE_CATEGORIES.slice(0, -1).concat(mine, BASE_CATEGORIES.slice(-1));   // 'Other' stays last
  }

  /** Active (not deleted) fields, built-in + custom, with every edit applied. */
  function fields() {
    const out = [];
    FIELD_GROUPS.forEach(g => g.fields.forEach(f => {
      if (st.deleted.includes(f.key)) return;
      const o = st.overrides[f.key] || {};
      const defaultType = DEFAULT_TYPES[f.key] || 'string';
      const type = o.type || defaultType;
      out.push({
        key: f.key, label: o.label || f.label, type, config: cleanCfg(type, o.config),
        category: g.title, required: !st.optional.has(f.key), custom: false,
        edited: !!(o.label || o.type || (o.config && Object.keys(o.config).length)),
        defaultLabel: f.label, defaultType, note: f.note || '',
      });
    }));
    st.custom.forEach(f => out.push({
      key: f.key, label: f.label, type: f.type, config: f.config || {}, category: f.category,
      required: f.required, custom: true, edited: false, defaultLabel: f.label, defaultType: f.type, note: '',
    }));
    return out;
  }

  function markDirty() { dirty = true; }

  // ── Styles ────────────────────────────────────────────────────────────
  function ensureStyles() {
    if (document.getElementById('adm-ed-styles')) return;
    const style = document.createElement('style');
    style.id = 'adm-ed-styles';
    style.textContent = `
/* Button at the top of the admission form */
.adm-ed-topbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 18px;padding:12px 14px;border-radius:12px;
  background:rgba(59,130,246,.08);border:1px dashed rgba(59,130,246,.45);}
.adm-ed-open-btn{display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:10px;border:none;cursor:pointer;
  font-family:inherit;font-size:13px;font-weight:700;color:#fff;background:var(--accent-primary,#3b82f6);transition:filter .15s,transform .15s;}
.adm-ed-open-btn:hover{filter:brightness(1.1);transform:translateY(-1px);}
.adm-ed-topbar-hint{font-size:12px;color:var(--text-secondary,#8892a8);}

/* Editor window */
.adm-ed-overlay{position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;padding:18px;
  background:rgba(0,0,0,.6);backdrop-filter:blur(3px);}
.adm-ed-overlay.active{display:flex;}
.adm-ed-overlay.adm-ed-sub{z-index:9100;}
.adm-ed-box{width:100%;max-width:880px;max-height:92vh;display:flex;flex-direction:column;border-radius:18px;overflow:hidden;
  background:var(--bg-secondary,#111a2e);color:var(--text-primary,#e8ecf4);border:1px solid var(--border-hover,rgba(255,255,255,.12));
  box-shadow:0 30px 80px rgba(0,0,0,.5);}
.adm-ed-box.adm-ed-small{max-width:440px;max-height:90vh;overflow-y:auto;padding:22px;}
.adm-ed-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 22px 12px;border-bottom:1px solid var(--border-subtle,rgba(255,255,255,.08));}
.adm-ed-head h3{margin:0;font-size:18px;font-weight:800;display:flex;align-items:center;gap:10px;}
.adm-ed-head p{margin:4px 0 0;font-size:12.5px;color:var(--text-secondary,#8892a8);line-height:1.5;}
.adm-ed-x{background:none;border:none;color:var(--text-secondary,#8892a8);font-size:26px;line-height:1;cursor:pointer;padding:0 4px;}
.adm-ed-x:hover{color:var(--text-primary,#e8ecf4);}
.adm-ed-toolbar{display:flex;gap:8px;flex-wrap:wrap;padding:12px 22px;border-bottom:1px solid var(--border-subtle,rgba(255,255,255,.08));}
.adm-ed-btn{display:inline-flex;align-items:center;gap:7px;padding:8px 13px;border-radius:9px;cursor:pointer;font-family:inherit;font-size:12.5px;font-weight:700;
  color:var(--text-primary,#e8ecf4);background:transparent;border:1px solid var(--border-hover,rgba(255,255,255,.14));transition:background .15s,border-color .15s;}
.adm-ed-btn:hover{background:rgba(59,130,246,.12);border-color:var(--accent-primary,#3b82f6);}
.adm-ed-btn.primary{color:#fff;background:var(--accent-primary,#3b82f6);border-color:var(--accent-primary,#3b82f6);}
.adm-ed-btn.primary:hover{filter:brightness(1.1);}
.adm-ed-btn[disabled]{opacity:.55;cursor:wait;}
.adm-ed-body{flex:1;overflow-y:auto;padding:6px 22px 14px;}
.adm-ed-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 22px;border-top:1px solid var(--border-subtle,rgba(255,255,255,.08));}
.adm-ed-foot .note{font-size:12px;color:var(--text-muted,#556178);display:flex;gap:6px;align-items:center;}
.adm-ed-foot .acts{display:flex;gap:10px;margin-left:auto;}
.adm-ed-star{color:var(--accent-danger,#ef4444);font-weight:700;}
.adm-ed-group{padding:14px 0 6px;}
.adm-ed-group + .adm-ed-group{border-top:1px solid var(--border-subtle,rgba(255,255,255,.08));}
.adm-ed-gtitle{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text-secondary,#8892a8);}
.adm-ed-gtitle .tools{margin-left:auto;display:inline-flex;gap:6px;}
.adm-ed-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border-subtle,rgba(255,255,255,.06));}
.adm-ed-row:last-child{border-bottom:none;}
.adm-ed-row-text{flex:1;min-width:0;}
.adm-ed-row-label{font-size:14px;font-weight:600;word-break:break-word;}
.adm-ed-row-note{font-size:12px;color:var(--text-muted,#556178);margin-top:2px;}
.adm-ed-row.is-optional .adm-ed-row-label .adm-ed-star{visibility:hidden;}
.adm-ed-type{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-secondary,#8892a8);padding:3px 9px;border-radius:99px;
  background:rgba(148,163,184,.12);white-space:nowrap;}
.adm-ed-type i{font-size:10px;opacity:.8;}
.adm-ed-state{font-size:11px;font-weight:700;min-width:68px;text-align:center;padding:3px 8px;border-radius:99px;}
.adm-ed-state.on{color:var(--accent-danger,#ef4444);background:rgba(239,68,68,.12);}
.adm-ed-state.off{color:var(--text-muted,#8892a8);background:rgba(148,163,184,.12);}
.adm-ed-icon{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;font-size:12px;
  color:var(--text-secondary,#8892a8);background:transparent;border:1px solid var(--border-subtle,rgba(255,255,255,.1));}
.adm-ed-icon:hover{color:#fff;background:var(--accent-primary,#3b82f6);border-color:var(--accent-primary,#3b82f6);}
.adm-ed-icon.del:hover{background:var(--accent-danger,#ef4444);border-color:var(--accent-danger,#ef4444);}
/* "How to detect siblings" */
.adm-ed-sib{padding:14px 0 8px;border-bottom:1px solid var(--border-subtle,rgba(255,255,255,.08));}
.adm-ed-sib .tools{margin-left:auto;}
.adm-ed-sib-sub{font-size:11px;font-weight:700;color:var(--text-muted,#556178);margin:10px 0 6px;text-transform:uppercase;letter-spacing:.05em;}
.adm-ed-chips{display:flex;flex-wrap:wrap;gap:8px;}
.adm-ed-chip{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border-radius:99px;cursor:pointer;user-select:none;font-size:12.5px;font-weight:600;
  border:1px solid var(--border-hover,rgba(255,255,255,.14));color:var(--text-secondary,#8892a8);transition:background .15s,border-color .15s,color .15s;}
.adm-ed-chip input{accent-color:var(--accent-primary,#3b82f6);margin:0;cursor:pointer;}
.adm-ed-chip.on{color:var(--text-primary,#e8ecf4);border-color:var(--accent-primary,#3b82f6);background:rgba(59,130,246,.14);}
.adm-ed-sib-summary{font-size:12.5px;margin-top:10px;padding:8px 12px;border-radius:10px;background:rgba(16,185,129,.1);color:var(--text-primary,#e8ecf4);}
.adm-ed-sib-summary b{color:#10b981;}
.adm-ed-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:800;vertical-align:middle;
  color:var(--accent-warning,#f59e0b);background:rgba(245,158,11,.14);}
.adm-ed-tag.custom{color:var(--accent-tertiary-light,#c084fc);background:rgba(168,85,247,.16);}
.adm-ed-empty{padding:26px 8px;text-align:center;font-size:13px;color:var(--text-muted,#8892a8);}
.adm-ed-fees{margin:12px 0 4px;padding:12px 14px;border-radius:12px;background:rgba(148,163,184,.07);}
/* toggle switch */
.adm-ed-switch{position:relative;display:inline-block;width:42px;height:24px;flex:none;}
.adm-ed-switch input{opacity:0;width:0;height:0;}
.adm-ed-slider{position:absolute;inset:0;cursor:pointer;border-radius:99px;background:rgba(148,163,184,.4);transition:background .2s;}
.adm-ed-slider:before{content:"";position:absolute;width:18px;height:18px;left:3px;top:3px;border-radius:50%;background:#fff;transition:transform .2s;}
.adm-ed-switch input:checked + .adm-ed-slider{background:var(--accent-secondary,#10b981);}
.adm-ed-switch input:checked + .adm-ed-slider:before{transform:translateX(18px);}
.adm-ed-switch input:focus-visible + .adm-ed-slider{outline:2px solid var(--accent-primary,#3b82f6);outline-offset:2px;}
/* field / category dialog */
.adm-ed-small h3{margin:0 0 4px;font-size:17px;font-weight:800;}
.adm-ed-sub{margin:0 0 14px;font-size:12.5px;color:var(--text-secondary,#8892a8);line-height:1.5;}
.adm-ed-lbl{display:block;margin:12px 0 5px;font-size:12px;font-weight:700;color:var(--text-secondary,#8892a8);}
.adm-ed-input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;font-family:inherit;font-size:13.5px;
  color:var(--text-primary,#e8ecf4);background:var(--bg-primary,#0b1120);border:1px solid var(--border-hover,rgba(255,255,255,.14));}
.adm-ed-input:focus{outline:none;border-color:var(--accent-primary,#3b82f6);}
textarea.adm-ed-input{resize:vertical;min-height:100px;}
.adm-ed-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.adm-ed-hint{margin-top:6px;font-size:12px;color:var(--text-muted,#8892a8);}
.adm-ed-check{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;cursor:pointer;}
.adm-ed-err{min-height:18px;margin-top:10px;font-size:12.5px;font-weight:600;color:var(--accent-danger,#ef4444);}
.adm-ed-dlg-acts{display:flex;justify-content:flex-end;gap:10px;margin-top:14px;}
@media (max-width:640px){
  .adm-ed-row{flex-wrap:wrap;}
  .adm-ed-row-text{flex-basis:100%;}
  .adm-ed-overlay{padding:0;}
  .adm-ed-box{max-height:100vh;height:100%;border-radius:0;}
}`;
    document.head.appendChild(style);
  }

  // ── Main window ───────────────────────────────────────────────────────
  function ensureMain() {
    let ov = document.getElementById('adm-ed-overlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'adm-ed-overlay';
    ov.className = 'adm-ed-overlay';
    ov.innerHTML = `
      <div class="adm-ed-box" role="dialog" aria-modal="true" aria-labelledby="adm-ed-title">
        <div class="adm-ed-head">
          <div>
            <h3 id="adm-ed-title"><i class="fas fa-sliders"></i> <span></span></h3>
            <p>Rename or remove any field, add your own, and switch the red <span class="adm-ed-star">*</span> on or off.
               A field that is switched off becomes optional in new admission, edit and import.</p>
          </div>
          <button type="button" class="adm-ed-x" id="adm-ed-x" aria-label="Close">&times;</button>
        </div>
        <div class="adm-ed-toolbar">
          <button type="button" class="adm-ed-btn primary" id="adm-ed-add"><i class="fas fa-plus"></i> <span>Add Field</span></button>
          <button type="button" class="adm-ed-btn" id="adm-ed-addcat"><i class="fas fa-layer-group"></i> <span>Add Category</span></button>
          <button type="button" class="adm-ed-btn" id="adm-ed-allreq"><i class="fas fa-check-double"></i> <span></span></button>
          <button type="button" class="adm-ed-btn" id="adm-ed-allopt"><i class="fas fa-ban"></i> <span></span></button>
          <button type="button" class="adm-ed-btn" id="adm-ed-restore"><i class="fas fa-rotate-left"></i> <span></span></button>
        </div>
        <div class="adm-ed-body" id="adm-ed-list"></div>
        <div class="adm-ed-foot">
          <span class="note"><i class="fas fa-circle-info"></i> Roll Number, Age and Registration No. are filled in by the system. Changes apply to the whole school once saved.</span>
          <div class="acts">
            <button type="button" class="adm-ed-btn" id="adm-ed-cancel">Cancel</button>
            <button type="button" class="adm-ed-btn primary" id="adm-ed-save"><i class="fas fa-floppy-disk"></i> <span>Save Changes</span></button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(ov);

    ov.querySelector('#adm-ed-title span').textContent = T('stu.editAdmissionForm', 'Edit Admission Form');
    ov.querySelector('#adm-ed-allreq span').textContent = T('set.allRequired', 'All required');
    ov.querySelector('#adm-ed-allopt span').textContent = T('set.allOptional', 'All optional');
    ov.querySelector('#adm-ed-cancel').textContent = T('common.cancel', 'Cancel');

    ov.addEventListener('mousedown', e => { ov._downOnBackdrop = (e.target === ov); });
    ov.addEventListener('click', e => { if (e.target === ov && ov._downOnBackdrop) requestClose(); });
    ov.querySelector('#adm-ed-x').addEventListener('click', requestClose);
    ov.querySelector('#adm-ed-cancel').addEventListener('click', requestClose);
    ov.querySelector('#adm-ed-save').addEventListener('click', save);
    ov.querySelector('#adm-ed-add').addEventListener('click', () => openFieldDialog(null));
    ov.querySelector('#adm-ed-addcat').addEventListener('click', () => openCategoryDialog(null));
    ov.querySelector('#adm-ed-allreq').addEventListener('click', () => setAllRequired(true));
    ov.querySelector('#adm-ed-allopt').addEventListener('click', () => setAllRequired(false));
    ov.querySelector('#adm-ed-restore').addEventListener('click', () => {
      st.deleted = [];
      markDirty(); render();
      toast('Fields restored', 'Deleted fields are back on the form. Press Save Changes to keep them.', 'info');
    });

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('.ss-confirm-overlay')) return;           // the confirm dialog handles its own Esc
      const sub = document.querySelector('.adm-ed-overlay.adm-ed-sub.active');
      if (sub) { sub.classList.remove('active'); return; }
      if (ov.classList.contains('active')) requestClose();
    });
    return ov;
  }

  async function requestClose() {
    if (saving) return;
    if (dirty) {
      const ok = await window.ssConfirm('You have unsaved changes to the admission form. Close without saving?',
        { title: 'Discard changes?', confirmLabel: 'Discard', cancelLabel: 'Keep editing' });
      if (!ok) return;
    }
    closeMain();
  }
  function closeMain() {
    const ov = document.getElementById('adm-ed-overlay');
    if (ov) ov.classList.remove('active');
    document.querySelectorAll('.adm-ed-overlay.adm-ed-sub').forEach(n => n.classList.remove('active'));
    st = null; dirty = false;
  }

  // ── Sibling detection ─────────────────────────────────────────────────
  const SIB_DEFAULT = () => (H().siblingMatchDefault ? H().siblingMatchDefault() : ['fatherFullName', 'fatherCnic']);
  const SIB_MAX = () => H().siblingMatchMax || 10;

  /** Every field that can be used to detect siblings right now, in display order. */
  function siblingCandidates() {
    const builtins = (H().siblingMatchBuiltins ? H().siblingMatchBuiltins() : [])
      .filter(b => !st.deleted.includes(b.key))
      .map(b => ({ key: b.key, label: (st.overrides[b.key] && st.overrides[b.key].label) || b.label, custom: false }));
    const custom = st.custom.map(f => ({ key: f.key, label: f.label, custom: true }));
    return { builtins, custom };
  }

  /** Selected keys that still exist (deleted fields drop out); default when none are left. */
  function effectiveSiblingMatch() {
    const c = siblingCandidates();
    const valid = c.builtins.concat(c.custom).map(x => x.key);
    const keys = st.siblingMatch.filter(k => valid.includes(k));
    return keys.length ? keys : SIB_DEFAULT();
  }

  function siblingHtml() {
    const c = siblingCandidates();
    const sel = effectiveSiblingMatch();
    const all = c.builtins.concat(c.custom);
    const isDefault = sel.length === SIB_DEFAULT().length && SIB_DEFAULT().every(k => sel.includes(k));
    const chip = f => `
      <label class="adm-ed-chip ${sel.includes(f.key) ? 'on' : ''}">
        <input type="checkbox" class="adm-ed-sibcb" data-key="${esc(f.key)}" ${sel.includes(f.key) ? 'checked' : ''}>
        ${esc(f.label)}${f.custom ? ' <span class="adm-ed-tag custom">custom</span>' : ''}
      </label>`;
    const names = sel.map(k => (all.find(x => x.key === k) || { label: k }).label);
    return `
      <div class="adm-ed-sib">
        <div class="adm-ed-gtitle"><i class="fas fa-user-friends"></i> How to detect siblings
          <span class="tools">${isDefault ? '' : '<button type="button" class="adm-ed-btn" id="adm-ed-sibreset" style="padding:5px 10px;font-size:11.5px"><i class="fas fa-rotate-left"></i> Default</button>'}</span>
        </div>
        <div class="adm-ed-row-note" style="margin:0">Pick one or more fields. A new admission is offered as a sibling of an active student only when
          <b>all</b> the selected fields are filled in and identical. CNIC and phone numbers are compared by digits only; names and addresses ignore case, spaces and punctuation.</div>
        <div class="adm-ed-sib-sub">Standard fields</div>
        <div class="adm-ed-chips">${c.builtins.map(chip).join('')}</div>
        <div class="adm-ed-sib-sub">Custom fields</div>
        <div class="adm-ed-chips">${c.custom.length ? c.custom.map(chip).join('')
          : '<span class="adm-ed-row-note" style="margin:0">No custom fields yet. Fields you add with “Add Field” appear here.</span>'}</div>
        <div class="adm-ed-sib-summary"><i class="fas fa-circle-check" style="color:#10b981"></i>
          Siblings are matched by <b>${names.map(esc).join('</b> + <b>')}</b>${isDefault ? ' (default)' : ''}.</div>
      </div>`;
  }

  function bindSibling(host) {
    host.querySelectorAll('.adm-ed-sibcb').forEach(cb => cb.addEventListener('change', () => {
      const k = cb.dataset.key;
      let sel = effectiveSiblingMatch();
      if (cb.checked) {
        if (sel.length >= SIB_MAX()) {
          cb.checked = false;
          toast('Limit reached', 'You can use up to ' + SIB_MAX() + ' fields to detect siblings.', 'warning');
          return;
        }
        if (!sel.includes(k)) sel.push(k);
      } else {
        if (sel.length <= 1) {
          cb.checked = true;
          toast('Keep at least one field', 'Siblings need at least one field to compare.', 'warning');
          return;
        }
        sel = sel.filter(x => x !== k);
      }
      st.siblingMatch = sel;
      markDirty(); render();
    }));
    const reset = host.querySelector('#adm-ed-sibreset');
    if (reset) reset.addEventListener('click', () => { st.siblingMatch = SIB_DEFAULT(); markDirty(); render(); });
  }

  function render() {
    if (!st) return;
    const host = document.getElementById('adm-ed-list');
    if (!host) return;
    const scroll = host.scrollTop;
    const all = fields();

    const restore = document.getElementById('adm-ed-restore');
    restore.style.display = st.deleted.length ? '' : 'none';
    restore.querySelector('span').textContent = 'Restore deleted (' + st.deleted.length + ')';

    const feeHtml = `
      <div class="adm-ed-fees">
        <div class="adm-ed-gtitle"><i class="fas fa-file-invoice-dollar"></i> Fee fields on the admission form</div>
        <div class="adm-ed-row-note" style="margin:0 0 6px">Rename any fee (e.g. Tuition Fee → Monthly Fee or School Fee) or switch off the ones your school does not charge. A switched-off fee is hidden and counts as 0.</div>
        ${FEE_LABELS.map(f => {
          const calc = FEE_FIELDS.find(x => x.key === f.key);
          const o = st.overrides[f.key] || {};
          const on = !st.deleted.includes(f.key);
          return `
          <div class="adm-ed-row" data-feekey="${esc(f.key)}">
            <div class="adm-ed-row-text">
              <input type="text" class="adm-ed-input" maxlength="60" autocomplete="off" data-feelabel="${esc(f.key)}"
                     value="${esc(o.label || '')}" placeholder="${esc(f.label)}" aria-label="Name of ${esc(f.label)}">
              ${calc ? `<div class="adm-ed-row-note" data-hint="${esc(f.key)}"></div>` : ''}
            </div>
            ${calc ? `<select class="adm-ed-input" style="width:auto;min-width:210px" data-fee="${esc(f.key)}" aria-label="${esc(f.label)} mode">
              <option value="auto">Automatic (calculated)</option>
              <option value="manual">Editable (user can change)</option>
            </select>` : ''}
            <span class="adm-ed-state ${on ? 'on' : 'off'}" style="${on ? 'color:#10b981;background:rgba(16,185,129,.12)' : ''}">${on ? 'Shown' : 'Hidden'}</span>
            <label class="adm-ed-switch" title="Show / hide on the form">
              <input type="checkbox" class="adm-ed-feeshow" data-key="${esc(f.key)}" ${on ? 'checked' : ''}>
              <span class="adm-ed-slider"></span>
            </label>
          </div>`;
        }).join('')}
      </div>`;

    const rowHtml = c => {
      const t = typeInfo(c.type);
      const summary = configSummary(c.type, c.config);
      const optList = (c.type === 'dropdown' && c.config && c.config.options && c.config.options.length)
        ? 'Options: ' + c.config.options.slice(0, 6).join(', ') + (c.config.options.length > 6 ? ' …' : '') : '';
      const canDelete = !NEVER_DELETE.includes(c.key);
      return `
        <div class="adm-ed-row ${c.required ? '' : 'is-optional'}" data-key="${esc(c.key)}">
          <div class="adm-ed-row-text">
            <div class="adm-ed-row-label">${esc(c.label)} <span class="adm-ed-star">*</span>
              ${c.custom ? '<span class="adm-ed-tag custom">custom</span>' : (c.edited ? '<span class="adm-ed-tag">edited</span>' : '')}
            </div>
            ${c.note ? `<div class="adm-ed-row-note">${esc(c.note)}</div>` : ''}
            ${optList ? `<div class="adm-ed-row-note">${esc(optList)}</div>` : ''}
          </div>
          <span class="adm-ed-type"><i class="fas ${t.icon}"></i> ${esc(t.label.split(' (')[0])}${summary ? ' · ' + esc(summary) : ''}</span>
          <button type="button" class="adm-ed-icon" data-act="edit" data-key="${esc(c.key)}" title="Edit field"><i class="fas fa-pen"></i></button>
          ${canDelete ? `<button type="button" class="adm-ed-icon del" data-act="del" data-key="${esc(c.key)}" title="Remove field"><i class="fas fa-trash"></i></button>` : ''}
          <span class="adm-ed-state ${c.required ? 'on' : 'off'}">${c.required ? 'Mandatory' : 'Optional'}</span>
          <label class="adm-ed-switch" title="Mandatory on/off">
            <input type="checkbox" class="adm-ed-toggle" data-key="${esc(c.key)}" ${c.required ? 'checked' : ''}>
            <span class="adm-ed-slider"></span>
          </label>
        </div>`;
    };

    host.innerHTML = siblingHtml() + feeHtml + (categories().map(cat => {
      const rows = all.filter(f => f.category === cat.id);
      if (!rows.length && !cat.custom) return '';
      const tools = cat.custom ? `
        <span class="tools">
          <button type="button" class="adm-ed-icon" data-act="cat-edit" data-cat="${esc(cat.id)}" title="Rename category"><i class="fas fa-pen"></i></button>
          <button type="button" class="adm-ed-icon del" data-act="cat-del" data-cat="${esc(cat.id)}" title="Delete category"><i class="fas fa-trash"></i></button>
        </span>` : '';
      return `
        <div class="adm-ed-group">
          <div class="adm-ed-gtitle"><i class="fas ${cat.icon}"></i> ${esc(cat.title)}${cat.custom ? ' <span class="adm-ed-tag custom">custom</span>' : ''}${tools}</div>
          ${rows.length ? rows.map(rowHtml).join('') : '<div class="adm-ed-empty">No fields yet. Use “Add Field” and pick this category.</div>'}
        </div>`;
    }).join('') || '<div class="adm-ed-empty">No fields. Use “Add Field”, or “Restore deleted” to bring the original fields back.</div>');

    bindSibling(host);
    // fee modes
    host.querySelectorAll('select[data-fee]').forEach(sel => {
      const f = FEE_FIELDS.find(x => x.key === sel.dataset.fee);
      const hint = () => {
        host.querySelector('[data-hint="' + f.key + '"]').textContent = sel.value === 'manual'
          ? 'Still suggested automatically, but whoever fills the form can overwrite it.'
          : f.autoHint + '. It cannot be edited on the form.';
      };
      sel.value = st.feeModes[f.key] === 'manual' ? 'manual' : 'auto';
      hint();
      sel.addEventListener('change', () => { st.feeModes[f.key] = sel.value; hint(); markDirty(); });
    });
    // fee names + show/hide
    host.querySelectorAll('input[data-feelabel]').forEach(inp => inp.addEventListener('input', () => {
      const k = inp.dataset.feelabel;
      const txt = cleanText(inp.value, 60);
      const o = st.overrides[k] || (st.overrides[k] = {});
      o.label = txt; o.type = o.type || ''; o.config = o.config || {};
      if (!txt && !o.type && !Object.keys(o.config).length) delete st.overrides[k];   // back to the original name
      markDirty();
    }));
    host.querySelectorAll('.adm-ed-feeshow').forEach(cb => cb.addEventListener('change', () => {
      const k = cb.dataset.key;
      st.deleted = st.deleted.filter(x => x !== k);
      if (!cb.checked) st.deleted.push(k);
      markDirty();
      const s = cb.closest('.adm-ed-row').querySelector('.adm-ed-state');
      s.textContent = cb.checked ? 'Shown' : 'Hidden';
      s.className = 'adm-ed-state ' + (cb.checked ? 'on' : 'off');
      s.style.cssText = cb.checked ? 'color:#10b981;background:rgba(16,185,129,.12)' : '';
    }));
    // mandatory switches
    host.querySelectorAll('.adm-ed-toggle').forEach(cb => cb.addEventListener('change', () => {
      setRequired(cb.dataset.key, cb.checked);
      markDirty();
      const row = cb.closest('.adm-ed-row');
      row.classList.toggle('is-optional', !cb.checked);
      const s = row.querySelector('.adm-ed-state');
      s.textContent = cb.checked ? 'Mandatory' : 'Optional';
      s.className = 'adm-ed-state ' + (cb.checked ? 'on' : 'off');
    }));
    // edit / delete buttons
    host.querySelectorAll('.adm-ed-icon').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.act === 'cat-edit') openCategoryDialog(b.dataset.cat);
      else if (b.dataset.act === 'cat-del') deleteCategory(b.dataset.cat);
      else if (b.dataset.act === 'del') deleteField(b.dataset.key);
      else openFieldDialog(b.dataset.key);
    }));
    host.scrollTop = scroll;
  }

  function setRequired(key, on) {
    if (key.indexOf('custom_') === 0) {
      const f = st.custom.find(x => x.key === key);
      if (f) f.required = on;
    } else if (on) st.optional.delete(key);
    else st.optional.add(key);
  }
  function setAllRequired(on) {
    fields().forEach(f => setRequired(f.key, on));
    markDirty(); render();
  }

  async function deleteField(key) {
    const f = fields().find(x => x.key === key);
    if (!f || NEVER_DELETE.includes(key)) return;
    const ok = await window.ssConfirm(
      f.custom
        ? 'Delete the custom field "' + f.label + '"? Values already saved on students stay in their records, but the field disappears from the form.'
        : 'Remove "' + f.label + '" from the admission form? You can bring it back with "Restore deleted".',
      { title: 'Remove Field', confirmLabel: 'Remove' });
    if (!ok) return;
    if (f.custom) st.custom = st.custom.filter(x => x.key !== key);
    else if (!st.deleted.includes(key)) st.deleted.push(key);
    markDirty(); render();
  }

  // ── Category dialog ───────────────────────────────────────────────────
  function ensureSub(id, html) {
    let ov = document.getElementById(id);
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = id;
    ov.className = 'adm-ed-overlay adm-ed-sub';
    ov.innerHTML = html;
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', e => { ov._downOnBackdrop = (e.target === ov); });
    ov.addEventListener('click', e => { if (e.target === ov && ov._downOnBackdrop) ov.classList.remove('active'); });
    return ov;
  }

  function openCategoryDialog(id) {
    const cur = id ? st.categories.find(c => c.id === id) : null;
    const ov = ensureSub('adm-ed-cat-dlg', `
      <div class="adm-ed-box adm-ed-small" role="dialog" aria-modal="true">
        <h3 data-r="title"></h3>
        <p class="adm-ed-sub">A category becomes its own section on the admission form and on the student profile.</p>
        <label class="adm-ed-lbl" for="adm-ed-cat-name">Category name</label>
        <input type="text" id="adm-ed-cat-name" class="adm-ed-input" maxlength="40" autocomplete="off" placeholder="e.g. Transport, Medical, Fees">
        <div class="adm-ed-err" data-r="err"></div>
        <div class="adm-ed-dlg-acts">
          <button type="button" class="adm-ed-btn" data-r="cancel">Cancel</button>
          <button type="button" class="adm-ed-btn primary" data-r="apply"></button>
        </div>
      </div>`);
    const q = s => ov.querySelector('[data-r="' + s + '"]');
    const nameEl = ov.querySelector('#adm-ed-cat-name');
    q('title').textContent = cur ? 'Rename Category' : 'Add Category';
    q('err').textContent = '';
    nameEl.value = cur ? cur.title : '';
    const apply = q('apply'); const apply2 = apply.cloneNode(true); apply.replaceWith(apply2);
    const cancel = q('cancel'); const cancel2 = cancel.cloneNode(true); cancel.replaceWith(cancel2);
    apply2.textContent = cur ? 'Save' : 'Add Category';
    cancel2.addEventListener('click', () => ov.classList.remove('active'));
    nameEl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); apply2.click(); } };
    apply2.addEventListener('click', () => {
      const title = cleanText(nameEl.value, 40);
      const err = msg => { q('err').textContent = msg; };
      if (!title) return err('Category name cannot be empty.');
      if (categories().some(c => c.id !== (cur && cur.id) && c.title.toLowerCase() === title.toLowerCase())) return err('"' + title + '" already exists.');
      if (cur) cur.title = title;
      else {
        if (st.categories.length >= MAX_CATS) return err('Category limit reached (' + MAX_CATS + ').');
        let nid = 'cat_' + slugOf(title, 'section'), i = 0;
        while (st.categories.some(c => c.id === nid)) { i++; nid = 'cat_' + slugOf(title, 'section') + '_' + i; }
        st.categories.push({ id: nid, title });
      }
      ov.classList.remove('active');
      markDirty(); render();
    });
    ov.classList.add('active');
    setTimeout(() => { nameEl.focus(); nameEl.select(); }, 30);
  }

  async function deleteCategory(id) {
    const cat = st.categories.find(c => c.id === id);
    if (!cat) return;
    const n = st.custom.filter(f => f.category === id).length;
    const ok = await window.ssConfirm(
      n ? 'Delete the category "' + cat.title + '"? Its ' + n + ' field(s) will move to "Other".'
        : 'Delete the empty category "' + cat.title + '"?',
      { title: 'Delete Category', confirmLabel: 'Delete' });
    if (!ok) return;
    st.custom.forEach(f => { if (f.category === id) f.category = 'Other'; });
    st.categories = st.categories.filter(c => c.id !== id);
    markDirty(); render();
  }

  // ── Add / Edit field dialog ───────────────────────────────────────────
  // `draft` keeps every type-specific value typed so far, so switching the type
  // back and forth does not lose what was entered.
  let draft = {};

  function captureExtra() {
    const g = id => document.getElementById(id);
    if (g('adm-ed-opts'))    draft.options   = g('adm-ed-opts').value.split(/\r?\n/);
    if (g('adm-ed-maxlen'))  draft.maxLength = g('adm-ed-maxlen').value;
    if (g('adm-ed-min'))     draft.min = g('adm-ed-min').value;
    if (g('adm-ed-max'))     draft.max = g('adm-ed-max').value;
    if (g('adm-ed-nofut'))   draft.noFuture  = g('adm-ed-nofut').checked;
  }

  function renderExtra(type) {
    const host = document.getElementById('adm-ed-extra');
    if (!host) return;
    const v = x => (x == null ? '' : esc(x));
    let html = '';
    if (type === 'dropdown') {
      html = `
        <label class="adm-ed-lbl" for="adm-ed-opts">Dropdown options</label>
        <textarea id="adm-ed-opts" class="adm-ed-input" rows="5" placeholder="One option per line&#10;e.g.&#10;Male&#10;Female&#10;Other">${esc(Array.isArray(draft.options) ? draft.options.join('\n') : '')}</textarea>
        <div class="adm-ed-hint" id="adm-ed-opts-count"></div>`;
    } else if (type === 'string' || type === 'text') {
      html = `
        <label class="adm-ed-lbl" for="adm-ed-maxlen">Maximum length (optional)</label>
        <input type="number" id="adm-ed-maxlen" class="adm-ed-input" min="1" max="5000" step="1" placeholder="No limit" value="${v(draft.maxLength)}">`;
    } else if (type === 'number' || type === 'decimal') {
      const step = type === 'number' ? '1' : 'any';
      html = `
        <div class="adm-ed-row2">
          <div><label class="adm-ed-lbl" for="adm-ed-min">Minimum (optional)</label>
            <input type="number" id="adm-ed-min" class="adm-ed-input" step="${step}" placeholder="None" value="${v(draft.min)}"></div>
          <div><label class="adm-ed-lbl" for="adm-ed-max">Maximum (optional)</label>
            <input type="number" id="adm-ed-max" class="adm-ed-input" step="${step}" placeholder="None" value="${v(draft.max)}"></div>
        </div>`;
    } else if (type === 'date') {
      html = `<label class="adm-ed-check"><input type="checkbox" id="adm-ed-nofut" ${draft.noFuture ? 'checked' : ''}> <span>Do not allow future dates</span></label>`;
    } else {
      const msg = { char: 'Accepts a single letter or character.', boolean: 'Shown as a Yes / No choice.',
        email: 'Checked as an email address.', phone: 'Checked as a phone number.' }[type] || 'No extra settings for this type.';
      html = `<div class="adm-ed-hint"><i class="fas fa-circle-info"></i> ${esc(msg)}</div>`;
    }
    host.innerHTML = html;
    const ta = document.getElementById('adm-ed-opts');
    if (ta) {
      const upd = () => {
        const n = cleanCfg('dropdown', { options: ta.value.split(/\r?\n/) }).options.length;
        document.getElementById('adm-ed-opts-count').textContent =
          n + ' option' + (n === 1 ? '' : 's') + ' · one per line, at least 2, up to ' + MAX_OPTIONS;
      };
      ta.addEventListener('input', upd); upd();
    }
  }

  /** key = null → add a custom field; otherwise edit that field. */
  function openFieldDialog(key) {
    const isAdd = !key;
    const c = isAdd ? null : fields().find(x => x.key === key);
    if (!isAdd && !c) return;
    if (isAdd && st.custom.length >= MAX_CUSTOM) { toast('Limit reached', 'You can add up to ' + MAX_CUSTOM + ' custom fields.', 'warning'); return; }
    const isCustom = isAdd || c.custom;

    const ov = ensureSub('adm-ed-field-dlg', `
      <div class="adm-ed-box adm-ed-small" role="dialog" aria-modal="true">
        <h3 data-r="title"></h3>
        <p class="adm-ed-sub" data-r="sub"></p>
        <label class="adm-ed-lbl" for="adm-ed-label">Field name</label>
        <input type="text" id="adm-ed-label" class="adm-ed-input" maxlength="60" autocomplete="off">
        <div data-r="catwrap">
          <label class="adm-ed-lbl" for="adm-ed-cat">Category</label>
          <select id="adm-ed-cat" class="adm-ed-input"></select>
        </div>
        <label class="adm-ed-lbl" for="adm-ed-type" data-r="typelbl">Data type</label>
        <select id="adm-ed-type" class="adm-ed-input">
          ${FIELD_TYPES.map(t => `<option value="${t.value}">${esc(t.label)}</option>`).join('')}
        </select>
        <div id="adm-ed-extra"></div>
        <div data-r="reqwrap">
          <label class="adm-ed-lbl" for="adm-ed-req">Requirement</label>
          <select id="adm-ed-req" class="adm-ed-input">
            <option value="optional">Optional</option>
            <option value="mandatory">Mandatory</option>
          </select>
        </div>
        <div class="adm-ed-err" data-r="err"></div>
        <div class="adm-ed-dlg-acts">
          <button type="button" class="adm-ed-btn" data-r="reset">Reset</button>
          <button type="button" class="adm-ed-btn" data-r="cancel">Cancel</button>
          <button type="button" class="adm-ed-btn primary" data-r="apply"><i class="fas fa-check"></i> <span></span></button>
        </div>
      </div>`);
    const q = s => ov.querySelector('[data-r="' + s + '"]');
    const labelEl = ov.querySelector('#adm-ed-label');
    const catEl = ov.querySelector('#adm-ed-cat');
    const typeEl = ov.querySelector('#adm-ed-type');
    const reqEl = ov.querySelector('#adm-ed-req');
    const errEl = q('err');

    // The type <select> keeps one listener for the lifetime of the dialog.
    if (!typeEl.dataset.bound) {
      typeEl.dataset.bound = '1';
      typeEl.addEventListener('change', () => { captureExtra(); renderExtra(typeEl.value); });
    }

    q('title').textContent = isAdd ? 'Add Field' : 'Edit Field';
    q('sub').textContent = isAdd ? 'Create a new field for the admission form.'
      : (c.custom ? 'Custom field' : 'Original: ' + c.defaultLabel + ' · ' + typeInfo(c.defaultType).label);
    q('catwrap').style.display = isCustom ? '' : 'none';
    q('reqwrap').style.display = isCustom ? '' : 'none';
    labelEl.value = isAdd ? '' : c.label;
    catEl.innerHTML = categories().map(x => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('');
    catEl.value = isAdd ? 'Personal Information' : c.category;
    typeEl.value = isAdd ? 'string' : c.type;
    reqEl.value = (!isAdd && c.required) ? 'mandatory' : 'optional';
    errEl.textContent = '';
    draft = isAdd ? {} : Object.assign({}, c.config);
    renderExtra(typeEl.value);

    // Built-ins with special behaviour keep their type: only the name can change.
    const typeLocked = !isCustom && !TYPE_EDITABLE.includes(key);
    q('typelbl').style.display = typeLocked ? 'none' : '';
    typeEl.style.display = typeLocked ? 'none' : '';
    document.getElementById('adm-ed-extra').style.display = typeLocked ? 'none' : '';
    if (typeLocked) {
      typeEl.value = c.defaultType;
      q('sub').textContent += ' · This field has built-in behaviour, so only its name can be changed.';
    }

    const apply = q('apply'), reset = q('reset'), cancel = q('cancel');
    const apply2 = apply.cloneNode(true); apply.replaceWith(apply2);
    const reset2 = reset.cloneNode(true); reset.replaceWith(reset2);
    const cancel2 = cancel.cloneNode(true); cancel.replaceWith(cancel2);
    apply2.querySelector('span').textContent = isAdd ? 'Add Field' : 'Apply';
    reset2.style.display = (!isAdd && !c.custom) ? '' : 'none';
    cancel2.addEventListener('click', () => ov.classList.remove('active'));
    labelEl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); apply2.click(); } };

    apply2.addEventListener('click', () => {
      const err = msg => { errEl.textContent = msg; };
      const label = cleanText(labelEl.value, 60);
      if (!label) return err('Field name cannot be empty.');
      const dup = fields().find(x => x.key !== key && x.label.toLowerCase() === label.toLowerCase());
      if (dup) return err('"' + dup.label + '" is already used by another field.');

      captureExtra();
      if (typeLocked) { typeEl.value = c.defaultType; draft = {}; }
      const config = cleanCfg(typeEl.value, draft);
      if (typeEl.value === 'dropdown' && config.options.length < 2) return err('A dropdown needs at least 2 different options (one per line).');
      if (config.min != null && config.max != null && config.min > config.max) return err('Minimum cannot be greater than maximum.');

      if (isCustom) {
        const data = { label, category: catEl.value, type: typeEl.value, required: reqEl.value === 'mandatory', config };
        if (isAdd) st.custom.push(Object.assign({ key: 'custom_' + slugOf(label, 'field') + '_' + uniq() }, data));
        else { const f = st.custom.find(x => x.key === key); if (f) Object.assign(f, data); }
      } else {
        const entry = {
          label: label !== c.defaultLabel ? label : '',
          type:  typeEl.value !== c.defaultType ? typeEl.value : '',
          config,
        };
        if (entry.label || entry.type || Object.keys(config).length) st.overrides[key] = entry; else delete st.overrides[key];
      }
      ov.classList.remove('active');
      markDirty(); render();
    });
    reset2.addEventListener('click', () => {
      delete st.overrides[key];
      ov.classList.remove('active');
      markDirty(); render();
    });

    ov.classList.add('active');
    setTimeout(() => { labelEl.focus(); labelEl.select(); }, 30);
  }

  // ── Save ──────────────────────────────────────────────────────────────
  function buildPayload() {
    const feeModes = {};
    FEE_FIELDS.forEach(f => { if (st.feeModes[f.key] === 'manual') feeModes[f.key] = 'manual'; });   // 'auto' is the default
    const blob = JSON.stringify({
      v: 1,
      overrides: Object.fromEntries(Object.entries(st.overrides).filter(([k, o]) => o && (o.label || o.type || Object.keys(o.config || {}).length))),
      custom: st.custom,
      deleted: st.deleted,
      categories: st.categories,
      feeModes,
      siblingMatch: effectiveSiblingMatch(),
    });
    // Keys of built-in fields switched to "optional". Deleted fields keep their old switch.
    const optional = Array.from(st.optional).filter(k => BUILTIN_KEYS.includes(k)).join(',');
    return { config: blob, optionalFields: optional };
  }

  async function putJson(url, body) {
    return fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  async function save() {
    if (!st || saving) return;
    const sid = H().schoolId();
    if (!sid) { toast('Cannot save', 'No logged-in school found — please log in again.', 'danger'); return; }
    const btn = document.getElementById('adm-ed-save');
    saving = true; btn.disabled = true;
    btn.querySelector('span').textContent = 'Saving…';
    try {
      const payload = buildPayload();
      const base = H().apiBase() + '/' + encodeURIComponent(sid);
      let res = await putJson(base + '/admission-fields', payload);
      if (res.status === 404 || res.status === 405) {
        // An older backend without the dedicated route: save the whole settings row instead.
        const row = Object.assign({}, H().getRow());
        delete row.id; delete row.schoolId; delete row.teacherPasswordHash;
        row.admissionFieldConfig = payload.config;
        row.admissionOptionalFields = payload.optionalFields;
        res = await putJson(base, row);
      }
      if (!res.ok) {
        let msg = '';
        try { const j = await res.json(); msg = (j && (j.error || j.message)) || ''; } catch (e) { /* ignore */ }
        throw new Error(msg || ('The server answered ' + res.status + '.'));
      }
      let saved = null;
      try { saved = await res.json(); } catch (e) { saved = null; }
      // Keep the page's copy of the settings in step, then redraw the form from it.
      const merged = Object.assign({}, H().getRow(), saved && typeof saved === 'object' ? saved : {},
        { admissionFieldConfig: payload.config, admissionOptionalFields: payload.optionalFields });
      H().setRow(merged);
      dirty = false;
      closeMain();
      toast('Admission form updated', 'Your changes are now live on the admission form.', 'success');
    } catch (err) {
      console.error('[AdmissionFormEditor] save failed:', err);
      toast('Could not save', String((err && err.message) || err), 'danger');
    } finally {
      saving = false; btn.disabled = false;
      const span = btn.querySelector('span'); if (span) span.textContent = 'Save Changes';
    }
  }

  // ── Public entry point (the button at the top of the admission form) ──
  window.openAdmissionFormEditor = function () {
    if (!H()) { toast('Not ready', 'The admission form is still loading. Try again in a moment.', 'warning'); return; }
    ensureStyles();
    const ov = ensureMain();
    st = readState();
    dirty = false;
    render();
    ov.classList.add('active');
  };

  ensureStyles();   // so the button's top bar is styled as soon as the page loads
})();
