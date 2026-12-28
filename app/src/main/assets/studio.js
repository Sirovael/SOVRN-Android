// The phone's half of SOVRN Studio: the settings the phone shares with the desktop app (corners, shapes, sound), and the
// small toolbox (window.Studio) that the shared files in desk/ expect. What each setting may hold is in desk/core.js.
// Settings that only make sense on a computer stay in the same object untouched, so an account keeps them for the PC.
(function () {
  const C = window.SovrnCore, KEY = 'sovrnStudio', root = document.documentElement, $id = i => document.getElementById(i);
  const mk = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const song = () => (typeof list !== 'undefined' && list && list[idx]) || null;
  const cssUrl = u => u && !/["\\\n]/.test(u) ? 'url("' + u + '")' : 'none';
  let S = C.clean(C.upgrade(rd(KEY, null))); const subs = [], songSubs = [], pages = {};

  // ---------- settings ----------
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  function apply(ks) { paint(); subs.forEach(f => { try { f(S, ks); } catch (e) { console.error(e); } }); }
  function set(k, v) { const n = C.clean1(C.BY[k], v); if (C.same(n, S[k])) return; if (k === 'skin') return setMany(C.reskin(S, n)); S[k] = n; save(); apply(new Set([k])); }
  function setMany(o) { const ks = Object.keys(o).filter(k => C.BY[k]); ks.forEach(k => { S[k] = C.clean1(C.BY[k], o[k]); }); save(); apply(new Set(ks)); draw(); }

  /** The shared settings as variables for serp.css. -1 means "same as the curve". */
  function paint() {
    root.classList.toggle('serp', S.skin !== 'classic'); if (window._vz) Object.assign(window._vz, { off: S.skin !== 'classic', cols: 150, rows: 47 }); // half the dots of the desktop, which are finer than a phone can show
    const v = { '--rk': S.round / 100, '--cs': S.cs, '--Rw': S.rSw + 'px', '--po': S.pOp + '%', '--icw': S.icW, '--edge': S.edge + 'px', '--shade': S.shade / 100, '--lk': 100 / S.loadV, '--lz': S.loadSz / 100,
      '--dt': S.dSpin ? 2500 / S.dSpin + 's' : '1s', '--edc': S.edgeCol === 'ac' ? 'rgb(var(--ac))' : S.edgeCol === 'fg' ? 'rgb(var(--fg))' : 'rgba(var(--fg),.12)' };
    for (const [n, k] of [['--Rp', 'rPan'], ['--Rb', 'rBtn'], ['--Rc', 'rArt'], ['--Rm', 'rMen']]) v[n] = S[k] < 0 ? '' : S[k] + 'px'; v['--bo'] = S.bOp < 0 ? '' : S.bOp + '%';
    for (const k in v) if (v[k] === '') root.style.removeProperty(k); else root.style.setProperty(k, v[k]);
    root.classList.toggle('nohole', !S.dHole); root.classList.toggle('nospin', !S.dSpin); root.classList.toggle('noturn', !S.shTurn); root.dataset.load = S.load;
  }

  // ---------- toolbox ----------
  const acNow = () => (getComputedStyle(root).getPropertyValue('--ac') || '135,214,188').split(',').map(v => parseInt(v));
  const isOpen = () => { const s = $id('sov'); return !!s && s.classList.contains('open'); };
  const show = on => { if (on !== isOpen()) { const b = document.querySelector('#mnav [data-for=gear]'); if (b) b.click(); } };
  const draw = () => { if (window.__sovrnTab) window.__sovrnTab(); };
  const toast = (m, act, f) => { if (window.__sovrnToast) window.__sovrnToast(m, act ? 6000 : 0, act, f); };
  const cover = (x, c) => { const i = mk('div', 'im' + (c ? ' ' + c : '')); if (x.thumb) i.style.backgroundImage = cssUrl(x.thumb); else i.textContent = '♫'; return i; };
  const long = s => { const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? h + ' h ' + m + ' min' : Math.max(1, m) + ' min'; };
  function ask(title, val, ok, go2) {
    window.sovrnPlApi.dlg(title, (b, cl) => {
      b.innerHTML = '<input class="pl2-in" maxlength="40"><div class="pl2-ft"><button class="pl2-b" data-x>Cancel</button><button class="pl2-b pri" data-ok></button></div>';
      const i = b.querySelector('input'), k = b.querySelector('[data-ok]'), f = () => { const v = i.value.trim(); if (!v) return i.focus(); cl(); go2(v); };
      k.textContent = ok; i.value = val; k.onclick = f; b.querySelector('[data-x]').onclick = cl; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') f(); if (e.key === 'Escape') cl(); };
    });
  }
  /** Everything SOVRN keeps on this phone, for the copy that is made before another person's account is loaded. */
  const backup = () => { const d = {}; Object.keys(localStorage).filter(k => /^sovrn/.test(k) && !['sovrnSerpCss', 'sovrnIntro', 'sovrnDev', 'sovrnAcct', 'sovrnAcctLater', 'sovrnTimeOthers'].includes(k)).forEach(k => { d[k] = localStorage.getItem(k); }); return JSON.stringify({ app: 'SOVRN', format: 1, version: 'phone', date: new Date().toISOString(), data: d }); };

  const play0 = window.play; window.play = function () { const r = play0.apply(this, arguments); songSubs.forEach(f => { try { f(song()); } catch (e) { console.error(e); } }); return r; };
  const still = () => root.classList.toggle('stpaused', au.paused); au.addEventListener('play', still); au.addEventListener('pause', still); still();

  // ---------- seconds listened per day, for Your stats ----------
  let secs = 0; const keep = () => { if (!secs) return; const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), t = rd('sovrnTime', {}); t[k] = (t[k] || 0) + secs; secs = 0; localStorage.setItem('sovrnTime', JSON.stringify(t)); };
  setInterval(() => { if (!au.paused && !au.seeking && au.readyState > 2) secs++; if (secs >= 20) keep(); }, 1000); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

  window.Studio = { get S() { return S; }, C, mk, song, cssUrl, set, setMany, on: f => subs.push(f), onSong: f => songSubs.push(f), page: (id, f) => { pages[id] = f; }, pages, show, isOpen, draw, toast, ask, cover, long, backup, picking: () => false, acNow, stopAfter: false };
  paint();
  // the wallpaper may have changed while SOVRN was in the background
  document.addEventListener('visibilitychange', () => { if (document.hidden || !window.__sovrnColours) return; const was = JSON.stringify(window.__sovrnPal); if (JSON.stringify(window.__sovrnColours()) !== was && window.Serp) { window.Serp.palette(); if (window.__sovrnRepaint) window.__sovrnRepaint(); } });
})();
