// A small stand-in for the account server (Firebase), only for tests. Keeps everything in memory.
// Same addresses as the Firebase emulator: accounts on port 9099, libraries on port 8088.
// It checks what firestore.rules of the desktop app checks: own library only, confirmed email, known fields and part names.
// Extra for tests: GET 127.0.0.1:9099/test/verify?email=... opens "the link in the mail", GET /test/state shows what is stored.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
const people = new Map(), docs = new Map(), ids = new Map(), refresh = new Map(); let mails = 0, tick = 0;
const body = q => new Promise(r => { const L = []; q.on('data', d => L.push(d)); q.on('end', () => { try { r(JSON.parse(Buffer.concat(L).toString() || '{}')); } catch { r({}); } }); });
const send = (s, code, j) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(j)); }, bad = (s, m, code = 400, status) => send(s, code, { error: { code, message: m, status } });
const login = p => { const idToken = randomUUID(), refreshToken = 'r-' + p.uid; ids.set(idToken, { uid: p.uid, ok: p.ok }); refresh.set(refreshToken, p); return { localId: p.uid, email: p.email, idToken, refreshToken, expiresIn: '3600' }; };
const who = t => { const i = ids.get(t); return i && [...people.values()].find(p => p.uid === i.uid); };
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), b = await body(q), what = u.pathname.split('accounts:')[1];
  if (u.pathname === '/test/verify') { const p = people.get(u.searchParams.get('email')); if (p) p.ok = true; return send(s, 200, { ok: !!p }); }
  if (u.pathname === '/test/state') return send(s, 200, { people: people.size, docs: [...docs.keys()], mails, head: [...docs].filter(([k]) => !k.includes('/parts/')).map(([, d]) => ({ rev: d.fields.rev.integerValue, device: d.fields.device.stringValue })) });
  if (u.pathname.endsWith('/v1/token')) { const p = refresh.get(b.refresh_token); if (!p || !people.has(p.email)) return bad(s, 'INVALID_REFRESH_TOKEN'); const j = login(p); return send(s, 200, { id_token: j.idToken, refresh_token: j.refreshToken, expires_in: '3600' }); }
  if (what === 'signUp') { if (people.has(b.email)) return bad(s, 'EMAIL_EXISTS'); const p = { uid: 'u' + randomUUID().slice(0, 8), email: b.email, pw: b.password, ok: false }; people.set(b.email, p); return send(s, 200, login(p)); }
  if (what === 'signInWithPassword') { const p = people.get(b.email); return p && p.pw === b.password ? send(s, 200, login(p)) : bad(s, 'INVALID_LOGIN_CREDENTIALS'); }
  if (what === 'lookup') { const p = who(b.idToken); return p ? send(s, 200, { users: [{ email: p.email, emailVerified: p.ok }] }) : bad(s, 'INVALID_ID_TOKEN'); }
  if (what === 'sendOobCode') { if (b.requestType === 'PASSWORD_RESET' && !people.has(b.email)) return bad(s, 'EMAIL_NOT_FOUND'); mails++; return send(s, 200, {}); }
  if (what === 'delete') { const p = who(b.idToken); if (!p) return bad(s, 'INVALID_ID_TOKEN'); people.delete(p.email); return send(s, 200, {}); }
  bad(s, 'NOT_FOUND', 404);
}).listen(9099);
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), b = await body(q), me = ids.get((q.headers.authorization || '').slice(7)), path = decodeURIComponent(u.pathname).replace(/^\/v1\//, ''), no = () => bad(s, 'Missing or insufficient permissions.', 403, 'PERMISSION_DENIED');
  const mine = n => { const m = /\/documents\/users\/([^/]+)(?:\/parts\/(.+))?$/.exec(n); return me && me.ok && m && m[1] === me.uid && (!m[2] || /^(lib|log|set)_[0-7]$/.test(m[2])); }, only = (f, L) => Object.keys(f).every(k => L.includes(k));
  if (path.endsWith(':batchGet')) { if (!b.documents.every(mine)) return no(); return send(s, 200, b.documents.map(n => docs.has(n) ? { found: docs.get(n) } : { missing: n })); }
  if (path.endsWith(':commit')) {
    for (const w of b.writes) { const n = w.delete || w.update.name; if (!mine(n)) return no(); if (w.update && !only(w.update.fields, n.includes('/parts/') ? ['b'] : ['v', 'rev', 'at', 'device', 'parts'])) return no(); }
    for (const w of b.writes) { const c = w.currentDocument, d = w.update && docs.get(w.update.name); if (c && c.updateTime && (!d || d.updateTime !== c.updateTime)) return bad(s, 'the stored version does not match', 400, 'FAILED_PRECONDITION'); if (c && c.exists === false && d) return bad(s, 'Document already exists', 409, 'ALREADY_EXISTS'); }
    const updateTime = new Date(Date.now() + ++tick).toISOString(); for (const w of b.writes) if (w.delete) docs.delete(w.delete); else docs.set(w.update.name, { ...w.update, updateTime }); return send(s, 200, { writeResults: b.writes.map(() => ({ updateTime })) });
  }
  if (!mine(path)) return no(); docs.has(path) ? send(s, 200, docs.get(path)) : bad(s, 'Document not found.', 404, 'NOT_FOUND');
}).listen(8088, () => console.log('ready'));
