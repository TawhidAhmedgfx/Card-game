import type { Slab, World } from './world';
/** Where one can walk: squares of one metre, several floors above each other. Made once by tools/dz/town/nav.ts. */
export const NN = 1000, N0 = -500; export const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
export class Nav {
  start: Int32Array; y: Int16Array; o: Uint8Array; link: Uint32Array; count: Uint8Array; private g: Float32Array; private from: Int32Array; private stamp: Uint32Array; private run = 0; private cellOf: Int32Array;
  constructor(buf: ArrayBuffer) { const n = new DataView(buf).getUint32(0, true), a = 4; this.count = new Uint8Array(buf, a, NN * NN); this.start = new Int32Array(NN * NN + 1); for (let i = 0; i < NN * NN; i++) this.start[i + 1] = this.start[i]! + this.count[i]!; const b = a + NN * NN; this.y = new Int16Array(buf.slice(b, b + n * 2)); for (let i = 1; i < n; i++) this.y[i]! += this.y[i - 1]!; this.o = new Uint8Array(buf, b + n * 2, n); this.link = new Uint32Array(buf.slice(b + n * 3, b + n * 7)); this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.cellOf = new Int32Array(n); for (let c = 0; c < NN * NN; c++) for (let k = this.start[c]!; k < this.start[c + 1]!; k++) this.cellOf[k] = c; }
  pos(i: number): [number, number, number] { const c = this.cellOf[i]!, o = this.o[i]!; return [N0 + (c % NN) + 0.5 + ((o & 3) - 1) * 0.3, this.y[i]! / 50, N0 + Math.floor(c / NN) + 0.5 + (((o >> 2) & 3) - 1) * 0.3]; }
  /** nearest square somebody can stand on */
  find(x: number, y: number, z: number, r = 2): number { let best = -1, bd = 1e9; const cx = Math.floor(x - N0), cz = Math.floor(z - N0); for (let k = 0; k <= r && best < 0; k++) for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== k) continue; const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a >= NN || b >= NN) continue; const c = b * NN + a; for (let q = this.start[c]!; q < this.start[c + 1]!; q++) { if (!this.link[q] || this.shut[q]) continue; const d = Math.abs(this.y[q]! / 50 - y) * 3 + Math.hypot(i, j); if (d < bd && Math.abs(this.y[q]! / 50 - y) < 1.6 + k * 0.5) { bd = d; best = q; } } } return best; }
  next(i: number, d: number) { const l = (this.link[i]! >>> (d * 4)) & 15; if (!l) return -1; const c = this.cellOf[i]!, j = this.start[c + DIR[d]![1] * NN + DIR[d]![0]]! + l - 1; return this.link[j] && !this.shut[j] ? j : -1; }
  /** an ice wall stands here, or is gone again: nobody looks for a way through it */
  private shut = new Uint8Array(0); private walls = new Map<number, number[]>();
  ice(id: number, slabs: Slab[] | null) { if (!this.shut.length) this.shut = new Uint8Array(this.y.length); const old = this.walls.get(id); if (old) { for (const q of old) this.shut[q]!--; this.walls.delete(id); } if (!slabs) return; const l: number[] = []; for (const [X, Y, Z, HX, HY, HZ, yaw] of slabs) this.over(X, Y, Z, HX + 0.34, HY, HZ + 0.34, Math.cos(yaw), Math.sin(yaw), q => { if (!l.includes(q)) l.push(q); }); for (const q of l) this.shut[q]!++; this.walls.set(id, l); }
  private over(X: number, Y: number, Z: number, hx: number, hy: number, hz: number, c: number, s: number, g: (q: number) => void) { const r = Math.hypot(hx, hz), lo = Y - hy, hi = Y + hy; for (let b = Math.max(0, Math.floor(Z - r - N0)); b <= Math.min(NN - 1, Z + r - N0); b++) for (let a = Math.max(0, Math.floor(X - r - N0)); a <= Math.min(NN - 1, X + r - N0); a++) { const k = b * NN + a; for (let q = this.start[k]!; q < this.start[k + 1]!; q++) { const [x, y, z] = this.pos(q), dx = x - X, dz = z - Z; if (Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz && y + 1.6 > lo && y + 0.45 < hi) g(q); } } }
  /** Machines and stalls stand where the net was made without them: nobody looks for a way through them */
  block(w: World) { for (let i = w.moreAt; i < w.iceAt; i++) this.over(w.x[i]!, w.y[i]!, w.z[i]!, w.hx[i]! + 0.34, w.hy[i]!, w.hz[i]! + 0.34, w.c[i]!, w.s[i]!, q => { this.link[q] = 0; }); }
  /** Way from a to b as places, at most max squares looked at. If b is too far, the way to the best place on the way there. town: with it stairs are walked from end to end */
  path(ax: number, ay: number, az: number, bx: number, by: number, bz: number, max = 3500, town: World | null = null): [number, number, number][] {
    const s = this.find(ax, ay, az), e = this.find(bx, by, bz, 4); if (s < 0) return []; const run = ++this.run, heap: number[] = [], key: number[] = [], H = (i: number) => { const p = this.cellOf[i]!; return Math.hypot(N0 + (p % NN) + 0.5 - bx, N0 + Math.floor(p / NN) + 0.5 - bz) * 1.25 + Math.abs(this.y[i]! / 50 - by) * 1.5; };
    const push = (i: number, k: number) => { let c = heap.length; heap.push(i); key.push(k); while (c > 0) { const p = (c - 1) >> 1; if (key[p]! <= k) break; heap[c] = heap[p]!; key[c] = key[p]!; c = p; } heap[c] = i; key[c] = k; }, pop = () => { const r = heap[0]!, i = heap.pop()!, k = key.pop()!, n = heap.length; if (n) { let c = 0; for (;;) { let q = c * 2 + 1; if (q >= n) break; if (q + 1 < n && key[q + 1]! < key[q]!) q++; if (key[q]! >= k) break; heap[c] = heap[q]!; key[c] = key[q]!; c = q; } heap[c] = i; key[c] = k; } return r; };
    this.stamp[s] = run; this.g[s] = 0; this.from[s] = -1; push(s, H(s)); let best = s, bh = H(s); for (let n = 0; heap.length && n < max; n++) { const i = pop(), h = H(i); if (h < bh) { bh = h; best = i; } if (i === e) { best = e; break; } for (let d = 0; d < 8; d++) { const j = this.next(i, d); if (j < 0) continue; const w = this.g[i]! + (d & 1 ? 1.414 : 1) + ((this.o[j]! >> 4) & 3) * 0.5; if (this.stamp[j] !== run || w < this.g[j]! - 1e-3) { this.stamp[j] = run; this.g[j] = w; this.from[j] = i; push(j, w + H(j)); } } }
    const w: number[] = []; for (let i = best; i >= 0; i = this.from[i]!) w.push(i); w.reverse(); const out: [number, number, number][] = [], stair = town && w.map(i => !!town.flightAt(...this.pos(i))); let pd = -9; for (let k = 0; k < w.length; k++) { const a = this.cellOf[w[k]!]!, b = k + 1 < w.length ? this.cellOf[w[k + 1]!]! : -1, d = b - a; if (d !== pd || (this.o[w[k]!]! & 48) || k % 6 === 0 || b < 0 || stair?.[k - 1] || stair?.[k] || stair?.[k + 1]) out.push(this.pos(w[k]!)); pd = d; } const way = out.slice(1); return town ? throughDoors(town, stair!.some(Boolean) ? overStairs(town, way, [ax, ay, az]) : way, [ax, ay, az]) : way;
  }
}
type P3 = [number, number, number];
/** does a body get straight from one place to the other? Shut doors do not count, they are opened on the way */
function straight(w: World, a: P3, b: P3) {
  const shut: number[] = []; w.near(a[0], a[2], 3, i => { if (i >= w.doorAt && i < w.paneAt) shut.push(i); }); for (const i of shut) w.off[i] = 1;
  const o = { x: a[0], y: a[1], z: a[2], vy: 0, ground: true, r: 0.3, h: 1.75, m: 0, wet: 0 }, l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(l / 0.1); for (let k = 0; k < n; k++) w.move(o, (b[0] - a[0]) / l * 2, (b[2] - a[2]) / l * 2, l / n / 2);
  for (const i of shut) w.off[i] = 0; return Math.hypot(o.x - b[0], o.z - b[2]) < 0.12 && Math.abs(o.y - b[1]) < 0.4;
}
/** Stairs are narrower than the squares of the net. So whoever crosses a flight goes from its foot to its head and never cuts from one flight to the other half way up, where he would get stuck. from: where he stands */
function overStairs(w: World, p: P3[], from: P3): P3[] {
  const all = [from, ...p], on = all.map(q => w.flightAt(...q)), out: P3[] = [];
  // beside the end of a flight there is often a door: when the straight way hits its frame, a place in between is looked for
  const to = (b: P3, end: P3 | null, fx: number, fz: number) => { const a = out.at(-1) ?? from, o = out.at(-2) ?? from, l = Math.hypot(o[0] - a[0], o[2] - a[2]) || 1, e: P3 = [a[0] + (o[0] - a[0]) / l * 0.32, a[1], a[2] + (o[2] - a[2]) / l * 0.32]; /* nobody steps exactly on a point before he turns to the next one */ if (end && !(straight(w, a, b) && straight(w, e, b))) find: for (const d of [0.05, 0.4, 0.75, 1.1]) for (const s of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75]) { const q: P3 = [end[0] + fx * d + fz * s, end[1], end[2] + fz * d - fx * s]; if (straight(w, a, q) && straight(w, q, b)) { out.push(q); break find; } } out.push(b); };
  let last: P3 | null = null, lx = 0, lz = 0, more = 0; for (let k = 0; k < all.length;) {
    const f = on[k]; if (!f) { if (k) to(all[k]!, last, lx, lz); if (--more <= 0) last = null; k++; continue; } let e = k; while (e + 1 < all.length && on[e + 1] === f) e++;
    const up = e > k ? all[e]![1] > all[k]![1] : (all[e + 1] ?? all[k]!)[1] > (all[k - 1] ?? all[k]!)[1], a = up ? f.foot : f.head, b = up ? f.head : f.foot, l = Math.hypot(b[0] - a[0], b[2] - a[2]); lx = (b[0] - a[0]) / l; lz = (b[2] - a[2]) / l;
    if (k) to(a, a, -lx, -lz); out.push(e === all.length - 1 ? all[e]! : b); last = b; more = 2; k = e + 1;
  }
  return out;
}
/** Through a door one goes straight, in the middle: whoever comes from the side would hang on its frame */
function throughDoors(w: World, p: P3[], from: P3): P3[] {
  const out: P3[] = []; let a = from; for (const b of p) {
    let best = -1; if (w.marked((a[0] + b[0]) / 2, (a[2] + b[2]) / 2) & 2) w.near((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 1.6, i => { if (i < w.doorAt || i >= w.paneAt) return; const d = w.head.doors[i - w.doorAt]!; if (Math.abs(d.y - (a[1] + b[1]) / 2) > 0.8) return; const c = w.c[i]!, s = w.s[i]!, L = (q: P3) => [(q[0] - d.x) * c - (q[2] - d.z) * s, (q[0] - d.x) * s + (q[2] - d.z) * c], [ax, az] = L(a) as [number, number], [bx, bz] = L(b) as [number, number]; if (az * bz > 0 || Math.abs(ax + (bx - ax) * az / (az - bz || 1)) > d.w / 2 + 0.7 || Math.max(Math.abs(ax), Math.abs(bx)) < 0.12) return; best = i; }, true);
    if (best >= 0) { const d = w.head.doors[best - w.doorAt]!, c = w.c[best]!, s = w.s[best]!, k = (b[0] - d.x) * s + (b[2] - d.z) * c > 0 ? 1 : -1, y = d.y + 0.01; for (const e of [-0.42, 0.42]) out.push([d.x + s * e * k, y, d.z + c * e * k]); }
    out.push(b); a = b;
  } return out;
}
/** a random place one can walk to, within r metres */
export function wander(nav: Nav, x: number, y: number, z: number, r: number, rnd: () => number): [number, number, number] | null { for (let k = 0; k < 6; k++) { const a = rnd() * 6.283, d = r * Math.sqrt(rnd()), i = nav.find(x + Math.cos(a) * d, y, z + Math.sin(a) * d, 2); if (i >= 0) return nav.pos(i); } return null; }
export type { World };
