/* ============================================================================
   SALARY SLIP — Fees & Finance > Manage Salaries
   ----------------------------------------------------------------------------
   Opens after a salary is paid, and any time from the "Slip" button on a staff
   row. Prints on A4 or a thermal roll (80 / 58 mm), or sends a picture of the
   slip to WhatsApp and other apps.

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
    const PAPER_KEY = 'softschool_salaryslip_paper';
    const PAPERS = { a4: 'A4', thermal80: 'Thermal 80 mm', thermal58: 'Thermal 58 mm' };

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

    const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen',
        'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    /** 125000 -> "One Lakh Twenty-Five Thousand" */
    function inWords(n) {
        n = Math.round(num(n));
        if (n === 0) return 'Zero';
        const below100 = x => x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? '-' + ONES[x % 10] : '');
        const out = [];
        for (const [size, name] of [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']]) {
            const q = Math.floor(n / size);
            if (q) { out.push((q > 99 ? inWords(q) : below100(q)) + ' ' + name); n %= size; }
        }
        if (n) out.push(below100(n));
        return out.join(' ');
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
            month: longMonth(monthKey), slipNo: `SAL-${staff.id}-${monthKey.replace('-', '')}`,
            details: [
                ['Staff Name', staff.name], ['Staff ID', staff.id],
                ['Designation', teaching ? (staff.teacherRole || staff.role || 'Teacher') : (staff.job || 'Staff')],
                ['Department', teaching ? 'Teaching Staff' : 'Non-Teaching Staff'],
                ['CNIC', staff.cnic], ['Phone', staff.phone], ['Joining Date', joined]
            ].filter(([, v]) => String(v || '').trim()),
            paidOn: when.date + (when.time ? ', ' + when.time : ''), a: slipAmounts(record)
        };
    }

    /* ── Templates ─────────────────────────────────────────────────────────── */

    /** A4 slip; also the picture that is sent. Green = added, red = taken away. */
    function wideSlip() {
        const d = slipData(), a = d.a;
        const row = (x, cls, sign) => `<tr class="${cls}"><td>${esc(x.label)}</td><td>${sign} ${rs(x.amount)}</td></tr>`;
        return `<div class="ssl-wide">
            <div class="ssl-head">
                ${d.school.logo ? `<img class="ssl-logo" src="${esc(d.school.logo)}" alt="">` : ''}
                <div class="ssl-school"><h2>${esc(d.school.name)}</h2>${d.contact.length ? `<p>${d.contact.map(esc).join(' &nbsp;|&nbsp; ')}</p>` : ''}</div>
                <div class="ssl-title"><b>SALARY SLIP</b><span>${esc(d.month)}</span></div>
            </div>
            <div class="ssl-sub"><span>Slip No. <b>${esc(d.slipNo)}</b></span><span>Paid On <b>${esc(d.paidOn || '-')}</b></span></div>
            <div class="ssl-details">${d.details.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
            <table class="ssl-table">
                <thead><tr><th>Description</th><th>Amount</th></tr></thead>
                <tbody>
                    <tr class="ssl-base"><td>Base Salary</td><td>${rs(a.base)}</td></tr>
                    ${a.added.length ? '<tr class="ssl-group"><td colspan="2">Added to Salary</td></tr>' + a.added.map(x => row(x, 'ssl-plus', '+')).join('') : ''}
                    ${a.cut.length ? '<tr class="ssl-group"><td colspan="2">Deducted from Salary</td></tr>' + a.cut.map(x => row(x, 'ssl-minus', '−')).join('') : ''}
                    <tr class="ssl-net"><td>Net Payable</td><td>${rs(a.net)}</td></tr>
                </tbody>
            </table>
            <div class="ssl-paid">
                <div><span>SALARY PAID</span><small>${esc(inWords(a.paid))} Rupees Only</small></div>
                <b>${rs(a.paid)}</b>
            </div>
            ${a.balance >= 0.5 ? `<p class="ssl-balance">Remaining balance of <b>${rs(a.balance)}</b> is carried to the next month.</p>` : ''}
            <div class="ssl-signs"><div>Principal / Accounts</div><div>Received By (Staff)</div></div>
            <p class="ssl-foot">This is a computer generated salary slip.</p>
        </div>`;
    }

    /** Receipt for a thermal roll: black only, so + and − show what is added and taken away. */
    function rollSlip(width) {
        const d = slipData(), a = d.a;
        const pair = (k, v) => `<div class="ssl-r"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
        const money = (k, v, cls) => `<div class="ssl-r ssl-m ${cls || ''}"><span>${esc(k)}</span><i></i><b>${esc(v)}</b></div>`;
        return `<div class="ssl-roll ${width === 58 ? 'is-58' : ''}" style="width:${width}mm">
            ${d.school.logo ? `<img class="ssl-logo" src="${esc(d.school.logo)}" alt="">` : ''}
            <h2>${esc(d.school.name)}</h2>
            ${d.contact.map(v => `<p>${esc(v)}</p>`).join('')}
            <div class="ssl-title">SALARY SLIP</div>
            <p class="ssl-month">${esc(d.month)}</p>
            <div class="ssl-part">${pair('Slip No.', d.slipNo)}${pair('Paid On', d.paidOn || '-')}</div>
            <div class="ssl-part">${d.details.map(([k, v]) => pair(k, v)).join('')}</div>
            <div class="ssl-part">
                ${money('Base Salary', rs(a.base), 'is-strong')}
                ${a.added.map(x => money(x.label, '+ ' + rs(x.amount))).join('')}
                ${a.cut.map(x => money(x.label, '- ' + rs(x.amount))).join('')}
                ${money('Net Payable', rs(a.net), 'is-strong is-net')}
            </div>
            <div class="ssl-paid"><span>SALARY PAID</span><b>${rs(a.paid)}</b><small>${esc(inWords(a.paid))} Rupees Only</small></div>
            ${a.balance >= 0.5 ? `<p>Balance ${rs(a.balance)} carried to the next month</p>` : ''}
            <div class="ssl-sign">Received By (Staff)</div>
            <div class="ssl-sign">Principal / Accounts</div>
        </div>`;
    }

    /* ── Window ────────────────────────────────────────────────────────────── */

    function currentPaper() {
        let saved = '';
        try { saved = localStorage.getItem(PAPER_KEY) || ''; } catch (e) { /* use the default */ }
        if (PAPERS[saved]) return saved;
        const roll = getThermalWidth();                     // until one is chosen here: the paper set for vouchers
        return roll ? 'thermal' + roll : 'a4';
    }
    const slipHTML = paper => paper === 'a4' ? wideSlip() : rollSlip(Number(paper.slice(7)));

    /** @param justPaid true right after "Pay Salary" */
    function openSalarySlip(staffId, monthKey, justPaid) {
        const staff = findStaff(staffId), records = recordsOf(staffId);
        if (!staff) { showFinanceToast('Staff member not found.', 'error'); return; }
        if (!records.length) { showFinanceToast(`No salary has been paid to ${staff.name} yet.`, 'info'); return; }
        _slip = { staff, records, record: records.find(r => recordMonth(r) === monthKey) || records[0] };
        el('ssl-done').style.display = justPaid ? '' : 'none';
        el('ssl-month-pick').innerHTML = records.map(r => `<option value="${esc(recordMonth(r))}"${r === _slip.record ? ' selected' : ''}>${esc(longMonth(recordMonth(r)))}</option>`).join('');
        el('ssl-paper-pick').innerHTML = Object.entries(PAPERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        el('ssl-paper-pick').value = currentPaper();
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
    function pickSalarySlipPaper(paper) {
        try { localStorage.setItem(PAPER_KEY, paper); } catch (e) { /* not remembered */ }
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

    async function printSalarySlip() {
        if (!_slip || _busy) return;
        const paper = el('ssl-paper-pick').value, html = slipHTML(paper);
        let rule = 'size: A4 portrait !important; margin: 12mm !important;';
        if (paper !== 'a4') {
            const host = offscreen(html), width = Number(paper.slice(7));
            await imagesReady(host);
            const mm = host.firstElementChild.getBoundingClientRect().height * 25.4 / 96;
            host.remove();
            // Longer than wide, or the browser treats the slip as a landscape page and turns it.
            rule = `size: ${width}mm ${Math.max(Math.ceil(mm * 1.035) + 3, width + 5)}mm !important; margin: 0 !important;`;
        }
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
        setTimeout(() => window.print(), 100);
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
        if (!_slip || _busy) return;
        const { staff, record } = _slip, month = longMonth(recordMonth(record));
        const buttons = Array.from(document.querySelectorAll('.ssl-actions button'));
        _busy = true;
        buttons.forEach(b => { b.disabled = true; });
        const host = offscreen(`<div class="ssl-picture">${wideSlip()}</div>`);
        try {
            await Promise.all([loadHtml2canvas(), imagesReady(host)]);
            const node = host.firstElementChild;
            const canvas = await html2canvas(node, {
                scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 8000,
                ignoreElements: n => document.body.contains(n) && !(n === node || node.contains(n) || n.contains(node))
            });
            const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
            if (!blob) throw new Error('empty picture');
            const title = `Salary Slip — ${staff.name} — ${month}`;
            const name = `Salary-Slip-${staff.name}-${month}`.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png';
            const r = await window.SoftSchoolShare.shareBlob(blob, name, {
                title, text: title, whatsapp: how === 'whatsapp', phone: how === 'whatsapp' ? whatsappNumber(staff.phone) : ''
            });
            if (r === 'shared') showFinanceToast('Salary slip shared.', 'success');
            else if (r === 'saved') showFinanceToast('This browser cannot send pictures by itself. The slip was downloaded: attach it in WhatsApp.', 'info');
        } catch (e) {
            console.error('Salary slip:', e);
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

    Object.assign(window, {
        openSalarySlip, closeSalarySlip, pickSalarySlipMonth, pickSalarySlipPaper, printSalarySlip, sendSalarySlip, salarySlipButton
    });
})();
