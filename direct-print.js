/* ============================================================================
   DIRECT PRINT — print on a chosen printer without the browser's print window
   ----------------------------------------------------------------------------
   Chrome and Edge do not let a page see the printers. QZ Tray (https://qz.io), a
   small program on the school's computer, does; qz-tray.js talks to it.

     DirectPrint.mountSwitch(box)              "Use multiple printers" in Settings
     DirectPrint.mountPicker(box, kind)        the printer choice in Settings
     DirectPrint.print(kind, {...})            true = sent to the chosen printer,
                                               false = use window.print() as before

   Nothing here is used until "Use multiple printers" is switched on; until then every
   print opens the browser's print window, as it always did.

   kind: 'voucher' | 'feeReceipt' | 'salarySlip'. Switch and choice are kept on THIS
   computer only (its printers are its own), never on the server.

   The page is drawn exactly as Chrome would print it (the @media print styles in
   a hidden frame), one picture per sheet of paper, and those pictures are sent.
   Setting up QZ Tray and the certificate: PRINTING_SETUP.md in the backend.
   ============================================================================ */
(function () {
    'use strict';

    const STORE = 'softschool_printers';
    const API = 'https://thesoftschool.com/api/finance';
    const MM = 96 / 25.4;                                   // CSS pixels in one millimetre
    const A4 = { w: 210, h: 297, margin: 12 };              // margin: PV_MARGIN_MM, and the slips' own 12 mm
    const ROLL_PRINTABLE = { 80: 72, 58: 48 };              // what a thermal head can really print, in mm
    const PAGES_PER_JOB = 4;

    const T = (key, english, vars) => {
        let s = english;
        try { if (window.AdminI18n && AdminI18n.has('dp.' + key)) s = AdminI18n.t('dp.' + key); } catch (e) { /* English */ }
        return s.replace(/\{(\w+)\}/g, (m, n) => vars && n in vars ? vars[n] : m);
    };
    const esc = v => SSX.esc(String(v == null ? '' : v));
    const say = (message, type) => { if (typeof showFinanceToast === 'function') showFinanceToast(message, type); };

    /** Phones and the Android app print through their own print screen. */
    const possible = () => !(window.SoftSchoolShare && SoftSchoolShare.isNative && SoftSchoolShare.isNative())
        && !window.matchMedia('(pointer: coarse) and (max-width: 1000px)').matches;

    /* ── The choice, on this computer ──────────────────────────────────────── */

    function choices() {
        try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
    }
    const chosen = kind => String(choices()[kind] || '');
    const isOn = () => choices().on === true;
    /** key: a kind (value = printer name) or 'on' (true / false). Switching off keeps the chosen printers. */
    function choose(key, value) {
        const all = choices();
        if (value) all[key] = value; else delete all[key];
        localStorage.setItem(STORE, JSON.stringify(all));
    }

    /* ── QZ Tray ───────────────────────────────────────────────────────────── */

    const scripts = {};
    function loadScript(src) {
        return scripts[src] || (scripts[src] = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = () => { delete scripts[src]; s.remove(); reject(new Error('could not load ' + src)); };
            document.head.appendChild(s);
        }));
    }

    let certificate = null;     // what the server answered; null = not asked yet
    async function loadCertificate() {
        if (certificate) return certificate;
        try {
            const r = await fetch(API + '/print-certificate');
            if (r.ok) return (certificate = await r.json());
        } catch (e) { /* offline: print unsigned */ }
        return { configured: false };
    }

    let connecting = null;
    function connect() {
        if (window.qz && qz.websocket.isActive()) return Promise.resolve();
        return connecting || (connecting = (async () => {
            await loadScript('qz-tray.js?v=2.3.0');
            const cert = await loadCertificate();
            qz.security.setCertificatePromise(resolve => resolve(cert.configured ? cert.certificate : undefined));
            qz.security.setSignatureAlgorithm('SHA512');
            qz.security.setSignaturePromise(hash => (resolve, reject) => {
                if (!cert.configured) { resolve(); return; }
                fetch(API + '/print-sign', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: hash })
                }).then(r => r.ok ? r.json() : Promise.reject(new Error('the server did not sign the print request')))
                    .then(j => resolve(j.signature), reject);
            });
            await qz.websocket.connect({ retries: 1, delay: 1 });
        })().finally(() => { connecting = null; }));
    }

    async function listPrinters() {
        await connect();
        const found = await qz.printers.find();
        let usual = '';
        try { usual = await qz.printers.getDefault() || ''; } catch (e) { /* none set */ }
        return { names: [].concat(found).filter(Boolean).sort((a, b) => a.localeCompare(b)), usual };
    }

    /* ── Drawing the pages ─────────────────────────────────────────────────── */

    /** This page's styles as they apply on paper: print rules always on, screen-only rules left out. */
    function paperStyles() {
        const out = [];
        const walk = rules => Array.from(rules).map(rule => {
            if (rule.type === CSSRule.PAGE_RULE) return '';
            if (rule.type !== CSSRule.MEDIA_RULE) return rule.cssText;
            const media = rule.media.mediaText;
            if (/\bprint\b/.test(media)) return walk(rule.cssRules);
            return /\bscreen\b/.test(media) ? '' : `@media ${media}{${walk(rule.cssRules)}}`;
        }).join('\n');
        Array.from(document.styleSheets).forEach(sheet => {
            if (sheet.disabled) return;
            let rules;
            try { rules = sheet.cssRules; } catch (e) { rules = null; }      // another site's file (icons, fonts)
            if (rules) out.push(`<style>${walk(rules).replace(/<\/style/gi, '')}</style>`);
            else if (sheet.href) out.push(`<link rel="stylesheet" href="${esc(sheet.href)}">`);
        });
        return out.join('');
    }

    async function openPaper(area, widthMm) {
        const frame = document.createElement('iframe');
        frame.setAttribute('aria-hidden', 'true');
        frame.style.cssText = `position:fixed;left:-20000px;top:0;border:0;width:${widthMm}mm;height:1200px;`;
        document.body.appendChild(frame);
        const doc = frame.contentDocument;
        const html = document.documentElement;
        doc.open();
        doc.write(`<!DOCTYPE html><html${Array.from(html.attributes).map(a => ` ${a.name}="${esc(a.value)}"`).join('')}><head><base href="${esc(document.baseURI)}">${paperStyles()}
            <style>html,body{margin:0!important;padding:0!important;min-height:0!important;background:#fff!important;}
            #voucher-print-area{width:100%!important;margin:0!important;}</style></head><body></body></html>`);
        doc.close();
        doc.body.appendChild(doc.importNode(area, true));
        await Promise.all(Array.from(doc.querySelectorAll('link')).map(l => l.sheet ? null
            : new Promise(done => { l.onload = l.onerror = done; setTimeout(done, 5000); })));
        try { await doc.fonts.ready; } catch (e) { /* use what is there */ }
        await Promise.all(Array.from(doc.images).map(i => i.decode ? i.decode().catch(() => {}) : null));
        const sheet = doc.getElementById('voucher-print-area');
        keepStyles(sheet, frame.contentWindow);
        return { frame, area: sheet };
    }

    const KEEP = ['display', 'order', 'flex-grow', 'flex-shrink', 'flex-basis', 'text-align', 'white-space', 'font-weight',
        'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left'];
    /** html2canvas turns ::before / ::after into real elements, so rules like td:last-child stop matching the
     *  cells beside them. Those cells get their present look written on them first. */
    function keepStyles(root, win) {
        const has = (node, which) => !/^(none|normal|)$/.test(win.getComputedStyle(node, which).content);
        const found = [];
        Array.from(root.querySelectorAll('*')).forEach(node => {
            if (!node.children.length || !(has(node, '::before') || has(node, '::after'))) return;
            Array.from(node.children).forEach(child => {
                const style = win.getComputedStyle(child);
                found.push([child, KEEP.map(name => style.getPropertyValue(name))]);
            });
        });
        found.forEach(([child, values]) => values.forEach((v, i) => child.style.setProperty(KEEP[i], v, 'important')));
    }

    /** Where the paper ends, top to bottom: [{ top, bottom }] in pixels. */
    function splitPages(area, win, pageHeight) {
        const zero = area.getBoundingClientRect().top;
        const all = Array.from(area.querySelectorAll('*'));
        const forced = v => /^(page|always|left|right)$/.test(v);
        const cuts = new Set();
        all.forEach(node => {
            const style = win.getComputedStyle(node);
            if (style.display === 'none') return;
            const box = node.getBoundingClientRect();
            if (forced(style.breakBefore)) cuts.add(Math.round(box.top - zero));
            if (forced(style.breakAfter)) cuts.add(Math.round(box.bottom - zero));
        });
        const ends = [...cuts, Math.ceil(area.scrollHeight)].sort((a, b) => a - b);
        // Places where a page that is too long may be cut: before a voucher copy or a table row.
        const gaps = all.filter(n => n.matches('.voucher-copy, .pv-copy-scale-wrap, .voucher-child-block, .voucher-footer, tr'))
            .map(n => Math.round(n.getBoundingClientRect().top - zero)).sort((a, b) => a - b);
        const pages = [];
        let top = 0;
        ends.forEach(end => {
            while (pageHeight && end - top > pageHeight + 2) {
                const fit = gaps.filter(g => g > top + 20 && g <= top + pageHeight).pop() || top + pageHeight;
                pages.push({ top, bottom: fit });
                top = fit;
            }
            if (end - top > 4) pages.push({ top, bottom: end });
            top = Math.max(top, end);
        });
        return pages;
    }

    /** Draws every sheet and hands it over: onPage({ image, w, h }) in mm, one at a time to keep memory low. */
    async function drawPages(area, { roll, landscape }, onPage) {
        const sheet = roll ? null : (landscape ? { w: A4.h, h: A4.w } : { w: A4.w, h: A4.h });
        const contentW = roll ? ROLL_PRINTABLE[roll] : sheet.w - 2 * A4.margin;
        const contentH = roll ? 0 : (sheet.h - 2 * A4.margin) * MM;
        const paper = await openPaper(area, contentW);
        try {
            const win = paper.frame.contentWindow, root = paper.area;
            const pages = splitPages(root, win, contentH);
            const parts = Array.from(root.children);
            const zero = root.getBoundingClientRect().top;
            const spots = parts.map(p => { const b = p.getBoundingClientRect(); return { top: b.top - zero, bottom: b.bottom - zero }; });
            const shown = parts.map(p => p.style.display);
            const scale = roll ? 16 / MM : 2.6;             // thermal: 16 dots per mm, twice what the head prints
            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                // Only this sheet's vouchers stay in the page, so a class of 60 is not redrawn 60 times over.
                let first = -1;
                parts.forEach((p, n) => {
                    const here = spots[n].bottom > page.top + 1 && spots[n].top < page.bottom - 1;
                    p.style.display = here ? shown[n] : 'none';
                    if (here && first < 0) first = n;
                });
                if (first < 0) continue;
                const now = parts[first].getBoundingClientRect().top - root.getBoundingClientRect().top;
                const height = page.bottom - page.top;
                const picture = await html2canvas(root, {
                    scale, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 8000,
                    x: 0, y: now + (page.top - spots[first].top), width: contentW * MM, height,
                    windowWidth: Math.round(contentW * MM)
                });
                let out = picture, w = contentW, h = height / MM;
                if (sheet) {                                 // put it on a whole A4 page, inside its margins
                    out = document.createElement('canvas');
                    out.width = Math.round(sheet.w * MM * scale);
                    out.height = Math.round(sheet.h * MM * scale);
                    const g = out.getContext('2d');
                    g.fillStyle = '#fff';
                    g.fillRect(0, 0, out.width, out.height);
                    g.drawImage(picture, Math.round(A4.margin * MM * scale), Math.round(A4.margin * MM * scale));
                    w = sheet.w; h = sheet.h;
                }
                await onPage({ image: out.toDataURL('image/png').split(',')[1], w, h, number: i + 1, count: pages.length });
            }
        } finally { paper.frame.remove(); }
    }

    /* ── Printing ──────────────────────────────────────────────────────────── */

    const NAMES = { voucher: 'Fee Vouchers', feeReceipt: 'Fee Receipt', salarySlip: 'Salary Slip' };
    let busy = false;

    async function send(printer, kind, roll, pages) {
        const config = qz.configs.create(printer, {
            jobName: 'SoftSchool ' + NAMES[kind], units: 'mm', size: { width: pages[0].w, height: pages[0].h },
            margins: 0, scaleContent: true, colorType: roll ? 'grayscale' : 'color',
            orientation: !roll && pages[0].w > pages[0].h ? 'landscape' : 'portrait'
        });
        await qz.print(config, pages.map(p => ({ type: 'pixel', format: 'image', flavor: 'base64', data: p.image })));
    }

    /**
     * Prints #voucher-print-area on the printer chosen for `kind`.
     * roll: 80 | 58 for thermal paper, 0 for A4. Resolves to false when nothing was sent and the
     * normal print window should open instead; true when it was sent (or partly sent and the user was told).
     */
    async function print(kind, { roll, landscape } = {}) {
        const printer = chosen(kind);
        if (!isOn() || !printer || !possible()) return false;
        if (busy) { say(T('busy', 'Still printing. Please wait.'), 'info'); return true; }
        busy = true;
        let sent = 0, total = 0;
        try {
            await connect();
            await qz.printers.find(printer);                // throws when it was removed or renamed
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
            say(T('sending', 'Printing on {printer}…', { printer }), 'info');
            let waiting = [];
            const flush = async () => { if (waiting.length) { await send(printer, kind, roll, waiting); sent += waiting.length; waiting = []; } };
            await drawPages(document.getElementById('voucher-print-area'), { roll, landscape }, async page => {
                total = page.count;
                waiting.push(page);
                // Every thermal slip is its own job: each has its own length, and the printer cuts after it.
                if (roll || waiting.length === PAGES_PER_JOB) await flush();
            });
            await flush();
            if (!sent) return false;
            say(T('sent', 'Sent to {printer}.', { printer }), 'success');
            return true;
        } catch (e) {
            console.error('Direct print:', e);
            if (sent) {                                     // opening the print window now would print these twice
                say(T('partly', 'Only {sent} of {total} pages were sent to {printer}. Check the printer before printing again.', { sent, total, printer }), 'error');
                return true;
            }
            say(T('fallback', 'Could not print on {printer}. Check that QZ Tray is running and the printer is on. Opening the normal print window.', { printer }), 'error');
            return false;
        } finally { busy = false; }
    }

    /* ── Printer choice in Settings ────────────────────────────────────────── */

    const pickers = [];         // [{ box, kind }]
    const switches = [];        // the same switch, shown on each page that prints
    let found = null;           // { names, usual } once QZ Tray answered
    let state = '';             // '' | 'looking' | 'missing'

    function draw() {
        switches.forEach(input => { input.checked = isOn(); });
        pickers.forEach(({ box, kind }) => {
            box.hidden = !isOn();
            if (box.hidden) { box.innerHTML = ''; return; }
            const mine = chosen(kind);
            const names = found ? found.names.slice() : [];
            const gone = !!(mine && found && !names.includes(mine));
            if (mine && !names.includes(mine)) names.unshift(mine);
            const status = state === 'looking' ? ['fa-spinner fa-spin', T('looking', 'Looking for printers…'), '']
                : state === 'missing' ? ['fa-triangle-exclamation', T('missing', 'QZ Tray was not found on this computer. Install it, start it, then press Find Printers. If the browser asks to connect to this device, press Allow.'), 'is-bad']
                : gone ? ['fa-triangle-exclamation', T('gone', 'The chosen printer is not on this computer any more.'), 'is-bad']
                : found ? ['fa-circle-check', T('ready', '{n} printers found on this computer.', { n: found.names.length }), 'is-good']
                : ['fa-circle-info', T('intro', 'Press Find Printers to see the printers of this computer. It needs QZ Tray, a small free program.'), ''];
            box.innerHTML = `
                <label class="dp-label" for="dp-${kind}">${esc(T('printer', 'Printer'))}</label>
                <div class="dp-row">
                    <select id="dp-${kind}" class="var-input" ${names.length ? '' : 'disabled'}>
                        <option value="">${esc(T('ask', 'Ask every time (normal print window)'))}</option>
                        ${names.map(n => `<option value="${esc(n)}"${n === mine ? ' selected' : ''}>${esc(n)}${found && n === found.usual ? ' — ' + esc(T('usual', 'computer default')) : ''}</option>`).join('')}
                    </select>
                    <button type="button" class="btn-outline" data-dp="find" ${state === 'looking' ? 'disabled' : ''}><i class="fas fa-rotate"></i> ${esc(T('find', 'Find Printers'))}</button>
                    ${mine && found && !gone ? `<button type="button" class="btn-outline" data-dp="test"><i class="fas fa-print"></i> ${esc(T('test', 'Test print'))}</button>` : ''}
                </div>
                <p class="dp-status ${status[2]}"><i class="fas ${status[0]}"></i> <span>${esc(status[1])}</span></p>
                ${state === 'missing' ? `<p class="dp-status"><a href="https://qz.io/download/" target="_blank" rel="noopener">${esc(T('get', 'Download QZ Tray'))}</a></p>` : ''}
                ${found && certificate && certificate.configured ? `<p class="dp-status"><a href="#" data-dp="cert">${esc(T('cert', 'Download certificate'))}</a> <span>${esc(T('certHint', 'If QZ Tray asks "Allow" when printing: right-click its icon beside the clock, open Advanced > Site Manager and drag this file into it. Once per computer.'))}</span></p>` : ''}
                ${found && certificate && !certificate.configured ? `<p class="dp-status"><i class="fas fa-circle-info"></i> <span>${esc(T('unsigned', 'QZ Tray will ask "Allow" for each print until the printing certificate is set up on the server.'))}</span></p>` : ''}
                <p class="dp-status"><span>${esc(T('local', 'Saved automatically, for this computer only.'))}</span></p>`;
        });
    }

    async function find() {
        if (state === 'looking') return;
        state = 'looking';
        draw();
        try { found = await listPrinters(); state = ''; }
        catch (e) { console.warn('QZ Tray:', e); found = null; state = 'missing'; }
        draw();
    }

    async function testPage(kind) {
        const button = pickers.find(p => p.kind === kind).box.querySelector('[data-dp="test"]');
        button.disabled = true;
        try {
            await connect();
            await qz.print(qz.configs.create(chosen(kind), { jobName: 'SoftSchool test', units: 'mm', margins: 5 }), [{
                type: 'pixel', format: 'image', flavor: 'base64', data: testPicture(chosen(kind))
            }]);
            showToast(T('sent', 'Sent to {printer}.', { printer: chosen(kind) }), 'success');
        } catch (e) {
            console.error('Test print:', e);
            showToast(T('testFailed', 'The test did not print. Check that the printer is on and has paper.'), 'error');
        } finally { button.disabled = false; }
    }
    function testPicture(printer) {
        const c = document.createElement('canvas');
        c.width = 560; c.height = 260;
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.strokeStyle = g.fillStyle = '#000'; g.lineWidth = 4; g.strokeRect(6, 6, 548, 248);
        g.textAlign = 'center';
        g.font = 'bold 40px Arial'; g.fillText('SoftSchool', 280, 80);
        g.font = '26px Arial'; g.fillText('Test print', 280, 130);
        g.font = '20px Arial'; g.fillText(printer.slice(0, 46), 280, 180);
        g.fillText(new Date().toLocaleString('en-GB'), 280, 215);
        return c.toDataURL('image/png').split(',')[1];
    }

    function mountSwitch(box) {
        if (!box || !possible()) return;
        box.classList.add('latefee-toggle-bar');
        box.innerHTML = `
            <div>
                <div class="toggle-label">${esc(T('multi', 'Use multiple printers'))}</div>
                <div class="toggle-sub">${esc(T('multiSub', 'On: choose a printer for vouchers, fee receipts and salary slips, and each one prints there by itself. Off: the normal print window opens every time. For this computer only.'))}</div>
            </div>
            <label class="toggle-switch">
                <input type="checkbox" aria-label="${esc(T('multi', 'Use multiple printers'))}">
                <span class="toggle-slider"></span>
            </label>`;
        const input = box.querySelector('input');
        switches.push(input);
        box.addEventListener('change', e => {
            e.stopPropagation();                            // not a school setting: nothing to send to the server
            choose('on', input.checked);
            draw();
            opened();
            if (typeof showBadge === 'function') showBadge();
        });
        draw();
    }

    function mountPicker(box, kind) {
        if (!box || !possible()) return;
        box.classList.add('dp-box');
        pickers.push({ box, kind });
        box.addEventListener('change', e => {
            e.stopPropagation();                            // not a school setting: nothing to send to the server
            if (e.target.tagName !== 'SELECT') return;
            choose(kind, e.target.value);
            draw();
            if (typeof showBadge === 'function') showBadge();
        });
        box.addEventListener('click', e => {
            const what = (e.target.closest('[data-dp]') || { dataset: {} }).dataset.dp;
            if (!what) return;
            e.preventDefault();
            if (what === 'find') find();
            if (what === 'test') testPage(kind);
            if (what === 'cert') {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([certificate.certificate + '\n'], { type: 'application/x-x509-ca-cert' }));
                a.download = 'softschool-printing.crt';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            }
        });
        draw();
    }

    /** Called when a page with a printer choice opens: looks by itself only where QZ Tray is already in use. */
    function opened() { if (isOn() && !found && pickers.some(p => chosen(p.kind))) find(); }

    window.DirectPrint = { print, mountSwitch, mountPicker, opened };
})();
