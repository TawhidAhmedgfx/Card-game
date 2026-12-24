// Practice partners: bots like us, and robots. They find their way over ramps and roofs, take cover, and get better with time.
import * as THREE from 'three';
import { F, GUNS, HP, THROW_SPEED, dist, type GunId, type V3 } from '../../shared/jhor/data';
import { cast, type Arena } from '../../shared/jhor/maps';
import type { Battle, Fighter } from '../../shared/jhor/battle';
import { Mover, meets, type Physics } from './physics';

/** Places one can stand on, about two metres apart, and the ways between them. Ways marked with a jet lead upwards. */
export class Nav {
  p: V3[] = []; to: [number, number, boolean][][] = []; private grid = new Map<string, number[]>();
  constructor(readonly map: Arena, private S = 2) {
    const [hx, hz] = map.half, up: V3 = [0, 1, 0], down: V3 = [0, -1, 0], key = (i: number, j: number) => `${i},${j}`;
    for (let i = Math.ceil((-hx + 1) / S); i * S <= hx - 1; i++) for (let j = Math.ceil((-hz + 1) / S); j * S <= hz - 1; j++) {
      const x = i * S, z = j * S, here: number[] = []; let y = map.top;
      for (let n = 0; n < 40 && y > 0; n++) { const t = cast(map, [x, y, z], down, 60); if (t >= 60) break; if (t < 0.02) { y -= 0.6; continue; } const f = y - t; if (cast(map, [x, f + 0.05, z], up, 1.9) >= 1.85 && ![[0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42]].some(([a, b]) => cast(map, [x, f + 0.9, z], [Math.sign(a), 0, Math.sign(b)], 0.42) < 0.42)) { here.push(this.p.length); this.p.push([x, f, z]); this.to.push([]); } y = f - 0.4; }
      if (here.length) this.grid.set(key(i, j), here);
    }
    const free = (a: V3, b: V3, h: number) => { const d = dist(a, b); return cast(map, [a[0], a[1] + h, a[2]], [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], d) >= d - 0.02; };
    for (const [k, l] of this.grid) { const [i, j] = k.split(',').map(Number); for (const a of l) for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) if (di || dj) for (const b of this.grid.get(key(i + di, j + dj)) ?? []) {
      const A = this.p[a], B = this.p[b], dy = B[1] - A[1], n = Math.hypot(di, dj), near = n < 1.5; if (near && Math.abs(dy) < 1.15 && free(A, B, 0.62) && free(A, B, 1.4)) this.to[a].push([b, dist(A, B), false]);
      else if (dy < -0.9 && dy > -9 && n < 2.3 && free([A[0], A[1] + 0.4, A[2]], [B[0], A[1] + 0.4, B[2]], 0.6)) this.to[a].push([b, dist(A, B) * 0.9, false]);
      else if (dy > 0.9 && dy < 8.5 && n < 2.3 && cast(map, [A[0], A[1] + 1.7, A[2]], up, dy + 0.9) >= dy + 0.88 && free([A[0], B[1], A[2]], B, 0.8)) this.to[a].push([b, dist(A, B) * 1.5 + 4, true]);
    } }
  }
  near(p: V3): number { let best = -1, m = 1e9; const i = Math.round(p[0] / this.S), j = Math.round(p[2] / this.S); for (let r = 0; r < 4 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) for (const n of this.grid.get(`${i + a},${j + b}`) ?? []) { const q = this.p[n], d = Math.hypot(q[0] - p[0], q[2] - p[2]) + Math.abs(q[1] - p[1]) * 2.2; if (d < m) { m = d; best = n; } } return best; }
  around(p: V3, r: number): number[] { const l: number[] = [], i = Math.round(p[0] / this.S), j = Math.round(p[2] / this.S), k = Math.ceil(r / this.S); for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) for (const n of this.grid.get(`${i + a},${j + b}`) ?? []) if (dist(this.p[n], p) < r) l.push(n); return l; }
  path(a: number, b: number): [number, boolean][] | null {
    if (a < 0 || b < 0) return null; const g = new Map([[a, 0]]), from = new Map<number, [number, boolean]>(), heap: [number, number][] = [[0, a]], T = this.p[b], done = new Set<number>();
    const push = (x: [number, number]) => { let i = heap.push(x) - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, pop = () => { const top = heap[0], x = heap.pop()!; if (heap.length) { heap[0] = x; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    for (let n = 0; heap.length && n < 5000; n++) { const [, x] = pop(); if (x === b) { const out: [number, boolean][] = []; for (let c = b; c !== a; ) { const [q, jet] = from.get(c)!; out.push([c, jet]); c = q; } return out.reverse(); } if (done.has(x)) continue; done.add(x); for (const [y, c, jet] of this.to[x]) { const v = g.get(x)! + c; if (v < (g.get(y) ?? 1e9)) { g.set(y, v); from.set(y, [x, jet]); push([v + dist(this.p[y], T), y]); } } }
    return null;
  }
}

const NAMES = ['রহিম', 'করিম', 'মন্টু', 'ঝন্টু', 'পিন্টু', 'লাল্টু', 'বল্টু', 'নান্টু', 'মিন্টু', 'পল্টু'], gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.87;
interface Bot { f: Fighter; m: Mover; path: [number, boolean][]; at: number; yaw: number; pitch: number; gun: GunId; mag: number; next: number; reload: number; saw: number; first: number; last: V3 | null; look: number; plan: number; side: number; sideT: number; cover: number; jump: number; bomb: number; still: number; old: V3; burst: number; crouch: boolean; go: { x: number; z: number; jump: boolean; run: boolean } }
export interface Around { seen(from: V3, to: V3, low: boolean): boolean; shot(slot: number, gun: GunId, from: THREE.Vector3, dir: THREE.Vector3): void; toss(slot: number, kind: 'frag' | 'rocket', from: V3, v: V3): void }
export class Bots {
  list: Bot[] = []; level = 1; private nextIn = 0; private n = 0; private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(private ph: Physics, private nav: Nav, private battle: Battle, private world: Around, private began: number) { this.nextIn = began + 2500; }
  /** Every minute everything gets a little harder: more of them, better aim, stronger guns, smarter moves. */
  private want() { return Math.min(9, 2 + this.level); }
  private join(now: number) {
    const L = this.level, robot = L > 1 && Math.random() < Math.min(0.5, 0.12 + L * 0.07), pool: GunId[] = L < 2 ? ['pistol', 'smg', 'pistol'] : L < 3 ? ['smg', 'rifle', 'shotgun', 'pistol'] : L < 5 ? ['smg', 'rifle', 'rifle', 'shotgun', 'sniper'] : ['rifle', 'rifle', 'shotgun', 'sniper', 'smg', 'rocket'], gun = robot ? (L > 4 && Math.random() < 0.35 ? 'rocket' : 'rifle') : pool[Math.floor(Math.random() * pool.length)];
    const f = this.battle.spawn(robot ? `রোবট ${++this.n}` : NAMES[this.n++ % NAMES.length], robot, robot ? Math.min(420, 170 + L * 30) : Math.min(HP, 85 + L * 18), [gun, null], now);
    this.list.push({ f, m: new Mover(this.ph, f.p, robot ? 1.14 : 1), path: [], at: 0, yaw: 0, pitch: 0, gun, mag: GUNS[gun].mag, next: 0, reload: 0, saw: 0, first: 0, last: null, look: 0, plan: 0, side: 1, sideT: 0, cover: 0, jump: 0, bomb: now + 6000 + Math.random() * 6000, still: 0, old: [...f.p], burst: 0, crouch: false, go: { x: 0, z: 0, jump: false, run: false } });
  }
  lost(slot: number) { const i = this.list.findIndex(b => b.f.slot === slot); if (i >= 0) { this.list[i].m.free(); this.list.splice(i, 1); } }
  push(slot: number, v: V3) { this.list.find(b => b.f.slot === slot)?.m.push(v); }
  think(now: number, dt: number) {
    this.level = 1 + Math.floor((now - this.began) / 60_000); if (now >= this.nextIn && this.list.length < this.want()) { this.join(now); this.nextIn = now + Math.max(900, 3600 - this.level * 300); }
    const you = this.battle.all[0], L = this.level, react = Math.max(190, 1050 - L * 125), err = Math.max(0.75, 5.6 - L * 0.62), eye: V3 = [you.p[0], you.p[1] + (you.fl & F.crouch ? 0.9 : 1.45), you.p[2]];
    for (const b of this.list) {
      const { f, m } = b, my: V3 = [m.p[0], m.p[1] + 1.5, m.p[2]], g = GUNS[b.gun], d = dist(my, eye), there = you.st === 'live';
      if (now >= b.look) { b.look = now + 130 + Math.random() * 60; const see = there && d < Math.min(95, g.far * 1.15) && this.world.seen(my, eye, !!(you.fl & F.crouch)); if (see) { if (now - b.saw > 900) b.first = now; b.saw = now; b.last = [...you.p]; } }
      const sees = there && now - b.saw < 260;
      // ----- where to go -----
      if (b.cover < now && b.crouch) b.crouch = false;
      if (now >= b.plan) {
        b.plan = now + 900 + Math.random() * 900; const hurt = f.hp < f.full * 0.45, hide = L > 1 && !f.robot && sees && (hurt || b.reload > now) && b.cover < now - 5000; let goal = -1;
        if (hide) { let best = 1e9; for (const n of this.nav.around(m.p, 13)) { const q = this.nav.p[n], c = dist(q, m.p); if (c < best && c > 1.5 && cast(this.nav.map, eye, unit(eye, [q[0], q[1] + 0.9, q[2]]), 200) < dist(eye, [q[0], q[1] + 0.9, q[2]]) - 0.6) { best = c; goal = n; } } if (goal >= 0) b.cover = now + 2600 + Math.random() * 1400; }
        if (goal < 0 && b.cover < now) { const ideal = { pistol: 13, smg: 9, rifle: 19, shotgun: 5, sniper: 36, rocket: 17 }[b.gun]; if (!sees || d > ideal * 1.5) goal = this.nav.near(b.last && (sees || L > 1 || now - b.saw < 9000) ? b.last : you.p); }
        if (goal >= 0) { b.path = this.nav.path(this.nav.near(m.p), goal) ?? []; b.at = 0; } else if (b.cover < now) b.path = [];
        if (L > 2 && sees && Math.random() < 0.12 + L * 0.04) b.jump = now + 500 + Math.random() * 800;
      }
      const go = b.go; go.jump = now < b.jump; go.run = !sees; let gx = 0, gz = 0;
      while (b.at < b.path.length) { const [n, jet] = b.path[b.at], q = this.nav.p[n], dx = q[0] - m.p[0], dz = q[2] - m.p[2], l = Math.hypot(dx, dz); if (l < 0.75 && Math.abs(q[1] - m.p[1]) < 1.2) { b.at++; continue; } const high = q[1] + 0.35 > m.p[1]; if (jet && (q[1] - m.p[1] > 0.5 || !m.ground)) go.jump = high || m.v[1] < 0; const wait = jet && q[1] - m.p[1] > 0.4; gx = wait ? dx * 0.05 : dx / l; gz = wait ? dz * 0.05 : dz / l; break; }
      if (b.at >= b.path.length && b.cover > now) b.crouch = true;
      if (sees && b.cover < now && !b.path.slice(b.at, b.at + 2).some(([, j]) => j)) { if (now > b.sideT) { b.sideT = now + 500 + Math.random() * 1000; b.side = Math.random() < 0.5 ? -1 : Math.random() < 0.85 ? 1 : 0; } const ux = (you.p[0] - m.p[0]) / Math.max(d, 1), uz = (you.p[2] - m.p[2]) / Math.max(d, 1), s = b.side * Math.min(1, 0.4 + L * 0.12), k = b.path.length ? 0.5 : d < 5 ? -0.5 : 0; gx = (b.path.length ? gx * 0.6 : ux * k) + uz * s; gz = (b.path.length ? gz * 0.6 : uz * k) - ux * s; }
      const l = Math.hypot(gx, gz); go.x = l > 1 ? gx / l : gx; go.z = l > 1 ? gz / l : gz;
      if (dist(m.p, b.old) > 0.6) { b.old = [...m.p]; b.still = now; } else if (l > 0.3 && now - b.still > 1300) { b.still = now; b.plan = 0; b.jump = now + 700; b.side = -b.side; }
      // ----- where to look, when to fire -----
      const aim = sees ? eye : b.last && now - b.saw < 3500 ? [b.last[0], b.last[1] + 1.2, b.last[2]] as V3 : null, ty = aim ? Math.atan2(aim[0] - my[0], aim[2] - my[2]) : l > 0.1 ? Math.atan2(go.x, go.z) : b.yaw, tp = aim ? Math.atan2(aim[1] - my[1], Math.hypot(aim[0] - my[0], aim[2] - my[2])) : 0;
      const turn = 1 - Math.exp(-dt * (4 + L * 0.9)); b.yaw += Math.atan2(Math.sin(ty - b.yaw), Math.cos(ty - b.yaw)) * turn; b.pitch += (tp - b.pitch) * turn;
      if (b.reload && now >= b.reload) { b.reload = 0; b.mag = g.mag; }
      const lined = Math.abs(Math.atan2(Math.sin(ty - b.yaw), Math.cos(ty - b.yaw))) < 0.12;
      if (sees && lined && !b.reload && now >= b.next && now - b.first > react && you.safe < now) {
        const e = (err * (f.robot ? 0.85 : 1) * (1 + Math.min(1, Math.hypot(...m.v) / 9) * 0.6) + g.aim) * 0.0175, o = this.a.set(my[0], my[1] - 0.1, my[2]), dir = this.b.set(Math.sin(b.yaw + gauss() * e) * Math.cos(b.pitch), Math.sin(b.pitch + gauss() * e * 0.7), Math.cos(b.yaw + gauss() * e) * Math.cos(b.pitch)).normalize();
        if (b.gun === 'rocket') { if (d > 7) this.world.toss(f.slot, 'rocket', [o.x + dir.x * 0.6, o.y, o.z + dir.z * 0.6], [dir.x * 38, (Math.sin(b.pitch) - 0.03) * 38, dir.z * 38]); }
        else { this.world.shot(f.slot, b.gun, o, dir); let n = 0, head = 0; for (let i = 0; i < g.pellets; i++) { const q = i ? dir.clone().add(new THREE.Vector3(gauss(), gauss(), gauss()).multiplyScalar(0.045)).normalize() : dir, h = meets(o, q, you.p, !!(you.fl & F.crouch)); if (h && (this.ph.cast(o, q, h.t)?.t ?? 1e9) > h.t - 0.05) { n++; head += +h.head; } } if (n) { f.p = m.p; this.battle.tell(f.slot, ['h', b.gun, you.slot, head * 2 > n, n], now); } }
        b.burst++; const pause = g.auto && b.burst % (3 + Math.min(7, L)) === 0 ? 520 - Math.min(300, L * 40) + Math.random() * 300 : g.auto ? 0 : Math.max(60, 420 - L * 45) * Math.random(); b.next = now + 60_000 / g.rpm + pause; if (--b.mag <= 0) b.reload = now + g.reload * 1000 * 1.15;
      }
      if (L > 2 && now > b.bomb && b.last && now - b.saw < 5000 && now - b.saw > 700 && d > 8 && d < 26 && f.frag > 0) { b.bomb = now + 11_000 + Math.random() * 7000; const dx = b.last[0] - m.p[0], dz = b.last[2] - m.p[2], h = Math.hypot(dx, dz), t = Math.max(0.7, h / (THROW_SPEED * 0.78)); this.world.toss(f.slot, 'frag', [my[0], my[1], my[2]], [dx / t, Math.min(13, (b.last[1] - my[1]) / t + 10.5 * t), dz / t]); }
      f.yaw = b.yaw; f.pitch = b.pitch; f.fl = (m.low ? F.crouch : 0) | (m.jet ? F.jet : 0) | (m.ground ? 0 : F.air) | (sees ? F.aim : 0) | (b.reload ? F.reload : 0) | (f.robot ? F.robot : 0);
    }
  }
  step(dt: number) { for (const b of this.list) { b.m.step(dt, { x: b.go.x, z: b.go.z, jump: b.go.jump, crouch: b.crouch, sprint: b.go.run, aim: false, speed: b.f.robot ? 0.78 : Math.min(1, 0.78 + this.level * 0.05) }); b.f.p = b.m.p; } }
  free() { for (const b of this.list) b.m.free(); this.list = []; }
}
const unit = (a: V3, b: V3): V3 => { const d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d]; };
