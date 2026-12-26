// npm run server, then: npm run test:server
import assert from 'node:assert/strict';
import { Phone } from './phone.mjs';
const BASE = process.env.BASE ?? 'http://localhost:8787';
const tag = Date.now().toString(36);
const post = async (p, body, token) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json()) }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function client(name, v = '9.9.9') {
  const r = await post('/api/signup', { name, pin: '4321', code: ' TestCode ' }); assert.equal(r.s, 200, r.error);
  const c = { ...r, log: [], room: null, bin: [] };
  c.open = (active = true) => new Promise(ok => {
    c.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
    c.ws.binaryType = 'arraybuffer'; c.ws.onopen = () => c.say({ t: 'auth', token: r.token, active, v });
    c.ws.onmessage = e => { if (e.data === 'pong') return; if (typeof e.data !== 'string') { c.bin.push(new Uint8Array(e.data)); return; } const m = JSON.parse(e.data); c.log.push(m); if (m.t === 'room') c.room = m.room; if (m.t === 'hello') { c.hello = m; ok(); } };
  });
  c.say = m => c.ws.send(JSON.stringify(m));
  c.until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = c.log.find(f); if (m) return m; await wait(15); } throw new Error(`${name}: timed out waiting for ${f}`); };
  setInterval(() => c.ws.readyState === 1 && c.ws.send('ping'), 20000);
  await c.open(); return c;
}
assert((await (await fetch(BASE + '/api/health')).json()).fresh, 'start with an empty server');
assert.equal((await post('/api/signup', { name: 'X' + tag, pin: '12', code: 'testcode' })).error, 'pin_format');
const a = await client('Asha' + tag);
const b = await client('Bappi' + tag), c = await client('Chan' + tag);
assert.equal((await post('/api/signup', { name: 'ASHA' + tag, pin: '1234', code: 'testcode' })).s, 409);
assert.equal((await post('/api/login', { name: 'Asha' + tag, pin: '9999' })).s, 403);
assert.equal((await post('/api/login', { name: 'asha' + tag, pin: '4321' })).uid, a.uid);
assert(!JSON.stringify(a.hello).match(/"(pin|salt|nkey)"/), 'no secrets in hello');
console.log('ok accounts');

// ---------- friends: strangers cannot write or call; a request has to be accepted ----------
const pair = (x, y) => [x.uid, y.uid].sort().join(':');
assert.equal(a.hello.users.length, 1, 'a stranger is not listed'); assert.deepEqual(a.hello.rels, {});
a.say({ t: 'msg', conv: pair(a, b), text: 'hi stranger', cid: 's' }); await a.until(m => m.t === 'err' && m.code === 'no_send'); a.say({ t: 'call', to: b.uid, video: false }); await wait(150); assert(!b.log.some(m => m.t === 'call' || m.t === 'msg'));
a.say({ t: 'find', q: 'BAPP', from: 0 }); const f1 = await a.until(m => m.t === 'found'); assert.deepEqual(f1.users.map(u => u.id), [b.uid]); assert(!JSON.stringify(f1).match(/"(pin|salt|nkey)"/)); a.say({ t: 'find', q: '%', from: 0 }); assert.equal((await a.until(m => m.t === 'found' && m.q === '%')).users.length, 0, 'wildcards are taken literally');
b.say({ t: 'friend', uid: a.uid, do: 'accept' }); await wait(100); assert(!b.log.some(m => m.t === 'rel'), 'cannot accept what was never asked');
a.say({ t: 'friend', uid: b.uid, do: 'add' }); await b.until(m => m.t === 'rel' && m.rel === 'in'); const n1 = await b.until(m => m.t === 'note' && m.note.kind === 'request'); assert.equal(n1.note.from, a.uid);
b.say({ t: 'friend', uid: a.uid, do: 'accept' }); await a.until(m => m.t === 'rel' && m.rel === 'friend'); await a.until(m => m.t === 'note' && m.note.kind === 'friend');
for (const x of [a, b]) { c.say({ t: 'friend', uid: x.uid, do: 'add' }); await x.until(m => m.t === 'rel' && m.user.id === c.uid); x.say({ t: 'friend', uid: c.uid, do: 'accept' }); } await c.until(m => m.t === 'rel' && m.user.id === b.uid && m.rel === 'friend');
console.log('ok friends');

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
const phone = { log: [] }; phone.open = () => new Promise(ok => { phone.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws'); phone.ws.onopen = () => phone.ws.send(JSON.stringify({ t: 'auth', token: b.token, bg: true, v: '9.9.9' })); phone.ws.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); phone.log.push(m); if (m.ack && !phone.dead) phone.ws.send(JSON.stringify({ t: 'got', ack: m.ack })); if (m.t === 'ready') ok(); }; });
await phone.open(); b.say({ t: 'account', account: { lang: 'en', msgs: true, calls: true, games: false, showOnline: true } }); await wait(100);
a.say({ t: 'msg', conv: dm, text: 'while open', cid: 'p0' }); await wait(200); assert.equal(phone.log.length, 1, 'no notice while the app is open: ' + JSON.stringify(phone.log));
b.say({ t: 'active', on: false }); await wait(150); assert(!(await (async () => { const m = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid); return m.user.online; })()), 'background connection is not online');
a.say({ t: 'msg', conv: dm, text: 'ping!', cid: 'p1' }); a.say({ t: 'call', to: b.uid, video: false }); await wait(300);
assert(phone.log.some(m => m.t === 'notice' && m.body === 'ping!' && m.open === 'chat:' + dm)); assert(phone.log.some(m => m.channel === 'calls' && m.body.startsWith('Calling you')));
const rc = a.log.findLast(m => m.t === 'call' && m.call); a.say({ t: 'hangup', id: rc.call.id }); await wait(200); assert(phone.log.some(m => m.t === 'unnotice' && m.tag === 'call')); assert(phone.log.some(m => m.body === 'Missed call'));
phone.ws.close(); await wait(200); a.say({ t: 'msg', conv: dm, text: 'phone was off', cid: 'p2' }); await wait(200); phone.log = []; await phone.open(); await wait(200);
assert.deepEqual(phone.log.filter(m => m.t === 'notice').map(m => m.body), ['phone was off'], 'catches up once, without repeats');
phone.dead = true; a.say({ t: 'msg', conv: dm, text: 'into a dead line', cid: 'p3' }); await wait(200); phone.ws.close(); phone.dead = false; const again = async () => { phone.log = []; await phone.open(); await wait(250); const l = phone.log.filter(m => m.t === 'notice').map(m => m.body); phone.ws.close(); await wait(100); return l; }; assert.deepEqual(await again(), ['into a dead line'], 'a notice that never arrived is told again'); assert.deepEqual(await again(), []);
await phone.open(); phone.ws.send(JSON.stringify({ t: 'got', ack: 'm:99999999' })); phone.ws.send(JSON.stringify({ t: 'got' })); await wait(80); phone.ws.close(); await wait(100); a.say({ t: 'msg', conv: dm, text: 'after a wrong ack', cid: 'p4' }); await wait(100); assert.deepEqual(await again(), ['after a wrong ack']);
b.say({ t: 'account', account: { lang: 'bn', showOnline: false } }); b.say({ t: 'active', on: true }); await wait(200); const hid = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid).user; assert(!hid.online && hid.lastSeen === 0, 'hidden status stays hidden');
b.say({ t: 'account', account: { lang: 'bn' } }); console.log('ok phone notifications');

const { cbLegal } = await import('../shared/callbridge'), { actor, teach } = await import('../shared/table');
async function playOut(players) {
  const t = Date.now();
  while (Date.now() - t < 240000) {
    for (const p of players) {
      const r = p.room; if (!r?.view) continue; const v = r.view;
      assert(!r.seats.some(x => x.uid && x.auto), `${v.kind}: a player who answers at once ran out of time in "${v.phase}"`);
      if (v.kind !== 'callbridge' && v.kind !== 'teenpatti') {
        const key = JSON.stringify([v.round, v.phase, v.turn, v.hand, v.calls, v.trick?.length, v.open]); if (actor(v) !== v.me || p.acted === key || r.hold) continue; p.acted = key; p.say({ t: 'act', a: teach(v, Math.random).action });
      } else if (v.kind === 'callbridge') {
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
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, mustBeat: true, turn: 20, open: true } });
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
assert.equal(d.room.code, d.room.id, 'a watcher does not learn the code'); assert.notEqual(d.room.id, code);
const ch = 'room:' + a.room.id; a.say({ t: 'voice', ch, mic: true, cam: false }); d.say({ t: 'voice', ch, mic: true, cam: false }); await wait(200); assert(!a.log.some(m => m.t === 'voice' && m.members.some(x => x.uid === d.uid)), 'no voice before permission');
d.say({ t: 'askTalk' }); await a.until(m => m.t === 'room' && m.room?.asks.includes(d.uid)); d.say({ t: 'allowTalk', uid: d.uid, ok: true }); await wait(150); assert(!a.room.talk.includes(d.uid), 'cannot allow yourself');
b.say({ t: 'allowTalk', uid: d.uid, ok: true }); await d.until(m => m.t === 'room' && m.room?.talk.includes(d.uid)); d.say({ t: 'voice', ch, mic: true, cam: false }); await a.until(m => m.t === 'voice' && m.members.some(x => x.uid === d.uid));
a.say({ t: 'allowTalk', uid: d.uid, ok: false }); await d.until(m => m.t === 'voice' && m.ch === ch && m.members.length === 0); assert(a.hello.rooms); assert(a.log.findLast(m => m.t === 'rooms').rooms.find(r => r.code === code).watchers === 1);
console.log('ok watching');
const res = await playOut([a, b, c]); assert(d.room?.result?.rows.length === 4, 'watcher sees the result'); d.say({ t: 'leave' }); console.log('ok call bridge', res.map(r => `${r.name}:${r.score}`).join(' '));
const st = await a.until(m => m.t === 'match' && m.match.rows.length === 4 && m.stats.every(s => s.uid === a.uid) && m.stats[0].played === 1);
assert(st);
for (const p of [a, b, c]) p.say({ t: 'leave' }); await wait(300);
b.say({ t: 'create', game: 'teenpatti', opts: { rounds: 5 } }); await wait(200);
a.say({ t: 'join', code: b.room.code }); c.say({ t: 'join', code: b.room.code }); b.say({ t: 'bot' }); await wait(200); b.say({ t: 'start' });
for (const p of [a, b, c]) p.room && (p.room.result = null); await wait(200);
const r2 = await playOut([a, b, c]); assert.equal(r2.reduce((x, y) => x + y.score, 0), 0); console.log('ok teen patti', r2.map(r => `${r.name}:${r.score}`).join(' '));

for (const p of [a, b, c]) p.say({ t: 'leave' }); await wait(200);
for (const game of ['twentynine', 'bridge', 'rummy', 'marriage']) {
  const t0 = Date.now(); a.say({ t: 'create', game, opts: { rounds: game === 'twentynine' ? 3 : 1, turn: 20 } }); await wait(150); b.say({ t: 'join', code: a.room.code }); c.say({ t: 'join', code: a.room.code }); await wait(150); a.say({ t: 'start' }); await wait(100);
  const rows = await playOut([a, b, c]); assert(!JSON.stringify(b.log.filter(m => m.t === 'room')).match(/"(rest|stock)":/), 'hidden cards never leave the server'); console.log(`ok ${game}`, `${Math.round((Date.now() - t0) / 1000)}s`, rows.map(r => `${r.name}:${r.score}`).join(' ')); for (const p of [a, b, c]) p.say({ t: 'leave' }); await wait(150);
}

// ---------- a player leaves for good: the match waits, somebody else goes on from there ----------
a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1 } }); await wait(150); const hc = a.room.code; b.say({ t: 'join', code: hc }); await wait(150); a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.code === hc && m.room.view?.phase === 'bid', 12000);
await wait(100); const bSeat = b.room.mySeat, bHand = b.room.view.hand; d.say({ t: 'find', q: '', from: 0 }); const drooms = d.log.findLast(m => m.t === 'rooms').rooms; assert(!drooms.some(r => r.code === hc), 'a stranger does not see a table for friends');
b.say({ t: 'leave' }); await a.until(m => m.t === 'room' && m.room?.hold?.seat === bSeat); const frozen = JSON.stringify(a.room.view); a.say({ t: 'act', a: { t: 'bid', n: 3 } }); await wait(2500); assert.equal(JSON.stringify(a.room.view), frozen, 'nothing moves while waiting');
c.say({ t: 'join', code: hc }); await c.until(m => m.t === 'room' && m.room?.code === hc && m.room.mySeat === bSeat && !m.room.hold); assert.deepEqual(c.room.view.hand, bHand, 'the new player holds the same cards');
b.say({ t: 'kick', seat: bSeat }); await wait(100); assert.equal(c.room?.code, hc, 'others cannot remove anybody'); a.say({ t: 'kick', seat: bSeat }); await c.until(m => m.t === 'err' && m.code === 'kicked'); assert(a.room.hold); a.say({ t: 'resume' }); await a.until(m => m.t === 'room' && m.room?.code === hc && m.room.hold === null && m.room.seats[bSeat]?.uid === null); a.say({ t: 'closeTable', code: hc }); await a.until(m => m.t === 'room' && m.room === null); console.log('ok player swap');

// ---------- the code is the key: seeing a table is not enough to sit down ----------
const err = (p, code) => p.until(m => m.t === 'err' && m.code === code), clear = (...l) => { for (const p of l) p.log = p.log.filter(m => m.t === 'hello'); }, old = await client('Purono' + tag, '2.0.0');
a.say({ t: 'friend', uid: old.uid, do: 'add' }); await old.until(m => m.t === 'rel'); old.say({ t: 'friend', uid: a.uid, do: 'accept' }); await a.until(m => m.t === 'rel' && m.user.id === old.uid && m.rel === 'friend');
clear(a, b, c, d); a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, turn: 20, open: true } }); await a.until(m => m.t === 'room' && m.room); const kc = a.room.code, kid = a.room.id; assert(/^\d{4}$/.test(kc) && kid && kid !== kc);
const seen = (await d.until(m => m.t === 'rooms' && m.rooms.some(r => r.id === kid))).rooms.find(r => r.id === kid); assert.equal(seen.code, kid, 'the list keeps the code to itself'); assert(!JSON.stringify(d.log).includes(`"${kc}"`)); assert.equal(a.log.findLast(m => m.t === 'rooms').rooms.find(r => r.id === kid).code, kc);
d.say({ t: 'join', code: kid }); await err(d, 'need_code'); assert(!d.room);
a.say({ t: 'share', convs: [pair(a, b), pair(a, c), pair(a, d), 'g:nope'] }); for (const p of [b, c]) assert.equal((await p.until(m => m.t === 'msg' && m.msg.kind === 'invite')).msg.text, kc); await a.until(m => m.t === 'ok' && m.code === 'shared'); await wait(80); assert(!d.log.some(m => m.t === 'msg'), 'not to strangers');
b.say({ t: 'join', code: kc }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2); a.say({ t: 'kick', seat: 1 }); await err(b, 'kicked'); b.say({ t: 'join', code: kc }); await err(b, 'shut_out'); b.say({ t: 'watch', code: kid }); await wait(80); assert(!b.room, 'removed means removed');
clear(b); a.say({ t: 'share', convs: [pair(a, b)] }); await b.until(m => m.t === 'msg'); b.say({ t: 'join', code: kc }); await b.until(m => m.t === 'room' && m.room?.seats.length === 2);
const guess = await client('Guess' + tag); for (let i = 0; i < 21; i++) guess.say({ t: 'join', code: String(100 + i) }); await err(guess, 'too_many'); guess.say({ t: 'join', code: kc }); await wait(100); assert(!guess.room, 'no guessing codes'); guess.ws.close(); console.log('ok codes');

// ---------- somebody who watches asks to play, the host decides ----------
a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.view?.phase === 'bid', 12000); old.say({ t: 'watch', code: kid }); await old.until(m => m.t === 'room' && m.room); d.say({ t: 'watch', code: kid }); await d.until(m => m.t === 'room' && m.room?.mySeat === -1);
const bs = b.room.mySeat, hand0 = b.room.view.hand; d.say({ t: 'askPlay', seat: a.room.mySeat }); await err(d, 'host_seat'); d.say({ t: 'askPlay', seat: bs }); await a.until(m => m.t === 'room' && m.room?.wants.some(w => w.uid === d.uid && w.seat === bs));
b.say({ t: 'letPlay', uid: d.uid, ok: true }); d.say({ t: 'letPlay', uid: d.uid, ok: true }); await wait(120); assert.equal(b.room.mySeat, bs, 'only the host decides'); a.say({ t: 'letPlay', uid: d.uid, ok: false }); await err(d, 'want_no'); assert.equal(a.room.wants.length, 0);
clear(b, d); d.say({ t: 'askPlay', seat: bs }); await a.until(m => m.t === 'room' && m.room?.wants.length === 1); await wait(60); a.say({ t: 'letPlay', uid: d.uid, ok: true }); await d.until(m => m.t === 'room' && m.room?.mySeat === bs); await err(b, 'swapped');
assert.deepEqual(d.room.view.hand, hand0, 'same cards'); assert.equal(d.room.code, kc, 'and now the code'); assert.equal(b.room.mySeat, -1, 'the other one watches'); assert.deepEqual(b.room.view.hand, []); assert.equal(b.room.code, kid);
const bot = a.room.seats.findIndex(s => !s.uid); b.say({ t: 'askPlay', seat: -1 }); await a.until(m => m.t === 'room' && m.room?.wants.some(w => w.uid === b.uid && w.seat === -1)); a.say({ t: 'letPlay', uid: b.uid, ok: true }); await b.until(m => m.t === 'room' && m.room?.mySeat === bot); console.log('ok asking to play');

// ---------- voice at this table, also with a phone that still has version 2.0 ----------
clear(a, b, d, old); a.say({ t: 'voice', ch: 'room:' + kid, mic: true, cam: true }); await old.until(m => m.t === 'voice' && m.ch === 'room:' + kid); old.say({ t: 'askPlay', seat: bs }); await a.until(m => m.t === 'room' && m.room?.wants.length); a.say({ t: 'letPlay', uid: old.uid, ok: true }); await old.until(m => m.t === 'room' && m.room?.mySeat === bs); old.log = []; old.say({ t: 'voice', ch: 'room:' + kc, mic: true, cam: false });
assert.equal((await old.until(m => m.t === 'voice' && m.members.length === 2)).ch, 'room:' + kc, 'named the way it knows'); assert.equal((await a.until(m => m.t === 'voice' && m.members.length === 2)).ch, 'room:' + kid);

// ---------- what the owner closes for everybody, and what people close for themselves ----------
b.say({ t: 'switch', what: 'chat', off: true }); await wait(80); assert(!a.log.some(m => m.t === 'off'), 'only the owner'); clear(a, b, c);
a.say({ t: 'switch', what: 'video', off: true }); assert.equal((await b.until(m => m.t === 'off')).off.video, true); await b.until(m => m.t === 'voice' && m.members.find(x => x.uid === a.uid)?.cam === false); a.say({ t: 'call', to: b.uid, video: true }); await err(a, 'off_video');
a.say({ t: 'switch', what: 'voice', off: true }); await old.until(m => m.t === 'voice' && m.ch === 'room:' + kc && !m.members.length); a.say({ t: 'call', to: b.uid, video: false }); await err(a, 'off_voice'); a.say({ t: 'voice', ch: 'room:' + kid, mic: true, cam: false }); await wait(100); assert(!b.log.findLast(m => m.t === 'voice')?.members.length, 'nobody gets back in');
a.say({ t: 'switch', what: 'chat', off: true }); a.say({ t: 'switch', what: 'posts', off: true }); a.say({ t: 'switch', what: 'games', off: true }); await wait(80); b.say({ t: 'msg', conv: pair(a, b), text: 'pssst', cid: 'q1' }); await err(b, 'off_chat'); b.say({ t: 'post', text: 'hi', image: null, pub: true, kind: 'text' }); await err(b, 'off_posts'); c.say({ t: 'create', game: 'rummy', opts: {} }); await err(c, 'off_games'); assert(!a.log.some(m => m.t === 'msg' && m.msg.text === 'pssst'));
for (const what of ['video', 'voice', 'chat', 'posts', 'games']) a.say({ t: 'switch', what, off: false }); a.say({ t: 'switch', what: '__proto__', off: true }); await wait(100); clear(a, b);
b.say({ t: 'account', account: { ...b.hello.account, video: false, chat: false } }); assert.deepEqual((await a.until(m => m.t === 'user' && m.user.id === b.uid && m.user.no.length)).user.no, ['video', 'chat']); a.say({ t: 'call', to: b.uid, video: true }); await err(a, 'no_video'); a.say({ t: 'msg', conv: pair(a, b), text: 'x', cid: 'q2' }); await err(a, 'no_chat');
b.say({ t: 'account', account: { lang: 'bn', msgs: true, calls: true, games: true, social: true, showOnline: true } }); await wait(100); assert.deepEqual(a.log.findLast(m => m.t === 'user' && m.user.id === b.uid).user.no, ['video', 'chat'], 'an older app keeps these choices'); b.say({ t: 'account', account: { ...b.hello.account, video: true, voice: true, chat: true } }); console.log('ok switches');
a.say({ t: 'closeTable', code: kid }); await wait(150); for (const p of [a, b, d, old]) assert(!p.room);

// ---------- time runs out once: the next turn is yours again ----------
clear(a, b); a.say({ t: 'create', game: 'callbridge', opts: { rounds: 1, turn: 20 } }); await a.until(m => m.t === 'room' && m.room); const mc = a.room.code; b.say({ t: 'join', code: mc }); await wait(120); a.say({ t: 'start' });
const turnOf = async p => { const end = Date.now() + 90000; for (;;) { const r = p.room; for (const q of [a]) if (q !== p && q.room?.view && actor(q.room.view) === q.room.mySeat) { q.say({ t: 'act', a: teach(q.room.view, Math.random).action }); await wait(120); } if (r?.view && actor(r.view) === r.mySeat) return r; assert(Date.now() < end, 'my turn never came'); await wait(40); } };
let mine1 = await turnOf(b); const from1 = Date.now(), had = JSON.stringify([mine1.view.bids, mine1.view.hand.length]); while (JSON.stringify([b.room.view.bids, b.room.view.hand.length]) === had) { assert(Date.now() - from1 < 24000); await wait(50); } assert(Date.now() - from1 > 18000, 'the full time first'); assert.equal(b.room.seats[b.room.mySeat].auto, 1); assert.equal(b.room.seats[b.room.mySeat].away, false);
const mine2 = await turnOf(b), before = b.room.view.hand.length; assert(mine2.due - Date.now() > 17000, `only ${mine2.due - Date.now()} ms`); await wait(4000); assert.equal(b.room.view.hand.length, before, 'nobody plays for me'); b.say({ t: 'act', a: teach(b.room.view, Math.random).action }); const from2 = Date.now(); while (b.room.view.hand.length === before && b.room.view.phase === mine2.view.phase && actor(b.room.view) === b.room.mySeat) { assert(Date.now() - from2 < 2000, 'my card counts'); await wait(20); }
b.say({ t: 'active', on: false }); a.say({ t: 'closeTable', code: mc }); b.say({ t: 'active', on: true }); await wait(150); console.log('ok time runs out');

// ---------- feed ----------
const up = async (p, bytes, path = '/api/file') => { const r = await fetch(BASE + path, { method: 'POST', headers: { authorization: `Bearer ${p.token}` }, body: new Uint8Array(bytes) }); return { s: r.status, ...(await r.json()) }; };
const jpg = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1], webm = [0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]; const pic = (await up(a, jpg)).id; assert(pic); assert.equal((await up(a, [60, 115, 99, 114, 105, 112, 116, 62, 1, 1, 1, 1])).error, 'bad_file', 'no html as a picture');
const fr = await fetch(`${BASE}/api/file/${pic}`); assert.equal(fr.headers.get('content-type'), 'image/jpeg');
a.say({ t: 'post', text: 'only friends', image: `${pic}|800|600`, pub: false, kind: 'text' }); const p1 = await b.until(m => m.t === 'post' && m.post.text === 'only friends'); assert.deepEqual(p1.post.image, { id: pic, w: 800, h: 600 }); await wait(150); assert(!d.log.some(m => m.t === 'post'), 'a stranger does not get it');
d.say({ t: 'feed', scope: 'all', before: 0 }); assert.equal((await d.until(m => m.t === 'feed')).posts.length, 0); d.say({ t: 'like', id: p1.post.id, e: '🔥' }); d.say({ t: 'comments', id: p1.post.id }); assert.equal((await d.until(m => m.t === 'comments')).post, null, 'and cannot open it');
b.say({ t: 'post', text: 'stolen', image: `${pic}|1|1`, pub: true, kind: 'text' }); await wait(100); assert.equal(a.log.findLast(m => m.t === 'post' && m.post.text === 'stolen').post.image, null, "somebody else's picture is refused");
b.say({ t: 'like', id: p1.post.id, e: '❤️' }); const st1 = await a.until(m => m.t === 'postStat' && m.likes['❤️'] === 1); assert.equal(st1.mine, undefined); assert.equal((await b.until(m => m.t === 'postStat')).mine, '❤️'); await a.until(m => m.t === 'note' && m.note.kind === 'like');
b.say({ t: 'comment', id: p1.post.id, text: 'darun!' }); await a.until(m => m.t === 'comment' && m.comment.text === 'darun!'); await a.until(m => m.t === 'note' && m.note.kind === 'comment'); const cid = b.log.findLast(m => m.t === 'comment').comment.id; c.say({ t: 'uncomment', id: cid }); await wait(100); assert(!a.log.some(m => m.t === 'commentGone')); a.say({ t: 'uncomment', id: cid }); await b.until(m => m.t === 'commentGone');
// answers and likes on comments
clear(a, b, c); b.say({ t: 'comment', id: p1.post.id, text: 'root' }); const root = (await a.until(m => m.t === 'comment')).comment; assert(root.parent === 0 && root.likes === 0); a.say({ t: 'comment', id: p1.post.id, text: 'answer', to: root.id }); const ans = (await b.until(m => m.t === 'comment' && m.comment.text === 'answer')).comment; assert.deepEqual([ans.parent, ans.whom], [root.id, b.uid]); assert.equal((await b.until(m => m.t === 'note' && m.note.kind === 'reply')).note.ref, String(p1.post.id)); await wait(60); assert.equal(b.log.filter(m => m.t === 'note').length, 1, 'told once');
c.say({ t: 'comment', id: p1.post.id, text: 'answer 2', to: ans.id }); assert.deepEqual((({ parent, whom }) => [parent, whom])((await a.until(m => m.t === 'comment' && m.comment.text === 'answer 2')).comment), [root.id, a.uid], 'one level deep'); c.say({ t: 'comment', id: p1.post.id, text: 'x', to: 99999 }); await err(c, 'failed');
a.say({ t: 'likeComment', id: root.id, on: true }); a.say({ t: 'likeComment', id: root.id, on: true }); assert.equal((await a.until(m => m.t === 'commentStat')).mine, true); const cs = await c.until(m => m.t === 'commentStat'); assert(cs.likes === 1 && cs.mine === undefined); await b.until(m => m.t === 'note' && m.note.kind === 'clike'); old.log = []; a.say({ t: 'comments', id: p1.post.id }); const tree = (await a.until(m => m.t === 'comments')).list; assert(tree.length === 3 && tree[0].likes === 1 && tree[0].mine); a.say({ t: 'likeComment', id: root.id, on: false }); await c.until(m => m.t === 'commentStat' && m.likes === 0);
old.say({ t: 'comment', id: p1.post.id, text: 'purono phone' }); const oc = (await a.until(m => m.t === 'comment' && m.comment.text === 'purono phone')).comment; a.say({ t: 'comment', id: p1.post.id, text: 'hello', to: oc.id }); a.say({ t: 'likeComment', id: oc.id, on: true }); await old.until(m => m.t === 'note' && m.note.kind === 'comment'); await old.until(m => m.t === 'note' && m.note.kind === 'like'); assert(!JSON.stringify(old.log).match(/"kind":"(reply|clike)"/), 'version 2.0 gets kinds it knows');
a.say({ t: 'uncomment', id: root.id }); await wait(120); a.log = a.log.filter(m => m.t !== 'comments'); a.say({ t: 'comments', id: p1.post.id }); assert.deepEqual((await a.until(m => m.t === 'comments')).list.map(x => x.text), ['purono phone', 'hello'], 'its answers go too'); console.log('ok replies');
const won = [a, b, c].map(p => [p, p.log.filter(m => m.t === 'match').map(m => m.match).find(m => m.rows.slice(0, m.winners).some(r => r.uid === p.uid))]).find(x => x[1]), lost = [a, b, c].map(p => [p, p.log.filter(m => m.t === 'match').map(m => m.match).find(m => !m.rows.slice(0, m.winners).some(r => r.uid === p.uid))]).find(x => x[1]);
if (won) { won[0].say({ t: 'post', text: '', image: null, pub: true, kind: 'win', game: won[1].game, match: won[1].id }); assert.equal((await d.until(m => m.t === 'post' && m.post.kind === 'win')).post.win.rows.length, won[1].rows.length); }
if (lost) { lost[0].log = lost[0].log.filter(m => m.t !== 'err'); lost[0].say({ t: 'post', text: '', image: null, pub: true, kind: 'win', game: lost[1].game, match: lost[1].id }); await lost[0].until(m => m.t === 'err' && m.code === 'failed'); }
a.say({ t: 'post', text: 'ke khelbe?', image: null, pub: true, kind: 'challenge', game: 'rummy' }); const ch1 = await d.until(m => m.t === 'post' && m.post.kind === 'challenge'); d.say({ t: 'take', id: ch1.post.id }); const inv = await a.until(m => m.t === 'note' && m.note.kind === 'invite'); assert.equal(inv.note.from, d.uid); a.say({ t: 'join', code: inv.note.ref }); await a.until(m => m.t === 'room' && m.room?.code === inv.note.ref && m.room.seats.length === 2); for (const p of [a, d]) p.say({ t: 'leave' });
a.say({ t: 'feed', scope: a.uid, before: 0 }); const mineF = await a.until(m => m.t === 'feed' && m.scope === a.uid); assert(mineF.posts.length >= 2 && mineF.end); d.say({ t: 'unpost', id: ch1.post.id }); await wait(100); assert(!a.log.some(m => m.t === 'postGone')); a.say({ t: 'unpost', id: p1.post.id }); await b.until(m => m.t === 'postGone' && m.id === p1.post.id); assert.equal((await fetch(`${BASE}/api/file/${pic}`)).status, 404, 'its picture goes too');
console.log('ok feed');

// ---------- groups, pictures and voice in the inbox ----------
a.say({ t: 'newGroup', name: 'Tash Boys', uids: [b.uid, c.uid, d.uid] }); const g1 = await b.until(m => m.t === 'group' && m.group.name === 'Tash Boys'), gid = g1.group.id; assert.deepEqual(g1.group.members.map(m => m.uid).sort(), [a.uid, b.uid, c.uid].sort(), 'only friends can be added'); assert(g1.group.members.find(m => m.uid === a.uid).admin);
const vf = (await up(b, webm)).id; b.say({ t: 'msg', conv: gid, text: `${vf}|7`, kind: 'voice', cid: 'v1' }); assert.equal((await c.until(m => m.t === 'msg' && m.msg.kind === 'voice')).msg.text, `${vf}|7`); c.say({ t: 'msg', conv: gid, text: `${vf}|7`, kind: 'image', cid: 'v2' }); d.say({ t: 'msg', conv: gid, text: 'let me in', cid: 'v3' }); await wait(150); assert(!a.log.some(m => m.t === 'msg' && (m.msg.kind === 'image' || m.msg.text === 'let me in')));
b.say({ t: 'groupKick', id: gid, uid: c.uid, ban: true }); b.say({ t: 'groupName', id: gid, name: 'hacked' }); await wait(120); assert(!a.log.some(m => m.t === 'group' && (m.group.members.length < 3 || m.group.name === 'hacked')), 'only an admin may');
a.say({ t: 'nick', conv: gid, uid: b.uid, name: 'Boss' }); await c.until(m => m.t === 'nick' && m.nick.name === 'Boss'); assert.equal((await up(a, jpg, `/api/group-photo?id=${gid}`)).s, 200); assert.equal((await up(b, jpg, `/api/group-photo?id=${gid}`)).s, 403);
a.say({ t: 'groupKick', id: gid, uid: c.uid, ban: true }); await c.until(m => m.t === 'groupGone' && m.id === gid); b.say({ t: 'groupAdd', id: gid, uids: [c.uid] }); await wait(120); assert(!a.log.findLast(m => m.t === 'group').group.members.some(m => m.uid === c.uid), 'banned stays out'); a.say({ t: 'groupUnban', id: gid, uid: c.uid }); await wait(80); a.say({ t: 'groupAdd', id: gid, uids: [c.uid] }); await c.until(m => m.t === 'group' && m.group.banned.length === 0 && m.group.members.length === 3);
b.say({ t: 'msg', conv: gid, text: 'oops', cid: 'u1' }); const oops = (await a.until(m => m.t === 'msg' && m.msg.text === 'oops')).msg; a.say({ t: 'unsend', id: oops.id }); await wait(80); assert(!b.log.some(m => m.t === 'unsent')); b.say({ t: 'unsend', id: oops.id }); await a.until(m => m.t === 'unsent' && m.id === oops.id);
// a phone whose background connection was closed asks by itself
c.ws.close(); await wait(200); a.say({ t: 'msg', conv: pair(a, c), text: 'ghum theke otho', cid: 'm1' }); await wait(150); const miss = async v => (await post('/api/missed', { v }, c.token)).notices.map(n => [n.channel, n.body]); const l1 = await miss('9.9.9'); assert(l1.some(x => x[0] === 'messages' && x[1] === 'ghum theke otho')); assert(!(await miss('9.9.9')).length, 'only once'); const l2 = await miss('2.0.0'); assert(l2.length === 1 && l2[0][0] === 'updates', 'and about a new version'); assert(!(await miss('2.0.0')).length); assert.equal((await fetch(BASE + '/api/missed', { method: 'POST', body: '{}' })).status, 401); await c.open(); console.log('ok asking for news');
a.say({ t: 'groupLeave', id: gid }); await b.until(m => m.t === 'group' && m.group.owner === b.uid && m.group.members.find(x => x.uid === b.uid).admin); console.log('ok groups');

// ---------- Dead Zone: parties, looking for opponents, custom rooms, a match in its own object, what accounts reach, the owner's switch ----------
{
  const last = (p, t) => p.log.findLast(m => m.t === t), room = async (p, f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = last(p, 'fight')?.room; if (r !== undefined && f(r)) return r; await wait(20); } throw new Error('room: ' + f); };
  const F = (p, m) => p.say({ t: 'fight', ...m }), D = (p, m) => p.say({ t: 'dz', ...m }), join = r => new Phone(BASE.replace('http', 'ws') + r.arena).first, mine = async (p, f) => { for (let i = 0; i < 250; i++) { const m = p.log.findLast(x => x.t === 'dz' && x.me)?.me; if (m && f(m)) return m; await wait(20); } throw new Error('card: ' + f); };
  const old22 = await client('Majhari' + tag, '2.2.0'); a.say({ t: 'friend', uid: old22.uid, do: 'add' }); await old22.until(m => m.t === 'rel'); old22.say({ t: 'friend', uid: a.uid, do: 'accept' }); await a.until(m => m.t === 'rel' && m.user.id === old22.uid && m.rel === 'friend');
  clear(a, b, c, d, old, old22);

  // a party: nonsense is made harmless, only the leader decides
  F(a, { do: 'make', kind: 'nope', rules: {}, open: true }); F(a, { do: 'make', kind: 'squad', rules: { size: '__proto__', mission: 'constructor', weather: 5, level: null, evil: 1 }, open: false }); const r1 = await room(a, r => r);
  assert(/^\d{5}$/.test(r1.code)); assert.deepEqual([r1.rules.size, r1.rules.mission, r1.rules.weather, r1.rules.level, 'evil' in r1.rules, r1.status, r1.players[0].style.hero], ['squad', 'zone', 'auto', 'normal', false, 'lobby', 'rafi']);
  await wait(100); assert.equal(last(b, 'fights').list[0].code, '', 'friends see the party without its code'); assert(!last(d, 'fights')?.list.length, 'strangers do not see it'); for (const o of [old, old22]) assert(!o.log.some(m => ['fight', 'fights', 'dz'].includes(m.t)), 'an older phone hears nothing of it');
  F(old22, { do: 'join', code: r1.code }); await err(old22, 'need_update'); old.say({ t: 'join', code: r1.code }); await err(old, 'need_update'); F(d, { do: 'join', code: '00000' }); await err(d, 'no_table');
  F(b, { do: 'join', code: r1.code }); F(d, { do: 'join', code: r1.code }); await room(a, r => r.players.length === 3); F(b, { do: 'set', rules: { mission: 'night' } }); F(b, { do: 'start' }); F(b, { do: 'kick', uid: d.uid }); F(b, { do: 'lead', uid: b.uid }); await wait(100); assert.deepEqual([last(a, 'fight').room.rules.mission, last(a, 'fight').room.status, last(a, 'fight').room.players.length, last(a, 'fight').room.host], ['zone', 'lobby', 3, a.uid], 'only the leader decides');
  F(a, { do: 'kick', uid: d.uid }); await err(d, 'kicked'); clear(d); F(d, { do: 'join', code: r1.code }); await err(d, 'shut_out'); F(a, { do: 'share', convs: [pair(a, b)] }); assert.equal((await b.until(m => m.t === 'msg' && m.msg.kind === 'invite' && m.msg.text === r1.code)).msg.from, a.uid);
  F(b, { do: 'say', text: 'ami ready' }); assert.equal((await a.until(m => m.t === 'fightSay')).text, 'ami ready'); F(d, { do: 'say', text: 'uninvited' }); F(b, { do: 'emo', i: 2 }); F(b, { do: 'emo', i: 99 }); F(b, { do: 'emo', i: 6 }); await a.until(m => m.t === 'fightSay' && m.emo === 6); assert(!a.log.some(m => m.t === 'fightSay' && (m.emo === 2 || m.emo === 99)), 'an emote that is not open yet stays closed'); assert(!a.log.some(m => m.text === 'uninvited'));
  a.say({ t: 'voice', ch: `dz:${r1.id}:all`, mic: true, cam: false }); await b.until(m => m.t === 'voice' && m.ch === `dz:${r1.id}:all`); clear(c); c.say({ t: 'voice', ch: `dz:${r1.id}:all`, mic: true, cam: false }); await wait(150); assert(!a.log.findLast(m => m.t === 'voice').members.some(m => m.uid === c.uid), 'no listening from outside');

  // looking for opponents: two parties meet, somebody with another wish does not
  F(a, { do: 'set', rules: { size: 'duo', mission: 'classic', zone: 'fast' } }); await room(b, r => r.rules.size === 'duo'); clear(a); F(a, { do: 'start' }); await err(a, 'not_ready'); F(b, { do: 'ready', on: true }); await room(a, r => r.players.find(p => p.uid === b.uid)?.ready); F(a, { do: 'start' }); const look = await room(a, r => r.status === 'finding'); assert(look.found === 2 && look.left > 0);
  F(c, { do: 'make', kind: 'squad', rules: { size: 'duo', mission: 'classic' }, open: true }); await room(c, r => r?.kind === 'squad'); F(c, { do: 'start' }); await room(a, r => r.found === 3); F(c, { do: 'cancel' }); await room(a, r => r.found === 2); F(c, { do: 'start' }); const ra = await room(a, r => r.arena, 20_000), rb = await room(b, r => r.arena), rc = await room(c, r => r.arena); assert.equal(new Set([ra, rb, rc].map(r => r.arena.split('?')[0])).size, 1, 'all in one match'); assert.equal(new Set([ra, rb, rc].map(r => r.arena)).size, 3, 'everybody has his own ticket'); assert(ra.voice === rb.voice && rc.voice !== ra.voice, 'a talk channel for each team');
  assert.equal((await new Phone(BASE.replace('http', 'ws') + ra.arena.replace(/k=.*/, 'k=wrong')).first).gone, 'no', 'no way in without a ticket');
  const x = await join(ra), y = await join(rb), z = await join(rc), S = x.hello.set.seats, seat = u => S.find(s => s.uid === u.uid); assert(S.length >= 40 && S.length <= 50 && S.filter(s => !s.bot).length === 3); assert(seat(a).team === seat(b).team && seat(a).team !== seat(c).team); assert(S.filter(s => s.bot).every(s => s.uid === null && s.name), 'stand-ins are marked as such');
  for (const bad of [[null], ['s', {}, [], null], ['h', 'ak', [[1, 2, 3]]], ['get', -5], ['throw', 'constructor', 'x'], ['job', '__proto__', 1e99], ['use', 'toString'], ['@s', 100, 1, 1, [0, 0, 1]], ['fit', 0, 'constructor'], [['x']], ['pin', { x: 1 }], ['drop', '__proto__', 5]]) x.say(...bad); x.w.send(new Uint8Array(3)); x.w.send(new Uint8Array(900).fill(255)); x.w.send('text'); await wait(200); x.ask(); x.flush(); await wait(200); assert(x.rtt > 0 && !x.closed, 'nonsense changes nothing');
  for (const p of [x, y, z]) p.say('ready'); assert((await x.until(m => m[0] === 'go'))[1] > 20_000); x.say('say', 'ashchi', 0); await y.until(m => m[0] === 'say' && m[2] === 'ashchi'); x.say('say', 'shobai', 1); await z.until(m => m[0] === 'say' && m[2] === 'shobai'); assert(!z.tells.some(m => m[2] === 'ashchi'), 'the team speaks among itself');
  a.say({ t: 'switch', what: 'chat', off: true }); await wait(150); x.say('say', 'chup', 0); await wait(250); assert(!y.tells.some(m => m[2] === 'chup'), 'the chat switch counts here too'); a.say({ t: 'switch', what: 'chat', off: false }); for (const p of [x, y, z]) p.say('skip'); await x.until(m => m[0] === 'began', 4000);
  a.say({ t: 'voice', ch: ra.voice, mic: true, cam: false }); await b.until(m => m.t === 'voice' && m.ch === ra.voice); clear(c); c.say({ t: 'voice', ch: ra.voice, mic: true, cam: false }); await wait(150); assert(!c.log.some(m => m.t === 'voice' && m.ch === ra.voice && m.members.length), 'the other team cannot listen');
  x.pos = { x: 10, y: 380, z: 20 }; x.flush([x.me()]); await wait(400); assert(Math.abs(y.men.get(x.slot).x - 10) < 0.1, 'places travel'); await x.until(m => m[0] === 'lead'); x.w.close(); await wait(200); const back = await join(ra); assert.deepEqual([back.hello.slot, Math.round(back.hello.pos[0])], [x.slot, 10], 'one can come back'); assert.equal((await room(a, () => true)).status, 'playing');
  F(b, { do: 'leave' }); await back.until(m => m[0] === 'left' && m[1] === y.slot); await room(b, r => r === null); await wait(100); assert.equal(y.gone, 'left'); F(a, { do: 'kick', uid: c.uid }); await err(c, 'kicked'); await back.until(m => m[0] === 'left' && m[1] === z.slot); F(a, { do: 'leave' }); await room(a, r => r === null);
  const card = await mine(a, () => true).catch(() => null); void card;

  // a custom room: chosen teams, somebody who only watches, a winner, and what stays of it
  clear(a, b, c, d); F(a, { do: 'make', kind: 'custom', rules: { mission: 'classic', bots: false, zombies: false }, open: true }); const q1 = await room(a, r => r?.kind === 'custom'); for (const p of [b, c]) F(p, { do: 'join', code: q1.code }); await room(a, r => r.players.length === 3 && new Set(r.players.map(p => p.team)).size === 3); F(c, { do: 'sit', on: true }); F(b, { do: 'team', team: 0 }); await room(a, r => r.players.find(p => p.uid === b.uid).team === 0 && r.players.find(p => p.uid === c.uid).sit); for (const p of [b, c]) F(p, { do: 'ready', on: true }); await room(a, r => r.players.filter(p => p.ready).length === 2); F(a, { do: 'start' }); await err(a, 'need_two'); F(b, { do: 'team', team: 4 }); await room(a, r => r.players.find(p => p.uid === b.uid).team === 4); F(a, { do: 'start' });
  const [qa, qb, qc] = [await room(a, r => r?.arena), await room(b, r => r?.arena), await room(c, r => r?.arena)], pa = await join(qa), pb = await join(qb), pc = await join(qc); assert.equal(pa.hello.set.seats.length, 3); assert(pc.hello.set.seats[pc.slot].sit); for (const p of [pa, pb]) p.say('ready'); await pa.until(m => m[0] === 'go'); for (const p of [pa, pb, pc]) p.say('skip'); await pa.until(m => m[0] === 'began', 4000);
  assert.equal(pa.hello.set.rules.gen, 6); assert.equal(pa.hello.stock.length, 16, 'shops with goods'); pa.say('buy', 0, 0); await pa.until(m => m[0] === 'nobuy' && m[1] === 'far'); pa.say('give', pb.slot, 100); pa.say('job', 'bring', pb.slot);
  pa.pos = { x: 0, y: 1, z: 300 }; pa.flush([pa.me()]); pc.say('eye', pa.slot); await wait(500); assert(Math.abs(pc.men.get(pa.slot).z - 300) < 0.2, 'who watches sees the one he looks at'); pa.say('emo', 9); await pc.until(m => m[0] === 'emo' && m[1] === pa.slot && m[2] === 9); await pa.until(m => m[0] === 'emo');
  D(a, { do: 'me' }); const before = await mine(a, () => true); clear(a, b, old, old22); F(b, { do: 'leave' }); const over = await pa.until(m => m[0] === 'over'); assert.equal(over[2].length, 2, 'who watches is not in the result'); const won = await a.until(m => m.t === 'match' && m.match.game === 'jhor'); assert.equal(won.match.rows.length, 2); assert(won.stats.find(s => s.game === 'jhor').won === 1, 'the win is counted'); const now = await mine(a, m => m.n.wins === before.n.wins + 1); assert(now.xp > before.xp && now.past[0].win && now.past[0].place === 1 && now.rp === before.rp, 'experience, but no rank points from a private room'); await room(a, r => r.status === 'lobby' && r.players.length === 2); assert(!old.log.some(m => m.t === 'match') && !old22.log.some(m => m.t === 'fight'));
  await b.until(m => m.t === 'dz' && m.me?.n.matches === 2 && !m.me.n.wins); F(a, { do: 'leave' }); F(c, { do: 'leave' }); await room(c, r => r === null);

  // looks, buttons, the list of the best
  clear(a, b, c, d); D(a, { do: 'style', style: { hero: 'mim', topC: 0x9a3b2e, top: 'fkameez', low: 'fcamo', evil: 1, skin: 99 } }); const st = (await mine(a, m => m.style.hero === 'mim')).style; assert(st.topC === 0x9a3b2e && st.top === 'fkameez' && !('evil' in st) && !('skin' in st) && !('low' in st), 'only what exists and is unlocked'); D(a, { do: 'style', style: { hero: 'tuli' } }); await mine(a, m => m.style.hero === 'rafi'); D(a, { do: 'style', style: null }); D(a, { do: 'keys', keys: { fire: [1, 2] } }); D(a, { do: 'keys', keys: 'x'.repeat(20_000) }); D(a, { do: 'me' }); await mine(a, m => m.keys?.fire?.[1] === 2);
  // the profile he arranges himself, and congratulations that come only once
  clear(a, b); D(a, { do: 'face', face: { back: 'dawn', frame: 'legend', title: 'new', pose: 6, gun: 'm4', badges: ['first', 'zed200', 'first'], nums: ['kd', 'heads', 'dmg', 'evil'], line: '  Ami <b>boss</b>  ' + 'x'.repeat(200) } }); const fc = (await mine(a, m => m.face?.gun === 'm4')).face; assert.deepEqual([fc.back, fc.frame, fc.title, fc.pose, fc.badges, fc.nums], ['yard', 'plain', 'new', 6, ['first'], ['kd', 'heads', 'dmg']]); assert(fc.line.length <= 80 && fc.line.startsWith('Ami')); D(b, { do: 'who', uid: a.uid }); assert.deepEqual((await b.until(m => m.t === 'dz' && m.who)).who.face, fc, 'friends see it the same way');
  { const m0 = await mine(a, () => true); D(a, { do: 'shown', lv: 99 }); const m1 = await mine(a, m => m.shown > m0.shown || m0.shown > 1); clear(a); D(a, { do: 'shown', lv: 1 }); D(a, { do: 'shown', lv: 'x' }); D(a, { do: 'me' }); const m2 = await mine(a, () => true); assert(m1.shown >= m0.shown && m2.shown === m1.shown && m2.shown < 99, 'seen presents stay seen, and nobody skips ahead'); } clear(b);
  D(b, { do: 'who', uid: a.uid }); const who = (await b.until(m => m.t === 'dz' && m.who)).who; assert(who.uid === a.uid && !('keys' in who) && who.n.wins >= 1); D(b, { do: 'who', uid: 'nobody' }); D(d, { do: 'board', all: false }); assert.equal((await d.until(m => m.t === 'dzBoard')).list.length, 0); clear(d); D(d, { do: 'board', all: true }); assert((await d.until(m => m.t === 'dzBoard')).list.some(x => x.uid === a.uid));

  // the owner: stops a room, turns the game off for everybody
  clear(a, b, c, d); F(c, { do: 'make', kind: 'squad', rules: { size: 'solo', mission: 'bomb' }, open: true }); await room(c, r => r); F(c, { do: 'start' }); const rn = await room(c, r => r.arena), pn = await join(rn); assert(pn.hello.set.seats.every(s => s.team === 0), 'all on one side against the town'); a.say({ t: 'admin' }); assert((await a.until(m => m.t === 'admin' && m.info.fights?.some(f => f.id === rn.id)))); F(b, { do: 'close', id: rn.id }); await wait(100); assert(last(c, 'fight').room); F(a, { do: 'close', id: rn.id }); await err(c, 'closed'); await room(c, r => r === null); await wait(400); assert(pn.tells.some(m => m[0] === 'over') || pn.closed);
  a.say({ t: 'switch', what: 'zone', off: true }); await wait(100); clear(c); F(c, { do: 'make', kind: 'squad', rules: {}, open: true }); await err(c, 'off_games'); a.say({ t: 'switch', what: 'zone', off: false }); await wait(50); clear(c); F(c, { do: 'make', kind: 'squad', rules: { mission: 'night' }, open: true }); await room(c, r => r); F(c, { do: 'start' }); const rz = await room(c, r => r.arena), pz = await join(rz); a.say({ t: 'switch', what: 'zone', off: true }); await pz.until(m => m[0] === 'over'); await room(c, r => r.status === 'lobby'); a.say({ t: 'switch', what: 'zone', off: false }); F(c, { do: 'leave' }); await room(c, r => r === null);
  a.say({ t: 'friend', uid: old22.uid, do: 'remove' }); old22.ws.close(); await wait(100); clear(a, b, c, d); console.log('ok dead zone');
}

// ---------- block, and the owner's powers ----------
b.say({ t: 'friend', uid: c.uid, do: 'block' }); await c.until(m => m.t === 'rel' && m.user.id === b.uid && m.rel === null); c.say({ t: 'friend', uid: b.uid, do: 'add' }); c.say({ t: 'msg', conv: pair(b, c), text: 'why', cid: 'z' }); await wait(120); assert(!b.log.some(m => m.t === 'msg' && m.msg.text === 'why')); assert(b.log.findLast(m => m.t === 'rel' && m.user.id === c.uid).rel === 'blocked'); b.say({ t: 'friend', uid: c.uid, do: 'unblock' });
b.say({ t: 'ban', uid: d.uid, on: true }); b.say({ t: 'admin' }); await wait(120); assert(!b.log.some(m => m.t === 'admin') && d.ws.readyState === 1, 'only the owner may'); d.say({ t: 'report', id: ch1.post.id }); await d.until(m => m.t === 'ok' && m.code === 'reported');
a.say({ t: 'admin' }); const ai = (await a.until(m => m.t === 'admin')).info; assert(ai.people >= 4 && ai.open && ai.reports.length === 1 && ai.size > 0); a.say({ t: 'ban', uid: d.uid, on: true }); await d.until(m => m.t === 'logout' && m.why === 'banned'); assert.equal((await post('/api/login', { name: 'Dip' + tag, pin: '4321' })).error, 'banned'); a.say({ t: 'ban', uid: d.uid, on: false }); await wait(80); assert.equal((await post('/api/login', { name: 'Dip' + tag, pin: '4321' })).s, 200);
a.say({ t: 'signup', open: false, code: 'secret9' }); await wait(80); assert.equal((await post('/api/signup', { name: 'Late' + tag, pin: '1234', code: 'nope' })).error, 'code_wrong'); assert.equal((await post('/api/signup', { name: 'Late' + tag, pin: '1234', code: 'Secret9' })).s, 200); a.say({ t: 'signup', open: true, code: '' }); a.say({ t: 'news', text: 'Eid match tonight' }); await c.until(m => m.t === 'note' && m.note.kind === 'news'); b.say({ t: 'create', game: 'rummy', opts: {} }); await wait(120); a.say({ t: 'closeTable', code: b.room.code }); await b.until(m => m.t === 'err' && m.code === 'closed');
console.log('ok owner');

// ---------- results of matches by hotspot, sent afterwards ----------
{ const hot = (k, x = {}) => ({ id: 1, key: 'abcdefgh2345678' + k, lan: true, game: 'jhor', at: Date.now() - 36e5, winners: 1, rows: [{ name: 'Asha', uid: a.uid, score: 5e9, kills: 3, dmg: 100 }, { name: '<b>' + 'x'.repeat(90), uid: null, score: 1 }], ...x }), again = async x => { x.ws.close(); await wait(150); x.log = []; await x.open(); return x.hello; }, xpOf = async () => { a.log = a.log.filter(m => m.t !== 'dz'); a.say({ t: 'dz', do: 'me' }); return (await a.until(m => m.t === 'dz' && m.me)).me; };
const was = await xpOf(), n0 = a.hello.stats?.length, top = async () => { b.log = b.log.filter(m => m.t !== 'board'); b.say({ t: 'board', week: true }); return JSON.stringify((await b.until(m => m.t === 'board')).rows); }, t1 = await top();
a.say({ t: 'hotspot', list: [hot('a'), hot('a'), hot('b', { game: 'rummy' }), hot('c', { rows: [{ name: 'Bappi', uid: b.uid, score: 1 }] }), hot('d', { at: Date.now() - 90 * 864e5 }), hot('e', { game: '__proto__' }), { key: 'x' }, null, hot('f', { at: Date.now() + 864e5 })] }); a.say({ t: 'hotspot', list: 'nonsense' }); await wait(200); let hh = (await again(a)).matches.filter(m => m.lan); assert.deepEqual(hh.map(m => m.key.at(-1)).sort(), ['a', 'b']); assert(hh.every(m => m.id < 0 && m.rows[0].score <= 99_999 && m.rows[1].name.length <= 24));
a.say({ t: 'hotspot', list: [hot('a')] }); await wait(100); assert.equal((await again(a)).matches.filter(m => m.lan).length, 2, 'sent twice counts once'); let now = await xpOf(); assert.equal(now.xp - was.xp, 8); assert.equal(now.rp, was.rp, 'no rank points'); assert.equal(await top(), t1, 'not in the list of the best');
a.say({ t: 'hotspot', list: Array.from({ length: 20 }, (_, i) => hot('ghijkmnpqrstuvwxyz23'[i])) }); await wait(200); now = await xpOf(); assert.equal(now.xp - was.xp, 40, 'at most five a day bring experience'); void n0; assert.equal((await again(b)).matches.filter(m => m.lan).length, 0, 'nobody else gets a word of it'); console.log('ok hotspot results: history only, once, little experience'); }

for (const bad of ['{', '5', 'null', '{"t":"join"}', '{"t":"msg"}', '{"t":"act","a":null}', '{"t":"create","game":"__proto__"}', '{"t":"kick","seat":"x"}', '{"t":"call","to":{}}', '{"t":"read","conv":5,"id":1}', '{"t":"voice","ch":5}', '{"t":"watch"}', '{"t":"say"}', '{"t":"account"}', '{"t":"opts","opts":null}', '{"t":"friend"}', '{"t":"find"}', '{"t":"post"}', '{"t":"like","id":{}}', '{"t":"comment"}', '{"t":"newGroup"}', '{"t":"nick","conv":5}', '{"t":"feed"}', '{"t":"who","uid":[]}', '{"t":"take"}', '{"t":"groupAdd","id":"x"}', '{"t":"allowTalk"}', '{"t":"share"}', '{"t":"askPlay"}', '{"t":"letPlay"}', '{"t":"likeComment"}', '{"t":"comment","id":1,"text":"x","to":{}}', '{"t":"switch"}', '{"t":"groupCode","code":"hacked"}']) c.ws.send(bad);
await wait(300); c.say({ t: 'msg', conv: pair(a, c), text: 'still here', cid: '9' }); await a.until(m => m.t === 'msg' && m.msg.text === 'still here'); console.log('ok bad input');
await post('/api/delete', {}, c.token); await a.until(m => m.t === 'gone' && m.uid === c.uid); console.log('ok delete account');
process.exit(0);
