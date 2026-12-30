/* ============================================================================
   EDIT VOUCHERS TOGETHER (Fees & Finance > Student Fees)
   ----------------------------------------------------------------------------
   Everything "Edit Full Voucher" does for one student, for many at once: the
   whole school, one class or one section. Add rows, change or remove rows that
   are already there, change arrears, write a note.

   Only vouchers already generated for the active fee month are changed. The
   buttons stay hidden until there is at least one.

   A voucher is billed exactly as the single editor bills it: the rows go to
   student.otherFeesData for this month only, and applyVoucherEditToRecord()
   (manage-finance.js) updates the voucher record and the server's ledger.
   Loaded after manage-finance.js.
   ============================================================================ */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const num = v => Math.max(0, Number(v) || 0);
    const rs = v => `Rs. ${Math.round(Number(v) || 0).toLocaleString()}`;
    const plural = n => `${n} voucher${n === 1 ? '' : 's'}`;
    const idOf = s => String(s.regNo || s.id || '');
    const keyOf = text => String(text || '').trim().toLowerCase();
    const sectionOf = s => String(s.section || '').trim();
    const STUDENTS_PER_SAVE = 25;
    const LEDGER_AT_ONCE = 4;

    let openMonth = null;       // the fee month the window was opened for
    let vouchers = [];          // every generated voucher of that month, see readVoucher()
    let newRows = [];           // [{description, period, amount, discount}]
    let oldRowEdits = {};       // row name -> { description, period, amount, discount, remove }
    let previewTimer = null;
    let saving = false;

    /* ── Reading vouchers ──────────────────────────────────────────────────── */

    /** Active students who have a voucher this month (one pass over the voucher list). */
    function studentsWithVoucher(className) {
        const month = getCurrentFeeMonthKey();
        const ids = new Set(getGeneratedVouchers().filter(r => r.monthKey === month).map(r => String(r.studentId)));
        return getRealStudents().filter(s => ids.has(idOf(s)) && feeClassMatches(s, className));
    }

    function readVoucher(student) {
        const f = computeFeeBreakdown(student);
        const rows = f.isCustom
            ? f.customRows.map(r => ({
                description: r.description || '', period: r.period || '', amount: num(r.amount), discount: num(r.discount)
            }))
            : baseVoucherRows(student, f);
        if (!f.isCustom && rows.length) {
            // A concession whose own fee is 0 has no row to sit on, but it is part of the bill.
            const missing = num(f.totalDiscounts) - rows.reduce((t, r) => t + num(r.discount), 0);
            if (missing > 0) rows[0].discount = num(rows[0].discount) + missing;
        }
        return {
            student, rows,
            bulkDiscount: num(f.bulkDiscount),
            fine: num(f.fineAmount),
            arrears: num(f.arrears),
            total: num(f.voucherTotal),
            paid: f.voucherTotal > 0 && Math.round(getSettledThisMonth(student, getCurrentFeeMonthKey())) >= Math.round(f.voucherTotal)
        };
    }

    function inChosenClass() {
        const cls = $('bv-class').value, sec = $('bv-section').value.toLowerCase();
        return vouchers.filter(v => feeClassMatches(v.student, cls) && (!sec || sectionOf(v.student).toLowerCase() === sec));
    }
    function chosenVouchers() {
        const list = inChosenClass();
        return $('bv-skip-paid').checked ? list.filter(v => !v.paid) : list;
    }

    /* ── What was typed ────────────────────────────────────────────────────── */

    function readForm() {
        return {
            rows: newRows
                .map(r => ({
                    description: r.description.trim(), period: r.period.trim(), amount: num(r.amount), discount: num(r.discount)
                }))
                .filter(r => r.description || r.amount > 0 || r.discount > 0),
            edits: oldRowEdits,
            arrearsMode: $('bv-arrears-mode').value,
            arrearsTyped: $('bv-arrears').value.trim() !== '',
            arrears: num($('bv-arrears').value),
            noteMode: $('bv-note-mode').value,
            note: $('bv-note').value.trim()
        };
    }

    const editIsEmpty = e => !e || (!e.remove && !e.description && !e.period && e.amount === '' && e.discount === '');

    /** One voucher with the typed changes on it. Nothing is stored here. */
    function changedVoucher(v, form) {
        let touched = form.rows.length > 0;
        const rows = [];
        v.rows.forEach(r => {
            const e = form.edits[keyOf(r.description)];
            if (editIsEmpty(e)) { rows.push(r); return; }
            touched = true;
            if (e.remove) return;
            const amount = e.amount === '' ? r.amount : num(e.amount);
            let discount = e.discount === '' ? r.discount : num(e.discount);
            if (e.amount !== '' || e.discount !== '') discount = Math.min(discount, amount);
            rows.push({ description: e.description.trim() || r.description, period: e.period.trim() || r.period, amount, discount });
        });
        form.rows.forEach(r => rows.push(Object.assign({}, r)));

        let arrears = v.arrears;
        if (form.arrearsMode === 'set') arrears = form.arrears;
        if (form.arrearsMode === 'add') arrears = v.arrears + form.arrears;
        if (form.arrearsMode === 'less') arrears = Math.max(0, v.arrears - form.arrears);

        const net = rows.reduce((t, r) => t + num(r.amount) - num(r.discount), 0);
        return {
            touched, rows, arrears,
            total: touched || arrears !== v.arrears
                ? Math.max(0, net - v.bulkDiscount + v.fine + arrears)
                : v.total
        };
    }

    /** null when the form can be saved, otherwise what is wrong ('' = nothing typed yet). */
    function formProblem(form, list) {
        const hereNow = new Set();
        list.forEach(v => v.rows.forEach(r => hereNow.add(keyOf(r.description))));
        const edited = Object.keys(form.edits).some(k => hereNow.has(k) && !editIsEmpty(form.edits[k]));
        if (!list.length) return 'There is no generated voucher to change here.';
        if (form.rows.some(r => !r.description)) return 'Write a description for every new row.';
        if (form.rows.some(r => r.discount > r.amount)) {
            return 'A new row\'s discount can\'t be more than its amount. To discount a fee that is already on the vouchers, use "New discount" on that fee.';
        }
        if (form.arrearsMode && !form.arrearsTyped) return 'Type the arrears amount.';
        if (form.noteMode === 'set' && !form.note) return 'Write the note, or choose "No change".';
        if (!form.rows.length && !edited && !form.arrearsMode && !form.noteMode) return '';
        const emptied = list.filter(v => {
            const c = changedVoucher(v, form);
            return c.touched && !c.rows.length;
        }).length;
        if (emptied) return `${plural(emptied)} would have no row left. Keep at least one row, or set its amount to 0.`;
        return null;
    }

    /* ── Drawing ───────────────────────────────────────────────────────────── */

    function drawClasses(selected) {
        const names = getAllClassNames();
        // Never widen "this class" to the whole school because its name is missing from Settings.
        if (selected && !isAllFeeClasses(selected) && !names.includes(selected)) names.push(selected);
        $('bv-class').innerHTML = `<option value="${escapeHtml(ALL_FEE_CLASSES_KEY)}">All Classes</option>`
            + names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        $('bv-class').value = names.includes(selected) ? selected : ALL_FEE_CLASSES_KEY;
    }

    function drawSections() {
        const cls = $('bv-class').value;
        const sections = isAllFeeClasses(cls) ? [] : getClassSections(cls);
        $('bv-section').innerHTML = '<option value="">All Sections</option>'
            + sections.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        $('bv-section').disabled = !sections.length;
    }

    function drawScopeNote() {
        const cls = $('bv-class').value, sec = $('bv-section').value.toLowerCase();
        const everyone = getRealStudents()
            .filter(s => feeClassMatches(s, cls) && (!sec || sectionOf(s).toLowerCase() === sec)).length;
        const here = inChosenClass();
        const without = everyone - here.length;
        $('bv-scope-note').textContent = `${plural(here.length)} generated`
            + (without > 0 ? `. ${without} student${without === 1 ? ' has' : 's have'} no voucher yet and will not be changed.` : '.');
        const paid = here.filter(v => v.paid).length;
        $('bv-skip-paid-row').style.display = paid ? '' : 'none';
        if (!paid) $('bv-skip-paid').checked = false;
        $('bv-skip-paid-text').textContent =
            `Leave out ${plural(paid)} already fully paid. If included and the total goes up, they will show as Partial.`;
    }

    function drawNewRows() {
        const box = (i, field, value, placeholder) =>
            `<input type="text" class="iev-input" value="${escapeHtml(value)}" placeholder="${placeholder}" oninput="bvRowInput(${i},'${field}',this.value)">`;
        const money = (i, field, value, sign, cls, label) => `<div class="iev-amount-wrap ${cls}">
                <span class="iev-rs">${sign}Rs.</span>
                <input type="number" min="0" class="iev-input iev-amount" value="${escapeHtml(String(value))}" placeholder="${label}"
                    oninput="bvRowInput(${i},'${field}',this.value)"></div>`;
        $('bv-new-rows').innerHTML = newRows.map((r, i) => `
            <tr class="iev-row">
                <td>${box(i, 'description', r.description, 'e.g. Exam Fee')}</td>
                <td>${box(i, 'period', r.period, 'Period / note')}</td>
                <td>${money(i, 'amount', r.amount, '', '', 'Amount')}</td>
                <td>${money(i, 'discount', r.discount, '- ', 'iev-discount-wrap', 'Discount')}</td>
                <td class="iev-row-actions"><button type="button" class="iev-del-btn" title="Delete row" onclick="bvDeleteRow(${i})"><i class="fas fa-trash"></i></button></td>
            </tr>`).join('');
    }

    let oldRowKeys = [];        // the drawn rows, by position (names are typed by users: never put in onclick)
    function drawOldRows() {
        const groups = new Map();
        chosenVouchers().forEach(v => {
            const counted = new Set();
            v.rows.forEach(r => {
                const key = keyOf(r.description);
                if (!groups.has(key)) groups.set(key, { name: r.description, count: 0, min: Infinity, max: 0 });
                const g = groups.get(key);
                if (!counted.has(key)) { g.count++; counted.add(key); }
                g.min = Math.min(g.min, r.amount);
                g.max = Math.max(g.max, r.amount);
            });
        });
        oldRowKeys = Array.from(groups.keys()).sort((a, b) => groups.get(b).count - groups.get(a).count);
        $('bv-old-rows').innerHTML = oldRowKeys.map((key, i) => {
            const g = groups.get(key);
            const e = oldRowEdits[key] || { description: '', period: '', amount: '', discount: '', remove: false };
            const field = (name, type, placeholder) =>
                `<input type="${type}" ${type === 'number' ? 'min="0"' : ''} class="iev-input" value="${escapeHtml(String(e[name]))}"
                    placeholder="${escapeHtml(placeholder)}" ${e.remove ? 'disabled' : ''} oninput="bvOldInput(${i},'${name}',this.value)">`;
            const amounts = g.min === g.max ? rs(g.min) : `${rs(g.min)} to ${rs(g.max)}`;
            return `<tr class="iev-row ${e.remove ? 'bv-removed' : ''}">
                <td>${field('description', 'text', g.name || '(no description)')}<span class="bv-count">on ${plural(g.count)}, ${amounts}</span></td>
                <td>${field('period', 'text', 'Same period')}</td>
                <td>${field('amount', 'number', 'Same amount')}</td>
                <td>${field('discount', 'number', 'Same discount')}</td>
                <td class="iev-row-actions"><button type="button" class="bv-remove-btn" onclick="bvToggleRemove(${i})">${e.remove ? 'Keep' : 'Remove'}</button></td>
            </tr>`;
        }).join('') || '<tr><td colspan="5" class="bv-hint">No rows here.</td></tr>';
    }

    function drawPreview() {
        const list = chosenVouchers(), form = readForm(), problem = formProblem(form, list);
        const el = $('bv-preview');
        el.classList.toggle('is-error', !!problem);
        $('bv-apply').disabled = problem !== null || saving;
        $('bv-apply-text').textContent = `Save ${plural(list.length)}`;
        if (problem) { el.textContent = problem; return; }
        if (problem === '') { el.textContent = 'Add a row or make a change to see the new total.'; return; }
        const before = list.reduce((t, v) => t + v.total, 0);
        const after = list.reduce((t, v) => t + changedVoucher(v, form).total, 0);
        el.textContent = `Total of ${plural(list.length)}: ${rs(before)} → ${rs(after)}`;
    }

    function bvPreviewSoon() {
        clearTimeout(previewTimer);
        $('bv-apply').disabled = true;      // until the new numbers are checked
        previewTimer = setTimeout(drawPreview, 200);
    }

    /* ── Window ────────────────────────────────────────────────────────────── */

    window.openBulkVoucherModal = function (className) {
        if (saving) return;
        openMonth = getCurrentFeeMonthKey();
        vouchers = studentsWithVoucher(ALL_FEE_CLASSES_KEY).map(readVoucher);
        if (!vouchers.length) { showFinanceToast('Generate the monthly fees first.', 'info'); return; }
        newRows = [{ description: '', period: '', amount: '', discount: '' }];
        oldRowEdits = {};
        ['bv-arrears-mode', 'bv-arrears', 'bv-note-mode', 'bv-note'].forEach(id => { $(id).value = ''; });
        $('bv-skip-paid').checked = false;
        $('bv-month').textContent = getCurrentFeeMonthLabel();
        drawClasses(className);
        drawNewRows();
        bvModeChanged();
        bvClassChanged();
        $('bv-modal').style.display = 'flex';
        $('bv-modal').querySelector('.iev-scroll').scrollTop = 0;
    };
    window.closeBulkVoucherModal = function () {
        clearTimeout(previewTimer);
        $('bv-modal').style.display = 'none';
    };

    function bvScopeChanged() { drawScopeNote(); drawOldRows(); drawPreview(); }
    function bvClassChanged() { drawSections(); bvScopeChanged(); }
    function bvModeChanged() {
        $('bv-arrears').style.display = $('bv-arrears-mode').value ? '' : 'none';
        $('bv-note').style.display = $('bv-note-mode').value === 'set' ? '' : 'none';
        drawPreview();
    }

    window.bvScopeChanged = bvScopeChanged;
    window.bvClassChanged = bvClassChanged;
    window.bvModeChanged = bvModeChanged;
    window.bvPreviewSoon = bvPreviewSoon;
    window.bvRowInput = (i, field, value) => { if (newRows[i]) { newRows[i][field] = value; bvPreviewSoon(); } };
    window.bvAddRow = function () {
        newRows.push({ description: '', period: '', amount: '', discount: '' });
        drawNewRows();
        const last = $('bv-new-rows').querySelector('tr:last-child input');
        if (last) last.focus();
    };
    window.bvDeleteRow = function (i) {
        newRows.splice(i, 1);
        if (!newRows.length) newRows.push({ description: '', period: '', amount: '', discount: '' });
        drawNewRows();
        drawPreview();
    };
    const editOf = i => oldRowEdits[oldRowKeys[i]]
        || (oldRowEdits[oldRowKeys[i]] = { description: '', period: '', amount: '', discount: '', remove: false });
    window.bvOldInput = (i, field, value) => { editOf(i)[field] = value; bvPreviewSoon(); };
    window.bvToggleRemove = i => { const e = editOf(i); e.remove = !e.remove; drawOldRows(); drawPreview(); };

    /* ── Saving ────────────────────────────────────────────────────────────── */

    /** The student as it must be stored; the cached one stays untouched until the server has it. */
    function editedStudent(v, form) {
        const c = changedVoucher(v, form);
        const s = Object.assign({}, v.student);
        if (c.touched) {
            s.otherFeesData = JSON.stringify(c.rows);
            s.voucherCustomFees = true;
            s.voucherCustomFeesMonth = openMonth;
            s.voucherBulkDiscount = v.bulkDiscount;
        }
        s.arrears = c.arrears;
        if (form.noteMode === 'set') s.voucherNote = form.note;
        if (form.noteMode === 'clear') s.voucherNote = '';
        return s;
    }

    async function saveStudents(students) {
        const items = students.map(s => {
            const copy = Object.assign({}, s);
            delete copy.photo; delete copy.certData; delete copy.feePayments;    // same as saveStudentsCache()
            return copy;
        });
        const res = await _backendSave(STUDENTS_API_BASE, '', 'PUT', { items });
        return !!res && Number(res.saved) === items.length;
    }

    /** Saves the given work and returns what could not be saved, in the same shape.
     *  students = not changed yet; jobs = ledger totals still to send; listUnsaved = voucher list. */
    async function savePass(work, form) {
        const left = { students: [], jobs: [], listUnsaved: false };
        const records = getGeneratedVouchers();
        const recordOf = new Map(records.filter(r => r.monthKey === openMonth).map(r => [String(r.studentId), r]));
        let listChanged = work.listUnsaved, done = 0;

        const sendLedger = async jobs => {
            for (let i = 0; i < jobs.length; i += LEDGER_AT_ONCE) {
                await Promise.all(jobs.slice(i, i + LEDGER_AT_ONCE).map(async job => {
                    const rec = await _backendSave(API_BASE, '/generate-voucher', 'POST', job.payload);
                    if (rec) _onVoucherSavedOnServer(job.hasAdvance, rec); else left.jobs.push(job);
                }));
            }
        };

        await sendLedger(work.jobs);
        for (let from = 0; from < work.students.length; from += STUDENTS_PER_SAVE) {
            const group = work.students.slice(from, from + STUDENTS_PER_SAVE);
            const edited = group.map(s => editedStudent(readVoucher(s), form));
            if (await saveStudents(edited)) {
                const byId = new Map(edited.map(s => [idOf(s), s]));
                _studentsCache = _studentsCache.map(s => byId.get(idOf(s)) || s);
                listChanged = true;
                await sendLedger(edited.map(s => {
                    const record = recordOf.get(idOf(s));
                    return record ? applyVoucherEditToRecord(record, s, idOf(s), openMonth) : null;
                }).filter(Boolean));
            } else {
                left.students.push(...group);
            }
            done += group.length;
            updateProgressModal(done, work.students.length);
        }
        if (listChanged) {
            saveGeneratedVouchers(records);
            left.listUnsaved = !(await _generatedVouchersSaveChain);
        }
        return left;
    }

    window.bvApply = async function () {
        if (saving) return;
        clearTimeout(previewTimer);
        drawPreview();
        const form = readForm(), list = chosenVouchers();
        if (formProblem(form, list) !== null) return;

        const place = isAllFeeClasses($('bv-class').value) ? 'All Classes'
            : $('bv-class').value + ($('bv-section').value ? `, Section ${$('bv-section').value}` : '');
        const twice = form.rows.filter(r => list.some(v => v.rows.some(o => keyOf(o.description) === keyOf(r.description))));
        const ok = await ssConfirm(
            `${place}\n${$('bv-preview').textContent}`
            + (twice.length ? `\n\nAlready on some of these vouchers and will be added again: ${twice.map(r => r.description).join(', ')}` : ''),
            { title: `Change ${plural(list.length)}?`, confirmLabel: 'Save', danger: twice.length > 0 });
        if (!ok || saving) return;
        if (getCurrentFeeMonthKey() !== openMonth) {
            closeBulkVoucherModal();
            showFinanceToast('The fee month changed while this was open. Please open it again.', 'error');
            return;
        }

        saving = true;
        _bulkVoucherSaving = true;
        _bulkVoucherEpoch++;
        _generatedVouchersSaveInFlight++;
        closeBulkVoucherModal();
        openProgressModal('Updating Vouchers…');
        const ids = new Set(list.map(v => idOf(v.student)));
        try {
            // Work from what is on file now, not from when the window was opened.
            const targets = getRealStudents().filter(s => ids.has(idOf(s)));
            let left = await savePass({ students: targets, jobs: [], listUnsaved: false }, form);
            // Only what failed is sent again: running the whole edit twice would add the rows twice.
            while (left.students.length || left.jobs.length || left.listUnsaved) {
                closeProgressModal();
                const missed = left.students.length;
                const again = await ssConfirm(missed
                    ? `${plural(targets.length - missed)} saved, ${missed} could not be saved. Check the internet connection, then try the remaining ones again.`
                    : 'The vouchers were changed, but some totals did not reach the server. Check the internet connection, then try again.',
                    { title: 'Not everything was saved', confirmLabel: 'Try again', cancelLabel: 'Stop here', danger: false });
                if (!again) break;
                openProgressModal('Updating Vouchers…');
                left = await savePass(left, form);
            }
            const missed = left.students.length;
            if (missed) {
                const names = left.students.slice(0, 5).map(s => s.fullName).join(', ');
                showFinanceToast(`${plural(targets.length - missed)} updated. Not changed: ${names}${missed > 5 ? ` and ${missed - 5} more` : ''}.`, 'error');
            } else if (left.jobs.length || left.listUnsaved) {
                showFinanceToast('Vouchers updated, but some totals did not reach the server.', 'error');
            } else {
                showFinanceToast(`${place}: ${plural(targets.length)} updated.`, 'success');
            }
        } catch (e) {
            console.error('Edit Vouchers Together:', e);
            showFinanceToast('Something went wrong while saving. Please check the vouchers before trying again.', 'error');
        } finally {
            saving = false;
            _bulkVoucherSaving = false;
            _bulkVoucherEpoch++;
            _generatedVouchersSaveInFlight--;
            closeProgressModal();
        }
        await refreshStudentFeeStatusCache();
        renderClassCardGrid();
        if (currentFeeClassName) renderFees(currentFeeClassName);
    };

    /* ── Buttons: shown once vouchers exist for this month ─────────────────── */

    function showButtons() {
        const show = (id, on) => { const b = $(id); if (b) b.style.display = on ? '' : 'none'; };
        show('btn-bulk-edit-global', studentsWithVoucher(ALL_FEE_CLASSES_KEY).length > 0);
        show('btn-bulk-edit-class', !!currentFeeClassName && studentsWithVoucher(currentFeeClassName).length > 0);
    }
    // Both run after every generate, class change and live refresh.
    const headerBefore = window.updateFeeStatsHeader, classBefore = window.updateClassFeeStats;
    window.updateFeeStatsHeader = function () { headerBefore.apply(this, arguments); showButtons(); };
    window.updateClassFeeStats = function () { classBefore.apply(this, arguments); showButtons(); };
})();
