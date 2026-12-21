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
  // The most colourful of the picked colours, for the accent.
  function vivid(cols) { return cols.slice().sort(function (p, q) { return hsl(q[0], q[1], q[2])[1] - hsl(p[0], p[1], p[2])[1]; })[0]; }
  function rgb(c, a) { return 'rgba(' + c.join(',') + ',' + a + ')'; }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }
  function paint(cols) {
    var a = tone(cols[0], .42), b = tone(cols[1], .32), c = tone(cols[2], .22), base = tone(cols[0], .07);
    var next = layers[1 - top];
    next.style.background = 'radial-gradient(90% 55% at 15% 0%,' + rgb(a, .95) + ',transparent 72%),' +
      'radial-gradient(80% 50% at 95% 35%,' + rgb(b, .8) + ',transparent 70%),' +
      'radial-gradient(100% 60% at 40% 100%,' + rgb(c, .85) + ',transparent 75%),' + hex(base);
    next.classList.add('on'); layers[top].classList.remove('on'); top = 1 - top;
    document.documentElement.style.setProperty('--mpc', tone(cols[0], .3).join(','));
    // accent (buttons, sliders, glows) follows the cover too, kept dark enough for white text
    document.documentElement.style.setProperty('--ac', tone(vivid(cols), .42).join(','));
    try { N && N.bars && N.bars(hex(tone(cols[0], .12))); } catch (e) {}
  }
  // Finds black bars around the picture (letterboxed video thumbnails) so the big covers can zoom past them.
  var crop = null;
  function trimBars(img) {
    var W = img.width || img.naturalWidth, H = img.height || img.naturalHeight; if (!W || !H) return;
    var w = 96, h = Math.max(8, Math.round(96 * H / W)), c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h); var d = x.getImageData(0, 0, w, h).data;
    var dark = function (i) { return d[i] < 26 && d[i + 1] < 26 && d[i + 2] < 26; };
    var rowDark = function (y) { var n = 0; for (var k = 0; k < w; k++) if (dark((y * w + k) * 4)) n++; return n > w * .97; };
    var colDark = function (k, y0, y1) { var n = 0; for (var y = y0; y < y1; y++) if (dark((y * w + k) * 4)) n++; return n > (y1 - y0) * .97; };
    var t = 0, b = h; while (t < h / 2 && rowDark(t)) t++; while (b > h / 2 && rowDark(b - 1)) b--;
    var l = 0, r = w; while (l < w / 2 && colDark(l, t, b)) l++; while (r > w / 2 && colDark(r - 1, t, b)) r--;
    // step one more sample inwards so no dark edge line is left
    if (t) t += 2; if (b < h) b -= 2; if (l) l += 2; if (r < w) r -= 2;
    if (t + (h - b) + l + (w - r) < 3) { crop = null; } else crop = { x0: l / w, y0: t / h, x1: r / w, y1: b / h, ar: W / H };
    fitArt();
  }
  function fitOne(e) {
    if (!e) return; var S = e.clientWidth, S2 = e.clientHeight;
    if (!crop || !S) { e.style.removeProperty('background-size'); e.style.removeProperty('background-position'); e.classList.remove('trim'); return; }
    var W = 1000, H = 1000 / crop.ar, cw = (crop.x1 - crop.x0) * W, ch = (crop.y1 - crop.y0) * H, sc = Math.max(S / cw, S2 / ch);
    e.classList.add('trim');
    e.style.setProperty('background-size', (W * sc) + 'px ' + (H * sc) + 'px', 'important');
    e.style.setProperty('background-position', (-(crop.x0 * W * sc) - (cw * sc - S) / 2) + 'px ' + (-(crop.y0 * H * sc) - (ch * sc - S2) / 2) + 'px', 'important');
  }
  function fitArt() { fitOne(g('mp-art')); fitOne(document.querySelector('#np-art div')); }
  addEventListener('resize', function () { setTimeout(fitArt, 100); });
  function cover() {
    var x = now(), u = x && x.thumb;
    if (!u || u === lastThumb) return; lastThumb = u; crop = null; fitArt();
    loadImg(u).then(function (img) { if (u !== lastThumb) return; var p = palette(img); if (p.length) paint(p); trimBars(img); }).catch(function () {});
  }
  setInterval(cover, 1000);

  // ---- Seeking: the desktop reloads the stream with &t= (an ffmpeg option); here the stream itself is seekable. ----
  window.seek = function (t) { try { direct = true; off = 0; } catch (e) {} var a = g('au'); if (a) a.currentTime = Math.max(0, t || 0); };

  // ---- Phone chrome: bottom tabs, mini player, full-screen Now Playing ----
  var I = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    lib: '<svg viewBox="0 0 24 24"><path d="M4 4v16M9 4v16"/><path d="m14 4.5 5 15"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.6-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4" height="15" rx="1.3"/><rect x="14" y="4.5" width="4" height="15" rx="1.3"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="2.6" height="14" rx="1.3"/><path d="M20 6.2v11.6a1 1 0 0 1-1.5.86L9.4 12.86a1 1 0 0 1 0-1.72l9.1-5.8A1 1 0 0 1 20 6.2z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><rect x="17.4" y="5" width="2.6" height="14" rx="1.3"/><path d="M4 6.2v11.6a1 1 0 0 0 1.5.86l9.1-5.8a1 1 0 0 0 0-1.72L5.5 5.34A1 1 0 0 0 4 6.2z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 4.8 6.9 4.8c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.3 0 5.2 3.2 4.1 6.4-1.7 4.7-9.2 9.3-9.2 9.3z"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
    shuf: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    rep: '<svg viewBox="0 0 24 24"><path d="m17 1 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 23-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    lyr: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/></svg>',
    add: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    eq: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    queue: '<svg viewBox="0 0 24 24"><path d="M4 6h12M4 12h12M4 18h8"/><path d="M18 15v6l4-3z"/></svg>'
  };
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; return e; }
  function clickId(id) { var b = g(id); if (b) b.click(); }

  // tabs
  var nav = el('nav', { id: 'mnav' });
  var tabs = [['home', 'Home', I.home, 'home'], ['srchbtn', 'Search', I.search, 'search'], ['pls', 'Library', I.lib, 'lib'], ['gear', 'Settings', I.gear, 'set']];
  tabs.forEach(function (t) {
    var b = el('button', { 'data-for': t[0], 'aria-label': t[1] }, t[2] + '<span>' + t[1] + '</span>');
    b.onclick = function () {
      var s = g('sov'); if (t[0] !== 'gear' && s && s.classList.contains('open')) window.__sovrnBack();
      if (t[0] === 'gear' && s && s.classList.contains('open')) { window.__sovrnBack(); return; }
      clickId(t[0]); if (t[0] === 'srchbtn') setTimeout(function () { var q = g('q'); if (q) q.focus(); }, 150);
    };
    nav.appendChild(b);
  });
  document.body.appendChild(nav);

  // mini player
  var mp = el('div', { id: 'mp' },
    '<div id="mp-art"></div><div id="mp-txt"><div id="mp-t"></div><div id="mp-a"></div></div>' +
    '<button class="fav" id="mp-fav" aria-label="Like">' + I.heart + '</button><button class="pp" id="mp-pp" aria-label="Play">' + I.play + '</button>' +
    '<div id="mp-prog"><i></i></div>');
  document.body.appendChild(mp);

  // now playing
  var np = el('div', { id: 'np' },
    '<div id="np-bg"></div><div id="np-head"><button id="np-close" aria-label="Close">' + I.down + '</button><span>Now playing</span><button id="np-q" aria-label="Playlist">' + I.queue + '</button></div>' +
    '<div id="np-art"><div></div></div>' +
    '<div id="np-info"><div><div id="np-t"></div><div id="np-a"></div></div><button class="fav" id="np-fav" aria-label="Like">' + I.heart + '</button></div>' +
    '<div id="np-seek"><input type="range" id="np-r" min="0" max="1000" value="0"><div id="np-times"><span id="np-cur">0:00</span><span id="np-dur">0:00</span></div></div>' +
    '<div id="np-ctl"><button class="sm" id="np-shuf" aria-label="Shuffle">' + I.shuf + '</button><button class="sk" id="np-prev" aria-label="Previous">' + I.prev + '</button>' +
    '<button class="pp" id="np-pp" aria-label="Play">' + I.play + '</button><button class="sk" id="np-next" aria-label="Next">' + I.next + '</button>' +
    '<button class="sm" id="np-rep" aria-label="Repeat">' + I.rep + '</button></div>' +
    '<div id="np-foot"><button id="np-lyr">' + I.lyr + 'Lyrics</button><button id="np-eq">' + I.eq + 'Equalizer</button></div>');
  document.body.appendChild(np);

  function openNp() { np.classList.add('open'); setTimeout(function () { try { fitArt(); } catch (e) {} }, 50); }
  function closeNp() { np.classList.remove('open'); np.style.transform = ''; }
  window.__sovrnNp = { open: openNp, close: closeNp, isOpen: function () { return np.classList.contains('open'); } };
  mp.onclick = function (e) { if (!e.target.closest('button')) openNp(); };
  g('np-close').onclick = closeNp;
  g('mp-pp').onclick = g('np-pp').onclick = function () { clickId('pp'); setTimeout(sync, 50); };
  g('mp-fav').onclick = g('np-fav').onclick = function () { openSave(); };
  g('np-eq').onclick = function (e) { e.stopPropagation(); clickId('eqbtn'); };
  g('np-prev').onclick = function () { clickId('prev'); };
  g('np-next').onclick = function () { clickId('next'); };
  g('np-shuf').onclick = function () { clickId('shuf'); setTimeout(sync, 50); };
  g('np-rep').onclick = function () { clickId('rep'); setTimeout(sync, 50); };
  g('np-lyr').onclick = function () { closeNp(); clickId('lvb'); };
  g('np-q').onclick = function () { closeNp(); clickId('art'); };
  // swipe the sheet down to close it
  var sy = null, dy = 0;
  np.addEventListener('touchstart', function (e) { if (e.target.closest('#np-seek,#np-ctl,#np-foot')) return; sy = e.touches[0].clientY; dy = 0; np.classList.add('drag'); }, { passive: true });
  np.addEventListener('touchmove', function (e) { if (sy === null) return; dy = Math.max(0, e.touches[0].clientY - sy); np.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
  np.addEventListener('touchend', function () { if (sy === null) return; sy = null; np.classList.remove('drag'); if (dy > 120) closeNp(); else np.style.transform = ''; });
  // swipe the mini player up to open
  var my = null;
  mp.addEventListener('touchstart', function (e) { my = e.touches[0].clientY; }, { passive: true });
  mp.addEventListener('touchend', function (e) { if (my !== null && my - e.changedTouches[0].clientY > 40) openNp(); my = null; });

  // seek bar
  var rng = g('np-r'), dragging = false;
  var fmt2 = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); };
  function length() { var a = g('au'); var d = a && isFinite(a.duration) && a.duration > 0 ? a.duration : 0; try { if (!d && typeof dur !== 'undefined') d = dur; } catch (e) {} return d || 0; }
  rng.addEventListener('input', function () { dragging = true; var d = length(); g('np-cur').textContent = fmt2(rng.value / 1000 * d); rng.style.setProperty('--p', rng.value / 10 + '%'); });
  rng.addEventListener('change', function () { var d = length(); if (d) window.seek(rng.value / 1000 * d); dragging = false; });

  var lastArt = '';
  function sync() {
    var x = now(), a = g('au'), has = !!(x && x.url);
    document.body.classList.toggle('np-none', !has);
    if (!has) return;
    var playing = a && !a.paused;
    [g('mp-pp'), g('np-pp')].forEach(function (b) { var want = playing ? 'pause' : 'play'; if (b.dataset.s !== want) { b.dataset.s = want; b.innerHTML = I[want]; } });
    np.classList.toggle('paused', !playing);
    g('mp-t').textContent = g('np-t').textContent = x.title || '';
    g('mp-a').textContent = g('np-a').textContent = x.artist || '';
    if (x.thumb !== lastArt) { lastArt = x.thumb || ''; var u = lastArt ? 'url("' + lastArt.replace(/"/g, '%22') + '")' : ''; var yt = /i\.ytimg\.com\/vi\/[^/]+\/(hq|mq|sd)?default/.test(lastArt); [g('mp-art'), np.querySelector('#np-art div')].forEach(function (e) { e.style.backgroundImage = u; e.classList.toggle('yt', yt); }); g('np-bg').style.backgroundImage = u; }
    var on = function (id) { var e = g(id); return !!(e && e.classList.contains('on')); };
    var sd = window.__sovrnSaved ? window.__sovrnSaved(x) : on('fav'); g('mp-fav').classList.toggle('on', sd); g('np-fav').classList.toggle('on', sd);
    g('np-shuf').classList.toggle('on', on('shuf'));
    g('np-rep').classList.toggle('on', on('rep')); g('np-rep').classList.toggle('one', !!(g('rep') && g('rep').classList.contains('one')));
    var d = length(), t = a ? a.currentTime : 0, p = d ? Math.min(1, t / d) : 0;
    mp.querySelector('#mp-prog i').style.width = (p * 100) + '%';
    if (!dragging) { rng.value = Math.round(p * 1000); rng.style.setProperty('--p', p * 100 + '%'); g('np-cur').textContent = fmt2(t); }
    g('np-dur').textContent = fmt2(d);
    // which tab is showing
    var sov = g('sov'), setOpen = !!(sov && sov.classList.contains('open'));
    nav.querySelectorAll('button').forEach(function (b) {
      var id = b.getAttribute('data-for'), t2 = g(id);
      b.classList.toggle('on', id === 'gear' ? setOpen : (!setOpen && !!(t2 && t2.classList.contains('act'))));
    });
  }
  function syncTabs() { var x = now(); if (!(x && x.url)) { document.body.classList.add('np-none'); var sov = g('sov'), setOpen = !!(sov && sov.classList.contains('open')); nav.querySelectorAll('button').forEach(function (b) { var id = b.getAttribute('data-for'), t2 = g(id); b.classList.toggle('on', id === 'gear' ? setOpen : (!setOpen && !!(t2 && t2.classList.contains('act')))); }); } }
  if (a) ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach(function (ev) { a.addEventListener(ev, sync); });
  setInterval(function () { sync(); syncTabs(); }, 300);
  sync(); syncTabs();

  // Back closes the Now playing sheet first.
  var oldBack = window.__sovrnBack;
  window.__sovrnBack = function () { if (np.classList.contains('open')) { closeNp(); return true; } return oldBack(); };

  // ---- Heart: choose where the song is saved (Liked songs and playlists) ----
  var sv = el('div', { id: 'save' }, '<div id="save-dim"></div><div id="save-card"><div id="save-grip"></div>' +
    '<div id="save-song"><div id="save-art"></div><div><div id="save-t"></div><div id="save-a"></div></div></div>' +
    '<div id="save-h">Save to</div><div id="save-list"></div>' +
    '<div id="save-new"><input id="save-name" placeholder="New playlist name" maxlength="60"><button id="save-mk">Create</button></div>' +
    '<button id="save-done">Done</button></div>');
  document.body.appendChild(sv);
  var slim = function (x) { return { title: x.title, artist: x.artist, thumb: x.thumb, url: x.url, source: x.source }; };
  function api() { return window.sovrnPlApi; }
  function liked(x) { try { return JSON.parse(localStorage.getItem('sovrnFav') || '[]').some(function (f) { return f.url === x.url; }); } catch (e) { return false; } }
  function inPl(p, x) { return (p.tracks || []).some(function (t) { return t.url === x.url; }); }
  function saved(x) { if (!x) return false; if (liked(x)) return true; var A = api(); return !!(A && A.get().some(function (p) { return inPl(p, x); })); }
  function row(name, sub, art, on, fn, heart) {
    var r = el('div', { class: 'srow' + (on ? ' on' : '') },
      '<div class="sart' + (heart ? ' heart' : '') + '">' + (heart ? I.heart : '') + '</div><div class="stx"><div class="sn"></div><div class="ss"></div></div><div class="sck">' + I.check + '</div>');
    r.querySelector('.sn').textContent = name; r.querySelector('.ss').textContent = sub;
    if (art && !heart) r.querySelector('.sart').style.backgroundImage = 'url("' + String(art).replace(/"/g, '%22') + '")';
    r.onclick = function () { fn(); r.classList.toggle('on'); sync(); };
    return r;
  }
  function fillSave() {
    var x = now(); if (!x) return;
    g('save-t').textContent = x.title || ''; g('save-a').textContent = x.artist || '';
    g('save-art').style.backgroundImage = x.thumb ? 'url("' + x.thumb.replace(/"/g, '%22') + '")' : '';
    var L = g('save-list'); L.innerHTML = '';
    var favN = 0; try { favN = JSON.parse(localStorage.getItem('sovrnFav') || '[]').length; } catch (e) {}
    L.appendChild(row('Liked songs', favN + ' songs', '', liked(x), function () { clickId('fav'); }, true));
    var A = api(); (A ? A.get() : []).forEach(function (p) {
      L.appendChild(row(p.name, (p.tracks || []).length + ' songs', p.photo || (p.tracks && p.tracks[0] && p.tracks[0].thumb) || '', inPl(p, x), function () {
        p.tracks = p.tracks || [];
        var i = p.tracks.findIndex(function (t) { return t.url === x.url; });
        if (i >= 0) p.tracks.splice(i, 1); else p.tracks.push(slim(x));
        A.sv();
      }));
    });
  }
  function openSave() { if (!now()) return; fillSave(); g('save-name').value = ''; sv.classList.add('open'); }
  function closeSave() { sv.classList.remove('open'); g('save-name').blur(); try { var pg = g('pls'); if (pg && pg.classList.contains('act') && !np.classList.contains('open')) pg.click(); } catch (e) {} }
  g('save-dim').onclick = g('save-done').onclick = closeSave;
  g('save-mk').onclick = function () {
    var n = g('save-name').value.trim(), x = now(), A = api(); if (!n || !x || !A) return;
    A.mk(n, [slim(x)]); g('save-name').value = ''; g('save-name').blur(); fillSave(); sync();
  };
  g('save-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') g('save-mk').click(); });
  var sy2 = null;
  g('save-card').addEventListener('touchstart', function (e) { if (e.target.closest('#save-list,input')) return; sy2 = e.touches[0].clientY; }, { passive: true });
  g('save-card').addEventListener('touchend', function (e) { if (sy2 !== null && e.changedTouches[0].clientY - sy2 > 60) closeSave(); sy2 = null; });
  window.__sovrnSaved = saved;
  var oldBack2 = window.__sovrnBack;
  window.__sovrnBack = function () {
    if (sv.classList.contains('open')) { closeSave(); return true; }
    var e = g('eqp'); if (e && e.classList.contains('on')) { clickId('eqbtn'); return true; }
    return oldBack2();
  };

  // YouTube's 4:3 thumbnails carry black bars above and below the picture; crop them out everywhere.
  var LB = /i\.ytimg\.com\/vi\/[^/]+\/(hq|sd|)default/;
  function unbar() {
    document.querySelectorAll('img[src*="ytimg.com/vi/"]:not(.yt43)').forEach(function (i) { if (LB.test(i.src)) i.classList.add('yt43'); });
    document.querySelectorAll('[style*="ytimg.com/vi/"]:not(.ytbg)').forEach(function (e) {
      if (e.id === 'mp-art' || e.closest('#np-art')) return;
      if (LB.test(e.style.backgroundImage)) e.classList.add('ytbg');
    });
  }
  setInterval(unbar, 700); unbar();

  // dimmed backdrop behind the equalizer sheet
  var eqd = el('div', { id: 'eqdim' }); document.body.appendChild(eqd);
  eqd.addEventListener('click', function () { var e = g('eqp'); if (e && e.classList.contains('on')) clickId('eqbtn'); });
  setInterval(function () { var e = g('eqp'); eqd.classList.toggle('on', !!(e && e.classList.contains('on'))); }, 150);

  // Settings that only make sense on a computer
  function trimSettings() {
    var sp = g('sp'); if (!sp) return;
    sp.querySelectorAll('.sr').forEach(function (r) {
      var l = (r.querySelector(':scope > span') || {}).textContent || '';
      if (/^(Song in window title|Keyboard shortcuts)/.test(l.trim())) { r.classList.add('mhide'); var n = r.nextElementSibling; if (n && !n.classList.contains('sr') && !n.classList.contains('xh') && /Space play/.test(n.textContent)) n.classList.add('mhide'); }
    });
    sp.querySelectorAll('.xh').forEach(function (h) { if (/^Shortcuts$/i.test(h.textContent.trim())) h.classList.add('mhide'); });
  }
  setInterval(trimSettings, 1500); trimSettings();

  // backdrop behind the long-press menu
  var cxd = el('div', { id: 'ctxdim' }); document.body.appendChild(cxd);
  cxd.addEventListener('pointerdown', function (e) { e.preventDefault(); var c = g('ctx'); if (c) c.classList.remove('on'); cxd.classList.remove('on'); });
  setInterval(function () { var c = g('ctx'); cxd.classList.toggle('on', !!(c && c.classList.contains('on'))); }, 120);

  // Desktop hides search results after picking a song (to show lyrics beside them); on a phone keep the list.
  document.addEventListener('click', function (e) {
    var row = e.target.closest && e.target.closest('#res .row'); if (!row) return;
    var res = g('res'), q = g('q');
    setTimeout(function () { if (res && res.style.display === 'none' && q && q.value.trim()) { res.style.display = 'block'; var l = g('lyr'); if (l && !l.closest('#lv')) l.style.display = 'none'; } }, 0);
  }, true);

  // Back also closes the playlist pop-ups (New playlist, Import, Rename...).
  var oldBack3 = window.__sovrnBack;
  window.__sovrnBack = function () {
    var ov = document.querySelectorAll('.pl2-ov'); if (ov.length) {
      var o = ov[ov.length - 1], c = [].slice.call(o.querySelectorAll('button')).find(function (b) { return /^(cancel|close|no)$/i.test(b.textContent.trim()); });
      if (c) c.click(); else o.remove(); return true;
    }
    return oldBack3();
  };
})();
