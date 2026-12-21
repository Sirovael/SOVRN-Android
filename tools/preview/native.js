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
  window.Native = {
    http: post,
    version: function () { return 'preview'; },
    open: function (u) { window.open(u, '_blank'); },
    media: function () {},
    update: function () { setTimeout(function () { window.__sovrnEmit && window.__sovrnEmit('upd-fail', 'Updates only install on the phone.'); }, 300); },
    bars: function (c) { try { parent.postMessage({ bars: c }, '*'); } catch (e) {} }
  };
})();
