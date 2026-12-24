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
    c.ws.binaryType = 'arraybuffer'; c.ws.onopen = () => c.say({ t: 'auth', token: r.token, active, v: '9.9.9' });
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
const phone = { log: [] }; phone.open = () => new Promise(ok => { phone.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws'); phone.ws.onopen = () => phone.ws.send(JSON.stringify({ t: 'auth', token: b.token, bg: true, v: '9.9.9' })); phone.ws.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); phone.log.push(m); if (m.t === 'ready') ok(); }; });
await phone.open(); b.say({ t: 'account', account: { lang: 'en', msgs: true, calls: true, games: false, showOnline: true } }); await wait(100);
a.say({ t: 'msg', conv: dm, text: 'while open', cid: 'p0' }); await wait(200); assert.equal(phone.log.length, 1, 'no notice while the app is open: ' + JSON.stringify(phone.log));
b.say({ t: 'active', on: false }); await wait(150); assert(!(await (async () => { const m = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid); return m.user.online; })()), 'background connection is not online');
a.say({ t: 'msg', conv: dm, text: 'ping!', cid: 'p1' }); a.say({ t: 'call', to: b.uid, video: false }); await wait(300);
assert(phone.log.some(m => m.t === 'notice' && m.body === 'ping!' && m.open === 'chat:' + dm)); assert(phone.log.some(m => m.channel === 'calls' && m.body.startsWith('Calling you')));
const rc = a.log.findLast(m => m.t === 'call' && m.call); a.say({ t: 'hangup', id: rc.call.id }); await wait(200); assert(phone.log.some(m => m.t === 'unnotice' && m.tag === 'call')); assert(phone.log.some(m => m.body === 'Missed call'));
phone.ws.close(); await wait(200); a.say({ t: 'msg', conv: dm, text: 'phone was off', cid: 'p2' }); await wait(200); phone.log = []; await phone.open(); await wait(200);
assert.deepEqual(phone.log.filter(m => m.t === 'notice').map(m => m.body), ['phone was off'], 'catches up once, without repeats'); phone.ws.close();
b.say({ t: 'account', account: { lang: 'bn', showOnline: false } }); b.say({ t: 'active', on: true }); await wait(200); const hid = a.log.findLast(m => m.t === 'user' && m.user.id === b.uid).user; assert(!hid.online && hid.lastSeen === 0, 'hidden status stays hidden');
b.say({ t: 'account', account: { lang: 'bn' } }); console.log('ok phone notifications');

const { cbLegal } = await import('../shared/callbridge'), { actor, teach } = await import('../shared/table');
async function playOut(players) {
  const t = Date.now();
  while (Date.now() - t < 240000) {
    for (const p of players) {
      const r = p.room; if (!r?.view) continue; const v = r.view;
      assert(!r.seats.some(x => x.uid && x.away), `${v.kind}: a player who answers at once ran out of time in "${v.phase}"`);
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
const ch = 'room:' + code; a.say({ t: 'voice', ch, mic: true, cam: false }); d.say({ t: 'voice', ch, mic: true, cam: false }); await wait(200); assert(!a.log.some(m => m.t === 'voice' && m.members.some(x => x.uid === d.uid)), 'no voice before permission');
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

// ---------- feed ----------
const up = async (p, bytes, path = '/api/file') => { const r = await fetch(BASE + path, { method: 'POST', headers: { authorization: `Bearer ${p.token}` }, body: new Uint8Array(bytes) }); return { s: r.status, ...(await r.json()) }; };
const jpg = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1], webm = [0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]; const pic = (await up(a, jpg)).id; assert(pic); assert.equal((await up(a, [60, 115, 99, 114, 105, 112, 116, 62, 1, 1, 1, 1])).error, 'bad_file', 'no html as a picture');
const fr = await fetch(`${BASE}/api/file/${pic}`); assert.equal(fr.headers.get('content-type'), 'image/jpeg');
a.say({ t: 'post', text: 'only friends', image: `${pic}|800|600`, pub: false, kind: 'text' }); const p1 = await b.until(m => m.t === 'post' && m.post.text === 'only friends'); assert.deepEqual(p1.post.image, { id: pic, w: 800, h: 600 }); await wait(150); assert(!d.log.some(m => m.t === 'post'), 'a stranger does not get it');
d.say({ t: 'feed', scope: 'all', before: 0 }); assert.equal((await d.until(m => m.t === 'feed')).posts.length, 0); d.say({ t: 'like', id: p1.post.id, e: '🔥' }); d.say({ t: 'comments', id: p1.post.id }); assert.equal((await d.until(m => m.t === 'comments')).post, null, 'and cannot open it');
b.say({ t: 'post', text: 'stolen', image: `${pic}|1|1`, pub: true, kind: 'text' }); await wait(100); assert.equal(a.log.findLast(m => m.t === 'post' && m.post.text === 'stolen').post.image, null, "somebody else's picture is refused");
b.say({ t: 'like', id: p1.post.id, e: '❤️' }); const st1 = await a.until(m => m.t === 'postStat' && m.likes['❤️'] === 1); assert.equal(st1.mine, undefined); assert.equal((await b.until(m => m.t === 'postStat')).mine, '❤️'); await a.until(m => m.t === 'note' && m.note.kind === 'like');
b.say({ t: 'comment', id: p1.post.id, text: 'darun!' }); await a.until(m => m.t === 'comment' && m.comment.text === 'darun!'); await a.until(m => m.t === 'note' && m.note.kind === 'comment'); const cid = b.log.findLast(m => m.t === 'comment').comment.id; c.say({ t: 'uncomment', id: cid }); await wait(100); assert(!a.log.some(m => m.t === 'commentGone')); a.say({ t: 'uncomment', id: cid }); await b.until(m => m.t === 'commentGone');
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
a.say({ t: 'groupLeave', id: gid }); await b.until(m => m.t === 'group' && m.group.owner === b.uid && m.group.members.find(x => x.uid === b.uid).admin); console.log('ok groups');

// ---------- block, and the owner's powers ----------
b.say({ t: 'friend', uid: c.uid, do: 'block' }); await c.until(m => m.t === 'rel' && m.user.id === b.uid && m.rel === null); c.say({ t: 'friend', uid: b.uid, do: 'add' }); c.say({ t: 'msg', conv: pair(b, c), text: 'why', cid: 'z' }); await wait(120); assert(!b.log.some(m => m.t === 'msg' && m.msg.text === 'why')); assert(b.log.findLast(m => m.t === 'rel' && m.user.id === c.uid).rel === 'blocked'); b.say({ t: 'friend', uid: c.uid, do: 'unblock' });
b.say({ t: 'ban', uid: d.uid, on: true }); b.say({ t: 'admin' }); await wait(120); assert(!b.log.some(m => m.t === 'admin') && d.ws.readyState === 1, 'only the owner may'); d.say({ t: 'report', id: ch1.post.id }); await d.until(m => m.t === 'ok' && m.code === 'reported');
a.say({ t: 'admin' }); const ai = (await a.until(m => m.t === 'admin')).info; assert(ai.people >= 4 && ai.open && ai.reports.length === 1 && ai.size > 0); a.say({ t: 'ban', uid: d.uid, on: true }); await d.until(m => m.t === 'logout' && m.why === 'banned'); assert.equal((await post('/api/login', { name: 'Dip' + tag, pin: '4321' })).error, 'banned'); a.say({ t: 'ban', uid: d.uid, on: false }); await wait(80); assert.equal((await post('/api/login', { name: 'Dip' + tag, pin: '4321' })).s, 200);
a.say({ t: 'signup', open: false, code: 'secret9' }); await wait(80); assert.equal((await post('/api/signup', { name: 'Late' + tag, pin: '1234', code: 'nope' })).error, 'code_wrong'); assert.equal((await post('/api/signup', { name: 'Late' + tag, pin: '1234', code: 'Secret9' })).s, 200); a.say({ t: 'signup', open: true, code: '' }); a.say({ t: 'news', text: 'Eid match tonight' }); await c.until(m => m.t === 'note' && m.note.kind === 'news'); b.say({ t: 'create', game: 'rummy', opts: {} }); await wait(120); a.say({ t: 'closeTable', code: b.room.code }); await b.until(m => m.t === 'err' && m.code === 'closed');
console.log('ok owner');

for (const bad of ['{', '5', 'null', '{"t":"join"}', '{"t":"msg"}', '{"t":"act","a":null}', '{"t":"create","game":"__proto__"}', '{"t":"kick","seat":"x"}', '{"t":"call","to":{}}', '{"t":"read","conv":5,"id":1}', '{"t":"voice","ch":5}', '{"t":"watch"}', '{"t":"say"}', '{"t":"account"}', '{"t":"opts","opts":null}', '{"t":"friend"}', '{"t":"find"}', '{"t":"post"}', '{"t":"like","id":{}}', '{"t":"comment"}', '{"t":"newGroup"}', '{"t":"nick","conv":5}', '{"t":"feed"}', '{"t":"who","uid":[]}', '{"t":"take"}', '{"t":"groupAdd","id":"x"}', '{"t":"allowTalk"}', '{"t":"groupCode","code":"hacked"}']) c.ws.send(bad);
await wait(300); c.say({ t: 'msg', conv: pair(a, c), text: 'still here', cid: '9' }); await a.until(m => m.t === 'msg' && m.msg.text === 'still here'); console.log('ok bad input');
await post('/api/delete', {}, c.token); await a.until(m => m.t === 'gone' && m.uid === c.uid); console.log('ok delete account');
process.exit(0);
