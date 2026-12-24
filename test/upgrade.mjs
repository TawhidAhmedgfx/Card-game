// Starts version 1, fills it, then starts this version on the same data. Run: node test/upgrade.mjs <folder with version 1>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
const D = mkdtempSync('/tmp/up-'), PORT = 8799, BASE = `http://localhost:${PORT}`, wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(cwd) {
  const p = spawn('npx', ['wrangler', 'dev', '-c', 'wrangler.dev.jsonc', '--port', String(PORT), '--persist-to', D], { cwd, detached: true, stdio: 'ignore', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  for (let i = 0; i < 80; i++) { await wait(500); try { return { stop: async () => { process.kill(-p.pid, 'SIGTERM'); await wait(2500); }, h: await (await fetch(BASE + '/api/health')).json() }; } catch { /* not up yet */ } }
  throw new Error('server did not start');
}
const post = async (path, body, token) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })).json();
const open = (token, extra = {}) => new Promise(ok => { const c = { log: [], ws: new WebSocket(BASE.replace('http', 'ws') + '/ws') }; c.say = m => c.ws.send(JSON.stringify(m)); c.ws.onopen = () => c.say({ t: 'auth', token, active: true, ...extra }); c.ws.onmessage = e => { if (typeof e.data !== 'string' || e.data === 'pong') return; const m = JSON.parse(e.data); c.log.push(m); if (m.t === 'hello') { c.hello = m; ok(c); } }; });
let s = await boot(process.argv[2]);
const first = await post('/api/signup', { name: 'Rahim', pin: '1234', code: 'adda77' }), own = await post('/api/signup', { name: 'Tawhid  Ahmed', pin: '1234', code: 'adda77' }), third = await post('/api/signup', { name: 'Karim', pin: '1234', code: 'adda77' });
let a = await open(first.token), o = await open(own.token); const rid = a.hello.me, oid = o.hello.me; assert(a.hello.users.find(u => u.id === rid).admin);
a.say({ t: 'msg', conv: 'adda', text: 'purono kotha', cid: '1' }); a.say({ t: 'msg', conv: [rid, oid].sort().join(':'), text: 'gopon', cid: '2' }); a.say({ t: 'create', game: 'teenpatti', opts: {} }); await wait(400); a.ws.close(); o.ws.close(); await wait(600); await s.stop();
s = await boot(process.cwd()); assert.equal(s.h.app, 'plaxo'); assert(s.h.open);
o = await open(own.token, { v: '2.0.0' }); const h = o.hello, kid = h.users.find(u => u.name === 'Karim').id;
assert(h.users.find(u => u.id === oid).admin, 'Tawhid Ahmed owns the app'); assert(!h.users.find(u => u.id === rid).admin, 'and nobody else');
assert.deepEqual(Object.values(h.rels), ['friend', 'friend']); assert.equal(h.groups.length, 1); assert.deepEqual([h.groups[0].id, h.groups[0].owner, h.groups[0].members.length], ['adda', oid, 3]);
assert(h.msgs.some(m => m.text === 'purono kotha') && h.msgs.some(m => m.text === 'gopon'), 'old messages are still there'); assert.equal(h.rooms.length, 0);
// a phone that still runs version 1 stays signed in and is not sent things it cannot show
const old = await open(first.token); o.say({ t: 'create', game: 'rummy', opts: { open: true } }); o.say({ t: 'newGroup', name: 'Notun', uids: [rid] }); await wait(400); assert(old.log.filter(m => m.t === 'rooms').every(m => m.rooms.length === 0)); assert(!old.log.some(m => m.t === 'msg' && m.msg.conv.startsWith('g:')));
o.say({ t: 'leave' }); o.say({ t: 'create', game: 'callbridge', opts: { open: true } }); await wait(300); assert.equal(old.log.findLast(m => m.t === 'rooms').rooms.length, 1);
// its background connection hears about the update once, on a channel it knows
const bg = () => new Promise(ok => { const w = new WebSocket(BASE.replace('http', 'ws') + '/ws'), l = []; w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: third.token, active: false, bg: true })); w.onmessage = e => l.push(JSON.parse(e.data)); setTimeout(() => { w.close(); ok(l); }, 500); });
const n1 = (await bg()).filter(m => m.t === 'notice' && m.tag === 'update'), n2 = (await bg()).filter(m => m.t === 'notice' && m.tag === 'update'); if (s.h.version !== '1.0.0') { assert.equal(n1.length, 1); assert.equal(n1[0].channel, 'games'); assert.equal(n2.length, 0); }
// a later account with the owner's name in other letters gets nothing
assert.equal((await post('/api/signup', { name: 'tawhid ahmed', pin: '9999' })).error, 'name_taken');
console.log('ok upgrade', s.h.version, kid ? '' : ''); o.ws.close(); old.ws.close(); await s.stop(); process.exit(0);
