/** The building kit of the town: everything is put together from these few shapes. It collects the picture (triangles per 64 m square), the solid shapes and the special places. */
import layers from '../../../shared/dz/layers.json';
export const LAY: Record<string, number> = Object.fromEntries(layers.map((l, i) => [l.n, i])); const METRE = layers.map(l => l.m);
export type V = [number, number, number];
export type Tint = [number, number, number];
export type Group = 0 | 1 | 2;  // 0 outside, 1 inside, 2 small things
export const MAT = { concrete: 0, wood: 1, metal: 2, mud: 3, glass: 4, plant: 5, cloth: 6, water: 7, brick: 8 } as const;
const matOf: Record<string, number> = { tin: 2, rusttin: 2, rust: 2, shutter: 2, pmetal: 2, plank: 1, peel: 1, bplank: 1, wood: 1, bamboo: 1, mat: 1, thatch: 5, bark: 1, palmbark: 1, bamgreen: 1, soil: 3, mud: 3, grass: 3, sand: 3, field: 3, path: 3, sack: 6, check: 6, cloth: 6, brick: 8, oldbrick: 8, soling: 8, glass: 4, dark: 2 };
export type Solid = { t: 0 | 1 | 2; m: number; f: number; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number };  // box, ramp (rises towards +z), upright cylinder
export const F = { see: 1, bars: 2, soft: 4, door: 8 } as const;  // see: bullets and eyes pass; bars: also, but nobody walks through; soft: thin wood or tin, bullets pass weakened
/** p place, n normal, u picture place, l layer, c tint, b where light is measured (a little inside the face), i all triangles, j without small things, k only big faces */
class Chunk { p: number[] = []; n: number[] = []; u: number[] = []; l: number[] = []; c: number[] = []; b: number[] = []; i: number[] = []; j: number[] = []; k: number[] = []; }
export const CELL = 64, SIDE = 16, HALF = 512;
export const chunks = new Map<string, Chunk>(), solids: Solid[] = [];
export type Door = { x: number; y: number; z: number; yaw: number; w: number; h: number; k: number; lock?: number }; export const doors: Door[] = [];
export type Pane = { x: number; y: number; z: number; yaw: number; w: number; h: number }; export const panes: Pane[] = [];
export type Spot = { k: string; x: number; y: number; z: number; yaw: number; n?: string }; export const spots: Spot[] = [];
export type Tree = { k: number; x: number; y: number; z: number; s: number; yaw: number }; export const trees: Tree[] = [];
export const lamps: { x: number; y: number; z: number; r: number; c: number }[] = [];
export let ground = (_x: number, _z: number) => 0; export const setGround = (f: typeof ground) => { ground = f; };

// ---- numbers by chance, always the same ones ----
let seed = 1; export const reseed = (n: number) => { seed = n >>> 0 || 1; };
export const rnd = (a = 1, b?: number) => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
/** builds something without using up chance: whatever comes after it stays as it was, so the places of loot do not move */ export const extra = (f: () => void) => { const s = seed; f(); seed = s; };
export const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!; export const chance = (p: number) => rnd() < p;

// ---- where we are building ----
let O = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 };
export const toWorld = (x: number, y: number, z: number): V => [O.x + x * O.c + z * O.s, O.y + y, O.z - x * O.s + z * O.c]; export const here = () => O;
export function at(x: number, y: number, z: number, yaw: number, f: () => void) { const old = O, w = toWorld(x, y, z), a = old.yaw + yaw; O = { x: w[0], y: w[1], z: w[2], yaw: a, c: Math.cos(a), s: Math.sin(a) }; f(); O = old; }
// ---- things that stand in many places: built once, placed often ----
export type Prop = { chunk: Chunk; solids: Solid[]; spots: Spot[]; lamps: typeof lamps }; export const props = new Map<string, Prop>(); export const placed: { k: string; x: number; y: number; z: number; yaw: number }[] = []; let making: Prop | null = null;
/** what never moves and hangs on the houses (windows, frames, railings, cloths) becomes part of the houses: one call less for every kind of it. Bars of windows only near, railings also in the middle distance, panes everywhere */
export function join() { const base = new Map([...chunks].map(([k, c]) => [k, c.i.length])), stay = placed.filter(q => { if (!/^(w|df|rail\d|cloth)/.test(q.k)) return true; const p = props.get(q.k)!.chunk, sq = (v: number) => Math.max(0, Math.min(SIDE - 1, Math.floor((v + HALF) / CELL))), key = `${sq(q.x)},${sq(q.z)},0`; let c = chunks.get(key); if (!c) { chunks.set(key, c = new Chunk()); base.set(key, 0); } const o = c.p.length / 3, C = Math.cos(q.yaw), S = Math.sin(q.yaw), T = (a: number[], i: number, at: boolean) => [a[i]! * C + a[i + 2]! * S + (at ? q.x : 0), a[i + 1]! + (at ? q.y : 0), -a[i]! * S + a[i + 2]! * C + (at ? q.z : 0)];
  for (let i = 0; i < p.p.length; i += 3) { c.p.push(...T(p.p, i, true)); c.b.push(...T(p.b, i, true)); c.n.push(...T(p.n, i, false)); c.c.push(p.c[i]!, p.c[i + 1]!, p.c[i + 2]!); c.l.push(p.l[i / 3]!); } c.u.push(...p.u);
  for (let i = 0; i < p.i.length; i += 3) { const t = [p.i[i]!, p.i[i + 1]!, p.i[i + 2]!], P = (v: number) => p.p.slice(v * 3, v * 3 + 3) as V, e = [0, 1, 2].map(k => len(sub(P(t[k]!), P(t[(k + 1) % 3]!)))).sort((a, b) => a - b), f = t.map(v => v + o + 0); const side = e[0]! < 0.02 && Math.abs(p.n[t[0]! * 3 + 2]!) < 0.7, rail = q.k.startsWith('rail'); /* the sides of thin bars are not worth it, but one looks along railings */ if (side && !rail) continue; c.i.push(...f); if (e[0]! > 0.03 || rail && !side) c.j.push(...f); if (e[0]! > 0.45) c.k.push(...f); } return false; }); placed.splice(0, placed.length, ...stay); return base; }
export const wires: { a: V; b: V; sag: number; r: number }[] = [];
/** f draws the thing around the middle. n: how many different looks there are. */
export function prop(name: string, n: number, x: number, y: number, z: number, yaw: number, f: () => void) {
  if (making) { at(x, y, z, yaw, f); return; } const k = `${name}_${Math.floor(rnd(n))}`; let p = props.get(k);
  if (!p) { p = { chunk: new Chunk(), solids: [], spots: [], lamps: [] }; props.set(k, p); const old = O, sd = seed, g = group; O = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 }; group = 1; making = p; let h = 7; for (const c of k) h = Math.imul(h, 31) + c.charCodeAt(0); reseed(h); f(); making = null; O = old; seed = sd; group = g; }
  at(x, y, z, yaw, () => { placed.push({ k, x: O.x, y: O.y, z: O.z, yaw: O.yaw }); for (const q of p.solids) { const w = toWorld(q.x, q.y, q.z); solids.push({ ...q, x: w[0], y: w[1], z: w[2], yaw: q.yaw + O.yaw }); } for (const q of p.spots) { const w = toWorld(q.x, q.y, q.z); spots.push({ ...q, x: w[0], y: w[1], z: w[2], yaw: q.yaw + O.yaw }); } for (const q of p.lamps) { const w = toWorld(q.x, q.y, q.z); lamps.push({ ...q, x: w[0], y: w[1], z: w[2] }); } });
}
let group: Group = 0; export const inside = (g: Group, f: () => void) => { const o = group; group = g; f(); group = o; };
export type Opt = { tint?: Tint; tag?: Group; cut?: number; uv?: [number, number, number, number]; nouv?: number; flip?: boolean };
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: V) => Math.hypot(...a) || 1e-9;
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const unit = (a: V): V => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** A four-sided face, corners against the clock seen from outside, in local metres. Cut into pieces so that baked light has points to live on. */
export function quad(a: V, b: V, c: V, d: V, lay: string, o: Opt = {}, normals?: [V, V, V, V]) {
  const g = o.tag ?? group, L = LAY[lay]; if (L === undefined) throw new Error('no layer ' + lay); const U = sub(b, a), W = sub(d, a), n = unit(cross(U, W)), lu = Math.max(len(U), len(sub(c, d))), lv = Math.max(len(W), len(sub(c, b))); if (lu < 1e-4 || lv < 1e-4) return;
  const cut = o.cut ?? (making ? 9 : g > 1 ? 99 : Math.min(lu, lv) < 0.5 ? 6 : g ? 2.1 : 2.6), nu = Math.max(1, Math.min(40, Math.ceil(lu / cut - 0.05))), nv = Math.max(1, Math.min(40, Math.ceil(lv / cut - 0.05))), m = METRE[L]!, ax = unit(U), ay = Math.abs(n[1]) > 0.7 ? unit(W) : unit([W[0] - dot(W, ax) * ax[0], W[1] - dot(W, ax) * ax[1], W[2] - dot(W, ax) * ax[2]]);
  const mid = toWorld((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), key = `${Math.max(0, Math.min(SIDE - 1, Math.floor((mid[0] + HALF) / CELL)))},${Math.max(0, Math.min(SIDE - 1, Math.floor((mid[2] + HALF) / CELL)))},${g}`; let k = making ? making.chunk : chunks.get(key); if (!k) chunks.set(key, k = new Chunk());
  const line = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n), su = line(nu), sv = line(nv), NU = nu, NV = nv;
  const base = k.p.length / 3, ctr: V = [0, 1, 2].map(q => (a[q]! + b[q]! + c[q]! + d[q]!) / 4) as V, u0 = o.uv ? 0 : Math.floor(Math.min(dot(a, ax), dot(b, ax), dot(c, ax), dot(d, ax)) / m), v0 = o.uv ? 0 : Math.floor(Math.min(dot(a, ay), dot(b, ay), dot(c, ay), dot(d, ay)) / m), t = o.tint ?? [1, 1, 1], tn = (v: V): V => [v[0] * O.c + v[2] * O.s, v[1], -v[0] * O.s + v[2] * O.c];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const s = su[i]!, r = sv[j]!, p: V = [0, 1, 2].map(q => (a[q]! * (1 - s) + b[q]! * s) * (1 - r) + (d[q]! * (1 - s) + c[q]! * s) * r) as V; k.p.push(...toWorld(...p)); const e: V = [0, 1, 2].map(q => ctr[q]! - p[q]!) as V, w = Math.min(0.16 / len(e), 0.4), nn = normals ? unit([0, 1, 2].map(q => (normals[0][q]! + normals[2][q]!) / 2) as V) : n; k.b.push(...toWorld(p[0] + e[0] * w + nn[0] * 0.03, p[1] + e[1] * w + nn[1] * 0.03, p[2] + e[2] * w + nn[2] * 0.03));
    k.n.push(...tn(normals ? unit([0, 1, 2].map(q => (normals[0][q]! * (1 - s) + normals[1][q]! * s) * (1 - r) + (normals[3][q]! * (1 - s) + normals[2][q]! * s) * r) as V) : n));
    if (o.uv) k.u.push(o.uv[0] + (o.uv[2] - o.uv[0]) * s, 1 - (o.uv[1] + (o.uv[3] - o.uv[1]) * (1 - r))); else k.u.push(dot(p, ax) / m - u0, dot(p, ay) / m - v0);
    k.l.push(L); k.c.push(t[0], t[1], t[2]);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = base + j * (NU + 1) + i; k.i.push(q, q + 1, q + NU + 2, q, q + NU + 2, q + NU + 1); }
  if (g === 0 && lu * lv > 0.09 && Math.max(lu, lv) > 0.6) { const A = base, B = base + NU, C = base + NV * (NU + 1) + NU, D = base + NV * (NU + 1), f = [A, B, C, A, C, D]; k.j.push(...f); if (lu * lv > 2.2 && Math.min(lu, lv) > 0.5) k.k.push(...f); }
}
export const tri = (a: V, b: V, c: V, lay: string, o: Opt = {}) => quad(a, b, c, c, lay, { ...o, cut: 99 });
export function solid(t: Solid['t'], x: number, y: number, z: number, w: number, h: number, d: number, lay: string | number, f = 0, yaw = 0) {
  const p = toWorld(x, y + h / 2, z); (making?.solids ?? solids).push({ t, m: typeof lay === 'number' ? lay : matOf[lay] ?? 0, f, x: p[0], y: p[1], z: p[2], hx: w / 2, hy: h / 2, hz: d / 2, yaw: O.yaw + yaw });
}
export type BoxOpt = Opt & { skip?: string; no?: boolean; f?: number; yaw?: number; top?: string; front?: string; back?: string; side?: string; backTint?: Tint; topTint?: Tint; under?: string; underTint?: Tint; };
/** x, z: middle; y: underside. skip: faces nobody sees (n s e w t b). no: only a picture, not solid. */
export function box(x: number, y: number, z: number, w: number, h: number, d: number, lay: string, o: BoxOpt = {}) {
  if (w < 0.002 || h < 0.002 || d < 0.002) return; const go = () => {
    const X = w / 2, Z = d / 2, s = o.skip ?? '', A = (c: string, l: string | undefined, t: Tint | undefined, p: [V, V, V, V]) => { if (!s.includes(c)) quad(p[0], p[1], p[2], p[3], l ?? lay, t ? { ...o, tint: t } : o); };
    A('s', o.front, undefined, [[-X, 0, Z], [X, 0, Z], [X, h, Z], [-X, h, Z]]); A('n', o.back, o.backTint, [[X, 0, -Z], [-X, 0, -Z], [-X, h, -Z], [X, h, -Z]]); A('e', o.side, undefined, [[X, 0, Z], [X, 0, -Z], [X, h, -Z], [X, h, Z]]); A('w', o.side, undefined, [[-X, 0, -Z], [-X, 0, Z], [-X, h, Z], [-X, h, -Z]]);
    A('t', o.top, o.topTint, [[-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]]); A('b', o.under, o.underTint, [[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]]);
  };
  at(x, y, z, o.yaw ?? 0, go); if (!o.no) solid(0, x, y, z, w, h, d, lay, o.f ?? 0, o.yaw ?? 0);
}
/** Upright round thing. */
export function cyl(x: number, y: number, z: number, r: number, h: number, lay: string, o: BoxOpt & { r1?: number; seg?: number; cap?: boolean } = {}) {
  const n = o.seg ?? 10, r1 = o.r1 ?? r, P = (k: number, q: number, yy: number): V => [x + Math.sin(k / n * Math.PI * 2) * q, yy, z + Math.cos(k / n * Math.PI * 2) * q], N = (k: number): V => [Math.sin(k / n * Math.PI * 2), 0, Math.cos(k / n * Math.PI * 2)];
  for (let k = 0; k < n; k++) { quad(P(k, r, y), P(k + 1, r, y), P(k + 1, r1, y + h), P(k, r1, y + h), lay, { ...o, uv: undefined, cut: Math.max(1.5, h / 3) }, [N(k), N(k + 1), N(k + 1), N(k)]); if (o.cap !== false && r1 > 0.01) tri([x, y + h, z], P(k, r1, y + h), P(k + 1, r1, y + h), o.top ?? lay, o); }
  if (!o.no) solid(2, x, y, z, Math.max(r, r1) * 2, h, Math.max(r, r1) * 2, lay, o.f ?? 0);
}
/** Stick, pipe or wire between two places. */
export function rod(a: V, b: V, r: number, lay: string, o: BoxOpt & { seg?: number; r1?: number } = {}) {
  const d = unit(sub(b, a)), u = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u), n = o.seg ?? 6, R = o.r1 ?? r, N = (k: number): V => { const t = k / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; }, P = (q: V, k: number, rr: number): V => { const w = N(k); return [q[0] + w[0] * rr, q[1] + w[1] * rr, q[2] + w[2] * rr]; };
  for (let k = 0; k < n; k++) quad(P(a, k, r), P(a, k + 1, r), P(b, k + 1, R), P(b, k, R), lay, { cut: 4, ...o }, [N(k), N(k + 1), N(k + 1), N(k)]);
}
export function wire(a: V, b: V, sag: number, r = 0.014) { wires.push({ a: toWorld(...a), b: toWorld(...b), sag, r }); }
/** A side outline (z, y) pushed out to a width: cars, boats, gables. Corners must be against the clock. */
export function slab(pts: [number, number][], w: number, lay: string, o: Opt & { x?: number; side?: string; lays?: (string | null)[]; smooth?: boolean; taper?: (z: number, y: number) => number } = {}) {
  const X = o.x ?? 0, n = pts.length, hw = (p: [number, number]) => (o.taper ? o.taper(p[0], p[1]) : 1) * w / 2, L = (p: [number, number], s: number): V => [X + s * hw(p), p[1], p[0]], nor = pts.map((p, i) => { const q = pts[(i + 1) % n]!, dz = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dz, dy) || 1; return [0, dz / l, -dy / l].map(v => -v) as V; });
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!, l = o.lays ? o.lays[i] : lay; if (l === null) continue; const N = nor[i]!, A = nor[(i + n - 1) % n]!, B = nor[(i + 1) % n]!, av = (a: V, b: V): V => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.72 ? unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]) : b; const n0 = o.smooth ? av(A, N) : N, n1 = o.smooth ? av(B, N) : N; quad(L(p, 1), L(q, 1), L(q, -1), L(p, -1), l ?? lay, o, [n0, n1, n1, n0]); }
  // both sides, cut into triangles by clipping ears
  let ids = pts.map((_, i) => i); const area = (a: number, b: number, c: number) => (pts[b]![0] - pts[a]![0]) * (pts[c]![1] - pts[a]![1]) - (pts[c]![0] - pts[a]![0]) * (pts[b]![1] - pts[a]![1]), sg = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
  for (let guard = 0; ids.length > 2 && guard < 200; guard++) { const i = guard % ids.length, a = ids[(i + ids.length - 1) % ids.length]!, b = ids[i]!, c = ids[(i + 1) % ids.length]!; if (area(a, b, c) * sg <= 1e-9) { if (Math.abs(area(a, b, c)) < 1e-9) ids = ids.filter(q => q !== b); continue; } if (ids.some(q => q !== a && q !== b && q !== c && area(a, b, q) * sg > 0 && area(b, c, q) * sg > 0 && area(c, a, q) * sg > 0)) continue; const l = o.side ?? lay; if (sg > 0) { tri(L(pts[c]!, 1), L(pts[b]!, 1), L(pts[a]!, 1), l, o); tri(L(pts[a]!, -1), L(pts[b]!, -1), L(pts[c]!, -1), l, o); } else { tri(L(pts[a]!, 1), L(pts[b]!, 1), L(pts[c]!, 1), l, o); tri(L(pts[c]!, -1), L(pts[b]!, -1), L(pts[a]!, -1), l, o); } ids = ids.filter(q => q !== b); guard = -1; }
}
/** Steps you see and a slope you walk on. Rises towards +z. */
export function stairs(x: number, y: number, z: number, w: number, h: number, d: number, n: number, lay: string, o: BoxOpt = {}) {
  for (let i = 0; i < n; i++) { const t = h * (i + 1) / n, b = Math.max(0, t - h / n - 0.17); box(x, y + b, z - d / 2 + d * (i + 0.5) / n, w, t - b, d / n, lay, { ...o, no: true, cut: 9 }); } solid(1, x, y, z, w, h, d, lay, 64);
}
export const spot = (k: string, x: number, y: number, z: number, yaw = 0, n?: string) => { const p = toWorld(x, y, z); (making?.spots ?? spots).push({ k, x: p[0], y: p[1], z: p[2], yaw: O.yaw + yaw, ...(n ? { n } : {}) }); };
export const door = (x: number, y: number, z: number, yaw: number, w: number, h: number, k = 0, lock?: number) => { const p = toWorld(x, y, z); doors.push({ x: p[0], y: p[1], z: p[2], yaw: O.yaw + yaw, w, h, k, ...(lock ? { lock } : {}) }); };
export const pane = (x: number, y: number, z: number, yaw: number, w: number, h: number) => { const p = toWorld(x, y, z); panes.push({ x: p[0], y: p[1], z: p[2], yaw: O.yaw + yaw, w, h }); };
export const lamp = (x: number, y: number, z: number, r = 8, c = 0xffd9a0) => { const p = toWorld(x, y, z); (making?.lamps ?? lamps).push({ x: p[0], y: p[1], z: p[2], r, c }); };
/** Board i of the 24 signboards, hung facing +z. */
export function sign(i: number, x: number, y: number, z: number, w: number, h = w / 2, yaw = 0, back = true) { at(x, y, z, yaw, () => { const k = i % 8, u = (k % 2) / 2, v = Math.floor(k / 2) / 4, W = w / 2; quad([-W, 0, 0.03], [W, 0, 0.03], [W, h, 0.03], [-W, h, 0.03], `sign${Math.floor(i / 8)}`, { tag: 0, cut: 99, uv: [u, v + 0.25, u + 0.5, v] }); if (back) box(0, 0, 0, w + 0.06, h + 0.06, 0.05, 'pmetal', { no: true, skip: 's', tint: [0.4, 0.38, 0.36], cut: 9 }); }); }
export const poster = (i: number, x: number, y: number, z: number, s: number, yaw = 0) => at(x, y, z, yaw, () => { const u = (i % 4) / 4, v = Math.floor(i / 4) / 4, W = s / 2; quad([-W, 0, 0.012], [W, 0, 0.012], [W, s, 0.012], [-W, s, 0.012], 'post', { tag: 2, uv: [u, v + 0.25, u + 0.25, v] }); });
