import { WATER, type World } from './world';
/** How vehicles move. Pure numbers: the phone of the driver uses it for every picture, the tests drive the same way. Right is -x of the vehicle, as everywhere in Dead Zone. */
export type CarK = 'bike' | 'cng' | 'car' | 'jeep' | 'micro' | 'heli' | 'plane'; export const FLIES = (k: CarK): k is 'heli' | 'plane' => k === 'heli' || k === 'plane';
/** max, back: metres a second. acc: at the start. len: between the axles, wide: between the wheels. lock: how far the front wheels turn (radians). grip: sideways, in g. body: circles along the vehicle that touch walls [forward, radius, right] */
export type Feel = { max: number; back: number; acc: number; brake: number; len: number; wide: number; lock: number; grip: number; body: [number, number, number][]; h: number; /** mass against others, tonnes */ t: number; /** soft springs lean more */ soft: number };
export const FEEL: Record<CarK, Feel> = {
  bike: { max: 21, back: 2.2, acc: 7, brake: 10, len: 1.27, wide: 0, lock: 0.62, grip: 1.0, body: [[0.35, 0.36, 0], [-0.4, 0.36, 0]], h: 1.5, t: 0.2, soft: 0 },
  cng: { max: 13, back: 3, acc: 4.2, brake: 8, len: 1.68, wide: 1.0, lock: 0.7, grip: 0.8, body: [[0.7, 0.56, 0], [-0.5, 0.64, 0]], h: 1.65, t: 0.5, soft: 1.1 },
  car: { max: 27, back: 6, acc: 6.2, brake: 9.5, len: 2.5, wide: 1.46, lock: 0.62, grip: 0.95, body: [[1.32, 0.8, 0], [0, 0.84, 0], [-1.3, 0.8, 0]], h: 1.45, t: 1.2, soft: 0.8 },
  jeep: { max: 24, back: 6, acc: 6.4, brake: 9, len: 2.5, wide: 1.5, lock: 0.62, grip: 0.9, body: [[1.35, 0.86, 0], [0, 0.88, 0], [-1.5, 0.86, 0]], h: 1.75, t: 1.7, soft: 1.2 },
  micro: { max: 23, back: 5, acc: 4.6, brake: 8.5, len: 2.6, wide: 1.5, lock: 0.66, grip: 0.85, body: [[1.55, 0.84, 0], [0.3, 0.88, 0], [-0.95, 0.88, 0], [-1.6, 0.84, 0]], h: 1.95, t: 2, soft: 1.25 },
  heli: { max: 21, back: 9, acc: 5.5, brake: 6, len: 2.2, wide: 1.9, lock: 0, grip: 0, body: [[0.7, 1.0, 0], [-0.6, 0.95, 0], [-3.2, 0.4, 0], [-5.0, 0.35, 0]], h: 2.1, t: 1.3, soft: 0 },
  plane: { max: 29, back: 2, acc: 4.2, brake: 6, len: 3.4, wide: 1.9, lock: 0.5, grip: 0.8, body: [[1.6, 0.62, 0], [0, 0.72, 0], [-2.6, 0.45, 0], [0.35, 0.6, 2.2], [0.35, 0.6, -2.2], [0.35, 0.6, 3.9], [0.35, 0.6, -3.9]], h: 2.2, t: 1, soft: 0.3 } };
/** what is under the wheels: road, path of bricks or earth, grass, mud (rice field, river bank, rain) */
export const SOIL = [{ grip: 1, drag: 0, top: 1 }, { grip: 0.86, drag: 0.15, top: 0.9 }, { grip: 0.66, drag: 0.45, top: 0.74 }, { grip: 0.4, drag: 0.9, top: 0.55 }] as const;
export type Wish = { /** 1 full gas, -1 brake, then backwards. Aircraft: 1 forwards, -1 back */ gas: number; /** 1 right, -1 left */ turn: number; hand?: boolean; /** aircraft: 1 up, -1 down */ up?: number; /** aircraft keep their height by themselves */ easy?: boolean; /** 0.5 to 1.5 */ strong?: number };
export type Drive = { k: CarK; x: number; y: number; z: number; yaw: number; /** forwards and to the left, seen from the vehicle; upwards */ v: number; w: number; vy: number; /** steering as it stands now, -1 to 1 */ st: number; /** how it leans: nose down, left side down */ pitch: number; roll: number; ground: boolean; /** speed of the last bump of this step, 0: none; from where it came */ hit: number; hitA: number; /** wheels slide, 0 to 1 */ slip: number; soil: number; wet: number; /** lies on its side: 1 left, -1 right, 0 no */ side: number; /** engine or rotor, 0 to 1 */ rev: number; /** height over whatever is below */ over: number; /** the wings carry */ fly: boolean; off: number };
export const fresh = (k: CarK, x: number, y: number, z: number, yaw: number): Drive => ({ k, x, y, z, yaw, v: 0, w: 0, vy: 0, st: 0, pitch: 0, roll: 0, ground: true, hit: 0, hitA: 0, slip: 0, soil: 0, wet: 0, side: 0, rev: 0, over: 0, fly: false, off: 0 });
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, to = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)), step = (a: number, b: number, d: number) => a + cl(b - a, -d, d), G = 9.8, EDGE = 498, UP = 0.34;
/** roads as a grid of 2 metres: 0 road, 1 path, 2 grass, 3 mud */
const soils = new WeakMap<World, Uint8Array>(), SN = 512;
export function soilAt(w: World, x: number, z: number): number {
  let m = soils.get(w); if (!m) { soils.set(w, m = new Uint8Array(SN * SN).fill(2)); for (let j = 0; j < SN; j++) for (let i = 0; i < SN; i++) { const px = i * 2 - 511, pz = j * 2 - 511; if (w.land(px, pz) < WATER + 0.55) m[j * SN + i] = 3; else if (px < -215 && px > -496 && pz > -298 && pz < 168) m[j * SN + i] = 3; }
    for (const pass of ['path', 'road']) for (const q of w.head.roads) if ((q.k === 'path') === (pass === 'path')) for (let s = 1; s < q.p.length; s++) { const [ax, az] = q.p[s - 1]!, [bx, bz] = q.p[s]!, l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l); for (let t = 0; t <= n; t++) { const cx = ax + (bx - ax) * t / n, cz = az + (bz - az) * t / n, r = q.w / 2 + 0.6; for (let j = Math.floor((cz - r + 512) / 2); j <= (cz + r + 512) / 2; j++) for (let i = Math.floor((cx - r + 512) / 2); i <= (cx + r + 512) / 2; i++) if (i >= 0 && j >= 0 && i < SN && j < SN && Math.hypot(i * 2 - 511 - cx, j * 2 - 511 - cz) < r + 0.5) m[j * SN + i] = q.k === 'path' ? 1 : 0; } }
    for (let j = 0; j < SN; j++) for (let i = 0; i < SN; i++) if (Math.abs(i * 2 - 511 - STRIP.x) < STRIP.l / 2 + 6 && Math.abs(j * 2 - 511 - STRIP.z) < STRIP.w / 2 + 1) m[j * SN + i] = 1; }
  const i = Math.floor((x + 512) / 2), j = Math.floor((z + 512) / 2); return i < 0 || j < 0 || i >= SN || j >= SN ? 2 : m[j * SN + i]!;
}
/** The strip for the plane: mown grass in the rice fields, along x */
export const STRIP = { x: -362, z: -90, l: 232, w: 15 };
type Air = { sick?: number; /** 0: no fuel, no engine */ power?: number; rain?: number };
/** One moment of any vehicle. dt in seconds; long moments are cut into short ones. */
export function drive(w: World, d: Drive, q: Wish, dt: number, a: Air = {}): Drive {
  d.hit = 0; const n = Math.max(1, Math.ceil(dt / 0.021)); for (let i = 0; i < n; i++) (d.k === 'heli' ? heli : d.k === 'plane' ? plane : wheels)(w, d, q, dt / n, a); return d;
}
/** steering: at once, and smoothly back to the middle */
const steer = (d: Drive, q: Wish, dt: number) => { const want = cl(q.turn * (q.strong ?? 1), -1, 1); d.st = step(d.st, want, dt * (Math.abs(want) < Math.abs(d.st) || want * d.st < 0 ? 7.5 : 5.2)); };
/** walls: every circle of the body is pushed out, the vehicle turns with it, and what went into the wall is lost */
function walls(w: World, d: Drive, F: Feel, lo: number, dt: number, lx: number, lz: number, lyaw: number) {
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw); let px = 0, pz = 0, tq = 0, n = 0; for (const [f, r, x] of F.body) { const ox = s * f + c * x, oz = c * f - s * x, b = { x: d.x + ox, y: d.y, z: d.z + oz, r, h: F.h }; if (x) { b.y = d.y + 1.75; b.h = 0.4; } const bx = b.x, bz = b.z; if (!w.push(b, x ? 0 : lo)) continue; const ex = b.x - bx, ez = b.z - bz, e = Math.hypot(ex, ez); if (e < 1e-5) continue; if (e > Math.hypot(px, pz)) { px = ex; pz = ez; } tq += (oz * ex - ox * ez); n++; }
  if (!n) return; if (Math.hypot(px, pz) > 0.55) { /* stuck under or in something: back to where it was */ d.x = lx; d.z = lz; d.yaw = lyaw; const v = Math.hypot(d.v, d.w); if (v > d.hit) { d.hit = v; d.hitA = d.v > 0 ? Math.PI : 0; } d.v *= -0.15; d.w = 0; return; } d.x += px; d.z += pz; d.yaw += cl(tq / (F.len * F.len) * 0.9, -0.05, 0.05); const l = Math.hypot(px, pz), nx = px / l, nz = pz / l, vx = s * d.v + c * d.w, vz = c * d.v - s * d.w, into = vx * nx + vz * nz; if (into >= 0) return;
  const k = 1.16, rx = (vx - nx * into * k) , rz = (vz - nz * into * k), rub = Math.exp(-1.2 * dt - Math.min(0.5, -into * 0.03)); if (-into > d.hit) { d.hit = -into; d.hitA = Math.atan2(nx * c - nz * s, nx * s + nz * c); } d.v = (rx * s + rz * c) * rub; d.w = (rx * c - rz * s) * rub;
}
const under = (w: World, d: Drive, F: Feel, out: number[]) => { const s = Math.sin(d.yaw), c = Math.cos(d.yaw), a = F.len / 2, b = F.wide / 2; let k = 0; for (const f of [a, -a]) for (const x of [b, -b]) { out[k++] = w.floor(d.x + s * f + c * x, d.y, d.z + c * f - s * x, 0.12, UP + 0.12).y; if (!b) { out[k++] = out[k - 2]!; break; } } return out; };
const H4 = [0, 0, 0, 0];
/** Rest on four wheels: height, and how the ground tilts it */
function rest(w: World, d: Drive, F: Feel, dt: number, ax: number, ay: number) {
  const [fl, fr, bl, br] = under(w, d, F, H4) as [number, number, number, number], mid = (fl + fr + bl + br) / 4, wide = F.wide || 1;
  if (d.ground) { if (d.y - mid > 0.42) { d.ground = false; d.vy = Math.min(0, d.vy); } else { const was = d.y; d.y = to(d.y, mid, mid > d.y ? 24 : 17, dt); d.vy = (d.y - was) / dt; } }
  if (!d.ground) { d.vy = Math.max(-40, d.vy - 14 * dt); d.y += d.vy * dt; if (d.y <= mid) { d.y = mid; d.ground = true; if (d.vy < -6.5) { d.hit = Math.max(d.hit, -d.vy); d.hitA = 9; } d.vy = 0; } }
  const p = d.ground ? Math.atan((bl + br - fl - fr) / 2 / F.len) : cl(d.pitch + dt * 0.5, -0.6, 0.6), r = F.wide ? d.ground ? Math.atan((fr + br - fl - bl) / 2 / wide) : d.roll : 0; d.pitch = to(d.pitch, cl(p, -0.7, 0.7) - cl(ax * 0.0085 * F.soft, -0.07, 0.07), 11, dt); if (F.wide) d.roll = to(d.roll, cl(r, -0.6, 0.6) + cl(ay * 0.0125 * F.soft, -0.13, 0.13), 10, dt); return Math.atan((bl + br - fl - fr) / 2 / F.len);
}
function wheels(w: World, d: Drive, q: Wish, dt: number, a: Air) {
  const F = FEEL[d.k], land = w.land(d.x, d.z); d.soil = Math.max(0, soilAt(w, d.x, d.z)); const roof = d.y > land + 0.12, S0 = SOIL[roof ? 0 : d.soil]!, rain = a.rain ?? 0, grip = F.grip * S0.grip * (1 - rain * (d.soil > 1 ? 0.35 : 0.18)), mud = S0.drag * (1 + rain * 0.6);
  steer(d, d.side ? { gas: 0, turn: 0 } : q, dt); d.wet = land < WATER ? Math.max(0, WATER - Math.max(land, d.y)) : 0; const power = d.side ? 0 : (a.power ?? 1) * (a.sick ?? 1) * (d.wet > 0.75 ? 0.15 : 1), gas = d.side ? 0 : cl(q.gas, -1, 1), top = F.max * S0.top * (a.sick ?? 1), v0 = d.v; let ax = 0;
  if (d.ground) {
    if (gas > 0.05) ax = d.v < -0.4 ? F.brake * grip : F.acc * gas * power * cl(1.25 - d.v / (top * (0.35 + 0.65 * gas)), -0.3, 1); else if (gas < -0.05) ax = d.v > 0.5 ? -F.brake * grip * -gas : d.v > F.back * gas ? -F.acc * 0.7 * -gas * power : 0; else ax = -Math.sign(d.v) * Math.min(Math.abs(d.v) / dt, 0.9 + 0.05 * Math.abs(d.v));
    if (q.hand && !d.side) ax = -Math.sign(d.v) * Math.min(Math.abs(d.v) / dt, 5.4 * grip); ax -= Math.sign(d.v) * Math.min(Math.abs(d.v) / dt, mud * (0.6 + 0.05 * Math.abs(d.v)) + (d.wet > 0.2 ? d.wet * 9 : 0) + (d.side ? 7 : 0)); }
  d.v += ax * dt; if (Math.abs(d.v) < 0.03 && Math.abs(gas) < 0.05) d.v = 0;
  // the front wheels turn it; the tyres decide how fast that can go
  const sp = Math.abs(d.v), lock = F.lock / (1 + (sp / 11) ** 1.55), most = grip * G * (q.hand ? 1.5 : 1.02) / Math.max(sp, 1), r = d.ground && !d.side ? cl(d.v * Math.tan(d.st * lock) / F.len, -most, most) : 0, yr = -r * (q.hand && sp > 4 ? 1.55 : 1), dy = yr * dt, c0 = Math.cos(dy), s0 = Math.sin(dy), v = d.v, l = d.w;
  d.yaw += dy; d.v = v * c0 + l * s0; d.w = l * c0 - v * s0; const hold = (d.ground ? (q.hand && sp > 3 ? 0.42 : 1) * grip * G * 1.25 : 0) * dt, was = d.w; d.w = Math.abs(d.w) <= hold ? 0 : d.w - Math.sign(d.w) * hold; d.slip = to(d.slip, cl((Math.abs(d.w) - 0.25) / 2.2 + (q.hand && sp > 3 ? 0.55 : 0) + (gas < -0.8 && sp > 5 ? 0.35 : 0), 0, 1), 12, dt); void was;
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw), lx = d.x, lz = d.z; d.x += (s * d.v + c * d.w) * dt; d.z += (c * d.v - s * d.w) * dt; walls(w, d, F, UP, dt, lx, lz, d.yaw - dy); d.x = cl(d.x, -EDGE, EDGE); d.z = cl(d.z, -EDGE, EDGE);
  const slope = rest(w, d, F, dt, (d.v - v0) / dt, r * d.v); if (d.ground) { d.v += G * Math.sin(slope) * dt * (Math.abs(slope) > 0.05 ? 0.8 : 0); if (slope < -0.62 && d.v > 0 || slope > 0.62 && d.v < 0) { d.x = lx; d.z = lz; d.v *= -0.2; } }
  // too fast sideways into something, or down on one side
  if (F.wide && !d.side && d.k !== 'cng' && (d.hit > 9 && Math.abs(Math.sin(d.hitA)) > 0.75 || d.hit > 7 && d.hitA === 9 && Math.abs(d.roll) > 0.35)) d.side = d.hitA === 9 ? Math.sign(d.roll) || 1 : Math.sin(d.hitA) > 0 ? -1 : 1; d.over = 0; d.rev = to(d.rev, power ? 0.25 + 0.75 * Math.max(Math.abs(d.v) / F.max, Math.abs(gas) * 0.45) : 0, 6, dt);
}
/** the ground or roof below something in the air */
const below = (w: World, d: Drive, r = 0.9) => Math.max(w.floor(d.x, d.y, d.z, r, 0.4).y, WATER - 0.4);
function heli(w: World, d: Drive, q: Wish, dt: number, a: Air) {
  const F = FEEL.heli, on = (a.power ?? 1) > 0; d.rev = step(d.rev, on ? 1 : 0, dt * (on ? 0.32 : 0.09)); steer(d, q, dt); const lift = d.rev > 0.92 || !d.ground, up = q.up ?? 0, sick = a.sick ?? 1, s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  const base = below(w, d); d.over = d.y - base; if (d.ground) { d.v = d.w = 0; d.y = base; d.vy = 0; d.pitch = to(d.pitch, 0, 5, dt); d.roll = to(d.roll, 0, 5, dt); if (lift && on && up > 0.15) { d.ground = false; d.fly = true; d.vy = 0.4; } d.st = to(d.st, 0, 4, dt); return; }
  const near = cl(d.over / 3, 0.25, 1), ceil = cl((92 - d.y) / 10, 0, 1); let vy = up > 0 ? up * 6.2 * ceil * sick : up * 5.4; if (!q.easy && Math.abs(up) < 0.1) vy = -0.9; if (!on) vy = Math.min(-3.2, -11 + d.rev * 8); d.vy = to(d.vy, vy, 2.1, dt); if (d.over < 5 && d.vy < 0) d.vy = Math.max(d.vy, -1.3 - d.over * (on ? 0.85 : 2.2));
  const want = (on ? q.gas : 0) * (q.gas > 0 ? F.max : F.back) * near * sick; d.v = to(d.v, want, want * d.v < 0 ? 1.5 : 0.95, dt); d.w = to(d.w, 0, 1.6, dt); const yr = -d.st * 1.35 / (1 + Math.abs(d.v) * 0.022), dy = yr * dt; d.yaw += dy; const v = d.v; d.v = v * Math.cos(dy * 0.7); d.w -= v * Math.sin(dy * 0.35);
  const lx = d.x, lz = d.z; d.x += (s * d.v + c * d.w) * dt; d.z += (c * d.v - s * d.w) * dt; d.y += d.vy * dt; walls(w, d, F, 0.3, dt, lx, lz, d.yaw - dy); { const b = { x: d.x, y: d.y + 2.5, z: d.z, r: 4.4, h: 0.5 }, bx = b.x, bz = b.z; if (d.over > 0.4 && w.push(b, 0)) { const ex = b.x - bx, ez = b.z - bz, e = Math.hypot(ex, ez); if (e > 1e-4) { d.x += ex * 0.5; d.z += ez * 0.5; const n = Math.hypot(d.v, d.w) + 2; d.hit = Math.max(d.hit, n * 0.9); d.hitA = Math.atan2(ex * c - ez * s, ex * s + ez * c); d.v = to(d.v, (ex * s + ez * c) / e * 4, 12, dt); d.w = to(d.w, (ex * c - ez * s) / e * 4, 12, dt); } } } rim(d, dt);
  const b2 = below(w, d); d.over = d.y - b2; if (d.y <= b2 + 0.02 && d.vy <= 0.1) { const fast = Math.max(-d.vy, Math.hypot(d.v, d.w) * 0.55); if (fast > 4) { d.hit = Math.max(d.hit, fast * 1.6); d.hitA = 9; } d.y = b2; d.ground = true; d.fly = false; d.vy = 0; d.v = d.w = 0; }
  const lean = d.ground ? 0 : cl((want - d.v) * 0.022 + d.v * 0.0075, -0.3, 0.33); d.pitch = to(d.pitch, lean, 3, dt); d.roll = to(d.roll, d.ground ? 0 : cl(-d.st * (0.07 + Math.abs(d.v) * 0.017), -0.45, 0.45), 3, dt); d.slip = 0; d.wet = b2 < WATER ? 1 : 0;
}
/** The end of the map turns everybody round, softly */
function rim(d: Drive, dt: number) { const R = 452, r = Math.max(Math.abs(d.x), Math.abs(d.z)); if (r > R) { const want = Math.atan2(-d.x, -d.z); let e = (want - d.yaw) % 6.2832; if (e > Math.PI) e -= 6.2832; if (e < -Math.PI) e += 6.2832; d.yaw += cl(e, -1, 1) * dt * cl((r - R) / 14, 0, 1) * 1.5; d.off = 1; } else d.off = 0; d.x = cl(d.x, -EDGE, EDGE); d.z = cl(d.z, -EDGE, EDGE); }
/** The slowest speed at which the wings carry, and the usual one */
export const WING = { stall: 13.5, lift: 16.5, climb: 5.5, sink: 7.5 };
function plane(w: World, d: Drive, q: Wish, dt: number, a: Air) {
  const F = FEEL.plane, on = (a.power ?? 1) > 0, sick = a.sick ?? 1; d.rev = step(d.rev, on ? d.ground && q.gas < 0.05 && !d.fly ? 0.3 : 1 : 0, dt * (on ? 0.7 : 0.25)); steer(d, q, dt); const up = q.up ?? 0, s0 = Math.sin(d.yaw), c0 = Math.cos(d.yaw);
  if (d.ground) {
    const soil = SOIL[d.y > w.land(d.x, d.z) + 0.12 ? 0 : soilAt(w, d.x, d.z)]!; d.soil = soilAt(w, d.x, d.z); const g = q.gas; let ax = g > 0.05 && on ? F.acc * g * sick * cl(1.2 - d.v / F.max, 0, 1) : g < -0.05 ? d.v > 0.4 ? -F.brake : d.v > -F.back ? -1.6 : 0 : -Math.sign(d.v) * Math.min(Math.abs(d.v) / dt, 0.8); ax -= Math.sign(d.v) * Math.min(Math.abs(d.v) / dt, soil.drag * (0.5 + 0.03 * Math.abs(d.v)));
    d.v += ax * dt; const r = d.v * Math.tan(d.st * F.lock / (1 + (Math.abs(d.v) / 5) ** 1.4)) / F.len, lx = d.x, lz = d.z; d.yaw -= r * dt; d.w = 0; d.x += s0 * d.v * dt; d.z += c0 * d.v * dt; walls(w, d, F, UP, dt, lx, lz, d.yaw + r * dt); rest(w, d, F, dt, 0, r * d.v); d.over = 0; if (d.hit > 5) d.v *= 0.4;
    d.pitch += -0.001; if (d.ground && d.v > WING.lift && (up > 0.2 || q.easy && q.gas > 0.5 && d.v > WING.lift + 1.2)) { d.ground = false; d.fly = true; d.vy = 1.2; } if (!d.ground && !d.fly) { d.fly = d.v > WING.stall; } if (!d.fly) return; }
  // in the air: the nose goes up or down, the wings turn it
  const thrust = on ? 0.62 + 0.38 * cl(q.gas, -0.6, 1) : 0, slow = d.v < WING.stall, cap = F.max * sick; let vy = up > 0 ? up * WING.climb * cl((d.v - 12) / 8, 0, 1) * cl((96 - d.y) / 12, 0, 1) : up * WING.sink; if (!q.easy && Math.abs(up) < 0.1) vy = -0.7; if (!on) vy = Math.min(vy, -3.2); if (slow) vy = Math.min(vy, -5 - (WING.stall - d.v) * 0.8);
  if (q.easy && on && !slow && Math.abs(up) < 0.1) { const s = Math.sin(d.yaw), c = Math.cos(d.yaw); let hi = 0; for (const f of [12, 26, 42]) hi = Math.max(hi, w.floor(d.x + s * f, d.y + 3, d.z + c * f, 1, 0).y, w.floor(d.x + s * f, 60, d.z + c * f, 1, 0).y); if (d.over > 4 && hi > d.y - 4) vy = Math.max(vy, 4.6); }
  d.vy = to(d.vy, vy, 1.9, dt); d.v = to(d.v, on ? 17 + (cap - 17) * thrust - d.vy * 0.55 : 15 - d.vy * 0.9, 0.55, dt); const bank = cl(-d.st * 0.95, -0.95, 0.95); d.roll = to(d.roll, bank, 3.2, dt); d.yaw += Math.tan(d.roll) * G * 1.25 / Math.max(d.v, 12) * dt; d.pitch = to(d.pitch, cl(-d.vy / Math.max(d.v, 10) * 0.95, -0.4, 0.45), 3, dt);
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw); d.w = 0; d.x += s * d.v * dt; d.z += c * d.v * dt; d.y += d.vy * dt; const hv = d.v; walls(w, d, F, 0.3, dt, d.x - s * d.v * dt, d.z - c * d.v * dt, d.yaw); if (d.hit > 2) { d.hit = Math.max(d.hit, hv * 0.8); d.v = Math.max(0, d.v); if (d.v < 9) d.fly = false; } rim(d, dt); const g = below(w, d, 0.6); d.over = d.y - g;
  if (d.y <= g + 0.03 && d.vy > 0) d.y = g + 0.04; else if (d.y <= g + 0.03) { const fast = Math.max(-d.vy * 1.5, Math.abs(d.roll) * 9); if (fast > 6.5) { d.hit = Math.max(d.hit, fast); d.hitA = 9; } d.y = g; d.vy = 0; d.ground = true; d.fly = false; } d.slip = 0; d.soil = 2; d.wet = g < WATER ? 1 : 0;
}
