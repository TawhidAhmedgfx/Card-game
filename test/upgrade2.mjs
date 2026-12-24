// A match and comments from version 2.0 go on in this version. Run: node test/upgrade2.mjs <folder with version 2.0>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
const D = mkdtempSync('/tmp/up-'), PORT = 8798, BASE = `http://localhost:${PORT}`, wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(cwd) {
  const p = spawn('npx', ['wrangler', 'dev', '-c', 'wrangler.dev.jsonc', '--port', String(PORT), '--persist-to', D], { cwd, detached: true, stdio: 'ignore', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  for (let i = 0; i < 80; i++) { await wait(500); try { return { stop: async () => { process.kill(-p.pid, 'SIGTERM'); await wait(2500); }, h: await (await fetch(BASE + '/api/health')).json() }; } catch { /* not up yet */ } }
  throw new Error('server did not start');
}
const post = async (path, body, token) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })).json();
const open = (token, v) => new Promise(ok => { const c = { log: [], room: null, ws: new WebSocket(BASE.replace('http', 'ws') + '/ws') }; c.say = m => c.ws.send(JSON.stringify(m)); c.until = async f => { const end = Date.now() + 9000; while (Date.now() < end) { const m = c.log.find(f); if (m) return m; await wait(20); } throw new Error('timed out: ' + f); }; c.ws.onopen = () => c.say({ t: 'auth', token, active: true, v }); c.ws.onmessage = e => { if (typeof e.data !== 'string' || e.data === 'pong') return; const m = JSON.parse(e.data); c.log.push(m); if (m.t === 'room') c.room = m.room; if (m.t === 'hello') { c.hello = m; ok(c); } }; });
process.on('unhandledRejection', e => { console.error(e); process.exit(1); });
let s = await boot(process.argv[2]); assert.equal(s.h.version, '2.0.0');
const A = await post('/api/signup', { name: 'Tawhid Ahmed', pin: '1234' }), B = await post('/api/signup', { name: 'Ayon', pin: '1234' });
let a = await open(A.token, '2.0.0'), b = await open(B.token, '2.0.0'); const aid = a.hello.me, bid = b.hello.me;
a.say({ t: 'friend', uid: bid, do: 'add' }); await b.until(m => m.t === 'rel'); b.say({ t: 'friend', uid: aid, do: 'accept' }); await a.until(m => m.t === 'rel' && m.rel === 'friend');
a.say({ t: 'post', text: 'purono post', image: null, pub: true, kind: 'text' }); const pid = (await b.until(m => m.t === 'post')).post.id; b.say({ t: 'comment', id: pid, text: 'purono comment' }); await a.until(m => m.t === 'comment'); b.say({ t: 'msg', conv: [aid, bid].sort().join(':'), text: 'purono msg', cid: '1' }); a.say({ t: 'account', account: { ...a.hello.account, social: false } });
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, turn: 60 } }); await a.until(m => m.t === 'room' && m.room); const code = a.room.code; b.say({ t: 'join', code }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2); a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.view?.phase === 'bid'); await wait(300);
const hand = a.room.view.hand, bids = JSON.stringify(a.room.view.bids); a.ws.close(); b.ws.close(); await wait(600); await s.stop();
s = await boot(process.cwd()); assert.notEqual(s.h.version, '2.0.0');
// one phone has the new app, the other one still the old app
a = await open(A.token, s.h.version); b = await open(B.token, '2.0.0'); await wait(500);
assert(a.hello.users.find(u => u.id === aid).admin && a.hello.rels[bid] === 'friend' && a.hello.msgs.some(m => m.text === 'purono msg')); assert.equal(a.hello.account.social, false); assert(a.hello.account.video && a.hello.account.chat, 'new choices start open'); assert.deepEqual(a.hello.off, { video: false, voice: false, chat: false, posts: false, games: false, zone: false });
assert.deepEqual(a.room.view.hand, hand, 'the match goes on with the same cards'); assert(a.room.id && a.room.code === code && a.room.id !== code && Array.isArray(a.room.wants)); assert.equal(b.room.code, code);
for (let i = 0; i < 80 && JSON.stringify(a.room.view.bids) === bids; i++) { for (const p of [a, b]) if (p.room.view.turn === p.room.mySeat) p.say({ t: 'act', a: { t: 'bid', n: 2 } }); await wait(100); } assert.notEqual(JSON.stringify(a.room.view.bids), bids, 'and it moves');
a.say({ t: 'comments', id: pid }); const old = (await a.until(m => m.t === 'comments')).list[0]; assert.deepEqual([old.text, old.parent, old.likes, old.mine], ['purono comment', 0, 0, false]); a.say({ t: 'comment', id: pid, text: 'notun reply', to: old.id }); await b.until(m => m.t === 'comment' && m.comment.text === 'notun reply');
// the phone with the old app hears about the update, once
const bg = () => new Promise(ok => { const w = new WebSocket(BASE.replace('http', 'ws') + '/ws'), l = []; w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: B.token, active: false, bg: true, v: '2.0.0' })); w.onmessage = e => l.push(JSON.parse(e.data)); setTimeout(() => { w.close(); ok(l.filter(m => m.t === 'notice' && m.tag === 'update')); }, 500); });
assert.deepEqual((await bg()).map(m => m.channel), ['updates']); assert.equal((await bg()).length, 0); assert.equal(b.hello.latest, s.h.version, 'and its Home shows it');
console.log('ok upgrade 2.0.0 to', s.h.version); a.ws.close(); b.ws.close(); await s.stop(); process.exit(0);
