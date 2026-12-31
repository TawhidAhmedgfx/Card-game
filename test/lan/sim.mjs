import { groundOfRules, worldFile } from '../../shared/dz/config.ts';
// The other phones in a hotspot, made of numbers only, for the test on the Android emulator (test/android.mjs bundles this with esbuild).
import { spawn, execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { randomBytes } from 'node:crypto';
import { LAN, LanHub } from '../../shared/lan.ts'; import { actor, GAMES } from '../../shared/table.ts'; import { cbBot } from '../../shared/callbridge.ts'; import { tnBot } from '../../shared/twentynine.ts'; import { tpBot } from '../../shared/teenpatti.ts'; import { brBot } from '../../shared/bridge.ts'; import { rmBot } from '../../shared/rummy.ts'; import { secureRng } from '../../shared/cards.ts'; import { readWorld } from '../../shared/dz/world.ts'; import { Phone } from '../phone.mjs';
export const V = JSON.parse(readFileSync('package.json', 'utf8')).version, wait = ms => new Promise(r => setTimeout(r, ms)); export { actor, GAMES };
const BOT = { callbridge: cbBot, twentynine: tnBot, teenpatti: tpBot, bridge: brBot, rummy: rmBot, marriage: rmBot }; export const move = v => BOT[v.kind](v, secureRng);
export const till = async (f, what, ms = 20_000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await f(); if (v) return v; await wait(40); } throw new Error(`timed out: ${what}`); };
const me = i => ({ id: `sim-${i}`, key: `key-of-${i}`, name: ['Ayon', 'Rakib', 'Sadia', 'Nabil'][i] ?? `P${i}`, color: i, pic: '', style: null, lv: 5 + i });
/** somebody who comes into the room of the app: he sees what he is sent, and plays by it */
export class Guest {
  constructor(i, door, code, v = V) { this.i = i; this.url = `ws://${door}/link?k=${code}`; this.v = v; this.log = []; this.uid = me(i).id; this.auto = false; }
  open() { return new Promise((ok, no) => { const w = this.w = new WebSocket(this.url); w.onerror = () => no(new Error('refused')); w.onopen = () => this.say({ t: 'lanHi', lan: LAN, v: this.v, me: me(this.i) }); w.onclose = () => { this.shut = true; clearInterval(this.k); }; this.shut = false; clearInterval(this.k); this.k = setInterval(() => this.say({ t: 'lanPing', ms: 5 }), 1500);
    w.onmessage = e => { const m = JSON.parse(e.data); this.log.push(m); if (m.t === 'lanNo') no(new Error(m.code)); if (m.t === 'lanYou') ok(this); if (m.t === 'room') { this.room = m.room; if (this.auto) setTimeout(() => this.turn(), 15); } if (m.t === 'fight') this.fight = m.room; if (m.t === 'lanHold') { this.held = m.on; if (!m.on && this.auto) setTimeout(() => this.turn(), 15); } }; }); }
  say(m) { if (this.w.readyState === 1) this.w.send(JSON.stringify(m)); } last(t) { return this.log.findLast(m => m.t === t); } leave() { this.say({ t: 'leave' }); clearInterval(this.k); }
  turn() { const v = this.room?.view; if (v && v.me >= 0 && !this.held && !this.room.hold && actor(v) === v.me) this.say({ t: 'act', a: move(v) }); }
  /** into the match of Dead Zone */
  async enter() { const f = await till(() => this.fight?.arena && this.fight, 'a match'); this.ph = await new Phone(this.url + '&a=' + new URLSearchParams(f.arena.split('?')[1]).get('k')).first; return this.ph; }
}
const world = (g = '') => { const raw = gunzipSync(readFileSync(`dzpack/${worldFile(g, 'world.bin.gz')}`)); return readWorld(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); };
/** Two against two: `by` goes to the others, who stand still and are weak from falling, round after round until it is over. */
export async function rounds(all, by, foes, ms = 240_000) {
  const W = world(groundOfRules(all[0].hello.set.rules)), k = setInterval(() => { for (const p of all) { const l = p.tells.filter(t => t[0] === 'in' && t[1] === p.slot); if (l.length !== p.seen) { p.seen = l.length; const m = l.at(-1); if (m) p.pos = { x: m[2], y: m[3], z: m[4] }; } p.flush([p.me()]); } }, 120), state = () => by.tells.findLast(m => m[0] === 'duel')?.[1], over = () => by.tells.some(m => m[0] === 'over');
  try { for (const p of all) p.say('ready'); for (const t = Date.now(); !over();) { if (Date.now() - t > ms) throw new Error('the rounds do not end: ' + JSON.stringify(state())); if (state()?.ph !== 'fight' || all.some(p => p.held)) { await wait(80); continue; }
    for (const v of foes) { const d = Math.hypot(v.pos.x - by.pos.x, v.pos.z - by.pos.z); if (d > 1.4) { const s = Math.min(d - 1.2, 0.5), x = by.pos.x + (v.pos.x - by.pos.x) / d * s, z = by.pos.z + (v.pos.z - by.pos.z) / d * s; by.pos = { x, y: W.land(x, z), z }; await wait(76); break; } for (let i = 0; i < 4; i++) v.say('fall', 60); by.say('hitm', v.slot, 1); await wait(450); } } return by.tells.findLast(m => m[0] === 'over'); } finally { clearInterval(k); }
}
/** A phone that opens a room: the real server of the app (Java) and the real hub, without a screen. */
export class Host {
  constructor(game, door, dir = 'dist', v = V) { this.game = game; this.door = door; this.dir = dir; this.v = v; this.code = String(1000 + Math.floor(Math.random() * 9000)); this.lines = new Set(); }
  async open(opts = {}) {
    const OUT = '/tmp/ta-lan', SRC = 'android/app/src/main/java/com/tawhidahmed/tashadda', secret = randomBytes(16).toString('hex'); mkdirSync(OUT, { recursive: true }); execFileSync('javac', ['-d', OUT, `${SRC}/LanServer.java`, `${SRC}/LanTunnel.java`, 'test/lan/Try.java'], { stdio: 'ignore' });
    const h = this.hub = new LanHub(this.code, me(0).id, this.game, this.v), p = this.p = spawn('java', ['-cp', OUT, 'com.tawhidahmed.tashadda.Try', 'host', this.code, secret, String(this.door), this.dir], { stdio: ['pipe', 'pipe', 'inherit'] }); let b = '';
    this.wire = { send: m => { if (m.t === 'room') { this.room = structuredClone(m.room); if (this.auto) setTimeout(() => this.turn(), 15); } }, close() {} }; h.hi(this.wire, { t: 'lanHi', lan: LAN, v: this.v, me: me(0) }); if (this.game === 'jhor') h.openFight(opts); else h.open(opts); this.k = setInterval(() => h.tick(), 100);
    p.stdin.write(JSON.stringify({ n: 'Ayon', c: 2, g: this.game, v: this.v, count: 1, id: me(0).id, lan: LAN }) + '\n'); return new Promise(ok => p.stdout.on('data', d => { b += d; const l = b.split('\n'); b = l.pop(); for (const x of l) if (x[0] === '{') { const e = JSON.parse(x); if (e.t === 'port') { this.port = e.port; ok(this); } else this.came(e, secret); } }));
  }
  came(e, secret) {
    const h = this.hub; if (e.t === 'want') { const w = new WebSocket(`ws://localhost:${this.port}/give/${e.id}?s=${secret}`), f = 'dist/' + e.a, d = existsSync(f) ? readFileSync(f) : null; let at = 0; const next = () => { if (d && at < d.length) { w.send(d.subarray(at, at + 65536)); at += 65536; } }; w.onopen = () => { w.send(d ? String(d.length) : ''); for (let i = 0; i < 16; i++) next(); }; w.onmessage = next; return; } if (e.t !== 'in') return;
    const w = new WebSocket(`ws://localhost:${this.port}/host/${e.id}?s=${secret}`); w.binaryType = 'arraybuffer'; this.lines.add(w); if (e.a) { const end = { send: d => w.readyState === 1 && w.send(d), close: () => w.close() }; w.onopen = () => h.ref ? h.ref.enter(end, e.a) : w.close(); w.onmessage = x => { if (typeof x.data !== 'string') h.ref?.hear(end, x.data); }; w.onclose = () => { this.lines.delete(w); h.ref?.drop(end); }; return; }
    let uid = null; const wire = { send: m => w.readyState === 1 && w.send(JSON.stringify(m)), close: () => setTimeout(() => w.close(), 60) }; w.onmessage = x => { const m = JSON.parse(x.data); if (m.t === 'lanHi') { if (!uid) uid = h.hi(wire, m); } else if (uid) h.hear(uid, m); }; w.onclose = () => { this.lines.delete(w); if (uid) h.lost(uid, wire); };
  }
  say(m) { this.hub.hear(me(0).id, structuredClone(m)); } turn() { const v = this.room?.view; if (v && actor(v) === v.me && !this.room.hold) this.say({ t: 'act', a: move(v) }); } town() { this.hub.ref.begin(world()); } cut() { for (const w of [...this.lines]) w.close(); } close() { clearInterval(this.k); this.hub.close(); setTimeout(() => this.p.kill(), 300); }
}
