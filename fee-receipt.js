/* ============================================================================
   FEE RECEIPT (Fees & Finance > Student Fees)
   ----------------------------------------------------------------------------
   Opens by itself after a payment is saved (Pay Bill, Pay Advance, Fee
   Defaulters), and any time later from the "Receipt" button on a student's row
   or on a month in Fee Record. Prints on A4 or a thermal roll, or goes to the
   parent as a picture.

   Every figure comes from the server's ledger row for that month plus the
   voucher that was issued. A payment the server did not confirm gets no
   receipt. The look is in slip-templates.js / slips.css; the paper is chosen in
   Settings > Fees & Finance > Receipt Printing. Loaded after salary-slip.js,
   whose printing and sending it uses.
   ============================================================================ */
(function () {
    'use strict';

    const el = id => document.getElementById(id);
    const num = v => Number(v) || 0;
    const rs = v => 'Rs. ' + Math.round(num(v)).toLocaleString('en-US');
    const idOf = s => String(s.regNo || s.id || '');
    const some = v => Math.abs(v) >= 0.5;
    const METHODS = { cash: 'Cash', bank: 'Bank Transfer', cheque: 'Cheque', online: 'Online Payment' };

    let receipt = null;     // what is on screen, see show()

    /* ── Figures ───────────────────────────────────────────────────────────── */

    /** One student's bill for one month: { lines, total, paid, balance, paidOn }, or null if not billed. */
    function monthBill(student, monthKey, ledger) {
        const id = idOf(student);
        const row = _frBuildRecord(student, [monthKey], { [monthKey]: new Map(ledger ? [[id, ledger]] : []) }).rows[0];
        if (!row) return null;
        const record = getVoucherRecord(id, monthKey), snap = (record && record.snapshot) || {};

        const lines = Array.isArray(snap.editedRows) && snap.editedRows.length
            ? snap.editedRows.map(r => ({ label: r.description || 'Fee', amount: num(r.amount) }))
            : [
                { label: 'Tuition Fee', amount: num(snap.tuitionFee) },
                { label: 'Transportation Fee', amount: num(snap.transportFee) },
                { label: 'Other Charges', amount: num(snap.otherFee) }
            ].concat((snap.customCharges || []).map(c => ({ label: c.label, amount: num(c.amount) })));
        lines.push({ label: 'Previous Arrears', amount: num(row.arrears) });
        lines.push({ label: 'Fine', amount: num(row.fine) });
        lines.push({ label: 'Discount', amount: -num(row.discount) });
        // Whatever the ledger has that no line above names, so the lines always add up to the total.
        const gap = row.payable - lines.reduce((t, l) => t + l.amount, 0);
        lines.push({ label: gap > 0 ? (record ? 'Other Charges' : 'Fee') : 'Other Discount', amount: gap });

        // The late fine is worked out on this page and is not in the ledger: while it is still owed it
        // comes from the voucher, and once paid it is the part received on top of the bill.
        const f = monthKey === getCurrentFeeMonthKey() ? computeFeeBreakdown(student) : null;
        const late = f && f.isPastDue ? num(f.lateFeeSurcharge) : Math.max(0, row.paid - row.payable);
        lines.push({ label: 'Late Fine', amount: late });

        const total = row.payable + late;
        return {
            lines: lines.filter(l => some(l.amount)), total, paid: row.paid,
            balance: feeRemaining(total, row.paid), paidOn: row.paidOn
        };
    }

    const childLine = s => `${s.fullName || ''} (${idOf(s)})`;
    const classOf = s => [_classDisplayLabel(s.studentClass || ''), String(s.section || '').trim()].filter(Boolean).join(' - ');

    function receiptNo(student, stamp) { return `FR-${idOf(student)}-${stamp}`; }

    /* ── Opening ───────────────────────────────────────────────────────────── */

    /** items: [{ student, paid, discount, ledger }] where ledger is the server's answer to /pay (null = not confirmed). */
    window.openFeeReceiptAfterPayment = function ({ items, monthKey, method, notes, advance, dateIso }) {
        const given = items.filter((x, i) => x.paid > 0 || x.discount > 0 || (i === 0 && advance > 0));
        const missed = given.filter(x => !x.ledger);
        if (missed.length) {
            showFinanceToast(`The server did not confirm the payment of ${missed.map(x => x.student.fullName).join(', ')}, so there is no receipt for it. Check the Fee Record before taking it again.`, 'error');
        }
        const ok = given.filter(x => x.ledger);
        const extra = ok.includes(items[0]) ? num(advance) : 0;
        const received = ok.reduce((t, x) => t + num(x.paid), 0) + extra;
        if (received <= 0) return;

        const now = new Date(), p2 = n => String(n).padStart(2, '0');
        const day = _isoDateToLocalDate(dateIso) || now;
        const who = ok[0].student;
        const billed = ok.filter(x => x.paid > 0 || x.discount > 0);
        // Only a full ledger row describes a bill; an advance on its own is answered with a short note.
        const billOf = x => monthBill(x.student, monthKey, x.ledger.netPayable != null ? x.ledger : null);

        const r = {
            student: who, monthKey, received, justPaid: true,
            no: receiptNo(who, `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`),
            paidOn: day.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                + (dateIso === _todayIsoDate() ? ', ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''),
            method: METHODS[method] || '', notes, lines: [], total: null, earlier: 0, balance: null, extras: []
        };
        if (billed.length === 1) {
            const bill = billOf(billed[0]);
            r.student = billed[0].student;
            if (bill) Object.assign(r, { lines: bill.lines, total: bill.total, balance: bill.balance, earlier: Math.max(0, bill.paid - num(billed[0].paid)) });
        } else if (billed.length > 1) {
            // Brothers and sisters paid together: one receipt, one line for each child.
            const bills = billed.map(billOf);
            r.children = billed.map((x, i) => ({
                label: childLine(x.student), amount: num(x.paid),
                small: [classOf(x.student), x.discount > 0 ? `Discount ${rs(x.discount)}` : '', bills[i] ? `Balance ${rs(bills[i].balance)}` : ''].filter(Boolean).join(', ')
            }));
            r.balance = bills.reduce((t, b) => t + (b ? b.balance : 0), 0);
        }
        if (extra > 0) {
            r.extras.push(`${rs(extra)} of this is advance fees for ${who.fullName}. Advance balance: ${rs(getFeeAdvanceBalance(who))}.`);
        }
        show(r);
    };

    /** Everything paid for one month, from the student's row or from Fee Record. */
    window.openFeeReceiptForMonth = function (studentId, monthKey) {
        const student = _studentsCache.find(s => idOf(s) === String(studentId));
        if (!student) { showFinanceToast('Student not found.', 'error'); return; }
        const opened = _frRecords.get(String(studentId));
        const isNow = monthKey === _studentFeeStatusMonthKey;
        let ledger = isNow ? _studentFeeStatusCache[idOf(student)] : null;
        if (!ledger && opened) {
            // A past month: the figures Fee Record has just loaded from the ledger.
            const row = opened.rows.find(x => x.monthKey === monthKey);
            if (row) {
                ledger = {
                    netPayable: row.payable, paidAmount: row.paid, remainingBalance: row.balance,
                    totalFineCharged: num(row.fine), totalDiscountApplied: num(row.discount),
                    lastTransactionDate: row.paidTs ? new Date(row.paidTs).toISOString() : null
                };
            }
        }
        const bill = ledger ? monthBill(student, monthKey, ledger) : null;
        if (!bill || bill.paid <= 0) { showFinanceToast('No payment is recorded for this month yet.', 'info'); return; }
        show({
            student, monthKey, received: bill.paid, justPaid: false, no: receiptNo(student, monthKey.replace('-', '')),
            paidOn: bill.paidOn, method: '', notes: '', lines: bill.lines, total: bill.total, earlier: 0, balance: bill.balance, extras: []
        });
    };

    /** The figures on screen, ready for slip-templates.js. */
    function slipData() {
        const r = receipt, s = r.student, cfg = _latefeeConfigCache || {};
        return Object.assign({}, r, {
            school: getSchoolIdentity(),
            contact: [cfg.schoolAddress, cfg.schoolPhone && 'Ph: ' + cfg.schoolPhone].filter(v => String(v || '').trim()),
            month: feeMonthDisplayLabel(r.monthKey, 'en-US'),
            details: (r.children ? [['Guardian', s.guardianName], ['Children', String(r.children.length)]] : [
                ['Student Name', s.fullName], ['Student ID', idOf(s)], ['Class', classOf(s)], ['Guardian', s.guardianName]
            ]).concat([['Payment Method', r.method], ['Note', r.notes]]).filter(([, v]) => String(v || '').trim())
        });
    }
    const html = paper => SlipTemplates.html('fee', slipData(), paper);

    /* ── Window ────────────────────────────────────────────────────────────── */

    function draw() {
        const view = el('frc-view');
        view.innerHTML = html(el('frc-paper').value);
        const slip = view.firstElementChild;            // shrink to the window; print and picture use the real size
        slip.style.zoom = Math.min(1, (view.clientWidth - 24) / slip.offsetWidth);
    }
    function show(r) {
        receipt = r;
        el('frc-done').style.display = r.justPaid ? '' : 'none';
        el('frc-paper').innerHTML = Object.entries(SlipTemplates.PAPERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        el('frc-paper').value = getReceiptPaper('receiptPaperStudent');
        document.body.appendChild(el('fee-receipt-modal'));     // above Fee Record when opened from there
        el('fee-receipt-modal').style.display = 'flex';
        draw();
    }

    window.closeFeeReceipt = function () {
        receipt = null;
        el('fee-receipt-modal').style.display = 'none';
        el('frc-view').innerHTML = '';
    };
    /** For this one receipt; the usual paper is set in Settings. */
    window.pickFeeReceiptPaper = function () { if (receipt) draw(); };
    window.printFeeReceipt = function () {
        if (receipt) SlipTools.printSlip(html(el('frc-paper').value), el('frc-paper').value, 'feeReceipt');
    };
    window.sendFeeReceipt = function (how) {
        if (!receipt) return;
        const s = receipt.student, month = feeMonthDisplayLabel(receipt.monthKey, 'en-US');
        // phone2 is the "WhatsApp Number" of the admission form.
        const phone = SlipTools.whatsappNumber(s.phone2) || SlipTools.whatsappNumber(s.phone1);
        const text = [`*Fee Receipt* — ${getSchoolIdentity().name}`]
            .concat(receipt.children ? receipt.children.map(c => `${c.label}: ${rs(c.amount)}`) : [`Student: ${childLine(s)}`, `Class: ${classOf(s)}`])
            .concat([`Month: ${month}`, `Amount ${receipt.justPaid ? 'received' : 'paid'}: ${rs(receipt.received)}`])
            .concat(receipt.balance == null ? [] : [some(receipt.balance) ? `Remaining balance: ${rs(receipt.balance)}` : 'Fully paid'])
            .concat([`Receipt No: ${receipt.no}`]).join('\n');
        return SlipTools.sendSlip(html('a4'), {
            how, title: `Fee Receipt — ${s.fullName} — ${month}`, fileName: `Fee-Receipt-${s.fullName}-${month}`, phone, what: 'Fee receipt', text
        });
    };
})();
