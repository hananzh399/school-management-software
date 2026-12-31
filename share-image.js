/* share-image.js — one place that knows how to SHARE or SAVE an image / file / text on every platform.
 *
 * WHY THIS EXISTS
 *   The Android app is a Capacitor WebView. A WebView has no navigator.share({files}) and silently ignores
 *   <a download>, so every "Share image" button fell through to its last fallback (a text-only wa.me message).
 *   This helper uses the native share sheet through the Capacitor plugins @capacitor/share +
 *   @capacitor/filesystem when they exist, then the Web Share API (mobile browsers), then a plain download
 *   (desktop), and as the very last resort shows the image full screen so it can be long-pressed and saved.
 *
 * WHATSAPP: in the Android app, images go straight to WhatsApp (no chooser, no saving) when the small native
 *   plugin SoftSchoolWhatsApp is installed (see android-plugin/README). Without it the Android share sheet is
 *   used, where WhatsApp is one tap away. Other files (PDF) do the same with {whatsapp:true}. Pass {whatsapp:false} to always use the normal share sheet.
 *
 * API  (window.SoftSchoolShare)
 *   shareBlob(blob, filename, {title, text})  -> 'shared' | 'cancelled' | 'saved' | 'shown'
 *   shareBlobs([{blob, name}], {title, text}) -> the same, for several files sent together
 *   shareText(text, title)                    -> 'shared' | 'cancelled' | 'copied' | 'unsupported'
 *   canShareFiles()                           -> true when the native / Web Share file sheet is available
 *
 * It also makes every  <a download href="blob:|data:">.click()  in the Android app open the native share
 * sheet ("Save to Files", WhatsApp, Drive ...), because WebViews cannot download those by themselves.
 *
 * The whole file is one self-contained function so pop-up windows (print/preview pages written with
 * document.write) can embed it:   <script>${window.__SS_SHARE_SRC || ''}<\/script>
 */
(function () {
  function make(win) {
    if (win.SoftSchoolShare && win.SoftSchoolShare.v) return;

    /* ---------- find the Capacitor bridge (this window, or the window that opened us) ---------- */
    function windows() {
      var list = [win];
      try { if (win.opener) list.push(win.opener); } catch (e) { /* cross-origin */ }
      try { if (win.parent && win.parent !== win) list.push(win.parent); } catch (e) { /* cross-origin */ }
      try { if (win.top && win.top !== win) list.push(win.top); } catch (e) { /* cross-origin */ }
      return list;
    }
    function bridge() {
      var w = windows();
      for (var i = 0; i < w.length; i++) {
        try { var C = w[i].Capacitor; if (C && typeof C === 'object') return C; } catch (e) { /* ignore */ }
      }
      return null;
    }
    function isNative() {
      try {
        var C = bridge();
        if (C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()) return true;
        if (win.location && win.location.hostname === 'localhost' && /;\s*wv\)/.test(win.navigator.userAgent)) return true;
      } catch (e) { /* ignore */ }
      return false;
    }
    function plugin(name) {
      try {
        var C = bridge();
        if (!C) return null;
        var p = C.Plugins && C.Plugins[name];
        if (!p && typeof C.registerPlugin === 'function') p = C.registerPlugin(name);
        return p || null;
      } catch (e) { return null; }
    }

    /* ---------- small utilities ---------- */
    function safeName(n) { return String(n || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 120) || 'file'; }
    function isCancel(e) {
      var m = String((e && (e.message || e.errorMessage)) || e || '');
      return (e && e.name === 'AbortError') || /cancel|dismiss|abort/i.test(m);
    }
    function toBase64(blob) {
      return new Promise(function (resolve, reject) {
        var r = new win.FileReader();
        r.onload = function () { resolve(String(r.result).split(',')[1] || ''); };
        r.onerror = function () { reject(r.error || new Error('read failed')); };
        r.readAsDataURL(blob);
      });
    }

    /* ---------- overlay: preview + buttons (used when the browser needs a fresh tap, or cannot share) ---------- */
    function btn(d, label, primary) {
      var b = d.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'padding:12px 22px;border:0;border-radius:10px;font-size:15px;font-weight:600;margin:4px;cursor:pointer;' +
        (primary ? 'background:#25D366;color:#06330f' : 'background:#fff;color:#000');
      return b;
    }
    // Returns a promise: 'shared' | 'cancelled' | 'saved' | 'shown'
    function showPanel(blob, filename, opts, canTapShare) {
      return new Promise(function (resolve) {
        try {
          var url = win.URL.createObjectURL(blob);
          var d = win.document;
          var box = d.createElement('div');
          box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;font-family:sans-serif;color:#fff;text-align:center;overflow:auto';
          var isImg = /^image\//.test(blob.type || '');
          var media;
          if (isImg) { media = d.createElement('img'); media.src = url; media.alt = filename; media.style.cssText = 'max-width:100%;max-height:60vh;background:#fff;border-radius:6px'; }
          else { media = d.createElement('a'); media.href = url; media.textContent = filename; media.style.color = '#7fdcff'; }
          var msg = d.createElement('p');
          msg.style.cssText = 'margin:12px 8px;font-size:14px;line-height:1.5';
          msg.textContent = canTapShare
            ? (isImg ? 'Image' : 'File') + ' is ready. Tap the green button to send it (choose WhatsApp).'
            : (isImg ? 'Press and hold the image, then choose Share or Download.' : 'Tap the link to open the file.');
          var row = d.createElement('div');
          var done = false;
          function finish(r) { if (done) return; done = true; box.remove(); win.setTimeout(function () { win.URL.revokeObjectURL(url); }, 1000); resolve(r); }

          if (canTapShare) {
            var go = btn(d, 'Send / Share', true);
            go.onclick = function () {
              // runs directly inside this tap, so the browser allows the share sheet
              try {
                var files = opts.files || [new win.File([blob], filename, { type: blob.type || 'application/octet-stream' })];
                win.navigator.share({ files: files, title: opts.title || '', text: opts.text || '' })
                  .then(function () { finish('shared'); })
                  .catch(function (e) { if (isCancel(e)) finish('cancelled'); else { msg.textContent = isImg ? 'Sharing was blocked. Use Save image, then send it from your gallery.' : 'Sharing was blocked. Use Save file, then attach it in WhatsApp.'; } });
              } catch (e) { msg.textContent = 'Sharing is not available here. Use Save ' + (isImg ? 'image.' : 'file.'); }
            };
            row.appendChild(go);
          }
          var save = btn(d, isImg ? 'Save image' : 'Save file', false);
          save.onclick = function () { try { (opts.files || [blob]).forEach(function (f) { browserDownload(f, f.name || filename); }); } catch (e) { /* ignore */ } finish('saved'); };
          var close = btn(d, 'Close', false);
          close.onclick = function () { finish(canTapShare ? 'cancelled' : 'shown'); };
          if (!isNative()) row.appendChild(save);
          row.appendChild(close);
          box.appendChild(media); box.appendChild(msg); box.appendChild(row);
          if (isNative()) {
            var note = d.createElement('p');
            note.style.cssText = 'margin:6px 8px;font-size:12px;opacity:.7';
            note.textContent = 'Tip: update the SoftSchool app to share directly to WhatsApp.';
            box.appendChild(note);
          }
          d.body.appendChild(box);
        } catch (e) { resolve('unsupported'); }
      });
    }

    /* ---------- desktop / normal browsers: plain download ---------- */
    function browserDownload(blob, filename) {
      var url = win.URL.createObjectURL(blob);
      var a = win.document.createElement('a');
      a.href = url; a.download = filename;
      win.document.body.appendChild(a);
      nativeClick.call(a);                       // the un-patched click, so we never loop through our own patch
      a.remove();
      win.setTimeout(function () { win.URL.revokeObjectURL(url); }, 4000);
    }

    /* ---------- public: share a file / image ---------- */
    async function shareBlob(blob, filename, opts) {
      opts = opts || {};
      filename = safeName(filename);
      var title = opts.title || '', text = opts.text || '';
      var wantWhatsApp = opts.whatsapp === true || (opts.whatsapp !== false && /^image\//.test(blob.type || ''));

      // 1) Native app: straight to WhatsApp if the plugin is there, otherwise the Android share sheet
      var Share = plugin('Share'), FS = plugin('Filesystem'), WA = wantWhatsApp ? plugin('SoftSchoolWhatsApp') : null;
      if (isNative() && FS && (Share || WA)) {
        var written = null;
        try {
          var data = await toBase64(blob);
          written = await FS.writeFile({ path: Date.now() + '-' + filename, data: data, directory: 'CACHE' });
        } catch (e) { try { win.console.warn('could not prepare file for sharing', e); } catch (x) { /* ignore */ } }
        if (written) {
          if (WA) {
            try {
              await WA.shareImage({ uri: written.uri, text: text, mime: blob.type || 'image/png', phone: opts.phone || '' });
              return 'shared';
            } catch (e) {
              if (isCancel(e)) return 'cancelled';
              // plugin missing in this build, or WhatsApp not installed: use the normal share sheet instead
            }
          }
          if (Share) {
            try {
              await Share.share({ title: title, text: text, files: [written.uri], dialogTitle: opts.dialogTitle || 'Share' });
              return 'shared';
            } catch (e) {
              if (isCancel(e)) return 'cancelled';
              try { win.console.warn('native share failed, using fallback', e); } catch (x) { /* ignore */ }
            }
          }
        }
      }

      // 2) Web Share API with files (Chrome/Safari on phones)
      var nav = win.navigator, file = null, canWebShare = false;
      try {
        if (nav.canShare && nav.share) {
          file = new win.File([blob], filename, { type: blob.type || 'application/octet-stream' });
          canWebShare = !!nav.canShare({ files: [file] });
        }
      } catch (e) { canWebShare = false; }
      if (canWebShare) {
        try {
          await nav.share({ files: [file], title: title, text: text });
          return 'shared';
        } catch (e) {
          if (isCancel(e)) return 'cancelled';
          // NotAllowedError = the picture took longer to make than the browser lets a tap last (about 5 s).
          // Do NOT fall through to saving: ask for one fresh tap, which the browser accepts.
          if (e && e.name === 'NotAllowedError') return showPanel(blob, filename, opts, true);
        }
      }

      // 3) Inside the app but plugins missing (old APK): a WebView cannot download, so show the file
      if (isNative()) return showPanel(blob, filename, opts, false);

      // 4) Phone browser that cannot share files (e.g. page not on https): show it, do not silently save
      var touch = false;
      try { touch = (nav.maxTouchPoints || 0) > 0 && win.matchMedia('(max-width: 900px)').matches; } catch (e) { /* ignore */ }
      if (touch) return showPanel(blob, filename, opts, false);

      // 5) Desktop browser: save the file
      try { browserDownload(blob, filename); return 'saved'; } catch (e) { /* fall through */ }
      return showPanel(blob, filename, opts, false);
    }

    /* ---------- public: share several files in one go ---------- */
    async function shareBlobs(list, opts) {
      opts = opts || {};
      if (list.length === 1) return shareBlob(list[0].blob, list[0].name, opts);
      var title = opts.title || '', text = opts.text || '', r = 'cancelled', i;

      // 1) Native app: the Android share sheet (the direct WhatsApp plugin takes one file only)
      var Share = plugin('Share'), FS = plugin('Filesystem');
      if (isNative() && Share && FS) {
        try {
          var uris = [];
          for (i = 0; i < list.length; i++) {
            uris.push((await FS.writeFile({ path: Date.now() + '-' + safeName(list[i].name), data: await toBase64(list[i].blob), directory: 'CACHE' })).uri);
          }
          await Share.share({ title: title, text: text, files: uris, dialogTitle: opts.dialogTitle || 'Share' });
          return 'shared';
        } catch (e) { if (isCancel(e)) return 'cancelled'; }
      }

      // 2) Web Share API
      var nav = win.navigator, files = null;
      try {
        files = list.map(function (f) { return new win.File([f.blob], safeName(f.name), { type: f.blob.type || 'application/octet-stream' }); });
        if (!(nav.share && nav.canShare && nav.canShare({ files: files }))) files = null;
      } catch (e) { files = null; }
      if (files) {
        try { await nav.share({ files: files, title: title, text: text }); return 'shared'; }
        catch (e) {
          if (isCancel(e)) return 'cancelled';
          if (e && e.name === 'NotAllowedError') return showPanel(files[0], files[0].name, { title: title, text: text, files: files }, true);
        }
      }

      // 3) One after the other
      for (i = 0; i < list.length; i++) r = await shareBlob(list[i].blob, list[i].name, opts);
      return r;
    }

    /* ---------- public: share text ---------- */
    async function shareText(text, title) {
      var Share = plugin('Share');
      if (isNative() && Share) {
        try { await Share.share({ title: title || '', text: text, dialogTitle: 'Share' }); return 'shared'; }
        catch (e) { if (isCancel(e)) return 'cancelled'; }
      }
      try {
        if (win.navigator.share) { await win.navigator.share({ title: title || '', text: text }); return 'shared'; }
      } catch (e) { if (isCancel(e)) return 'cancelled'; }
      try {
        if (win.navigator.clipboard && win.navigator.clipboard.writeText) { await win.navigator.clipboard.writeText(text); return 'copied'; }
      } catch (e) { /* ignore */ }
      return 'unsupported';
    }

    function canShareFiles() {
      if (isNative() && plugin('Share') && plugin('Filesystem')) return true;
      try { return !!(win.navigator.canShare && win.navigator.share); } catch (e) { return false; }
    }

    /* ---------- the app's WebView cannot save <a download> files: send them to the share sheet ---------- */
    var nativeClick = win.HTMLAnchorElement.prototype.click;
    if (!win.HTMLAnchorElement.prototype.__ssShareClick) {
      win.HTMLAnchorElement.prototype.click = function () {
        var a = this;
        try {
          if (isNative() && a.hasAttribute('download') && /^(blob:|data:)/i.test(a.href) && plugin('Share') && plugin('Filesystem')) {
            (async function () {
              try {
                var blob = await (await win.fetch(a.href)).blob();
                var name = a.getAttribute('download') || 'file';
                var r = await shareBlob(blob, name, { title: name, dialogTitle: 'Save or share', whatsapp: false });   // downloads keep the full chooser (Save to Files, Drive ...)
                if (r === 'unsupported') nativeClick.call(a);
              } catch (e) { nativeClick.call(a); }
            })();
            return;
          }
        } catch (e) { /* fall through to the normal click */ }
        return nativeClick.call(a);
      };
      win.HTMLAnchorElement.prototype.__ssShareClick = true;
    }

    win.SoftSchoolShare = { v: 1, shareBlob: shareBlob, shareBlobs: shareBlobs, shareText: shareText, canShareFiles: canShareFiles, isNative: isNative };
  }

  make(window);
  // Source text so generated pop-up pages can embed the same helper.
  try { window.__SS_SHARE_SRC = '(' + make.toString() + ')(window);'; } catch (e) { window.__SS_SHARE_SRC = ''; }
})();
