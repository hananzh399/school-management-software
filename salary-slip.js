/* ============================================================================
   SALARY SLIP — Fees & Finance > Manage Salaries
   ----------------------------------------------------------------------------
   Opens after a salary is paid, and any time from the "Slip" button on a staff
   row. Prints on A4 or a thermal roll (80 / 58 mm), or sends a picture of the
   slip to WhatsApp and other apps.

   The look of the slip is in slip-templates.js / slips.css; the paper is chosen in
   Settings > Fees & Finance > Receipt Printing.

   Every amount comes from the saved SALARY record (the one the server worked
   out when the salary was paid), never from today's staff profile, so an old
   slip always shows what was really paid. Loaded after manage-finance.js.
   ============================================================================ */
(function () {
    'use strict';

    const el = id => document.getElementById(id);
    const esc = v => escapeHtml(v);
    const num = v => Number(v) || 0;
    const rs = v => 'Rs. ' + Math.round(num(v)).toLocaleString('en-US');
    const PAPERS = SlipTemplates.PAPERS;

    let _slip = null;       // { staff, records, record }
    let _busy = false;

    /* ── Data ──────────────────────────────────────────────────────────────── */

    function findStaff(staffId) {
        for (const category of Object.keys(_staffCache || {})) {
            const staff = getStaffCache(category).find(s => String(s.id) === String(staffId));
            if (staff) return Object.assign({}, staff, { _category: category });
        }
        return null;
    }

    const recordMonth = r => monthKeyFromDateValue(r.monthKey ?? r.month);

    /** The staff member's paid months, newest first. */
    function recordsOf(staffId) {
        return _salaryRecordsCache
            .filter(r => r && String(r.staffId) === String(staffId) && recordMonth(r))
            .sort((a, b) => recordMonth(b).localeCompare(recordMonth(a)));
    }

    function longMonth(monthKey) {
        const [y, m] = monthKey.split('-').map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    /** When it was paid. paymentDate has no time zone, so its clock time can be hours off: the exact moment is
     *  paymentEpochMs. A server that does not send it yet gives the date only, never a wrong time. */
    function paidWhen(record) {
        const day = { day: '2-digit', month: 'short', year: 'numeric' };
        if (num(record.paymentEpochMs) > 0) {
            const d = new Date(num(record.paymentEpochMs));
            return { date: d.toLocaleDateString('en-GB', day), time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) };
        }
        const v = record.paymentDate;       // "2026-12-29T18:30:00" or [2026,12,29,18,30]
        const d = Array.isArray(v) ? new Date(v[0], v[1] - 1, v[2]) : v ? new Date(String(v).slice(0, 10) + 'T00:00:00') : null;
        return { date: d && !isNaN(d) ? d.toLocaleDateString('en-GB', day) : '', time: '' };
    }

    /** What was added and taken away, exactly as the server counted it (Finance#calculateSalaryDue). */
    function slipAmounts(r) {
        const line = (label, amount) => ({ label, amount: num(amount) });
        const some = list => list.filter(x => x.amount >= 0.5);
        const added = some([line('Bonus', r.bonus), line('Previous Balance', r.arrears)]);
        const cut = some([
            line('Advance Salary Taken', r.advanceDeducted),
            line('Fine / Absence', r.fines),
            line('Security Deposit', r.securityDeducted)
        ]);
        const sum = list => list.reduce((t, x) => t + x.amount, 0);
        const base = num(r.baseSalary);
        return {
            base, added, cut, addedTotal: sum(added), cutTotal: sum(cut),
            net: Math.max(0, num(r.totalDue) - num(r.advanceDeducted)),
            paid: num(r.netPaid), balance: num(r.pendingAmount)
        };
    }

    function slipData() {
        const { staff, record } = _slip;
        const teaching = staff._category === 'Teaching';
        const when = paidWhen(record), monthKey = recordMonth(record);
        const joined = staff.joined && !isNaN(new Date(staff.joined))
            ? new Date(staff.joined).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        const cfg = _latefeeConfigCache || {};
        return {
            school: getSchoolIdentity(), contact: [cfg.schoolAddress, cfg.schoolPhone && 'Ph: ' + cfg.schoolPhone].filter(v => String(v || '').trim()),
            month: longMonth(monthKey), no: `SAL-${staff.id}-${monthKey.replace('-', '')}`,
            details: [
                ['Staff Name', staff.name], ['Staff ID', staff.id],
                ['Designation', teaching ? (staff.teacherRole || staff.role || 'Teacher') : (staff.job || 'Staff')],
                ['Department', teaching ? 'Teaching Staff' : 'Non-Teaching Staff'],
                ['CNIC', staff.cnic], ['Phone', staff.phone], ['Joining Date', joined]
            ].filter(([, v]) => String(v || '').trim()),
            paidOn: when.date + (when.time ? ', ' + when.time : ''), a: slipAmounts(record)
        };
    }

    /* ── Window ────────────────────────────────────────────────────────────── */

    const slipHTML = paper => SlipTemplates.html('salary', slipData(), paper);

    /** @param justPaid true right after "Pay Salary" */
    function openSalarySlip(staffId, monthKey, justPaid) {
        const staff = findStaff(staffId), records = recordsOf(staffId);
        if (!staff) { showFinanceToast('Staff member not found.', 'error'); return; }
        if (!records.length) { showFinanceToast(`No salary has been paid to ${staff.name} yet.`, 'info'); return; }
        _slip = { staff, records, record: records.find(r => recordMonth(r) === monthKey) || records[0] };
        el('ssl-done').style.display = justPaid ? '' : 'none';
        el('ssl-month-pick').innerHTML = records.map(r => `<option value="${esc(recordMonth(r))}"${r === _slip.record ? ' selected' : ''}>${esc(longMonth(recordMonth(r)))}</option>`).join('');
        el('ssl-paper-pick').innerHTML = Object.entries(PAPERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        el('ssl-paper-pick').value = getReceiptPaper('receiptPaperStaff');
        el('salary-slip-modal').style.display = 'flex';
        drawSlip();
    }
    function closeSalarySlip() { _slip = null; el('salary-slip-modal').style.display = 'none'; el('ssl-view').innerHTML = ''; }
    function pickSalarySlipMonth(monthKey) {
        if (!_slip) return;
        _slip.record = _slip.records.find(r => recordMonth(r) === monthKey) || _slip.record;
        el('ssl-done').style.display = 'none';
        drawSlip();
    }
    /** For this one slip; the usual paper is set in Settings. */
    function pickSalarySlipPaper() {
        drawSlip();
    }
    function drawSlip() {
        if (!_slip) return;
        const view = el('ssl-view');
        view.innerHTML = slipHTML(el('ssl-paper-pick').value);
        const slip = view.firstElementChild;                // shrink to the window; print and picture use the real size
        slip.style.zoom = Math.min(1, (view.clientWidth - 24) / slip.offsetWidth);
    }

    /** Lets logos load before measuring or printing. */
    const imagesReady = node => Promise.all(Array.from(node.querySelectorAll('img')).map(i => i.decode ? i.decode().catch(() => {}) : null));

    function offscreen(html) {
        const host = document.createElement('div');
        host.className = 'fl-offscreen';
        host.innerHTML = html;
        document.body.appendChild(host);
        return host;
    }

    function printSalarySlip() {
        if (!_slip || _busy) return;
        const paper = el('ssl-paper-pick').value;
        printSlip(slipHTML(paper), paper, 'salarySlip');
    }

    /** Prints one slip. Also used by the fee receipt (fee-receipt.js). */
    async function printSlip(html, paper, kind) {
        // Thermal: the printer's own paper size, see THERMAL_PAGE_RULE in manage-finance.js.
        const rule = paper === 'a4' ? 'size: A4 portrait !important; margin: 12mm !important;' : THERMAL_PAGE_RULE;
        el('voucher-print-area').innerHTML = `<div class="ssl-print">${html}</div>`;
        preparePrintLayout();                               // takes off what an earlier voucher print left on the print area
        let page = el('pv-dynamic-page-style');             // shared with the vouchers, which set their own page again
        if (!page) {
            page = document.createElement('style');
            page.id = 'pv-dynamic-page-style';
            document.head.appendChild(page);
        }
        page.textContent = `@media print { @page { ${rule} } }`;
        await imagesReady(el('voucher-print-area'));
        setTimeout(() => printPrintArea(kind, { roll: paper === 'a4' ? 0 : Number(paper.slice(7)) }), 100);
    }

    /* ── Picture ───────────────────────────────────────────────────────────── */

    function loadHtml2canvas() {
        if (typeof html2canvas !== 'undefined') return Promise.resolve();
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
            s.onload = resolve;
            s.onerror = () => { s.remove(); reject(new Error('picture library not loaded')); };
            document.head.appendChild(s);
        });
    }

    /** 0300-1234567 -> 923001234567; '' when it is not a full mobile number. */
    function whatsappNumber(phone) {
        const d = String(phone || '').replace(/\D/g, '').replace(/^00/, '');
        if (/^03\d{9}$/.test(d)) return '92' + d.slice(1);
        return /^923\d{9}$/.test(d) ? d : '';
    }

    /** how: 'whatsapp' | 'share'. Always sends the colour slip, whichever paper is chosen for printing. */
    async function sendSalarySlip(how) {
        if (!_slip) return;
        const { staff, record } = _slip, month = longMonth(recordMonth(record));
        await sendSlip(slipHTML('a4'), {
            how, title: `Salary Slip — ${staff.name} — ${month}`, fileName: `Salary-Slip-${staff.name}-${month}`,
            phone: whatsappNumber(staff.phone), what: 'Salary slip',
            text: [`*Salary Slip* — ${getSchoolIdentity().name}`, `Staff: ${staff.name}`, `Month: ${month}`, `Salary paid: ${rs(slipAmounts(record).paid)}`].join('\n')
        });
    }

    /** A computer, where a web page cannot hand a picture to WhatsApp by itself. */
    const onComputer = () => !window.SoftSchoolShare.isNative() && !window.matchMedia('(pointer: coarse)').matches;

    /** Copies the picture, then opens the person's chat with the message already typed: Ctrl+V and Send are left. */
    async function sendFromComputer(blob, name, phone, text, what) {
        let copied = false;
        try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            copied = true;
        } catch (e) {                                       // no clipboard here: save it, to be attached by hand
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        const ok = await ssConfirm(
            (copied ? 'The picture is copied. In WhatsApp press Ctrl+V to add it, then press Send.'
                : 'The picture was saved to your Downloads. In WhatsApp attach it, then press Send.')
            + (phone ? '' : '\n\nThere is no valid WhatsApp number on record, so choose the person in WhatsApp.'),
            { title: `${what} is ready`, confirmLabel: 'Open WhatsApp', danger: false });
        if (ok) window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    }

    /** Sends a slip as a picture. Also used by the fee receipt (fee-receipt.js). */
    async function sendSlip(html, { how, title, fileName, phone, what, text }) {
        if (_busy) return;
        const buttons = Array.from(document.querySelectorAll('.ssl-actions button'));
        _busy = true;
        buttons.forEach(b => { b.disabled = true; });
        const host = offscreen(`<div class="ssl-picture">${html}</div>`);
        try {
            await Promise.all([loadHtml2canvas(), imagesReady(host)]);
            const node = host.firstElementChild;
            const canvas = await html2canvas(node, {
                scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 8000,
                ignoreElements: n => document.body.contains(n) && !(n === node || node.contains(n) || n.contains(node))
            });
            const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
            if (!blob) throw new Error('empty picture');
            const name = fileName.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png';
            if (how === 'whatsapp' && onComputer()) { await sendFromComputer(blob, name, phone, text || title, what); return; }
            const r = await window.SoftSchoolShare.shareBlob(blob, name, {
                title, text: title, whatsapp: how === 'whatsapp', phone: how === 'whatsapp' ? phone : ''
            });
            if (r === 'shared') showFinanceToast(`${what} shared.`, 'success');
            else if (r === 'saved') showFinanceToast('This browser cannot send pictures by itself. It was downloaded: attach it in WhatsApp.', 'info');
        } catch (e) {
            console.error(what + ':', e);
            showFinanceToast('Could not make the picture. Check the internet connection and try again.', 'error');
        } finally {
            host.remove();
            _busy = false;
            buttons.forEach(b => { b.disabled = false; });
        }
    }

    /** The "Slip" button of a staff row. monthKey: the month of that row, if it has one. */
    function salarySlipButton(staffId, monthKey) {
        const list = recordsOf(staffId);
        if (!(monthKey ? list.some(r => recordMonth(r) === monthKey) : list.length)) {
            return '<span class="ssl-none">Not paid yet</span>';
        }
        return `<button type="button" class="btn-tiny btn-salary-slip" onclick="event.stopPropagation();openSalarySlip('${escapeForAttr(staffId)}','${escapeForAttr(monthKey || getCurrentMonthKey())}')">
            <i class="fas fa-file-invoice"></i> Slip</button>`;
    }

    window.SlipTools = { whatsappNumber, printSlip, sendSlip };
    Object.assign(window, {
        openSalarySlip, closeSalarySlip, pickSalarySlipMonth, pickSalarySlipPaper, printSalarySlip, sendSalarySlip, salarySlipButton
    });
})();
