import { open } from './pack';

/** Poses. Every bone rests without any turn, so a pose is 52 turns against the parent plus the way the hips moved. Person space: feet at the origin, facing +Z, metres. */
type Clip = { n: string; t: number; f: number; loop: number; v: number; o: number };
type Head = { bones: string[]; parent: number[]; male: number[][]; female: number[][]; clips: Clip[] };
export const N = 52;
export const B = { pelvis: 0, spine: 1, spine1: 2, spine2: 3, neck: 4, head: 5, clavL: 6, armL: 7, foreL: 8, handL: 9, thighL: 25, calfL: 26, footL: 27, toeL: 28, clavR: 29, armR: 30, foreR: 31, handR: 32, thighR: 48, calfR: 49, footR: 50, toeR: 51 } as const;
export const PARENT = new Int8Array(N);
export const REST = [new Float32Array(N * 3), new Float32Array(N * 3)];
export type ClipName = string;
const clips = new Map<string, Clip & { q: Int16Array; h: Int16Array }>();
export class Pose { q = new Float32Array(N * 4); h = new Float32Array(3); constructor() { for (let i = 0; i < N; i++) this.q[i * 4 + 3] = 1; } copy(p: Pose) { this.q.set(p.q); this.h.set(p.h); return this; } }

export async function loadMotion() {
  if (clips.size) return; const { head, at, buf } = await open<Head>('motion.bin.gz');
  PARENT.set(head.parent); [head.male, head.female].forEach((b, s) => b.forEach((p, i) => REST[s]!.set(p, i * 3)));
  for (const c of head.clips) clips.set(c.n, { ...c, q: new Int16Array(buf, at + c.o, c.f * N * 4), h: new Int16Array(buf, at + c.o + c.f * N * 8, c.f * 3) }); await loadMore('moves.bin.gz');
}
/** motions of a further file: emotes, moves */
const more = new Map<string, Promise<void>>(); export const loadMore = (file: string) => { let p = more.get(file); if (!p) { p = open<{ clips: Clip[] }>(file).then(({ head, at, buf }) => { for (const c of head.clips) clips.set(c.n, { ...c, q: new Int16Array(buf, at + c.o, c.f * N * 4), h: new Int16Array(buf, at + c.o + c.f * N * 8, c.f * 3) }); }).catch(e => { more.delete(file); throw e; }); more.set(file, p); } return p; };
/** a motion that was worked out here, not recorded */
export const addClip = (n: string, t: number, f: number, loop: boolean, q: Int16Array, h: Int16Array) => { clips.set(n, { n, t, f, loop: +loop, v: 0, o: 0, q, h }); }; export const hasClip = (n: string) => clips.has(n);
export const clip = (n: string) => clips.get(n) ?? (() => { throw new Error('no motion ' + n); })();

/** Reads a motion at a time in seconds. Loops go round, others stop on the last picture. */
export function sample(n: string, t: number, out: Pose) {
  const c = clip(n), last = c.f - 1; let x = t / c.t * last; x = c.loop ? ((x % last) + last) % last : Math.min(last, Math.max(0, x)); const a = Math.floor(x), b = Math.min(last, a + 1), k = x - a, q = c.q, o = out.q; let i = a * N * 4, j = b * N * 4;
  for (let m = 0; m < N * 4; m += 4, i += 4, j += 4) {
    const s = q[i]! * q[j]! + q[i + 1]! * q[j + 1]! + q[i + 2]! * q[j + 2]! + q[i + 3]! * q[j + 3]! < 0 ? -k : k, r = 1 - k;
    const X = q[i]! * r + q[j]! * s, Y = q[i + 1]! * r + q[j + 1]! * s, Z = q[i + 2]! * r + q[j + 2]! * s, W = q[i + 3]! * r + q[j + 3]! * s, l = 1 / Math.hypot(X, Y, Z, W); o[m] = X * l; o[m + 1] = Y * l; o[m + 2] = Z * l; o[m + 3] = W * l;
  }
  for (let m = 0; m < 3; m++) out.h[m] = (c.h[a * 3 + m]! * (1 - k) + c.h[b * 3 + m]! * k) / 1000; return out;
}
/** Moves a towards b. mask says per bone how much (upper body only, one arm only and so on). */
export function mix(a: Pose, b: Pose, w: number, mask?: Float32Array | null) {
  if (w <= 0) return a; const p = a.q, q = b.q;
  for (let i = 0; i < N; i++) {
    const k = mask ? w * mask[i]! : w; if (k <= 0) continue; const m = i * 4, s = p[m]! * q[m]! + p[m + 1]! * q[m + 1]! + p[m + 2]! * q[m + 2]! + p[m + 3]! * q[m + 3]! < 0 ? -k : k, r = 1 - k;
    const X = p[m]! * r + q[m]! * s, Y = p[m + 1]! * r + q[m + 1]! * s, Z = p[m + 2]! * r + q[m + 2]! * s, W = p[m + 3]! * r + q[m + 3]! * s, l = 1 / (Math.hypot(X, Y, Z, W) || 1); p[m] = X * l; p[m + 1] = Y * l; p[m + 2] = Z * l; p[m + 3] = W * l;
  }
  const k = mask ? w * mask[0]! : w; for (let m = 0; m < 3; m++) a.h[m] = a.h[m]! * (1 - k) + b.h[m]! * k; return a;
}
const under = (roots: number[], v: number, m = new Float32Array(N)) => { for (let i = 0; i < N; i++) { let k = i; while (k >= 0 && !roots.includes(k)) k = PARENT[k]!; if (k >= 0) m[i] = v; } return m; };
let masks: { upper: Float32Array; arms: Float32Array; right: Float32Array; left: Float32Array; legs: Float32Array } | null = null;
export const MASK = () => masks ??= { upper: (() => { const m = under([B.spine1], 1); m[B.spine] = 0.5; return m; })(), arms: under([B.clavL, B.clavR], 1), right: under([B.clavR], 1), left: under([B.clavL], 1), legs: under([B.thighL, B.thighR], 1) };

/** Turns a pose into places: world turn (person space) and joint position of every bone. */
export class Body {
  wq = new Float32Array(N * 4); wp = new Float32Array(N * 3); rest: Float32Array;
  constructor(public sex: 0 | 1) { this.rest = REST[sex]!; }
  solve(p: Pose, from = 0) {
    const { wq, wp, rest } = this, q = p.q;
    for (let i = from; i < N; i++) {
      const a = PARENT[i]!, m = i * 4, x = q[m]!, y = q[m + 1]!, z = q[m + 2]!, w = q[m + 3]!;
      if (a < 0) { wq[m] = x; wq[m + 1] = y; wq[m + 2] = z; wq[m + 3] = w; for (let k = 0; k < 3; k++) wp[i * 3 + k] = rest[i * 3 + k]! + p.h[k]!; continue; }
      const n = a * 4, X = wq[n]!, Y = wq[n + 1]!, Z = wq[n + 2]!, W = wq[n + 3]!;
      wq[m] = W * x + X * w + Y * z - Z * y; wq[m + 1] = W * y - X * z + Y * w + Z * x; wq[m + 2] = W * z + X * y - Y * x + Z * w; wq[m + 3] = W * w - X * x - Y * y - Z * z;
      const vx = rest[i * 3]! - rest[a * 3]!, vy = rest[i * 3 + 1]! - rest[a * 3 + 1]!, vz = rest[i * 3 + 2]! - rest[a * 3 + 2]!, tx = 2 * (Y * vz - Z * vy), ty = 2 * (Z * vx - X * vz), tz = 2 * (X * vy - Y * vx);
      wp[i * 3] = wp[a * 3]! + vx + W * tx + Y * tz - Z * ty; wp[i * 3 + 1] = wp[a * 3 + 1]! + vy + W * ty + Z * tx - X * tz; wp[i * 3 + 2] = wp[a * 3 + 2]! + vz + W * tz + X * ty - Y * tx;
    }
    return this;
  }
  /** Skinning matrices: turn and move every bone away from its rest place. */
  fill(o: Float32Array) {
    const { wq, wp, rest } = this, S = 2.2;  // the points are stored as shares of 2.2 metres
    for (let i = 0; i < N; i++) {
      const m = i * 4, x = wq[m]!, y = wq[m + 1]!, z = wq[m + 2]!, w = wq[m + 3]!, k = i * 16, r = i * 3, a = rest[r]!, b = rest[r + 1]!, c = rest[r + 2]!;
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y + z * w), m2 = 2 * (x * z - y * w), m4 = 2 * (x * y - z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z + x * w), m8 = 2 * (x * z + y * w), m9 = 2 * (y * z - x * w), m10 = 1 - 2 * (x * x + y * y);
      o[k] = m0 * S; o[k + 1] = m1 * S; o[k + 2] = m2 * S; o[k + 3] = 0; o[k + 4] = m4 * S; o[k + 5] = m5 * S; o[k + 6] = m6 * S; o[k + 7] = 0; o[k + 8] = m8 * S; o[k + 9] = m9 * S; o[k + 10] = m10 * S; o[k + 11] = 0;
      o[k + 12] = wp[r]! - (m0 * a + m4 * b + m8 * c); o[k + 13] = wp[r + 1]! - (m1 * a + m5 * b + m9 * c); o[k + 14] = wp[r + 2]! - (m2 * a + m6 * b + m10 * c); o[k + 15] = 1;
    }
  }
  /** Turns one bone (and all below it) further by a turn given in person space. */
  turn(p: Pose, i: number, qx: number, qy: number, qz: number, qw: number) {
    const m = i * 4, { wq } = this, x = wq[m]!, y = wq[m + 1]!, z = wq[m + 2]!, w = wq[m + 3]!; setWorld(p, this, i, qw * x + qx * w + qy * z - qz * y, qw * y - qx * z + qy * w + qz * x, qw * z + qx * y - qy * x + qz * w, qw * w - qx * x - qy * y - qz * z);
  }
}
/** Gives a bone a turn in person space by changing its turn against the parent. Call solve() afterwards. */
export function setWorld(p: Pose, b: Body, i: number, x: number, y: number, z: number, w: number) {
  const a = PARENT[i]!, m = i * 4; if (a < 0) { p.q[m] = x; p.q[m + 1] = y; p.q[m + 2] = z; p.q[m + 3] = w; return; }
  const n = a * 4, X = -b.wq[n]!, Y = -b.wq[n + 1]!, Z = -b.wq[n + 2]!, W = b.wq[n + 3]!; p.q[m] = W * x + X * w + Y * z - Z * y; p.q[m + 1] = W * y - X * z + Y * w + Z * x; p.q[m + 2] = W * z + X * y - Y * x + Z * w; p.q[m + 3] = W * w - X * x - Y * y - Z * z;
}
const V = { a: new Float64Array(3), b: new Float64Array(3) };
/** the shortest turn from direction a to direction b, both unit length */
export function between(a: ArrayLike<number>, b: ArrayLike<number>, o: Float64Array) {
  const d = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!; if (d < -0.9999) { o[0] = 0; o[1] = 0; o[2] = 1; o[3] = 0; return o; }
  o[0] = a[1]! * b[2]! - a[2]! * b[1]!; o[1] = a[2]! * b[0]! - a[0]! * b[2]!; o[2] = a[0]! * b[1]! - a[1]! * b[0]!; o[3] = 1 + d; const l = 1 / Math.hypot(o[0]!, o[1]!, o[2]!, o[3]!); for (let i = 0; i < 4; i++) o[i]! *= l; return o;
}
const T = { s: new Float64Array(3), d: new Float64Array(3), e: new Float64Array(3), q: new Float64Array(4) };
/** Two-bone reach: puts the end of a limb (hand or foot) on a point. pole = where the elbow or knee should lean. Solves the chain again. */
export function reach(p: Pose, b: Body, up: number, target: ArrayLike<number>, pole: ArrayLike<number>, w = 1) {
  if (w <= 0) return; const lo = up + 1, end = up + 2, { wp } = b, P = (i: number, k: number) => wp[i * 3 + k]!, { s, d, e, q } = T;
  let la = 0, lb = 0, dist = 0; for (let k = 0; k < 3; k++) { la += (P(lo, k) - P(up, k)) ** 2; lb += (P(end, k) - P(lo, k)) ** 2; d[k] = P(end, k) + (target[k]! - P(end, k)) * w - P(up, k); dist += d[k]! ** 2; } la = Math.sqrt(la); lb = Math.sqrt(lb); dist = Math.sqrt(dist);
  const D = Math.min(la + lb - 0.004, Math.max(Math.abs(la - lb) + 0.01, dist)); for (let k = 0; k < 3; k++) d[k]! /= dist;
  const c = (la * la + D * D - lb * lb) / (2 * la * D), si = Math.sqrt(Math.max(0, 1 - c * c)); let dp = 0; for (let k = 0; k < 3; k++) { V.a[k] = pole[k]! - P(up, k); dp += V.a[k]! * d[k]!; } let l = 0; for (let k = 0; k < 3; k++) { V.a[k]! -= dp * d[k]!; l += V.a[k]! ** 2; } l = Math.sqrt(l) || 1;
  for (let k = 0; k < 3; k++) { e[k] = d[k]! * c + V.a[k]! / l * si; s[k] = (P(lo, k) - P(up, k)) / la; } between(s, e, q); b.turn(p, up, q[0]!, q[1]!, q[2]!, q[3]!); b.solve(p, up);
  for (let k = 0; k < 3; k++) { s[k] = (P(end, k) - P(lo, k)) / lb; V.b[k] = P(up, k) + d[k]! * D - P(lo, k); } l = Math.hypot(V.b[0]!, V.b[1]!, V.b[2]!) || 1; for (let k = 0; k < 3; k++) V.b[k]! /= l; between(s, V.b, q); b.turn(p, lo, q[0]!, q[1]!, q[2]!, q[3]!); b.solve(p, lo);
}
