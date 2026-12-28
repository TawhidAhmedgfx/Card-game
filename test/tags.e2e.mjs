// Tagging with @ against an empty server: node test/tags.e2e.mjs [url]
import assert from 'node:assert/strict';
const BASE = process.argv[2] ?? 'http://localhost:8787', wait = ms => new Promise(r => setTimeout(r, ms));
const post = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })).json();
const line = async (token, auth) => { const l = { log: [] }, w = l.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws'); l.say = m => w.send(JSON.stringify(m)); l.until = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(15)) { const m = l.log.find(f); if (m) return m; } throw new Error(`timed out waiting for ${f}`); };
  w.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); l.log.push(m); if (m.ack && !l.deaf) l.say({ t: 'got', ack: m.ack }); }; await new Promise(ok => (w.onopen = ok)); l.say({ t: 'auth', token, active: !auth?.bg, v: '9.9.9', ...auth }); await l.until(m => m.t === (auth?.bg ? 'ready' : 'hello')); l.close = async () => { w.close(); await wait(150); }; return l; };
const rings = l => l.log.filter(m => m.t === 'notice' && m.channel === 'social'), notes = l => l.log.filter(m => m.t === 'note').map(m => m.note), clear = (...l) => l.forEach(x => (x.log = []));
const T = {}; for (const n of ['Tawhid', 'Rafi', 'Rafi Ahmed', 'Sumon', 'রাফি']) T[n] = await post('/api/signup', { name: n, pin: '4321' });
const id = n => T[n].uid, a = await line(T.Tawhid.token), r = await line(T.Rafi.token), s = await line(T.Sumon.token); let ra = await line(T['Rafi Ahmed'].token);
const pals = async (x, y, ny) => { x.say({ t: 'friend', uid: id(ny), do: 'add' }); await y.until(m => m.t === 'rel'); }; await pals(a, r, 'Rafi'); r.say({ t: 'friend', uid: id('Tawhid'), do: 'accept' }); await a.until(m => m.t === 'rel' && m.rel === 'friend');

// ---- the list ----
const ask = async (q, more) => { clear(a); a.say({ t: 'tagFind', q, ...more }); return (await a.until(m => m.t === 'tagFound')).users.map(u => u.name); };
assert.equal((await ask(''))[0], 'Rafi', 'friends first'); assert(!(await ask('')).includes('Tawhid')); assert.deepEqual((await ask('raf')).sort(), ['Rafi', 'Rafi Ahmed']); assert.deepEqual(await ask('রা'), ['রাফি']); assert.deepEqual(await ask('%'), []); assert.deepEqual(await ask('_'), []); assert.deepEqual(await ask('sum'), ['Sumon']); console.log('ok   the list of names');

// ---- in a post ----
clear(a, r, ra, s); a.say({ t: 'post', text: 'Aj raat e khela @Rafi Ahmed ar @Rafi!', image: null, pub: true, kind: 'text', tags: [id('Rafi Ahmed'), id('Rafi')] });
const p = await s.until(m => m.t === 'post'); assert.deepEqual(p.post.tags, [{ uid: id('Rafi Ahmed'), name: 'Rafi Ahmed' }, { uid: id('Rafi'), name: 'Rafi' }]); assert.equal(p.users.length, 2);
for (const [l, n] of [[r, 'Rafi'], [ra, 'Rafi Ahmed']]) { const m = await l.until(m => m.t === 'note'); assert.deepEqual([m.note.kind, m.note.ref, m.user.name], ['tag', String(p.post.id), 'Tawhid'], n); } await wait(150); assert.equal(notes(r).length, 1); assert.equal(notes(s).length, 0); assert.equal(notes(a).length, 0);
a.say({ t: 'post', text: 'nije @Tawhid, mail me@Rafi.com, keu na @Nobody', image: null, pub: true, kind: 'text' }); const p2 = await s.until(m => m.t === 'post' && m.post.text.startsWith('nije')); await wait(150); assert.deepEqual(p2.post.tags.map(t => t.name), ['Tawhid']); assert.equal(notes(a).length + notes(r).length, 1, 'nobody hears about himself or an address'); console.log('ok   tags in a post, each hears it once');

// ---- in a comment: one note, not two ----
clear(a, r, ra, s); r.say({ t: 'comment', id: p.post.id, text: 'achi @Tawhid', tags: [id('Tawhid')] }); const c = await a.until(m => m.t === 'comment'); assert.deepEqual(c.comment.tags, [{ uid: id('Tawhid'), name: 'Tawhid' }]); await wait(200); assert.deepEqual(notes(a).map(n => n.kind), ['ctag']);
s.say({ t: 'comment', id: p.post.id, text: 'ar @rafi ahmed?', to: c.comment.id }); await ra.until(m => m.t === 'note'); await wait(150); assert.deepEqual([notes(ra), notes(r), notes(a)].map(l => l.at(l === a ? 0 : -1)?.kind), ['ctag', 'reply', 'comment']);
clear(a); a.say({ t: 'comments', id: p.post.id }); const all = await a.until(m => m.t === 'comments'); assert(all.list.every(x => x.tags?.length === 1) && all.post.tags.length === 2 && all.users.some(u => u.name === 'Rafi Ahmed')); console.log('ok   tags in comments');

// ---- a post for friends only ----
clear(a, r, s, ra); a.say({ t: 'post', text: 'gopon @Sumon', image: null, pub: false, kind: 'text' }); const g = await s.until(m => m.t === 'post'); assert.equal(g.post.pub, false); await s.until(m => m.t === 'note'); await wait(150); assert(!ra.log.some(m => m.t === 'post'), 'a stranger does not see it');
assert.deepEqual(await ask('ra', { post: g.post.id }), ['Rafi'], 'only who can see the post'); a.say({ t: 'comment', id: g.post.id, text: '@Rafi Ahmed dekho', tags: [id('Rafi Ahmed')] }); await wait(200); assert(!notes(ra).length); console.log('ok   friends-only posts stay with those who may see them');
// somebody who blocked me cannot be tagged
clear(a, s); s.say({ t: 'friend', uid: id('Tawhid'), do: 'block' }); await wait(150); a.say({ t: 'post', text: 'hey @Sumon', image: null, pub: true, kind: 'text', tags: [id('Sumon')] }); const no = await a.until(m => m.t === 'post' && m.post.text === 'hey @Sumon'); assert(!no.post.tags); assert(!notes(s).length); assert.deepEqual(await ask('sum'), []); s.say({ t: 'friend', uid: id('Tawhid'), do: 'unblock' }); console.log('ok   blocked is blocked');

// ---- on the phone, with the app closed ----
await ra.close(); let ph = await line(T['Rafi Ahmed'].token, { bg: true }); a.say({ t: 'post', text: 'kire @Rafi Ahmed koi tui', image: null, pub: true, kind: 'text' }); const n1 = await ph.until(m => m.t === 'notice' && m.channel === 'social'); assert.equal(n1.title, 'Tawhid'); assert.match(n1.body, /ট্যাগ করেছে: kire|Tagged you in a post: kire/); const pid = +n1.open.split(':')[2]; assert.equal(n1.open, `note:tag:${pid}`);
await ph.close(); ph = await line(T['Rafi Ahmed'].token, { bg: true }); await wait(200); assert.equal(rings(ph).length, 0, 'not a second time'); await ph.close();
// no connection at all: it comes later, once
r.say({ t: 'comment', id: pid, text: '@Rafi Ahmed ay', tags: [id('Rafi Ahmed')] }); await wait(200); const late = (await post('/api/missed', { v: '9.9.9' }, T['Rafi Ahmed'].token)).notices.filter(x => x.channel === 'social'); assert.deepEqual(late.map(x => [x.title, x.open]), [['Rafi', `note:ctag:${pid}`]]); assert.equal((await post('/api/missed', { v: '9.9.9' }, T['Rafi Ahmed'].token)).notices.filter(x => x.channel === 'social').length, 0);
a.say({ t: 'post', text: '@Rafi Ahmed abar', image: null, pub: true, kind: 'text' }); await wait(200); ph = await line(T['Rafi Ahmed'].token, { bg: true }); assert.equal(rings(ph).length, 1, 'after a dead line'); clear(ph);
// opening the post takes the notice off the phone
ra = await line(T['Rafi Ahmed'].token); ra.say({ t: 'comments', id: pid }); await ph.until(m => m.t === 'unnotice' && m.tag === `note:tag:${pid}`); clear(ph);
// in the app: a note inside, no ring on the phone, also not later
a.say({ t: 'post', text: '@Rafi Ahmed dekh', image: null, pub: true, kind: 'text' }); await ra.until(m => m.t === 'note' && m.note.kind === 'tag'); await ra.close(); await ph.close(); ph = await line(T['Rafi Ahmed'].token, { bg: true }); await wait(200); assert.equal(rings(ph).length, 0); console.log('ok   the phone rings when the app is closed, once');
// switched off in the settings
const off = await line(T['Rafi Ahmed'].token); off.say({ t: 'account', account: { social: false } }); await wait(100); await off.close(); clear(ph); a.say({ t: 'post', text: '@Rafi Ahmed chup', image: null, pub: true, kind: 'text' }); await wait(300); assert.equal(rings(ph).length, 0); await ph.close(); console.log('ok   the switch in the settings counts');

// ---- an older app ----
const old = await line(T['রাফি'].token, { v: '3.9.2' }); a.say({ t: 'post', text: '@রাফি dekh', image: null, pub: true, kind: 'text' }); assert.equal((await old.until(m => m.t === 'note')).note.kind, 'comment'); await old.close(); const old2 = await line(T['রাফি'].token, { v: '3.9.2' }); assert(old2.log.find(m => m.t === 'hello').notes.every(n => n.kind !== 'tag')); await old2.close(); console.log('ok   3.9.2 gets a note it knows');
// a deleted post takes its notes along
a.say({ t: 'unpost', id: p.post.id }); await wait(150); const r2 = await line(T.Rafi.token); assert(!r2.log.find(m => m.t === 'hello').notes.some(n => n.ref === String(p.post.id))); console.log('ok   deleted with the post');
for (const l of [a, r, s, r2]) l.ws.close(); console.log('ALL PASSED'); process.exit(0);
