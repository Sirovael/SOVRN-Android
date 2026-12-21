// Android glue for the SOVRN UI: notification controls, back button, media info.
(function () {
  var N = window.Native, g = function (i) { return document.getElementById(i); };
  window.__sovrnCmd = function (c) {
    var b = g(c === 'toggle' ? 'pp' : c === 'next' ? 'next' : 'prev');
    if (b) b.click();
  };
  var now = function () {
    try { if (typeof cur === 'function') { var x = cur(); if (x) return x; } } catch (e) {}
    try { return list[idx]; } catch (e) { return null; }
  };
  var last = '';
  function push() {
    var x = now(); if (!x || !N) return;
    var a = g('au'), playing = !!(a && !a.paused);
    var k = x.url + '|' + playing; if (k === last) return; last = k;
    try { N.media(String(x.title || ''), String(x.artist || ''), String(x.thumb || ''), playing); } catch (e) {}
  }
  var a = g('au');
  if (a) ['play', 'playing', 'pause', 'ended', 'loadedmetadata'].forEach(function (e) { a.addEventListener(e, push); });
  setInterval(push, 2000);

  // Back button: close whatever is open on top; otherwise go back to Home.
  // Returns true if it handled the press, false to let Android send the app to the background.
  var sig = function () {
    return ['sov', 'lv', 'vid', 'eqp', 'ctx', 'ctxt', 'qv'].map(function (id) {
      var e = g(id); if (!e) return '';
      var c = getComputedStyle(e); return id + e.className + c.display + c.opacity + c.visibility;
    }).join('|') + document.querySelectorAll('.pl2-ov,.pl2-pop,[class*="modal"]').length;
  };
  window.__sovrnBack = function () {
    var before = sig();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    if (sig() !== before) return true;
    var h = g('home');
    if (h && !h.classList.contains('act')) { h.click(); return true; }
    return false;
  };
})();
