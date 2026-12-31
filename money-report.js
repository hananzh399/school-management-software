/* ============================================================================
   INCOME / EXPENSE REPORT — Fees & Finance > Other Income & Expenses > View Records
   ----------------------------------------------------------------------------
   "Print / Share" on both record pages opens a report of one day or one month as
   A4 pages. The same pages are printed, or sent as pictures to WhatsApp and other
   apps, so all of them look the same. The look is in money-report.css.

   Nothing is changed here: the records are only read. Which records belong to a day
   or month follows renderExpensesTable() in manage-finance.js, so the report always
   agrees with the table. Loaded after manage-finance.js and salary-slip.js.
   ============================================================================ */
(function () {
    'use strict';

    const el = id => document.getElementById(id);
    const esc = v => escapeHtml(String(v == null ? '' : v));
    const num = v => Number(v) || 0;
    const rs = v => {
        const n = Math.round(num(v) * 100) / 100;
        return 'Rs. ' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
    };
    const sum = list => list.reduce((t, e) => t + num(e.amount), 0);
    const px = mm => mm * 96 / 25.4;
    const text = (key, english) => _otherMoneyText('fin.' + key, english);

    const PAGE = { w: 210, h: 297, pad: 12, foot: 9, spare: 8 };      // mm; spare: the 4 mm bar on top, and print text can come out slightly taller
    const KINDS = {
        income: { title: 'Income Report', one: 'Income', total: 'Total Income', col: 'Income From', none: 'No income recorded' },
        expense: { title: 'Expense Report', one: 'Expense', total: 'Total Expenses', col: 'Expense Of', none: 'No expenses recorded' }
    };

    let _view = null;        // { kind, mode: 'daily' | 'monthly', day, month, pages }
    let _busy = false;

    /* ── Records ───────────────────────────────────────────────────────────── */

    /** 'YYYY-MM-DD' of a record, or ''. Older records only have the "M/D/YYYY" text. */
    function dayOf(e) {
        const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(e.date || '');
        if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
        return /^\d{4}-\d{2}-\d{2}$/.test(e.isoDate || '') ? e.isoDate : '';
    }
    /** A record without a month counts in the current one, as in the table. */
    const monthOf = e => e.monthKey || getCurrentMonthKey();

    function records() {
        const all = OTHER_MONEY[_view.kind].list();
        const list = _view.mode === 'daily' ? all.filter(e => dayOf(e) === _view.day) : all.filter(e => monthOf(e) === _view.month);
        return list.map((e, i) => ({ e, i, day: dayOf(e) }))
            .sort((a, b) => a.day.localeCompare(b.day) || a.i - b.i).map(x => x.e);
    }

    const showDate = (iso, opt) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d || 1).toLocaleDateString('en-GB', opt);
    };
    const dayName = iso => iso ? showDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'No date';
    const monthName = key => showDate(key, { month: 'long', year: 'numeric' });
    const periodName = () => _view.mode === 'daily' ? dayName(_view.day) : monthName(_view.month);

    /* ── The report ────────────────────────────────────────────────────────── */

    function buildReport(list) {
        const k = KINDS[_view.kind], cfg = _latefeeConfigCache || {}, school = getSchoolIdentity();
        const daily = _view.mode === 'daily';
        const contact = [cfg.schoolAddress, cfg.schoolPhone && 'Ph: ' + cfg.schoolPhone].filter(v => String(v || '').trim());
        const days = [];
        list.forEach(e => {
            const day = dayOf(e), last = days[days.length - 1];
            if (last && last.day === day) last.items.push(e); else days.push({ day, items: [e] });
        });
        const top = list.reduce((m, e) => Math.max(m, num(e.amount)), 0);
        const tile = (label, value) => `<div class="mr-tile"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
        const entries = n => `${n} ${n === 1 ? 'entry' : 'entries'}`;

        const lines = [];
        let sr = 0;
        days.forEach(d => {
            let again = '';
            if (!daily) {
                const head = note => `<tr class="mr-day"><td colspan="3">${esc(dayName(d.day))} <span>(${note})</span></td><td class="mr-num">${rs(sum(d.items))}</td></tr>`;
                again = head('continued');
                lines.push({ group: true, html: head(entries(d.items.length)) });
            }
            d.items.forEach(e => {
                sr++;
                lines.push({ again, html: `<tr class="${sr % 2 ? '' : 'mr-alt'}"><td class="mr-sr">${sr}</td><td class="mr-time">${esc(e.time || '—')}</td>
                    <td class="mr-what" dir="auto">${esc(e.description || '—')}</td><td class="mr-num">${rs(e.amount)}</td></tr>` });
            });
        });
        if (!list.length) lines.push({ html: `<tr><td colspan="4" class="mr-none">${k.none} ${daily ? 'on this date' : 'in this month'}.</td></tr>` });

        return {
            head: `<div class="mr-head">
                    ${school.logo ? `<img class="mr-logo" src="${esc(school.logo)}" alt="">` : ''}
                    <div class="mr-school"><h2 dir="auto">${esc(school.name)}</h2>${contact.length ? `<p dir="auto">${contact.map(esc).join(' &nbsp;|&nbsp; ')}</p>` : ''}</div>
                    <div class="mr-title"><b>${k.title}</b><span>${daily ? 'Daily' : 'Monthly'}</span></div>
                </div>
                <div class="mr-period"><span>${daily ? 'Date' : 'Month'}</span><b>${esc(periodName())}</b></div>
                <div class="mr-tiles"><div class="mr-tile mr-main"><span>${k.total}</span><b>${rs(sum(list))}</b></div>
                    ${tile('Entries', list.length)}${daily ? '' : tile('Days with Entries', days.length)}${tile('Highest ' + k.one, rs(top))}</div>`,
            thead: `<thead><tr><th class="mr-sr">Sr</th><th class="mr-time">Time</th><th class="mr-what">${k.col}</th><th class="mr-num">Amount</th></tr></thead>`,
            lines,
            end: `<div class="mr-total"><span>${k.total} <small dir="ltr">${esc(periodName())}</small></span><b>${rs(sum(list))}</b></div>
                <div class="mr-signs"><div>Prepared By</div><div>Principal</div></div>`
        };
    }

    /** Shares the rows out over A4 pages. Everything is measured off-screen first. */
    function layoutPages(r) {
        const cls = `mr-page mr-${_view.kind}`;
        const host = document.createElement('div');
        host.className = 'mr-offscreen';
        host.innerHTML = `<div class="${cls}" style="height:auto"><div>${r.head}</div><table class="mr-table">${r.thead}<tbody>${r.lines.map(l => l.html).join('')}</tbody></table><div class="mr-endbox">${r.end}</div></div>`;
        document.body.appendChild(host);
        try {
            const page = host.firstElementChild, table = page.querySelector('table');
            const h = n => n.getBoundingClientRect().height;
            const heights = Array.from(table.tBodies[0].rows).map(h);
            const headH = h(page.children[0]), theadH = h(table.tHead), endH = h(page.querySelector('.mr-endbox'));
            const groupH = heights[r.lines.findIndex(l => l.group)] || 0;
            const room = px(PAGE.h - 2 * PAGE.pad - PAGE.foot - PAGE.spare) - theadH;
            const pages = [];
            let rows = [], used = headH;
            r.lines.forEach((line, i) => {
                // A day's heading is never left alone at the bottom, and the total never stands on a page without a row.
                const need = heights[i] + (line.group ? heights[i + 1] : 0) + (i === r.lines.length - 1 ? endH : 0);
                if (rows.length && used + need > room) {
                    pages.push(rows);
                    rows = []; used = 0;
                    if (line.again) { rows.push(line.again); used += groupH; }
                }
                rows.push(line.html);
                used += heights[i];
            });
            pages.push(rows);
            const printed = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
            return pages.map((list, i) => `<div class="${cls}">${i ? '' : r.head}
                <table class="mr-table">${r.thead}<tbody>${list.join('')}</tbody></table>${i === pages.length - 1 ? r.end : ''}
                <div class="mr-foot"><span>Printed ${esc(printed)}</span><span>Page ${i + 1} of ${pages.length}</span></div></div>`);
        } finally { host.remove(); }
    }

    /* ── Window ────────────────────────────────────────────────────────────── */

    function draw() {
        if (!_view) return;
        const list = records();
        _view.count = list.length;
        _view.pages = layoutPages(buildReport(list));
        el('mr-pages').innerHTML = _view.pages.map(p => `<div class="mr-paper">${p}</div>`).join('');
        el('mr-daily').classList.toggle('active', _view.mode === 'daily');
        el('mr-monthly').classList.toggle('active', _view.mode === 'monthly');
        el('mr-day').hidden = _view.mode !== 'daily';
        el('mr-month').hidden = _view.mode !== 'monthly';
        lock();
        fit();
    }
    /** Nothing to print or send when the period is empty, or while a picture is being made. */
    function lock() { document.querySelectorAll('.mr-actions button').forEach(b => { b.disabled = _busy || !_view || !_view.count; }); }

    /** Shrinks the pages to the width of the window. Print and pictures use the full-size pages. */
    function fit() {
        if (!_view) return;
        const box = el('mr-pages');
        const scale = Math.min(1, (box.clientWidth - 24) / px(PAGE.w));
        box.querySelectorAll('.mr-paper').forEach(p => {
            p.style.width = px(PAGE.w) * scale + 'px';
            p.style.height = px(PAGE.h) * scale + 'px';
            p.firstElementChild.style.transform = `scale(${scale})`;
        });
    }
    window.addEventListener('resize', fit);

    /** Every month that has a record, and always the current one. Newest first. */
    function fillMonths() {
        const months = new Set(OTHER_MONEY[_view.kind].list().map(monthOf).filter(k => /^\d{4}-\d{2}$/.test(k)));
        months.add(getCurrentMonthKey());
        months.add(_view.month);
        el('mr-month').innerHTML = [...months].sort().reverse().map(k => `<option value="${k}">${esc(monthName(k))}</option>`).join('');
        el('mr-month').value = _view.month;
    }

    /** Opens with the period the table is showing. */
    async function openMoneyReport(kind) {
        if (_busy) return;
        const m = OTHER_MONEY[kind];
        const view = _view = {
            kind, mode: m.daily ? 'daily' : 'monthly', month: getCurrentMonthKey(),
            day: (m.daily && el(m.view + 'daily-date').value) || todayIsoDate()
        };
        el('mr-heading').textContent = text(kind + 'Report', KINDS[kind].title);
        el('mr-day').value = view.day;
        fillMonths();
        el('money-report').style.display = 'flex';
        draw();
        // Entries made on another device meanwhile.
        const latest = await _backendGet(API_BASE, ENDPOINTS[m.endpoint]);
        if (Array.isArray(latest)) { m.keep(latest); renderExpensesTable(kind); }
        if (_view !== view) return;
        if (!Array.isArray(latest)) { showFinanceToast('Could not check for new records. Showing the ones already loaded.', 'info'); return; }
        if (_busy) return;
        fillMonths();
        draw();
    }
    function closeMoneyReport() { _view = null; el('money-report').style.display = 'none'; el('mr-pages').innerHTML = ''; }

    function setMoneyReportMode(mode) { if (_view && !_busy) { _view.mode = mode; draw(); } }
    function pickMoneyReportPeriod() {
        if (!_view || _busy) return;
        if (el('mr-day').value) _view.day = el('mr-day').value; else el('mr-day').value = _view.day;
        _view.month = el('mr-month').value;
        draw();
    }

    /* ── Print ─────────────────────────────────────────────────────────────── */

    const loaded = root => Promise.all(Array.from(root.querySelectorAll('img')).map(i => i.decode ? i.decode().catch(() => {}) : null));

    async function printMoneyReport() {
        if (!_view || _busy || !_view.count) return;
        const area = el('voucher-print-area');
        area.innerHTML = `<div class="mr-print">${_view.pages.join('')}</div>`;
        preparePrintLayout();                               // takes off what an earlier voucher print left on the print area
        let page = el('pv-dynamic-page-style');             // shared with the vouchers, which set their own page again
        if (!page) {
            page = document.createElement('style');
            page.id = 'pv-dynamic-page-style';
            document.head.appendChild(page);
        }
        page.textContent = '@media print { @page { size: A4 portrait !important; margin: 0 !important; } }';
        await loaded(area);
        setTimeout(() => window.print(), 100);
    }

    /* ── Pictures ──────────────────────────────────────────────────────────── */

    /** One PNG for each page. A report of one page is cut below its last line, so the picture has no empty paper. */
    async function makePictures(view) {
        await SlipTools.loadHtml2canvas();
        const base = `${KINDS[view.kind].title} ${view.mode === 'daily' ? view.day : monthName(view.month)}`.replace(/[^\p{L}\p{N}]+/gu, '-');
        const files = [], host = document.createElement('div');
        host.className = 'mr-offscreen';
        document.body.appendChild(host);
        try {
            for (let i = 0; i < view.pages.length; i++) {
                el('mr-status').textContent = view.pages.length > 1 ? `Making picture ${i + 1} of ${view.pages.length}…` : 'Making picture…';
                host.innerHTML = view.pages[i];
                const node = host.firstElementChild;
                if (view.pages.length === 1) node.style.height = 'auto';
                await loaded(host);
                const canvas = await html2canvas(node, {
                    scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 8000,
                    ignoreElements: n => document.body.contains(n) && !(n === node || node.contains(n) || n.contains(node))
                });
                const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
                if (!blob) throw new Error('empty picture');
                files.push({ blob, name: base + (view.pages.length > 1 ? `-Page-${i + 1}` : '') + '.png' });
            }
        } finally { host.remove(); }
        return files;
    }

    async function download(files) {
        for (const f of files) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(f.blob);
            a.download = f.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            await new Promise(r => setTimeout(r, 300));      // browsers drop downloads started at the same moment
        }
    }

    /** A web page on a computer cannot hand pictures to WhatsApp: one is copied, more are saved. The user pastes or attaches them. */
    async function whatsappFromComputer(files, message) {
        let copied = false;
        if (files.length === 1) {
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0].blob })]);
                copied = true;
            } catch (e) { /* no clipboard here: save it instead */ }
        }
        if (!copied) await download(files);
        const ok = await ssConfirm(copied
            ? 'The picture is copied. In WhatsApp choose the person, press Ctrl+V to add it, then press Send.'
            : `${files.length === 1 ? 'The picture was' : files.length + ' pictures were'} saved to your Downloads. In WhatsApp choose the person, attach ${files.length === 1 ? 'it' : 'them'}, then press Send.`,
            { title: 'Report is ready', confirmLabel: 'Open WhatsApp', danger: false });
        if (ok) window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener');
    }

    /** how: 'whatsapp' | 'share' | 'save' */
    async function sendMoneyReport(how) {
        if (!_view || _busy || !_view.count) return;
        const view = _view, k = KINDS[view.kind];
        const title = `${k.title} — ${periodName()}`;
        const message = [`*${k.title}* — ${getSchoolIdentity().name}`, `${view.mode === 'daily' ? 'Date' : 'Month'}: ${periodName()}`, `${k.total}: ${rs(sum(records()))}`].join('\n');
        _busy = true;
        lock();
        try {
            const files = await makePictures(view);
            el('mr-status').textContent = '';
            if (_view !== view) return;                      // closed meanwhile
            const phone = !SlipTools.onComputer();
            if (how === 'whatsapp' && !phone) { await whatsappFromComputer(files, message); return; }
            if (how === 'save' && !SoftSchoolShare.isNative()) {
                await download(files);
                showFinanceToast(files.length === 1 ? 'Picture saved.' : `${files.length} pictures saved.`, 'success');
                return;
            }
            const r = await SoftSchoolShare.shareBlobs(files, { title, text: how === 'whatsapp' ? message : title, whatsapp: how === 'whatsapp' });
            if (r === 'shared') showFinanceToast('Report shared.', 'success');
            else if (r === 'saved') showFinanceToast('This browser cannot send pictures by itself. The report was downloaded: attach it in WhatsApp or email.', 'info');
        } catch (e) {
            console.error('Money report:', e);
            showFinanceToast('Could not make the picture. Check the internet connection and try again.', 'error');
        } finally {
            _busy = false;
            el('mr-status').textContent = '';
            lock();
        }
    }

    Object.assign(window, { openMoneyReport, closeMoneyReport, setMoneyReportMode, pickMoneyReportPeriod, printMoneyReport, sendMoneyReport });
})();
