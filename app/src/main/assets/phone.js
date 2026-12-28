// Android glue for the SOVRN UI: notification controls, back button, media info.
(function () {
  var N = window.Native, g = function (i) { return document.getElementById(i); };
  // Commands from the notification, the lock screen and headphones.
  window.__sovrnCmd = function (c) {
    var a = g('au'), m = /^seek:(\d+)$/.exec(c);
    if (m) { window.seek(+m[1] / 1000); return; }
    if (c === 'play' && a && !a.paused || c === 'pause' && (!a || a.paused)) return;
    var b = g({ toggle: 'pp', play: 'pp', pause: 'pp', next: 'next', prev: 'prev' }[c]);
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
  // Position and length for the progress bar on the lock screen; Android moves it along by itself between updates.
  function pushPos() {
    var a = g('au'); if (!N || !N.mediaPos || !a || !a.getAttribute('src')) return;
    var d = isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
    try { N.mediaPos(a.currentTime * 1000, d * 1000, a.playbackRate || 1); } catch (e) {}
  }
  if (a) ['playing', 'pause', 'seeked', 'durationchange', 'ratechange'].forEach(function (e) { a.addEventListener(e, pushPos); });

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

  // ---- Look settings (Settings > Customize), saved on the phone ----
  var THEMES = {
    midnight: { n: 'Midnight', c: [[96, 78, 214], [44, 92, 206], [150, 64, 190]] },
    sakura: { n: 'Sakura', c: [[236, 112, 162], [182, 92, 204], [250, 172, 142]] },
    ocean: { n: 'Ocean', c: [[24, 146, 206], [22, 192, 172], [64, 84, 206]] },
    forest: { n: 'Forest', c: [[46, 166, 96], [124, 174, 62], [22, 114, 104]] },
    sunset: { n: 'Sunset', c: [[252, 124, 62], [232, 62, 94], [250, 192, 72]] },
    neon: { n: 'Neon', c: [[255, 44, 204], [44, 232, 255], [142, 62, 255]] },
    mono: { n: 'Mono', c: [[128, 128, 142], [84, 84, 98], [166, 166, 178]] }
  };
  // Whole colour sets, the same ones the desktop app has: p is accent, background and text for Serpantinum, c the three colours of Classic.
  var SETS = {
    catppuccin: { n: 'Catppuccin', p: ['#cba6f7', '#1e1e2e', '#cdd6f4'], c: [[203, 166, 247], [245, 194, 231], [137, 220, 235]] },
    nord: { n: 'Nord', p: ['#88c0d0', '#2e3440', '#eceff4'], c: [[136, 192, 208], [94, 129, 172], [163, 190, 140]] },
    gruvbox: { n: 'Gruvbox', p: ['#fabd2f', '#282828', '#ebdbb2'], c: [[250, 189, 47], [251, 73, 52], [184, 187, 38]] },
    dracula: { n: 'Dracula', p: ['#bd93f9', '#282a36', '#f8f8f2'], c: [[189, 147, 249], [255, 121, 198], [139, 233, 253]] },
    rose: { n: 'Rosé Pine', p: ['#ebbcba', '#191724', '#e0def4'], c: [[235, 188, 186], [196, 167, 231], [156, 207, 216]] },
    tokyo: { n: 'Tokyo Night', p: ['#7aa2f7', '#1a1b26', '#c0caf5'], c: [[122, 162, 247], [187, 154, 247], [125, 207, 255]] },
    synth: { n: 'Synthwave', p: ['#ff2e97', '#170b2b', '#f6e7ff'], c: [[255, 46, 151], [75, 15, 92], [54, 226, 255]] },
    vinyl: { n: 'Vinyl lounge', p: ['#d99a4e', '#1c120c', '#f7e9d7'], c: [[217, 154, 78], [201, 103, 74], [59, 36, 21]] },
    terminal: { n: 'Terminal', p: ['#5fe08f', '#050805', '#b6f5c9'], c: [[95, 224, 143], [30, 90, 50], [10, 40, 22]] },
    coal: { n: 'Black', p: ['#c9ccd6', '#000000', '#eceef4'], c: [[90, 92, 100], [40, 41, 46], [24, 24, 28]] }
  };
  var LOOK0 = { font: '', hTitle: 'sovrn', homeOff: [], ownH: 265, ownS: 70, ownB: 40, pic: 0, picDim: 45, picBlur: 0, lySz: 26, lyW: 700, lyDim: 40, lyCol: 'ac', lyCase: 'none', lyFont: '',
    theme: 'cover', bg: 'aurora', speed: 'normal', sparks: true, grain: true, blur: 26, tint: 55, nav: 35, rad: 18, art: 'round', mp: 'glass', bars: true,
    screen: 'full', haptic: true, swipe: true, react: true, strength: 100, count: 36, shape: 'dots', ring: true, spec: true, flash: true, hero: true };
  // The Serpantinum design (see serp.css) starts from other values. LOOK0 is the look SOVRN had before, now called Classic.
  var St = window.Studio, SERP = { theme: 'phone', bg: 'flat', sparks: false, grain: false, mp: 'solid', art: 'disc', spec: false, flash: false };
  function serp() { return St.S.skin !== 'classic'; }
  function look0() { return Object.assign({}, LOOK0, serp() ? SERP : {}, { d: serp() ? 'serp' : 'classic' }); }
  var look = look0();
  // Moves to the design in use: what nobody touched takes the new design's value, chosen things stay.
  function reskin(l) { var to = serp() ? 'serp' : 'classic', from = l.d || 'classic'; if (from !== to) for (var k in SERP) { var a = from === 'serp' ? SERP[k] : LOOK0[k], b = to === 'serp' ? SERP[k] : LOOK0[k]; if (l[k] === undefined || l[k] === a) l[k] = b; } l.d = to; return l; }
  try { var kept = JSON.parse(localStorage.getItem('sovrnLook')); if (kept) Object.assign(look, reskin(Object.assign({}, LOOK0, kept.d === 'serp' ? SERP : {}, kept))); } catch (e) {}
  function applyLook() {
    var r = document.documentElement.style, B = document.body.classList;
    r.setProperty('--gb', look.blur + 'px'); r.setProperty('--ga', look.tint / 100); r.setProperty('--na', look.nav / 100);
    r.setProperty('--rad', look.rad + 'px'); r.setProperty('--spd', { calm: 1.8, normal: 1, lively: .55 }[look.speed] || 1);
    [].slice.call(B).forEach(function (c) { if (/^(bg|art|mp)-/.test(c)) B.remove(c); });
    B.add('bg-' + look.bg); B.add('art-' + look.art); B.add('mp-' + look.mp);
    r.setProperty('--picd', 1 - look.picDim / 100); r.setProperty('--picb', look.picBlur + 'px'); fonts();
    B.toggle('lk-sparks', !!look.sparks); B.toggle('lk-grain', !!look.grain); B.toggle('lk-bars', !!look.bars); B.toggle('lk-hero', !!look.hero); B.toggle('lk-react', !!look.react);
  }
  var FONTS = [['', 'Normal'], ['Fredoka', 'Round'], ['serif', 'Serif'], ['monospace', 'Typewriter'], ['sans-serif-condensed', 'Narrow'], ['casual', 'Casual'], ['cursive', 'Handwriting']];
  // Letters and lyrics. The rules go into the layer above the design, see serp.css.
  function fonts() {
    var e = g('lkfont'); if (!e) { e = document.createElement('style'); e.id = 'lkfont'; document.head.appendChild(e); }
    var ok = function (f) { return FONTS.some(function (x) { return x[0] === f; }) && f; }, f = ok(look.font), l = ok(look.lyFont), n = function (v, d) { return isFinite(v) ? +v : d; }, o = [];
    if (f) o.push('body :is(div,span,b,small,p,button,input,h1,h2,h3,label,a,em,i){font-family:' + f + ',system-ui,sans-serif!important}');
    o.push('#lv #lin>div{font-size:' + n(look.lySz, 26) + 'px!important;font-weight:' + n(look.lyW, 700) + '!important;text-transform:' + (/^(lower|upper)case$/.test(look.lyCase) ? look.lyCase : 'none') + '!important' + (l ? ';font-family:' + l + ',system-ui,sans-serif!important' : '') + '}');
    o.push('#lv #lin>div:not(.on){opacity:' + n(look.lyDim, 40) / 100 + '!important}'); if (look.lyCol === 'fg') o.push('#lv #lin>div.on{color:' + (serp() ? 'var(--text)' : '#fff') + '!important}');
    var t = '@layer calm,own,studio,serp,soft;@layer studio{' + o.join('') + '}'; if (e.textContent !== t) e.textContent = t;
  }
  function screenMode() { try { N && N.fullscreen && N.fullscreen(look.screen); } catch (e) {} }
  St.on(function (s, ks) { if (!ks || !ks.has('skin')) return; reskin(look); saveLook(); done0(); repaint(); });
  function done0() { try { window.__sovrnSparks(); } catch (e) {} }
  // ---- Colour sets and the user's own colour ----
  function hslHex(h, s, l) { var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return ('0' + Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16)).slice(-2); }; return '#' + f(0) + f(8) + f(4); }
  function own3() { var h = look.ownH, s = look.ownS / 100; return { p: [hslHex(h, s, .74), hslHex(h, s * .4, .015 + look.ownB / 100 * .15), hslHex(h, s * .25, .93)], c: [St.C.rgb(hslHex(h, s, .6)), St.C.rgb(hslHex((h + 40) % 360, s, .5)), St.C.rgb(hslHex((h + 320) % 360, s, .5))] }; }
  function setNow() { return look.theme === 'own' ? own3() : SETS[look.theme]; }
  function mix2(a, b, k) { a = St.C.rgb(a); b = St.C.rgb(b); return St.C.hex(a.map(function (v, i) { return Math.round(v + (b[i] - v) * k); })); }
  var palWas = '';
  function setPal() {
    var s = serp() && setNow(), k = s ? s.p.join() : ''; if (k === palWas) return; palWas = k; var a = s && s.p[0], b = s && s.p[1], t = s && s.p[2];
    window.__sovrnOwnPal = s ? { primary: a, secondary: mix2(a, t, .35), tertiary: mix2(a, t, .6), onSurface: t, onSurfaceVariant: mix2(t, b, .2), outline: mix2(t, b, .42), surface: mix2(b, t, .03), surfaceContainerLowest: b, surfaceContainer: mix2(b, t, .07), surfaceContainerHigh: mix2(b, t, .12), surfaceContainerHighest: mix2(b, t, .18) } : null;
    window.__sovrnColours(); if (window.Serp) window.Serp.palette();
  }
  function saveLook() { try { localStorage.setItem('sovrnLook', JSON.stringify(look)); } catch (e) {} applyLook(); }
  applyLook(); screenMode();

  // Background follows the colours of the song's cover.
  var bg = document.createElement('div'); bg.id = 'coverbg';
  var layers = [document.createElement('i'), document.createElement('i')], top = 0;
  layers.forEach(function (l) { l.innerHTML = '<b></b><b></b><b></b>'; bg.appendChild(l); });
  var bgArt = document.createElement('div'); bgArt.id = 'lkart'; bg.appendChild(bgArt);
  var sparks = document.createElement('canvas'); sparks.id = 'lksparks'; bg.appendChild(sparks);
  var grain = document.createElement('div'); grain.id = 'lkgrain'; bg.appendChild(grain);
  document.body.insertBefore(bg, document.body.firstChild);
  var lastThumb = '', coverPal = null;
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
  // Serpantinum writes dark text on a light accent, so its accent is lifted instead of darkened.
  function lift(c) { var m = Math.max(c[0], c[1], c[2]) || 1, k = Math.max(1, 205 / m); return c.slice(0, 3).map(function (v) { v = Math.min(255, v * k); return Math.round(v + (235 - v) * .18); }); }
  function accent(c) {
    var r = document.documentElement.style;
    if (!c) { r.removeProperty('--ac'); r.removeProperty('--on'); } else { r.setProperty('--ac', c.join(',')); if (serp()) r.setProperty('--on', St.C.lum(c) > .22 ? '#0b0f0e' : '#ffffff'); else r.removeProperty('--on'); }
    if (window.Serp) window.Serp.tint();
  }
  function paint(cols) {
    var a = tone(cols[0], .42), b = tone(cols[1], .32), c = tone(cols[2], .22), base = tone(cols[0], .07);
    var next = layers[1 - top];
    var root = document.documentElement.style;
    [['--c1', a], ['--c2', b], ['--c3', c], ['--cb', base]].forEach(function (v) { next.style.setProperty(v[0], v[1].join(',')); root.setProperty(v[0], v[1].join(',')); });
    next.classList.add('on'); layers[top].classList.remove('on'); top = 1 - top;
    document.documentElement.style.setProperty('--mpc', tone(cols[0], .3).join(','));
    // accent (buttons, sliders, glows) follows the cover too, kept dark enough for white text
    accent(serp() ? (look.theme === 'phone' || setNow() ? null : lift(vivid(cols))) : tone(vivid(cols), .42));
    try { N && N.bars && N.bars(serp() && look.bg === 'flat' ? hex((getComputedStyle(document.documentElement).getPropertyValue('--sf') || '9,15,13').split(',').map(Number)) : hex(tone(cols[0], .12))); } catch (e) {}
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
    backPic();
    loadImg(u).then(function (img) { if (u !== lastThumb) return; var p = palette(img); if (p.length) { coverPal = p; repaint(); } trimBars(img); }).catch(function () {});
  }
  // Colours come from the cover, unless a theme is picked in Settings > Customize.
  function backPic() { var u = look.bg === 'pic' ? (look.pic ? 'http://127.0.0.1:47822/backdrop?v=' + look.pic : '') : lastThumb, v = u ? 'url("' + u.replace(/"/g, '%22') + '")' : ''; if (bgArt.style.backgroundImage !== v) bgArt.style.backgroundImage = v; }
  function repaint() { setPal(); backPic(); var t = THEMES[look.theme] || setNow(); if (t) paint(t.c); else if (coverPal) paint(coverPal); else if (serp()) accent(null); }
  window.__sovrnRepaint = repaint;
  setInterval(cover, 1000); repaint();

  // ---- Seeking: the desktop reloads the stream with &t= (an ffmpeg option); here the stream itself is seekable. ----
  window.seek = function (t) {
    t = Math.max(0, t || 0); try { direct = true; off = 0; } catch (e) {}
    if (window.__sovrnResume) { window.__sovrnResume.t = t; return; } // a song from last time that has not been started yet
    var a = g('au'); if (a) a.currentTime = t;
  };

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
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/></svg>',
    queue: '<svg viewBox="0 0 24 24"><path d="M4 6h12M4 12h12M4 18h8"/><path d="M18 15v6l4-3z"/></svg>'
  };
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; return e; }
  function clickId(id) { var b = g(id); if (b) b.click(); }

  // tabs
  var nav = el('nav', { id: 'mnav' });
  var tabs = [['home', 'Home', I.home, 'home'], ['srchbtn', 'Search', I.search, 'search'], ['pls', 'Library', I.lib, 'lib'], ['gear', 'Settings', I.gear, 'set']];
  tabs.forEach(function (t) {
    var b = el('button', { id: 'mt-' + t[0], 'data-for': t[0], 'aria-label': t[1] }, t[2] + '<span>' + t[1] + '</span>');
    b.onclick = function () {
      var s = g('sov'); if (t[0] !== 'gear' && s && s.classList.contains('open')) window.__sovrnBack();
      if (t[0] === 'gear' && s && s.classList.contains('open')) { window.__sovrnBack(); return; }
      var again = b.classList.contains('on');
      clickId(t[0]); if (t[0] === 'srchbtn') setTimeout(function () { var q = g('q'); if (q) { q.focus(); if (again) q.select(); } }, 150);
      if (again) [g('homepg'), g('res')].forEach(function (p) { if (p) p.scrollTo({ top: 0, behavior: 'smooth' }); });
    };
    nav.appendChild(b);
  });
  nav.appendChild(el('i', { id: 'mnav-pill' }));
  document.body.appendChild(nav);

  // mini player
  var mp = el('div', { id: 'mp' },
    '<div id="mp-art"><span id="mp-eqb"><b></b><b></b><b></b></span></div><div id="mp-txt"><div id="mp-t"></div><div id="mp-a"></div></div>' +
    '<button class="fav" id="mp-fav" aria-label="Like">' + I.heart + '</button><button class="pp" id="mp-pp" aria-label="Play">' + I.play + '</button>' +
    '<div id="mp-prog"><i></i></div>');
  document.body.appendChild(mp);

  // now playing
  var np = el('div', { id: 'np' },
    '<div id="np-bg"></div><div id="np-head"><button id="np-close" aria-label="Close">' + I.down + '</button><span>Now playing</span><button id="np-q" aria-label="Playlist">' + I.queue + '</button></div>' +
    '<div id="np-art"><div></div></div>' +
    '<div id="np-info"><div><div id="np-t"></div><div id="np-a"></div></div><button class="fav" id="np-fav" aria-label="Like">' + I.heart + '</button></div>' +
    '<div id="np-seek"><div id="np-flow" aria-hidden="true"><i></i></div><input type="range" id="np-r" min="0" max="1000" value="0"><div id="np-times"><span id="np-cur">0:00</span><span id="np-dur">0:00</span></div></div>' +
    '<div id="np-ctl"><button class="sm" id="np-shuf" aria-label="Shuffle">' + I.shuf + '</button><button class="sk" id="np-prev" aria-label="Previous">' + I.prev + '</button>' +
    '<button class="pp" id="np-pp" aria-label="Play">' + I.play + '</button><button class="sk" id="np-next" aria-label="Next">' + I.next + '</button>' +
    '<button class="sm" id="np-rep" aria-label="Repeat">' + I.rep + '</button></div>' +
    '<div id="np-foot"><button id="np-lyr">' + I.lyr + 'Lyrics</button><button id="np-sleep" class="ic" aria-label="Sleep timer">' + I.moon + '<span></span></button>' +
    '<button id="np-share" class="ic" aria-label="Share">' + I.share + '</button><button id="np-eq">' + I.eq + 'Equalizer</button></div>');
  document.body.appendChild(np);

  // While Now playing covers the screen, the page under it is hidden so the phone stops drawing it.
  var npT = 0;
  function openNp() { np.classList.add('open'); document.body.classList.add('np-open'); clearTimeout(npT); npT = setTimeout(function () { if (np.classList.contains('open')) document.body.classList.add('np-full'); }, 420); setTimeout(function () { try { fitArt(); } catch (e) {} }, 50); }
  function closeNp() { document.body.classList.remove('np-full'); np.classList.remove('open'); np.style.transform = ''; clearTimeout(npT); npT = setTimeout(function () { if (!np.classList.contains('open')) document.body.classList.remove('np-open'); }, 420); }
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
  // Swipes. The direction is decided after the first few pixels: down closes the sheet,
  // sideways on the cover or the mini player changes the song.
  function swipe(box, o) {
    var x0, y0, dx, dy, ax = null, on = false;
    box.addEventListener('touchstart', function (e) {
      on = e.touches.length === 1 && !(o.skip && e.target.closest(o.skip)); if (!on) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = dy = 0; ax = null;
    }, { passive: true });
    box.addEventListener('touchmove', function (e) {
      if (!on) return; dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0;
      if (!ax) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        ax = Math.abs(dx) > Math.abs(dy) ? (look.swipe && (!o.sideOn || e.target.closest(o.sideOn)) ? 'x' : 'none') : 'y';
        if (ax === 'y' && o.yStart) o.yStart();
      }
      if (ax === 'x') o.side().forEach(function (n) { n.style.transition = 'none'; n.style.translate = dx * .6 + 'px 0'; n.style.opacity = String(Math.max(.25, 1 - Math.abs(dx) / 320)); });
      else if (ax === 'y' && o.y) o.y(dy);
    }, { passive: true });
    function end(ok) {
      if (!on) return; on = false;
      if (ax === 'y' && o.yEnd) o.yEnd(ok ? dy : 0);
      if (ax !== 'x') return;
      var go2 = ok && Math.abs(dx) > 70;
      o.side().forEach(function (n) { n.style.transition = 'translate .28s cubic-bezier(.2,.9,.25,1), opacity .28s'; n.style.translate = ''; n.style.opacity = ''; setTimeout(function () { n.style.transition = ''; }, 300); });
      if (go2) { clickId(dx < 0 ? 'next' : 'prev'); setTimeout(sync, 60); }
    }
    box.addEventListener('touchend', function () { end(true); });
    box.addEventListener('touchcancel', function () { end(false); });
  }
  swipe(np, {
    skip: '#np-seek,#np-ctl,#np-foot', sideOn: '#np-art,#np-info', side: function () { return [np.querySelector('#np-art > div')]; },
    yStart: function () { np.classList.add('drag'); document.body.classList.remove('np-full'); },
    y: function (d) { np.style.transform = 'translateY(' + Math.max(0, d) + 'px)'; },
    yEnd: function (d) {
      np.classList.remove('drag'); if (d > 120) return closeNp();
      np.style.transform = ''; clearTimeout(npT); npT = setTimeout(function () { if (np.classList.contains('open')) document.body.classList.add('np-full'); }, 420);
    }
  });
  swipe(mp, { side: function () { return [g('mp-txt'), g('mp-art')]; }, yEnd: function (d) { if (d < -40) openNp(); } });

  // seek bar
  var rng = g('np-r'), dragging = false, flowed = g('np-flow').firstChild;
  // Serpantinum's own moving parts (desk/serp.js is loaded after this file): the flowing seek bar and the disc
  addEventListener('load', function () {
    if (!window.Serp) return; window.Serp.flow(g('np-flow'), flowed, function () { return dragging ? rng.value / 10 + '%' : ''; });
    window.Serp.disc(g('np-art'), np.querySelector('#np-art > div')); repaint();
  });
  var fmt2 = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); };
  function length() { var a = g('au'); var d = a && isFinite(a.duration) && a.duration > 0 ? a.duration : 0; try { if (!d && typeof dur !== 'undefined') d = dur; } catch (e) {} return d || 0; }
  rng.addEventListener('input', function () { dragging = true; var d = length(); g('np-cur').textContent = fmt2(rng.value / 1000 * d); rng.style.setProperty('--p', rng.value / 10 + '%'); if (window.Serp) window.Serp.wake(); });
  rng.addEventListener('change', function () { var d = length(); if (d) window.seek(rng.value / 1000 * d); dragging = false; });

  var lastArt = '', lastUrl = '', savedUrl = '', wasSaved = false, lastTab = null;
  // a wave of the new song's colour spreads out from the mini player
  var wv = el('i', { id: 'lkwave' }); bg.appendChild(wv); bg.insertBefore(el('i', { id: 'lkpulse' }), sparks);
  function wave() { if (!look.flash) return; var r = mp.getBoundingClientRect(); wv.style.left = (r.left + 34) + 'px'; wv.style.top = (r.top + r.height / 2) + 'px'; setTimeout(function () { replay(wv, 'go'); }, 350); }
  // Now playing background: the cover shrunk to 24px and stretched, which looks like a heavy blur
  // but costs nothing to draw (a live 70px CSS blur on a moving full-screen layer made it judder).
  function softBg(u) {
    var b2 = g('np-bg'); if (!u) { b2.style.backgroundImage = ''; return; }
    loadImg(u).then(function (img) {
      if (u !== lastArt) return;
      var c = document.createElement('canvas'); c.width = c.height = 24; var x2 = c.getContext('2d');
      try { x2.filter = 'saturate(1.5) brightness(.8)'; } catch (e) {}
      x2.drawImage(img, 0, 0, 24, 24);
      // blow it up once with a blur so the stretched picture has no blocky edges
      var c2 = document.createElement('canvas'); c2.width = c2.height = 120; var x3 = c2.getContext('2d');
      try { x3.filter = 'blur(7px)'; } catch (e) {}
      x3.drawImage(c, -12, -12, 144, 144); b2.style.backgroundImage = 'url(' + c2.toDataURL('image/jpeg', .9) + ')';
    }).catch(function () { b2.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; });
  }
  // restarts a CSS animation that is tied to a class
  function replay(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); clearTimeout(e['_t' + c]); e['_t' + c] = setTimeout(function () { e.classList.remove(c); }, 900); }
  // little hearts flying out of a button
  function burst(b) {
    if (!b || document.body.classList.contains('noanim')) return; var r = b.getBoundingClientRect(); if (!r.width) return;
    replay(b, 'pop');
    for (var i = 0; i < 10; i++) {
      var d = document.createElement('i'), a = i / 10 * Math.PI * 2 + Math.random() * .4, dist = 26 + Math.random() * 22;
      d.className = 'lkburst'; d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height / 2) + 'px';
      d.style.setProperty('--dx', Math.cos(a) * dist + 'px'); d.style.setProperty('--dy', Math.sin(a) * dist + 'px');
      d.style.setProperty('--col', ['#ff4d6d', '#ff8fa8', 'rgb(' + getComputedStyle(document.documentElement).getPropertyValue('--ac') + ')'][i % 3]);
      document.body.appendChild(d); setTimeout(function (n) { n.remove(); }.bind(null, d), 800);
    }
  }
  function sync() {
    var x = now(), a = g('au'), has = !!(x && x.url);
    document.body.classList.toggle('np-none', !has);
    if (!has) return;
    var playing = a && !a.paused;
    [g('mp-pp'), g('np-pp')].forEach(function (b) { var want = playing ? 'pause' : 'play'; if (b.dataset.s !== want) { b.dataset.s = want; b.innerHTML = I[want]; } });
    np.classList.toggle('paused', !playing); mp.classList.toggle('playing', !!playing);
    if (x.url !== lastUrl) { if (lastUrl) { replay(mp, 'chg'); replay(np, 'chg'); wave(); } lastUrl = x.url; }
    var tt = x.title || '', ta = x.artist || '';
    if (g('mp-t').textContent !== tt) { g('mp-t').textContent = tt; if (serp() && window.Serp) { g('np-t')._n = 0; window.Serp.letters(g('np-t'), tt); } else { g('np-t')._t = null; g('np-t').textContent = tt; } }
    if (g('mp-a').textContent !== ta) g('mp-a').textContent = g('np-a').textContent = ta;
    if (x.thumb !== lastArt) { lastArt = x.thumb || ''; var u = lastArt ? 'url("' + lastArt.replace(/"/g, '%22') + '")' : ''; var yt = /i\.ytimg\.com\/vi\/[^/]+\/(hq|mq|sd)?default/.test(lastArt); [g('mp-art'), np.querySelector('#np-art div')].forEach(function (e) { e.style.backgroundImage = u; e.classList.toggle('yt', yt); }); softBg(lastArt); }
    var on = function (id) { var e = g(id); return !!(e && e.classList.contains('on')); };
    var sd = window.__sovrnSaved ? window.__sovrnSaved(x) : on('fav'); g('mp-fav').classList.toggle('on', sd); g('np-fav').classList.toggle('on', sd);
    if (sd && savedUrl === x.url && !wasSaved) [g('mp-fav'), g('np-fav')].forEach(burst);
    savedUrl = x.url; wasSaved = sd;
    g('np-shuf').classList.toggle('on', on('shuf'));
    g('np-rep').classList.toggle('on', on('rep')); g('np-rep').classList.toggle('one', !!(g('rep') && g('rep').classList.contains('one')));
    var rs = window.__sovrnResume, d = length(), t = rs ? rs.t : a ? a.currentTime : 0, p = d ? Math.min(1, t / d) : 0;
    mp.querySelector('#mp-prog i').style.width = (p * 100) + '%';
    if (!dragging) { rng.value = Math.round(p * 1000); rng.style.setProperty('--p', p * 100 + '%'); flowed.style.width = p * 100 + '%'; g('np-cur').textContent = fmt2(t); }
    g('np-dur').textContent = fmt2(d);
    tabsOn();
  }
  // which tab is showing; slides the highlight under it and fades the page in on a change
  function tabsOn() {
    var sov = g('sov'), setOpen = !!(sov && sov.classList.contains('open')), cur2 = -1;
    nav.querySelectorAll('button').forEach(function (b, i) {
      var id = b.getAttribute('data-for'), t2 = g(id);
      var on = id === 'gear' ? setOpen : (!setOpen && !!(t2 && t2.classList.contains('act') || id === 'pls' && g('statbtn') && g('statbtn').classList.contains('act')));
      if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.classList.toggle('act', on); } if (on) cur2 = i;
    });
    nav.classList.toggle('nopill', cur2 < 0); if (cur2 >= 0) nav.style.setProperty('--ti', cur2);
    if (!serp() && lastTab !== null && cur2 !== lastTab && cur2 !== 3 && lastTab !== 3) replay(document.body, 'pgchg');
    lastTab = cur2;
  }
  function syncTabs() { var x = now(); if (!(x && x.url)) { document.body.classList.add('np-none'); tabsOn(); } }
  if (a) ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach(function (ev) { a.addEventListener(ev, sync); });
  setInterval(function () { if (document.hidden) return; sync(); syncTabs(); }, 300);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { sync(); syncTabs(); } });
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
  // runs f now and whenever the element's class changes (cheaper than checking on a timer)
  function onClass(id, f) { var e = g(id); if (!e) return; new MutationObserver(function () { f(e); }).observe(e, { attributes: true, attributeFilter: ['class'] }); f(e); }
  onClass('eqp', function (e) { eqd.classList.toggle('on', e.classList.contains('on')); });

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
  onClass('ctx', function (c) { cxd.classList.toggle('on', c.classList.contains('on')); });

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

  // ---- Touch ripples ----
  var RIP = '#mnav button, #mp button, #np-ctl button, #np-foot button, #np-head button, #save-done, #save-new button, .lkc, .lkp, #stabs button, #lkreset';
  document.addEventListener('pointerdown', function (e) {
    var b = !serp() && e.target.closest && e.target.closest(RIP); if (!b || document.body.classList.contains('noanim')) return;
    var r = b.getBoundingClientRect(), d = document.createElement('span');
    d.className = 'lkrip'; d.style.left = (e.clientX - r.left) + 'px'; d.style.top = (e.clientY - r.top) + 'px';
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.style.overflow = 'hidden'; b.appendChild(d); setTimeout(function () { d.remove(); }, 650);
  }, true);

  // ---- Beat engine: reads the music (or makes up a beat) and drives everything that moves with it ----
  // The desktop page already sends the audio through Web Audio for its equalizer (window._vctx, window._eqF);
  // a second analyser is tapped onto the end of that chain. If the song's audio cannot be read
  // (silence from the analyser while playing), a made-up beat keeps the visuals alive.
  var beat = { bass: 0, mid: 0, high: 0, lvl: 0, real: false, bands: new Float32Array(32) };
  window.__sovrnBeat = beat;
  (function () {
    var an = null, fd = null, silent = 0, avg = 0, lastKick = 0, last = 0, simT = 0;
    function tap() {
      if (an || !window._vctx || !window._eqF || !window._eqF.length) return;
      try { an = window._vctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .55; window._eqF[window._eqF.length - 1].connect(an); fd = new Uint8Array(an.frequencyBinCount); } catch (e) { an = null; }
    }
    function env(o, v, up, down) { return v > o ? o + (v - o) * up : o + (v - o) * down; }
    // sparkle sprites, redrawn when the accent colour changes
    var cx = sparks.getContext('2d'), P = [], rings = [], W = 0, H = 0, dpr = Math.min(1.5, window.devicePixelRatio || 1), col = '', sprite = null, spriteKey = '';
    function size() { W = innerWidth; H = innerHeight; sparks.width = W * dpr; sparks.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function mkSprite() {
      var k = col + look.shape; if (k === spriteKey) return; spriteKey = k;
      var c = document.createElement('canvas'); c.width = c.height = 48; var x = c.getContext('2d'), m = 24;
      if (look.shape === 'stars') {
        var gr = x.createRadialGradient(m, m, 0, m, m, 10); gr.addColorStop(0, 'rgba(' + col + ',1)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
        x.fillStyle = gr; x.fillRect(0, 0, 48, 48); x.fillStyle = 'rgba(255,255,255,.95)';
        x.beginPath(); for (var i = 0; i < 8; i++) { var r = i % 2 ? 3 : 22, a = i / 8 * Math.PI * 2; x.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); } x.closePath(); x.fill();
      } else if (look.shape === 'bubbles') {
        x.strokeStyle = 'rgba(' + col + ',.9)'; x.lineWidth = 2.2; x.beginPath(); x.arc(m, m, 15, 0, 6.3); x.stroke();
        x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(m - 6, m - 6, 3.2, 0, 6.3); x.fill();
      } else {
        var gr2 = x.createRadialGradient(m, m, 0, m, m, m); gr2.addColorStop(0, 'rgba(255,255,255,1)'); gr2.addColorStop(.18, 'rgba(' + col + ',.9)'); gr2.addColorStop(1, 'rgba(' + col + ',0)');
        x.fillStyle = gr2; x.fillRect(0, 0, 48, 48);
      }
      sprite = c;
    }
    function mk(y, fast) { return { x: Math.random() * W, y: y === undefined ? Math.random() * H : y, r: .5 + Math.random() * 1.6, v: (.15 + Math.random() * .45) * (fast ? 6 : 1), ph: Math.random() * 6.3, w: .35 + Math.random() * .65, f: fast ? 1 : 0 }; }
    function tint() { var a = getComputedStyle(document.documentElement).getPropertyValue('--ac').trim().split(',').map(Number); if (a.length === 3) col = a.map(function (v) { return Math.round(v + (255 - v) * .55); }).join(','); mkSprite(); }

    // mini player spectrum and the ring round the Now playing cover
    var mv = el('canvas', { id: 'mpviz' }); mp.insertBefore(mv, mp.firstChild); var mvx = mv.getContext('2d');
    var nv = el('canvas', { id: 'npviz' }); g('np-art').insertBefore(nv, g('np-art').firstChild); var nvx = nv.getContext('2d');
    var bars = [].slice.call(g('mp-eqb').children);

    function analyse(t, playing) {
      tap(); var b = 0, m = 0, h = 0, got = false;
      if (an && playing) {
        an.getByteFrequencyData(fd); var s = 0; for (var i = 0; i < fd.length; i++) s += fd[i];
        if (s > 0) { got = true; silent = 0; } else silent++;
        if (got) {
          for (i = 0; i < 3; i++) b += fd[i]; b /= 3 * 255;
          for (i = 3; i < 24; i++) m += fd[i]; m /= 21 * 255;
          for (i = 24; i < 90; i++) h += fd[i]; h /= 66 * 255;
          for (i = 0; i < 32; i++) { var lo = Math.floor(Math.pow(i / 32, 1.6) * 100), hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / 32, 1.6) * 100)), v = 0; for (var k = lo; k < hi; k++) v += fd[k]; beat.bands[i] = env(beat.bands[i], v / (hi - lo) / 255, .6, .18); }
        }
      }
      beat.real = got || (an && playing && silent < 30 && beat.real);
      if (!got && playing) {
        // made-up beat at 118 bpm with a little wobble
        simT += 1 / 30; var ph = (simT * 118 / 60) % 1, kick = Math.exp(-ph * 7);
        b = .25 + .6 * kick; m = .35 + .15 * Math.sin(simT * 2.1) + .1 * Math.random(); h = .2 + .15 * Math.random() * (ph > .5 ? 1 : .4);
        for (i = 0; i < 32; i++) beat.bands[i] = env(beat.bands[i], Math.max(0, (i < 6 ? b : i < 20 ? m : h) * (.6 + .5 * Math.random()) * (1 - i / 48)), .5, .2);
      }
      if (!playing) for (i = 0; i < 32; i++) beat.bands[i] *= .9;
      var st = look.react ? look.strength / 100 : 0;
      beat.bass = env(beat.bass, b * st, .7, .12); beat.mid = env(beat.mid, m * st, .5, .1); beat.high = env(beat.high, h * st, .5, .15);
      beat.lvl = (beat.bass + beat.mid + beat.high) / 3;
      avg = avg * .96 + beat.bass * .04;
      if (playing && st && beat.bass > .3 && beat.bass > avg * 1.3 && t - lastKick > 260) { lastKick = t; onKick(); }
    }
    function onKick() {
      if (np.classList.contains('open')) return;
      if (look.flash) { rings.push({ r: 20, a: .55 }); var h2 = g('lkhero'); if (h2 && homeOn) replay(h2, 'kick'); }
      if (look.sparks) for (var i = 0; i < 4; i++) P.push(mk(H + 10, true));
    }
    // The beat only moves transform and opacity of a few small layers: those are redrawn by the GPU
    // without restyling the page, which is what made Now playing judder.
    var done = {};
    function put(e, prop, val) { if (!e) return; var k = (e.id || e.className) + prop; if (done[k] === val) return; done[k] = val; e.style[prop] = val; }
    var mpGlow = el('i', { id: 'mp-glow' }); mp.insertBefore(mpGlow, mp.firstChild);
    var npGlow = el('i', { id: 'np-glow' }); np.insertBefore(npGlow, np.firstChild.nextSibling);
    function vars() {
      var b = Math.min(1, beat.bass), r2 = function (x) { return Math.round(x * 100) / 100; };
      if (np.classList.contains('open')) {
        put(npGlow, 'opacity', String(r2(b * .8)));
        put(g('np-art'), 'transform', 'scale(' + r2(1 + b * .035) + ')');
        return;
      }
      put(g('lkpulse'), 'opacity', String(r2(b * .9)));
      layers.forEach(function (l) { put(l, 'transform', 'scale(' + r2(1 + b * .07) + ')'); });
      put(mpGlow, 'opacity', String(r2(.25 + b * .75)));
      put(g('mp-art'), 'transform', 'scale(' + r2(1 + b * .06) + ')');
      var hero = g('lkhero');
      if (hero && homeOn) {
        put(hero.querySelector('.lh-halo'), 'transform', 'scale(' + r2(.9 + b * .4) + ')');
        put(hero.querySelector('.lh-halo'), 'opacity', String(r2(.55 + b * .45)));
        put(hero.querySelector('.lh-mark'), 'transform', 'scale(' + r2(1 + b * .14) + ')');
      }
    }
    function drawSparks() {
      cx.clearRect(0, 0, W, H); if (!look.sparks || look.bg === 'black' && !beat.lvl) return;
      while (P.filter(function (p) { return !p.f; }).length < look.count) P.push(mk());
      var sp = 1 + beat.bass * 4, gl = .55 + beat.lvl * 1.2, grow = 1 + beat.bass * .8;
      cx.globalCompositeOperation = 'lighter';
      for (var i = P.length - 1; i >= 0; i--) {
        var p = P[i]; p.y -= p.v * sp; p.ph += .02 + beat.high * .05; p.x += Math.sin(p.ph) * (.25 + beat.mid);
        if (p.y < -20) { if (p.f || P.length > look.count + 20) { P.splice(i, 1); continue; } P[i] = p = mk(H + 10); }
        var s = p.r * 9 * grow * (p.f ? 1.3 : 1); cx.globalAlpha = Math.min(1, (.35 + .35 * Math.sin(p.ph * 2)) * p.w * gl);
        cx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s);
      }
      cx.globalAlpha = 1;
      rings = rings.filter(function (r) { r.r += 9; r.a *= .94; return r.a > .02; });
      rings.forEach(function (r) { cx.strokeStyle = 'rgba(' + col + ',' + r.a + ')'; cx.lineWidth = 2; cx.beginPath(); cx.arc(W / 2, H + 40, r.r * 2, 0, 6.3); cx.stroke(); });
    }
    function drawMini() {
      var w = mvW, h = mvH; if (!w) return;
      if (mv.width !== w * dpr) { mv.width = w * dpr; mv.height = h * dpr; }
      mvx.setTransform(dpr, 0, 0, dpr, 0, 0); mvx.clearRect(0, 0, w, h); if (!look.spec) return;
      var n = 32, bw = w / n; mvx.fillStyle = 'rgba(' + col + ',.22)';
      for (var i = 0; i < n; i++) { var v = beat.bands[i] * (look.strength / 100), bh = Math.max(1, v * h * .9); mvx.fillRect(i * bw + 1, h - bh, bw - 2, bh); }
      bars.forEach(function (b, i) { b.style.transform = 'scaleY(' + Math.max(.15, Math.min(1, beat.bands[[1, 8, 18][i]] * 1.6)) + ')'; });
    }
    var artW = 0, homeOn = false, mvW = 0, mvH = 0;
    function measure() { artW = 0; mvW = mv.clientWidth; mvH = mv.clientHeight; var hp = g('homepg'); homeOn = !!(hp && hp.offsetParent !== null); }
    addEventListener('resize', function () { setTimeout(measure, 100); }); setInterval(measure, 1000);
    new MutationObserver(function () { setTimeout(measure, 450); }).observe(np, { attributes: true, attributeFilter: ['class'] });
    var ANG = []; for (var q = 0; q < 72; q++) { var aa = q / 72 * Math.PI * 2 - Math.PI / 2; ANG.push([Math.cos(aa), Math.sin(aa)]); }
    function drawRing() {
      // sizes are read only when they can change (reading them every frame forced a full layout each frame)
      if (!artW) { var art = np.querySelector('#np-art > div'); artW = art ? art.clientWidth : 0; } var A = artW; if (!A) return;
      var S = Math.round(A * 1.6); if (nv.width !== S * dpr) { nv.width = nv.height = S * dpr; nv.style.width = nv.style.height = S + 'px'; }
      nvx.setTransform(dpr, 0, 0, dpr, 0, 0); nvx.clearRect(0, 0, S, S); if (!look.ring || look.art === 'disc') return;
      var c = S / 2, r0 = A / 2 * (look.art === 'vinyl' ? 1.04 : .92), n = 72;
      // all bars in one path and one stroke: far cheaper than a stroke per bar
      nvx.lineCap = 'round'; nvx.lineWidth = Math.max(2, A / 110); nvx.strokeStyle = 'rgba(' + col + ',.85)'; nvx.beginPath();
      for (var i = 0; i < n; i++) {
        var j = i < n / 2 ? i : n - 1 - i, v = beat.bands[Math.floor(j / (n / 2) * 28)] * (look.strength / 100), len = 4 + v * A * .2, a = ANG[i];
        nvx.moveTo(c + a[0] * r0, c + a[1] * r0); nvx.lineTo(c + a[0] * (r0 + len), c + a[1] * (r0 + len));
      }
      nvx.stroke();
    }
    function frame(t) {
      requestAnimationFrame(frame);
      if (document.hidden || t - last < 28) return; last = t;
      var a2 = g('au'), playing = !!(a2 && !a2.paused && now());
      if (document.body.classList.contains('noanim')) { cx.clearRect(0, 0, W, H); return; }
      analyse(t, playing); vars();
      if (np.classList.contains('open')) drawRing(); else { drawSparks(); drawMini(); }
    }
    size(); tint(); addEventListener('resize', size);
    setInterval(tint, 1500);
    window.__sovrnSparks = function () { spriteKey = ''; tint(); };
    frame.__mine = true; requestAnimationFrame(frame);
  })();

  // ---- The desktop page's own animation loops on a phone ----
  // The dotted wave under the logo draws about 13,800 dots per frame. Cap the desktop loops at 30 fps,
  // and hold them while Now playing covers the screen (they only draw visuals; playback does not use them).
  (function () {
    var raf = window.requestAnimationFrame.bind(window), held = [];
    // they only draw things that are hidden behind Now playing; hold them and carry on when it closes
    new MutationObserver(function () {
      if (document.body.classList.contains('np-full') || !held.length) return;
      var h = held; held = []; h.forEach(function (cb) { raf(cb); });
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // The equalizer sheet opens on top of Now playing, so the lightning it draws when a preset is picked must keep running.
    var eqLt = window._eqLt, inEq = false;
    if (eqLt) window._eqLt = function () { inEq = true; try { eqLt(); } finally { inEq = false; } };
    window.requestAnimationFrame = function (cb) {
      if (inEq && typeof cb === 'function') cb.__mine = true;
      if (typeof cb !== 'function' || cb.__mine) return raf(cb);
      if (document.body && document.body.classList.contains('np-full') && cb.name !== 'sync') { held.push(cb); return 0; }
      if (cb.name === 'draw') return raf(function w(t) { if (t - (cb.__lt || 0) < 31) return raf(w); cb.__lt = t; cb(t); });
      return raf(cb);
    };
  })();

  // ---- Settings > Customize ----
  var IC = {
    gen: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    look: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8-.5-1.1.2-2.2 1.4-2.2H17a4 4 0 0 0 4-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11" r="1.3"/><circle cx="10.5" cy="7" r="1.3"/><circle cx="15.5" cy="8" r="1.3"/></svg>',
    sound: '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><rect x="6.500" y="3" width="11" height="18" rx="2.500"/><path d="M11 18h2"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>'
  };
  // Controls for the settings panes. `on` says where the values live: O is the phone's own look, T the settings shared with the desktop app.
  var O = { get: function (k) { return look[k]; }, set: function (k, v) { look[k] = v; saveLook(); } }, T = { get: function (k) { return St.S[k]; }, set: function (k, v) { St.set(k, v); } };
  function kit(w) {
    var K = {};
    K.head = function (t) { w.appendChild(el('div', { class: 'lkh' }, t)); };
    K.card = function () { var c = el('div', { class: 'lkcard' }); w.appendChild(c); return c; };
    K.label = function (t, sub) { return '<div class="lkl"><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
    K.chips = function (c, t, sub, key, opts, on, then) {
      var V = on || O, r = el('div', { class: 'lkrow col' }, K.label(t, sub)), box = el('div', { class: 'lkchips', role: 'group', 'aria-label': t });
      opts.forEach(function (o) {
        var b = el('button', { class: 'lkc' + (V.get(key) === o[0] ? ' on' : '') }); b.textContent = o[1];
        b.onclick = function () { V.set(key, o[0]); box.querySelectorAll('.lkc').forEach(function (z) { z.classList.toggle('on', z === b); }); window.__sovrnSparks(); if (key === 'screen') screenMode(); if (key === 'bg') repaint(); if (then) then(); };
        box.appendChild(b);
      });
      r.appendChild(box); c.appendChild(r);
    };
    K.toggle = function (c, t, sub, key, on, then) {
      var V = on || O, r = el('div', { class: 'lkrow', role: 'switch', 'aria-checked': !!V.get(key) }, K.label(t, sub)), s2 = el('div', { class: 'lktog' + (V.get(key) ? ' on' : '') });
      r.onclick = function () { V.set(key, !V.get(key)); s2.classList.toggle('on', !!V.get(key)); r.setAttribute('aria-checked', !!V.get(key)); if (key === 'sparks') window.__sovrnSparks(); if (then) then(); };
      r.appendChild(s2); c.appendChild(r);
    };
    K.slider = function (c, t, key, min, max, unit, on, d, then) {
      var V = on || O, r = el('div', { class: 'lkrow col' }), top2 = el('div', { class: 'lkrow', style: 'padding:0;border:0' }, K.label(t, d && d.h) + '<span class="lkv"></span>');
      var i = el('input', { type: 'range', class: 'lkrng', min: min, max: max, step: d && d.s || 1, 'aria-label': t }), was; i.value = was = V.get(key);
      function show() { var v = V.get(key); top2.querySelector('.lkv').textContent = d && d.zero && v === d.a ? d.zero : v + unit; i.style.setProperty('--p', (v - min) / (max - min) * 100 + '%'); }
      i.oninput = function () { V.set(key, +i.value); show(); };
      i.onchange = function () { var v = V.get(key); if (then && d && (v === d.a) !== (was === d.a)) then(); was = v; };
      r.appendChild(top2); r.appendChild(i); c.appendChild(r); show();
    };
    // Settings the desktop app has too, straight from its list in desk/core.js. A row that depends on another one comes and goes with it.
    K.shared = function (keys, words) {
      var c = K.card(); words = words || {};
      (function fill() {
        c.innerHTML = '';
        keys.forEach(function (k) {
          var d = St.C.BY[k], h = words[k] !== undefined ? words[k] : d.h || ''; if (!St.C.shown(d, St.S)) return;
          if (d.t === 'toggle') K.toggle(c, d.n, h, k, T, fill); else if (d.t === 'pick') K.chips(c, d.n, h, k, d.o, T, fill);
          else if (d.t === 'range') K.slider(c, d.n, k, d.a, d.z, d.u || '', T, { a: d.a, zero: d.zero, s: d.s, h: h }, fill);
        });
      })();
    };
    return K;
  }
  function pane(p) { return el('div', { id: 'look', 'data-p': p }); }

  function lookPanel() {
    var w = pane('look'), K = kit(w), head = K.head, card = K.card, chips = K.chips, toggle = K.toggle, slider = K.slider, label = K.label, Q = serp();
    var x = now();
    w.innerHTML = '<div id="lkprev"><b></b><b></b><b></b><span class="tag">Preview</span><div class="pm"><div class="pa"></div><div class="pt"><b></b><small></small></div><div class="pp2"></div></div></div>';
    w.querySelector('.pt b').textContent = (x && x.title) || 'Your song';
    w.querySelector('.pt small').textContent = (x && x.artist) || 'Artist';
    if (x && x.thumb) w.querySelector('.pa').style.backgroundImage = 'url("' + x.thumb.replace(/"/g, '%22') + '")';

    head('Design');
    chips(card(), 'Built on', 'Classic is the look SOVRN had before', 'skin', [['serp', 'Serpantinum'], ['classic', 'Classic']], T, function () { St.draw(); });

    head('Colours');
    var pc = card(), grid = el('div', { class: 'lkpres' }); pc.style.padding = '14px';
    (Q ? [['phone', 'My phone']] : []).concat([['cover', 'From cover']], Object.keys(THEMES).map(function (k) { return [k, THEMES[k].n]; }), Object.keys(SETS).map(function (k) { return [k, SETS[k].n]; }), [['own', 'My own']]).forEach(function (t) {
      var b = el('button', { class: 'lkp ' + t[0] + (look.theme === t[0] ? ' on' : '') }, '<span></span><span></span>');
      b.lastChild.textContent = t[1];
      if (t[0] === 'cover') b.firstChild.innerHTML = IC.spark;
      else if (t[0] === 'phone') b.firstChild.innerHTML = IC.phone;
      else if (t[0] === 'own') b.firstChild.classList.add('rain');
      else if (SETS[t[0]] && Q) { var z3 = SETS[t[0]].p; b.firstChild.style.background = 'linear-gradient(135deg,' + z3[1] + ' 52%,' + z3[0] + ' 52%)'; }
      else { var th = THEMES[t[0]] || SETS[t[0]], c = th.c.map(function (v) { return 'rgb(' + v.join(',') + ')'; }); b.firstChild.style.background = Q ? 'rgb(' + lift(th.c[0]).join(',') + ')' : 'radial-gradient(circle at 25% 20%,' + c[0] + ',transparent 60%),radial-gradient(circle at 85% 50%,' + c[1] + ',transparent 60%),radial-gradient(circle at 40% 95%,' + c[2] + ',transparent 65%),#101018'; }
      b.onclick = function () { look.theme = t[0]; saveLook(); repaint(); grid.querySelectorAll('.lkp').forEach(function (z) { z.classList.toggle('on', z === b); }); ownc.style.display = t[0] === 'own' ? '' : 'none'; };
      grid.appendChild(b);
    });
    pc.appendChild(grid);
    var ownc = card(), OW = { get: O.get, set: function (k, v) { O.set(k, v); repaint(); } }; ownc.style.display = look.theme === 'own' ? '' : 'none';
    slider(ownc, 'Colour', 'ownH', 0, 359, '°', OW); ownc.querySelector('.lkrng').classList.add('hue'); slider(ownc, 'Strength', 'ownS', 0, 100, '%', OW); if (Q) slider(ownc, 'Background brightness', 'ownB', 0, 100, '%', OW);

    head('My looks');
    var mc = card(), box = el('div', { class: 'lkchips lkmine' }); mc.style.padding = '14px';
    (function mine() {
      var L = looks(); box.innerHTML = '';
      L.forEach(function (m, i) { var b = el('button', { class: 'lkc' }, '<span></span><i role="button" aria-label="Delete">✕</i>'); b.firstChild.textContent = m.n; b.onclick = function (e) {
        if (e.target.tagName === 'I') { var K2 = looks(), gone = K2.splice(i, 1)[0]; keepLooks(K2); mine(); St.toast('Deleted', 'Undo', function () { var K3 = looks(); K3.splice(i, 0, gone); keepLooks(K3); if (box.isConnected) mine(); }); return; }
        var sk = m.s && m.s.skin; if (sk && sk !== St.S.skin) St.set('skin', sk); look = Object.assign(look0(), m.l); St.setMany(m.s || {}); saveLook(); screenMode(); repaint(); window.__sovrnSparks(); St.draw(); }; box.appendChild(b); });
      var a = el('button', { class: 'lkc add' }); a.textContent = '+ Save this look'; a.onclick = function () { St.ask('Save this look', 'My look ' + (looks().length + 1), 'Save', function (n) { var s = { skin: St.S.skin }; SHARED.forEach(function (k) { s[k] = St.S[k]; }); keepLooks(looks().filter(function (z) { return z.n !== n; }).concat({ n: n, l: Object.assign({}, look), s: s })); if (box.isConnected) mine(); St.toast('Saved as ' + n); }); }; box.appendChild(a);
    })();
    mc.appendChild(box);

    head('Screen');
    var scr = card();
    chips(scr, 'Fullscreen', 'Swipe from the top or bottom edge to see the bars for a moment', 'screen', [['full', 'Full'], ['status', 'Hide status bar'], ['off', 'Off']]);

    if (Q) {
      head('Corners'); K.shared(['round', 'cs', 'rPan', 'rBtn', 'rArt', 'rMen', 'rSw'], { round: '100% is the plain Serpantinum curve' });
      head('Panels'); K.shared(['pOp', 'bOp', 'edge', 'edgeCol', 'shade', 'icW']);
      head('Tab shapes'); K.shared(['shape', 'shAct', 'shV', 'shTurn'], { shape: 'The open tab gets a flower that slowly turns and changes shape' });
      head('Loading'); K.shared(['load', 'loadV', 'loadSz']);
      head('Progress wave'); K.shared(['flH', 'flL', 'flV', 'pgH']);
      head('Disc'); K.shared(['dSpin', 'dRing', 'dSide', 'dPop', 'dHole']);
      head('Motion'); K.shared(['intro', 'pgAn', 'flash', 'pop'], {});
    }

    head('Background');
    var bc = card();
    chips(bc, 'Style', 'What sits behind everything', 'bg', (Q ? [['flat', 'Plain']] : []).concat([['aurora', 'Aurora'], ['glow', 'Glow'], ['art', 'Album blur'], ['black', 'Pure black']], N && N.backdrop ? [['pic', 'My picture']] : []), O, function () { if (look.bg === 'pic' && !look.pic) pickPic(); picc.style.display = look.bg === 'pic' ? '' : 'none'; });
    var picc = card(), pr = el('div', { class: 'lkrow' }, label('Picture', 'Stays on this phone')), pb = el('button', { class: 'lkc on' }); pb.textContent = 'Choose'; pb.onclick = pickPic; pr.appendChild(pb); picc.appendChild(pr); picc.style.display = look.bg === 'pic' ? '' : 'none';
    slider(picc, 'Darker', 'picDim', 0, 90, '%'); slider(picc, 'Blur', 'picBlur', 0, 40, 'px');
    bc = card();
    chips(bc, 'Motion', 'How fast the background and covers move', 'speed', [['calm', 'Calm'], ['normal', 'Normal'], ['lively', 'Lively']]);
    toggle(bc, 'Film grain', 'A soft texture over the colours', 'grain');

    head('Moves with the music');
    var sc = card();
    var rt = el('div', { class: 'lkrow' }, label('React to the music', '')), rts = el('div', { class: 'lktog' + (look.react ? ' on' : '') });
    function rtSub() { rt.querySelector('small') || rt.querySelector('.lkl').appendChild(el('small')); rt.querySelector('small').textContent = !look.react ? 'Off' : beat.real ? 'Listening to the song right now' : 'Particles, glow and rings pulse with the beat'; }
    rt.onclick = function () { look.react = !look.react; rts.classList.toggle('on', look.react); saveLook(); rtSub(); };
    rt.appendChild(rts); sc.appendChild(rt); rtSub(); var rtI = setInterval(function () { if (!rt.isConnected) return clearInterval(rtI); rtSub(); }, 1000);
    slider(sc, 'Strength', 'strength', 20, 200, '%');
    toggle(sc, 'Beat flashes', 'Rings and colour waves on the kick drum', 'flash');
    if (!Q) toggle(sc, 'Visualiser ring', 'Bars round the cover in Now playing', 'ring');
    toggle(sc, 'Mini player spectrum', 'Moving bars behind the song name', 'spec');
    if (!Q) toggle(sc, 'Animated logo', 'The SOVRN logo at the top of Home', 'hero');

    head('Particles');
    var ptc = card();
    toggle(ptc, 'Particles', 'Lights drifting up the background', 'sparks');
    chips(ptc, 'Shape', '', 'shape', [['dots', 'Glow dots'], ['stars', 'Stars'], ['bubbles', 'Bubbles']]);
    slider(ptc, 'Amount', 'count', 5, 90, '');

    if (!Q) {
      head('Glass');
      var gc = card();
      slider(gc, 'Blur', 'blur', 0, 40, 'px');
      slider(gc, 'Glass darkness', 'tint', 15, 90, '%');
      slider(gc, 'Tab bar darkness', 'nav', 5, 95, '%');
      slider(gc, 'Roundness', 'rad', 4, 30, 'px');
    }

    head('Letters');
    chips(card(), 'Font', '', 'font', FONTS);

    head('Lyrics');
    var lc = card();
    slider(lc, 'Size', 'lySz', 16, 48, 'px');
    slider(lc, 'Boldness', 'lyW', 300, 900, '', O, { s: 100 });
    slider(lc, 'Other lines', 'lyDim', 10, 100, '%');
    chips(lc, 'Current line', '', 'lyCol', [['ac', 'Accent'], ['fg', 'White']]);
    chips(lc, 'Letters', '', 'lyCase', [['none', 'As written'], ['lowercase', 'all small'], ['uppercase', 'ALL BIG']]);
    chips(lc, 'Font', '', 'lyFont', FONTS);

    head('Home');
    var hc = card();
    if (Q) chips(hc, 'Title', '', 'hTitle', [['sovrn', 'Your SOVRN'], ['hello', 'Greeting'], ['clock', 'Clock'], ['none', 'Nothing']], O, function () { if (window.__sovrnHome) window.__sovrnHome(); });
    HOME.forEach(function (h) { var V = { get: function () { return look.homeOff.indexOf(h[0]) < 0; }, set: function (k, v) { look.homeOff = look.homeOff.filter(function (z) { return z !== h[0]; }).concat(v ? [] : [h[0]]); saveLook(); if (window.__sovrnHome) window.__sovrnHome(); } }; toggle(hc, h[1], '', h[0], V); });

    head('Touch');
    var tc = card();
    toggle(tc, 'Swipe to change song', 'Left or right on the cover or the mini player', 'swipe');
    toggle(tc, 'Vibration', 'A light tap when you press a button', 'haptic');

    head('Player');
    var pl = card();
    if (!Q) chips(pl, 'Mini player', '', 'mp', [['glass', 'Glass'], ['tint', 'Cover tint'], ['solid', 'Solid']]);
    chips(pl, 'Now playing cover', '', 'art', (Q ? [['disc', 'Disc']] : []).concat([['round', 'Rounded'], ['square', 'Square'], ['vinyl', 'Spinning vinyl']]));
    toggle(pl, 'Playing bars', 'Bouncing bars on the mini player cover', 'bars');

    var rs = el('button', { id: 'lkreset' }); rs.textContent = 'Reset to default';
    rs.onclick = function () { look = look0(); saveLook(); repaint(); if (serp()) { var o = {}; ['shape', 'bar', 'vis', 'motion'].forEach(function (t) { St.C.DEFS.forEach(function (d) { if (d.tab === t && SHARED.indexOf(d.k) >= 0) o[d.k] = St.C.base(d.k, 'serp'); }); }); St.setMany(o); } St.draw(); window.__sovrnSparks(); };
    w.appendChild(rs);
    return w;
  }
  var HOME = [['hsP', 'Your playlists'], ['hs0', 'Your mixes'], ['hs1', 'Top albums'], ['hs3', 'Jump back in'], ['hs4', 'Most listened of all time'], ['hs5', 'Your favorites']];
  function looks() { try { var L = JSON.parse(localStorage.getItem('sovrnLooks')); return Array.isArray(L) ? L.filter(function (m) { return m && m.n && m.l; }) : []; } catch (e) { return []; } }
  function keepLooks(L) { localStorage.setItem('sovrnLooks', JSON.stringify(L.slice(-30))); }
  // The picture is made smaller first: a photo of the camera would need far more memory than the screen can show.
  function pickPic() {
    var i = el('input', { type: 'file', accept: 'image/*' }); i.onchange = function () {
      var f = i.files && i.files[0]; if (!f) return;
      createImageBitmap(f).then(function (b) {
        var k = Math.min(1, 1920 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
        if (!N.backdrop(c.toDataURL('image/jpeg', .88).split(',')[1])) throw 0; look.pic = Date.now(); look.bg = 'pic'; saveLook(); repaint(); St.draw();
      }).catch(function () { St.toast('This picture cannot be used'); });
    }; i.click();
  }
  // the shared settings on the Look page, for "Reset to default"
  var SHARED = ['round', 'cs', 'rPan', 'rBtn', 'rArt', 'rMen', 'rSw', 'pOp', 'bOp', 'edge', 'edgeCol', 'shade', 'icW', 'shape', 'shAct', 'shV', 'shTurn', 'load', 'loadV', 'loadSz', 'flH', 'flL', 'flV', 'pgH', 'dSpin', 'dRing', 'dSide', 'dPop', 'dHole', 'intro', 'pgAn', 'flash', 'pop'];

  function soundPanel() {
    var w = pane('sound'), K = kit(w);
    K.head('Between songs'); K.shared(['xf', 'xfSkip', 'pf']);
    K.head('Loudness'); K.shared(['boost', 'level', 'night']);
    K.head('When the queue ends'); K.shared(['radio'], { radio: 'SOVRN adds songs like the last one' });
    K.head('YouTube'); K.shared(['sponsor']);
    K.head('Search'); K.shared(['recent']);
    K.head('Space'); K.shared(['rev', 'revL', 'widen', 'bal', 'spin8', 'pitch']);
    w.appendChild(el('div', { class: 'stin2' }, 'Crossfade loads the end of a song a second time, so it uses a little more data.'));
    return w;
  }
  function acctPanel() {
    var w = pane('acct'); if (St.pages.acct) St.pages.acct(w);
    // the library that was on the phone before another account was loaded (see Account.kt)
    var old = false; try { old = !!(N && N.hasOld && N.hasOld()); } catch (e) {}
    if (old) { w.appendChild(el('div', { class: 'stg' }, 'Earlier library')); w.appendChild(el('div', { class: 'stin2' }, 'Before another account was loaded, the library on this phone was kept. Save it as a file, then open it with Library backup, Load.')); var r = el('div', { class: 'stbtns' }), b = el('button', { class: 'stbt' }, 'Save as a file'); b.onclick = function () { N.saveOld(); }; r.appendChild(b); w.appendChild(r); }
    return w;
  }

  var TABS = [['gen', 'General', IC.gen], ['look', 'Look', IC.look, lookPanel], ['sound', 'Sound', IC.sound, soundPanel], ['acct', 'Account', IC.user, acctPanel]], tabNow = 'gen';
  function hasAcct() { return !!(St.pages.acct && window.SovrnAccount && window.SovrnAccount.state().on); }
  function showTab(k, keep) {
    var sp = g('sp'), t = g('stabs'); if (!sp || !t) return; tabNow = k; var o = g('look'), at = sp.scrollTop, d = TABS.find(function (z) { return z[0] === k; }); if (o) o.remove();
    if (d[3]) { var p = d[3](); if (keep) p.classList.add('kept'); sp.appendChild(p); }
    sp.classList.toggle('look', !!d[3]); sp.scrollTop = keep ? at : 0; var i = 0;
    t.querySelectorAll('button').forEach(function (z) { z.classList.toggle('on', z.dataset.t === k); if (z.style.display !== 'none') { if (z.dataset.t === k) t.style.setProperty('--st', i); i++; } }); t.style.setProperty('--sn', i);
  }
  // draws the open pane again (a setting on another page changed, or the account did)
  window.__sovrnTab = function () { var t = g('stabs'); if (!t) return; tabUi(); if (tabNow === 'acct' && !hasAcct()) showTab('gen'); else if (tabNow !== 'gen') showTab(tabNow, true); };
  window.__sovrnShowTab = function (k) { if (!St.isOpen()) St.show(true); showTab(k); };
  function tabUi() { var t = g('stabs'), b = t && t.querySelector('[data-t=acct]'); if (!b) return; var on = hasAcct(); b.style.display = on ? '' : 'none'; t.style.setProperty('--sn', on ? 4 : 3); }
  function addTabs() {
    var sp = g('sp'); if (!sp || g('stabs')) return;
    var h = sp.querySelector(':scope > h2'); if (!h) return;
    var t = el('div', { id: 'stabs' }, '<i></i>' + TABS.map(function (z) { return '<button data-t="' + z[0] + '"' + (z[0] === 'gen' ? ' class="on"' : '') + '>' + z[2] + '<span>' + z[1] + '</span></button>'; }).join(''));
    h.appendChild(t); tabUi();
    t.querySelectorAll('button').forEach(function (b) { b.onclick = function () { showTab(b.dataset.t); }; });
  }
  setInterval(addTabs, 1000); addTabs();

  // ---- Home: the SOVRN logo, animated, instead of the "Your SOVRN" title ----
  function hello() { var h = new Date().getHours(); return h < 5 ? 'Late night listening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  function addHero() {
    var hp = g('homepg'); if (!hp || g('lkhero')) return; var h1 = hp.querySelector('h1'); if (!h1) return;
    var hero = el('div', { id: 'lkhero' },
      '<div class="lh-logo"><i class="lh-halo"></i><i class="lh-ring"></i><i class="lh-ring two"></i><i class="lh-orbit"><b></b><b></b><b></b></i><i class="lh-shock"></i><span class="lh-mark"></span></div>' +
      '<div class="lh-word" aria-label="SOVRN"></div><div class="lh-sub"></div>');
    hero.querySelector('.lh-sub').textContent = hello();
    // the logo and the dotted wave sit together and fade out as Home scrolls (the desktop pushes the wave
    // down while scrolling, which on a phone slid it into the headings)
    var top2 = el('div', { id: 'lktop' }); h1.parentNode.insertBefore(top2, h1); top2.appendChild(hero);
    var hv = g('hv'); if (hv) top2.appendChild(hv);
    var tick = 0;
    hp.addEventListener('scroll', function () {
      if (tick) return; tick = requestAnimationFrame(function () {
        tick = 0; var sc = hp.scrollTop;
        top2.style.opacity = Math.max(0, 1 - sc / 300).toFixed(3);
        top2.style.transform = 'translateY(' + (sc * .12).toFixed(1) + 'px) scale(' + Math.max(.9, 1 - sc / 2500).toFixed(4) + ')';
      });
    }, { passive: true });
    hero.onclick = function () { replay(hero, 'spin'); for (var i = 0; i < 3; i++) setTimeout(function () { replay(hero, 'kick'); }, i * 180); };
  }
  // the desktop's "update is out" notice: restyled as a card above the mini player, out of the way
  new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
      if (n.nodeType !== 1 || n.parentNode !== document.body || !/ is out\. Click to update\./.test(n.textContent || '')) return;
      n.classList.add('lkupd'); n.textContent = n.textContent.replace('Click to update.', 'Tap to see what is new');
      n.onclick = function () { n.remove(); if (window.__sovrnUpdate) window.__sovrnUpdate(); };
    }); });
  }).observe(document.body, { childList: true });
  setInterval(function () { if (document.hidden) return; addHero(); var s = document.querySelector('#lkhero .lh-sub'), h3 = hello(); if (s && s.textContent !== h3) s.textContent = h3; }, 1000); addHero();

  // helpers for extras.js
  window.__sovrnUi = { closeNp: closeNp, saveLook: saveLook, el: el, g: g, now: now, I: I, np: np, mp: mp, sync: sync, replay: replay, clickId: clickId, length: length, slim: slim, onClass: onClass, look: function () { return look; } };
})();
