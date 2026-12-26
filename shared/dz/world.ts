/** The solid town: the same code on the phone and on the server. Shapes stand upright (they only turn around the upright axis), so everything stays simple and fast. */
import { more } from './places';
export const SEE = 1, BARS = 2, SOFT = 4, DOOR = 8, SHEET = 16, GLASS = 32, STAIR = 64, ICE = 128;  // SHEET: a thin sloping roof, hollow below; STAIR: a sloping slab one can also walk under
export const WATER = -1.5, EDGE = 498;
const HN = 513, H0 = -512, HS = 2, CELL = 4, GN = 256;
export type DoorInfo = { x: number; y: number; z: number; yaw: number; w: number; h: number; k: number; lock?: number };
export type PaneInfo = { x: number; y: number; z: number; yaw: number; w: number; h: number };
export type SpotInfo = { k: string; x: number; y: number; z: number; yaw: number; n?: string };
export type RoadInfo = { p: [number, number][]; w: number; k: string };
export type Head = { n: number; doors: DoorInfo[]; panes: PaneInfo[]; spots: SpotInfo[]; roads: RoadInfo[] };
export type Hit = { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; m: number; id: number; f: number };
export type Body = { x: number; y: number; z: number; vy: number; ground: boolean; r: number; h: number; m: number; wet: number };
export type Flight = { i: number; foot: [number, number, number]; head: [number, number, number] };
/** a straight piece of an ice wall: middle, half sizes, turn */
export type Slab = [x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number];
const ICES = 48 /* 40, and a few that a phone shows before the referee has answered */, PARTS = 3;
export const newHit = (): Hit => ({ t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, m: 0, id: -1, f: 0 });
const STEP = 0.48, STEPS = 8;  // every flight is drawn with eight steps; bodies move on a slope over them

export class World {
  n: number; t: Uint8Array; m: Uint8Array; f: Uint8Array; off: Uint8Array; x: Float32Array; y: Float32Array; z: Float32Array; hx: Float32Array; hy: Float32Array; hz: Float32Array; c: Float32Array; s: Float32Array;
  H: Int16Array; private start: Int32Array; private list: Int32Array; private seen: Uint32Array; private mark = 0; doorAt: number; paneAt: number; /** from here on: machines and stalls, only there when the match has them */ moreAt: number; /** from here on: free places for ice walls, they come and go */ iceAt: number;
  constructor(public head: Head, buf: ArrayBuffer, at: number) {
    const n0 = head.n, n = this.n = n0 + head.doors.length + head.panes.length + more.length + ICES * PARTS; this.iceAt = n - ICES * PARTS; this.moreAt = n0 + head.doors.length + head.panes.length; this.doorAt = n0; this.paneAt = n0 + head.doors.length;
    const q = new Int16Array(buf.slice(at, at + n0 * 14)), b = new Uint8Array(buf, at + n0 * 14, n0 * 3); this.H = new Int16Array(buf.slice(at + n0 * 17, at + n0 * 17 + HN * HN * 2));
    const F = () => new Float32Array(n); this.x = F(); this.y = F(); this.z = F(); this.hx = F(); this.hy = F(); this.hz = F(); this.c = F(); this.s = F(); this.t = new Uint8Array(n); this.m = new Uint8Array(n); this.f = new Uint8Array(n); this.off = new Uint8Array(n); this.seen = new Uint32Array(n);
    const set = (i: number, t: number, m: number, f: number, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number) => { this.t[i] = t; this.m[i] = m; this.f[i] = f; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.hx[i] = hx; this.hy[i] = hy; this.hz[i] = hz; this.c[i] = Math.cos(yaw); this.s[i] = Math.sin(yaw); };
    for (let i = 0; i < n0; i++) set(i, b[i]!, b[n0 + i]!, b[2 * n0 + i]!, q[i]! / 60, q[n0 + i]! / 250, q[2 * n0 + i]! / 60, q[3 * n0 + i]! / 250, q[4 * n0 + i]! / 250, q[5 * n0 + i]! / 250, q[6 * n0 + i]! / 10000);
    head.doors.forEach((d, i) => set(n0 + i, 0, d.k ? 2 : 1, DOOR | (d.k ? 0 : SOFT), d.x, d.y + d.h / 2, d.z, d.w / 2, d.h / 2, 0.03, d.yaw)); head.panes.forEach((d, i) => set(this.paneAt + i, 0, 4, SEE | SOFT | GLASS, d.x, d.y + d.h / 2, d.z, d.w / 2, d.h / 2, 0.02, d.yaw)); more.forEach((q, i) => set(this.moreAt + i, q[0], q[1], q[2], q[3], this.land(q[10], q[11]) + q[4], q[5], q[6], q[7], q[8], q[9])); this.extras(false);
    const cnt = new Int32Array(GN * GN + 1), each = (g: (c: number, i: number) => void) => { this.off.fill(1, this.iceAt); for (let i = 0; i < this.iceAt; i++) { const c = Math.abs(this.c[i]!), s = Math.abs(this.s[i]!), ex = this.hx[i]! * c + this.hz[i]! * s, ez = this.hx[i]! * s + this.hz[i]! * c, x0 = cell(this.x[i]! - ex), x1 = cell(this.x[i]! + ex), z0 = cell(this.z[i]! - ez), z1 = cell(this.z[i]! + ez); for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) g(zz * GN + xx, i); } };
    each(c => { cnt[c + 1]!++; }); for (let i = 0; i < GN * GN; i++) cnt[i + 1]! += cnt[i]!; this.start = cnt; this.list = new Int32Array(cnt[GN * GN]!); const w = cnt.slice(); each((c, i) => { this.list[w[c]!++] = i; });
  }
  door(i: number, open: boolean) { this.off[this.doorAt + i] = open ? 1 : 0; } doorOpen(i: number) { return this.off[this.doorAt + i] === 1; }
  extras(on: boolean) { for (let i = this.moreAt; i < this.iceAt; i++) this.off[i] = on ? 0 : 1; }
  /** The airfield of 3.4: strip and helicopter places are made level. Every match has its own copy of the heights */
  level = false; even(x: number, z: number, hx: number, hz: number, y: number) { for (let j = Math.ceil((z - hz - H0) / HS); j <= (z + hz - H0) / HS; j++) for (let i = Math.ceil((x - hx - H0) / HS); i <= (x + hx - H0) / HS; i++) this.H[j * HN + i] = Math.round(y * 256); }
  // ---- ice walls ----
  private ices = new Map<number, number>(); private iceIn = new Map<number, number[]>(); private iceFree = Array.from({ length: ICES }, (_, i) => i); private iceId = new Int32Array(ICES); private iceBorn = new Float64Array(ICES);
  /** walls that came after this moment do not count for the question asked now; 0: all count */ young = 0; /** walls a phone only hopes for (numbers below zero) do not count now */ sure = false;
  /** puts up wall id, or takes it away. Twice the same changes nothing: phone and referee may share one world */
  ice(id: number, slabs: Slab[] | null, born = 0): boolean {
    const old = this.ices.get(id); if (slabs ? old !== undefined : old === undefined) return false;
    if (!slabs) { this.ices.delete(id); this.iceFree.push(old!); for (let p = 0; p < PARTS; p++) { const i = this.iceAt + old! * PARTS + p; if (!this.off[i]) this.iceCells(i, (c, l) => { const k = l.indexOf(i); if (k >= 0) l.splice(k, 1); if (!l.length) this.iceIn.delete(c); }); this.off[i] = 1; } return true; }
    const q = this.iceFree.pop(); if (q === undefined) return false; this.ices.set(id, q); this.iceId[q] = id; this.iceBorn[q] = born;
    slabs.slice(0, PARTS).forEach((s, p) => { const i = this.iceAt + q * PARTS + p; this.t[i] = 0; this.m[i] = 4; this.f[i] = ICE; [this.x[i], this.y[i], this.z[i], this.hx[i], this.hy[i], this.hz[i]] = s; this.c[i] = Math.cos(s[6]); this.s[i] = Math.sin(s[6]); this.off[i] = 0; this.iceCells(i, (_, l) => l.push(i)); }); return true;
  }
  private iceCells(i: number, g: (c: number, l: number[]) => void) { const c = Math.abs(this.c[i]!), s = Math.abs(this.s[i]!), ex = this.hx[i]! * c + this.hz[i]! * s, ez = this.hx[i]! * s + this.hz[i]! * c; for (let zz = cell(this.z[i]! - ez); zz <= cell(this.z[i]! + ez); zz++) for (let xx = cell(this.x[i]! - ex); xx <= cell(this.x[i]! + ex); xx++) { const k = zz * GN + xx; let l = this.iceIn.get(k); if (!l) this.iceIn.set(k, l = []); g(k, l); } }
  /** the wall this solid belongs to */
  iceOf(i: number): number | null { return i >= this.iceAt ? this.iceId[Math.floor((i - this.iceAt) / PARTS)]! : null; } get iced() { return this.ices.size > 0; }
  get standing() { return [...this.ices.keys()]; }
  private icy(i: number) { if (this.off[i]) return false; const q = Math.floor((i - this.iceAt) / PARTS); return !(this.sure && this.iceId[q]! < 0) && !(this.young && this.iceBorn[q]! > this.young); }
  pane(i: number, gone: boolean) { this.off[this.paneAt + i] = gone ? 1 : 0; }
  land(x: number, z: number) { const u = Math.max(0, Math.min(HN - 1.001, (x - H0) / HS)), v = Math.max(0, Math.min(HN - 1.001, (z - H0) / HS)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * HN + i, H = this.H; return ((H[k]! * (1 - a) + H[k + 1]! * a) * (1 - b) + (H[k + HN]! * (1 - a) + H[k + HN + 1]! * a) * b) / 256; }
  /** every solid whose square touches the box around x,z. open: also doors that stand open and broken windows */
  near(x: number, z: number, r: number, g: (i: number) => void, open = false) { const x0 = cell(x - r), x1 = cell(x + r), z0 = cell(z - r), z1 = cell(z + r), m = ++this.mark; for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) { const c = zz * GN + xx; for (let k = this.start[c]!, e = this.start[c + 1]!; k < e; k++) { const i = this.list[k]!; if (this.seen[i] !== m) { this.seen[i] = m; if (open || !this.off[i]) g(i); } } if (this.iceIn.size) { const l = this.iceIn.get(c); if (l) for (const i of l) if (this.seen[i] !== m) { this.seen[i] = m; if (this.icy(i)) g(i); } } } }
  /** height of the top of solid i at a place, or -1e9 when the place is beside it (grow: how far feet may hang over) */
  private top(i: number, x: number, z: number, grow: number, steps = false) {
    const dx = x - this.x[i]!, dz = z - this.z[i]!, t = this.t[i]!; if (t === 2) return dx * dx + dz * dz <= (this.hx[i]! + grow) ** 2 ? this.y[i]! + this.hy[i]! : -1e9;
    const c = this.c[i]!, s = this.s[i]!, lx = dx * c - dz * s, lz = dx * s + dz * c, hx = this.hx[i]!, hz = this.hz[i]!; if (Math.abs(lx) > hx + grow || Math.abs(lz) > hz + grow) return -1e9;
    if (t === 0) return this.y[i]! + this.hy[i]!; let k = Math.max(0, Math.min(1, (lz + hz) / (2 * hz))); if (steps && this.f[i]! & STAIR) k = Math.max(1, Math.ceil(k * STEPS - 0.02)) / STEPS; return this.y[i]! - this.hy[i]! + 2 * this.hy[i]! * k;
  }
  /** the floor under feet at height y (steps up to STEP are floor too) and what it is made of. steps: what is drawn, step by step, instead of the slope */
  floor(x: number, y: number, z: number, r: number, up = STEP, steps = false): { y: number; m: number; id: number } {
    let best = this.land(x, z), m = 3, id = -1;
    this.near(x, z, r, i => { const h = this.top(i, x, z, r * 0.55, steps); if (h > best && h <= y + up && !(this.f[i]! & (BARS | GLASS))) { best = h; m = this.m[i]!; id = i; } }); return { y: best, m, id };
  }
  /** is there a floor over the ground here? Nothing grows in houses */
  covered(x: number, z: number) { const l = this.land(x, z); return this.floor(x, l + 1.2, z, 0.3, 0).y > l + 0.03; }
  /** lowest thing above the head */
  roof(x: number, y: number, z: number, r: number) { let best = 1e9; this.near(x, z, r, i => { if (this.f[i]! & SHEET) return; const st = this.f[i]! & STAIR; let b = this.y[i]! - this.hy[i]!; if (!st && (b < y || b >= best)) return; const t = this.top(i, x, z, r * 0.6); if (t < -1e8) return; if (st) { b = Math.max(b, t - 0.34); if (b < y || b >= best) return; } best = b; }); return best; }
  /** pushes a standing round body out of the walls. Returns whether it touched something. */
  push(b: { x: number; y: number; z: number; r: number; h: number }, step = STEP) {
    let hit = false; const lo = b.y + step, hi = b.y + b.h; for (let it = 0; it < 3; it++) { let moved = false; this.near(b.x, b.z, b.r, i => {
      const f = this.f[i]!; if (f & SHEET) return; const y0 = this.y[i]! - this.hy[i]!, y1 = this.y[i]! + this.hy[i]!; if (y0 >= hi || y1 <= lo) return; const dx = b.x - this.x[i]!, dz = b.z - this.z[i]!;
      if (this.t[i] === 2) { const R = this.hx[i]! + b.r, d = Math.hypot(dx, dz); if (d < R) { const k = d < 1e-4 ? 0 : R / d; b.x = this.x[i]! + (k ? dx * k : R); b.z = this.z[i]! + dz * k; moved = true; } return; }
      const c = this.c[i]!, s = this.s[i]!, lx = dx * c - dz * s, lz = dx * s + dz * c, hx = this.hx[i]!, hz = this.hz[i]!; if (this.t[i] === 1) { const zz = Math.max(-hz, Math.min(hz, lz + b.r)); if (y0 + this.hy[i]! * (zz + hz) / hz <= lo) return; if (f & STAIR && y0 + this.hy[i]! * (Math.max(-hz, Math.min(hz, lz - b.r)) + hz) / hz - 0.34 >= hi) return; }
      const qx = Math.max(-hx, Math.min(hx, lx)), qz = Math.max(-hz, Math.min(hz, lz)); let ex = lx - qx, ez = lz - qz; const d2 = ex * ex + ez * ez; if (d2 >= b.r * b.r) return; let nx = lx, nz = lz;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = b.r / d; nx = qx + ex * k; nz = qz + ez * k; } else { ex = hx - Math.abs(lx); ez = hz - Math.abs(lz); if (ex < ez) nx = (lx < 0 ? -1 : 1) * (hx + b.r); else nz = (lz < 0 ? -1 : 1) * (hz + b.r); }
      b.x = this.x[i]! + nx * c + nz * s; b.z = this.z[i]! - nx * s + nz * c; moved = true;
    }); if (!moved) break; hit = true; } return hit;
  }
  /** one step of a person: slides along walls, walks up steps, falls, floats in deep water. vx, vz in metres a second. */
  move(b: Body, vx: number, vz: number, dt: number, gravity = 21) {
    const d = Math.hypot(vx, vz) * dt, k = Math.max(1, Math.ceil(d / (b.r * 0.7))); for (let i = 0; i < k; i++) { b.x += vx * dt / k; b.z += vz * dt / k; this.push(b, b.ground || b.vy <= 0 ? STEP : 0.25); if (b.ground) { const f = this.floor(b.x, b.y, b.z, b.r); if (f.y > b.y || b.y - f.y < 0.5) { b.y += (f.y - b.y) * Math.min(1, f.y > b.y ? 0.55 : 0.7); b.m = f.m; if (Math.abs(f.y - b.y) < 0.02) b.y = f.y; } } }
    b.x = Math.max(-EDGE, Math.min(EDGE, b.x)); b.z = Math.max(-EDGE, Math.min(EDGE, b.z)); const land = this.land(b.x, b.z); b.wet = WATER > land ? Math.max(0, WATER - Math.max(land, b.y)) : 0;
    if (b.wet > 1.15 && b.y < WATER - 1.1) { b.y += (WATER - 1.22 - b.y) * Math.min(1, dt * 6); b.vy = 0; b.ground = false; const f = this.floor(b.x, b.y, b.z, b.r); if (f.y > b.y) b.y = f.y; return; }
    const f = this.floor(b.x, b.y, b.z, b.r, b.ground ? STEP : 0.3); if (b.ground) { if (b.y - f.y > 0.5) { b.ground = false; b.vy = 0; } else b.m = f.m; return; }
    b.vy -= gravity * dt; if (b.vy < -55) b.vy = -55; let ny = b.y + b.vy * dt; if (b.vy > 0) { const c = this.roof(b.x, b.y + b.h - 0.3, b.z, b.r); if (ny + b.h > c) { ny = c - b.h; b.vy = 0; } } if (ny <= f.y) { ny = f.y; b.vy = 0; b.ground = true; b.m = f.m; } b.y = ny;
  }
  /** first thing on a line. skip: flags that do not stop it. d must have length 1. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip: number, out: Hit, land = true): boolean {
    if (!(max < 1e4)) max = 1e4; out.t = max; out.id = -2; const m = ++this.mark, ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx, iz = Math.abs(dz) < 1e-9 ? 1e9 : 1 / dz; let cx = Math.floor((ox - H0) / CELL), cz = Math.floor((oz - H0) / CELL); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1; let tx = ((cx + (dx > 0 ? 1 : 0)) * CELL + H0 - ox) * ix, tz = ((cz + (dz > 0 ? 1 : 0)) * CELL + H0 - oz) * iz; const ex = Math.abs(CELL * ix), ez = Math.abs(CELL * iz); if (tx < 0) tx = 1e9; if (tz < 0) tz = 1e9;
    for (let g = 0, t0 = 0; g < 600 && t0 <= out.t; g++) { if (cx >= 0 && cz >= 0 && cx < GN && cz < GN) { const c = cz * GN + cx; for (let k = this.start[c]!, e = this.start[c + 1]!; k < e; k++) { const i = this.list[k]!; if (this.seen[i] === m) continue; this.seen[i] = m; if (this.off[i] || (this.f[i]! & skip)) continue; this.one(i, ox, oy, oz, dx, dy, dz, out); } if (this.iceIn.size) { const l = this.iceIn.get(c); if (l) for (const i of l) if (this.seen[i] !== m) { this.seen[i] = m; if (this.icy(i)) this.one(i, ox, oy, oz, dx, dy, dz, out); } } } else if ((cx < 0 && dx <= 0) || (cz < 0 && dz <= 0) || (cx >= GN && dx >= 0) || (cz >= GN && dz >= 0)) break; if (tx < tz) { t0 = tx; tx += ex; cx += sx; } else { t0 = tz; tz += ez; cz += sz; } }
    if (land) { let a = 0, ha = oy - this.land(ox, oz); if (ha > 0) for (let t = 0; t < out.t;) { const st = Math.max(0.8, Math.min(12, ha * 0.8)); const n = Math.min(out.t, t + st), hb = oy + dy * n - this.land(ox + dx * n, oz + dz * n); if (hb <= 0) { let lo = a, hi = n; for (let k = 0; k < 9; k++) { const q = (lo + hi) / 2; if (oy + dy * q - this.land(ox + dx * q, oz + dz * q) > 0) lo = q; else hi = q; } out.t = hi; out.id = -1; out.m = 3; out.f = 0; const px = ox + dx * hi, pz = oz + dz * hi, gx = this.land(px + 0.5, pz) - this.land(px - 0.5, pz), gz = this.land(px, pz + 0.5) - this.land(px, pz - 0.5), l = Math.hypot(gx, 1, gz); out.nx = -gx / l; out.ny = 1 / l; out.nz = -gz / l; break; } a = n; ha = hb; t = n; if (n >= out.t) break; } }
    if (out.id === -2) return false; out.x = ox + dx * out.t; out.y = oy + dy * out.t; out.z = oz + dz * out.t; return true;
  }
  private one(i: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, out: Hit) {
    const px = ox - this.x[i]!, py = oy - this.y[i]!, pz = oz - this.z[i]!, hx = this.hx[i]!, hy = this.hy[i]!, hz = this.hz[i]!, ty = this.t[i]!; let t0 = -1e9, t1 = 1e9, ax = 0, sg = 1;
    if (ty === 2) { const a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - hx * hx, D = b * b - a * c; if (a < 1e-9) { if (c > 0) return; } else { if (D <= 0) return; const q = Math.sqrt(D); t0 = (-b - q) / a; t1 = (-b + q) / a; } if (Math.abs(dy) < 1e-9) { if (Math.abs(py) > hy) return; } else { let u = (-hy - py) / dy, w = (hy - py) / dy; if (u > w) { const e = u; u = w; w = e; } if (u > t0) { t0 = u; ax = 1; sg = dy > 0 ? -1 : 1; } if (w < t1) t1 = w; } if (t0 > t1 || t0 <= 1e-4 || t0 >= out.t) return; out.t = t0; out.id = i; out.m = this.m[i]!; out.f = this.f[i]!; if (ax) { out.nx = 0; out.ny = sg; out.nz = 0; } else { out.nx = (px + dx * t0) / hx; out.ny = 0; out.nz = (pz + dz * t0) / hx; } return; }
    const c = this.c[i]!, s = this.s[i]!, lx = px * c - pz * s, lz = px * s + pz * c, ex = dx * c - dz * s, ez = dx * s + dz * c;
    if (this.f[i]! & (SHEET | STAIR)) { const k = hy / hz, dn = dy - k * ez; if (Math.abs(dn) < 1e-9) return; const t = (k * lz - py) / dn; if (t <= 1e-4 || t >= out.t) return; const qx = lx + ex * t, qz = lz + ez * t; if (Math.abs(qx) > hx || Math.abs(qz) > hz) return; const l = Math.hypot(1, k), g = dn < 0 ? 1 : -1; out.t = t; out.id = i; out.m = this.m[i]!; out.f = this.f[i]!; out.ny = g / l; const nz = -k / l * g; out.nx = nz * s; out.nz = nz * c; return; }
    if (Math.abs(ex) < 1e-9) { if (Math.abs(lx) > hx) return; } else { let u = (-hx - lx) / ex, w = (hx - lx) / ex; if (u > w) { const e = u; u = w; w = e; } if (u > t0) { t0 = u; ax = 0; sg = ex > 0 ? -1 : 1; } if (w < t1) t1 = w; } if (t0 > t1) return;
    if (Math.abs(dy) < 1e-9) { if (Math.abs(py) > hy) return; } else { let u = (-hy - py) / dy, w = (hy - py) / dy; if (u > w) { const e = u; u = w; w = e; } if (u > t0) { t0 = u; ax = 1; sg = dy > 0 ? -1 : 1; } if (w < t1) t1 = w; } if (t0 > t1) return;
    if (Math.abs(ez) < 1e-9) { if (Math.abs(lz) > hz) return; } else { let u = (-hz - lz) / ez, w = (hz - lz) / ez; if (u > w) { const e = u; u = w; w = e; } if (u > t0) { t0 = u; ax = 2; sg = ez > 0 ? -1 : 1; } if (w < t1) t1 = w; } if (t0 > t1) return;
    if (ty === 1) { const k = hy / hz, a = py - k * lz, b = dy - k * ez; if (Math.abs(b) < 1e-9) { if (a > 0) return; } else { const t = -a / b; if (b < 0) { if (t > t0) { t0 = t; ax = 3; } } else if (t < t1) t1 = t; } if (t0 > t1) return; }
    if (t0 <= 1e-4 || t0 >= out.t) return; out.t = t0; out.id = i; out.m = this.m[i]!; out.f = this.f[i]!; if (ax === 1) { out.nx = 0; out.ny = sg; out.nz = 0; } else if (ax === 3) { const k = hy / hz, l = Math.hypot(1, k); out.ny = 1 / l; out.nx = -k / l * s; out.nz = -k / l * c; } else { const a = ax === 0 ? sg : 0, b = ax === 2 ? sg : 0; out.nx = a * c + b * s; out.ny = 0; out.nz = -a * s + b * c; }
  }
  private h = newHit();
  /** can somebody at a see b? */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, skip = SEE | BARS) { const x = bx - ax, y = by - ay, z = bz - az, l = Math.hypot(x, y, z); if (l < 0.05) return true; return !this.ray(ax, ay, az, x / l, y / l, z / l, l - 0.02, skip, this.h); }
  /** may a body of this size stand here? */
  fits(x: number, y: number, z: number, r: number, h: number) { const b = { x, y, z, r, h }; this.push(b); return Math.hypot(b.x - x, b.z - z) < 0.02 && this.roof(x, y + STEP, z, r) >= y + h; }
  private stairs_: Flight[] | null = null; private marks: Uint8Array | null = null;
  /** quick look: may there be stairs (1) or a door (2) in this square of 4 m or right beside it? */
  marked(x: number, z: number) { if (!this.marks) { const M = this.marks = new Uint8Array(GN * GN); for (let i = 0; i < this.paneAt; i++) { const k = i >= this.doorAt ? 2 : this.f[i]! & STAIR ? 1 : 0; if (!k) continue; const r = Math.hypot(this.hx[i]!, this.hz[i]!) + 1.7; for (let a = cell(this.x[i]! - r); a <= cell(this.x[i]! + r); a++) for (let b = cell(this.z[i]! - r); b <= cell(this.z[i]! + r); b++) M[b * GN + a]! |= k; } } return this.marks[cell(z) * GN + cell(x)]!; }
  /** every flight of stairs with its foot and its head */
  get flights(): Flight[] { if (!this.stairs_) { const l: Flight[] = this.stairs_ = []; for (let i = 0; i < this.doorAt; i++) if (this.f[i]! & STAIR) { const a = this.s[i]! * (this.hz[i]! + 0.42), b = this.c[i]! * (this.hz[i]! + 0.42); l.push({ i, foot: [this.x[i]! - a, this.y[i]! - this.hy[i]!, this.z[i]! - b], head: [this.x[i]! + a, this.y[i]! + this.hy[i]!, this.z[i]! + b] }); } } return this.stairs_; }
  /** the flight somebody at this place stands on */
  flightAt(x: number, y: number, z: number): Flight | null { let r: Flight | null = null; if (!(this.marked(x, z) & 1)) return r; this.near(x, z, 0.1, i => { if (r || !(this.f[i]! & STAIR)) return; const lz = (x - this.x[i]!) * this.s[i]! + (z - this.z[i]!) * this.c[i]!; if (Math.abs(lz) > this.hz[i]! - 0.12) return; const t = this.top(i, x, z, 0.12); if (Math.abs(t - y) < 0.32) r = this.flights.find(q => q.i === i) ?? null; }); return r; }
  /** something to climb over or onto, right in front? */
  ledge(x: number, y: number, z: number, dx: number, dz: number, r = 0.3): { x: number; y: number; z: number; top: number; over: boolean } | null {
    let top = -1e9, at = 0; for (const d of [0.45, 0.65, 0.85]) { const px = x + dx * d, pz = z + dz * d; this.near(px, pz, 0.12, i => { if (this.f[i]! & (SHEET | GLASS | ICE)) return; const h = this.top(i, px, pz, 0.12); if (h > y + STEP && h < y + 2.15 && h > top) { const free = this.roof(px, h + 0.02, pz, 0.1) - h; if (free > 0.85) { top = h; at = d; } } }); if (top > -1e8) break; }
    if (top < -1e8) return null;
    if (top - y < 1.4) for (const d of [at + 0.55, at + 0.75, at + 0.95]) { const nx = x + dx * d, nz = z + dz * d, f = this.floor(nx, y + 0.3, nz, r); if (f.y < top - 0.35 && f.y > y - 3.4 && this.fits(nx, Math.max(f.y, y - 0.6), nz, r, 1.2)) return { x: nx, y: Math.max(f.y, y - 0.6), z: nz, top, over: true }; }
    const nx = x + dx * (at + 0.35), nz = z + dz * (at + 0.35); return this.fits(nx, top, nz, r * 0.8, 1.15) ? { x: nx, y: top, z: nz, top, over: false } : null;
  }
}
const cell = (v: number) => Math.max(0, Math.min(GN - 1, Math.floor((v - H0) / CELL)));
/** header length, header, numbers */
export function readWorld(buf: ArrayBuffer) { const k = new DataView(buf).getUint32(0, true); return new World(JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, k))) as Head, buf, 4 + k); }
