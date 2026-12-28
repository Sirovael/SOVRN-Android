// Phone extras on top of phone.js: What's new and update sheets, saved session, retry of failed songs,
// offline notice, sleep timer, sharing, recent searches, library backup.
(function () {
  var U = window.__sovrnUi; if (!U) return;
  var N = window.Native || null, el = U.el, g = U.g, now = U.now, au = g('au');
  function nat(name) { var a = [].slice.call(arguments, 1); try { return N && N[name] ? N[name].apply(N, a) : undefined; } catch (e) { return undefined; } }
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var ICONS = {
    down: '<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>',
    queue: '<path d="M4 6h16M4 12h10M4 18h10M18 12v8M18 12l3 1.500"/>',
    radio: '<circle cx="12" cy="12" r="2"/><path d="M8 16a5.500 5.500 0 0 1 0-8M16 8a5.500 5.500 0 0 1 0 8M5 19a9.800 9.800 0 0 1 0-14M19 5a9.800 9.800 0 0 1 0 14"/>',
    phone: '<rect x="6.500" y="3" width="11" height="18" rx="2.500"/><path d="M11 18h2"/>',
    look: '<path d="M12 3a9 9 0 1 0 0 18c1.100 0 1.600-.9 1.200-1.800-.5-1.100.2-2.200 1.400-2.200H17a4 4 0 0 0 4-4c0-5-4-9-9-9z"/><path d="M7.500 11h.01M10.500 7h.01M15.500 8h.01"/>',
    spark: '<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 16v4M17 18h4"/>',
    back: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.5l3 1.8"/>',
    swipe: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    share: '<path d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/>',
    lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    box: '<path d="M4 8h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM3 4h18v4H3zM12 11.5v5.5M9.5 14.7l2.5 2.5 2.5-2.5"/>',
    fix: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    bolt: '<path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    user: '<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>',
    flower: '<path d="M12 9a3.500 3.500 0 1 1 3.500-3.500M15 12a3.500 3.500 0 1 1 3.500 3.500M12 15a3.500 3.500 0 1 1-3.500 3.500M9 12a3.500 3.500 0 1 1-3.500-3.500"/><circle cx="12" cy="12" r="2.500"/>',
    disc: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.500"/>',
    shape: '<rect x="4" y="4" width="8" height="8" rx="2.500"/><circle cx="16.500" cy="16.500" r="4"/><path d="M4.500 20l3.500-6 3.500 6z"/>',
    fade: '<path d="M3 18C8 18 9 6 14 6h7M3 6c5 0 6 12 11 12h7"/>',
    sound: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3"/>',
    stats: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24">' + (ICONS[n] || ICONS.fix) + '</svg>'; }

  // ---- small message above the mini player ----
  var ts = el('div', { id: 'ptoast', role: 'status' }), tsT = 0; document.body.appendChild(ts);
  function toast(m, ms, act, f) {
    ts.textContent = m; if (act) { var b = el('button'); b.textContent = act; b.onclick = function () { ts.classList.remove('on'); if (f) f(); }; ts.appendChild(b); }
    ts.classList.toggle('act', !!act); ts.classList.add('on'); clearTimeout(tsT); tsT = setTimeout(function () { ts.classList.remove('on'); }, ms || 2600);
  }
  window.__sovrnToast = toast;

  // ---- bottom sheets ----
  var open = [];
  function sheet(id) {
    var w = el('div', { id: id, class: 'xs' }, '<div class="xs-dim"></div><div class="xs-card" role="dialog"><div class="xs-grip"></div><div class="xs-body"></div></div>');
    document.body.appendChild(w);
    var card = w.querySelector('.xs-card'), body = w.querySelector('.xs-body'), y0 = null, dy = 0;
    var s = {
      w: w, body: body, locked: false,
      open: function () { w.classList.add('open'); if (open.indexOf(s) < 0) open.push(s); body.scrollTop = 0; },
      close: function () { if (s.locked) return; w.classList.remove('open'); card.style.transform = ''; open = open.filter(function (o) { return o !== s; }); }
    };
    w.querySelector('.xs-dim').onclick = function () { s.close(); };
    // pull the sheet down to close it (from the top of its content)
    card.addEventListener('touchstart', function (e) { y0 = body.scrollTop <= 0 && !s.locked ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    card.addEventListener('touchmove', function (e) { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0 && body.scrollTop <= 0) { card.style.transition = 'none'; card.style.transform = 'translateY(' + dy + 'px)'; } }, { passive: true });
    card.addEventListener('touchend', function () { if (y0 === null) return; y0 = null; card.style.transition = ''; card.style.transform = ''; if (dy > 90 && body.scrollTop <= 0) s.close(); });
    return s;
  }
  window.__sovrnSheet = sheet;
  var oldBack = window.__sovrnBack;
  window.__sovrnBack = function () {
    var gate = document.querySelector('.acgate.on'); if (gate) { var l = [].find.call(gate.querySelectorAll('.aclink'), function (b) { return b.textContent === 'Later'; }); if (l) { l.click(); return true; } return false; }
    if (open.length) { open[open.length - 1].close(); return true; } return oldBack(); };

  // ---- What's new (after an update) and the update sheet (before one) ----
  function cmp(a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; }
  var VER = String(nat('version') || ''), NOTES = window.__sovrnNotes || [];
  if (!/^\d/.test(VER)) VER = NOTES.length ? NOTES[0].v : '0';
  function head(small, big) {
    var h = el('div', { class: 'wn-head' }, '<span class="wn-mark"></span><span class="wn-fl" aria-hidden="true"><i></i><i></i><b></b></span><small></small><h3></h3>');
    h.querySelector('.wn-fl b').textContent = (/(\d+\.\d+(\.\d+)?)/.exec(small) || [0, VER])[1];
    h.querySelector('small').textContent = small; h.querySelector('h3').textContent = big; return h;
  }
  function item(it, i) {
    var r = el('div', { class: 'wn-it', style: '--i:' + i }, '<span class="wn-ic">' + icon(it.i) + '</span><div><b></b><p></p></div>');
    r.querySelector('b').textContent = it.t || ''; r.querySelector('p').textContent = it.d || '';
    if (!it.t) r.querySelector('b').remove(); if (!it.d) r.querySelector('p').remove();
    return r;
  }
  var wn = sheet('wn');
  // shows the notes of every version newer than `since` (all of them when opened from Settings)
  function whatsNew(since) {
    var L = NOTES.filter(function (n) { return cmp(n.v, VER) <= 0 && (!since || cmp(n.v, since) > 0); });
    if (!L.length) L = NOTES.slice(0, 1); if (!L.length) return;
    wn.body.innerHTML = ''; wn.body.appendChild(head(since ? 'SOVRN was updated' : 'SOVRN ' + VER, "What's new"));
    var n = 0;
    L.forEach(function (v, k) {
      if (k || L.length > 1) { var t = el('div', { class: 'wn-v' }); t.textContent = 'Version ' + v.v; wn.body.appendChild(t); }
      v.items.forEach(function (it) { wn.body.appendChild(item(it, n++)); });
    });
    var f = el('div', { class: 'xs-row' }), b = el('button', { class: 'xs-go' }); b.textContent = 'Got it'; b.onclick = wn.close; f.appendChild(b); wn.body.appendChild(f);
    wn.open();
  }
  (function () {
    var seen = localStorage.getItem('sovrnSeenVer');
    localStorage.setItem('sovrnSeenVer', VER);
    // versions before 1.5.0 did not save which version was seen: then Android knows whether this is an update or a new install
    if (seen ? cmp(VER, seen) > 0 : nat('updated') === true) setTimeout(function () { whatsNew(seen || '1.4.3'); }, 900);
  })();

  var up = sheet('up'), upRel = null, ipc = null; try { ipc = require('electron').ipcRenderer; } catch (e) {}
  function upBar(t, p) {
    var q = up.body.querySelector('.up-st'); if (!q) return; q.classList.add('on');
    var fl = up.body.querySelector('.wn-fl'); if (fl) { fl.classList.toggle('work', p > 0 && p < 100); if (p > 0) fl.querySelector('b').textContent = p + '%'; }
    q.querySelector('span').textContent = t; if (p !== undefined) q.querySelector('i').style.transform = 'scaleX(' + p / 100 + ')';
  }
  function update() {
    if (!ipc) return;
    ipc.invoke('upd-check').then(function (r) {
      if (!r || r.err || !r.tag) { toast('Could not check for updates'); return; }
      if (cmp(r.tag, r.cur) <= 0) { toast('SOVRN is up to date'); return; }
      upRel = r; up.body.innerHTML = ''; up.body.appendChild(head('Version ' + r.tag + ' is out', 'Update SOVRN'));
      var n = 0;
      (r.notes || '').split('\n').forEach(function (l) {
        l = l.replace(/\*\*|`/g, '').trim(); if (!l || /^(#|install:|full changelog)/i.test(l)) return;
        var m = /^[-*]\s+(.*)/.exec(l); up.body.appendChild(item({ i: 'fix', d: m ? m[1] : l }, n++));
      });
      up.body.appendChild(el('div', { class: 'up-st' }, '<div><i></i></div><span></span>'));
      var f = el('div', { class: 'xs-row' }), b = el('button', { class: 'xs-go' }), l2 = el('button', { class: 'xs-alt' });
      b.textContent = 'Update now'; l2.textContent = 'Later'; l2.onclick = up.close;
      b.onclick = function () {
        saveSession(true); b.disabled = true; up.locked = true; l2.style.display = 'none'; upBar('Starting the download...', 0);
        ipc.invoke('upd-install').then(function (x) { if (x && x.err) failed(); });
      };
      f.appendChild(l2); f.appendChild(b); up.body.appendChild(f); up.open();
    });
  }
  function failed(msg) {
    up.locked = false; upBar('Update failed' + (msg ? ': ' + msg : ''), 0);
    var b = up.body.querySelector('.xs-go'), l = up.body.querySelector('.xs-alt'); if (!b) return;
    l.style.display = ''; b.disabled = false; b.textContent = 'Download page';
    b.onclick = function () { ipc.invoke('upd-open', (upRel && upRel.url) || 'https://github.com/Sirovael/SOVRN-Android/releases/latest'); };
  }
  if (ipc) {
    ipc.on('upd-prog', function (e, k, p) {
      if (k === 'p') upBar('Downloading ' + p + '%', p);
      else { upBar('Installing. SOVRN closes for a moment. If it does not reopen, tap its notification.', 100); up.locked = false; }
    });
    ipc.on('upd-fail', function (e, m) { failed(m); });
  }
  window.__sovrnUpdate = update; window.__sovrnWhatsNew = whatsNew;
  // the Update button in Settings opens the same sheet
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#updbtn'); if (!b || b.textContent !== 'Update') return;
    e.preventDefault(); e.stopImmediatePropagation(); update();
  }, true);

  // ---- Every search is remembered (the page itself keeps the results apart from the queue) ----
  (function () {
    if (typeof go !== 'function') return; var og = go;
    window.go = function () { var q = g('q').value.trim(); if (q && window.Studio.S.recent) remember(q); return og.apply(this, arguments); };
    var s = g('s'); if (s) s.onchange = window.go;
  })();

  // ---- Recent searches, and a button that empties the search box ----
  var rs = el('div', { id: 'rsr' }), q = g('q'), qx = el('button', { id: 'qclr', 'aria-label': 'Clear' }, icon('x'));
  document.body.appendChild(rs); if (q) q.insertAdjacentElement('afterend', qx);
  function remember(t) { var L = read('sovrnRecent', []).filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); }); L.unshift(t); store('sovrnRecent', L.slice(0, 12)); }
  window.Studio.on(function (s2, ks) { if (ks && ks.has('recent') && !s2.recent) { store('sovrnRecent', []); fillRecent(); } });
  function search(t) { q.value = t; q.blur(); window.go(); searchUi(); }
  function fillRecent() {
    var L = read('sovrnRecent', []); rs.innerHTML = '';
    if (!L.length) { rs.appendChild(el('div', { class: 'rs-no' }, icon('search') + '<b>Find a song</b><p>Search YouTube, SoundCloud, Deezer, Apple Music and Audius at once.</p>')); return; }
    var h = el('div', { class: 'rs-h' }, '<b>Recent searches</b><button>Clear all</button>'); h.lastChild.onclick = function () { store('sovrnRecent', []); fillRecent(); }; rs.appendChild(h);
    L.forEach(function (t) {
      var r = el('div', { class: 'rs-r' }, icon('clock') + '<span></span><button aria-label="Remove">' + icon('x') + '</button>');
      r.querySelector('span').textContent = t; r.onclick = function () { search(t); };
      r.querySelector('button').onclick = function (e) { e.stopPropagation(); store('sovrnRecent', read('sovrnRecent', []).filter(function (x) { return x !== t; })); fillRecent(); };
      rs.appendChild(r);
    });
  }
  function searchUi() {
    if (!q) return; var on = !document.body.classList.contains('nosrch'), empty = !q.value.trim(), so = g('sov');
    var show = on && empty && !(so && so.classList.contains('open'));
    if (show && !rs.classList.contains('on')) { fillRecent(); var res = g('res'); if (res) res.style.display = 'none'; }
    rs.classList.toggle('on', show); qx.classList.toggle('on', on && !empty); if (on && !empty) qx.style.left = (q.offsetLeft + q.offsetWidth - 42) + 'px';
  }
  if (q) {
    q.setAttribute('enterkeyhint', 'search'); q.setAttribute('autocapitalize', 'off'); q.setAttribute('autocomplete', 'off');
    q.addEventListener('input', searchUi); q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { q.blur(); setTimeout(searchUi, 0); } });
    qx.onclick = function () { q.value = ''; searchUi(); q.focus(); };
    new MutationObserver(searchUi).observe(document.body, { attributes: true, attributeFilter: ['class'] }); U.onClass('sov', searchUi); searchUi();
  }

  // ---- The queue, the song and the place in it are kept when the app closes or updates ----
  var sess = { u: '', n: 0 }, lastT = 0;
  function saveSession(force) {
    var x = now(); if (!x || !x.url || window.__sovrnResume) return;
    try {
      if (force || sess.u !== x.url || sess.n !== list.length) {
        var from = Math.max(0, idx - 30); sess.u = x.url; sess.n = list.length;
        store('sovrnLast', { l: list.slice(from, from + 200).map(U.slim), i: idx - from });
      }
      store('sovrnLastT', { u: x.url, t: Math.floor(lastT), d: Math.round(U.length()) });
    } catch (e) {}
  }
  if (au) {
    au.addEventListener('timeupdate', function () { if (au.currentTime > 0) lastT = au.currentTime; });
    ['playing', 'pause', 'seeked'].forEach(function (ev) { au.addEventListener(ev, function () { saveSession(); }); });
    setInterval(function () { if (!au.paused) saveSession(); }, 10000);
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveSession(); });
  }
  function atTime(t) { // moves to t once the song that was just started is ready
    if (!(t > 3)) return; var u = (now() || {}).url;
    au.addEventListener('loadedmetadata', function () { if ((now() || {}).url === u && (!isFinite(au.duration) || t < au.duration - 5)) au.currentTime = t; }, { once: true });
  }
  (function () {
    var op = window.play; window.play = function () { window.__sovrnResume = null; lastT = 0; return op.apply(this, arguments); };
    var L = read('sovrnLast', null), T = read('sovrnLastT', {}); if (!L || !Array.isArray(L.l) || !L.l[L.i] || now()) return;
    var x = L.l[L.i]; if (!x.url) return;
    list = L.l; idx = L.i; sess.u = x.url; sess.n = list.length;
    var same = T && T.u === x.url; window.__sovrnResume = { t: same ? T.t || 0 : 0 }; if (same && T.d) dur = T.d;
    g('t').textContent = x.title || ''; g('a').textContent = x.artist || '';
    fetch('http://127.0.0.1:' + PORT + '/i?u=' + encodeURIComponent(x.url)).then(function (r) { return r.json(); })
      .then(function (j) { if (j.duration && window.__sovrnResume) { dur = j.duration; U.sync(); } }).catch(function () {});
    U.sync();
    // the first press of play starts the saved song where it stopped
    document.addEventListener('click', function (e) {
      var r = window.__sovrnResume; if (!r || !(e.target.closest && e.target.closest('#pp'))) return;
      e.preventDefault(); e.stopImmediatePropagation(); var t = r.t; window.play(idx); lastT = t; atTime(t);
    }, true);
  })();

  // ---- No internet, and songs that fail to load ----
  var online = nat('online') !== false && navigator.onLine !== false, wait = null, tried = '', fails = 0;
  var off2 = el('div', { id: 'xoff', role: 'status' }); document.body.appendChild(off2);
  function net(on) {
    if (on === online && !(on && off2.classList.contains('on'))) return; online = on;
    off2.textContent = on ? 'Back online' : 'No internet connection'; off2.classList.toggle('ok', on); off2.classList.add('on');
    if (on) { setTimeout(function () { if (online) off2.classList.remove('on'); }, 1800); if (wait) { var w = wait; wait = null; var x = now(); if (x && x.url === w.u) reload(x, w.t); } }
  }
  window.__sovrnNet = net; if (!N) { addEventListener('online', function () { net(true); }); addEventListener('offline', function () { net(false); }); }
  if (!online) { online = true; net(false); }
  // loads the song again from a new link (`fresh` tells Resolver.kt to forget the old one)
  function reload(x, t) {
    try { base = 'http://127.0.0.1:' + PORT + '/?u=' + encodeURIComponent(x.url); direct = true; off = 0; } catch (e) {}
    au.src = base + '&fresh=' + Date.now(); lastT = t; atTime(t); au.play().catch(function () {});
  }
  document.addEventListener('error', function (e) {
    if (e.target !== au) return;
    // the desktop page's own retry seeks inside the broken stream, which does nothing on Android
    e.stopImmediatePropagation(); var x = now(), t = lastT; if (!x || !au.getAttribute('src')) return;
    if (!online && window.SovrnDl) { var dn = window.SovrnDl.next(); if (dn >= 0) { toast('No internet. Playing your next downloaded song', 3200); setTimeout(function () { if (now() === x) window.play(dn); }, 300); return; } }
    if (!online) { wait = { u: x.url, t: t }; toast('No internet. The song carries on when you are back online', 4000); return; }
    if (tried !== x.url) { tried = x.url; setTimeout(function () { if (now() === x) reload(x, t); }, 600); return; }
    tried = '';
    if (++fails >= 4) { fails = 0; toast('Songs are not loading right now. Try again in a moment', 4000); return; }
    toast('Could not play "' + (x.title || 'this song') + '"' + (list[idx + 1] ? ', trying the next one' : ''), 3200);
    setTimeout(function () { if (now() === x && list[idx + 1]) U.clickId('next'); }, 500);
  }, true);
  if (au) au.addEventListener('playing', function () { tried = ''; fails = 0; });

  // ---- Sleep timer ----
  var sl = { at: 0, end: false }, slp = sheet('slp'), slb = g('np-sleep'), fade = null;
  function slTxt() { if (sl.end) return 'End'; if (!sl.at) return ''; var m = Math.ceil((sl.at - Date.now()) / 60000); return m > 0 ? m + 'm' : ''; }
  function slUi() { slb.classList.toggle('on', !!(sl.at || sl.end)); slb.querySelector('span').textContent = slTxt(); }
  function slSet(m) { if (fade !== null) { au.volume = fade; fade = null; } sl.end = m === 'end'; sl.at = +m > 0 ? Date.now() + m * 60000 : 0; window.Studio.stopAfter = sl.end; slUi(); toast(sl.end ? 'Stops at the end of this song' : sl.at ? 'Stops in ' + m + ' minutes' : 'Sleep timer off'); }
  function slOpen() {
    slp.body.innerHTML = '<h3 class="xs-t">Sleep timer</h3><div class="xs-grid"></div>';
    [[0, 'Off'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1.5 hours'], ['end', 'End of song']].forEach(function (o) {
      var b = el('button', { class: 'xs-c' + ((o[0] === 'end' ? sl.end : !o[0] && !sl.at && !sl.end) ? ' on' : '') }); b.textContent = o[1];
      b.onclick = function () { slSet(o[0]); slp.close(); }; slp.body.lastChild.appendChild(b);
    });
    slp.open();
  }
  slb.onclick = slOpen;
  setInterval(function () {
    if (!sl.at) return; var left = sl.at - Date.now(); slUi();
    if (left < 12000 && left > 0 && !au.paused) { if (fade === null) fade = au.volume; au.volume = Math.max(0, fade * left / 12000); }
    if (left <= 0) { sl.at = 0; au.pause(); if (fade !== null) { au.volume = fade; fade = null; } slUi(); }
  }, 1000);
  document.addEventListener('ended', function (e) { if (e.target === au && sl.end) { sl.end = window.Studio.stopAfter = false; slUi(); e.stopImmediatePropagation(); U.sync(); } }, true);

  // ---- Share ----
  g('np-share').onclick = function () {
    var x = now(); if (!x) return; var t = (x.title || 'Song') + (x.artist ? ' - ' + x.artist : '');
    if (N && N.share) nat('share', t, x.url || ''); else if (navigator.share) navigator.share({ title: t, url: x.url }).catch(function () {}); else toast('Sharing works on the phone');
  };

  // ---- Double-tap a side of the cover: 10 seconds back or forward ----
  (function () {
    var art = g('np-art'), last = 0, side = 0, hint = el('span', { id: 'xskip' }); art.appendChild(hint);
    art.addEventListener('click', function (e) {
      var r = art.getBoundingClientRect(), s = e.clientX < r.left + r.width / 2 ? -1 : 1, t = Date.now();
      if (t - last < 320 && s === side && now()) {
        var p = window.__sovrnResume ? window.__sovrnResume.t : au.currentTime, d = U.length();
        window.seek(Math.max(0, d ? Math.min(d - 1, p + s * 10) : p + s * 10)); U.sync();
        hint.textContent = s < 0 ? '−10 s' : '+10 s'; hint.className = s < 0 ? 'l' : 'r'; U.replay(hint, 'go'); nat('haptic');
      }
      last = t; side = s;
    });
  })();

  // ---- A light tap on button presses ----
  document.addEventListener('click', function (e) {
    if (e.isTrusted && U.look().haptic && e.target.closest && e.target.closest('button, .lktog, .sw2, .srow, .chip')) nat('haptic');
  }, true);

  // ---- Keep the screen on while lyrics are open and the song plays ----
  function awake() { var l = g('lv'); nat('awake', !!(l && l.classList.contains('on') && au && !au.paused)); }
  U.onClass('lv', awake); if (au) ['play', 'pause'].forEach(function (e) { au.addEventListener(e, awake); });

  // ---- Library backup ----
  function backup() {
    var d = {}; ['sovrnFav', 'sovrnPl'].forEach(function (k) { d[k] = localStorage.getItem(k) || '[]'; });
    var txt = JSON.stringify({ app: 'SOVRN', format: 1, version: VER, date: new Date().toISOString(), data: d }), name = 'SOVRN-library-' + new Date().toISOString().slice(0, 10) + '.json';
    if (N && N.saveFile) { nat('saveFile', name, txt); return; }
    var a = el('a', { download: name }); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.click();
  }
  window.__sovrnSavedFile = function (ok) { toast(ok ? 'Library saved' : 'The file was not saved'); };
  // A backup file can come from anywhere and the page builds HTML from song data, so only plain text and web links get through.
  function str(v, n) { return typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, n || 300) : ''; }
  function link(v) { return typeof v === 'string' && v.length < 2000 && /^https?:\/\/[^\s"'<>\\]+$/.test(v) ? v : ''; }
  function song(x) { x = x || {}; var u = link(x.url); return u ? { title: str(x.title), artist: str(x.artist), thumb: link(x.thumb), url: u, source: str(x.source, 40), album: str(x.album) } : null; }
  function songs(L) { return (Array.isArray(L) ? L : []).slice(0, 20000).map(song).filter(Boolean); }
  function union(a, b) { var seen = {}; a.forEach(function (x) { seen[x.url] = 1; }); return a.concat(b.filter(function (x) { return !seen[x.url] && (seen[x.url] = 1); })); }
  function restore(txt) {
    var j; try { j = JSON.parse(txt); } catch (e) {} if (!j || j.app !== 'SOVRN' || !j.data || typeof j.data !== 'object') { toast('That is not a SOVRN backup file', 3500); return false; }
    function part(k) { try { return JSON.parse(j.data[k]); } catch (e) { return null; } }
    var f0 = read('sovrnFav', []), f = union(f0, songs(part('sovrnFav'))), p = read('sovrnPl', []), np2 = 0;
    (Array.isArray(part('sovrnPl')) ? part('sovrnPl') : []).slice(0, 500).forEach(function (b) {
      var n = str(b && b.name, 60).trim(); if (!n) return; var t = songs(b.tracks), mine = p.find(function (x) { return x.name === n; });
      if (mine) { mine.tracks = union(mine.tracks || [], t); return; }
      var o = { id: Date.now().toString(36) + (np2++), name: n, tracks: t }; if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.photo || '')) o.photo = b.photo; p.push(o);
    });
    try { localStorage.setItem('sovrnFav', JSON.stringify(f)); localStorage.setItem('sovrnPl', JSON.stringify(p)); } catch (e) { toast('Not enough space on the phone for this backup', 3500); return false; }
    var nf = f.length - f0.length; toast(nf + (nf === 1 ? ' liked song' : ' liked songs') + ' and ' + np2 + (np2 === 1 ? ' playlist' : ' playlists') + ' added'); saveSession(true); setTimeout(function () { location.reload(); }, 1400); return true;
  }
  window.__sovrnRestore = restore;
  function pickBackup() { var i = el('input', { type: 'file' }); i.onchange = function () { var f = i.files && i.files[0]; if (!f) return; if (f.size > 3e7) { toast('That file is too big'); return; } f.text().then(restore); }; i.click(); }

  // ---- Settings rows ----
  function rows() {
    var sp = g('sp'); if (!sp) return;
    [].forEach.call(sp.querySelectorAll('.sr:not(.x-sr) > span'), function (s) { if (s.textContent.trim() === 'Sleep timer') s.parentNode.classList.add('mhide'); }); // the one in Now playing replaces it
    if (g('x-new') || !g('updbtn')) return;
    function add(id, label, btns) { var r = el('div', { class: 'sr x-sr', id: id }, '<span></span><div class="x-bs"></div>'); r.firstChild.textContent = label; btns.forEach(function (b) { var e = el('button', { class: 'x-b' }); e.textContent = b[0]; e.onclick = b[1]; r.lastChild.appendChild(e); }); return r; }
    var u = g('updbtn').closest('.sr'), a = add('x-new', "What's new", [['Show', function () { whatsNew(); }]]), b = add('x-lib', 'Library backup', [['Save', backup], ['Load', pickBackup]]);
    u.insertAdjacentElement('afterend', a); a.insertAdjacentElement('afterend', b);
    var more = [add('x-stat', 'Your stats', [['Open', stats]])], S2 = window.Studio;
    if (N && N.downloads) more.push(add('x-dl', 'Downloads', [['Open', function () { S2.show(false); window.SovrnDl.open(); U.sync(); }]]), add('x-kept', 'Songs kept from playing', [['Clear', function () { nat('forget'); toast('Cleared. Your downloads are still here'); }]]));
    if (N && N.copies) more.push(add('x-cp', 'Daily copies of your library', [['Open', function () { S2.copies(); }]]));
    more.push(add('x-his', 'Listening history', [['Clear', function () { S2.clearHistory(); }]]));
    more.reverse().forEach(function (r) { b.insertAdjacentElement('afterend', r); });
  }
  // Your stats (desk/stats.js) hangs on a side button of the desktop, which the phone does not show
  function stats() { var s = g('statbtn'); if (!s) return; if (window.Studio.isOpen()) window.Studio.show(false); s.click(); U.sync(); }
  function statsBtn() { var a = document.querySelector('.pl2-acts'); if (!a || a.querySelector('.x-st') || a.querySelector('[data-r]')) return; var b = el('button', { class: 'pl2-b x-st' }); b.textContent = 'Stats'; b.onclick = stats; a.appendChild(b); }
  if (g('res')) new MutationObserver(statsBtn).observe(g('res'), { childList: true, subtree: true });
  setInterval(rows, 1500); rows();

  // ---- App shortcuts (long-press the icon) ----
  window.__sovrnGo = function (w) { var b = document.querySelector('#mnav [data-for="' + (w === 'search' ? 'srchbtn' : 'pls') + '"]'); if (b) b.click(); };
  var st = nat('startPage'); if (st) setTimeout(function () { window.__sovrnGo(st); }, 300);
})();
