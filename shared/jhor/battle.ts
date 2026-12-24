// The referee of a match: health, loot, tokens, deaths, revives and the end. The server runs it for online matches,
// the phone runs it for practice. Phones move their own player and say what they hit; the referee checks and decides.
import { BACK_MS, BLAST, GUNS, HP, MATCH_MS, MAX_LIVES, MINE_ARM, MINE_NEAR, REVIVE, SAFE_MS, SCORE, SMOKE_S, TEAM, TOKENS, damageAt, dist, pickLoot, seeded, type GunId, type Loot, type LootKind, type MapId, type Mode, type Throw, type V3 } from './data';
import { arena, floorAt, sees, type Arena } from './maps';

export type Kind = Throw | 'rocket' | 'mine';
export type Way = GunId | Kind | 'fall';
/** live = fighting, wait = comes back by itself, out = watches until a teammate pays */
export type St = 'live' | 'wait' | 'out';
export interface Who { slot: number; uid: string | null; name: string; team: number; tint: number }
export interface Fighter extends Who {
  hp: number; st: St; back: number; safe: number; lives: number; kills: number; dmg: number; tokens: number; score: number; fell: number; robot: boolean; full: number;
  guns: (GunId | null)[]; cur: number; frag: number; smoke: number; mine: number;
  p: V3; yaw: number; pitch: number; fl: number; heat: number; seen: number; here: boolean;
}
export interface Row { slot: number; uid: string | null; name: string; team: number; tint: number; kills: number; dmg: number; score: number; win: boolean }
export interface Mine { id: number; slot: number; p: V3; at: number }
/** What a phone tells. o = from, d = direction, v = speed. */
export type Tell =
  | ['p', number, number, number, number, number, number, number] // x y z yaw pitch flags which gun
  | ['f', GunId, V3, V3] | ['h', GunId, number, boolean, number] // hit: whom, in the head, how many pellets
  | ['g', Kind, number, V3, V3] | ['b', number, V3] | ['m', V3] | ['l', number] | ['r', number, 400 | 600] | ['e', string] | ['c', string, boolean] | ['x'];
/** What the referee tells. */
export type Told =
  | ['f', number, GunId, V3, V3] | ['g', number, Kind, number, V3, V3] | ['b', number, Kind, number, V3]
  | ['hit', number, number, number, boolean, Way, V3 | null] // by, whom, damage, head, push
  | ['kill', number, number, Way, boolean] | ['st', number, St, number, V3 | null, number] // slot, state, until, place, health
  | ['loot', Loot] | ['took', number, number] | ['mine', Mine] | ['tok', number, number] | ['give', LootKind, number] | ['pack', (GunId | null)[], number, number, number]
  | ['e', number, string] | ['c', number, string, boolean] | ['score', number, number, number, number] | ['gone', number, boolean] | ['join', Who, number, boolean] | ['end', Row[], number];
export interface Setup { id: string; mode: Mode; map: MapId; seed: number; players: Who[] }
export interface Start extends Setup { now: number; ends: number; loot: Loot[]; mines: Mine[]; fighters: Pick<Fighter, 'slot' | 'hp' | 'st' | 'back' | 'safe' | 'kills' | 'dmg' | 'score' | 'tokens' | 'guns' | 'frag' | 'smoke' | 'mine' | 'p' | 'here' | 'robot' | 'full' | 'lives'>[] }

const round = (v: V3): V3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
const ok3 = (v: unknown): v is V3 => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 500);

export class Battle {
  map: Arena; all: Fighter[] = []; loot = new Map<number, Loot>(); mines: Mine[] = []; ends: number; over: Row[] | null = null; began: number;
  private flying = new Map<number, { slot: number; k: Kind; at: number }>(); private rnd: () => number; private next = 1; private refill: number[] = []; private guests = 1; private teams: number;
  /** out(message, slot): to one fighter, or to everybody without a slot. */
  constructor(readonly set: Setup, now: number, private out: (m: Told, slot?: number) => void, readonly practice = false) {
    this.map = arena(set.map); this.rnd = seeded(set.seed); this.began = now; this.ends = practice ? Infinity : now + MATCH_MS[set.mode];
    const places = this.shuffle(this.map.spawns);
    for (const w of set.players) this.all.push(this.fresh(w, this.place(w.team, places), now));
    this.teams = new Set(this.all.map(f => f.team)).size;
    // Every match hides other things in other places: about three of four spots are used, and each gun exists at least once
    const spots = this.shuffle(this.map.loot).slice(0, Math.round(this.map.loot.length * 0.76)), sure: LootKind[] = ['smg', 'rifle', 'shotgun', 'sniper', 'rocket', 'rifle', 'smg', 'frag', 'mine', 'token'];
    spots.forEach((p, i) => this.lay(sure[i] ?? pickLoot(this.rnd()), p));
  }
  private shuffle<T>(l: T[]) { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  private fresh(w: Who, p: V3, now: number): Fighter { return { ...w, hp: HP, full: HP, st: 'live', back: 0, safe: now + SAFE_MS, lives: MAX_LIVES, kills: 0, dmg: 0, tokens: 0, score: 0, fell: 0, robot: false, guns: ['pistol', null], cur: 0, frag: 1, smoke: 0, mine: 0, p, yaw: 0, pitch: 0, fl: 0, heat: 0, seen: now, here: true }; }
  /** Far away from everybody of another team, near the own one. */
  private place(team: number, list = this.shuffle(this.map.spawns)): V3 {
    let best = list[0], top = -Infinity;
    for (const s of list) {
      let foe = 60, pal = 0; for (const f of this.all) if (f.st === 'live') { const d = dist(f.p, s); if (f.team === team) pal = Math.max(pal, 24 - d); else foe = Math.min(foe, d); }
      const v = foe + pal * 0.8 + this.rnd() * 6 - (this.all.some(f => f.st === 'live' && dist(f.p, s) < 1.5) ? 30 : 0); if (v > top) { top = v; best = s; }
    }
    return [best[0] + (this.rnd() - 0.5) * 1.2, best[1] + 0.05, best[2] + (this.rnd() - 0.5) * 1.2];
  }
  private lay(k: LootKind, p: V3) { const l: Loot = { id: this.next++, k, p: round([p[0], (floorAt(this.map, [p[0], p[1] + 0.6, p[2]]) ?? p[1]) + 0.02, p[2]]) }; this.loot.set(l.id, l); return l; }
  start(now: number): Start { return { ...this.set, players: this.all.map(({ slot, uid, name, team, tint }) => ({ slot, uid, name, team, tint })), now, ends: this.ends, loot: [...this.loot.values()], mines: this.mines, fighters: this.all.map(f => ({ slot: f.slot, hp: f.hp, st: f.st, back: f.back, safe: f.safe, kills: f.kills, dmg: Math.round(f.dmg), score: f.score, tokens: f.tokens, guns: f.guns, frag: f.frag, smoke: f.smoke, mine: f.mine, p: f.p, here: f.here, robot: f.robot, full: f.full, lives: f.lives })) }; }
  at(slot: number) { return this.all.find(f => f.slot === slot); }

  // ---------- Practice ----------
  /** A bot or a robot joins. It fights for team 1 and lives once. */
  spawn(name: string, robot: boolean, hp: number, guns: (GunId | null)[], now: number): Fighter {
    const slot = this.guests++; // never used twice: the one before may still be lying around
    const f = this.fresh({ slot, uid: null, name, team: 1, tint: robot ? 11 : 1 + (slot % 9) }, this.place(1), now); Object.assign(f, { robot, hp, full: hp, lives: 1, guns, safe: now + 800, frag: 2 });
    this.all.push(f); this.out(['join', { slot, uid: null, name, team: 1, tint: f.tint }, hp, robot]); this.out(['st', slot, 'live', f.safe, f.p, hp]); return f;
  }
  remove(slot: number) { this.all = this.all.filter(f => f.slot !== slot); }

  // ---------- What the phones say ----------
  tell(slot: number, m: Tell, now: number) {
    const f = this.at(slot); if (!f || this.over) return; f.seen = now;
    if (m[0] === 'e') { if (typeof m[1] === 'string') this.out(['e', slot, m[1].slice(0, 8)]); return; }
    if (m[0] === 'r') return this.revive(f, m[1], m[2], now);
    if (m[0] === 'b') return this.land(f, m[1], m[2], now);
    if (f.st !== 'live') return;
    switch (m[0]) {
      case 'p': {
        const p: V3 = [m[1], m[2], m[3]]; if (!ok3(p)) return;
        const [hx, hz] = this.map.half; f.p = [Math.max(-hx, Math.min(hx, p[0])), Math.max(-5, Math.min(this.map.top, p[1])), Math.max(-hz, Math.min(hz, p[2]))];
        f.yaw = +m[4] || 0; f.pitch = +m[5] || 0; f.fl = m[6] & 63; if (m[7] === 0 || m[7] === 1) f.cur = m[7]; return;
      }
      case 'f': if (f.guns.includes(m[1]) && ok3(m[2]) && ok3(m[3])) { f.safe = 0; this.out(['f', slot, m[1], round(m[2]), m[3]]); } return;
      case 'h': return this.hit(f, m[1], m[2], !!m[3], m[4], now);
      case 'g': {
        const [, k, id, o, v] = m; if (!ok3(o) || !ok3(v) || !Number.isInteger(id) || this.flying.size > 200) return;
        if (k === 'frag' || k === 'smoke') { if (f[k] < 1) return; f[k]--; } else if (k !== 'rocket' || !f.guns.includes('rocket') || !this.fire(f, 'rocket', now)) return;
        f.safe = 0; this.flying.set(slot * 1e6 + (id % 1e6), { slot, k, at: now }); return this.out(['g', slot, k, id, round(o), round(v)]);
      }
      case 'm': if (f.mine > 0 && ok3(m[1]) && dist(m[1], f.p) < 4) { f.mine--; const x: Mine = { id: this.next++, slot, p: round(m[1]), at: now }; this.mines.push(x); this.out(['mine', x]); } return;
      case 'l': return this.take(f, m[1], now);
      case 'c': return this.chat(slot, m[1], !!m[2]);
      case 'x': return this.hurt(f, f.full, null, 'fall', false, null, now); // fell out of the world
    }
  }
  /** Who is out may still talk, but only to others who are out and to the team. */
  chat(slot: number, text: unknown, team: boolean) { const f = this.at(slot), x = (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim().slice(0, 120); if (f && x) this.say(f, x, team); }
  private say(f: Fighter, text: string, team: boolean) { if (!team) return this.out(['c', f.slot, text, false]); for (const o of this.all) if (o.team === f.team) this.out(['c', f.slot, text, true], o.slot); }
  /** Nobody can shoot faster than the gun allows. */
  private fire(f: Fighter, g: GunId, now: number) { const gap = 60_000 / GUNS[g].rpm; if (f.heat > now + 380) return false; f.heat = Math.max(f.heat, now - 250) + gap * 0.92; return true; }
  private hit(f: Fighter, id: GunId, whom: number, head: boolean, n: number, now: number) {
    const v = this.at(whom), g = GUNS[id]; if (!v || !g || v.st !== 'live' || v.team === f.team || id === 'rocket' || !f.guns.includes(id)) return;
    if (!this.fire(f, id, now)) return; f.safe = 0; const d = dist(f.p, v.p); if (d > g.far * 1.25 + 4) return;
    // Both have moved a little since the shot: one free line between them is enough
    const eye: V3 = [f.p[0], f.p[1] + 1.5, f.p[2]]; if (!([1.55, 1, 0.3] as const).some(h => sees(this.map, eye, [v.p[0], v.p[1] + h, v.p[2]])) && !sees(this.map, [eye[0], eye[1] + 0.9, eye[2]], [v.p[0], v.p[1] + 1.4, v.p[2]])) return;
    const k = Math.max(1, Math.min(g.pellets, Math.floor(n) || 1)), dmg = damageAt(g, d) * k * (head ? g.head : 1), a = Math.atan2(v.p[0] - f.p[0], v.p[2] - f.p[2]), push = g.push * k;
    this.hurt(v, dmg, f, id, head, push ? [Math.sin(a) * push, push * 0.32, Math.cos(a) * push] : null, now);
  }
  private land(f: Fighter, id: number, p: V3, now: number) {
    const key = f.slot * 1e6 + (id % 1e6), x = this.flying.get(key); if (!x || !ok3(p)) return; this.flying.delete(key);
    if (now - x.at > 9000 || dist(p, f.p) > 260) return; this.blast(x.k, f.slot, p, id, now);
  }
  private blast(k: Kind, slot: number, p: V3, id: number, now: number) {
    this.out(['b', slot, k, id, round(p)]); if (k === 'smoke') return;
    const b = BLAST[k], from: V3 = [p[0], p[1] + 0.25, p[2]], by = this.at(slot) ?? null;
    for (const v of [...this.all]) {
      if (v.st !== 'live' || (by && v !== by && v.team === by.team)) continue;
      const c: V3 = [v.p[0], v.p[1] + 0.85, v.p[2]], d = dist(c, p); if (d > b.r + 0.4) continue;
      if (d > 1.2 && !sees(this.map, from, c) && !sees(this.map, from, [c[0], c[1] + 0.7, c[2]])) continue;
      const s = Math.max(0, 1 - Math.max(0, d - 0.9) / b.r), w = b.push * (0.35 + 0.65 * s), l = Math.max(d, 0.5);
      this.hurt(v, b.dmg * s * (v === by ? 0.4 : 1), by, k, false, [((c[0] - p[0]) / l) * w, Math.max(3.4, ((c[1] - p[1]) / l) * w + w * 0.45), ((c[2] - p[2]) / l) * w], now);
    }
  }
  private hurt(v: Fighter, dmg: number, by: Fighter | null, way: Way, head: boolean, push: V3 | null, now: number) {
    if (v.st !== 'live' || this.over) return;
    if (v.safe > now && by !== v) dmg = 0;
    dmg = Math.min(v.hp, Math.round(dmg)); v.hp -= dmg;
    if (by && by !== v && dmg) { by.dmg += dmg; by.score += dmg; this.pay(by, dmg * TOKENS.perDamage); }
    if (dmg || push) this.out(['hit', by?.slot ?? -1, v.slot, dmg, head, way, push && round(push)]);
    if (v.hp > 0) return;
    v.lives--; v.fell = now; if (by && by !== v) { by.kills++; by.score += SCORE.kill; this.pay(by, TOKENS.kill); }
    this.out(['kill', by?.slot ?? -1, v.slot, way, head]);
    for (const g of v.guns) if (g && g !== 'pistol') this.out(['loot', this.lay(g, [v.p[0] + (this.rnd() - 0.5), v.p[1] + 0.2, v.p[2] + (this.rnd() - 0.5)])]);
    if (v.robot || (this.practice && !v.uid)) this.out(['loot', this.lay(this.rnd() < 0.5 ? 'ammo' : pickLoot(this.rnd()), v.p)]);
    v.st = v.lives > 0 ? 'wait' : 'out'; v.back = v.st === 'wait' ? now + BACK_MS : 0; v.guns = ['pistol', null]; v.cur = 0; v.frag = 1; v.smoke = v.mine = 0;
    this.out(['st', v.slot, v.st, v.back, null, 0]); this.tally(v); if (by && by !== v) this.tally(by); this.judge(now);
  }
  private pay(f: Fighter, n: number) { f.tokens += n; this.out(['tok', Math.round(f.tokens), Math.round(n)], f.slot); }
  private tally(f: Fighter) { this.out(['score', f.slot, f.kills, Math.round(f.dmg), f.score]); }
  private rise(f: Fighter, guns: (GunId | null)[], p: V3, now: number) { Object.assign(f, { st: 'live', hp: f.full, safe: now + SAFE_MS, back: 0, guns, cur: 0, p: round(p), fl: 0 }); this.out(['pack', f.guns, f.frag, f.smoke, f.mine], f.slot); this.out(['st', f.slot, 'live', f.safe, f.p, f.hp]); }
  private revive(f: Fighter, whom: number, cost: 400 | 600, now: number) {
    const v = this.at(whom), price = cost === REVIVE.gun ? REVIVE.gun : REVIVE.bare; if (!v || f.st !== 'live' || v.st !== 'out' || !v.here || v === f || v.team !== f.team || f.tokens < price) return;
    this.pay(f, -price); f.score += SCORE.revive; v.lives = 1; v.frag = 0;
    const a = this.rnd() * 6.3; let p: V3 = [f.p[0] + Math.sin(a) * 1.4, f.p[1] + 0.3, f.p[2] + Math.cos(a) * 1.4]; if (!sees(this.map, [f.p[0], f.p[1] + 1, f.p[2]], [p[0], p[1] + 0.7, p[2]])) p = [f.p[0], f.p[1] + 0.1, f.p[2]];
    this.rise(v, price === REVIVE.gun ? ['rifle', null] : [null, null], p, now); this.tally(f);
  }
  private take(f: Fighter, id: number, now: number) {
    const l = this.loot.get(id); if (!l || dist(l.p, f.p) > 4.2) return;
    if (l.k in GUNS) {
      const g = l.k as GunId; if (f.guns.includes(g)) { this.out(['give', 'ammo', 0], f.slot); }
      else { let i = f.guns.indexOf(null); if (i < 0) { i = f.guns.indexOf('pistol'); if (i < 0) i = f.cur; } const old = f.guns[i]; f.guns[i] = g; f.cur = i; if (old && old !== 'pistol') this.out(['loot', this.lay(old, f.p)]); this.out(['give', g, i], f.slot); }
    } else if (l.k === 'token') this.pay(f, TOKENS.crate);
    else if (l.k === 'ammo') this.out(['give', 'ammo', 0], f.slot);
    else { const k = l.k as 'frag' | 'smoke' | 'mine'; if (f[k] >= 4) return; f[k]++; this.out(['give', k, f[k]], f.slot); }
    this.loot.delete(id); this.out(['took', id, f.slot]); this.refill.push(now + 22_000 + this.rnd() * 12_000);
  }

  // ---------- Clock ----------
  tick(now: number) {
    if (this.over) return;
    for (const f of this.all) if (f.st === 'wait' && now >= f.back) this.rise(f, ['pistol', null], this.place(f.team), now);
    for (const m of [...this.mines]) {
      if (now - m.at < MINE_ARM) continue; const by = this.at(m.slot);
      if (this.all.some(f => f.st === 'live' && f.slot !== m.slot && f.team !== by?.team && Math.hypot(f.p[0] - m.p[0], f.p[2] - m.p[2]) < MINE_NEAR && Math.abs(f.p[1] - m.p[1]) < 1.6)) { this.mines = this.mines.filter(x => x !== m); this.blast('mine', m.slot, m.p, m.id, now); }
    }
    while (this.refill.length && this.refill[0] <= now) { this.refill.shift(); const free = this.map.loot.filter(p => ![...this.loot.values()].some(l => dist(l.p, p) < 1.2)); if (free.length) this.out(['loot', this.lay(pickLoot(this.rnd()), free[Math.floor(this.rnd() * free.length)])]); }
    for (const [k, x] of this.flying) if (now - x.at > (SMOKE_S + 2) * 1000) this.flying.delete(k);
    if (now >= this.ends) this.finish();
  }
  /** Somebody closed the app or lost the connection for good. */
  leave(slot: number, now: number) { const f = this.at(slot); if (!f || !f.here) return; f.here = false; f.st = 'out'; f.lives = 0; f.fell ||= now; this.out(['gone', slot, false]); this.judge(now); }
  private judge(_now: number) {
    if (this.practice) { if (this.all[0]?.st === 'out') this.finish(); return; }
    const alive = new Set(this.all.filter(f => f.st !== 'out').map(f => f.team)); if (alive.size <= (this.teams > 1 ? 1 : 0)) this.finish();
  }
  finish() {
    if (this.over) return;
    const teams = new Map<number, Fighter[]>(); for (const f of this.all) if (!this.practice || f.uid) teams.set(f.team, [...(teams.get(f.team) ?? []), f]);
    // Who still stands is ahead; among them, and among the others, the score decides
    const rank = [...teams.values()].map(l => ({ l, up: l.some(f => f.st !== 'out'), s: l.reduce((a, f) => a + f.score, 0), last: Math.max(...l.map(f => (f.st === 'out' ? f.fell : Infinity))) })).sort((a, b) => +b.up - +a.up || (a.up ? b.s - a.s : b.last - a.last) || b.s - a.s);
    const rows: Row[] = rank.flatMap(({ l }, i) => [...l].sort((a, b) => b.score - a.score).map(f => ({ slot: f.slot, uid: f.uid, name: f.name, team: f.team, tint: f.tint, kills: f.kills, dmg: Math.round(f.dmg), score: f.score + (i === 0 && !this.practice ? SCORE.win : 0), win: i === 0 })));
    this.over = rows; this.out(['end', rows, rank[0]?.l.length ?? 0]);
  }
}

// ---------- Positions, packed small: they travel twelve times a second ----------
const BYTES = 13;
export function packAll(all: Fighter[], now: number): ArrayBuffer {
  const live = all.filter(f => f.st === 'live'), b = new ArrayBuffer(6 + live.length * BYTES), v = new DataView(b); v.setUint8(0, 1); v.setUint8(1, live.length); v.setUint32(2, now % 2 ** 32);
  live.forEach((f, i) => { const o = 6 + i * BYTES; v.setUint8(o, f.slot); v.setInt16(o + 1, f.p[0] * 100); v.setInt16(o + 3, f.p[1] * 100); v.setInt16(o + 5, f.p[2] * 100); v.setInt16(o + 7, (wrap(f.yaw) / Math.PI) * 32000); v.setInt8(o + 9, Math.max(-1.6, Math.min(1.6, f.pitch)) * 79); v.setUint8(o + 10, f.fl | (f.cur ? 128 : 0)); v.setUint16(o + 11, Math.max(0, f.hp)); });
  return b;
}
export interface Pose { slot: number; p: V3; yaw: number; pitch: number; fl: number; cur: number; hp: number }
export function unpackAll(b: ArrayBuffer): { at: number; list: Pose[] } {
  const v = new DataView(b), n = v.getUint8(1), list: Pose[] = [];
  for (let i = 0; i < n; i++) { const o = 6 + i * BYTES, fl = v.getUint8(o + 10); list.push({ slot: v.getUint8(o), p: [v.getInt16(o + 1) / 100, v.getInt16(o + 3) / 100, v.getInt16(o + 5) / 100], yaw: (v.getInt16(o + 7) / 32000) * Math.PI, pitch: v.getInt8(o + 9) / 79, fl: fl & 127, cur: fl & 128 ? 1 : 0, hp: v.getUint16(o + 11) }); }
  return { at: v.getUint32(2), list };
}
export const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const teamSize = (m: Mode) => TEAM[m];
