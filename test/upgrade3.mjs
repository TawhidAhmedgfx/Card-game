// Version 2.1 or 2.2 becomes this one: accounts, wins in ঝড় and a running card match stay, an older phone hears nothing of Dead Zone, and a party outlives a restart. Run: node test/upgrade3.mjs <folder with the older version>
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
let s = await boot(process.argv[2]); const OLD = s.h.version, storm = OLD === '2.2.0'; assert(['2.1.0', '2.2.0'].includes(OLD));
const A = await post('/api/signup', { name: 'Tawhid Ahmed', pin: '1234' }), B = await post('/api/signup', { name: 'Ayon', pin: '1234' }), C = await post('/api/signup', { name: 'Rakib', pin: '1234' });
let a = await open(A.token, OLD), b = await open(B.token, OLD); const aid = a.hello.me, bid = b.hello.me;
a.say({ t: 'friend', uid: bid, do: 'add' }); await b.until(m => m.t === 'rel'); b.say({ t: 'friend', uid: aid, do: 'accept' }); await a.until(m => m.t === 'rel' && m.rel === 'friend'); b.say({ t: 'msg', conv: [aid, bid].sort().join(':'), text: 'purono msg', cid: '1' });
if (storm) { // a match of the old game, won by the first one
  a.say({ t: 'fight', do: 'make', mode: 'solo', map: 'bunker', open: false }); const code = (await a.until(m => m.t === 'fight' && m.room)).room.code; b.say({ t: 'fight', do: 'join', code }); await a.until(m => m.t === 'fight' && m.room?.players.length === 2); a.say({ t: 'fight', do: 'start' }); await a.until(m => m.t === 'fight' && m.room?.arena); await wait(400); b.say({ t: 'fight', do: 'leave' }); await a.until(m => m.t === 'match' && m.match.game === 'jhor' && m.stats.some(x => x.won === 1));
} // its room stays open while the server changes
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, turn: 60 } }); await a.until(m => m.t === 'room' && m.room); const code = a.room.code; b.say({ t: 'join', code }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2); a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.view?.phase === 'bid'); await wait(300);
const hand = a.room.view.hand, bids = JSON.stringify(a.room.view.bids); a.ws.close(); b.ws.close(); await wait(600); await s.stop();
s = await boot(process.cwd()); assert.notEqual(s.h.version, OLD);
a = await open(A.token, s.h.version); b = await open(B.token, OLD); let c = await open(C.token, s.h.version); await wait(500);
assert(a.hello.users.find(u => u.id === aid).admin && a.hello.rels[bid] === 'friend' && a.hello.msgs.some(m => m.text === 'purono msg')); assert.deepEqual(a.room.view.hand, hand, 'the match goes on with the same cards'); assert.equal(b.room.code, code);
for (let i = 0; i < 80 && JSON.stringify(a.room.view.bids) === bids; i++) { for (const p of [a, b]) if (p.room.view.turn === p.room.mySeat) p.say({ t: 'act', a: { t: 'bid', n: 2 } }); await wait(100); } assert.notEqual(JSON.stringify(a.room.view.bids), bids, 'and it moves');
assert.equal(b.hello.latest, s.h.version, 'the old phone hears of the update');
a.say({ t: 'who', uid: aid }); const old = (await a.until(m => m.t === 'who' && m.uid === aid)).stats; if (storm) { const x = old.find(x => x.game === 'jhor'); assert(x?.won === 1, 'wins of the old game are kept'); } assert(!a.log.some(m => m.t === 'fight' && m.room), 'rooms of the old game are gone');
c.say({ t: 'fight', do: 'make', kind: 'squad', rules: { size: 'duo', mission: 'night' }, open: true }); const fc = (await c.until(m => m.t === 'fight' && m.room)).room.code; a.say({ t: 'leave' }); await wait(200); a.say({ t: 'fight', do: 'join', code: fc }); await a.until(m => m.t === 'fight' && m.room?.players.length === 2); await wait(200); assert(!b.log.some(m => /^(fight|fights|dz|dzBoard|fightSay)$/.test(m.t)), 'and nothing of the new game'); if (storm) { b.say({ t: 'fight', do: 'join', code: fc }); await b.until(m => m.t === 'err' && m.code === 'need_update'); }
a.ws.close(); b.ws.close(); c.ws.close(); await wait(600); await s.stop(); s = await boot(process.cwd()); c = await open(C.token, s.h.version); a = await open(A.token, s.h.version); assert.equal((await c.until(m => m.t === 'fight' && m.room)).room.players.length, 2, 'the party is still there'); await a.until(m => m.t === 'fight' && m.room);
a.say({ t: 'fight', do: 'ready', on: true }); await c.until(m => m.t === 'fight' && m.room?.players.some(p => p.ready)); c.say({ t: 'fight', do: 'start' }); assert((await a.until(m => m.t === 'fight' && m.room?.arena)).room.arena.startsWith('/arena/'));
console.log('ok upgrade', OLD, 'to', s.h.version); for (const p of [a, c]) p.ws.close(); await s.stop(); process.exit(0);
