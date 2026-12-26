// Where an ice wall can stand and what form it takes there. The phone asks for the preview, the referee asks once more before it counts.
import { DUEL, WALL } from './config'; import { FEEL, type CarK } from './drive'; import { MACHINES } from './places'; import { newHit, WATER, type Slab, type World } from './world';
export type Feet = { x: number; y: number; z: number };
/** who and what is in the way: people (and guards, zombies), round pieces of vehicles, places that have to stay free */
export type Busy = { men: readonly Feet[]; round: readonly { x: number; y: number; z: number; r: number }[]; free: readonly { x: number; z: number; r: number }[] };
export type IceWall = { id: number; by: number; s: Slab[]; hp: number; /** ms: since when it stands, and until when at most */ born: number; end: number; /** since when it stands outside of the zone */ out?: number; /** everybody was told that it will go soon */ told?: boolean };
const H = newHit(), HALF = 0.5, SIDE = (WALL.wide / 2 - HALF) / Math.cos(WALL.bend), T = WALL.thick / 2;
/** how far in front of him: looking down near his feet, looking up further away */
export const reach = (pitch: number) => { const k = Math.max(0, Math.min(1, (pitch + 0.75) / 1.05)); return WALL.near + (WALL.far - WALL.near) * k ** 1.8; };
/** The wall in the middle of x, z, seen from somebody at `me` who looks along yaw. null: it cannot stand there. In a door or a narrow lane it gets exactly as wide as there is room. */
export function fit(w: World, me: Feet, x: number, z: number, yaw: number, busy: Busy): Slab[] | null {
  const f = w.floor(x, me.y, z, 0.1, 1.3), g = f.y, S = Math.sin(yaw), C = Math.cos(yaw); if (g < me.y - 2.6 || WATER - g > 0.6) return null;
  const ray = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, max: number) => w.ray(px, py, pz, dx, dy, dz, max, 0, H, false) ? H.t : max, high = (px: number, y: number, pz: number) => Math.min(WALL.high, ray(px, y + 0.4, pz, 0, 1, 0, WALL.high) + 0.37);
  const h = high(x, g, z); if (h < 1.15 || !w.clear(me.x, me.y + 1, me.z, x, g + Math.min(1, h * 0.6), z, 0)) return null;
  for (const q of busy.free) if (Math.hypot(q.x - x, q.z - z) < q.r) return null;
  /** from a point outwards: how far there is room and floor, and the lowest floor on the way */
  const go = (px: number, pz: number, dx: number, dz: number, most: number) => {
    let len = most, low = g; for (const y of [0.35, 1, 1.6]) if (y < h - 0.1) len = Math.min(len, ray(px, g + y, pz, dx, 0, dz, most) + 0.02);
    for (let d = 0; ; d = Math.min(len, d + 0.16)) { const ax = px + dx * d, az = pz + dz * d, y = w.floor(ax, g, az, 0.05, 0.9).y, front = Math.min(ray(ax, y + 0.8, az, dz, 0, -dx, T), ray(ax, y + 0.8, az, -dz, 0, dx, T)); if (Math.abs(y - g) > 0.9 || (front < T - 0.03 && d < len - 0.05)) { len = Math.max(0, d - 0.16); break; } low = Math.min(low, y); if (d >= len) break; } return { len, low, whole: len >= most - 1e-6 };
  };
  const out: Slab[] = [], a = go(x, z, C, -S, HALF), b = go(x, z, -C, S, HALF); if (a.len + b.len < 0.5) return null;
  const add = (mx: number, mz: number, hx: number, low: number, top: number, turn: number) => { const lo = low - (f.id >= 0 && low > g - 0.02 ? 0.05 : 0.14); out.push([mx, (lo + top) / 2, mz, hx, (top - lo) / 2, T, turn].map(v => Math.round(v * 1000) / 1000) as Slab); };
  add(x + C * (a.len - b.len) / 2, z - S * (a.len - b.len) / 2, (a.len + b.len) / 2, Math.min(a.low, b.low), g + h, yaw);
  for (const [e, k] of [[a, 1], [b, -1]] as const) { if (!e.whole) continue; const c = Math.cos(WALL.bend), s = Math.sin(WALL.bend), dx = C * k * c - S * s, dz = -S * k * c - C * s, px = x + C * k * HALF, pz = z - S * k * HALF, r = go(px, pz, dx, dz, SIDE); if (r.len < 0.3) continue; const o = 0.05, mx = px + dx * (r.len - o) / 2, mz = pz + dz * (r.len - o) / 2, y = w.floor(mx, g, mz, 0.05, 0.9).y; add(mx, mz, (r.len + o) / 2, r.low, y + high(mx, y, mz), yaw + k * WALL.bend); }
  for (const [mx, my, mz, hx, hy, hz, t] of out) { const c = Math.cos(t), s = Math.sin(t), off = (q: Feet) => { const dx = q.x - mx, dz = q.z - mz; return [Math.max(0, Math.abs(dx * c - dz * s) - hx), Math.max(0, Math.abs(dx * s + dz * c) - hz)] as const; }, level = (q: Feet, up: number) => q.y < my + hy && q.y + up > my - hy; if (busy.men.some(q => level(q, 1.6) && Math.hypot(...off(q)) < 0.04) || busy.round.some(q => level(q, 1.5) && Math.hypot(...off(q)) < q.r)) return null; }
  return out;
}
/** The place he points at. Something in the way brings the wall nearer to him. ok: false: shown in red */
export function point(w: World, me: Feet, yaw: number, pitch: number, busy: Busy): { x: number; z: number; s: Slab[]; ok: boolean } {
  const S = Math.sin(yaw), C = Math.cos(yaw), most = reach(pitch); for (let d = most; ; d = Math.max(WALL.near, d - 0.35)) { const x = me.x + S * d, z = me.z + C * d, s = fit(w, me, x, z, yaw, busy); if (s) return { x, z, s, ok: true }; if (d <= WALL.near) break; }
  const d = Math.min(most, 2), x = me.x + S * d, z = me.z + C * d, y = w.floor(x, me.y, z, 0.1, 0.6).y; return { x, z, s: [[x, y + WALL.high / 2, z, HALF, WALL.high / 2, T, yaw], ...[1, -1].map(k => { const a = yaw + k * WALL.bend, m = SIDE / 2; return [x + C * k * HALF + (C * k * Math.cos(WALL.bend) - S * Math.sin(WALL.bend)) * m, y + WALL.high / 2, z - S * k * HALF + (-S * k * Math.cos(WALL.bend) - C * Math.sin(WALL.bend)) * m, m, WALL.high / 2, T, a] as Slab; })], ok: false };
}
/** distance from a point to the wall */
export const from = (s: Slab[], x: number, y: number, z: number) => Math.min(...s.map(([mx, my, mz, hx, hy, hz, t]) => { const c = Math.cos(t), k = Math.sin(t), dx = x - mx, dz = z - mz; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * k) - hx), Math.max(0, Math.abs(y - my) - hy), Math.max(0, Math.abs(dx * k + dz * c) - hz)); }));
/** vehicles near somebody, as round pieces; and what has to stay free: machines and counters, and the base of the others */
export const pieces = (f: Feet, cars: readonly { k: CarK; x: number; y: number; z: number; yaw: number; dead: boolean }[]): Busy['round'] => cars.filter(c => Math.abs(c.x - f.x) < 12 && Math.abs(c.z - f.z) < 12).flatMap(c => FEEL[c.k].body.map(([a, r, b]) => ({ x: c.x + Math.sin(c.yaw) * a - Math.cos(c.yaw) * b, y: c.y, z: c.z + Math.cos(c.yaw) * a + Math.sin(c.yaw) * b, r })));
export const keepFree = (shops: readonly { x: number; z: number; yaw: number }[] | null, base: readonly [number, number] | null): Busy['free'] => [...(shops ? [...MACHINES.map(q => ({ x: q.x + Math.sin(q.yaw) * 1.6, z: q.z + Math.cos(q.yaw) * 1.6, r: 3 })), ...shops.map(s => ({ x: s.x + Math.sin(s.yaw) * 1.4, z: s.z + Math.cos(s.yaw) * 1.4, r: 2.6 }))] : []), ...(base ? [{ x: base[0], z: base[1], r: DUEL.base + 1.6 }] : [])];
/** the match has ice walls */
export const rich5 = (r: { gen?: number }) => (r.gen ?? 1) >= 5; /** the match has the rules of 3.7: more walls, shorter ones */ export const rich6 = (r: { gen?: number }) => (r.gen ?? 1) >= 6;
