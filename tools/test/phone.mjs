// Accounts from one end to the other: the debug app on a test phone, the desktop app's real sync code and the stand-in server.
// Start tools/test/cloud.mjs first, put its address into the app (files/cloud), start the app and forward its page:
//   adb forward tcp:9444 localabstract:webview_devtools_remote_<pid>
// Then: node tools/test/phone.mjs <folder of the desktop app>
import { createRequire } from 'node:module';
import assert from 'node:assert';
const dir = process.argv[2], req = createRequire(import.meta.url), { create } = req(dir + '/src/account/cloud.js'), Y = req(dir + '/src/account/sync.js'), C = req(dir + '/src/desk/core.js');
const sleep = ms => new Promise(r => setTimeout(r, ms)), mail = 'e2e' + Date.now() + '@x.org', pw = 'password1';
let ws, id = 0; const wait = {}, errors = [];
async function connect() {
  for (let n = 0; n < 40; n++) try { const t = (await (await fetch('http://127.0.0.1:9444/json')).json()).find(x => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; }); break; } catch (e) { await sleep(250); }
  ws.onmessage = e => { const m = JSON.parse(e.data); if (wait[m.id]) { wait[m.id](m); delete wait[m.id]; } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description).join(' ')); }; await send('Runtime.enable');
}
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async js => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
const until = async (what, js, ms = 15000) => { const t = Date.now(); for (;;) { let v; try { v = await ev(js); } catch (e) {} if (v) return v; if (Date.now() - t > ms) throw new Error('waited too long for: ' + what); await sleep(200); } };
const step = t => console.log('ok  ' + t);

const song = (n, o) => ({ title: 'Song ' + n, artist: 'Artist', thumb: '', url: 'https://x.y/' + n, source: 'YouTube', ...o });
class Pc { // the desktop app without its window
  m = {}; base = null; constructor() { this.c = create({ cfg: { apiKey: 'test', projectId: 'demo-sovrn', emu: '127.0.0.1' }, load: () => null, keep: () => {}, fetch, name: 'Linux PC' }); }
  set(k, v) { this.m[Y.KEYS[k] || k] = JSON.stringify(v); } get(k) { return JSON.parse(this.m[Y.KEYS[k] || k] || 'null'); }
  async sync() { const r = await this.c.pull(0), get = k => this.m[k] ?? null, t = r.data ? Y.clean(Y.join(r.data), C) : null, mine = Y.collect(get, 'pcpcpc', C), m = t ? Y.merge(this.base, mine, t) : mine; Y.store(m, get, 'pcpcpc', C).forEach(([, k, v]) => { this.m[k] = v; }); const p = await this.c.push(Y.split(m)); assert(!p.conflict); this.base = m; return p; }
}

await connect(); await until('the login screen', `return !!document.querySelector('.acgate.on')`);
const type = (n, v) => ev(`const i = document.querySelector('.acgate [name=${n}]'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input'));`), press = t => ev(`[...document.querySelectorAll('.acgate button')].find(b => b.textContent === ${JSON.stringify(t)}).click();`), said = () => ev(`return document.querySelector('.acgate .acerr').textContent`);
await type('email', mail); await type('pw', 'short'); await press('Create account'); await until('a hint about the short password', `return document.querySelector('.acerr').textContent`); step('short password: "' + await said() + '"');
await type('pw', pw); await press('Create account'); await until('the mail page', `return /Check your email/.test(document.querySelector('.accard').textContent)`); step('sign-up asks for the mail');
await fetch('http://127.0.0.1:9099/test/verify?email=' + mail);
const pc = new Pc(); await pc.c.logIn(mail, pw);
pc.set('pl', [{ id: 'p1', name: 'From PC', photo: '', tracks: [song(1), song(2)] }]); pc.set('fav', [song(3)]); pc.set('log', [song(1, { ts: Date.now() - 1000 })]); pc.set('time', { '2026-12-24': 600 }); pc.set('keys', { pp: 'Ctrl+P' }); pc.set('eq', { g: [6, 5, 4, 3, 2, 1, 0, 0, 0, 0], p: 'Custom' }); pc.set('cfg', { lsz: '32px' }); pc.set('studio', { xf: 4, round: 120 }); await pc.sync();
await until('the music from the PC', `return !document.querySelector('.acgate.on') && localStorage.getItem('sovrnPl') && JSON.parse(localStorage.getItem('sovrnPl')).some(p => p.name === 'From PC') && window.SovrnAccount && SovrnAccount.on`, 25000); step('confirmed by itself, music from the PC is here');
const L = await ev(`return Object.fromEntries(Object.keys(localStorage).filter(k => /sovrn/.test(k)).map(k => [k, localStorage.getItem(k)]))`);
assert.equal(JSON.parse(L.sovrnFav)[0].title, 'Song 3'); assert.equal(JSON.parse(L.sovrnTime)['2026-12-24'], 600); assert.equal(JSON.parse(L.sovrnStudio).xf, 4); step('likes, listening time and sound settings too');
assert(!L.sovrnKeys && JSON.parse(L['pc.sovrnKeys']).pp === 'Ctrl+P'); assert(!/32px/.test(L.sovrnCfg || '')); assert(!/Custom/.test(L.sovrnEq || '')); step('shortcuts, equalizer and lyrics size of the PC wait aside');
await until('a finished sync', `return /Saved/.test((await SovrnAccount.sync(), 'Saved'))`);
await ev(`sovrnPlApi.mk('From phone', [${JSON.stringify(song(9))}]); const f = JSON.parse(localStorage.getItem('sovrnFav')); f.unshift(${JSON.stringify(song(8))}); localStorage.setItem('sovrnFav', JSON.stringify(f)); Studio.set('night', true); await SovrnAccount.sync();`);
await pc.sync(); assert.deepEqual(pc.get('pl').map(p => p.name).sort(), ['From PC', 'From phone']); assert.deepEqual(pc.get('fav').map(x => x.title), ['Song 8', 'Song 3']); assert.equal(pc.get('studio').night, true); step('changes on the phone reach the PC');
assert.equal(pc.get('keys').pp, 'Ctrl+P'); assert.equal(pc.get('eq').g[0], 6); assert.equal(pc.get('cfg').lsz, '32px'); step('the PC keeps its shortcuts, equalizer and lyrics size');
const P = pc.get('pl'); P.splice(P.findIndex(p => p.name === 'From phone'), 1); pc.set('pl', P); await pc.sync(); await ev(`await SovrnAccount.sync()`); assert.deepEqual(await ev(`return JSON.parse(localStorage.getItem('sovrnPl')).map(p => p.name)`), ['From PC']); step('a playlist deleted on the PC goes away here');
await ev(`Studio.show(true); __sovrnShowTab('acct');`); assert.match(await ev(`return document.getElementById('look').textContent`), new RegExp(mail)); step('Settings, Account shows the address');
console.log(errors.length ? 'page errors:\n' + [...new Set(errors)].join('\n') : 'no page errors'); process.exit(errors.length ? 1 : 0);
