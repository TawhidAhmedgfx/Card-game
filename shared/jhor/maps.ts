// The three arenas, as lists of solid shapes. The phone draws them and collides with them, the server checks sight lines with them.
import type { MapId, V3 } from './data';

/** Surfaces, drawn by one shader: see scene.ts. */
export const M = { concrete: 0, metal: 1, ridge: 2, plank: 3, stone: 4, grass: 5, sand: 6, panel: 7, hazard: 8, glow: 9, bark: 10, bag: 11, grate: 12 } as const;
export type Mat = (typeof M)[keyof typeof M];
/** b = box [w, h, d], c = upright cylinder [radius, height], r = rock [half sizes]. p is the centre. Turned by yaw, then pitch, then roll. */
export interface Solid { s: 'b' | 'c' | 'r'; p: V3; d: V3; y?: number; x?: number; z?: number; m: Mat; c: number; quiet?: boolean /* casts no shadow */ }
/** Things without a body: you can hide in them, bullets fly through. */
export interface Deco { k: 'bush' | 'crown' | 'palm' | 'vine' | 'fern'; p: V3; n: number }
export interface Lamp { p: V3; c: number; r: number; on?: boolean }
export interface Arena {
  id: MapId; half: [number, number]; top: number; solids: Solid[]; spawns: V3[]; loot: V3[]; deco: Deco[]; lamps: Lamp[];
  sky: { up: number; mid: number; low: number; fog: number; far: number; sun: V3; sunC: number; sunI: number; hemiUp: number; hemiLow: number; hemiI: number; inside?: boolean };
}
type O = Partial<Pick<Solid, 'x' | 'y' | 'z' | 'quiet'>>;
class Build {
  solids: Solid[] = []; spawns: V3[] = []; loot: V3[] = []; deco: Deco[] = []; lamps: Lamp[] = [];
  /** x, z = middle; y = bottom */
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, c: number, o: O = {}) { this.solids.push({ s: 'b', p: [x, y + h / 2, z], d: [w, h, d], m, c, ...o }); return this; }
  cyl(x: number, y: number, z: number, r: number, h: number, m: Mat, c: number, o: O = {}) { this.solids.push({ s: 'c', p: [x, y + h / 2, z], d: [r, h, r], m, c, ...o }); return this; }
  rock(x: number, y: number, z: number, a: number, b: number, d: number, c: number, turn = 0) { this.solids.push({ s: 'r', p: [x, y, z], d: [a, b, d], y: turn, m: M.stone, c }); return this; }
  /** A slope from a low point to a high one; the walking surface runs exactly through both. */
  ramp(a: V3, b: V3, w: number, m: Mat, c: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx, dz), len = Math.hypot(flat, dy), t = 0.3, y = Math.atan2(dx, dz), x = -Math.atan2(dy, flat), ny = flat / len, nf = -dy / len;
    this.solids.push({ s: 'b', p: [(a[0] + b[0]) / 2 - (dx / flat) * nf * t / 2, (a[1] + b[1]) / 2 - ny * t / 2, (a[2] + b[2]) / 2 - (dz / flat) * nf * t / 2], d: [w, t, len + 0.1], y, x, m, c }); return this;
  }
  /** A wall along x or z with openings: [middle, width, height, bottom] */
  wall(axis: 'x' | 'z', from: number, to: number, at: number, y: number, h: number, m: Mat, c: number, holes: [number, number, number, number?][] = [], t = 0.4) {
    const put = (a: number, b: number, y0: number, hh: number) => { if (b - a < 0.05 || hh < 0.05) return; const mid = (a + b) / 2; axis === 'x' ? this.box(mid, y0, at, b - a, hh, t, m, c) : this.box(at, y0, mid, t, hh, b - a, m, c); };
    let p = from; for (const [mid, w, hh, low = 0] of [...holes].sort((a, b) => a[0] - b[0])) { put(p, mid - w / 2, y, h); if (low) put(mid - w / 2, mid + w / 2, y, low); put(mid - w / 2, mid + w / 2, y + low + hh, h - low - hh); p = mid + w / 2; }
    put(p, to, y, h); return this;
  }
  rail(axis: 'x' | 'z', from: number, to: number, at: number, y: number, c = 0x3c4654) { const mid = (from + to) / 2, l = to - from; for (const h of [0.45, 0.95]) axis === 'x' ? this.box(mid, y + h, at, l, 0.08, 0.08, M.metal, c) : this.box(at, y + h, mid, 0.08, 0.08, l, M.metal, c); const n = Math.max(2, Math.round(l / 2.4)); for (let i = 0; i <= n; i++) { const q = from + (l * i) / n; axis === 'x' ? this.box(q, y, at, 0.1, 1.02, 0.1, M.metal, c) : this.box(at, y, q, 0.1, 1.02, 0.1, M.metal, c); } return this; }
  crate(x: number, y: number, z: number, s = 1.4, turn = 0, c = 0xb98a55) { return this.box(x, y, z, s, s, s, M.plank, c, { y: turn }); }
  bags(x: number, z: number, l: number, turn = 0, y = 0) { this.box(x, y, z, l, 0.62, 0.9, M.bag, 0xb9a06f, { y: turn }); return this.box(x, y + 0.62, z, l * 0.94, 0.5, 0.62, M.bag, 0xc4ab79, { y: turn }); }
  container(x: number, y: number, z: number, c: number, turn = 0) { return this.box(x, y, z, 6.1, 2.6, 2.44, M.ridge, c, { y: turn }); }
  bush(x: number, z: number, n = 1.3, y = 0) { this.deco.push({ k: 'bush', p: [x, y, z], n }); return this; }
  at(list: 'spawns' | 'loot', ...p: V3[]) { this[list].push(...p); return this; }
}
const WALK = 0x7f8894;

function outpost(): Arena {
  const b = new Build(), W = 44, wall = 0xc9bfa6, dark = 0x59616b;
  b.box(0, -1, 0, 2 * W + 8, 1, 2 * W + 8, M.sand, 0xd2b483);
  b.box(0, 0, 0, 52, 0.06, 11, M.concrete, 0xa8a496, { quiet: true }).box(0, 0, 0, 11, 0.07, 76, M.concrete, 0xa8a496, { quiet: true });
  for (const s of [-1, 1]) { b.box(0, 0, s * W, 2 * W + 1, 6, 1, M.concrete, wall).box(s * W, 0, 0, 1, 6, 2 * W + 1, M.concrete, wall); b.box(0, 6, s * W, 2 * W + 1, 0.35, 1.3, M.hazard, 0xf2b632).box(s * W, 6, 0, 1.3, 0.35, 2 * W + 1, M.hazard, 0xf2b632); }
  // Command building: ground floor, first floor, roof
  for (const s of [-1, 1]) {
    b.wall('x', -10, 10, s * 7, 0, 4, M.concrete, 0xb5b9b2, [[-5, 2.6, 2.8], [5, 2.6, 2.8]]).wall('z', -7, 7, s * 10, 0, 4, M.concrete, 0xb5b9b2, [[0, 3, 2.8]]);
    b.wall('x', -10, 10, s * 7, 4.3, 3.4, M.concrete, 0xc6c9c1, [[-6, 3.4, 1.7, 0.9], [0, 3.4, 1.7, 0.9], [6, 3.4, 1.7, 0.9]]).wall('z', -7, 7, s * 10, 4.3, 3.4, M.concrete, 0xc6c9c1, [[-3, 3, 2.8], [3.6, 2.4, 1.7, 0.9]]);
  }
  b.box(-5.5, 4, 0, 9.4, 0.3, 14.4, M.concrete, 0x9aa09a).box(6.6, 4, 0, 7.2, 0.3, 14.4, M.concrete, 0x9aa09a).box(1.1, 4, -4.7, 3.8, 0.3, 5, M.concrete, 0x9aa09a);
  b.ramp([1.1, 0, 6], [1.1, 4.3, -2.2], 2.8, M.concrete, 0x8f958f);
  b.box(-6.6, 7.7, 0, 7.6, 0.3, 14.8, M.concrete, 0x9aa09a).box(6.6, 7.7, 0, 7.6, 0.3, 14.8, M.concrete, 0x9aa09a).box(0, 7.7, 4.9, 5.6, 0.3, 5, M.concrete, 0x9aa09a).box(0, 7.7, -4.9, 5.6, 0.3, 5, M.concrete, 0x9aa09a);
  for (const s of [-1, 1]) { b.box(0, 8, s * 7.2, 20.8, 0.8, 0.35, M.concrete, dark).box(s * 10.2, 8, 3.9, 0.35, 0.8, 6.6, M.concrete, dark).box(s * 10.2, 8, -4.6, 0.35, 0.8, 5.2, M.concrete, dark); }
  b.box(-6.5, 8, -3.5, 3, 1.5, 2.2, M.metal, 0x8a949c).box(6.4, 8, 3.8, 2.2, 1.7, 2.8, M.metal, 0x8a949c).cyl(7.4, 8, -4.6, 0.16, 7, M.metal, 0xd9dee2).cyl(7.4, 11, -4.6, 1.2, 0.18, M.metal, 0xe9edf0);
  b.box(-6, 0, 0, 2.6, 1.05, 1.2, M.plank, 0x8f6b44).box(6.4, 0, -3.6, 1.2, 1.9, 3, M.metal, dark).box(5.6, 4.3, 2, 3, 1.05, 1.2, M.plank, 0x8f6b44).box(-7.2, 4.3, -3.4, 1.1, 2, 3.2, M.metal, dark).crate(-3.6, 4.3, 4.6, 1.2, 0.3);
  // Hangar in the east, with a gallery inside
  b.wall('z', -13, 13, 38, 0, 9, M.ridge, 0x7e8f7a, [[0, 3, 2.8], [-7, 4, 1.8, 5.6], [7, 4, 1.8, 5.6]]).wall('x', 22, 38, -13, 0, 9, M.ridge, 0x7e8f7a, [[29, 3, 2.8]]).wall('x', 22, 38, 13, 0, 9, M.ridge, 0x7e8f7a, [[29, 3, 2.8]]);
  b.wall('z', -13, 13, 22, 0, 9, M.ridge, 0x889a83, [[0, 14, 6.4]]).box(26, 9, 0, 8.8, 0.35, 27, M.ridge, 0x6f7f6d).box(35.6, 9, 0, 5.6, 0.35, 27, M.ridge, 0x6f7f6d).box(31.6, 9, 9.5, 2.6, 0.35, 8, M.ridge, 0x6f7f6d).box(31.6, 9, -9.5, 2.6, 0.35, 8, M.ridge, 0x6f7f6d);
  b.box(36, 4.4, 0, 3.6, 0.25, 25.4, M.grate, WALK).rail('z', -12.6, 2, 34.2, 4.65);
  b.ramp([32.6, 0, 11.4], [32.6, 4.65, 4.6], 2, M.grate, WALK).box(33.4, 4.4, 3.4, 3.6, 0.25, 2.4, M.grate, WALK);
  b.box(28, 0, 0, 7.4, 1.5, 2.6, M.metal, 0x5f7259).box(25.6, 1.5, 0, 2.2, 1.3, 2.5, M.metal, 0x6d8265).box(29.6, 1.5, 0, 4, 0.5, 2.6, M.plank, 0x8f6b44); for (const z of [-1.35, 1.35]) for (const x of [25.4, 28.4, 30.6]) b.box(x, 0, z, 1.1, 1.05, 0.35, M.metal, 0x23272b);
  b.crate(25, 0, 10, 1.6).crate(26.8, 0, 10.4, 1.3, 0.4).crate(25.3, 1.6, 10, 1.2, 0.2).crate(26, 0, -10, 1.7, 0.1).crate(24.4, 0, -8.8, 1.2, 0.5).crate(36.4, 4.65, -9, 1.2).crate(36.6, 4.65, 7.4, 1.2, 0.3);
  // Bridge between the command building and the hangar roof
  b.box(16, 7.5, -4.6, 12.4, 0.25, 2.6, M.grate, WALK).rail('x', 10.4, 21.8, -5.9, 7.75).rail('x', 10.4, 21.8, -3.3, 7.75).ramp([21.4, 7.75, -4.6], [24, 9.35, -4.6], 2.6, M.grate, WALK).box(14, 0, -4.6, 0.7, 7.5, 0.7, M.metal, dark).box(19, 0, -4.6, 0.7, 7.5, 0.7, M.metal, dark);
  // Container yard in the west
  const reds = [0xc8503d, 0x3f7fb0, 0x4f9a6d, 0xd9973a, 0x7a6bb0];
  ([[-24, -8, 0, 0], [-24, -5, 0, 1], [-31, -8, Math.PI / 2, 2], [-34.4, -8, Math.PI / 2, 3], [-24, 3, 0, 4], [-31, 3.2, 0, 1], [-24, 10.6, 0.12, 2], [-32.6, 11, Math.PI / 2, 0], [-19, 14, Math.PI / 2, 3], [-37.6, 2, Math.PI / 2, 4]] as const).forEach(([x, z, r, i]) => b.container(x, 0, z, reds[i], r));
  ([[-24, -6.6, 0, 3], [-31, -8, Math.PI / 2, 0], [-27.6, 3.1, 0, 2], [-32.6, 11, Math.PI / 2, 4]] as const).forEach(([x, z, r, i]) => b.container(x, 2.6, z, reds[i], r));
  b.container(-24, 5.2, -6.6, reds[1], 0.35).box(-28, 5.2, -7.4, 3, 0.2, 1.8, M.plank, 0x9a7446).ramp([-18.4, 0, -4.8], [-21, 2.6, -4.8], 2, M.plank, 0x9a7446).ramp([-27.8, 2.6, 6.8], [-27.6, 5.2, 4.2], 1.8, M.plank, 0x9a7446).box(-28.6, 2.4, 8.4, 5, 0.2, 3.4, M.plank, 0x9a7446);
  // Watchtowers
  for (const [x, z, h] of [[-34, -34, 8.5], [34, -34, 8.5], [-34, 34, 8.5], [34, 34, 8.5]] as const) {
    for (const a of [-2, 2]) for (const c of [-2, 2]) b.box(x + a, 0, z + c, 0.42, h + 3, 0.42, M.metal, 0x5f6b58);
    b.box(x, h, z, 5.4, 0.3, 5.4, M.plank, 0x9a7446).box(x, h + 3, z, 6.2, 0.3, 6.2, M.ridge, 0x6b7a63); for (const s of [-1, 1]) b.box(x, h + 0.3, z + s * 2.55, 5.4, 0.95, 0.22, M.plank, 0xa98253).box(x + s * 2.55, h + 0.3, z + 0.9 * Math.sign(z), 0.22, 0.95, 3.3, M.plank, 0xa98253);
    const s = -Math.sign(x), q = -Math.sign(z); b.box(x + s * 4, 4, z + q * 1.4, 2.8, 0.25, 6, M.plank, 0x9a7446).ramp([x + s * 4, 0, z + q * 11.4], [x + s * 4, 4.25, z + q * 4.3], 2, M.plank, 0x9a7446);
    b.box(x + s * 4, 0, z + q * 3.9, 0.3, 4, 0.3, M.metal, 0x5f6b58).box(x + s * 4, 0, z - q * 1.1, 0.3, 4, 0.3, M.metal, 0x5f6b58);
  }
  // Fuel tanks, trucks, cover in the open
  for (const [x, z] of [[-14, -30], [-7.6, -31]] as const) b.cyl(x, 0, z, 2.7, 5.4, M.metal, 0xdfe3e2).cyl(x, 5.4, z, 2.3, 0.3, M.hazard, 0xf2b632); b.box(-10.8, 2.6, -30.5, 3, 0.4, 0.4, M.metal, 0xb84a3a).box(-10.8, 5.45, -30.5, 3, 0.2, 1.4, M.grate, WALK);
  for (const [x, z, r] of [[16, 28, 0.5], [-15, 30, -0.3]] as const) { b.box(x, 0.5, z, 2.5, 1.1, 6.4, M.metal, 0x66775b, { y: r }); b.box(x + Math.sin(r) * 2.1, 1.6, z + Math.cos(r) * 2.1, 2.4, 1.2, 1.9, M.metal, 0x72866a, { y: r }); b.box(x - Math.sin(r) * 1.2, 1.6, z - Math.cos(r) * 1.2, 2.5, 1.7, 3.8, M.bag, 0x8c9a72, { y: r }); for (const a of [-2, 0.4, 2]) b.box(x + Math.sin(r) * a, 0, z + Math.cos(r) * a, 2.7, 0.95, 0.95, M.metal, 0x23272b, { y: r }); }
  for (const [x, z, l, r] of [[-15, 0, 5, Math.PI / 2], [15.5, 4, 5, Math.PI / 2], [0, 14, 7, 0], [0, -14, 7, 0], [-8, 21, 5, 0.6], [9, 20, 5, -0.5], [8, -23, 6, 0.3], [-20, -20, 5, 0.8], [22, -20, 5, -0.7], [24, 20, 5, 0.9], [-24, 22, 5, -0.8], [0, 34, 7, 0], [2, -36, 6, 0]] as const) b.bags(x, z, l, r);
  for (const [x, z] of [[3.4, 25], [-3, 27], [16, -28], [19, -31], [28, 26], [-29, 25], [-38, -20], [39, 22], [12, -16], [-13, 16]] as const) b.box(x, 0, z, 2.4, 1.15, 0.9, M.concrete, 0xb0ada1, { y: x * 0.37 });
  for (const [x, z, c] of [[13.4, 9.6, 0xb84a3a], [14.2, 10.2, 0x3f7fb0], [13.6, 10.9, 0xb84a3a], [-12.4, -10, 0xd9973a], [-13, -10.8, 0xb84a3a], [20, 8.8, 0x4f9a6d], [30, -17, 0xd9973a], [30.9, -17.3, 0x3f7fb0]] as const) b.cyl(x, 0, z, 0.42, 1.2, M.ridge, c);
  for (const [x, z] of [[17, -10], [18.7, -10.5], [-17, 22], [6, 30], [-3, -26], [-38, 24], [38, -22]] as const) b.crate(x, 0, z, 1.5, x * 0.2); b.crate(17.8, 1.5, -10.2, 1.2, 0.5);
  for (const [x, z, n] of [[-40, -9, 1.5], [-40, 14, 1.3], [40, 18, 1.5], [18, 39, 1.6], [-20, 39, 1.4], [20, -39, 1.6], [-22, -38, 1.3], [40, -17, 1.3], [-16, 8, 1.1], [15, 16, 1.2], [-9, -20, 1.1]] as const) b.bush(x, z, n);
  b.lamps.push({ p: [0, 3.6, 0], c: 0xffd9a0, r: 9, on: true }, { p: [-6, 7.3, 0], c: 0xffd9a0, r: 8, on: true }, { p: [6, 7.3, 0], c: 0xffd9a0, r: 8, on: true }, { p: [30, 8.4, -6], c: 0xfff0d0, r: 13, on: true }, { p: [30, 8.4, 6], c: 0xfff0d0, r: 13, on: true });
  b.at('spawns', [-40, 0, -40], [40, 0, -40], [-40, 0, 40], [40, 0, 40], [0, 0, -40], [0, 0, 40], [-40, 0, 0], [41, 0, 0], [-22, 0, -30], [22, 0, 34], [-24, 0, 34], [24, 0, -26], [-14, 0, 6], [14, 0, -9], [0, 0, 22], [0, 0, -20], [-20, 0, 0], [30, 0, 9], [-38, 0, 18], [38, 0, -28], [8, 0, 38], [-28, 0, -16], [17, 0, 20], [-8, 0, 35]);
  b.at('loot', [-6, 1.05, 0], [6, 0, 3], [-7, 4.3, 3], [6, 4.3, -4], [7, 8, 0], [-7, 8, 4.6], [0, 8, 5.2], [30, 0, -8], [27.4, 1.5, 0], [36, 4.65, -4], [36, 4.65, 10.5], [27, 9.35, 6], [36, 9.35, -8], [16, 7.75, -4.6], [-24, 2.6, 3], [-24, 7.8, -6.6], [-31, 5.2, -8], [-28.6, 2.6, 8.4], [-32.6, 5.2, 11], [-27.6, 0, 0], [-34, 8.8, -34], [34, 8.8, -34], [-34, 8.8, 34], [34, 8.8, 34], [-30, 4.25, 32], [30, 4.25, -32], [-14, 5.7, -30], [-10.8, 0, -27], [0, 0, 16], [0, 0, -16], [-13, 0, 0], [13, 0, 3], [17, 1.5, -10], [16, 0, 32.6], [-19, 0, 28], [8, 0, 24], [-8, 0, 25], [0, 0, 36.4], [2, 0, -33], [22, 0, -16], [-19, 0, -16], [23, 0, 23], [-40, 0, 6], [40, 0, -10], [40, 0, 15], [20, 0, -34], [-26, 0, -26], [-38, 0, 26], [-18, 0, 10.4], [9, 0, -30]);
  return { id: 'outpost', half: [W - 0.9, W - 0.9], top: 27, solids: b.solids, spawns: b.spawns, loot: b.loot, deco: b.deco, lamps: b.lamps, sky: { up: 0x3f86cf, mid: 0xa9d3ee, low: 0xf6e2bd, fog: 0xe3d8bf, far: 190, sun: [0.55, 0.78, 0.36], sunC: 0xfff0d2, sunI: 2.5, hemiUp: 0xc9e2ff, hemiLow: 0xa98d62, hemiI: 1.5 } };
}

function bunker(): Arena {
  const b = new Build(), X = 38, Z = 32, H = 15, wall = 0x59646f, pale = 0x7b8895, floor = 0x4b545e, warm = 0xffa64d, cold = 0x59d8ff, L2 = 5.6, L3 = 10.4;
  b.box(0, -1, 0, 2 * X + 6, 1, 2 * Z + 6, M.panel, floor).box(0, H, 0, 2 * X + 6, 1, 2 * Z + 6, M.panel, 0x2f363e, { quiet: true });
  for (const s of [-1, 1]) b.box(0, 0, s * (Z + 0.5), 2 * X + 2, H, 1, M.panel, wall, { quiet: true }).box(s * (X + 0.5), 0, 0, 1, H, 2 * Z + 2, M.panel, wall, { quiet: true });
  for (const s of [-1, 1]) for (const y of [2.6, 8.2]) b.box(0, y, s * (Z - 0.06), 2 * X, 0.16, 0.14, M.glow, s > 0 ? warm : cold, { quiet: true }).box(s * (X - 0.06), y, 0, 0.14, 0.16, 2 * Z, M.glow, s > 0 ? warm : cold, { quiet: true });
  // The reactor in the middle of the hall
  b.cyl(0, 0, 0, 3.4, 1.4, M.metal, 0x39424c).cyl(0, 1.4, 0, 2.1, H - 1.4, M.glow, 0x35e0ff, { quiet: true }); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; b.box(Math.sin(a) * 2.5, 1.4, Math.cos(a) * 2.5, 0.55, H - 1.4, 0.55, M.metal, 0x2f3740, { y: a, quiet: true }); }
  for (const y of [4.1, 8.8, 12.4]) b.cyl(0, y, 0, 2.75, 0.5, M.metal, 0x4c5763, { quiet: true });
  // Ring around it on level 2, with four bridges
  for (const s of [-1, 1]) { b.box(0, L2 - 0.3, s * 7, 17, 0.3, 3, M.grate, WALK).box(s * 7, L2 - 0.3, 0, 3, 0.3, 11, M.grate, WALK).box(0, L2 - 0.3, s * 13, 3, 0.3, 9, M.grate, WALK).box(s * 13.4, L2 - 0.3, 0, 9.8, 0.3, 3, M.grate, WALK);
    b.rail('x', -8.5, -1.6, s * 8.5, L2).rail('x', 1.6, 8.5, s * 8.5, L2).rail('z', -8.5, -1.6, s * 8.5, L2).rail('z', 1.6, 8.5, s * 8.5, L2); for (const q of [-1, 1]) b.box(q * 7.9, 0, s * 7.9, 0.6, L2 - 0.3, 0.6, M.metal, 0x39424c); }
  // Walls of the hall, with gates below and above
  for (const s of [-1, 1]) {
    b.wall('x', -18, 18, s * 17.3, 0, L2 - 0.3, M.panel, pale, [[-10, 4, 3.4], [0, 5, 3.6], [10, 4, 3.4]]).wall('z', -17.3, 17.3, s * 18, 0, L2 - 0.3, M.panel, pale, [[-9.5, 4, 3.4], [0, 4, 3.6], [9.5, 4, 3.4]]);
    b.wall('x', -18, 18, s * 17.3, L2, H - L2, M.panel, pale, [[-10.5, 5, 2.6, 1], [0, 3.2, 3.2], [10.5, 5, 2.6, 1]]).wall('z', -17.3, 17.3, s * 18, L2, H - L2, M.panel, pale, [[-9.5, 5, 2.6, 1], [0, 3.2, 3.2], [9.5, 5, 2.6, 1]]);
  }
  // Level 2 floor around the hall
  for (const s of [-1, 1]) b.box(0, L2 - 0.3, s * 24.7, 2 * X, 0.3, 14.6, M.panel, 0x56616c).box(s * 32.3, L2 - 0.3, 0, 11.4, 0.3, 7, M.panel, 0x56616c).box(s * 22.3, L2 - 0.3, 0, 8.6, 0.3, 34.6, M.panel, 0x56616c).box(s * 32.3, L2 - 0.3, s * 14.4, 11.4, 0.3, 6, M.panel, 0x56616c);
  // Ways up
  for (const s of [-1, 1]) { b.ramp([s * 29.6, 0, s * -4.4], [s * 29.6, L2, s * -15.8], 3, M.grate, WALK).ramp([s * 35, 0, s * 13.6], [s * 35, L2, s * 3.4], 3, M.grate, WALK); b.rail('z', Math.min(s * -4, s * -15.6), Math.max(s * -4, s * -15.6), s * 27.8, L2); }
  // Level 3: beams and platforms for people who fly
  for (const s of [-1, 1]) { b.box(s * 12, L3, 0, 1.3, 0.4, 34, M.metal, 0x3c4751).box(0, L3, s * 12, 34, 0.4, 1.3, M.metal, 0x3c4751).box(s * 14.6, L3, s * 14, 5, 0.4, 5, M.grate, WALK).box(s * -14.6, L3, s * 14, 5, 0.4, 5, M.grate, WALK); b.box(0, L3 - 0.2, s * 28.4, 24, 0.3, 5, M.grate, WALK).rail('x', -12, 12, s * 25.9, L3 + 0.1); }
  // Rooms below
  for (const s of [-1, 1]) {
    b.wall('z', s > 0 ? 17.5 : -32, s > 0 ? 32 : -17.5, 13 * s, 0, L2 - 0.3, M.panel, wall, [[s * 24.6, 3, 3]]).wall('z', s > 0 ? 17.5 : -32, s > 0 ? 32 : -17.5, -13 * s, 0, L2 - 0.3, M.panel, wall, [[s * 24.6, 3, 3]]);
    b.wall('z', s > 0 ? 17.5 : -32, s > 0 ? 32 : -17.5, 19 * s, L2, 4.6, M.panel, wall, [[s * 22, 3, 3], [s * 28.6, 3, 1.6, 1]]);
    for (const x of [-9, -5, 5, 9]) b.box(x, 0, s * 28.6, 1.4, 2.5, 3.6, M.metal, 0x3b4752).box(x + 0.72, 1.5, s * 28.6, 0.06, 0.3, 2.6, M.glow, s > 0 ? warm : cold, { quiet: true });
    b.box(s * 24, 0, s * 24.6, 3.4, 1.15, 1.4, M.metal, 0x46525e).box(s * 33.4, 0, s * -24, 1.6, 3.4, 6, M.metal, 0x46525e).box(s * -28, 0, s * 25, 1.4, 1.15, 5, M.metal, 0x46525e);
    b.box(s * 27, L2, s * 24, 4.4, 1.1, 1.3, M.metal, 0x46525e).box(s * -26, L2, s * 28, 1.3, 2.2, 4, M.metal, 0x46525e).box(s * 8, L2, s * 23, 1.3, 1.15, 4, M.metal, 0x46525e).box(s * -7, L2, s * 26.6, 5, 1.15, 1.2, M.metal, 0x46525e);
  }
  // Cover in the hall and the corridors
  for (const [x, z, r] of [[-13, 8, 0], [13, -8, 0], [-8, -13, 0.4], [8, 13, 0.4], [-14.6, -14, 0.8], [14.6, 14, 0.8], [23, 8, 0], [-23, -8, 0], [33, -22, 0.2], [-33, 22, 0.2], [24, -13, 0.3], [-24, 13, 0.3], [3, 21, 0.1], [-3, -21, 0.1]] as const) b.crate(x, 0, z, 1.6, r, 0x7d8a72).crate(x + 1.5, 0, z + 0.4, 1.1, r + 0.5, 0x9a7f55);
  for (const [x, z, y] of [[-13, 8, 1.6], [13, -8, 1.6], [23, 8, 1.6], [-23, -8, 1.6]] as const) b.crate(x, y, z, 1.1, 0.5, 0x9a7f55);
  for (const s of [-1, 1]) { b.box(s * 5.6, 0, s * 12, 4.6, 1.2, 0.9, M.concrete, 0x8d959c).box(s * -5.6, 0, s * 12, 4.6, 1.2, 0.9, M.concrete, 0x8d959c).box(s * 12, 0, 0, 0.9, 1.2, 4, M.concrete, 0x8d959c); for (const z of [-9, 9]) b.cyl(s * 36.6, 0, z, 0.8, H, M.metal, 0x6a4b3a, { quiet: true }); b.cyl(s * 26, 0, s * 10.6, 0.45, 1.25, M.ridge, 0xd9973a).cyl(s * 26.9, 0, s * 10.9, 0.45, 1.25, M.ridge, 0xc8503d); }
  for (const s of [-1, 1]) for (const x of [-26, 0, 26]) b.box(x, H - 0.5, s * 24, 6, 0.16, 0.7, M.glow, 0xfff1d6, { quiet: true });
  b.lamps.push({ p: [0, 7, 0], c: 0x35e0ff, r: 24 }, { p: [0, 1.6, 4.4], c: 0x35e0ff, r: 9 }); for (const s of [-1, 1]) { for (const x of [-26, 0, 26]) b.lamps.push({ p: [x, H - 1.2, s * 24], c: 0xfff1d6, r: 17 }, { p: [x, 4.7, s * 25], c: s > 0 ? warm : cold, r: 11, on: true }); b.lamps.push({ p: [s * 30, 4.7, 0], c: s > 0 ? warm : cold, r: 11, on: true }, { p: [s * 30, 12, 0], c: 0xfff1d6, r: 17 }, { p: [s * 13, 12.6, 13], c: 0xdfeaff, r: 15 }, { p: [s * 13, 12.6, -13], c: 0xdfeaff, r: 15 }); }
  b.at('spawns', [-35, 0, -29], [35, 0, 29], [-35, 0, 29], [35, 0, -29], [0, 0, 24], [0, 0, -24], [22, 0, 0], [-22, 0, 0], [15, 0, 8], [-15, 0, -8], [-18, L2, 23], [18, L2, -23], [35, L2, 0], [-35, L2, 0], [24, L2, 14], [-24, L2, -14], [0, L2, 29], [0, L2, -29], [30, 0, 18], [-30, 0, -18], [-11, 0, 15], [11, 0, -15], [-35, L2, 22], [35, L2, -22]);
  b.at('loot', [4.6, 0, 4.6], [-4.6, 0, -4.6], [7, L2, 7], [-7, L2, 7], [7, L2, -7], [-7, L2, -7], [14.6, L3 + 0.4, 14], [-14.6, L3 + 0.4, 14], [14.6, L3 + 0.4, -14], [-14.6, L3 + 0.4, -14], [0, L3 + 0.4, 12], [0, L3 + 0.4, -12], [0, L3 + 0.1, 28.4], [0, L3 + 0.1, -28.4], [9, L3 + 0.1, 28.4], [-9, L3 + 0.1, -28.4], [0, 0, 30], [0, 0, -30], [7, 0, 26], [-7, 0, -26], [16, 0, 29], [-16, 0, 29], [16, 0, -29], [-16, 0, -29], [24, 1.15, 24.6], [-24, 1.15, -24.6], [33, 0, 25], [-33, 0, -25], [29, 0, -27], [-29, 0, 27], [24, 0, 4], [-24, 0, -4], [33, 0, 0], [-33, 0, 0], [22, L2, 20], [-22, L2, -20], [30, L2, 29], [-30, L2, -29], [30, L2, -28], [-30, L2, 28], [21, L2, 0], [-21, L2, 0], [8, L2, 29], [-8, L2, -29], [13, 0, 13], [-13, 0, -13], [-14, 0, 2], [14, 0, -2], [36, L2, 14], [-36, L2, -14]);
  return { id: 'bunker', half: [X - 0.1, Z - 0.1], top: H - 0.2, solids: b.solids, spawns: b.spawns, loot: b.loot, deco: b.deco, lamps: b.lamps, sky: { up: 0x10151b, mid: 0x161d25, low: 0x1d2630, fog: 0x1c2630, far: 120, sun: [0.2, 0.95, 0.28], sunC: 0xcfe2ff, sunI: 1.1, hemiUp: 0xb4c8dc, hemiLow: 0x6a727b, hemiI: 2.3, inside: true } };
}

function ruins(): Arena {
  const b = new Build(), W = 46, st = 0xa9a68c, old = 0x8f9478, moss = 0x8b9a6b;
  b.box(0, -1, 0, 2 * W + 30, 1, 2 * W + 30, M.grass, 0x6f9a4a);
  // Cliffs all around
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = (W + 3.4) * Math.min(k, 1.2); b.rock(Math.cos(a) * r, 2.5 + (i % 3), Math.sin(a) * r, 6, 7 + (i % 4) * 1.4, 6, i % 2 ? 0x7f8a72 : 0x8d957c, i); }
  // The temple: a hollow base with tunnels, three terraces, a shrine on top
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.box(s * 9, 0, q * 9, 11, 3.4, 11, M.stone, st);
  b.box(0, 3.4, 0, 29, 0.6, 29, M.stone, st); b.box(0, 4, 0, 21, 2.6, 21, M.stone, old).box(0, 6.6, 0, 14, 2.6, 14, M.stone, st).box(0, 9.2, 0, 9.4, 0.5, 9.4, M.stone, old);
  for (const s of [-1, 1]) { b.ramp([s * 21.8, 0, s * 4.5], [s * 14.2, 4, s * 4.5], 3.4, M.stone, moss).ramp([s * -5.4, 4, s * 14.3], [s * -5.4, 6.6, s * 10], 3.4, M.stone, moss).ramp([s * 10.6, 6.6, s * -3], [s * 6.8, 9.25, s * -3], 3, M.stone, moss).ramp([s * -5, 0, s * 21.8], [s * -5, 4, s * 14.2], 3.2, M.stone, moss); }
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.cyl(s * 3.5, 9.7, q * 3.5, 0.55, 3.6, M.stone, st); b.box(0, 13.3, 0, 9.6, 0.7, 9.6, M.stone, old).box(0, 14, 0, 6, 0.8, 6, M.stone, st).box(0, 9.7, 0, 1.6, 1.1, 1.6, M.stone, 0xc9b36b);
  for (const s of [-1, 1]) b.box(s * 13.9, 4, s * 9, 0.7, 1.2, 9, M.stone, old).box(s * -9, 4, s * 13.9, 9, 1.2, 0.7, M.stone, old).box(s * 9.6, 6.6, s * 6.4, 0.7, 1.1, 6, M.stone, st).box(s * -6.4, 6.6, s * 9.6, 6, 1.1, 0.7, M.stone, st);
  b.lamps.push({ p: [0, 2.6, 0], c: 0xffb45c, r: 11, on: true }, { p: [0, 12.6, 0], c: 0xffd27a, r: 9, on: true }, { p: [9, 2.6, 0], c: 0xffb45c, r: 7, on: true }, { p: [-9, 2.6, 0], c: 0xffb45c, r: 7, on: true });
  // Big trees with platforms and rope bridges
  const trees: V3[] = [[-28, 0, -26], [-28, 0, 4], [27, 0, 28], [28, 0, -6], [2, 0, -34], [-6, 0, 34]];
  for (const [x, , z] of trees) { b.cyl(x, 0, z, 1.25, 16, M.bark, 0x7a5a3c); b.cyl(x, 6.7, z, 4, 0.3, M.plank, 0x9b7748); b.deco.push({ k: 'crown', p: [x, 16.5, z], n: 7.5 }, { k: 'crown', p: [x + 3, 14, z - 2.5], n: 4.4 }, { k: 'crown', p: [x - 3.2, 14.6, z + 2], n: 4.8 }); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.4; b.box(x + Math.sin(a) * 1.2, 0, z + Math.cos(a) * 1.2, 0.7, 1.1, 1.8, M.bark, 0x6d4f34, { y: a, x: 0.5 }); } }
  const rope = (a: V3, c: V3) => { const n = Math.hypot(c[0] - a[0], c[2] - a[2]), ux = (c[0] - a[0]) / n, uz = (c[2] - a[2]) / n, y = Math.atan2(ux, uz), k = Math.max(3, Math.round(n / 3.4)); for (let i = 0; i < k; i++) { const m = (i + 0.5) / k, sag = 1.1 * 4 * m * (1 - m) * Math.min(1, n / 22); b.box(a[0] + ux * n * m, a[1] + (c[1] - a[1]) * m - sag - 0.2, a[2] + uz * n * m, 1.9, 0.2, n / k + 0.12, M.plank, i % 2 ? 0x9b7748 : 0x8d6b3f, { y, x: -Math.atan2(c[1] - a[1] - 1.1 * 4 * (1 - 2 * m) * Math.min(1, n / 22), n) }); for (const s of [-1, 1]) b.box(a[0] + ux * n * m + uz * s * 0.95, a[1] + (c[1] - a[1]) * m - sag + 0.7, a[2] + uz * n * m - ux * s * 0.95, 0.06, 0.06, n / k, M.bark, 0x5d4630, { y, x: -Math.atan2(c[1] - a[1] - 1.1 * 4 * (1 - 2 * m) * Math.min(1, n / 22), n), quiet: true }); } };
  const edge = (t: V3, u: V3, r = 3.7): V3 => { const n = Math.hypot(u[0] - t[0], u[2] - t[2]); return [t[0] + ((u[0] - t[0]) / n) * r, 7, t[2] + ((u[2] - t[2]) / n) * r]; };
  rope(edge(trees[0], trees[1]), edge(trees[1], trees[0])); rope(edge(trees[2], trees[3]), edge(trees[3], trees[2])); rope(edge(trees[1], [-10, 0, 3]), [-10.3, 6.6, 3.2]); rope(edge(trees[3], [10, 0, -5]), [10.3, 6.6, -5.4]); rope(edge(trees[0], trees[4]), edge(trees[4], trees[0]));
  for (const [x, , z] of trees) { const s = x > 0 ? -1 : 1; b.ramp([x + s * 10.6, 0, z + 2.6], [x + s * 3.4, 6.98, z + 1.6], 1.7, M.plank, 0x8d6b3f); }
  // A gate, broken walls and columns
  const arch = (x: number, z: number, r: number, h = 5) => { for (const s of [-1, 1]) b.box(x + Math.cos(r) * s * 2.6, 0, z - Math.sin(r) * s * 2.6, 1.5, h, 1.5, M.stone, st, { y: r }); b.box(x, h, z, 7.4, 1.1, 1.7, M.stone, old, { y: r }); };
  arch(0, 26, 0); arch(0, -24, 0); arch(24, 14, 1.1, 4.4); arch(-22, -14, 0.9, 4.4); arch(-38, 22, 1.57, 4.6); arch(38, -24, 1.57, 4.6);
  for (const [x, z, l, h, r] of [[-15, 24, 9, 2.6, 0.2], [-20, 26.4, 5, 1.5, 1.4], [15, 25, 8, 2.2, -0.3], [18, -20, 9, 2.8, 0.4], [23, -24, 5, 1.4, 1.6], [-14, -22, 8, 2, -0.4], [-36, -10, 9, 2.4, 1.5], [37, 8, 9, 2.6, 1.5], [36, 18, 6, 1.4, 0.2], [-36, 34, 8, 2.2, 0.1], [12, 38, 8, 1.6, 0], [-14, 40, 7, 2.4, 0.1], [18, -38, 9, 2, 0], [-18, -38, 8, 1.4, 0.1], [38, 38, 6, 2, 0.8], [-39, -34, 6, 2, 0.8]] as const) b.box(x, 0, z, l, h, 0.9, M.stone, h > 2 ? st : old, { y: r }).box(x + Math.cos(r) * l * 0.28, h, z - Math.sin(r) * l * 0.28, l * 0.4, 0.8, 0.9, M.stone, old, { y: r });
  for (const [x, z, h] of [[-8, 27, 5], [8, 27, 3], [-8, -25, 2.4], [8, -25, 5.4], [20, 4, 2.2], [-20, -3, 4.6], [-20, 10, 1.6], [20, -12, 4.8], [30, 38, 3], [-30, -38, 4]] as const) b.cyl(x, 0, z, 0.75, h, M.stone, st).cyl(x, 0, z, 1.05, 0.5, M.stone, old);
  b.box(15.6, 0.1, 32, 7, 1.4, 1.4, M.stone, st, { y: 0.7 }).box(-31, 0.1, 15, 6, 1.4, 1.4, M.stone, st, { y: -0.5 });
  for (const [x, z, a, h, d] of [[-34, -18, 3, 2.4, 2.6], [33, -16, 2.6, 2, 3], [-24, 33, 2.8, 2.2, 2.4], [25, 38, 2.4, 1.8, 2.6], [12, -31, 2.4, 1.9, 2.2], [-10, -31, 2, 1.6, 2.4], [40, 28, 2.4, 2.6, 2.4], [-41, 6, 2.2, 2.8, 2.6], [18, 18, 1.8, 1.5, 1.7], [-17, 15, 1.7, 1.4, 2], [-16, -9, 1.5, 1.2, 1.6], [36, -38, 2.5, 2.4, 2.3]] as const) b.rock(x, h * 0.35, z, a, h, d, x > 0 ? 0x8d957c : 0x868f76, x);
  for (const [x, z, n] of [[-12, 20, 1.5], [12, 20.6, 1.3], [-24, -8, 1.6], [24, 2, 1.5], [18, 9, 1.2], [-18, 20, 1.4], [30, 12, 1.7], [-34, -28, 1.7], [-33, 28, 1.6], [34, -30, 1.6], [8, -20, 1.3], [-8, -19, 1.4], [6, 36, 1.5], [-22, 40, 1.6], [26, -34, 1.6], [-40, -20, 1.6], [41, 0, 1.6], [-26, 14, 1.4], [23, -15, 1.4], [0, 41, 1.6], [-30, -2.6, 1.5], [33, 24, 1.5]] as const) b.bush(x, z, n);
  for (const [x, z, n] of [[-40, 40, 7], [40, -40, 7.5], [41, 16, 6.5], [-41, -14, 7], [16, 41, 6.8], [-26, -41, 7.2], [22, 24, 6], [-20, 6, 6.4], [30, -28, 6.6], [-12, 30, 6]] as const) { b.cyl(x, 0, z, 0.32, n, M.bark, 0x8a6a45); b.deco.push({ k: 'palm', p: [x, n, z], n: 3.2 }); }
  for (let i = 0; i < 70; i++) { const a = i * 2.399, r = 17 + ((i * 7.3) % 27); b.deco.push({ k: 'fern', p: [Math.cos(a) * r, 0, Math.sin(a) * r], n: 0.5 + (i % 4) * 0.14 }); }
  b.at('spawns', [-33, 0, -36], [33, 0, 34], [-41, 0, 30], [41, 0, -32], [0, 0, 38], [0, 0, -40], [-36, 0, 0], [36, 0, -2], [-18, 0, 32], [20, 0, 34], [-20, 0, -32], [22, 0, -30], [17, 0, 0], [-17, 0, 0], [0, 0, 19], [0, 0, -19], [-33, 0, 12], [32, 0, 6], [-24, 0, -20], [27, 0, 18], [-8, 0, 40], [10, 0, -38], [40, 0, 10], [-41, 0, -26]);
  b.at('loot', [0, 0, 6], [0, 0, -6], [6, 0, 0], [-6, 0, 0], [12, 4, -12], [-12, 4, 12], [12.4, 4, 2], [-12.4, 4, -2], [8.6, 6.6, 2], [-8.6, 6.6, -2], [0, 6.6, 8.6], [0, 6.6, -8.6], [2.4, 9.7, 2.4], [-2.4, 9.7, -2.4], [0, 14.8, 0], [-28, 7, -28.4], [-30.4, 7, 4], [29.4, 7, 28], [30.4, 7, -6], [2, 7, -36.4], [-6, 7, 36.4], [-28, 6.2, -11], [27.6, 6.2, 11], [0, 0, 28], [0, 0, -27], [-15, 0, 26.4], [15, 0, 27.6], [19, 0, -17.6], [-14, 0, -25], [-33, 0, -10], [34, 0, 8], [-36, 0, 31], [36, 0, 20.4], [26, 0, 14], [-27, 0, -17], [-39, 0, 14], [39, 0, -17], [12, 0, 35.6], [-14, 0, 37], [18, 0, -35], [-18, 0, -35.4], [22, 0, 8], [-22, 0, 14], [38, 0, 34], [-37, 0, -37], [30, 0, -22], [-31, 0, -31], [-24, 0, 20], [8, 0, 22], [-9, 0, -22]);
  return { id: 'ruins', half: [W - 1.6, W - 1.6], top: 30, solids: b.solids, spawns: b.spawns, loot: b.loot, deco: b.deco, lamps: b.lamps, sky: { up: 0x2f7fb8, mid: 0x9fd6d2, low: 0xe9f2c4, fog: 0xbfdcc0, far: 170, sun: [-0.48, 0.74, 0.47], sunC: 0xfff2c4, sunI: 2.4, hemiUp: 0xcdefff, hemiLow: 0x66803f, hemiI: 1.45 } };
}
const made: Partial<Record<MapId, Arena>> = {};
export const arena = (id: MapId): Arena => (made[id] ??= id === 'bunker' ? bunker() : id === 'ruins' ? ruins() : outpost());

// ---------- Straight lines through the arena ----------
type Ready = Solid & { r: number[]; far: number };
const ready = new WeakMap<Arena, Ready[]>();
/** The turn of a solid as a 3x3 matrix, rows = its own axes in the world. */
export function axes(y = 0, x = 0, z = 0): number[] {
  const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z);
  return [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx];
}
const solids = (a: Arena) => { let l = ready.get(a); if (!l) ready.set(a, (l = a.solids.map(s => ({ ...s, r: axes(s.y, s.x, s.z), far: Math.hypot(...s.d) * (s.s === 'b' ? 0.5 : 1) })))); return l; };
/** How far a ray gets before it meets something solid, or max. dir has length 1. */
export function cast(a: Arena, o: V3, dir: V3, max: number): number {
  let best = max;
  for (const s of solids(a)) {
    const px = o[0] - s.p[0], py = o[1] - s.p[1], pz = o[2] - s.p[2], along = -(px * dir[0] + py * dir[1] + pz * dir[2]);
    if (along + s.far < 0 || along - s.far > best) continue;
    const off = px * px + py * py + pz * pz - along * along; if (off > s.far * s.far) continue;
    const R = s.r, lx = R[0] * px + R[1] * py + R[2] * pz, ly = R[3] * px + R[4] * py + R[5] * pz, lz = R[6] * px + R[7] * py + R[8] * pz, dx = R[0] * dir[0] + R[1] * dir[1] + R[2] * dir[2], dy = R[3] * dir[0] + R[4] * dir[1] + R[5] * dir[2], dz = R[6] * dir[0] + R[7] * dir[1] + R[8] * dir[2];
    let t = Infinity;
    if (s.s === 'r') { const [a1, b1, c1] = s.d, A = (dx / a1) ** 2 + (dy / b1) ** 2 + (dz / c1) ** 2, B = (lx * dx) / a1 ** 2 + (ly * dy) / b1 ** 2 + (lz * dz) / c1 ** 2, C = (lx / a1) ** 2 + (ly / b1) ** 2 + (lz / c1) ** 2 - 1, D = B * B - A * C; if (C <= 0) t = 0; else if (D >= 0) { t = (-B - Math.sqrt(D)) / A; if (t < 0) t = Infinity; } }
    else {
      const hy = s.d[1] / 2; let n = 0, f = best;
      const slab = (l: number, d: number, h: number) => { if (Math.abs(d) < 1e-9) { if (Math.abs(l) > h) f = -1; return; } const t1 = (-h - l) / d, t2 = (h - l) / d; n = Math.max(n, Math.min(t1, t2)); f = Math.min(f, Math.max(t1, t2)); };
      slab(ly, dy, hy);
      if (s.s === 'b') { slab(lx, dx, s.d[0] / 2); slab(lz, dz, s.d[2] / 2); }
      else { const r = s.d[0], A = dx * dx + dz * dz, B = lx * dx + lz * dz, C = lx * lx + lz * lz - r * r; if (A < 1e-9) { if (C > 0) f = -1; } else { const D = B * B - A * C; if (D < 0) f = -1; else { const q = Math.sqrt(D); n = Math.max(n, (-B - q) / A); f = Math.min(f, (-B + q) / A); } } }
      if (n <= f) t = n;
    }
    if (t < best) best = t;
  }
  return best;
}
export const sees = (a: Arena, from: V3, to: V3) => { const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); return d < 0.05 || cast(a, from, [(to[0] - from[0]) / d, (to[1] - from[1]) / d, (to[2] - from[2]) / d], d) >= d - 0.12; };
/** The floor under a point, or null when there is none within reach. */
export const floorAt = (a: Arena, p: V3, reach = 40) => { const t = cast(a, p, [0, -1, 0], reach); return t >= reach ? null : p[1] - t; };
