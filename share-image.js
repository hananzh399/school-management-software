/* share-image.js — one place that knows how to SHARE or SAVE an image / file / text on every platform.
 *
 * WHY THIS EXISTS
 *   The Android app is a Capacitor WebView. A WebView has no navigator.share({files}) and silently ignores
 *   <a download>, so every "Share image" button fell through to its last fallback (a text-only wa.me message).
 *   This helper uses the native share sheet through the Capacitor plugins @capacitor/share +
 *   @capacitor/filesystem when they exist, then the Web Share API (mobile browsers), then a plain download
 *   (desktop), and as the very last resort shows the image full screen so it can be long-pressed and saved.
 *
 * API  (window.SoftSchoolShare)
 *   shareBlob(blob, filename, {title, text})  -> 'shared' | 'cancelled' | 'saved' | 'shown'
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

    /* ---------- last resort: show the image so it can be long-pressed ---------- */
    function showFullScreen(blob, filename) {
      try {
        var url = win.URL.createObjectURL(blob);
        var d = win.document;
        var box = d.createElement('div');
        box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;font-family:sans-serif;color:#fff;text-align:center';
        var isImg = /^image\//.test(blob.type || '');
        var media = isImg ? d.createElement('img') : d.createElement('a');
        if (isImg) { media.src = url; media.alt = filename; media.style.cssText = 'max-width:100%;max-height:70vh;background:#fff;border-radius:6px'; }
        else { media.href = url; media.textContent = filename; media.download = filename; media.style.color = '#7fdcff'; }
        var msg = d.createElement('p');
        msg.style.cssText = 'margin:14px 8px;font-size:14px;line-height:1.5';
        msg.textContent = isImg
          ? 'Press and hold the image, then choose Share or Download.'
          : 'Tap the link to open the file.';
        var note = d.createElement('p');
        note.style.cssText = 'margin:0 8px 14px;font-size:12px;opacity:.7';
        note.textContent = 'Tip: update the SoftSchool app to share directly to WhatsApp.';
        var close = d.createElement('button');
        close.textContent = 'Close';
        close.style.cssText = 'padding:10px 28px;border:0;border-radius:8px;background:#fff;color:#000;font-size:15px';
        close.onclick = function () { box.remove(); win.setTimeout(function () { win.URL.revokeObjectURL(url); }, 1000); };
        box.appendChild(media); box.appendChild(msg); box.appendChild(note); box.appendChild(close);
        d.body.appendChild(box);
        return true;
      } catch (e) { return false; }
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

      // 1) Native share sheet (Android / iOS app)
      var Share = plugin('Share'), FS = plugin('Filesystem');
      if (isNative() && Share && FS) {
        try {
          var data = await toBase64(blob);
          var written = await FS.writeFile({ path: Date.now() + '-' + filename, data: data, directory: 'CACHE' });
          await Share.share({ title: title, text: text, files: [written.uri], dialogTitle: opts.dialogTitle || 'Share' });
          return 'shared';
        } catch (e) {
          if (isCancel(e)) return 'cancelled';
          try { win.console.warn('native share failed, using fallback', e); } catch (x) { /* ignore */ }
        }
      }

      // 2) Web Share API with files (Chrome/Safari on phones)
      try {
        var nav = win.navigator;
        if (nav.canShare && nav.share) {
          var file = new win.File([blob], filename, { type: blob.type || 'application/octet-stream' });
          if (nav.canShare({ files: [file] })) {
            await nav.share({ files: [file], title: title, text: text });
            return 'shared';
          }
        }
      } catch (e) {
        if (isCancel(e)) return 'cancelled';
      }

      // 3) Inside the app but plugins missing (old APK): a WebView cannot download, so show the file
      if (isNative()) return showFullScreen(blob, filename) ? 'shown' : 'unsupported';

      // 4) Browser: save the file
      try { browserDownload(blob, filename); return 'saved'; } catch (e) { /* fall through */ }
      return showFullScreen(blob, filename) ? 'shown' : 'unsupported';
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
                var r = await shareBlob(blob, name, { title: name, dialogTitle: 'Save or share' });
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

    win.SoftSchoolShare = { v: 1, shareBlob: shareBlob, shareText: shareText, canShareFiles: canShareFiles, isNative: isNative };
  }

  make(window);
  // Source text so generated pop-up pages can embed the same helper.
  try { window.__SS_SHARE_SRC = '(' + make.toString() + ')(window);'; } catch (e) { window.__SS_SHARE_SRC = ''; }
})();
