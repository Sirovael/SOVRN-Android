// SOVRN Android bridge: stands in for Electron's ipcRenderer and the Node modules
// the desktop UI uses. Network calls to other sites go through the native side
// (Native.http) so CORS does not apply, the same as in the Electron main process.
(function () {
  var N = window.Native || null;
  window.process = { platform: 'android', env: {}, versions: {} };

  // The design in use is known before anything is drawn (studio.js keeps it up to date later).
  try { if (JSON.parse(localStorage.getItem('sovrnStudio') || '{}').skin !== 'classic') document.documentElement.classList.add('serp'); } catch (e) {}

  // Colours Android made from the wallpaper (Android 12 and newer), in the form desk/serp.js reads the desktop's colours.
  function mix(a, b, k) { var h = function (c, i) { return parseInt(c.substr(1 + i * 2, 2), 16); }, o = '#'; for (var i = 0; i < 3; i++) o += ('0' + Math.round(h(a, i) + (h(b, i) - h(a, i)) * k).toString(16)).slice(-2); return o; }
  window.__sovrnColours = function () {
    var c = null; try { c = JSON.parse(N && N.palette ? N.palette() : 'null'); } catch (e) {}
    window.__sovrnPal = c && c.a ? { primary: c.a, secondary: c.b, tertiary: c.c, onSurface: c.n1, onSurfaceVariant: c.v2, outline: c.v4,
      surface: c.n9, surfaceContainerLowest: mix(c.n9, '#000000', .35), surfaceContainer: mix(c.n9, c.n8, .3), surfaceContainerHigh: mix(c.n9, c.n8, .7), surfaceContainerHighest: mix(c.n9, c.n8, 1.15) } : null;
    if (window.__sovrnOwnPal) window.__sovrnPal = window.__sovrnOwnPal; // a colour set picked in Settings, Look
    return window.__sovrnPal;
  };
  window.__sovrnColours();

  // The page has some 25 quick timers that only refresh what is on screen. A page that plays music is not
  // slowed down by the browser when the screen is off, so skip them while SOVRN cannot be seen (saves battery).
  var si = window.setInterval.bind(window);
  window.setInterval = function (f, ms) {
    if (typeof f !== 'function' || !(ms < 1000)) return si.apply(null, arguments);
    var a = [].slice.call(arguments, 2);
    return si(function () { if (!document.hidden) f.apply(null, a); }, ms);
  };

  // ---- fetch through Kotlin ----
  var pend = {}, nid = 1;
  window.__nat = function (id, st, b64, ct) {
    var p = pend[id]; delete pend[id]; if (!p) return;
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var txt = null;
    var text = function () { if (txt === null) txt = new TextDecoder().decode(u); return txt; };
    if (st === 0) return p.rej(new TypeError('Network request failed'));
    p.res({
      ok: st >= 200 && st < 300, status: st,
      headers: { get: function (k) { return /content-type/i.test(k) ? (ct || '') : null; } },
      text: function () { return Promise.resolve(text()); },
      json: function () { return new Promise(function (ok) { ok(JSON.parse(text())); }); },
      arrayBuffer: function () { return Promise.resolve(u.buffer); }
    });
  };
  var of = window.fetch.bind(window);
  window.fetch = function (url, o) {
    o = o || {}; url = String(url && url.url || url);
    if (!N || !/^https?:/.test(url) || /\/\/127\.0\.0\.1/.test(url)) return of(url, o);
    return new Promise(function (res, rej) {
      var id = nid++; pend[id] = { res: res, rej: rej };
      var t = setTimeout(function () { if (pend[id]) { delete pend[id]; rej(new Error('timeout')); } }, 25000);
      if (o.signal) o.signal.addEventListener && o.signal.addEventListener('abort', function () { clearTimeout(t); if (pend[id]) { delete pend[id]; rej(new DOMException('aborted', 'AbortError')); } });
      var h = o.headers || {};
      if (typeof h.forEach === 'function' && !Array.isArray(h)) { var x = {}; h.forEach(function (v, k) { x[k] = v; }); h = x; }
      N.http(id, o.method || 'GET', url, JSON.stringify(h), typeof o.body === 'string' ? o.body : '');
    });
  };

  var UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
  var LOCAL = 'http://127.0.0.1:47822';
  function findAll(o, key, out) {
    out = out || []; if (!o || typeof o !== 'object') return out;
    if (o[key]) out.push(o[key]);
    for (var k in o) findAll(o[k], key, out);
    return out;
  }
  function dur(s) { var m = String(s || '').match(/^(?:(\d+):)?(\d+):(\d+)$/); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : 0; }
  async function getJson(url, h) { var r = await fetch(url, { headers: Object.assign({ 'User-Agent': UA }, h || {}) }); return r.json(); }

  // ---- search (same sources as desktop search.js; yt-dlp parts done with web APIs) ----
  var SOURCES = ['All', 'YouTube', 'YouTube Music', 'SoundCloud', 'Deezer', 'Apple Music', 'Audius'];
  async function ytm(query, limit) {
    limit = limit || 15;
    var r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0', Origin: 'https://music.youtube.com' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241111.01.00', hl: 'en' } }, query: query, params: 'EgWKAQIIAWoKEAkQBRADEAoQEA==' })
    });
    return ytmItems(await r.json(), limit);
  }
  function ytmItems(j, limit) {
    var items = findAll(j, 'musicResponsiveListItemRenderer'), out = [];
    var pt = function (x) { return (((((x || {}).navigationEndpoint || {}).browseEndpoint || {}).browseEndpointContextSupportedConfigs || {}).browseEndpointContextMusicConfig || {}).pageType; };
    for (var it of items) {
      var cols = it.flexColumns || [];
      var runs = function (c) { return ((((cols[c] || {}).musicResponsiveListItemFlexColumnRenderer || {}).text) || {}).runs || []; };
      var t = runs(0)[0];
      var id = (it.playlistItemData || {}).videoId || (((t || {}).navigationEndpoint || {}).watchEndpoint || {}).videoId;
      if (!id) continue;
      var artists = runs(1).filter(function (x) { return pt(x) === 'MUSIC_PAGE_TYPE_ARTIST'; }).map(function (x) { return x.text; });
      var th = ((((it.thumbnail || {}).musicThumbnailRenderer || {}).thumbnail) || {}).thumbnails || [];
      out.push({ title: t.text, artist: (artists.length ? artists : [(runs(1)[0] || {}).text || '']).join(', '),
        url: 'https://www.youtube.com/watch?v=' + id, source: 'YouTube Music', thumb: th.length ? th[th.length - 1].url : '',
        album: (runs(1).find(function (x) { return pt(x) === 'MUSIC_PAGE_TYPE_ALBUM'; }) || {}).text || '',
        duration: dur((runs(1).slice(-1)[0] || {}).text) });
      if (out.length >= limit) break;
    }
    return out;
  }
  async function youtube(query) {
    var r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0', Origin: 'https://www.youtube.com' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20241126.01.00', hl: 'en' } }, query: query, params: 'EgIQAQ%3D%3D' })
    });
    return findAll(await r.json(), 'videoRenderer').filter(function (v) { return v.videoId; }).slice(0, 15).map(function (v) {
      var by = ((v.ownerText || v.longBylineText || {}).runs || [{}])[0].text || '';
      return { title: ((v.title || {}).runs || [{}])[0].text || '', artist: by, url: 'https://www.youtube.com/watch?v=' + v.videoId,
        source: 'YouTube', duration: dur((v.lengthText || {}).simpleText), thumb: 'https://i.ytimg.com/vi/' + v.videoId + '/hqdefault.jpg' };
    });
  }
  async function resolved(raw, source) {
    var urls = await Promise.all(raw.map(function (r) { return ytm(r.artist + ' ' + r.title, 1).then(function (x) { return (x[0] || {}).url || ''; }).catch(function () { return ''; }); }));
    return raw.map(function (r, i) { return Object.assign({}, r, { url: urls[i], source: source }); }).filter(function (r) { return r.url; });
  }
  async function searchOne(query, source, most) { // Deezer and Apple Music need one more search per song, so `most` keeps them short
    var q = encodeURIComponent(query);
    if (source === 'YouTube') return youtube(query);
    if (source === 'YouTube Music') return ytm(query);
    if (source === 'SoundCloud') return (await of(LOCAL + '/sc?q=' + q)).json();
    if (source === 'Deezer') {
      var d = (await getJson('https://api.deezer.com/search?q=' + q + '&limit=15')).data || [];
      return resolved(d.slice(0, most || 15).map(function (x) { return { title: x.title, artist: x.artist.name, thumb: x.album.cover_medium || '', album: x.album.title || '', albumId: x.album.id || 0, duration: x.duration || 0 }; }), source);
    }
    if (source === 'Apple Music') {
      var a = (await getJson('https://itunes.apple.com/search?term=' + q + '&entity=song&limit=15')).results || [];
      return resolved(a.slice(0, most || 15).map(function (x) { return { title: x.trackName || '', artist: x.artistName || '', thumb: (x.artworkUrl100 || '').replace('100x100', '300x300'), album: x.collectionName || '', albumId: x.collectionId || 0, year: (x.releaseDate || '').slice(0, 4), duration: Math.round((x.trackTimeMillis || 0) / 1000) }; }), source);
    }
    if (source === 'Audius') {
      var u = (await getJson('https://api.audius.co/v1/tracks/search?query=' + q + '&app_name=sovrn')).data || [];
      return u.slice(0, 15).map(function (x) { return { title: x.title, artist: x.user.name, url: 'https://api.audius.co/v1/tracks/' + x.id + '/stream?app_name=sovrn',
        source: source, thumb: (x.artwork || {})['480x480'] || '', duration: x.duration || 0, year: (x.release_date || '').slice(0, 4), genre: x.genre || '' }; });
    }
    return [];
  }
  // All sources at once. The slow ones get two more seconds after the first answer, then the list is shown without them.
  async function search(query, source) {
    if (source !== 'All') return searchOne(query, source);
    var names = SOURCES.slice(1), lists = names.map(function () { return []; }), left = names.length, t = 0;
    await new Promise(function (done) {
      names.forEach(function (n, i) {
        searchOne(query, n, 8).catch(function () { return []; }).then(function (r) { lists[i] = r || []; left--; if (!left) { clearTimeout(t); done(); } else if (!t && lists[i].length) t = setTimeout(done, 2000); });
      });
    });
    var out = [], seen = new Set();
    for (var k = 0; k < 15; k++) for (var l of lists) if (k < l.length) {
      var key = (l[k].title + '|' + l[k].artist).toLowerCase();
      if (!seen.has(key)) { seen.add(key); out.push(l[k]); }
    }
    out.part = left > 0;
    return out;
  }
  var scache = new Map();

  // ---- accounts: the login and all calls to the account server stay on the Kotlin side (Account.kt) ----
  var aw = {}, an = 1;
  window.__acct = function (id, text) { var f = aw[id]; delete aw[id]; if (f) f(text); };
  function acct(what, args) {
    if (!N || !N.acct) return Promise.resolve(what === 'state' ? { v: { on: false, email: '', uid: '', ok: false } } : { err: 'OFFLINE' });
    if (what === 'push') { var p = {}; Object.keys(args[0]).forEach(function (k) { p[k] = JSON.stringify(args[0][k]); }); args = [p]; } // as text, so both apps get the same fingerprint for the same data
    return new Promise(function (ok) { var id = an++; aw[id] = ok; N.acct(id, what, JSON.stringify(args)); }).then(function (t) {
      var r = JSON.parse(t); if (what === 'pull' && r.v && r.v.data) Object.keys(r.v.data).forEach(function (k) { r.v.data[k] = JSON.parse(r.v.data[k]); });
      if (what === 'base' && typeof r.v === 'string') try { r.v = JSON.parse(r.v); } catch (e) { r.v = null; }
      return r;
    });
  }
  function warm(urls) { (urls || []).slice(0, 10).forEach(function (u) { if (u) of(LOCAL + '/i?u=' + encodeURIComponent(u)).catch(function () {}); }); }

  // ---- lyrics (port of desktop main.js) ----
  var lyrClean = function (s) { return (s || '').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '').replace(/\s+(ft\.?|feat\.?|featuring)\s.*$/i, '').replace(/\s*-\s*topic$/i, '').trim(); };
  var lyrGet = async function (u, o) { o = o || {}; var r = await fetch(u, Object.assign({}, o, { headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, o.headers || {}) })); if (!r.ok) throw 0; return r; };
  var isLrc = function (s) { return /\[\d+:\d+/.test(s || ''); };
  var b64utf8 = function (b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new TextDecoder().decode(u); };
  async function lyrLrclibGet(a, t) { var j = await (await lyrGet('https://lrclib.net/api/get?artist_name=' + encodeURIComponent(a) + '&track_name=' + encodeURIComponent(t))).json(); if (j.syncedLyrics) return { synced: j.syncedLyrics }; if (j.plainLyrics) return { plain: j.plainLyrics }; throw 0; }
  async function lyrNetease(a, t) { var h = { headers: { Referer: 'https://music.163.com' } }; var s = await (await lyrGet('https://music.163.com/api/search/get?type=1&limit=5&s=' + encodeURIComponent(a + ' ' + t), h)).json(); var id = s && s.result && s.result.songs && s.result.songs[0] && s.result.songs[0].id; if (!id) throw 0; var l = await (await lyrGet('https://music.163.com/api/song/lyric?lv=1&kv=1&tv=-1&id=' + id, h)).json(); var x = l && l.lrc && l.lrc.lyric; if (!x) throw 0; return isLrc(x) ? { synced: x } : { plain: x }; }
  async function lyrKugou(a, t) { var s = await (await lyrGet('https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=' + encodeURIComponent(a + ' - ' + t))).json(); var c = s && s.candidates && s.candidates[0]; if (!c) throw 0; var d = await (await lyrGet('https://lyrics.kugou.com/download?ver=1&client=pc&fmt=lrc&charset=utf8&id=' + c.id + '&accesskey=' + c.accesskey)).json(); if (!d.content) throw 0; var x = b64utf8(d.content); return isLrc(x) ? { synced: x } : { plain: x }; }
  async function lyrOvh(a, t) { var j = await (await lyrGet('https://api.lyrics.ovh/v1/' + encodeURIComponent(a) + '/' + encodeURIComponent(t))).json(); if (!j.lyrics) throw 0; return { plain: j.lyrics }; }
  async function lyrLrclibSearch(a, t) { var r = await (await lyrGet('https://lrclib.net/api/search?q=' + encodeURIComponent(a + ' ' + t))).json(); var x = (r || []).find(function (e) { return e.syncedLyrics; }) || (r || [])[0]; if (x && x.syncedLyrics) return { synced: x.syncedLyrics }; if (x && x.plainLyrics) return { plain: x.plainLyrics.replace(/[<>]/g, '') }; throw 0; }
  async function lyrFind(q) {
    var a = lyrClean(q.artist), t = lyrClean(q.title);
    var res = await Promise.allSettled([lyrLrclibGet, lyrNetease, lyrKugou, lyrOvh].map(function (f) { return f(a, t); }));
    var ok = res.filter(function (r) { return r.status === 'fulfilled'; }).map(function (r) { return r.value; });
    var s = ok.find(function (o) { return o.synced; }); if (s) return s;
    var p = ok.find(function (o) { return o.plain; }); return p ? { plain: p.plain.replace(/[<>]/g, '') } : null;
  }
  async function lyrics(q) {
    var r = null; try { r = await lyrFind(q); } catch (x) {} if (r && r.synced) return r;
    try {
      var oa = lyrClean(q.artist), ot = lyrClean(q.title);
      var res = await search((ot + ' ' + oa).trim(), 'YouTube Music');
      for (var x of (res || []).slice(0, 2)) {
        if (!x || !x.title) continue;
        var na = lyrClean(x.artist || ''), nt = lyrClean(x.title);
        if (na.toLowerCase() === oa.toLowerCase() && nt.toLowerCase() === ot.toLowerCase()) continue;
        var s = await lyrLrclibSearch(na, nt).catch(function () { return null; }); if (s && s.synced) return s;
        var f = await lyrFind({ artist: na, title: nt }).catch(function () { return null; }); if (f && f.synced) return f;
        if (!r) r = s || f;
      }
    } catch (x) {}
    return r;
  }

  // ---- radio, artist pictures, playlist import ----
  async function radio(id) {
    if (!/^[\w-]{11}$/.test(id || '')) return [];
    var r = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://music.youtube.com', 'user-agent': 'Mozilla/5.0' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241127.01.00', hl: 'en' } }, videoId: id, playlistId: 'RDAMVM' + id, isAudioOnly: true }) });
    var out = [], seen = new Set();
    findAll(await r.json(), 'playlistPanelVideoRenderer').forEach(function (p) {
      if (!p.videoId) return;
      var th = (p.thumbnail && p.thumbnail.thumbnails) || [], by = (p.longBylineText || p.shortBylineText || {}).runs || [];
      var u = 'https://www.youtube.com/watch?v=' + p.videoId; if (seen.has(u)) return; seen.add(u);
      out.push({ title: (((p.title || {}).runs || [{}])[0] || {}).text || '', artist: (by[0] || {}).text || '', album: '', thumb: th.length ? th[th.length - 1].url : '',
        url: u, source: 'YouTube Music', duration: dur(((((p.lengthText || {}).runs || [{}])[0]) || {}).text) });
    });
    return out;
  }
  async function artistImg(name) {
    var r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://music.youtube.com' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241127.01.00', hl: 'en' } }, query: String(name), params: 'EgWKAQIgAWoKEAkQChAFEAMQBA==' }) });
    var u = '';
    findAll(await r.json(), 'musicResponsiveListItemRenderer').some(function (li) {
      if (!JSON.stringify(li.navigationEndpoint || {}).includes('MUSIC_PAGE_TYPE_ARTIST')) return false;
      var t = li.thumbnail && li.thumbnail.musicThumbnailRenderer && li.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
      if (t && t.length) { u = t[t.length - 1].url; return true; } return false;
    });
    return u ? u.replace(/=w\d+-h\d+[^"]*$/, '=w512-h512-l90-rj') : '';
  }
  async function importPl(link) {
    try {
      link = String(link || '').trim();
      if (/spotify\.com\/playlist\//.test(link)) {
        var id = (link.match(/playlist\/([A-Za-z0-9]+)/) || [])[1];
        var html = await (await fetch('https://open.spotify.com/embed/playlist/' + id, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
        var ent = JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]).props.pageProps.state.data.entity;
        var src = (ent.trackList || []).slice(0, 100), tracks = [];
        for (var i = 0; i < src.length; i += 5) {
          var part = await Promise.all(src.slice(i, i + 5).map(function (t) { return ytm((t.title || '') + ' ' + (t.subtitle || ''), 1).then(function (r) { return r && r[0]; }).catch(function () { return null; }); }));
          part.forEach(function (r) { if (r && r.url) tracks.push({ title: r.title, artist: r.artist, thumb: r.thumb, url: r.url, source: r.source }); });
        }
        return { ok: true, name: ent.name || 'Spotify playlist', total: src.length, tracks: tracks };
      }
      var lid = (link.match(/[?&]list=([\w-]+)/) || [])[1];
      if (/youtube\.com|youtu\.be/.test(link) && lid) {
        var br = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0', Origin: 'https://music.youtube.com' },
          body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241111.01.00', hl: 'en' } }, browseId: 'VL' + lid }) });
        var data = await br.json();
        var vids = ytmItems(data, 500).map(function (x) { return { title: x.title, artist: x.artist, thumb: x.thumb, url: x.url, source: 'YouTube' }; });
        if (!vids.length) return { ok: false, error: 'Could not read that playlist (is it public?)' };
        var hdr = findAll(data, 'musicResponsiveHeaderRenderer')[0] || findAll(data, 'musicDetailHeaderRenderer')[0] || {};
        var name = (((hdr.title || {}).runs || [{}])[0] || {}).text || 'YouTube playlist';
        return { ok: true, name: name, total: vids.length, tracks: vids };
      }
      return { ok: false, error: 'Use a Spotify or YouTube playlist link' };
    } catch (er) { return { ok: false, error: String(er && er.message || er).slice(0, 120) }; }
  }

  var REPO = 'Sirovael/SOVRN-Android', upd = '';
  var ver = function () { try { return N ? N.version() : '0.0.0'; } catch (e) { return '0.0.0'; } };
  var listeners = {};
  var ipc = {
    on: function (ch, f) { (listeners[ch] = listeners[ch] || []).push(f); },
    send: function () {}, removeAllListeners: function (ch) { delete listeners[ch]; },
    invoke: function (ch, a, b) {
      var P = function (v) { return Promise.resolve(v); };
      if (/^acct-/.test(ch)) return acct(ch.slice(5), [].slice.call(arguments, 1));
      switch (ch) {
        case 'search': {
          var k = b + '|' + a, c = scache.get(k);
          if (c && Date.now() - c.at < 6e5) return P(c.r);
          return search(a, b).catch(function () { return []; }).then(function (r) { if (r && r.length) { if (!r.part) scache.set(k, { at: Date.now(), r: r }); warm(r.slice(0, 5).map(function (x) { return x.url; })); } return r; });
        }
        case 'lyrics': return lyrics(a || {}).catch(function () { return null; });
        case 'radio': return radio(a).catch(function () { return []; });
        case 'artist-img': return artistImg(a).catch(function () { return ''; });
        case 'import-pl': return importPl(a);
        case 'warm': warm(Array.isArray(a) ? a : [a]); return P(1);
        case 'cache-stats': return P({ n: N && N.links ? N.links() : 0 });
        case 'cache-clear': if (N && N.forget) N.forget(); return P(1);
        case 'theme': return P(null);
        case 'backup-person': return P(!!(N && N.backupPerson && N.backupPerson(String(a))));
        case 'win-reload': setTimeout(function () { location.reload(); }, 0); return P(1);
        case 'yt-rec': return P({ ok: false, error: 'YouTube recommendations need a desktop browser login, so they are not available on Android yet.' });
        case 'upd-check': return getJson('https://api.github.com/repos/' + REPO + '/releases/latest', { Accept: 'application/vnd.github+json' })
          .then(function (j) {
            var apk = (j.assets || []).find(function (x) { return /\.apk$/i.test(x.name || ''); });
            upd = apk ? apk.browser_download_url : '';
            return { cur: ver(), tag: String(j.tag_name || '').replace(/^v/, ''), url: j.html_url || 'https://github.com/' + REPO + '/releases', notes: String(j.body || '').slice(0, 6000) };
          })
          .catch(function (e) { return { cur: ver(), err: String(e) }; });
        case 'upd-install': {
          if (!N || !N.update) return P({ err: 'manual' });
          var go = function () { if (!upd) return { err: 'manual' }; N.update(upd); return { ok: true }; };
          return upd ? P(go()) : ipc.invoke('upd-check').then(go);
        }
        case 'upd-open': if (/^https:\/\/github\.com\//.test(a || '') && N) N.open(String(a).replace('Sirovael/SOVRN/', REPO + '/')); return P(1);
      }
      return P(null);
    }
  };
  window.__sovrnEmit = function (ch) { var a = [].slice.call(arguments, 1); (listeners[ch] || []).forEach(function (f) { try { f.apply(null, [{}].concat(a)); } catch (e) {} }); };

  var nofs = function () { throw new Error('not on Android'); };
  var mods = {
    electron: { ipcRenderer: ipc, shell: { openExternal: function (u) { if (N && /^https?:/.test(u)) N.open(String(u)); } } },
    './search.js': { search: search, SOURCES: SOURCES },
    get './desk/core.js'() { return window.SovrnCore; }, get './desk/shapes.js'() { return window.SovrnShapes; },
    // the design's style sheets are linked in the page here, so the shared code gets an empty text for them
    fs: { readFileSync: function (p) { if (/desk\/(serp|shapes)\.css$/.test(p)) return ''; return nofs(); }, writeFileSync: nofs, existsSync: function () { return false; }, watch: nofs, statSync: nofs },
    os: { homedir: function () { return '/'; }, platform: function () { return 'android'; } },
    path: { join: function () { return [].slice.call(arguments).join('/'); }, dirname: function (p) { return String(p).replace(/\/[^/]*$/, ''); }, basename: function (p) { return String(p).replace(/.*\//, ''); } }
  };
  window.__dirname = '';
  window.require = function (n) { if (mods[n]) return mods[n]; throw new Error('module ' + n + ' not available'); };
})();
