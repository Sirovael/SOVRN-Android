// The PC app's extras on the phone: queue, play next, radio, playlist tools, skipping what is not music, daily copies of the
// library, playlists on Home. The desktop has them in src/desk/more.js, made for mouse and keyboard; here they are made for a thumb.
(function () {
  const U = window.__sovrnUi, St = window.Studio, sheet = window.__sovrnSheet; if (!U || !St || !sheet) return;
  const { mk, toast, song, cssUrl } = St, S = () => St.S, g = U.g, I = U.I, N = window.Native || {}, ipc = require('electron').ipcRenderer;
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const pick = x => ({ title: x.title, artist: x.artist, thumb: x.thumb || '', url: x.url, source: x.source, album: x.album || '', duration: x.duration || 0 });
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const btn = (cls, html, name, f) => { const b = mk('button', cls); b.innerHTML = html; if (name) b.setAttribute('aria-label', name); b.onclick = e => { e.stopPropagation(); f(e); }; return b; };
  const ytId = u => (/(?:youtube\.com|youtu\.be)/.test(u || '') && (String(u).match(/(?:[?&]v=|youtu\.be\/)([\w-]{11})/) || [])[1]) || '';
  const mix = L => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
  const DOTS = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>', X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', GRIP = '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg>';

  // ---------- the queue ----------
  // The queue may still be the list of a search or a playlist page. It is copied before it changes, so those stay as they are.
  const own = () => { list = Array.isArray(list) ? list.slice() : []; };
  const waiting = () => window.__sovrnResume && song(); // the song from last time, not started yet
  function put(xs, next) {
    xs = [].concat(xs).filter(x => x && x.url).map(pick); if (!xs.length) return;
    if (!song()) { list = xs; play(0); return; }
    own(); if (next) { list.splice(idx + 1, 0, ...xs); if (g('shuf').classList.contains('on')) first = xs.concat(first); } else list.push(...xs); changed();
    toast(next ? (xs.length > 1 ? plural(xs.length, 'song') + ' play next' : 'Plays next') : xs.length > 1 ? plural(xs.length, 'song') + ' added to the queue' : 'Added to the queue');
  }
  // Shuffle picks any song, so what was put next by hand goes before that.
  let first = []; const forced = () => { first = first.filter(x => list.includes(x)); return first.length && g('shuf').classList.contains('on') ? list.indexOf(first[0]) : -1; };
  const nx0 = window.sovrnNext; window.sovrnNext = () => { const i = forced(); return i >= 0 && !(g('rep').classList.contains('one')) ? i : nx0(); };
  const nb0 = g('next').onclick; g('next').onclick = function () { const i = forced(); if (i >= 0) play(i); else nb0.apply(this, arguments); };
  St.onSong(x => { first = first.filter(y => y !== x); });
  const addNext = xs => put(xs, true), addLast = xs => put(xs, false);

  const Q = sheet('qs'), ROW = 60; let from = 0;
  Q.w.querySelector('.xs-card').setAttribute('aria-label', 'Queue');
  const head = mk('div', 'qs-h'), info = mk('div', 'qs-i'), acts = mk('div', 'sttools'), L = mk('div', 'qs-l'); Q.body.append(head, info, acts, L);
  head.appendChild(mk('h3', 'xs-t', 'Queue'));
  const tool = (t, f) => { const b = mk('button', '', t); b.onclick = f; acts.appendChild(b); return b; };
  tool('Shuffle the rest', () => { own(); const r = mix(list.splice(idx + 1)); list.push(...r); changed(); });
  tool('Save as playlist', () => { if (!list.length) return; St.ask('Save the queue as a playlist', 'My queue', 'Save', n => { window.sovrnPlApi.mk(n, list.map(pick)); toast('Saved as ' + n); }); });
  tool('Clear the rest', () => { own(); const r = list.splice(idx + 1); changed(); if (r.length) toast('Queue cleared', 'Undo', () => { own(); list.push(...r); changed(); }); });
  const plb = tool('Open playlist', () => { Q.close(); U.closeNp(); U.clickId('art'); });

  function draw(first) {
    if (!Q.w.classList.contains('open')) return; const n = list.length, rest = list.slice(idx + 1), sec = rest.reduce((a, x) => a + (x.duration || 0), 0);
    info.textContent = !n ? 'Nothing queued. Hold a song and choose "Play next".' : rest.length ? plural(rest.length, 'song') + ' to come' + (rest.every(x => x.duration) ? ', ' + St.long(sec) : '') : 'This is the last song.';
    plb.style.display = window._plSrc ? '' : 'none'; const y = Q.body.scrollTop; if (first) from = Math.max(0, idx - 15); L.innerHTML = '';
    const end = Math.min(n, Math.max(idx, from) + 150); if (from > 0) { const b = mk('button', 'qs-m', 'Show ' + plural(from, 'earlier song')); b.onclick = () => { from = 0; draw(); }; L.appendChild(b); }
    for (let i = from; i < end; i++) {
      const x = list[i], d = mk('div', 'qx' + (i === idx ? ' on' : i < idx ? ' past' : '')), t = mk('div', 'tx'); d._t = x; d.dataset.i = i; t.append(mk('b', '', x.title || 'Song'), mk('small', '', x.artist || ''));
      const gr = mk('button', 'qg'); gr.innerHTML = GRIP; gr.setAttribute('aria-label', 'Move'); gr.addEventListener('pointerdown', e => drag(e, d, i, end)); gr.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); gr.onclick = e => e.stopPropagation();
      d.append(St.cover(x), t); if (i !== idx) d.appendChild(btn('qr', X, 'Remove from the queue', () => { own(); const [r] = list.splice(i, 1); if (i < idx) idx--; changed(); toast('Removed', 'Undo', () => { own(); list.splice(i, 0, r); if (i <= idx) idx++; changed(); }); })); d.appendChild(gr);
      d.onclick = () => { if (i === idx) U.clickId('pp'); else play(i); }; L.appendChild(d);
    }
    if (end < n) L.appendChild(mk('div', 'qs-i', 'and ' + plural(n - end, 'more song')));
    if (first) { const o = L.querySelector('.on'); if (o) Q.body.scrollTop = Math.max(0, o.offsetTop - 130); } else Q.body.scrollTop = y;
  }
  function drag(e, d, i, end) {
    e.preventDefault(); e.stopPropagation(); const y0 = e.clientY, s0 = Q.body.scrollTop, k = e.currentTarget, rows = [...L.querySelectorAll('.qx')]; let to = i; k.setPointerCapture(e.pointerId); d.classList.add('drag'); if (N.haptic) N.haptic();
    const mv = ev => {
      const b = Q.body.getBoundingClientRect(); if (ev.clientY > b.bottom - 70) Q.body.scrollTop += 9; else if (ev.clientY < b.top + 70) Q.body.scrollTop -= 9;
      const dy = ev.clientY - y0 + Q.body.scrollTop - s0; to = Math.max(from, Math.min(end - 1, i + Math.round(dy / ROW))); d.style.transform = 'translateY(' + dy + 'px)';
      rows.forEach(r => { const j = +r.dataset.i; if (r !== d) r.style.transform = j > i && j <= to ? 'translateY(' + -ROW + 'px)' : j < i && j >= to ? 'translateY(' + ROW + 'px)' : ''; });
    };
    const up = () => { k.removeEventListener('pointermove', mv); k.removeEventListener('pointerup', up); k.removeEventListener('pointercancel', up); if (to !== i) { own(); const [m] = list.splice(i, 1); list.splice(to, 0, m); if (i === idx) idx = to; else if (i < idx && to >= idx) idx--; else if (i > idx && to <= idx) idx++; } changed(); };
    k.addEventListener('pointermove', mv); k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up);
  }
  function openQueue() { Q.open(); draw(true); }
  function changed() { draw(); soon(); try { window.__sovrnSave && window.__sovrnSave(); } catch (e) {} }
  g('np-q').setAttribute('aria-label', 'Queue'); g('np-q').onclick = openQueue;
  if (!g('qbtn')) { const b = mk('button'); b.id = 'qbtn'; b.style.display = 'none'; b.onclick = openQueue; document.body.appendChild(b); } // the Queue button next to the disc on Home clicks this
  St.onSong(() => setTimeout(() => draw(), 0));

  // ---------- the next song is loaded ahead ----------
  let sT = 0; function soon() { clearTimeout(sT); sT = setTimeout(() => { if (!N.ahead || !window.sovrnNext || au.paused) return; const n = window.sovrnNext(), x = n >= 0 && list[n]; if (x && x.url) N.ahead(x.url); }, 1200); }
  au.addEventListener('playing', soon);

  // ---------- similar songs ----------
  async function similar(x) {
    let id = ytId(x.url); if (!id || x.source === 'YouTube') { const r = await ipc.invoke('search', ((x.artist || '') + ' ' + x.title).trim(), 'YouTube Music').catch(() => []); id = ytId((r && r[0] || {}).url) || id; } if (!id) return [];
    const M = await ipc.invoke('radio', id).catch(() => []), T = (x.title || '').toLowerCase(); return (M || []).filter(y => y && y.url && y.url !== x.url && (y.title || '').toLowerCase() !== T);
  }
  async function radio(x) {
    toast('Finding songs like this...', 0); const M = await similar(x); if (!M.length) return toast('No similar songs found');
    window._plSrc = null; if (song() && song().url === x.url && !waiting()) { list = [song(), ...M]; idx = 0; changed(); } else { list = [pick(x), ...M]; play(0); } toast('Radio: ' + plural(M.length, 'song') + ' to come');
  }
  let more = null;
  async function topUp() {
    const x = song(); if (!S().radio || !x || more || idx + 1 < list.length || g('rep').classList.contains('on')) return false;
    more = similar(x); let M = []; try { M = await more; } catch (e) {} more = null; if (song() !== x || !M.length) return false;
    const have = new Set(list.map(y => y.url)), n = M.filter(y => !have.has(y.url)).slice(0, 20); list = list.concat(n); changed(); return n.length > 0;
  }
  St.onSong(x => setTimeout(() => { if (song() === x) topUp(); }, 6000));
  const end0 = au.onended; au.onended = function () { const i = idx, M = list, h = forced(); if (h >= 0 && !St.stopAfter && !g('rep').classList.contains('one')) return play(h); end0.apply(this, arguments); if (S().radio && !St.stopAfter && idx === i && list === M && i + 1 >= list.length) topUp().then(ok => { if (ok && idx === i) play(i + 1); }); };

  // ---------- the menu of a song (hold it, or the three dots) ----------
  let row = null; document.addEventListener('contextmenu', e => { row = e.target.closest && e.target.closest('.pd-r'); }, true);
  window._ctxMore = (x, item, close) => {
    if (!x.url) return; const D = window.SovrnDl, rm = row && row.querySelector('.pd-rm');
    item('Play next', () => { close(); addNext(x); }); item('Add to queue', () => { close(); addLast(x); }); if (!/^file:/.test(x.url)) item('Start radio', () => { close(); radio(x); });
    if (D && D.can(x)) { if (D.has(x.url)) item('Remove download', () => { close(); D.remove([x.url]); }); else if (D.busy(x.url)) item('Stop download', () => { close(); D.remove([x.url]); }); else item('Download', () => { close(); D.add([x]); }); }
    if (rm && row._t === x) item('Remove from this playlist', () => { close(); rm.click(); });
  };
  /** Three dots at the end of every song: not everybody finds out about holding it. */
  const dots = d => btn('xdots', DOTS, 'More', e => { const b = e.currentTarget.getBoundingClientRect(); d.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.left, clientY: b.top })); });
  const res = g('res'); let dT = 0;
  function dress() { dT = 0; res.querySelectorAll('.row,.pd-r').forEach(d => { if (d._t && d._t.url && !d.querySelector('.xdots')) d.appendChild(dots(d)); }); if (window.SovrnDl) window.SovrnDl.mark(); }
  if (res) new MutationObserver(() => { if (!dT) dT = requestAnimationFrame(dress); }).observe(res, { childList: true, subtree: true });

  // ---------- playlist tools ----------
  window._pdMore = ({ w, p, isFav, tr, sv, redraw }) => {
    if (window.SovrnDl) window.SovrnDl.playlist(w, p, isFav, tr); if (!tr().length) return; const bar = mk('div', 'sttools'), f = mk('input'); f.placeholder = 'Find in this list'; f.spellcheck = false; f.setAttribute('enterkeyhint', 'done'); f.onkeydown = e => { if (e.key === 'Enter') f.blur(); }; bar.appendChild(f);
    f.oninput = () => { const q = f.value.toLowerCase().split(/\s+/).filter(Boolean); w.querySelectorAll('.pd-r').forEach(r => { const x = r._t || {}, t = (x.title + ' ' + x.artist).toLowerCase(); r.style.display = q.every(k => t.includes(k)) ? '' : 'none'; }); };
    const B = (n, fn) => { const b = mk('button', '', n); b.onclick = fn; bar.appendChild(b); return b; }, commit = M => { const was = tr().slice(), set = V => { if (isFav) localStorage.setItem('sovrnFav', JSON.stringify(V)); else { p.tracks.splice(0, p.tracks.length, ...V); sv(); } redraw(); f.oninput(); }; set(M); return () => set(was); };
    B('Play next', () => addNext(tr()));
    const ways = [['title', (a, b) => (a.title || '').localeCompare(b.title || '')], ['artist', (a, b) => (a.artist || '').localeCompare(b.artist || '') || (a.title || '').localeCompare(b.title || '')], ['source', (a, b) => (a.source || '').localeCompare(b.source || '')], ['', null]]; let k = 0;
    B('Sort', () => { const [n, c] = ways[k++ % ways.length], un = commit(c ? tr().slice().sort(c) : tr().slice().reverse()); toast(c ? 'Sorted by ' + n : 'Turned upside down', 'Undo', un); });
    B('Remove doubles', () => { const s = new Set(), key = x => ((x.title || '') + '|' + (x.artist || '')).toLowerCase().replace(/\s*[([][^)\]]*[)\]]/g, '').trim(), M = tr().filter(x => { const a = x.url, b = key(x); if (s.has(a) || s.has(b)) return false; s.add(a); s.add(b); return true; }), n = tr().length - M.length; if (!n) return toast('No doubles in here'); toast(plural(n, 'double') + ' removed', 'Undo', commit(M)); });
    B('Copy to...', () => window.sovrnPlMenu(tr(), 0, innerHeight));
    if (!isFav) { const pin = B(p.pin ? 'Unpin' : 'Pin to Home', () => { p.pin = !p.pin; sv(); pin.textContent = p.pin ? 'Unpin' : 'Pin to Home'; toast(p.pin ? 'First on Home now' : 'Unpinned'); homePl(); }); }
    if (N.saveAs) B('Export', () => { const n = isFav ? 'Liked songs' : p.name, one = s => String(s || '').replace(/[\r\n]+/g, ' '); N.saveAs(n + '.m3u8', '#EXTM3U\n#PLAYLIST:' + one(n) + '\n' + tr().map(x => '#EXTINF:' + Math.round(x.duration || -1) + ',' + one(x.artist) + ' - ' + one(x.title) + '\n' + x.url).join('\n') + '\n', 'audio/x-mpegurl'); });
    w.querySelector('.pd-lh').before(bar);
  };

  // ---------- your playlists on Home ----------
  const hp = g('homepg'), h1 = hp && hp.querySelector('h1');
  function homePl() {
    const A = window.sovrnPlApi; if (!hp || !A) return; let e = g('hsP'); if (!e) { const h = mk('h2', '', 'Your playlists'); e = mk('div', 'hs'); e.id = 'hsP'; hp.insertBefore(h, hp.querySelector('h2')); h.after(e); }
    const P = A.get(), sig = P.map(p => p.id + p.name + p.tracks.length + (p.photo || '').length + !!p.pin).join('|'); if (e.dataset.sig === sig) return; e.dataset.sig = sig; e.innerHTML = ''; e.previousElementSibling.style.display = e.style.display = P.length ? '' : 'none'; const r = mk('div', 'hrow'); e.appendChild(r);
    P.slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0)).slice(0, 30).forEach(p => { const d = mk('div', 'hc'), cv = mk('div', 'cv'), im = p.photo || (p.tracks[0] || {}).thumb; if (im) cv.style.backgroundImage = cssUrl(im); else cv.textContent = '♫'; d.append(cv, mk('div', 'nm', p.name), mk('div', 'sb', plural(p.tracks.length, 'song'))); d.onclick = ev => { ev.stopPropagation(); U.clickId('pls'); A.open(p); }; d.oncontextmenu = ev => ev.stopPropagation(); r.appendChild(d); });
  }
  /** Settings, Look, Home: sections that are switched off. */
  const hide = () => { const off = U.look().homeOff || []; ['hsP', 'hs0', 'hs1', 'hs3', 'hs4', 'hs5'].forEach(i => { const e = g(i); if (!e) return; const no = off.includes(i), h = e.previousElementSibling; e.classList.toggle('mhide', no); if (h && h.tagName === 'H2') h.classList.toggle('mhide', no); }); };
  window.__sovrnHome = () => { title(); hide(); };
  const home = () => { if (document.hidden || !hp || hp.style.display === 'none') return; homePl(); title(); hide(); }; setInterval(home, 2000); home(); { const b = document.querySelector('#mnav [data-for=home]'); if (b) b.addEventListener('click', () => setTimeout(home, 0)); }

  // ---------- the title of Home ----------
  function title() { if (!h1 || S().skin === 'classic') return; const w = U.look().hTitle, h = new Date().getHours(), t = w === 'hello' ? (h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') : w === 'clock' ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Your SOVRN'; h1.classList.toggle('mhide', w === 'none'); if (h1.textContent !== t) h1.textContent = t; }

  // ---------- sharper covers in Now playing ----------
  const hq = u => /googleusercontent\.com|ggpht\.com/.test(u) ? u.replace(/=w\d+-h\d+/, '=w720-h720') : /i\.ytimg\.com\/vi/.test(u) ? u.replace(/\/(default|mqdefault|hqdefault|sddefault)\.jpg.*$/, '/hq720.jpg') : /sndcdn\.com/.test(u) ? u.replace(/-(large|t\d+x\d+|original|badge|small)\.(jpg|png)/, '-t500x500.$2') : /mzstatic\.com/.test(u) ? u.replace(/\/\d+x\d+bb/, '/800x800bb') : /dzcdn\.net|deezer/.test(u) ? u.replace(/\/\d+x\d+-/, '/800x800-') : u;
  const big = U.np.querySelector('#np-art div'); function sharp() { const x = song(); if (!x || !x.thumb || !big || !U.np.classList.contains('open')) return; const u = hq(x.thumb); if (u === x.thumb || big.dataset.hq === u) return; big.dataset.hq = u; const im = new Image(); im.onload = () => { if (im.naturalWidth > 200 && song() === x && !big.classList.contains('trim')) { big.style.backgroundImage = cssUrl(u); big.classList.remove('yt'); } }; im.src = u; }
  U.onClass('np', sharp); St.onSong(() => { if (big) delete big.dataset.hq; setTimeout(sharp, 1500); });

  // ---------- skip the parts of YouTube videos that are not music ----------
  let seg = [], segU = ''; St.onSong(async x => {
    seg = []; segU = x ? x.url : ''; const id = x && ytId(x.url); if (!S().sponsor || !id || !window.crypto || !crypto.subtle) return;
    try { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 4), r = await fetch('https://sponsor.ajay.app/api/skipSegments/' + h + '?category=music_offtopic&category=sponsor&category=intro&category=outro'); if (!r.ok) return; const m = (await r.json()).find(v => v.videoID === id); if (m && segU === x.url) seg = m.segments.filter(s => s.actionType === 'skip').map(s => s.segment); } catch (e) {}
  });
  au.addEventListener('timeupdate', () => { if (!seg.length || !song() || song().url !== segU || au.seeking) return; const t = au.currentTime, s = seg.find(q => t >= q[0] && t < q[1] - .8); if (!s) return; seg = seg.filter(q => q !== s); const d = U.length(); if (d && s[1] > d - 2) return au.onended(); window.seek(s[1]); toast('Skipped ' + plural(Math.round(s[1] - t), 'second') + ' that is not music'); });

  // ---------- one copy of the library a day ----------
  setTimeout(() => { try { if (N.copyDaily && (rd('sovrnFav', []).length || rd('sovrnPl', []).length)) N.copyDaily(St.backup()); } catch (e) {} }, 9000);
  function copies() {
    let C = []; try { C = JSON.parse(N.copies()); } catch (e) {} const s = window.__sovrnCopies || (window.__sovrnCopies = sheet('cps')); s.body.innerHTML = '<h3 class="xs-t">Daily copies</h3>'; s.body.appendChild(mk('div', 'qs-i', C.length ? 'SOVRN keeps your library of the last ten days you used it. Loading one adds what is missing; nothing you have goes away.' : 'The first copy is made soon after you like a song or make a playlist.'));
    C.forEach(n => { const r = mk('div', 'cp'), b = mk('button', 'x-b', 'Load'); r.append(mk('span', '', new Date(n.slice(6, 16) + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })), b); b.onclick = () => { const t = N.copyRead(n); if (t) { s.close(); window.__sovrnRestore(t); } else toast('This copy cannot be read'); }; s.body.appendChild(r); }); s.open();
  }
  function clearHistory() { const was = localStorage.getItem('sovrnLog'); localStorage.setItem('sovrnLog', '[]'); toast('Listening history cleared', 'Undo', () => { if (was) localStorage.setItem('sovrnLog', was); }); }

  Object.assign(St, { addNext, addLast, radio, queue: openQueue, plural, pick, mix, dots, copies, clearHistory });
})();
