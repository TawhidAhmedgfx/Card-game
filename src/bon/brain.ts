// How the animals think, and the course of a hunt. Runs on the phone of whoever leads the group (alone: on his own); the others get the result eight times a second.
import { AROUND, BEASTS, BEAST_IDS, LISTS, LIST_PAY, LIVES, ROUNDS, TIMES, toughness, type BeastId, type ModeId } from './rules';
import { CAMP, EDGE, type Land } from './land';
/** what an animal does: stands, walks, runs, bites, roars, is dead */
export type Act = 0 | 1 | 2 | 3 | 4 | 5; export const IDLE = 0, WALK = 1, RUN = 2, BITE = 3, HOWL = 4, DEAD = 5;
export interface Beast { id: number; k: BeastId; x: number; y: number; z: number; yaw: number; hp: number; max: number; act: Act; /** when this act began */ since: number }
interface Mind extends Beast { mood: 'calm' | 'stalk' | 'charge' | 'bite' | 'away' | 'flee'; until: number; next: number; to: number; gx: number; gz: number; bent: number; stuck: number; done: boolean; angry: boolean; fly: number; speed: number; told: number }
export interface Person { slot: number; x: number; y: number; z: number; /** sits low */ low: boolean; down: boolean; here: boolean }
export type Phase = 'shop' | 'hunt' | 'pause' | 'won' | 'lost';
/** everything that happens is told to all in this form */
export type News = { t: 'bite'; to: number; dmg: number; poison: number; id: number; push: number } | { t: 'kill'; by: number; k: BeastId; money: number; head: boolean; id: number } | { t: 'voice'; id: number; k: BeastId; n: number } | { t: 'pay'; money: number } | { t: 'up'; /** who stands again, -1: all */ slot: number; camp: boolean } | { t: 'ambush'; k: BeastId };
export interface View { ph: Phase; rd: number; /** ms left */ left: number; lives: number; rage: boolean; /** still to hunt, per kind */ need: [BeastId, number][]; }
const wrap = (a: number) => { a = (a + Math.PI) % 6.283185307; return a < 0 ? a + Math.PI : a - Math.PI; }, near = (a: number, b: number, k: number) => a + Math.max(-k, Math.min(k, wrap(b - a)));

export class Hunt {
  beasts: Mind[] = []; news: News[] = []; ph: Phase = 'shop'; rd = 1; end: number; lives = LIVES; rage = false; need: [BeastId, number][] = [];
  private id = 1; private born = 0; private ambush = 0; private last = 0; private lift = new Map<number, number>();
  constructor(public land: Land, public mode: ModeId, now: number, private rnd: () => number = Math.random) { this.end = now + TIMES.first; if (mode === 'trek') { this.ph = 'hunt'; this.need = LISTS[0]!.map(x => [...x]); this.end = 0; this.ambush = now + 60_000; } }
  /** goes on from what the others saw last, when whoever led the group is gone */
  adopt(v: View, l: Beast[], now: number) { this.ph = v.ph; this.rd = v.rd; this.lives = v.lives; this.rage = v.rage; this.need = v.need.map(x => [...x]); this.end = v.left ? now + v.left : 0; this.beasts = l.map(b => this.mind(b)); this.id = Math.max(0, ...l.map(b => b.id)) + 1; this.born = now; this.ambush = now + 40_000; }
  view(now: number): View { return { ph: this.ph, rd: this.rd, left: this.end ? Math.max(0, this.end - now) : 0, lives: this.lives, rage: this.rage, need: this.need }; }
  private mind(b: Beast): Mind { return { ...b, mood: 'calm', until: 0, next: 0, to: -1, gx: b.x, gz: b.z, bent: this.rnd() < 0.5 ? -1 : 1, stuck: 0, done: false, angry: false, fly: b.k === 'bird' ? 3 + this.rnd() * 5 : 0, speed: 0, told: 0 }; }
  spawn(k: BeastId, x: number, z: number, now: number, people = 1, angry = false) { const d = BEASTS[k], hp = Math.round(d.hp * toughness(people)), b = this.mind({ id: this.id++, k, x, y: this.land.at(x, z), z, yaw: this.rnd() * 6.283, hp, max: hp, act: IDLE, since: now }); b.angry = angry; this.beasts.push(b); return b; }
  /** somebody skips the break */
  ready(now: number) { if (this.ph === 'shop') this.end = Math.min(this.end, now + 1500); }

  private round(now: number, P: Person[]) {
    const R = ROUNDS[this.rd - 1]!, n = P.filter(p => p.here).length, mid = this.middle(P); this.ph = 'hunt'; this.end = 0; this.born = now; this.rage = false; this.beasts = this.beasts.filter(b => b.act === DEAD);
    R.l.forEach(([k, c], i) => { const many = c + (i ? 0 : R.more * (n - 1)), side = this.rnd() * 6.283; for (let q = 0; q < many; q++) { const wet = k === 'croc' ? this.land.free(mid.x, mid.z, 20, 110, this.rnd, true) : null, a = side + (this.rnd() - 0.5) * 2.4 + (q % 2) * Math.PI, p = wet ?? this.land.free(mid.x + Math.sin(a) * 52, mid.z + Math.cos(a) * 52, 0, 14, this.rnd)!; this.spawn(k, p.x, p.z, now, n, BEASTS[k].kind !== 'prey'); } });
    this.count();
  }
  private middle(P: Person[]) { const l = P.filter(p => p.here && !p.down); return l.length ? { x: l.reduce((a, p) => a + p.x, 0) / l.length, z: l.reduce((a, p) => a + p.z, 0) / l.length } : { x: CAMP.x, z: CAMP.z }; }
  private count() { const m = new Map<BeastId, number>(); for (const b of this.beasts) if (b.act !== DEAD) m.set(b.k, (m.get(b.k) ?? 0) + 1); this.need = [...m]; }

  /** a bullet has hit */
  hit(id: number, dmg: number, head: boolean, by: Person | undefined, now: number) {
    const b = this.beasts.find(q => q.id === id); if (!b || b.act === DEAD || !(dmg > 0)) return; b.hp -= Math.min(dmg, 1200); b.angry = true; if (by) b.to = by.slot;
    if (b.hp > 0) { if (BEASTS[b.k].kind === 'prey') this.scare(b, by, now); else if (b.mood === 'calm' || b.mood === 'stalk') { b.mood = 'charge'; b.until = now + 12_000; } if (now > b.told) { b.told = now + 1400; this.news.push({ t: 'voice', id: b.id, k: b.k, n: 1 }); } return; }
    b.hp = 0; b.act = DEAD; b.since = now; const money = BEASTS[b.k].money + (head ? 30 : 0); this.news.push({ t: 'kill', by: by?.slot ?? -1, k: b.k, money, head, id: b.id });
    if (this.mode === 'match') this.count(); else { const q = this.need.find(x => x[0] === b.k); if (q && q[1] > 0) q[1]--; if (this.ph === 'hunt' && this.need.every(x => !x[1])) this.listDone(now); }
  }
  private listDone(now: number) { const pay = LIST_PAY[this.rd - 1] ?? 0; if (pay) this.news.push({ t: 'pay', money: pay }); if (this.rd >= LISTS.length) { this.ph = 'won'; this.end = 0; return; } this.rd++; this.need = LISTS[this.rd - 1]!.map(x => [...x]); this.ambush = now + 25_000; }
  /** a shot is heard: prey runs, hunters come to look */
  noise(x: number, z: number, loud: number, by: Person | undefined, now: number) { for (const b of this.beasts) { if (b.act === DEAD || Math.hypot(b.x - x, b.z - z) > loud) continue; if (BEASTS[b.k].kind === 'prey') this.scare(b, by ?? { x, z }, now); else if (b.mood === 'calm' && Math.hypot(b.x - x, b.z - z) < loud * 0.6) { b.mood = 'stalk'; b.until = now + 15_000; if (by) b.to = by.slot; } } }
  private scare(b: Mind, from: { x: number; z: number } | undefined, now: number) { const a = from ? Math.atan2(b.x - from.x, b.z - from.z) + (this.rnd() - 0.5) * 1.1 : this.rnd() * 6.283; b.mood = 'flee'; b.until = now + 3500 + this.rnd() * 2500; b.gx = b.x + Math.sin(a) * 60; b.gz = b.z + Math.cos(a) * 60; }

  step(now: number, P: Person[]) {
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0.03); this.last = now; const live = P.filter(p => p.here && !p.down), here = P.filter(p => p.here); if (this.ph === 'won' || this.ph === 'lost') return;
    // the course of the hunt
    if (this.mode === 'match') {
      if (this.ph === 'shop' && now >= this.end) this.round(now, P);
      else if (this.ph === 'hunt') { if (!this.rage && now - this.born > TIMES.rage) { this.rage = true; for (const b of this.beasts) b.angry = true; } if (!this.beasts.some(b => b.act !== DEAD)) { if (this.rd >= ROUNDS.length) { this.ph = 'won'; return; } this.ph = 'pause'; this.end = now + TIMES.pause; this.news.push({ t: 'pay', money: 100 + this.rd * 40 }); } }
      else if (this.ph === 'pause' && now >= this.end) { this.rd++; this.ph = 'shop'; this.end = now + TIMES.shop; this.news.push({ t: 'up', slot: -1, camp: false }); }
    } else this.fill(now, live, here.length);
    // everybody is down
    if (here.length && !live.length && this.ph === 'hunt') { if (!this.end) this.end = now + TIMES.back; else if (now >= this.end) { this.end = 0; if (this.lives-- <= 0) { this.lives = 0; this.ph = 'lost'; return; } this.news.push({ t: 'up', slot: -1, camp: true }); for (const b of this.beasts) { b.mood = 'calm'; b.angry = false; } if (this.mode === 'match') { this.beasts = []; this.ph = 'shop'; this.end = now + TIMES.first; this.rage = false; } else this.beasts = this.beasts.filter(b => Math.hypot(b.x - CAMP.x, b.z - CAMP.z) > 45 || b.k === 'king'); return; } }
    else if (this.ph === 'hunt') this.end = 0;
    // a friend beside somebody who is down helps him up
    for (const p of here) { if (!p.down || !live.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 2.4)) { this.lift.delete(p.slot); continue; } const t = (this.lift.get(p.slot) ?? 0) + dt * 1000; this.lift.set(p.slot, t); if (t >= TIMES.revive) { this.lift.delete(p.slot); this.news.push({ t: 'up', slot: p.slot, camp: false }); } }
    for (const b of this.beasts) if (b.act !== DEAD) this.think(b, now, dt, live);
    this.beasts = this.beasts.filter(b => b.act !== DEAD || now - b.since < 14_000);
  }
  /** who is being helped, 0 to 1 */
  helped(slot: number) { return Math.min(1, (this.lift.get(slot) ?? 0) / TIMES.revive); }
  /** expedition: there are always animals around the people, those far behind are forgotten */
  private fill(now: number, live: Person[], n: number) {
    if (!live.length) return; const far = (b: Mind) => Math.min(...live.map(p => Math.hypot(p.x - b.x, p.z - b.z))); this.beasts = this.beasts.filter(b => b.act === DEAD || b.k === 'king' || far(b) < AROUND.lost);
    const alive = this.beasts.filter(b => b.act !== DEAD), who = live[Math.floor(this.rnd() * live.length)]!, want = this.need.filter(x => x[1] > 0).map(x => x[0]);
    if (want.includes('king') && !alive.some(b => b.k === 'king')) { const p = this.land.free(who.x, who.z, 55, 70, this.rnd)!; this.spawn('king', p.x, p.z, now, n, true); this.news.push({ t: 'ambush', k: 'king' }); return; }
    if (now > this.ambush) { const [a, c] = AROUND.ambush; this.ambush = now + a + (c - a) * this.rnd(); const l: BeastId[] = this.rd < 2 ? ['boar', 'panther'] : this.rd < 4 ? ['panther', 'tiger', 'bear'] : ['tiger', 'panther'], k = l[Math.floor(this.rnd() * l.length)]!, m = k === 'boar' ? 3 : k === 'panther' ? 1 + Math.floor(n / 2) : 1; for (let i = 0; i < m; i++) { const p = this.land.free(who.x, who.z, 34, 46, this.rnd)!; this.spawn(k, p.x, p.z, now, n, true); } this.news.push({ t: 'ambush', k }); return; }
    if (now < this.born || alive.length >= AROUND.most) return; this.born = now + 700; // one after the other
    const miss = want.find(k => !alive.some(b => b.k === k)), common: BeastId[] = ['deer', 'deer', 'bird', 'bird', 'boar', 'lizard', 'cobra', 'deer', 'croc'], k = miss ?? common[Math.floor(this.rnd() * common.length)]!; if (!miss && alive.filter(b => b.k === k).length >= 4) return;
    const p = k === 'croc' ? this.land.free(who.x, who.z, AROUND.near, AROUND.lost - 10, this.rnd, true) : this.land.free(who.x, who.z, AROUND.near, AROUND.far, this.rnd); if (!p) return; const many = k === 'deer' || k === 'bird' ? 2 : 1; for (let i = 0; i < many; i++) this.spawn(k, p.x + i * 2.2, p.z + i, now, n);
  }

  private think(b: Mind, now: number, dt: number, live: Person[]) {
    const D = BEASTS[b.k], hot = this.rage || (b.k === 'king' && b.hp < b.max * 0.4), q = hot ? 1.22 : 1; let t: Person | null = null, td = 1e9;
    for (const p of live) { const d = Math.hypot(p.x - b.x, p.z - b.z) * (p.slot === b.to ? 0.6 : 1); if (d < td) { td = d; t = p; } } if (t) td = Math.hypot(t.x - b.x, t.z - b.z);
    let want = 0, tx = b.gx, tz = b.gz; const wander = () => { if (now > b.next) { b.next = now + 3000 + this.rnd() * 6000; if (this.rnd() < 0.45) { b.gx = b.x; b.gz = b.z; } else { const c = D.kind === 'lurker' ? this.land.free(b.x, b.z, 3, 16, this.rnd, true) : this.land.free(b.x, b.z, 4, 15, this.rnd); if (c) { b.gx = c.x; b.gz = c.z; } } } want = Math.hypot(b.gx - b.x, b.gz - b.z) > 1 ? D.walk : 0; tx = b.gx; tz = b.gz; };
    if (D.kind === 'prey') {
      if (b.mood === 'flee' && now < b.until) want = D.run; else { b.mood = 'calm'; wander(); if (b.k === 'bird') want = D.walk; if (t && td < D.see * (t.low ? 0.45 : 1)) this.scare(b, t, now); }
      // in a match nobody has to look for the last deer behind the hills
      if (this.mode === 'match' && Math.hypot(b.x, b.z) > 78 && b.mood !== 'calm') { b.gx = b.x * -0.3; b.gz = b.z * -0.3; }
    } else switch (b.mood) {
      case 'calm': wander(); if (t && (b.angry || td < D.see * (t.low ? 0.5 : 1))) { b.mood = 'stalk'; b.until = now + (b.angry ? 90_000 : 12_000); b.to = t.slot; if (now > b.told) { b.told = now + 3000; this.news.push({ t: 'voice', id: b.id, k: b.k, n: 0 }); } } break;
      // slowly nearer, from the side, then suddenly very fast
      case 'stalk': { if (!t || (now > b.until && !b.angry) || (D.kind === 'lurker' && !b.angry && this.land.at(t.x, t.z) > 1.3)) { b.mood = 'calm'; break; } const a = Math.atan2(t.x - b.x, t.z - b.z) + b.bent * Math.min(0.7, td / 60); tx = b.x + Math.sin(a) * 10; tz = b.z + Math.cos(a) * 10; want = Math.max(D.walk * 1.5, td > 45 ? D.run * 0.55 : 0) * q; if (td < Math.min(20, D.run * 2.4) || hot) { b.mood = 'charge'; b.until = now + 9000; if (now > b.told) { b.told = now + 2500; this.news.push({ t: 'voice', id: b.id, k: b.k, n: 0 }); } } break; }
      case 'charge': if (!t) { b.mood = 'calm'; break; } tx = t.x; tz = t.z; want = D.run * q; if (td < D.reach + 0.2 && Math.abs(t.y - b.y) < D.h + 1.4) { b.mood = 'bite'; b.until = now + 900; b.next = now + 330; b.done = false; b.act = BITE; b.since = now; } else if (now > b.until) { b.mood = 'stalk'; b.until = now + 10_000; } break;
      case 'bite': if (t) { tx = t.x; tz = t.z; } want = td > D.reach * 0.7 ? D.run * 0.45 : 0; if (!b.done && now >= b.next) { b.done = true; if (t && td < D.reach + 0.75) this.news.push({ t: 'bite', to: t.slot, dmg: Math.round(D.dmg * (hot ? 1.3 : 1)), poison: D.poison ?? 0, id: b.id, push: D.weight === 2 ? D.len * 1.3 : 1.5 }); } if (now > b.until) { b.mood = 'away'; b.until = now + D.cool * (hot ? 0.5 : 1); const a = Math.atan2(b.x - (t?.x ?? 0), b.z - (t?.z ?? 0)) + b.bent * 0.9; b.gx = b.x + Math.sin(a) * 9; b.gz = b.z + Math.cos(a) * 9; b.bent = -b.bent; } break;
      case 'away': want = D.run * 0.6; if (now > b.until) { b.mood = 'charge'; b.until = now + 9000; } break;
      case 'flee': b.mood = 'calm';
    }
    // the way there: round trees, not into each other, not into the river
    const fly = b.k === 'bird'; let wx = tx - b.x, wz = tz - b.z; const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;
    if (want > 0 && !fly) { this.land.around(b.x + wx * 2, b.z + wz * 2, 3, o => { if (o.r < 0.15 || D.r > 0.7 && o.r < 0.3) return; const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz), m = o.r + D.r + 1.5; if (d > m || d < 0.01) return; const k = (m - d) / m * 1.9, s = Math.sign(dx * wz - dz * wx) || b.bent; wx += dx / d * k * 0.55 + wz * s * k * 0.75; wz += dz / d * k * 0.55 - wx * s * k * 0.75; }); for (const o of this.beasts) { if (o === b || o.act === DEAD) continue; const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz), m = D.r + BEASTS[o.k].r + 1; if (d < m && d > 0.01) { wx += dx / d * (m - d) / m; wz += dz / d * (m - d) / m; } } }
    if (want > 0) { const g = this.land.at(b.x + wx * 2.5, b.z + wz * 2.5); if (!fly && D.kind !== 'lurker' && g < -0.2 && b.mood !== 'charge' && b.mood !== 'stalk') { b.gx = b.x - wx * 12; b.gz = b.z - wz * 12; wx = -wx; wz = -wz; } const e = Math.max(Math.abs(b.x), Math.abs(b.z)); if (e > EDGE - 4) { wx = -b.x; wz = -b.z; b.gx = 0; b.gz = 0; } }
    const turn = b.mood === 'charge' ? 4.6 : 3.2, face = want > 0 || b.mood === 'bite' ? Math.atan2(wx, wz) : b.yaw; b.yaw = near(b.yaw, face, turn * dt * (D.weight === 2 && D.r > 0.7 ? 0.6 : 1) * (b.stuck > 0 ? 2 : 1));
    const wet = !fly && b.y < -0.35, off = Math.abs(wrap(face - b.yaw)), v = want * (off > 1.6 ? 0.25 : off > 0.8 ? 0.6 : 1) * (wet && D.kind !== 'lurker' ? 0.5 : wet ? 1.15 : 1); b.speed += (v - b.speed) * Math.min(1, dt * 5);
    const ox = b.x, oz = b.z, p = { x: b.x + Math.sin(b.yaw) * b.speed * dt, z: b.z + Math.cos(b.yaw) * b.speed * dt }; if (!fly && D.r < 0.7) this.land.push(p, D.r * 0.8, b.y); b.x = Math.max(-EDGE, Math.min(EDGE, p.x)); b.z = Math.max(-EDGE, Math.min(EDGE, p.z));
    // somebody who does not get on turns to the other side
    if (b.speed > 1 && Math.hypot(b.x - ox, b.z - oz) < b.speed * dt * 0.3) { b.stuck += dt; if (b.stuck > 0.5) { b.bent = -b.bent; b.yaw += b.bent * 1.1; b.stuck = 0; } } else b.stuck = Math.max(0, b.stuck - dt);
    const g = this.land.at(b.x, b.z); if (fly) { const high = b.fly + Math.sin(now / 900 + b.id) * 0.5 + (b.mood === 'flee' ? 3 : 0); b.y += (Math.max(g, 0) + high - b.y) * Math.min(1, dt * 1.5); } else b.y = Math.max(g, D.kind === 'lurker' ? -0.3 : -0.55 * D.h);
    if (b.mood !== 'bite') { const a: Act = fly ? (b.mood === 'flee' ? RUN : WALK) : b.speed < 0.25 ? IDLE : b.speed > D.walk * 2.1 ? RUN : WALK; if (a !== b.act) { b.act = a; b.since = now; } }
  }
}
// ---- how the state travels ----
export type Packed = [id: number, k: number, x: number, y: number, z: number, yaw: number, act: number, hp: number];
export const packBeast = (b: Beast): Packed => [b.id, BEAST_IDS.indexOf(b.k), Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), Math.round(wrap(b.yaw) * 1000), b.act, Math.ceil(b.hp / b.max * 1000)];
export function unpackBeast(a: unknown, people: number): Beast | null { if (!Array.isArray(a) || a.length !== 8 || !a.every(v => typeof v === 'number' && Number.isFinite(v))) return null; const k = BEAST_IDS[a[1]]; if (!k) return null; const max = Math.round(BEASTS[k].hp * toughness(people)); return { id: a[0], k, x: a[2] / 100, y: a[3] / 100, z: a[4] / 100, yaw: a[5] / 1000, act: Math.max(0, Math.min(5, a[6])) as Act, hp: max * a[7] / 1000, max, since: 0 }; }

/** does a shot meet this animal? The body is a lying capsule, the head a ball before it */
export function meets(b: { k: BeastId; x: number; y: number; z: number; yaw: number }, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, most: number): { d: number; head: boolean } | null {
  const D = BEASTS[b.k], fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), flat = b.k === 'croc' || b.k === 'lizard' || b.k === 'cobra', mid = b.y + (b.k === 'bird' ? 0 : flat ? D.h * 0.5 : D.h * 0.68), r = Math.max(D.r, D.h * (flat ? 0.5 : 0.34)); let best: { d: number; head: boolean } | null = null;
  const ball = (x: number, y: number, z: number, R: number, head: boolean) => { const px = ox - x, py = oy - y, pz = oz - z, B = px * dx + py * dy + pz * dz, C = px * px + py * py + pz * pz - R * R, q = B * B - C; if (q < 0) return; const d = -B - Math.sqrt(q); if (d > 0 && d < most && (!best || d < best.d - (head ? -0.25 : 0))) best = { d, head }; };
  const L = b.k === 'cobra' ? 1.7 : D.len, n = Math.max(3, Math.ceil(L * 0.72 / r)); for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * L * 0.6 - L * 0.02; ball(b.x + fx * u, mid, b.z + fz * u, r, false); } if (!flat && b.k !== 'bird') for (const u of [-0.24, 0.24]) ball(b.x + fx * u * L, b.y + D.h * 0.28, b.z + fz * u * L, D.h * 0.24, false);
  ball(b.x + fx * L * 0.42, b.y + (b.k === 'deer' ? D.h * 1.25 : b.k === 'elephant' ? D.h * 0.8 : flat ? D.h * 0.6 : D.h * 0.86), b.z + fz * L * 0.42, Math.max(0.13, r * 0.72), true); return best;
}
