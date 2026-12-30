/* ============================================================================
   SLIP TEMPLATES — the look of the student fee receipt and the staff salary slip
   ----------------------------------------------------------------------------
   One design, used by three places, so they can never look different:
     - Fees & Finance > fee receipt  (fee-receipt.js)
     - Fees & Finance > salary slip  (salary-slip.js)
     - Settings > Fees & Finance > Receipt Printing (settings.js), as a sample
   Each template only turns ready figures into HTML; nothing is worked out or
   saved here. Styles: slips.css. Needs xss-safe.js.

   Shared data: { school: {name, logo}, contact: [], month, no, paidOn, details: [[label, value]] }
     fee    + { received, justPaid, lines, children, total, earlier, balance, extras }
     salary + { a: { base, added, cut, net, paid, balance } }
   ============================================================================ */
(function () {
    'use strict';

    const PAPERS = { a4: 'A4', thermal80: 'Thermal 80 mm', thermal58: 'Thermal 58 mm' };
    const esc = v => SSX.esc(String(v == null ? '' : v));
    const num = v => Number(v) || 0;
    const rs = v => 'Rs. ' + Math.round(num(v)).toLocaleString('en-US');
    const some = v => Math.abs(num(v)) >= 0.5;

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

    /* ── Parts both slips have ─────────────────────────────────────────────── */

    const logo = d => d.school.logo ? `<img class="ssl-logo" src="${esc(d.school.logo)}" alt="">` : '';

    const wideTop = (d, title, noLabel) => `
            <div class="ssl-head">
                ${logo(d)}
                <div class="ssl-school"><h2>${esc(d.school.name)}</h2>${d.contact.length ? `<p>${d.contact.map(esc).join(' &nbsp;|&nbsp; ')}</p>` : ''}</div>
                <div class="ssl-title"><b>${title}</b><span>${esc(d.month)}</span></div>
            </div>
            <div class="ssl-sub"><span>${noLabel} <b>${esc(d.no)}</b></span><span>Paid On <b>${esc(d.paidOn || '-')}</b></span></div>
            <div class="ssl-details">${d.details.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
    const wideAmount = (label, amount) => `
            <div class="ssl-paid">
                <div><span>${label}</span><small>${esc(inWords(amount))} Rupees Only</small></div>
                <b>${rs(amount)}</b>
            </div>`;
    const wideEnd = (left, right, what) => `
            <div class="ssl-signs"><div>${left}</div><div>${right}</div></div>
            <p class="ssl-foot">This is a computer generated ${what}.</p>`;

    const pair = (k, v) => `<div class="ssl-r"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    const money = (k, v, cls) => `<div class="ssl-r ssl-m ${cls || ''}"><span>${esc(k)}</span><i></i><b>${esc(v)}</b></div>`;
    const rollBox = (width, inner) => `<div class="ssl-roll ${width === 58 ? 'is-58' : ''}" style="width:${width}mm;max-width:100%">${inner}</div>`;
    const rollTop = (d, title, noLabel) => `
            ${logo(d)}
            <h2>${esc(d.school.name)}</h2>
            ${d.contact.map(v => `<p>${esc(v)}</p>`).join('')}
            <div class="ssl-title">${title}</div>
            <p class="ssl-month">${esc(d.month)}</p>
            <div class="ssl-part">${pair(noLabel, d.no)}${pair('Paid On', d.paidOn || '-')}</div>
            <div class="ssl-part">${d.details.map(([k, v]) => pair(k, v)).join('')}</div>`;
    const rollAmount = (label, amount) =>
        `<div class="ssl-paid"><span>${label}</span><b>${rs(amount)}</b><small>${esc(inWords(amount))} Rupees Only</small></div>`;

    /* ── Student fee receipt ───────────────────────────────────────────────── */

    const feeLabel = d => d.justPaid ? 'AMOUNT RECEIVED' : 'TOTAL PAID';
    const feeStatus = d => d.balance == null ? '' : some(d.balance) ? 'PARTIALLY PAID' : 'FULLY PAID';

    function feeWide(d) {
        const row = (l, i) => `<tr class="${l.amount < 0 ? 'ssl-minus' : ''}"><td class="ssl-sr">${i + 1}</td><td>${esc(l.label)}${l.small ? `<small>${esc(l.small)}</small>` : ''}</td><td>${l.amount < 0 ? '− ' : ''}${rs(Math.abs(l.amount))}</td></tr>`;
        const lines = d.children || d.lines;
        const status = feeStatus(d);
        const sums = d.balance == null ? [] : (d.total != null ? [['Total Bill', rs(d.total)], ['Total Paid', rs(d.total - d.balance)]] : [])
            .concat([['Remaining Balance', rs(d.balance)]]);
        return `<div class="ssl-wide">${wideTop(d, 'FEE RECEIPT', 'Receipt No.')}
            ${lines.length ? `<table class="ssl-table ssl-numbered">
                <thead><tr><th class="ssl-sr">Sr.</th><th>${d.children ? 'Paid For' : 'Description'}</th><th>Amount</th></tr></thead>
                <tbody>
                    ${lines.map(row).join('')}
                    ${d.total != null ? `<tr class="ssl-net"><td colspan="2">Total Bill</td><td>${rs(d.total)}</td></tr>` : ''}
                    ${some(d.earlier) ? `<tr><td colspan="2">Paid Earlier</td><td>${rs(d.earlier)}</td></tr>` : ''}
                </tbody>
            </table>` : ''}
            ${wideAmount(feeLabel(d), d.received)}
            ${sums.length ? `<div class="ssl-sums">${sums.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}
                <div class="ssl-status ${some(d.balance) ? 'is-part' : ''}"><b>${status}</b></div></div>` : ''}
            ${d.extras.map(x => `<p class="ssl-balance ssl-clear">${esc(x)}</p>`).join('')}
            ${wideEnd('Received By', 'Principal / Accounts', 'fee receipt')}
        </div>`;
    }

    function feeRoll(d, width) {
        const line = l => money(l.label, (l.amount < 0 ? '- ' : '') + rs(Math.abs(l.amount))) + (l.small ? `<small class="ssl-small">${esc(l.small)}</small>` : '');
        const lines = d.children || d.lines;
        return rollBox(width, `${rollTop(d, 'FEE RECEIPT', 'No.')}
            ${lines.length ? `<div class="ssl-part">
                ${lines.map(line).join('')}
                ${d.total != null ? money('Total Bill', rs(d.total), 'is-strong is-net') : ''}
                ${some(d.earlier) ? money('Paid Earlier', rs(d.earlier)) : ''}
            </div>` : ''}
            ${rollAmount(feeLabel(d), d.received)}
            ${d.balance == null ? '' : money('Remaining Balance', rs(d.balance), 'is-strong') + `<div class="ssl-state">${feeStatus(d)}</div>`}
            ${d.extras.map(x => `<p>${esc(x)}</p>`).join('')}
            <div class="ssl-sign">Received By</div>`);
    }

    /* ── Staff salary slip ─────────────────────────────────────────────────── */

    /** Green = added, red = taken away. */
    function salaryWide(d) {
        const a = d.a;
        const row = (x, cls, sign) => `<tr class="${cls}"><td>${esc(x.label)}</td><td>${sign} ${rs(x.amount)}</td></tr>`;
        return `<div class="ssl-wide">${wideTop(d, 'SALARY SLIP', 'Slip No.')}
            <table class="ssl-table">
                <thead><tr><th>Description</th><th>Amount</th></tr></thead>
                <tbody>
                    <tr class="ssl-base"><td>Base Salary</td><td>${rs(a.base)}</td></tr>
                    ${a.added.length ? '<tr class="ssl-group"><td colspan="2">Added to Salary</td></tr>' + a.added.map(x => row(x, 'ssl-plus', '+')).join('') : ''}
                    ${a.cut.length ? '<tr class="ssl-group"><td colspan="2">Deducted from Salary</td></tr>' + a.cut.map(x => row(x, 'ssl-minus', '−')).join('') : ''}
                    <tr class="ssl-net"><td>Net Payable</td><td>${rs(a.net)}</td></tr>
                </tbody>
            </table>
            ${wideAmount('SALARY PAID', a.paid)}
            ${some(a.balance) ? `<p class="ssl-balance">Remaining balance of <b>${rs(a.balance)}</b> is carried to the next month.</p>` : ''}
            ${wideEnd('Principal / Accounts', 'Received By (Staff)', 'salary slip')}
        </div>`;
    }

    /** Black only, so + and − show what is added and taken away. */
    function salaryRoll(d, width) {
        const a = d.a;
        return rollBox(width, `${rollTop(d, 'SALARY SLIP', 'Slip No.')}
            <div class="ssl-part">
                ${money('Base Salary', rs(a.base), 'is-strong')}
                ${a.added.map(x => money(x.label, '+ ' + rs(x.amount))).join('')}
                ${a.cut.map(x => money(x.label, '- ' + rs(x.amount))).join('')}
                ${money('Net Payable', rs(a.net), 'is-strong is-net')}
            </div>
            ${rollAmount('SALARY PAID', a.paid)}
            ${some(a.balance) ? `<p>Balance ${rs(a.balance)} carried to the next month</p>` : ''}
            <div class="ssl-sign">Received By (Staff)</div>
            <div class="ssl-sign">Principal / Accounts</div>`);
    }

    /* ── Samples for the Settings preview (invented people and amounts) ────── */

    function sample(kind, school, contact) {
        const now = new Date();
        const d = {
            school, contact, month: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            paidOn: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        };
        return kind === 'fee' ? Object.assign(d, {
            no: 'FR-014-0001', justPaid: true, received: 5000, total: 6200, earlier: 0, balance: 1200, children: null, extras: [],
            details: [['Student Name', 'Ali Raza'], ['Student ID', '014'], ['Class', 'Class 1 - A'], ['Guardian', 'Muhammad Raza'], ['Payment Method', 'Cash']],
            lines: [{ label: 'Tuition Fee', amount: 4500 }, { label: 'Transportation Fee', amount: 1500 }, { label: 'Exam Fee', amount: 500 }, { label: 'Discount', amount: -300 }]
        }) : Object.assign(d, {
            no: 'SAL-T07-0001',
            details: [['Staff Name', 'Ayesha Siddiqui'], ['Staff ID', 'T07'], ['Designation', 'Teacher'], ['Department', 'Teaching Staff']],
            a: { base: 28000, added: [{ label: 'Bonus', amount: 1500 }], cut: [{ label: 'Fine / Absence', amount: 500 }], net: 29000, paid: 29000, balance: 0 }
        });
    }

    const TEMPLATES = { fee: [feeWide, feeRoll], salary: [salaryWide, salaryRoll] };
    window.SlipTemplates = {
        PAPERS, inWords, sample,
        /** kind: 'fee' | 'salary'; paper: 'a4' | 'thermal80' | 'thermal58' */
        html: (kind, d, paper) => paper === 'a4' ? TEMPLATES[kind][0](d) : TEMPLATES[kind][1](d, Number(paper.slice(7)))
    };
})();
