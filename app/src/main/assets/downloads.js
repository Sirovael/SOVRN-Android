// Downloads (kept inside the app by Downloads.kt) and the music files that are already on the phone (Local.kt).
(function () {
  const U = window.__sovrnUi, St = window.Studio; if (!U || !St) return;
  const { mk, toast, cssUrl, plural, pick, mix } = St, g = U.g, N = window.Native || {}, res = g('res');
  const DOWN = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 11 12 15.500 16.500 11M5 20h14"/></svg>', OK = '<svg viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>', NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5.500l10-2V16"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/></svg>';
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const size = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : b > 0 ? '1 MB' : '0 MB';
  let D = { songs: [], now: {}, waits: '', wifi: true, size: 0, cache: 0, free: 0 }, by = new Map(), view = null, T = 0;

  function read() { try { D = JSON.parse(N.downloads()); } catch (e) {} by = new Map(D.songs.map(x => [x.url, x])); }
  const has = u => !!(by.get(u) || {}).done, busy = u => by.has(u) && !has(u), can = x => !!N.download && !!x && /^https?:/.test(x.url || ''), left = () => D.songs.filter(x => !x.done && !x.bad), bad = () => D.songs.filter(x => x.bad);
  /** Downloads.kt says that something changed. */
  window.__sovrnDl = () => { if (T) return; T = setTimeout(() => { T = 0; const was = left().length; read(); if (was && !left().length && !document.hidden) toast(bad().length ? plural(bad().length, 'song') + ' could not be downloaded' : 'Downloads finished'); refresh(); }, 120); };

  function add(xs, quiet) {
    xs = xs.filter(can).filter(x => !has(x.url)); if (!xs.length) return quiet || toast('Already downloaded'); N.download(JSON.stringify(xs.map(pick))); read(); refresh(); if (quiet) return;
    if (D.waits === 'wifi') toast('Waits for Wi-Fi', 'Use mobile data', () => { N.downloadWifi(false); }); else toast(D.waits === 'net' ? 'Starts when you are online' : xs.length > 1 ? 'Downloading ' + plural(xs.length, 'song') : 'Downloading');
    xs.slice(0, 200).forEach(x => words.push(x)); nextWords();
  }
  function remove(us) { N.undownload(JSON.stringify(us)); read(); refresh(); }

  // The lyrics come along. The page asks for them the same way when the song plays; MainActivity keeps the answers.
  const words = []; let wOn = false;
  async function nextWords() { if (wOn) return; wOn = true; while (words.length) { const x = words.shift(), t = (x.title || '').replace(/\s*[\(\[][^\)\]]*(official|video|lyric|audio|visuali[sz]er|hd|4k|mv|remaster)[^\)\]]*[\)\]]/gi, '').trim(); try { await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(x.artist + ' ' + t)); } catch (e) {} await new Promise(r => setTimeout(r, 700)); } wOn = false; }

  // ---------- playlists that stay downloaded: new songs in them follow by themselves ----------
  const KEEP = 'sovrnDlPl', kept = () => rd(KEEP, []), setKept = L => localStorage.setItem(KEEP, JSON.stringify(L)), tracks = id => id === 'fav' ? rd('sovrnFav', []) : ((window.sovrnPlApi.get().find(p => p.id === id) || {}).tracks || []);
  function follow() { if (document.hidden) return; const K = kept(); if (!K.length || !N.download) return; const xs = K.flatMap(tracks).filter(x => can(x) && !by.has(x.url)); if (xs.length) add(xs, true); }
  setInterval(follow, 5000);

  /** The download button on a playlist's page. */
  function playlist(w, p, isFav, tr) {
    const a = w.querySelector('.pd-acts'); if (!a || !N.download) return; const id = isFav ? 'fav' : p.id, b = mk('button', 'pd-ic xdl'); b.setAttribute('aria-label', 'Download'); a.insertBefore(b, a.querySelector('.pd-ic'));
    const list2 = () => tr().filter(can), show = () => { const M = list2(), n = M.filter(x => has(x.url)).length, on = kept().includes(id); b.classList.toggle('on', on); b.classList.toggle('all', !!M.length && n === M.length); b.innerHTML = (M.length && n === M.length ? OK : DOWN) + (on && n < M.length ? '<span>' + n + '/' + M.length + '</span>' : ''); };
    b.onclick = e => {
      e.stopPropagation(); const M = list2(); if (!M.length) return; if (!kept().includes(id)) { setKept(kept().concat(id)); if (M.every(x => has(x.url))) toast('Stays downloaded, new songs too'); else add(M); return show(); }
      window.sovrnPlApi.dlg('Remove the downloads?', (d, cl) => {
        d.innerHTML = '<div class="pl2-hint">The songs stay in the list and play over the internet again.</div><div class="pl2-ft"><button class="pl2-b" data-x>Cancel</button><button class="pl2-b dng" data-ok>Remove</button></div>'; d.querySelector('[data-x]').onclick = cl;
        d.querySelector('[data-ok]').onclick = () => { setKept(kept().filter(k => k !== id)); const others = new Set(kept().flatMap(tracks).map(x => x.url)); remove(M.map(x => x.url).filter(u => !others.has(u))); cl(); };
      });
    };
    w._dl = show; show();
  }

  // ---------- marks on songs, the button in Now playing ----------
  const nb = mk('button'); nb.id = 'np-dl'; nb.setAttribute('aria-label', 'Download'); nb.innerHTML = '<i></i>' + DOWN; if (N.download) g('np-fav').before(nb);
  nb.onclick = () => { const x = St.song(); if (!can(x)) return; if (has(x.url)) toast('This song is downloaded', 'Remove', () => remove([x.url])); else if (busy(x.url)) toast('Downloading', 'Stop', () => remove([x.url])); else add([x]); };
  function now() { const x = St.song(), u = x && x.url, st = !can(x) ? 'no' : has(u) ? 'done' : busy(u) ? 'busy' : ''; if (nb.dataset.s !== st) { nb.dataset.s = st; nb.lastElementChild.outerHTML = st === 'done' ? OK : DOWN; } nb.style.setProperty('--p', (D.now[u] || 0) + '%'); }
  function mark() { res.querySelectorAll('.row,.pd-r').forEach(d => { const u = d._t && d._t.url; if (!u) return; const s = has(u) ? 'done' : busy(u) ? 'busy' : ''; if ((d.dataset.dl || '') !== s) d.dataset.dl = s; }); }
  function refresh() { mark(); now(); const w = res.querySelector('.pd'); if (w && w._dl) w._dl(); strip(); if (view && view.w.isConnected) view.draw(); }
  St.onSong(() => setTimeout(now, 0));

  // ---------- pages ----------
  /** A page with a list of songs, in the shape of a playlist's page. */
  function page(kind, title, icon, songs, status, empty) {
    U.clickId('pls'); res.innerHTML = ''; res.style.display = 'block'; res.scrollTop = 0; const w = mk('div', 'pd xpg ' + kind); res.appendChild(w);
    w.innerHTML = '<div class="pd-bar"><button class="pd-back">' + window.sovrnIcons.back + '<span>Library</span></button><div class="pd-bt"></div></div><div class="pd-hero"><div class="pd-cv xic">' + icon + '</div><div class="pd-meta"><div class="pd-k">On this phone</div><div class="pd-name"></div><div class="pd-sub"></div><div class="pd-acts"><button class="pd-play" aria-label="Play">' + window.sovrnIcons.play + '</button><button class="pd-pill" aria-label="Shuffle">' + window.sovrnIcons.shuf + '</button></div></div></div><div class="xst"></div><div class="sttools"><input placeholder="Find a song" spellcheck="false" enterkeyhint="done"></div><div class="pd-list"></div>';
    const q = s => w.querySelector(s), f = q('input'); q('.pd-name').textContent = q('.pd-bt').textContent = title; q('.pd-back').onclick = () => U.clickId('pls'); f.onkeydown = e => { if (e.key === 'Enter') f.blur(); }; let sig = null;
    const shown = () => { const k = f.value.toLowerCase().split(/\s+/).filter(Boolean); return songs().filter(x => { const t = (x.title + ' ' + x.artist + ' ' + (x.album || '')).toLowerCase(); return k.every(z => t.includes(z)); }); };
    const start = (i, sh) => { const L = shown().filter(x => kind !== 'dls' || x.done).map(pick); if (!L.length) return; const s = g('shuf'); if (sh !== undefined && s.classList.contains('on') !== sh) s.click(); window._plSrc = null; list = L; play(sh ? Math.floor(Math.random() * L.length) : i); };
    q('.pd-play').onclick = () => start(0, false); q('.pd-pill').onclick = () => start(0, true); f.oninput = () => draw();
    function draw() {
      status(q('.xst'), q('.pd-sub')); const L = shown(), s = L.map(x => x.url + (x.done ? 1 : x.bad ? 2 : 0)).join(); if (s === sig) return L.forEach(x => { if (D.now[x.url] !== undefined) { const r = rows.get(x.url); if (r) r.style.setProperty('--p', D.now[x.url] + '%'); } }); sig = s; const P = q('.pd-list'); P.innerHTML = ''; rows.clear();
      q('.sttools').style.display = songs().length > 6 ? '' : 'none'; if (!L.length) { const e = mk('div', 'pd-empty'); e.append(mk('div', 'pd-et', songs().length ? 'No song matches that' : empty[0]), mk('div', 'pd-es', songs().length ? '' : empty[1])); P.appendChild(e); return; }
      const o = document.createDocumentFragment(); L.forEach(x => {
        const d = mk('div', 'pd-r'), t = mk('div', 'pd-tx'); d._t = x; d.dataset.u = x.url; rows.set(x.url, d); t.append(mk('div', 'pd-t', x.title || 'Song'), mk('div', 'pd-a', [x.artist, x.bad ? 'could not be downloaded' : ''].filter(Boolean).join(' · ') || 'Unknown artist'));
        if (x.thumb) { const i = mk('img'); i.loading = 'lazy'; i.onerror = () => i.replaceWith(mk('div', 'pd-ph', '♫')); i.src = x.thumb; d.appendChild(i); } else d.appendChild(mk('div', 'pd-ph', '♫'));
        d.append(t, St.dots(d)); d.onclick = () => { if (kind === 'dls' && !x.done) return x.bad ? N.downloadRetry() : toast('Still downloading'); const c = St.song(); if (c && c.url === x.url && !window.__sovrnResume) return U.clickId('pp'); start(shown().filter(y => kind !== 'dls' || y.done).findIndex(y => y.url === x.url)); }; o.appendChild(d);
      }); P.appendChild(o); mark(); on();
    }
    const rows = new Map(), on = () => { const c = (St.song() || {}).url; rows.forEach((d, u) => d.classList.toggle('on', u === c)); }; const t = setInterval(() => { if (!w.isConnected) return clearInterval(t); on(); }, 700);
    res.onscroll = () => { if (w.isConnected) w.classList.toggle('stuck', res.scrollTop > 170); }; view = { w, draw }; draw(); return view;
  }
  const line = (box, text, acts) => { const r = mk('div', 'xln'); r.appendChild(mk('span', '', text)); (acts || []).forEach(([t, f]) => { const b = mk('button', 'x-b', t); b.onclick = f; r.appendChild(b); }); box.appendChild(r); return r; };
  function openDl() {
    read(); page('dls', 'Downloads', DOWN, () => D.songs.slice().reverse(), (box, sub) => {
      const n = D.songs.filter(x => x.done).length, l = left(), b = bad(); sub.textContent = plural(n, 'song') + ' · ' + size(D.size) + ' · ' + size(D.free) + ' free'; const s = [l.length, b.length, D.waits, D.wifi].join(); if (box.dataset.s === s) return; box.dataset.s = s; box.innerHTML = '';
      if (l.length) line(box, D.waits === 'wifi' ? plural(l.length, 'song') + ' wait for Wi-Fi' : D.waits === 'net' ? plural(l.length, 'song') + ' wait for internet' : 'Downloading ' + plural(l.length, 'song'), [['Stop', () => N.downloadStop()]]);
      if (b.length) line(box, plural(b.length, 'song') + ' could not be downloaded', [['Try again', () => N.downloadRetry()]]);
      const r = line(box, 'Only over Wi-Fi'), t = mk('div', 'lktog' + (D.wifi ? ' on' : '')); r.classList.add('tap'); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', !!D.wifi); r.appendChild(t); r.onclick = () => N.downloadWifi(!D.wifi);
      if (n > 1) line(box, 'They are only in SOVRN and play without internet', [['Remove all', () => window.sovrnPlApi.dlg('Remove all downloads?', (d, cl) => { d.innerHTML = '<div class="pl2-hint">' + plural(D.songs.length, 'song') + ' will be deleted from this phone. Your playlists stay.</div><div class="pl2-ft"><button class="pl2-b" data-x>Cancel</button><button class="pl2-b dng" data-ok>Remove</button></div>'; d.querySelector('[data-x]').onclick = cl; d.querySelector('[data-ok]').onclick = () => { setKept([]); remove(D.songs.map(x => x.url)); cl(); }; })]]);
    }, ['No downloads yet', 'Hold a song and choose Download, or use the arrow on a playlist.']);
  }

  let files = null, asked = false, denied = false;
  window.__sovrnFiles = L => { asked = false; denied = L === null; files = L || []; strip(); if (view && view.w.isConnected && view.w.classList.contains('loc')) view.draw(); };
  function openFiles() {
    if (N.files) { asked = true; N.files(); } page('loc', 'Music files', NOTE, () => files || [], (box, sub) => {
      sub.textContent = asked && !files ? 'Looking for music...' : denied ? '' : plural((files || []).length, 'song'); const s = [denied, asked].join(); if (box.dataset.s === s) return; box.dataset.s = s; box.innerHTML = '';
      if (denied) line(box, 'SOVRN may not see your music files. Allow "Music and audio" to play them here.', [['Allow', () => N.files()]]);
    }, ['No music files found', 'Songs you copy to this phone show up here.']);
  }

  /** Both pages open from the top of the Library. */
  function strip() {
    const a = res.querySelector('.pl2 > .pl2-hd'); if (!a || !a.querySelector('[data-a=c]') || !N.download) return; let s = a.parentNode.querySelector('.xlib');
    if (!s) { s = mk('div', 'xlib'); [['dls', DOWN, 'Downloads', openDl], ['loc', NOTE, 'Music files', openFiles]].forEach(([k, i, n, f]) => { const b = mk('button', k); b.innerHTML = '<i>' + i + '</i><span><b>' + n + '</b><small></small></span>'; b.onclick = f; s.appendChild(b); }); a.after(s); }
    const n = D.songs.filter(x => x.done).length, l = left().length, set = (k, t) => { const e = s.querySelector('.' + k + ' small'); if (e.textContent !== t) e.textContent = t; }; set('dls', l ? (D.waits ? 'Waiting: ' : 'Loading: ') + l : n ? plural(n, 'song') : 'Play offline'); set('loc', files && files.length ? plural(files.length, 'song') : 'On this phone');
  }
  if (res) new MutationObserver(strip).observe(res, { childList: true, subtree: true });

  /** Without internet: the next song in the queue that can play, or -1. */
  function next() { for (let i = idx + 1; i < list.length; i++) if (has(list[i].url) || /^file:/.test(list[i].url)) return i; return -1; }

  window.SovrnDl = { has, busy, can, add, remove, playlist, mark, next, open: openDl, files: openFiles, size, count: () => D.songs.filter(x => x.done).length, state: () => D };
  read(); setTimeout(() => { read(); refresh(); }, 1500); refresh();
})();
