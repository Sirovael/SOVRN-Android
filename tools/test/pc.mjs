// Plays the desktop app in tests, with its real account code (src/account/cloud.js) against the stand-in server.
// node pc.mjs <folder of the desktop app> <email> <password> pull | push '<json of parts>'
import { createRequire } from 'node:module';
const [dir, email, pw, what, text] = process.argv.slice(2), { create } = createRequire(import.meta.url)(dir + '/src/account/cloud.js');
const c = create({ cfg: { apiKey: 'test', projectId: 'demo-sovrn', emu: '127.0.0.1' }, load: () => null, keep: () => {}, fetch, name: 'Test PC' });
await c.logIn(email, pw); const r = await c.pull(0); console.log(JSON.stringify(what === 'push' ? await c.push(Object.assign({}, r.data, JSON.parse(text))) : r));
