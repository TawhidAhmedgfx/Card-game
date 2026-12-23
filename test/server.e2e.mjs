// npm run server, then: npm run test:server
import assert from 'node:assert/strict';
const BASE = process.env.BASE ?? 'http://localhost:8787';
const tag = Date.now().toString(36);
const post = async (p, body, token) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json()) }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function client(name) {
  const r = await post('/api/signup', { name, pin: '4321', code: ' TestCode ' }); assert.equal(r.s, 200, r.error);
  const c = { ...r, log: [], room: null };
  c.open = (active = true) => new Promise(ok => {
    c.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
    c.ws.onopen = () => c.say({ t: 'auth', token: r.token, active });
    c.ws.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); c.log.push(m); if (m.t === 'room') c.room = m.room; if (m.t === 'hello') { c.hello = m; ok(); } };
  });
  c.say = m => c.ws.send(JSON.stringify(m));
  c.until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = c.log.find(f); if (m) return m; await wait(15); } throw new Error(`${name}: timed out waiting for ${f}`); };
  setInterval(() => c.ws.readyState === 1 && c.ws.send('ping'), 20000);
  await c.open(); return c;
}
assert.equal((await post('/api/signup', { name: 'X' + tag, pin: '1234', code: 'wrong' })).s, 403);
assert.equal((await post('/api/signup', { name: 'X' + tag, pin: '12', code: 'testcode' })).s, 400);
const a = await client('Asha' + tag), b = await client('Bappi' + tag), c = await client('Chan' + tag);
assert.equal((await post('/api/signup', { name: 'ASHA' + tag, pin: '1234', code: 'testcode' })).s, 409);
assert.equal((await post('/api/login', { name: 'Asha' + tag, pin: '9999' })).s, 403);
assert.equal((await post('/api/login', { name: 'asha' + tag, pin: '4321' })).uid, a.uid);
assert(!JSON.stringify(a.hello).match(/"(pin|salt|nkey)"/), 'no secrets in hello');
console.log('ok accounts');

const dm = [a.uid, b.uid].sort().join(':');
a.say({ t: 'msg', conv: dm, text: 'kire <b>khelbi?</b>', cid: '1' });
const got = await b.until(m => m.t === 'msg' && m.msg.conv === dm);
b.say({ t: 'read', conv: dm, id: got.msg.id });
await a.until(m => m.t === 'read' && m.uid === b.uid && m.id === got.msg.id);
c.say({ t: 'history', conv: dm, before: 1e9 }); c.say({ t: 'msg', conv: dm, text: 'uninvited', cid: '2' }); await wait(300);
assert(!c.log.some(m => m.t === 'history' || (m.t === 'msg' && m.msg.conv === dm)), 'outsider cannot read or write a private chat');
assert.equal(b.log.filter(m => m.t === 'msg').length, 1);
console.log('ok inbox');

b.say({ t: 'active', on: false });
const off = await a.until(m => m.t === 'user' && m.user.id === b.uid && !m.user.online); assert(Date.now() - off.user.lastSeen < 5000);
b.say({ t: 'active', on: true }); await a.until(m => m.t === 'user' && m.user.id === b.uid && m.user.online);
console.log('ok active status');

a.say({ t: 'call', to: b.uid, video: true });
const ring = await b.until(m => m.t === 'call' && m.call);
c.say({ t: 'accept', id: ring.call.id }); c.say({ t: 'voice', ch: 'call:' + ring.call.id, mic: true, cam: false }); await wait(200);
b.say({ t: 'accept', id: ring.call.id }); await a.until(m => m.t === 'call' && m.call?.live);
for (const x of [a, b]) x.say({ t: 'voice', ch: 'call:' + ring.call.id, mic: true, cam: false });
const v = await a.until(m => m.t === 'voice' && m.members.length === 2); assert(!v.members.some(x => x.uid === c.uid));
a.say({ t: 'rtc', to: b.hello.sid, data: { hi: 1 } }); await b.until(m => m.t === 'rtc' && m.data.hi === 1);
c.say({ t: 'rtc', to: b.hello.sid, data: { evil: 1 } }); await wait(200); assert(!b.log.some(m => m.t === 'rtc' && m.data.evil));
a.say({ t: 'hangup', id: ring.call.id }); await b.until(m => m.t === 'msg' && m.msg.kind === 'call');
console.log('ok calls');

const { cbLegal } = await import('../shared/callbridge');
async function playOut(players) {
  const t = Date.now();
  while (Date.now() - t < 240000) {
    for (const p of players) {
      const r = p.room; if (!r?.view) continue; const v = r.view;
      if (v.kind === 'callbridge') {
        assert.equal(v.hands, undefined); assert.equal(v.me, r.mySeat);
        if (v.turn !== v.me || p.acted === JSON.stringify([v.round, v.phase, v.hand.length])) continue;
        if (v.phase === 'bid') p.say({ t: 'act', a: { t: 'bid', n: 2 } }); else if (v.phase === 'play') p.say({ t: 'act', a: { t: 'play', card: cbLegal(v.hand, v.trick, v.opts.mustBeat)[0] } }); else continue;
        p.acted = JSON.stringify([v.round, v.phase, v.hand.length]);
      } else {
        if (v.phase === 'bet' || v.phase === 'side') v.hands.forEach((h, i) => h && i !== v.me && assert(v.peeks.some(x => x.includes(i) && x.includes(v.me)), 'rival cards leaked'));
        if (v.phase === 'bet' && v.turn === v.me) { p.say({ t: 'act', a: Math.random() < 0.35 ? { t: 'fold' } : { t: 'bet', dbl: false } }); await wait(60); }
        if (v.phase === 'side' && v.side.to === v.me) p.say({ t: 'act', a: { t: 'reply', ok: true } });
      }
    }
    if (players.every(p => p.room?.lastResult)) return players[0].room.lastResult;
    await wait(20);
  }
  throw new Error('game did not finish');
}
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, mustBeat: true } });
await a.until(m => m.t === 'room' && m.room); const code = a.room.code;
a.say({ t: 'invite', uid: b.uid }); assert.equal((await b.until(m => m.t === 'msg' && m.msg.kind === 'invite')).msg.text, code);
b.say({ t: 'join', code }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2);
b.say({ t: 'start' }); await wait(150); assert.equal(a.room.status, 'lobby', 'only the host starts');
a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.status === 'playing');
b.say({ t: 'tutor', on: true }); await a.until(m => m.t === 'room' && m.room?.seats.some(s => s.tutor));
c.say({ t: 'join', code }); await c.until(m => m.t === 'room' && m.room); assert.equal(c.room.seats.length, 4); assert.equal(c.room.view.hand.length, 13);
// one player's connection drops mid-game and comes back to the same hand
await wait(400); b.ws.close(); await wait(400); b.room = null; b.log = []; await b.open(); await b.until(m => m.t === 'room' && m.room); assert.equal(b.room.status, 'playing');
const res = await playOut([a, b, c]); console.log('ok call bridge', res.map(r => `${r.name}:${r.score}`).join(' '));
const st = await a.until(m => m.t === 'stats' && [a, b, c].every(p => m.stats.some(s => s.uid === p.uid && s.played === 1)));
assert(st);
for (const p of [a, b, c]) p.say({ t: 'leave' }); await wait(300);
b.say({ t: 'create', game: 'teenpatti', opts: { rounds: 5 } }); await wait(200);
a.say({ t: 'join', code: b.room.code }); c.say({ t: 'join', code: b.room.code }); b.say({ t: 'bot' }); await wait(200); b.say({ t: 'start' });
for (const p of [a, b, c]) p.room && (p.room.lastResult = null); await wait(200);
const r2 = await playOut([a, b, c]); assert.equal(r2.reduce((x, y) => x + y.score, 0), 0); console.log('ok teen patti', r2.map(r => `${r.name}:${r.score}`).join(' '));

for (const bad of ['{', '5', 'null', '{"t":"join"}', '{"t":"msg"}', '{"t":"act","a":null}', '{"t":"create","game":"__proto__"}', '{"t":"kick","seat":"x"}', '{"t":"call","to":{}}', '{"t":"read","conv":5,"id":1}', '{"t":"voice","ch":5}']) c.ws.send(bad);
await wait(300); c.say({ t: 'msg', conv: 'adda', text: 'still here', cid: '9' }); await a.until(m => m.t === 'msg' && m.msg.text === 'still here'); console.log('ok bad input');
await post('/api/delete', {}, c.token); await a.until(m => m.t === 'gone' && m.uid === c.uid); console.log('ok delete account');
process.exit(0);
