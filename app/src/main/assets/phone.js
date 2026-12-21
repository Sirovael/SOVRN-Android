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

  // Update failed on the Android side: say so and offer the download page.
  try {
    require('electron').ipcRenderer.on('upd-fail', function (e, msg) {
      var st = g('updst'), b = g('updbtn');
      if (st) st.textContent = 'Update failed: ' + msg;
      if (b) { b.textContent = 'Download'; b.onclick = function () { N && N.open('https://github.com/Sirovael/SOVRN-Android/releases/latest'); }; }
    });
  } catch (e) {}

  // Background follows the colours of the song's cover.
  var bg = document.createElement('div'); bg.id = 'coverbg';
  var layers = [document.createElement('i'), document.createElement('i')], top = 0;
  layers.forEach(function (l) { bg.appendChild(l); });
  document.body.insertBefore(bg, document.body.firstChild);
  var lastThumb = '';
  function loadImg(u) {
    return fetch(u).then(function (r) { return r.arrayBuffer(); })
      .then(function (b) { return createImageBitmap(new Blob([b])); })
      .catch(function () {
        return new Promise(function (ok, bad) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = bad; i.src = u; });
      });
  }
  function hsl(r, g2, b) {
    r /= 255; g2 /= 255; b /= 255;
    var mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g2 - b) / d) % 6 : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, s, l];
  }
  // Picks up to three distinct, lively colours from the image.
  function palette(img) {
    var c = document.createElement('canvas'); c.width = c.height = 32;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 32);
    var d = x.getImageData(0, 0, 32, 32).data, bins = {};
    for (var i = 0; i < d.length; i += 4) {
      var p = hsl(d[i], d[i + 1], d[i + 2]); if (p[2] < .08 || p[2] > .92) continue;
      var k = Math.floor(p[0] / 30) + (p[1] < .2 ? 'g' : '');
      var w = .2 + p[1] * (1 - Math.abs(p[2] - .5) * 1.4);
      var bn = bins[k] || (bins[k] = { w: 0, r: 0, g: 0, b: 0 });
      bn.w += w; bn.r += d[i] * w; bn.g += d[i + 1] * w; bn.b += d[i + 2] * w;
    }
    var list = Object.keys(bins).map(function (k) { var b = bins[k]; return [b.r / b.w, b.g / b.w, b.b / b.w, b.w]; })
      .sort(function (a, b) { return b[3] - a[3]; }).slice(0, 3);
    while (list.length && list.length < 3) list.push(list[list.length - 1]);
    return list;
  }
  // Darkens a colour so white text stays readable on top of it.
  function tone(c, f) { var h = hsl(c[0], c[1], c[2]); var k = Math.min(1, (f || .5) / Math.max(h[2], .01)); return c.slice(0, 3).map(function (v) { return Math.round(v * k); }); }
  function rgb(c, a) { return 'rgba(' + c.join(',') + ',' + a + ')'; }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }
  function paint(cols) {
    var a = tone(cols[0], .42), b = tone(cols[1], .32), c = tone(cols[2], .22), base = tone(cols[0], .07);
    var next = layers[1 - top];
    next.style.background = 'radial-gradient(90% 55% at 15% 0%,' + rgb(a, .95) + ',transparent 72%),' +
      'radial-gradient(80% 50% at 95% 35%,' + rgb(b, .8) + ',transparent 70%),' +
      'radial-gradient(100% 60% at 40% 100%,' + rgb(c, .85) + ',transparent 75%),' + hex(base);
    next.classList.add('on'); layers[top].classList.remove('on'); top = 1 - top;
    try { N && N.bars && N.bars(hex(tone(cols[0], .12))); } catch (e) {}
  }
  function cover() {
    var x = now(), u = x && x.thumb;
    if (!u || u === lastThumb) return; lastThumb = u;
    loadImg(u).then(function (img) { if (u !== lastThumb) return; var p = palette(img); if (p.length) paint(p); }).catch(function () {});
  }
  setInterval(cover, 1000);
})();
