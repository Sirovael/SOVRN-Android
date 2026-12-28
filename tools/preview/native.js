// Preview only: stands in for the Kotlin `Native` bridge in a desktop browser.
// Loaded before shim.js by tools/preview/server.py. Never shipped in the APK.
(function () {
  function post(id, method, url, headers, body) {
    fetch('/__http', {
      method: 'POST',
      body: JSON.stringify({ method: method, url: url, headers: JSON.parse(headers || '{}'), body: body })
    }).then(function (r) { return r.json(); })
      .then(function (j) { window.__nat(id, j.status, j.b64, j.ct); })
      .catch(function () { window.__nat(id, 0, '', ''); });
  }
  var DL = [];
  window.Native = {
    http: post,
    version: function () { return 'preview'; },
    open: function (u) { window.open(u, '_blank'); },
    media: function () {},
    // colours as Android 12 makes them from a green wallpaper; ?nopal in the address shows the built-in ones
    palette: function () { return /nopal/.test(location.search) ? 'null' : JSON.stringify({ a: '#a4d398', b: '#bbcbb2', c: '#a0cfd2', n1: '#e2e3dc', v2: '#c3c8bc', v4: '#8d9387', n8: '#2f312d', n9: '#1a1c18' }); },
    backupPerson: function () { return true; },
    // accounts: there is no account server behind the preview. It looks logged in and offline; ?gate shows the login screen.
    acct: function (id, what) { var out = /gate/.test(location.search), v = what === 'state' ? { v: { on: true, email: out ? '' : 'you@example.com', uid: out ? '' : 'preview', ok: !out } } : { err: 'OFFLINE' }; setTimeout(function () { window.__acct(id, JSON.stringify(v)); }, 60); },
    update: function () { setTimeout(function () { window.__sovrnEmit && window.__sovrnEmit('upd-fail', 'Updates only install on the phone.'); }, 300); },
    // downloads: a list that only lives as long as the page, so the pages can be looked at
    downloads: function () { return JSON.stringify({ songs: DL, now: {}, waits: '', wifi: true, size: DL.length * 4200000, cache: 0, free: 42e9 }); },
    download: function (j) { JSON.parse(j).forEach(function (x) { if (!DL.some(function (y) { return y.url === x.url; })) { DL.push(x); setTimeout(function () { x.done = 1; window.__sovrnDl && window.__sovrnDl(); }, 1500); } }); return DL.length; },
    undownload: function (j) { var u = JSON.parse(j); DL = DL.filter(function (x) { return u.indexOf(x.url) < 0; }); }, downloadStop: function () {}, downloadRetry: function () {}, downloadWifi: function () {},
    files: function () { setTimeout(function () { window.__sovrnFiles([]); }, 400); },
    bars: function (c) { try { parent.postMessage({ bars: c }, '*'); } catch (e) {} }
  };
})();
