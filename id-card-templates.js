/* Shared staff + student ID card designs (300 x 476). Plain CSS + inline SVG so html2canvas captures them. */
(function () {
  const NAMES = ['Yellow swoosh', 'Light geometric', 'Dark gold', 'Clean wave'];
  const PAL = { stf: [['#0b2a6f', '#ffd200'], ['#0d47a1', '#42a5f5'], ['#081b3d', '#f4c430'], ['#0a3d91', '#1e88e5']],
                stu: [['#0a6b2d', '#ffd200'], ['#0a7a33', '#7cb342'], ['#06351f', '#f4c430'], ['#0b6b2b', '#43a047']] };
  const e = v => SSValidate.escapeHtml(String(v == null || v === '' ? '—' : v));
  const key = k => 'idt-tpl-' + k;
  const get = k => { try { return +localStorage.getItem(key(k)) || 1; } catch (x) { return 1; } };
  const info = () => (typeof getSchoolInfo === 'function' && getSchoolInfo()) || {};
  const motto = () => e(info().motto || info().tagline || 'Strive • Learn • Excel');

  function deco(n, k) {
    const [m, a] = PAL[k][n - 1], p = (d, f) => '<path d="' + d + '" fill="' + f + '"/>';
    const art = [
      p('M0 0H300V104Q150 150 0 104Z', a) + p('M0 0H300V96Q150 142 0 96Z', m) + p('M0 390Q40 460 150 476H0Z', m) + p('M300 370Q280 450 160 476H300Z', a) + p('M300 400Q280 460 210 476H300Z', m),
      p('M0 0H80L0 90Z', m) + p('M80 0H120L0 135V90Z', a) + p('M300 0H220L300 90Z', m) + p('M220 0H180L300 135V90Z', a) + p('M0 476V400L70 476Z', m) + p('M300 476V400L230 476Z', m) + p('M70 476H105L0 362V400Z', a) + p('M230 476H195L300 362V400Z', a),
      p('M0 0H300V476H0Z', m) + p('M0 395Q90 470 300 410V420Q90 485 0 410Z', a) + p('M300 95Q230 150 300 270V250Q250 160 300 115Z', a) + p('M0 150Q45 230 0 330V310Q30 235 0 170Z', a),
      p('M0 0H300V118Q225 88 150 108T0 112Z', m) + p('M0 112Q75 128 150 108T300 118V126Q225 100 150 116T0 120Z', a) + p('M0 430Q80 400 160 450T300 440V476H0Z', a) + p('M0 450Q90 430 170 465T300 462V476H0Z', m)
    ][n - 1];
    return '<svg class="deco" width="300" height="476" viewBox="0 0 300 476" xmlns="http://www.w3.org/2000/svg">' + art + '</svg>';
  }
  const open = (k, side) => '<div class="idt t' + get(k) + ' ' + k + ' ' + side + '">' + deco(get(k), k);
  const head = d => '<div class="hd"><div class="lg">' + (d.logo ? '<img src="' + e(d.logo) + '" alt="">' : '<i class="fas fa-book-open"></i>') + '</div><div class="sn">' + e(d.school) + '</div><div class="mt">— ' + motto() + ' —</div></div>';

  function front(d) {
    const p = d.kind === 'stu' ? 'idc' : 'sidc';
    return open(d.kind, 'front') + head(d) +
      '<div class="ph ' + p + '-card-photo">' + (d.photo ? '<img data-photo-src="' + e(d.photo) + '" alt="" crossorigin="anonymous" decoding="async">' : '<i class="fas fa-user"></i>') + '</div>' +
      '<div class="nm"><span class="' + p + '-card-name">' + e(d.name) + '</span></div><div class="id"><span>ID: ' + e(d.id) + '</span></div>' +
      '<div class="rows">' + d.rows.map(r => '<div><i class="fas fa-' + r[0] + '"></i><b>' + r[1] + '</b><span>: ' + e(r[2]) + '</span></div>').join('') + '</div>' +
      '<div class="scan"><em>SCAN FOR ATTENDANCE</em><div class="qr ' + p + '-card-front-qr-box" id="' + d.qrId + '"><i class="fas fa-qrcode ' + p + '-card-front-qr-fallback"></i></div></div></div>';
  }
  function back(d) {
    const sec = (ic, t, v) => '<div class="sec"><i class="fas fa-' + ic + '"></i><div><b>' + t + '</b><span>' + e(v) + '</span></div></div>';
    const mail = info().schoolEmail || info().email;
    return open(d.kind, 'back') + head(d) + '<div class="bk">' + sec('location-dot', 'SCHOOL ADDRESS', d.address) + sec('phone', 'CONTACT NUMBERS', d.phone) +
      (get(d.kind) === 4 && mail ? sec('envelope', 'MAIL US', mail) : '') +
      '<div class="note">This Card is the property of<br>' + e(d.school) + '<br>and must be returned if found.</div></div>' +
      '<div class="bar">' + d.barcode + '<strong>' + e(d.id) + '</strong></div><div class="ft">' + motto() + '</div></div>';
  }

  const vars = Object.keys(PAL).map(k => PAL[k].map((c, i) => '.idt.t' + (i + 1) + '.' + k + '{--m:' + c[0] + ';--a:' + c[1] + '}').join('')).join('');
  const css = vars + `
.idt{position:absolute;inset:0;overflow:hidden;background:#fff;color:#0d1b3d;font-family:Inter,Arial,sans-serif;text-align:center}
.idt .deco{position:absolute;left:0;top:0}
.idt>div{position:absolute;left:0;right:0}
.idt .hd{top:8px;color:#fff}
.idt .lg{width:44px;height:44px;margin:0 auto 3px;border-radius:50%;background:#fff;border:3px solid var(--a);overflow:hidden;color:var(--m);font-size:20px;line-height:38px}
.idt .lg img{width:100%;height:100%;object-fit:contain}
.idt .sn{font-size:14px;font-weight:800;text-transform:uppercase;line-height:16px;max-height:32px;overflow:hidden;padding:0 8px}
.idt .mt{font-size:9px;font-style:italic;font-weight:600;line-height:13px}
.idt.t2 .hd{color:var(--m)}
.idt.t3 .hd,.idt.t3 .sn{color:var(--a)}
.idt .ph{top:118px;left:104px;right:auto;width:92px;height:108px;border:3px solid var(--m);border-radius:10px;overflow:hidden;background:#eef2f7;font-size:40px;line-height:100px;color:#94a3b8}
.idt.t3 .ph{border-color:var(--a)}
.idt .ph img{width:100%;height:100%;object-fit:cover}
.idt .nm{top:229px}.idt .id{top:253px}
.idt .nm span{display:inline-block;min-width:130px;max-width:260px;white-space:nowrap;overflow:hidden;background:var(--m);color:#fff;border-radius:7px;padding:2px 12px;font-size:14px;font-weight:800;line-height:18px}
.idt .id span{display:inline-block;background:var(--a);color:#0d1b3d;border-radius:6px;padding:0 10px;font-size:10px;font-weight:800;line-height:16px}
.idt.t2 .id span{color:#fff}
.idt.t3 .nm span{background:var(--a);color:#0d1b3d}
.idt .rows{top:274px;padding:0 20px;text-align:left;font-size:10px}
.idt .rows div{display:flex;gap:6px;line-height:18px;white-space:nowrap}
.idt .rows i{width:13px;line-height:18px;color:var(--m);text-align:center}
.idt .rows b{width:70px}.idt .rows span{flex:1;overflow:hidden}
.idt.t3 .rows,.idt.t3 .bk,.idt.t3 .scan{color:#fff}
.idt.t3 .rows i,.idt.t3 .sec i,.idt.t3 .sec b{color:var(--a)}
.idt .scan{top:374px}
.idt .scan em{display:block;font-style:normal;font-weight:800;font-size:10px;line-height:15px}
.idt .qr{width:66px;height:66px;margin:2px auto 0;background:#fff;padding:3px;box-sizing:border-box;color:#111;font-size:50px;line-height:60px}
.idt .qr canvas,.idt .qr img{width:60px!important;height:60px!important}
.idt.t2 .scan em{position:absolute;left:125px;top:28px;width:90px;text-align:left}
.idt.t2 .qr{margin-left:42px}
.idt .bk{top:138px;padding:0 22px;text-align:left}
.idt .sec{display:flex;gap:9px;margin-bottom:11px;font-size:10.5px;line-height:14px}
.idt .sec i{color:var(--m);font-size:15px;width:16px}
.idt .sec b{display:block;color:var(--m);font-size:10.5px}
.idt .sec span{display:block;max-height:42px;overflow:hidden}
.idt.t1 .sec b{display:inline-block;background:var(--m);color:#fff;border-radius:9px;padding:0 8px;margin-bottom:2px}
.idt .note{background:#eaf1fb;border-radius:8px;padding:7px;text-align:center;font-style:italic;font-size:10px;line-height:14px}
.idt.stu .note{background:#e8f5e9}
.idt.t3 .note{background:transparent;color:var(--a);border-top:1px solid var(--a);border-radius:0}
.idt .bar{top:368px;left:42px;right:42px;background:#fff;padding:5px 6px 2px;border-radius:6px;color:#111}
.idt .bar svg{display:block;width:204px;height:38px}
.idt .bar strong{display:block;font-size:10px}
.idt .ft{top:448px;color:#fff;font-weight:800;font-size:11px}
.idt.t2 .ft{color:var(--m)}
.idt-pick{margin-left:10px;padding:5px 8px;border-radius:8px;font-size:13px;color:#111;background:#fff}`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  function picker(k, label) {
    const host = document.getElementById(label); if (!host) return;
    const s = document.createElement('select'); s.className = 'idt-pick'; s.setAttribute('aria-label', 'ID card template');
    NAMES.forEach((n, i) => s.add(new Option(n, i + 1))); s.value = get(k);
    s.onchange = () => {
      try { localStorage.setItem(key(k), s.value); } catch (x) { /* storage blocked */ }
      document.querySelectorAll('.idt.' + k).forEach(c => {
        c.classList.remove('t1', 't2', 't3', 't4'); c.classList.add('t' + s.value);
        c.querySelector('.deco').outerHTML = deco(+s.value, k);
      });
    };
    host.after(s);
  }
  window.IDT = { front, back };
  const pickers = () => { picker('stf', 'sidc-toolbar-label'); picker('stu', 'idc-toolbar-label'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pickers); else pickers();
})();
