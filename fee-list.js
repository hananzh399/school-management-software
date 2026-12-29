/* ============================================================================
   PENDING FEES LIST — printable monthly list (Fees & Finance > Student Fees)
   ----------------------------------------------------------------------------
   "Print Fees List" prints every active student who still owes money for the
   active fee month: the whole school, one class, or one section. Students with
   nothing pending are left out.

   Columns = the fee fields of the admission form (Manage Students > Edit
   Admission Form > Fees & Payments: renamed labels are used, removed fields are
   dropped, the school's own custom fields are added) + Arrears + Net Payable.

   The list opens as A4 pages first: Edit (title, paper, column names, which fees
   share the "Other Fees" column), Print, Download PDF, WhatsApp / Share. The same
   pages are printed and put in the PDF, so all of them look the same.

   No fee data is ever changed here; only the list's look is remembered, per school
   on this device. Every total comes from the functions
   the Student Fees table uses (getFeeRowFinance / computeFeeBreakdown), so the
   list always agrees with the screen. Loaded after manage-finance.js.
   ============================================================================ */
(function () {
    'use strict';

    const FEE_CATEGORY = 'Fees & Payments';
    const PREVIOUS_DUES = 'Previous Dues';       // an old balance no voucher explains
    const num = v => Number(v) || 0;
    const money = v => Math.round(num(v)).toLocaleString('en-US');
    const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
    const idOf = s => String(s.regNo || s.id || '');

    /* ── Admission-form fee fields ─────────────────────────────────────────── */

    function feeFieldSetup() {
        let cfg = (_latefeeConfigCache || {}).admissionFieldConfig;
        if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
        cfg = cfg && typeof cfg === 'object' ? cfg : {};
        const deleted = new Set(Array.isArray(cfg.deleted) ? cfg.deleted : []);
        const renamed = key => {
            const o = cfg.overrides && cfg.overrides[key];
            return o && typeof o.label === 'string' ? o.label.trim().slice(0, 60) : '';
        };
        const defs = getVoucherCustomFieldDefs();
        const inFees = new Set((Array.isArray(cfg.custom) ? cfg.custom : [])
            .filter(f => f && f.category === FEE_CATEGORY).map(f => f.key));
        const custom = Object.entries(defs)
            .map(([key, def]) => ({ key, label: def.label, type: def.type, billed: isVoucherFeeField(def), inFees: inFees.has(key) }))
            .filter(f => f.inFees || f.billed);
        return { deleted, renamed, custom };
    }

    /** "Transport Fee" -> "Transport", for the [types] under an amount. */
    function shortType(label) {
        const t = String(label || '').trim();
        return t.replace(/\s*\b(fees?|charges?)$/i, '').trim() || t;
    }

    /* ── What the arrears are made of ──────────────────────────────────────────
       The ledger keeps arrears as one amount. The types are worked out from the
       student's earlier vouchers. A payment is counted the way the rest of
       Finance counts it (_splitFeeAndArrears): the month's own charges first, in
       voucher order, then the older balance, oldest first. */

    function voucherCharges(record, student, tuitionType) {
        const snap = record.snapshot || {};
        const own = Math.max(0, num(snap.voucherTotal) - num(snap.arrears));
        let parts;
        if (Array.isArray(snap.editedRows) && snap.editedRows.length) {
            parts = snap.editedRows.map(r => ({ type: editedRowType(r.description, tuitionType), amt: num(r.amount) - num(r.discount) }));
        } else {
            parts = [
                { type: tuitionType, amt: num(snap.tuitionFee) },
                { type: 'Transport', amt: num(snap.transportFee) },
                { type: 'Other', amt: num(snap.otherFee) },
                ...(snap.customCharges || []).map(c => ({ type: shortType(c.label), amt: num(c.amount) }))
            ];
            // The snapshot holds one discount total: the transport part goes to transport.
            const transportCut = Math.min(num(student.transportDiscount), num(snap.totalDiscounts), parts[1].amt);
            parts[1].amt -= transportCut;
            parts[0].amt -= num(snap.totalDiscounts) - transportCut;
        }
        parts.push({ type: 'Fine', amt: num(snap.fineAmount) });
        // A discount larger than its own fee is taken off the other lines.
        let over = parts.reduce((t, p) => t + Math.min(0, p.amt), 0);
        parts = parts.filter(p => p.amt > 0);
        parts.forEach(p => { const cut = Math.min(p.amt, -over); p.amt -= cut; over += cut; });
        // Make the lines add up to what the voucher really charged.
        const diff = own - parts.reduce((t, p) => t + p.amt, 0);
        if (diff >= 0.5) parts.push({ type: 'Other', amt: diff });
        else if (diff < 0) takeOff(parts, -diff);
        return parts.filter(p => p.amt >= 0.5);
    }

    function takeOff(parts, amount) {
        for (const p of parts) {
            if (amount <= 0) break;
            const cut = Math.min(p.amt, amount);
            p.amt -= cut;
            amount -= cut;
        }
    }

    /** `open` = { older: [parts], month: [parts] }. Brings it to `balance`, what was really still owed. */
    function settleTo(open, balance) {
        const all = open.month.concat(open.older);
        const total = all.reduce((t, p) => t + p.amt, 0);
        if (total > balance) takeOff(all, total - balance);
        const left = open.older.concat(open.month).filter(p => p.amt >= 0.5);
        if (balance - total >= 0.5) left.unshift({ type: PREVIOUS_DUES, amt: balance - total });
        return left;
    }

    function arrearsTypes(student, arrears, records, tuitionType) {
        if (arrears < 0.5) return [];
        let open = { older: [], month: [] };
        records.forEach(r => {
            open = {
                older: settleTo(open, num(r.snapshot && r.snapshot.arrears)),
                month: voucherCharges(r, student, tuitionType)
            };
        });
        return uniqueTypes(settleTo(open, arrears).map(p => p.type));
    }

    function uniqueTypes(list) {
        const seen = new Set();
        return list.filter(t => { const k = t.toLowerCase(); return !seen.has(k) && seen.add(k); });
    }

    function editedRowType(description, tuitionType) {
        if (/^(tuition|monthly)\b/i.test(String(description || '').trim())) return tuitionType;
        if (/^transport/i.test(String(description || '').trim())) return 'Transport';
        return shortType(description) || 'Other';
    }

    /* ── One student's row (null when nothing is pending) ──────────────────── */

    async function buildRow(student, ctx) {
        const id = idOf(student);
        const fin = await getFeeRowFinance(student, ctx.monthKey, true);
        const f = computeFeeBreakdown(student);
        const mine = r => String(r.studentId) === id && (!r.studentName || r.studentName === student.fullName);

        // Unpaid records of the separate Custom Fee page: this month's in their own column, older ones in arrears.
        const feeNow = [], feeOld = [];
        if (ctx.includeCustomFees) {
            (ctx.customFeesById.get(id) || []).forEach(({ fee, rec }) => {
                if (!rec.paid && mine(rec)) (fee.monthKey < ctx.monthKey ? feeOld : feeNow).push(fee);
            });
        }
        const sumFees = list => list.reduce((t, x) => t + num(x.amount), 0);

        const net = num(fin.remainingBalance) + sumFees(feeNow) + sumFees(feeOld);
        if (net < 0.5) return null;

        const row = {
            student, custom: {}, tuition: 0, transport: 0, other: 0, otherTypes: [],
            tuitionDisc: 0, transportDisc: 0, siblingDisc: 0, otherDisc: 0,
            customFee: sumFees(feeNow), customFeeTypes: uniqueTypes(feeNow.map(x => shortType(x.feeName))),
            admission: num(student.admissionFee), paid: num(fin.paidAmount), net
        };
        const tDisc = num(student.tuitionDiscount), trDisc = num(student.transportDiscount), sDisc = num(student.siblingDiscount);

        if (f.isCustom) {                                   // voucher changed with "Edit Voucher"
            f.customRows.forEach(r => {
                const amount = num(r.amount), disc = num(r.discount);
                const type = editedRowType(r.description, ctx.tuitionType);
                const field = ctx.setup.custom.find(c => c.billed && same(c.label, r.description));
                if (type === ctx.tuitionType) row.tuition += amount;
                else if (type === 'Transport') row.transport += amount;
                else if (field) row.custom[field.key] = num(row.custom[field.key]) + amount;
                else { row.other += amount; if (amount) row.otherTypes.push(type); }
                // The editor folds the profile discounts into these two lines.
                if (type === ctx.tuitionType && disc && disc === tDisc + sDisc) { row.tuitionDisc += tDisc; row.siblingDisc += sDisc; }
                else if (type === 'Transport' && disc && disc === trDisc) row.transportDisc += trDisc;
                else row.otherDisc += disc;
            });
            row.otherDisc += num(f.bulkDiscount);
        } else {
            row.tuition = num(f.tuitionFee);
            row.transport = num(f.transportFee);
            row.other = num(f.otherFee);
            row.tuitionDisc = tDisc; row.transportDisc = trDisc; row.siblingDisc = sDisc;
            (f.customCharges || []).forEach(c => {
                if (ctx.setup.custom.some(x => x.key === c.key && x.billed)) row.custom[c.key] = num(row.custom[c.key]) + num(c.amount);
                else { row.other += num(c.amount); row.otherTypes.push(shortType(c.label)); }   // field since removed from the form
            });
        }
        row.otherTypes = uniqueTypes(row.otherTypes);
        row.otherDisc += num(fin.spotDiscount);
        row.fine = num(f.fineAmount) + num(f.monthlyFineTotal) + Math.max(0, num(f.payableNow) - num(f.voucherTotal));
        row.arrears = num(f.arrears) + sumFees(feeOld);
        row.arrearsTypes = uniqueTypes(arrearsTypes(student, num(f.arrears), (ctx.vouchersById.get(id) || []).filter(mine), ctx.tuitionType)
            .concat(feeOld.map(x => shortType(x.feeName))));
        return row;
    }

    /* ── Look of the list (Edit) ───────────────────────────────────────────────
       { title, note, paper: 'landscape'|'portrait', cols: { key: { mode, label } } }
       mode: 'own' column | 'other' (joined into Other Fees / Total Discount) | 'hide' */

    const DEFAULT_TITLE = 'Pending Fees List';
    const lookKey = () => 'softschool_feelist_' + getCurrentSchoolId();
    let _look = null;

    function readLook() {
        let v = null;
        try { v = JSON.parse(localStorage.getItem(lookKey())); } catch (e) { /* nothing saved yet */ }
        v = v && typeof v === 'object' ? v : {};
        return {
            title: typeof v.title === 'string' ? v.title : '',
            note: typeof v.note === 'string' ? v.note : '',
            paper: v.paper === 'portrait' ? 'portrait' : 'landscape',
            cols: v.cols && typeof v.cols === 'object' ? v.cols : {}
        };
    }
    function saveLook() {
        try { localStorage.setItem(lookKey(), JSON.stringify(_look)); } catch (e) { /* the list still works, it is just not remembered */ }
    }

    /* ── Columns ─────────────────────────────────────────────────────────────
       kind: 'person' | 'info' (not part of the sum) | 'fee' | 'discount' | 'fixed' */

    function allColumns(rows, setup) {
        const any = get => rows.some(r => Math.abs(num(get(r))) >= 0.5);
        const cols = [];
        const add = (key, kind, label, get, opt) => cols.push(Object.assign({ key, kind, label, get }, opt));
        const builtIn = (key, kind, fallback, get, opt) => {
            // A field removed from the form disappears, unless money is still being charged under it.
            if (!setup.deleted.has(key) || (kind !== 'info' && any(get))) add(key, kind, setup.renamed(key) || fallback, get, opt);
        };

        add('regNo', 'person', 'Student ID', r => idOf(r.student), { cls: 'fl-id' });
        add('fullName', 'person', 'Student Name', r => r.student.fullName, { cls: 'fl-name', always: true });
        add('guardianName', 'person', 'Guardian Name', r => r.student.guardianName);
        add('phone', 'person', 'Contact No.', r => r.student.phone1 || r.student.phone2, { cls: 'fl-phone' });

        builtIn('standardFee', 'fee', 'Tuition Fee', r => r.tuition);
        builtIn('transportFee', 'fee', 'Transport Fee', r => r.transport);
        builtIn('admissionFee', 'info', 'Admission Fee', r => r.admission, { money: true });
        setup.custom.forEach(c => {
            if (c.billed) { if (c.inFees || any(r => r.custom[c.key])) add(c.key, 'fee', c.label, r => r.custom[c.key]); }
            else add(c.key, 'info', c.label, r => _voucherFieldValue(r.student, c.key), { money: c.type === 'number' || c.type === 'decimal' });
        });
        if (any(r => r.customFee)) add('customFee', 'fee', 'Custom Fee', r => r.customFee, { types: r => r.customFeeTypes });
        if (any(r => r.fine)) add('fine', 'fee', 'Fine', r => r.fine);
        add('other', 'fixed', 'Other Fees', r => r.other, { types: r => r.otherTypes });
        builtIn('tuitionDiscount', 'discount', 'Tuition Discount', r => r.tuitionDisc);
        builtIn('transportDiscount', 'discount', 'Transport Discount', r => r.transportDisc);
        builtIn('siblingDiscount', 'discount', 'Sibling Discount', r => r.siblingDisc);
        if (any(r => r.otherDisc)) add('otherDiscount', 'discount', 'Other Discount', r => r.otherDisc);
        add('discount', 'fixed', 'Total Discount', () => 0, { minus: true });
        add('arrears', 'fixed', setup.renamed('arrears') || 'Arrears', r => r.arrears, { types: r => r.arrearsTypes });
        add('paid', 'fixed', 'Paid', r => r.paid, { minus: true });
        add('net', 'fixed', 'Net Payable', r => r.net, { cls: 'fl-net' });
        return cols;
    }

    function modeOf(col) {
        const m = (_look.cols[col.key] || {}).mode;
        if (col.kind === 'fee' || col.kind === 'discount') return m === 'other' ? 'other' : 'own';
        return m === 'hide' && !col.always && col.kind !== 'fixed' ? 'hide' : 'own';
    }
    const labelOf = col => String((_look.cols[col.key] || {}).label || '').trim() || col.label;

    /** The columns to print, with the fees marked "Other" joined into one. */
    function buildColumns(rows, setup) {
        const all = allColumns(rows, setup);
        const joinedFees = all.filter(c => c.kind === 'fee' && modeOf(c) === 'other');
        const joinedDisc = all.filter(c => c.kind === 'discount' && modeOf(c) === 'other');
        const any = get => rows.some(r => Math.abs(num(get(r))) >= 0.5);
        return all.map(c => {
            const col = Object.assign({}, c, { label: labelOf(c) });
            if (c.kind === 'discount') col.minus = true;
            if (c.key === 'other') {
                // What is inside: "[Books 800, Exam 600]"; one fee alone needs no amount beside it.
                const parts = r => [
                    ...joinedFees.filter(j => num(j.get(r)) >= 0.5).map(j => ({
                        name: j.types && j.types(r).length ? j.types(r).join(' + ') : shortType(labelOf(j)), amt: num(j.get(r))
                    })),
                    ...(r.other >= 0.5 ? [{ name: r.otherTypes.join(' + ') || 'Other', amt: r.other }] : [])
                ];
                col.get = r => r.other + joinedFees.reduce((t, j) => t + num(j.get(r)), 0);
                col.types = r => { const p = parts(r); return p.length > 1 ? p.map(x => `${x.name} ${money(x.amt)}`) : p.map(x => x.name); };
                return joinedFees.length || any(c.get) ? col : null;
            }
            if (c.key === 'discount') {
                col.get = r => joinedDisc.reduce((t, j) => t + num(j.get(r)), 0);
                return joinedDisc.length ? col : null;
            }
            if (c.key === 'paid' && !any(c.get)) return null;
            return modeOf(c) === 'own' ? col : null;
        }).filter(Boolean);
    }

    /* ── Rows of the table ─────────────────────────────────────────────────── */

    function groupName(s) {
        const cls = String(s.studentClass || '').trim() || 'No class';
        const sec = String(s.section || '').trim();
        return sec ? `${cls} — Section ${sec}` : cls;
    }

    function sortRows(rows) {
        const text = (a, b) => String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
        const rank = new Map(getAllClassNames().map((n, i) => [n, i]));
        const classRank = s => { const n = rank.get(String(s.studentClass || '').trim()); return n === undefined ? 1e6 : n; };
        const { key } = getVoucherSortSettings();           // same order as the vouchers; by name when none is chosen
        return rows.slice().sort((x, y) => {
            const a = x.student, b = y.student;
            const byGroup = classRank(a) - classRank(b) || text(a.studentClass, b.studentClass) || text(a.section, b.section);
            if (byGroup) return byGroup;
            const va = key ? _voucherSortValue(a, key) : '', vb = key ? _voucherSortValue(b, key) : '';
            if (!va !== !vb) return va ? -1 : 1;
            return text(va, vb) || text(a.fullName, b.fullName);
        });
    }

    /** Header, column headings and one entry per table row: { html, type, group }. */
    function buildTable(rows, scopeLabel, monthKey, setup) {
        const esc = escapeHtml;
        const cols = buildColumns(rows, setup);
        const people = cols.filter(c => c.kind === 'person').length;
        const isMoney = c => c.kind !== 'person' && (c.kind !== 'info' || c.money);
        const amount = (c, v) => Math.abs(num(v)) < 0.5 ? '–' : (c.minus ? '-' : '') + money(v);
        const cell = (c, r) => {
            const v = c.get(r);
            if (!isMoney(c)) return `<td class="${c.cls || ''}">${esc(v || '–')}</td>`;
            const types = c.types && num(v) >= 0.5 ? c.types(r) : [];
            return `<td class="fl-num ${c.cls || ''}">${amount(c, v)}${types.length ? `<div class="fl-types">[${esc(types.join(', '))}]</div>` : ''}</td>`;
        };
        const sumRow = (label, list, cls) => `<tr class="${cls}"><td colspan="${people + 1}">${esc(label)}</td>${cols.slice(people).map(c =>
            `<td class="fl-num">${isMoney(c) ? amount(c, list.reduce((t, r) => t + num(c.get(r)), 0)) : ''}</td>`).join('')}</tr>`;

        const groups = [];
        sortRows(rows).forEach(r => {
            const name = groupName(r.student), last = groups[groups.length - 1];
            if (last && same(last.name, name)) last.rows.push(r); else groups.push({ name, rows: [r] });
        });
        const lines = [];
        let sr = 0;
        groups.forEach(g => {
            const head = note => `<tr class="fl-group"><td colspan="${cols.length + 1}">${esc(g.name)} <span>(${note})</span></td></tr>`;
            const again = head('continued');
            lines.push({ type: 'group', html: head(`${g.rows.length} student${g.rows.length === 1 ? '' : 's'}`) });
            g.rows.forEach(r => lines.push({ type: 'row', again, html: `<tr><td class="fl-sr">${++sr}</td>${cols.map(c => cell(c, r)).join('')}</tr>` }));
            if (groups.length > 1) lines.push({ type: 'sum', again, html: sumRow('Total — ' + g.name, g.rows, 'fl-subtotal') });
        });
        lines.push({ type: 'sum', html: sumRow('GRAND TOTAL', rows, 'fl-grand') });

        const school = getSchoolIdentity();
        const name = school.logo || school.name !== 'YOUR SCHOOL NAME HERE' ? school.name
            : (document.getElementById('header-school-name') || {}).textContent || '';
        const noted = cols.filter(c => c.kind === 'info' && c.money).map(c => c.label);
        return {
            head: `<div class="fl-head">
                <div class="fl-brand">${school.logo ? `<img class="fl-logo" src="${esc(school.logo)}" alt="">` : ''}<h2>${esc(name.trim())}</h2></div>
                <h3>${esc(_look.title.trim() || DEFAULT_TITLE)} — ${esc(feeMonthDisplayLabel(monthKey, 'en-US'))}</h3>
                <p><b>${esc(scopeLabel)}</b> &nbsp;|&nbsp; Students: <b>${rows.length}</b> &nbsp;|&nbsp; Total Net Payable: <b>Rs. ${money(rows.reduce((t, r) => t + r.net, 0))}</b>
                    &nbsp;|&nbsp; Date: ${esc(new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))}</p>
            </div>`,
            thead: `<thead><tr><th>Sr</th>${cols.map(c => `<th class="${c.cls || ''}">${esc(c.label)}${c.kind === 'info' && c.money ? ' *' : ''}</th>`).join('')}</tr></thead>`,
            lines,
            foot: (noted.length ? `<p class="fl-foot">* ${esc(noted.join(', '))}: shown from the admission record. Not charged on the monthly voucher, so not part of Net Payable.</p>` : '')
                + (_look.note.trim() ? `<p class="fl-foot fl-note">${esc(_look.note.trim())}</p>` : '')
        };
    }

    /* ── A4 pages ──────────────────────────────────────────────────────────────
       The table is laid out once off-screen, then its rows are shared out over
       exact A4 pages, each with the column headings and a page number. */

    const PAGE_PAD_MM = 8, PAGE_FOOT_MM = 6, PAGE_SPARE_MM = 4;      // spare: print text can come out slightly taller
    const pageSize = paper => paper === 'portrait' ? { w: 210, h: 297 } : { w: 297, h: 210 };
    const px = mm => mm * 96 / 25.4;

    function offscreen() {
        const host = document.createElement('div');
        host.className = 'fl-offscreen';
        document.body.appendChild(host);
        return host;
    }

    function layoutPages(t, paper) {
        const size = pageSize(paper);
        const innerW = size.w - 2 * PAGE_PAD_MM;
        const host = offscreen();
        try {
            host.innerHTML = `<div class="fl-page-body" style="width:${innerW}mm"><div>${t.head}</div>
                <table class="fl-table">${t.thead}<tbody>${t.lines.map(l => l.html).join('')}</tbody></table><div class="fl-feet">${t.foot}</div></div>`;
            const body = host.firstElementChild, table = body.querySelector('table');
            const h = el => el.getBoundingClientRect().height;
            const room = px(size.h - 2 * PAGE_PAD_MM - PAGE_FOOT_MM - PAGE_SPARE_MM);
            // The largest text at which every column fits the paper. When large text only makes the names
            // wrap onto more lines (many more pages), a smaller size is used, but not below 7pt.
            const fits = pt => { body.style.fontSize = pt + 'pt'; return table.offsetWidth <= px(innerW) + 1; };
            fits(7);
            const compact = h(table);
            let font = 9;
            while (font > 4.5 && !(fits(font) && (font <= 7 || h(body) <= room || h(table) <= compact * 1.3))) font -= 0.5;
            body.style.fontSize = font + 'pt';

            const widths = Array.from(table.tHead.rows[0].cells).map(c => c.getBoundingClientRect().width);
            const totalW = widths.reduce((a, b) => a + b, 0);
            const colgroup = `<colgroup>${widths.map(w => `<col style="width:${(w / totalW * 100).toFixed(3)}%">`).join('')}</colgroup>`;
            const heights = Array.from(table.tBodies[0].rows).map(h);
            const headH = h(body.children[0]), theadH = h(table.tHead), footH = h(body.querySelector('.fl-feet'));

            const pages = [];
            let used = 0, rows = [];
            const close = () => { pages.push(rows); rows = []; used = 0; };
            const left = () => room - theadH - (pages.length ? 0 : headH) - used;
            t.lines.forEach((line, i) => {
                // A class heading is never left alone at the bottom of a page.
                const need = heights[i] + (line.type === 'group' ? heights[i + 1] : 0) + (i === t.lines.length - 1 ? footH : 0);
                if (rows.length && need > left()) {
                    close();
                    if (line.again) { rows.push(line.again); used += heights[t.lines.findIndex(l => l.type === 'group')]; }
                }
                rows.push(line.html);
                used += heights[i];
            });
            close();
            return pages.map((list, i) => `<div class="fl-page" style="width:${size.w}mm;height:${size.h}mm">
                <div class="fl-page-body" style="font-size:${font}pt">${i ? '' : t.head}
                    <table class="fl-table fl-fixed">${colgroup}${t.thead}<tbody>${list.join('')}</tbody></table>${i === pages.length - 1 ? t.foot : ''}</div>
                <div class="fl-page-no">Page ${i + 1} of ${pages.length}</div>
            </div>`);
        } finally { host.remove(); }
    }

    /* ── Data ──────────────────────────────────────────────────────────────── */

    /** Fresh vouchers and payments. The list goes to parents, so it is never printed from half-loaded data. */
    async function loadFreshData() {
        await Promise.all([
            _studentsCache.length ? null : refreshStudentsCache(),
            refreshLatefeeConfigCache(),
            refreshCustomFeesCache(),
            refreshGeneratedVouchersCache()
        ]);
        await refreshStudentFeeStatusCache();
        const monthKey = getCurrentFeeMonthKey();
        if (!_generatedVouchersLoaded || _studentFeeStatusMonthKey !== monthKey) return false;
        // Students without a voucher yet get their arrears from last month's ledger: it must be here too.
        const latest = new Map();
        getGeneratedVouchers().forEach(r => {
            if (r && r.studentId && r.monthKey < monthKey && !(latest.get(String(r.studentId)) >= r.monthKey)) latest.set(String(r.studentId), r.monthKey);
        });
        return Array.from(new Set(latest.values())).every(mk => _priorMonthLedgerCache[mk]);
    }

    async function buildRows(includeCustomFees) {
        const monthKey = getCurrentFeeMonthKey();
        const setup = feeFieldSetup();
        const group = (map, id, v) => { if (!map.has(id)) map.set(id, []); map.get(id).push(v); };
        const vouchersById = new Map(), customFeesById = new Map();
        getGeneratedVouchers().forEach(r => { if (r && r.studentId && r.monthKey < monthKey) group(vouchersById, String(r.studentId), r); });
        vouchersById.forEach(list => list.sort((a, b) => a.monthKey.localeCompare(b.monthKey)));
        getCustomFees().forEach(fee => (fee.records || []).forEach(rec => group(customFeesById, String(rec.studentId), { fee, rec })));
        const ctx = {
            monthKey, setup, includeCustomFees, vouchersById, customFeesById,
            tuitionType: shortType(setup.renamed('standardFee')) || 'Monthly'
        };
        const rows = [];
        const students = getRealStudents().filter(isStudentBillable);
        for (let i = 0; i < students.length; i++) {
            const row = await buildRow(students[i], ctx);
            if (row) rows.push(row);
            if (i % 50 === 49) await new Promise(r => setTimeout(r, 0));   // keep the page responsive
        }
        return { rows, monthKey, setup };
    }

    /* ── Window: All Classes / class / section ─────────────────────────────── */

    let _list = null, _onlyClass = null, _token = 0;
    const el = id => document.getElementById(id);

    async function openFeeListModal(onlyClass) {
        _onlyClass = onlyClass && getAllClassNames().includes(onlyClass) ? onlyClass : null;
        el('fee-list-modal').style.display = 'flex';
        await refreshFeeList(true);
    }
    function closeFeeListModal() { _token++; el('fee-list-modal').style.display = 'none'; }

    async function refreshFeeList(reload) {
        const token = ++_token, box = el('fl-choices');
        _list = null;
        el('fl-month').textContent = feeMonthDisplayLabel(getCurrentFeeMonthKey(), 'en-US');
        box.innerHTML = '<p class="pv-empty"><i class="fas fa-spinner fa-spin"></i> Checking pending fees…</p>';
        try {
            const ready = !reload || await loadFreshData();
            if (token !== _token) return;
            if (!ready) throw new Error('fee data not loaded');
            const list = await buildRows(el('fl-include-custom').checked);
            if (token !== _token) return;
            _list = list;
            renderChoices();
        } catch (e) {
            console.error('Pending fees list:', e);
            if (token === _token) box.innerHTML = `<p class="pv-empty">Could not load the latest payments, so the list was not made.<br><br>
                <button type="button" class="btn-ghost" onclick="refreshFeeList(true)"><i class="fas fa-redo"></i> Try again</button></p>`;
        }
    }

    function rowsFor(className, section) {
        return _list.rows.filter(({ student: s }) =>
            (!className || same(s.studentClass, className)) && (!section || same(s.section, section)));
    }

    function renderChoices() {
        const esc = escapeHtml, js = escapeForAttr;
        const pending = n => n ? `${n} pending` : 'none pending';
        const all = rowsFor().length;
        const allBtn = _onlyClass ? '' : `
            <button type="button" class="pv-list-item fl-all" ${all ? '' : 'disabled'} onclick="openFeeListPreview()">
                <span><i class="fas fa-school"></i> All Classes <span class="pv-list-item-sub">— class by class, section by section</span></span>
                <span class="pv-list-item-count">${pending(all)}</span>
            </button>`;
        el('fl-choices').innerHTML = allBtn + ((_onlyClass ? [_onlyClass] : getAllClassNames()).map(name => {
            const n = rowsFor(name).length;
            const chips = getClassSections(name).map(sec => {
                const c = rowsFor(name, sec).length;
                return `<button type="button" class="pv-section-chip" ${c ? '' : 'disabled'} onclick="openFeeListPreview('${js(name)}','${js(sec)}')">Section ${esc(sec)} <span>${c}</span></button>`;
            }).join('');
            return `<div class="pv-class-block">
                <button type="button" class="pv-list-item" ${n ? '' : 'disabled'} onclick="openFeeListPreview('${js(name)}')">
                    <span><i class="fas fa-layer-group"></i> ${esc(name)} <span class="pv-list-item-sub">— whole class</span></span>
                    <span class="pv-list-item-count">${pending(n)}</span>
                </button>${chips ? `<div class="pv-section-row">${chips}</div>` : ''}
            </div>`;
        }).join('') || '<p class="pv-empty">No classes configured yet.</p>');
    }

    /* ── Preview: Edit / Print / PDF / Share ───────────────────────────────── */

    let _view = null;        // { rows, label, pages, pdf }
    let _busy = false;

    function openFeeListPreview(className, section) {
        if (!_list) return;
        const rows = rowsFor(className, section);
        if (!rows.length) { showFinanceToast('No pending fees here — nothing to print.', 'info'); return; }
        _look = readLook();
        _view = { rows, label: !className ? 'All Classes' : section ? `${className} — Section ${section}` : className };
        el('fl-preview').style.display = 'flex';
        el('fl-edit-panel').style.display = 'none';
        el('fl-edit-btn').classList.remove('active');
        drawPages();
    }
    function closeFeeListPreview() { _view = null; el('fl-preview').style.display = 'none'; el('fl-pages').innerHTML = ''; }

    function drawPages() {
        if (!_view) return;
        _view.pages = layoutPages(buildTable(_view.rows, _view.label, _list.monthKey, _list.setup), _look.paper);
        _view.pdf = null;
        el('fl-pages').innerHTML = _view.pages.map(p => `<div class="fl-paper">${p}</div>`).join('');
        el('fl-preview-title').textContent = `${_view.label} · ${_view.pages.length} page${_view.pages.length === 1 ? '' : 's'} (A4)`;
        fitPages();
    }

    /** Shrinks the pages to the width of the window. Print and PDF use the full-size pages. */
    function fitPages() {
        if (!_view) return;
        const { w, h } = pageSize(_look.paper);
        const scale = Math.min(1, (el('fl-pages').clientWidth - 24) / px(w));
        el('fl-pages').querySelectorAll('.fl-paper').forEach(p => {
            p.style.width = px(w) * scale + 'px';
            p.style.height = px(h) * scale + 'px';
            p.firstElementChild.style.transform = `scale(${scale})`;
        });
    }
    window.addEventListener('resize', fitPages);

    function toggleFeeListEdit() {
        const panel = el('fl-edit-panel'), open = panel.style.display === 'none';
        panel.style.display = open ? 'block' : 'none';
        el('fl-edit-btn').classList.toggle('active', open);
        if (open) renderEditor();
        fitPages();
    }

    function renderEditor() {
        const esc = escapeHtml;
        const choices = {
            fee: [['own', 'Separate column'], ['other', 'In “Other Fees”']],
            discount: [['own', 'Separate column'], ['other', 'In “Total Discount”']],
            info: [['own', 'Show'], ['hide', 'Hide']], person: [['own', 'Show'], ['hide', 'Hide']]
        };
        const line = c => {
            const pick = !c.always && choices[c.kind];
            return `<div class="fl-edit-row"><input type="text" maxlength="40" data-label="${esc(c.key)}" value="${esc(labelOf(c))}" placeholder="${esc(c.label)}" aria-label="Name of ${esc(c.label)}">
                ${pick ? `<select data-mode="${esc(c.key)}" aria-label="${esc(c.label)}">${pick.map(([v, t]) => `<option value="${v}"${modeOf(c) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>` : '<span>Always shown</span>'}</div>`;
        };
        const cols = allColumns(_view.rows, _list.setup);
        const block = (title, kinds, hint) => {
            const list = cols.filter(c => kinds.includes(c.kind));
            return list.length ? `<h4>${title}</h4>${hint ? `<p>${hint}</p>` : ''}${list.map(line).join('')}` : '';
        };
        el('fl-edit-panel').innerHTML = `
            <label>List title<input type="text" id="fl-look-title" maxlength="80" value="${esc(_look.title)}" placeholder="${DEFAULT_TITLE}"></label>
            <label>Paper<select id="fl-look-paper"><option value="landscape">A4 — wide (landscape)</option><option value="portrait"${_look.paper === 'portrait' ? ' selected' : ''}>A4 — tall (portrait)</option></select></label>
            <label>Note under the list<input type="text" id="fl-look-note" maxlength="200" value="${esc(_look.note)}" placeholder="e.g. Please pay before the 10th"></label>
            ${block('Fees', ['fee'], 'Choose which fees get their own column. The rest are added together in “Other Fees”.')}
            <button type="button" class="btn-ghost" data-all-other>Put every fee except the first in “Other Fees”</button>
            ${block('Discounts', ['discount'])}
            ${block('Student details', ['person', 'info'])}
            ${block('Totals', ['fixed'])}
            <button type="button" class="btn-ghost" data-reset><i class="fas fa-undo"></i> Back to standard list</button>
            <p>Changes are saved on this device. Fee amounts cannot be changed here.</p>`;
    }

    let _editTimer = null;
    function onEdit(e) {
        const t = e.target, set = (key, part, v) => { _look.cols[key] = Object.assign({}, _look.cols[key], { [part]: v }); };
        if (t.dataset.label) {
            const col = allColumns(_view.rows, _list.setup).find(c => c.key === t.dataset.label);
            set(t.dataset.label, 'label', col && t.value.trim() === col.label ? '' : t.value);     // unchanged = keep following the form's name
        }
        else if (t.dataset.mode) set(t.dataset.mode, 'mode', t.value);
        else if (t.id === 'fl-look-title') _look.title = t.value;
        else if (t.id === 'fl-look-note') _look.note = t.value;
        else if (t.id === 'fl-look-paper') _look.paper = t.value;
        else return;
        saveLook();
        clearTimeout(_editTimer);
        _editTimer = setTimeout(drawPages, 250);
    }
    function onEditClick(e) {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-reset')) _look = { title: '', note: '', paper: 'landscape', cols: {} };
        else if (b.hasAttribute('data-all-other')) allColumns(_view.rows, _list.setup).filter(c => c.kind === 'fee').slice(1)
            .forEach(c => { _look.cols[c.key] = Object.assign({}, _look.cols[c.key], { mode: 'other' }); });
        else return;
        saveLook();
        renderEditor();
        drawPages();
    }

    /** Edits typed a moment ago are drawn before anything is printed or sent. */
    function flushEdits() { clearTimeout(_editTimer); drawPages(); }

    function printFeeList() {
        if (!_view || _busy) return;
        flushEdits();
        el('voucher-print-area').innerHTML = `<div class="fl-print">${_view.pages.join('')}</div>`;
        // Same <style> the vouchers use, so the next voucher print sets its own page again.
        let page = el('pv-dynamic-page-style');
        if (!page) {
            page = document.createElement('style');
            page.id = 'pv-dynamic-page-style';
            document.head.appendChild(page);
        }
        page.textContent = `@media print { @page { size: A4 ${_look.paper} !important; margin: 0 !important; } }`;
        setTimeout(() => window.print(), 200);
    }

    /* ── PDF ───────────────────────────────────────────────────────────────── */

    function loadScript(src, ready) {
        if (ready()) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => ready() ? resolve() : reject(new Error('not loaded: ' + src));
            s.onerror = () => { s.remove(); reject(new Error('not loaded: ' + src)); };
            document.head.appendChild(s);
        });
    }

    async function makePdf(progress) {
        await Promise.all([
            loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => typeof html2canvas !== 'undefined'),
            loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', () => !!(window.jspdf && window.jspdf.jsPDF))
        ]);
        const { w, h } = pageSize(_look.paper), pages = _view.pages;
        const doc = new window.jspdf.jsPDF({ orientation: _look.paper, unit: 'mm', format: 'a4', compress: true });
        const host = offscreen();
        try {
            for (let i = 0; i < pages.length; i++) {
                progress(i + 1, pages.length);
                host.innerHTML = pages[i];
                const node = host.firstElementChild;
                const canvas = await html2canvas(node, {
                    scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 8000,
                    // Copy only this page, not the whole screen, for every page of the PDF.
                    ignoreElements: n => document.body.contains(n) && !(n === node || node.contains(n) || n.contains(node))
                });
                if (i) doc.addPage('a4', _look.paper);
                doc.addImage(canvas.toDataURL('image/jpeg', 0.82), 'JPEG', 0, 0, w, h, undefined, 'FAST');
                await new Promise(r => setTimeout(r, 0));
            }
        } finally { host.remove(); }
        return doc.output('blob');
    }

    /** how: 'download' | 'whatsapp' | 'share' */
    async function sendFeeList(how) {
        if (!_view || _busy) return;
        flushEdits();
        const view = _view, status = el('fl-status');
        const buttons = Array.from(document.querySelectorAll('.fl-actions button'));
        const name = `Pending-Fees-${view.label}-${feeMonthDisplayLabel(_list.monthKey, 'en-US')}`.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') + '.pdf';
        _busy = true;
        buttons.forEach(b => { b.disabled = true; });
        try {
            if (!view.pdf) view.pdf = await makePdf((n, all) => { status.textContent = `Making PDF… page ${n} of ${all}`; });
            status.textContent = '';
            if (_view !== view) return;                        // closed meanwhile
            const file = new Blob([view.pdf], { type: 'application/pdf' });
            if (how === 'download') {
                const url = URL.createObjectURL(file), a = document.createElement('a');
                a.href = url; a.download = name;
                document.body.appendChild(a);
                a.click();                                     // in the Android app share-image.js opens "Save or share"
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 60000);
                showFinanceToast('PDF is ready: ' + name, 'success');
                return;
            }
            const title = `${_look.title.trim() || DEFAULT_TITLE} — ${view.label}`;
            const r = await window.SoftSchoolShare.shareBlob(file, name, { title, text: title, whatsapp: how === 'whatsapp' });
            if (r === 'shared') showFinanceToast('Fees list shared.', 'success');
            else if (r === 'saved') showFinanceToast('This browser cannot send files by itself. The PDF was downloaded: attach it in WhatsApp or email.', 'info');
        } catch (e) {
            console.error('Fees list PDF:', e);
            showFinanceToast('Could not make the PDF. Check the internet connection and try again.', 'error');
        } finally {
            _busy = false;
            status.textContent = '';
            buttons.forEach(b => { b.disabled = false; });
        }
    }

    el('fl-edit-panel').addEventListener('input', onEdit);
    el('fl-edit-panel').addEventListener('click', onEditClick);

    Object.assign(window, {
        openFeeListModal, closeFeeListModal, refreshFeeList,
        openFeeListPreview, closeFeeListPreview, toggleFeeListEdit, printFeeList, sendFeeList
    });
})();
