// Plaxo and Dead Zone of one account side by side, against an empty server: node test/twoapps.e2e.mjs [url]
import assert from 'node:assert/strict';
const BASE = process.argv[2] ?? 'http://localhost:8787', wait = ms => new Promise(r => setTimeout(r, ms));
const post = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })).json();
const line = async (token, auth) => { const l = { log: [] }, w = l.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws'); l.say = m => w.send(JSON.stringify(m)); l.until = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(15)) { const m = l.log.find(f); if (m) return m; } throw new Error(`timed out waiting for ${f}`); };
  w.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); l.log.push(m); if (m.ack && !l.deaf) l.say({ t: 'got', ack: m.ack }); }; await new Promise(ok => (w.onopen = ok)); l.say({ t: 'auth', token, active: !auth?.bg, v: '9.9.9', ...auth }); await l.until(m => m.t === (auth?.bg ? 'ready' : 'hello')); l.close = async () => { w.close(); await wait(150); }; return l; };
const notes = l => l.log.filter(m => m.t === 'notice' && m.channel !== 'updates'), clear = (...l) => l.forEach(x => (x.log = []));

// ---- each app asks for its own file ----
for (const [k, file] of [['', 'Plaxo.apk'], ['?k=dz', 'Dead-Zone.apk'], ['?k=pc', 'Plaxo-Setup.exe'], ['?k=dzpc', 'Dead-Zone-Setup.exe'], ['?k=__proto__', 'Plaxo.apk']]) { const to = (await fetch(`${BASE}/app${k}`, { redirect: 'manual' })).headers.get('location'); assert(to.endsWith('/' + file), `${k} -> ${to}`); }
console.log('ok   every app gets its own file');

const ta = (await post('/api/signup', { name: 'Tawhid', pin: '4321' })), tb = (await post('/api/signup', { name: 'Rafi', pin: '4321' }));
let a = await line(ta.token), b = await line(tb.token); const conv = [ta.uid, tb.uid].sort().join(':');
b.say({ t: 'friend', uid: ta.uid, do: 'add' }); await a.until(m => m.t === 'rel'); a.say({ t: 'friend', uid: tb.uid, do: 'accept' }); await b.until(m => m.t === 'rel' && m.rel === 'friend'); assert(!a.log.find(m => m.t === 'hello').zoneApp);

// ---- the phone with both apps ----
const plaxo = await line(ta.token, { bg: true }), zone = await line(ta.token, { bg: true, app: 'dz' }); await a.until(m => m.t === 'zoneApp'); await a.close();
b.say({ t: 'fight', do: 'make', kind: 'squad', rules: {}, open: false }); const room = (await b.until(m => m.t === 'fight' && m.room)).room, invite = () => b.say({ t: 'fight', do: 'share', convs: [conv] });
b.say({ t: 'msg', conv, text: 'kire', cid: '1' }); await plaxo.until(m => m.t === 'notice' && m.body === 'kire'); await wait(200); assert.equal(notes(zone).length, 0, 'a message belongs to Plaxo');
clear(plaxo, zone); invite(); const n = await zone.until(m => m.t === 'notice'); assert.equal(n.open, `join:${room.code}`); await wait(5600); assert.equal(notes(plaxo).length, 0, 'an invitation belongs to Dead Zone, once'); assert.equal(notes(zone).length, 1);
b.say({ t: 'call', to: ta.uid, video: false }); await plaxo.until(m => m.t === 'notice' && m.channel === 'calls'); await wait(100); assert(!notes(zone).some(m => m.channel === 'calls')); b.say({ t: 'hangup', id: (await b.until(m => m.t === 'call' && m.call)).call.id }); await wait(200);
clear(plaxo, zone); zone.deaf = true; invite(); await zone.until(m => m.t === 'notice'); await plaxo.until(m => m.t === 'notice', 7000); console.log('ok   invitations go to Dead Zone, the rest to Plaxo, and to Plaxo when Dead Zone does not answer');
await zone.close(); clear(plaxo); invite(); assert.equal((await plaxo.until(m => m.t === 'notice')).open, `join:${room.code}`); await plaxo.close(); console.log('ok   with Plaxo alone it gets everything');
// both closed by Android, both ask now and then
b.say({ t: 'msg', conv, text: 'later', cid: '2' }); invite(); await wait(300); const z = await post('/api/missed', { v: '9.9.9', app: 'dz' }, ta.token), p = await post('/api/missed', { v: '9.9.9' }, ta.token); assert.deepEqual(z.notices.map(x => x.open), [`join:${room.code}`]); assert(p.notices.some(x => x.body === 'later')); console.log('ok   news that is asked for');
const only = await line(ta.token, { bg: true, app: 'dz' }); clear(only); b.say({ t: 'call', to: ta.uid, video: false }); await only.until(m => m.t === 'notice' && m.channel === 'calls'); clear(b); b.say({ t: 'hangup', id: b.log.find(m => m.t === 'call')?.call?.id }); await only.close(); console.log('ok   without Plaxo a call rings in Dead Zone');

// ---- one match, two windows ----
await b.close(); a = await line(ta.token); const d = await line(ta.token); d.say({ t: 'dz', do: 'open', on: true }); clear(a, d); const go = l => l.say({ t: 'fight', do: 'enter', win: l === a ? 'aaaa' : 'dddd', force: false });
d.say({ t: 'fight', do: 'make', kind: 'custom', rules: { mission: 'classic', bots: true }, open: false }); await d.until(m => m.t === 'fight' && m.room); d.say({ t: 'fight', do: 'start' }); await d.until(m => m.t === 'fight' && m.room?.arena, 15000);
go(d); assert((await d.until(m => m.t === 'fightGo')).ok); go(a); assert(!(await a.until(m => m.t === 'fightGo')).ok, 'the second window stays out'); clear(a, d);
a.say({ t: 'create', game: 'rummy', opts: {} }); assert.equal((await a.until(m => m.t === 'err')).code, 'in_match'); clear(a); a.say({ t: 'fight', do: 'make', kind: 'squad', rules: {}, open: false }); assert.equal((await a.until(m => m.t === 'err')).code, 'in_match'); await wait(200); assert(!d.log.some(m => m.t === 'fight' && !m.room), 'the match runs on');
clear(a, d); a.say({ t: 'fight', do: 'enter', win: 'aaaa', force: true }); assert((await a.until(m => m.t === 'fightGo')).ok); assert(!(await d.until(m => m.t === 'fightGo')).ok, 'moved over');
const again = await line(ta.token); assert.equal(again.log.find(m => m.t === 'fight').room.other, true); await again.close(); await d.close(); const back = await line(ta.token); assert.equal(back.log.find(m => m.t === 'fight').room.other, false); console.log('ok   one window plays, the other one leaves the match alone, on purpose it moves');
// cards in one app, Dead Zone in the other
a.say({ t: 'fight', do: 'leave' }); await wait(200); clear(a, back); a.say({ t: 'create', game: 'callbridge', opts: {} }); await a.until(m => m.t === 'room' && m.room); for (let i = 0; i < 3; i++) a.say({ t: 'bot' }); a.say({ t: 'start' }); await a.until(m => m.t === 'room' && m.room?.status === 'playing'); back.say({ t: 'fight', do: 'make', kind: 'squad', rules: {}, open: false }); assert.equal((await back.until(m => m.t === 'err')).code, 'in_cards'); await back.close(); clear(a); a.say({ t: 'fight', do: 'make', kind: 'squad', rules: {}, open: false }); await a.until(m => m.t === 'fight' && m.room); console.log('ok   the same for a card game');
console.log('ALL PASSED'); process.exit(0);
