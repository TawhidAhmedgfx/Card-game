// npm run server, then: npm run test:server
import assert from 'node:assert/strict';
const BASE = process.env.BASE ?? 'http://localhost:8787';
const tag = Date.now().toString(36);
const post = async (p, body, token) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json()) }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function client(name) {
  const r = await post('/api/signup', { name, pin: '4321', code: ' TestCode ' }); assert.equal(r.s, 200, r.error);
  const c = { ...r, log: [], room: null, bin: [] };
  c.open = (active = true) => new Promise(ok => {
    c.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
    c.ws.binaryType = 'arraybuffer'; c.ws.onopen = () => c.say({ t: 'auth', token: r.token, active });
    c.ws.onmessage = e => { if (e.data === 'pong') return; if (typeof e.data !== 'string') { c.bin.push(new Uint8Array(e.data)); return; } const m = JSON.parse(e.data); c.log.push(m); if (m.t === 'room') c.room = m.room; if (m.t === 'hello') { c.hello = m; ok(); } };
  });
  c.say = m => c.ws.send(JSON.stringify(m));
  c.until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = c.log.find(f); if (m) return m; await wait(15); } throw new Error(`${name}: timed out waiting for ${f}`); };
  setInterval(() => c.ws.readyState === 1 && c.ws.send('ping'), 20000);
  await c.open(); return c;
}
const fresh = (await (await fetch(BASE + '/api/health')).json()).fresh;
if (fresh) assert.equal((await post('/api/signup', { name: 'X' + tag, pin: '1234', code: 'ab' })).error, 'code_short');
assert.equal((await post('/api/signup', { name: 'X' + tag, pin: '12', code: 'testcode' })).error, 'pin_format');
const a = await client('Asha' + tag);
assert.equal((await post('/api/signup', { name: 'Y' + tag, pin: '1234', code: 'wrong' })).error, 'code_wrong');
const b = await client('Bappi' + tag), c = await client('Chan' + tag);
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
assert.equal(b.log.filter(m => m.t === 'msg' && m.msg.conv === dm).length, 1);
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
a.say({ t: 'call', to: b.uid, video: false }); const r3 = await b.until(m => m.t === 'call' && m.call && m.call.id !== ring.call.id); b.say({ t: 'accept', id: r3.call.id }); await wait(150);
for (const x of [a, b]) x.say({ t: 'voice', ch: 'call:' + r3.call.id, mic: true, cam: false }); await wait(200);
const enc = new TextEncoder(), pack = (sid, d) => { const o = new Uint8Array(9 + d.length); o[0] = 1; o.set(enc.encode(sid), 1); o.set(d, 9); return o; };
a.ws.send(pack(b.hello.sid, new Uint8Array([7, 8, 9]))); a.ws.send(pack(c.hello.sid, new Uint8Array([1]))); await wait(300);
assert.deepEqual([...b.bin[0]].slice(8), [7, 8, 9]); assert.equal(new TextDecoder().decode(b.bin[0].slice(0, 8)), a.hello.sid); assert.equal(c.bin.length, 0, 'sound never reaches outsiders');
a.say({ t: 'hangup', id: r3.call.id }); await wait(200);
console.log('ok calls');

// the phone's background connection
const phone = { log: [] }; phone.open = () => new Promise(ok => { phone.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws'); phone.ws.onopen = () => phone.ws.send(JSON.stringify({ t: 'auth', token: b.token, bg: true })); phone.ws.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); phone.log.push(m); if (m.t === 'ready') ok(); }; });
await phone.open(); b.say({ t: 'account', account: { lang: 'en', msgs: true, calls: true, games: false, showOnline: true } }); await wait(100);
a.say({ t: 'msg', conv: dm, text: 'while open', cid: 'p0' }); await wait(200); assert.equal(phone.log.length, 1, 'no notice while the app is open');
b.say({ t: 'active', on: false }); await wait(150); assert(!(await (async () => { const m = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid); return m.user.online; })()), 'background connection is not online');
a.say({ t: 'msg', conv: dm, text: 'ping!', cid: 'p1' }); a.say({ t: 'call', to: b.uid, video: false }); await wait(300);
assert(phone.log.some(m => m.t === 'notice' && m.body === 'ping!' && m.open === 'chat:' + dm)); assert(phone.log.some(m => m.channel === 'calls' && m.body.startsWith('Calling you')));
const rc = a.log.findLast(m => m.t === 'call' && m.call); a.say({ t: 'hangup', id: rc.call.id }); await wait(200); assert(phone.log.some(m => m.t === 'unnotice' && m.tag === 'call')); assert(phone.log.some(m => m.body === 'Missed call'));
phone.ws.close(); await wait(200); a.say({ t: 'msg', conv: dm, text: 'phone was off', cid: 'p2' }); await wait(200); phone.log = []; await phone.open(); await wait(200);
assert.deepEqual(phone.log.filter(m => m.t === 'notice').map(m => m.body), ['phone was off'], 'catches up once, without repeats'); phone.ws.close();
b.say({ t: 'account', account: { lang: 'bn', showOnline: false } }); b.say({ t: 'active', on: true }); await wait(200); const hid = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid).user; assert(!hid.online && hid.lastSeen === 0, 'hidden status stays hidden');
b.say({ t: 'account', account: { lang: 'bn' } }); console.log('ok phone notifications');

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
    if (players.every(p => p.room?.result)) return players[0].room.result.rows;
    await wait(20);
  }
  throw new Error('game did not finish');
}
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, mustBeat: true, turn: 20 } });
await a.until(m => m.t === 'room' && m.room); const code = a.room.code;
a.say({ t: 'invite', uid: b.uid }); assert.equal((await b.until(m => m.t === 'msg' && m.msg.kind === 'invite')).msg.text, code);
b.say({ t: 'join', code }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2);
b.say({ t: 'start' }); await wait(150); assert.equal(a.room.status, 'lobby', 'only the host starts');
a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.status === 'playing');
b.say({ t: 'tutor', on: true }); await a.until(m => m.t === 'room' && m.room?.seats.some(s => s.tutor));
c.say({ t: 'join', code }); await c.until(m => m.t === 'room' && m.room); assert.equal(c.room.seats.length, 4); assert.equal(c.room.view.hand.length, 13);
// one player's connection drops mid-game and comes back to the same hand
await wait(400); b.ws.close(); await wait(400); b.room = null; b.log = []; await b.open(); await b.until(m => m.t === 'room' && m.room); assert.equal(b.room.status, 'playing');
// a fifth person watches
const d = await client('Dip' + tag); d.say({ t: 'watch', code }); await d.until(m => m.t === 'room' && m.room);
assert.equal(d.room.mySeat, -1); assert.deepEqual(d.room.view.hand, []); assert.equal(d.room.hands, null); assert(!JSON.stringify(d.room).includes('"hands":['), 'watcher sees no hands');
d.say({ t: 'say', text: 'great game' }); await a.until(m => m.t === 'said' && m.said.text === 'great game' && m.said.uid === d.uid); d.say({ t: 'react', e: '🔥' }); await a.until(m => m.t === 'react' && m.uid === d.uid && m.seat === -1);
const act0 = JSON.stringify(a.room.view.bids); d.say({ t: 'act', a: { t: 'bid', n: 13 } }); await wait(150); assert.equal(JSON.stringify(a.room.view.bids), act0, 'watcher cannot play');
const ch = 'room:' + code; a.say({ t: 'voice', ch, mic: true, cam: false }); d.say({ t: 'voice', ch, mic: true, cam: false }); await wait(200); assert(!a.log.some(m => m.t === 'voice' && m.members.some(x => x.uid === d.uid)), 'no voice before permission');
d.say({ t: 'askTalk' }); await a.until(m => m.t === 'room' && m.room?.asks.includes(d.uid)); d.say({ t: 'allowTalk', uid: d.uid, ok: true }); await wait(150); assert(!a.room.talk.includes(d.uid), 'cannot allow yourself');
b.say({ t: 'allowTalk', uid: d.uid, ok: true }); await d.until(m => m.t === 'room' && m.room?.talk.includes(d.uid)); d.say({ t: 'voice', ch, mic: true, cam: false }); await a.until(m => m.t === 'voice' && m.members.some(x => x.uid === d.uid));
a.say({ t: 'allowTalk', uid: d.uid, ok: false }); await d.until(m => m.t === 'voice' && m.ch === ch && m.members.length === 0); assert(a.hello.rooms); assert(a.log.findLast(m => m.t === 'rooms').rooms.find(r => r.code === code).watchers === 1);
console.log('ok watching');
const res = await playOut([a, b, c]); assert(d.room?.result?.rows.length === 4, 'watcher sees the result'); d.say({ t: 'leave' }); console.log('ok call bridge', res.map(r => `${r.name}:${r.score}`).join(' '));
const st = await a.until(m => m.t === 'match' && m.match.rows.length === 4 && [a, b, c].every(p => m.stats.some(s => s.uid === p.uid && s.played === 1)));
assert(st);
for (const p of [a, b, c]) p.say({ t: 'leave' }); await wait(300);
b.say({ t: 'create', game: 'teenpatti', opts: { rounds: 5 } }); await wait(200);
a.say({ t: 'join', code: b.room.code }); c.say({ t: 'join', code: b.room.code }); b.say({ t: 'bot' }); await wait(200); b.say({ t: 'start' });
for (const p of [a, b, c]) p.room && (p.room.result = null); await wait(200);
const r2 = await playOut([a, b, c]); assert.equal(r2.reduce((x, y) => x + y.score, 0), 0); console.log('ok teen patti', r2.map(r => `${r.name}:${r.score}`).join(' '));

for (const bad of ['{', '5', 'null', '{"t":"join"}', '{"t":"msg"}', '{"t":"act","a":null}', '{"t":"create","game":"__proto__"}', '{"t":"kick","seat":"x"}', '{"t":"call","to":{}}', '{"t":"read","conv":5,"id":1}', '{"t":"voice","ch":5}', '{"t":"watch"}', '{"t":"say"}', '{"t":"account"}', '{"t":"opts","opts":null}', '{"t":"allowTalk"}', '{"t":"groupCode","code":"hacked"}']) c.ws.send(bad);
await wait(300); c.say({ t: 'msg', conv: 'adda', text: 'still here', cid: '9' }); await a.until(m => m.t === 'msg' && m.msg.text === 'still here'); console.log('ok bad input');
await post('/api/delete', {}, c.token); await a.until(m => m.t === 'gone' && m.uid === c.uid); console.log('ok delete account');
process.exit(0);
