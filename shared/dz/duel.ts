// Two teams in a small place: rounds without coming back, or a fight with coming back. The referee (match.ts) asks this file who starts where, who may be hurt and when it is over.
import { BERA, cobOf, COBS, duelled, isBera, DUEL, FITS, GUNS, HELM, HP, isGun, KITS, PLACES, VEST, type GunId, type Rules } from './config'; import type { Fighter, Match } from './match'; import type { World } from './world';
/** what every phone shows at the top; end: ms of the match */
export interface DuelState { a: number; b: number; round: number; ph: 'ready' | 'fight' | 'pause'; end: number; /** the teams have changed sides */ swap: boolean; /** who won the last round, -1 nobody */ last: number }
export interface Ground2 { x: number; z: number; r: number; base: [x: number, z: number][] }
/** the piece of the town for so many people; in Call Off Bera it depends on the round */
export function groundOf(R: Pick<Rules, 'place'>, people: number, round = 1): Ground2 { const [r, x, z, ax, az, bx, bz] = PLACES[R.place].at[people <= 6 ? 0 : people <= 12 ? 1 : 2]!, [X, Z] = R.place === BERA ? cobOf(round).o : [0, 0]; return { x: x + X, z: z + Z, r, base: [[ax + X, az + Z], [bx + X, bz + Z]] }; }
/** guns one may choose from */
const COB_KITS: Partial<typeof KITS> = { all: ['m4', 'ak', 'mp', 'shot', 'sniper', 'lmg'], pistols: ['p9'], snipers: ['sniper'], melee: ['p9'] };
export const kitsOf = (R: Pick<Rules, 'guns' | 'gun'> & Partial<Pick<Rules, 'mode' | 'place'>>): GunId[] => isBera(R) && R.guns !== 'same' ? COB_KITS[R.guns]! : R.guns === 'same' ? [R.gun] : KITS[R.guns];
export class Duel {
  s: DuelState = { a: 0, b: 0, round: 1, ph: 'ready', end: 0, swap: false, last: -1 }; g: Ground2; private gun = new Map<number, GunId>(); private back = new Map<number, number>(); private safe = new Map<number, number>(); private set = new Map<number, { x: number; z: number; t: number }>(); private R: Rules;
  constructor(private m: Match, private w: World) { this.R = m.set.rules; this.g = groundOf(this.R, m.set.seats.filter(s => !s.sit).length); const l = kitsOf(this.R); for (const f of m.all) this.gun.set(f.slot, l[f.bot ? (f.slot * 7 + 3) % l.length : 0]!); }
  private get rounds() { return this.R.mode === 'rounds'; }
  private tell() { this.m.say(['duel', this.s]); }
  side(team: number) { return this.g.base[(team === 1) !== this.s.swap ? 1 : 0]!; }
  begin(now: number) { this.s.end = now + DUEL.first - this.m.t0; for (const f of this.m.all) if (!f.sit) this.put(f, now); this.tell(); }
  /** stands in his base with full health and the things he chose */
  private put(f: Fighter, now: number) {
    if (!f.here && !f.bot) return; const [bx, bz] = this.side(f.team), i = this.m.all.filter(q => q.team === f.team && !q.sit).indexOf(f); let x = bx, z = bz; /* the i-th place that is free: two never stand in the same one */ for (let k = 0, free = i; k < i + 40; k++) { const a = k * 2.399963, d = k ? 1.05 * Math.sqrt(k) : 0, X = bx + Math.cos(a) * d, Z = bz + Math.sin(a) * d; if (this.w.fits(X, this.w.land(X, Z), Z, 0.35, 1.8) && free-- === 0) { x = X; z = Z; break; } }
    const y = this.w.land(x, z) + 0.02, yaw = Math.atan2(this.g.x - x, this.g.z - z); Object.assign(f, { dead: false, knocked: false, khp: 0, hp: HP, over: 0, boost: 0, x, y, z, yaw, vx: 0, vz: 0, f: 0, past: [], at: 0, use: null, job: null, car: -1, abUntil: 0, slack: 0, place: 0, by: -1, wait: 0, reloadSlot: -1, /* a stand-in that stands up again has forgotten everything: some phone has to be told anew to lead it */ ...(f.bot && { owner: -1 }) }); f.hurt.fill(0); this.back.delete(f.slot); this.safe.set(f.slot, now + DUEL.safe); this.set.set(f.slot, { x, z, t: now }); this.equip(f); this.m.say(['in', f.slot, +x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +yaw.toFixed(2)]); this.m.show(f); this.m.outfit(f);
  }
  private equip(f: Fighter) {
    const k = this.gun.get(f.slot)!, d = GUNS[k], bombs = !this.R.heads && (this.R.guns === 'all' || this.R.guns === 'same'), fit = d.fits?.includes('x4') && (d.k === 'sniper' || d.k === 'marksman') ? ['x4'] : d.fits?.includes('reddot') ? ['reddot'] : []; f.guns = [null, null, null, { k: 'knife', ammo: 0, fit: [] }]; f.items = { bandage: 3, medkit: 1, ...(bombs && { frag: 1, smoke: 1 }), ...((this.R.gen ?? 1) >= 5 && this.R.walls && { wall: this.R.walls }) }; const slot = d.k === 'melee' ? 3 : d.k === 'pistol' ? 2 : 0; f.guns[slot] = { k, ammo: d.mag ?? 0, fit: fit.filter(x => FITS[x]) }; f.cur = slot; if (d.ammo) f.items[d.ammo] = d.mag * 5; if (slot === 0 && this.R.guns !== 'snipers') { f.guns[2] = { k: 'p9', ammo: GUNS.p9.mag, fit: [] }; f.items.a9 = (f.items.a9 ?? 0) + 45; } f.vest = [2, VEST[2]!]; f.helm = this.R.heads ? [0, 0] : [2, HELM[2]!]; f.bag = 0; f.metal = 0; if (isBera(this.R)) { f.guns[3] = null; f.vest = [1, VEST[1]!]; f.helm = [0, 0]; }
  }
  /** somebody chooses his gun: now while he stands in the base, otherwise for the next time */
  pick(f: Fighter, k: unknown, now: number) { if (!kitsOf(this.R).includes(k as GunId)) return; this.gun.set(f.slot, k as GunId); if (!f.dead && (this.s.ph === 'ready' || ((this.safe.get(f.slot) ?? 0) > now && this.home(f)))) { this.equip(f); this.m.show(f); this.m.outfit(f); } }
  private home(f: { x: number; z: number; team: number }) { const [x, z] = this.side(f.team); return Math.hypot(f.x - x, f.z - z) < DUEL.base; }
  /** Nobody is hurt before it begins, nor in his own base; and who shoots from inside his base hits nobody. In rounds the base stops being safe after a while, so that nobody waits there. */
  shield(v: Fighter, by: number, now: number, what: string, part: number) {
    if (what === 'left') return false; if (this.s.ph !== 'fight') return true; if (what === 'zone') return false; if (this.R.heads && isGun(what) && part !== 1) return true; if (what === 'fall') return false; const open = !this.rounds || now - this.m.t0 < this.s.end - DUEL.round + DUEL.calm; if ((this.safe.get(v.slot) ?? 0) > now || (open && this.home(v))) return true; const a = by >= 0 && by < 100 ? this.m.at(by) : null; return !!a && a !== v && open && this.home(a);
  }
  /** a phone that has not heard yet that everybody stands at the start again still tells the old place */
  late(f: Fighter, p: { x: number; z: number }, now: number) { const q = this.set.get(f.slot); if (!q) return false; if (now - q.t > 2500) { this.set.delete(f.slot); return false; } return Math.hypot(p.x - q.x, p.z - q.z) > 9; }
  died(v: Fighter, a: Fighter | null, now: number) { if (this.s.ph !== 'fight') return; if (this.rounds) return this.look(now); if (a && a.team !== v.team) { if (a.team === 0) this.s.a++; else this.s.b++; this.tell(); } this.back.set(v.slot, now + DUEL.back); if (Math.max(this.s.a, this.s.b) >= this.R.goal) this.m.finish(now, this.s.a > this.s.b ? 0 : 1); }
  private live(t: number) { return this.m.all.filter(f => f.team === t && !f.dead && !f.sit && (f.here || f.bot)); }
  private look(now: number, over = false) {
    const A = this.live(0), B = this.live(1); if (A.length && B.length && !over) return; const hp = (l: Fighter[]) => l.reduce((s, f) => s + f.hp, 0), w = A.length !== B.length ? (A.length > B.length ? 0 : 1) : hp(A) !== hp(B) ? (hp(A) > hp(B) ? 0 : 1) : -1; this.s.last = w; if (w === 0) this.s.a++; else if (w === 1) this.s.b++;
    // the last shot is seen before the board comes
    this.s.ph = 'pause'; this.s.end = now + DUEL.pause - this.m.t0; this.tell();
  }
  tick(now: number) {
    const s = this.s, t = now - this.m.t0; for (const T of [0, 1]) if (!this.m.all.some(f => f.team === T && !f.sit && (f.bot || f.here))) return this.m.finish(now, 1 - T);
    if (s.ph === 'fight') { if (this.rounds) { if (t >= s.end) this.look(now, true); return; } for (const [i, at] of this.back) if (now >= at) { const f = this.m.at(i); this.back.delete(i); if (f?.dead) this.put(f, now); } if (t >= s.end) this.m.finish(now, s.a === s.b ? -1 : s.a > s.b ? 0 : 1); return; }
    if (t < s.end) return; if (s.ph === 'ready') { s.ph = 'fight'; s.end = t + (this.rounds ? DUEL.round : this.R.mins * 60_000); return this.tell(); }
    // after a round: is it won, or has it become too long?
    if (Math.max(s.a, s.b) >= this.R.goal || s.round >= this.R.goal * 2 + 2) return this.m.finish(now, s.a === s.b ? -1 : s.a > s.b ? 0 : 1); s.round++; if (isBera(this.R)) { /* another ground; when all have been played, the same again from the other side */ s.swap = Math.floor((s.round - 1) / COBS.length) % 2 === 1; this.m.ground(s.round); } else s.swap = !s.swap; s.ph = 'ready'; s.end = t + DUEL.ready; this.m.sweep(); for (const f of this.m.all) if (!f.sit) this.put(f, now); this.tell();
  }
}
export { duelled };
