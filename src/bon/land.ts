// The jungle itself: soil, river, and where every tree, stone and bush stands. All of it comes out of one seed, so every phone has the same jungle and nothing of it has to be sent or kept.
export const SIZE = 640, HALF = SIZE / 2, N = 513, STEP = SIZE / (N - 1), CHUNK = 16, EDGE = 286;
/** the forest post where the hunt begins, the crate with the shop stands there */
export const CAMP = { x: 0, z: 0, r: 15 };
export type Kind = 'big' | 'mid' | 'slim' | 'palm' | 'gol' | 'bush' | 'bush2' | 'fern1' | 'fern2' | 'broad' | 'flower' | 'rock1' | 'rock2' | 'rock3' | 'log1' | 'log2' | 'stick' | 'root';
export interface Thing { k: Kind; x: number; y: number; z: number; /** size */ s: number; /** turn */ a: number; /** radius nobody walks through, 0: soft */ r: number; /** how high it stops a bullet */ top: number }
const SOLID: Partial<Record<Kind, [r: number, top: number]>> = { big: [0.62, 12], mid: [0.34, 9], slim: [0.2, 9], palm: [0.24, 8], rock1: [0.5, 0.45], rock2: [0.8, 1.1], rock3: [0.95, 0.65], log1: [0.3, 0.28], log2: [0.6, 0.7] };
/** a number from 0 to 1 that always belongs to the same place */
export const hash = (x: number, y: number, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a: number, b: number, v: number) => smooth(clamp((v - a) / (b - a)));
export const noise = (x: number, y: number, s = 0) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x: number, y: number, s: number) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15;
/** the middle of the river and of the creek that leaves it */
export const riverX = (z: number) => 64 + 32 * Math.sin(z * 0.0135 + 0.4) + 11 * Math.sin(z * 0.034), creekZ = (x: number) => -84 + 20 * Math.sin(x * 0.019) + 6 * Math.sin(x * 0.05);
const trail = (x: number, z: number) => Math.min(Math.abs(z - 18 * Math.sin(x * 0.02)), Math.abs(x + 14 * Math.sin(z * 0.023)));

export class Land {
  height = new Float32Array(N * N);
  /** red: trail and clearing, green: shade of the trees, blue: wet, alpha: patches */ mask = new Uint8Array(N * N * 4);
  private chunks = new Map<number, Thing[]>();
  constructor(public seed = 7) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * STEP - HALF, z = j * STEP - HALF; this.height[j * N + i] = this.make(x, z); }
    const shade = new Float32Array(N * N), M = Math.ceil(SIZE / CHUNK / 2);
    for (let cz = -M; cz < M; cz++) for (let cx = -M; cx < M; cx++) for (const t of this.chunk(cx, cz)) {
      const R = t.k === 'big' ? 6.2 : t.k === 'mid' ? 4.2 : t.k === 'slim' ? 2.6 : t.k === 'palm' ? 2.8 : t.k === 'gol' ? 2.2 : 0; if (!R) continue;
      const rr = R * t.s / STEP, ci = (t.x + HALF) / STEP, cj = (t.z + HALF) / STEP;
      for (let j = Math.max(0, Math.ceil(cj - rr)); j <= Math.min(N - 1, cj + rr); j++) for (let i = Math.max(0, Math.ceil(ci - rr)); i <= Math.min(N - 1, ci + rr); i++) { const d = Math.hypot(i - ci, j - cj) / rr; if (d < 1) shade[j * N + i] = Math.min(1, shade[j * N + i]! + (1 - d * d) * 0.72); }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4, x = i * STEP - HALF, z = j * STEP - HALF, h = this.height[j * N + i]!; this.mask[o] = this.open(x, z) * 255; this.mask[o + 1] = shade[j * N + i]! * 255; this.mask[o + 2] = (1 - step(0.15, 1.5, h)) * 255; this.mask[o + 3] = fbm(x * 0.05, z * 0.05, this.seed + 40) * 255; }
  }
  /** 1 on the trail and in the clearing of the post */
  open(x: number, z: number) { return Math.max(1 - step(1.1, 2.6, trail(x, z)) , 1 - step(CAMP.r - 4, CAMP.r + 1, Math.hypot(x - CAMP.x, z - CAMP.z))); }
  private make(x: number, z: number) {
    const s = this.seed, hills = fbm(x * 0.011, z * 0.011, s) * 7.5 - 1.2 + fbm(x * 0.06, z * 0.06, s + 9) * 0.9;
    const camp = step(CAMP.r + 20, CAMP.r - 2, Math.hypot(x, z)); let h = Math.max(0.9, hills); h += (2.1 - h) * camp;
    const wide = 10 + 3 * noise(z * 0.03, 3, s), d = Math.abs(x - riverX(z)) - wide, c = x < riverX(z) ? Math.abs(z - creekZ(x)) - 3.4 : 99;
    const bank = (q: number, deep: number, shelf: number) => q < 0 ? -deep * smooth(clamp(-q / 6)) - 0.15 : q < shelf ? -0.15 + 0.9 * (q / shelf) : 99;
    const low = Math.min(bank(d, 2.6, 9), bank(c, 1.5, 5)); if (low < 99) return low; const q = Math.min(d - 9, c - 5); return 0.75 + (h - 0.75) * step(0, 16, q);
  }
  /** height of the soil */
  at(x: number, z: number) { const u = clamp((x + HALF) / STEP, 0, N - 1.001), v = clamp((z + HALF) / STEP, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.height, k = j * N + i; return (H[k]! * (1 - a) + H[k + 1]! * a) * (1 - b) + (H[k + N]! * (1 - a) + H[k + N + 1]! * a) * b; }
  slope(x: number, z: number) { return Math.hypot(this.at(x + 0.8, z) - this.at(x - 0.8, z), this.at(x, z + 0.8) - this.at(x, z - 0.8)) / 1.6; }
  /** everything that stands in one square of 16 m. Made when it is needed first */
  chunk(cx: number, cz: number): Thing[] {
    const key = (cx + 512) * 1024 + cz + 512, old = this.chunks.get(key); if (old) return old; const l: Thing[] = [], s = this.seed * 31;
    const add = (k: Kind, x: number, z: number, size: number, seed: number, sink = 0) => { const q = SOLID[k]; l.push({ k, x, y: this.at(x, z) - sink, z, s: size, a: seed * 6.283, r: (q?.[0] ?? 0) * size, top: (q?.[1] ?? 0) * size }); };
    const cells = (n: number, salt: number, f: (x: number, z: number, r: (i: number) => number) => void) => { const w = CHUNK / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const gx = cx * n + i, gz = cz * n + j, r = (q: number) => hash(gx, gz, s + salt + q); f((gx + 0.12 + r(1) * 0.76) * w, (gz + 0.12 + r(2) * 0.76) * w, r); } };
    // trees: thick in some parts, open in others
    cells(3, 100, (x, z, r) => {
      if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4) return; const h = this.at(x, z), o = this.open(x, z), thick = noise(x * 0.022, z * 0.022, s + 5), rim = step(EDGE - 14, EDGE + 4, Math.max(Math.abs(x), Math.abs(z)));
      if (h < 0.12 || o > 0.05 || r(3) > 0.34 + thick * 0.6 + rim) return;
      if (h < 0.85) return add('gol', x, z, 0.8 + r(5) * 0.5, r(6)); const t = r(4);
      if (h < 1.5 && t < 0.5) return add(t < 0.3 ? 'slim' : 'palm', x, z, 0.85 + r(5) * 0.4, r(6));
      if (t < 0.2) add('big', x, z, 0.85 + r(5) * 0.45, r(6), 0.25); else if (t < 0.58) add('mid', x, z, 0.8 + r(5) * 0.5, r(6), 0.15); else if (t < 0.86) add('slim', x, z, 0.8 + r(5) * 0.5, r(6), 0.1); else add('palm', x, z, 0.8 + r(5) * 0.45, r(6), 0.1);
    });
    // what grows below them
    cells(8, 200, (x, z, r) => {
      if (Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2) return; const h = this.at(x, z), o = this.open(x, z); if (h < 0.1 || o > 0.35) return; const t = r(3), thick = noise(x * 0.05, z * 0.05, s + 77);
      if (h < 0.7) { if (t < 0.4) add('root', x, z, 0.7 + r(5) * 0.7, r(6)); return; }
      if (t > 0.42 + thick * 0.6) return; const q = r(4);
      add(q < 0.19 ? 'bush' : q < 0.33 ? 'bush2' : q < 0.58 ? 'fern1' : q < 0.75 ? 'fern2' : q < 0.95 ? 'broad' : 'flower', x, z, (q < 0.33 ? 0.8 : 0.75) + r(5) * r(7) * (q < 0.33 ? 1.3 : 0.8), r(6), 0.03);
    });
    cells(1, 300, (x, z, r) => { if (this.at(x, z) < 0.3 || this.open(x, z) > 0.02) return; const t = r(3); if (t < 0.3) add((['rock1', 'rock2', 'rock3'] as const)[Math.floor(r(4) * 3)]!, x, z, 0.7 + r(5) * 0.8, r(6), 0.12); else if (t < 0.46) add(r(4) < 0.5 ? 'log1' : 'log2', x, z, 1 + r(5) * 0.5, r(6), 0.05); else if (t < 0.66) add('stick', x, z, 1 + r(5), r(6)); });
    this.chunks.set(key, l); return l;
  }
  /** all things in the squares around a place */
  around(x: number, z: number, d: number, f: (t: Thing) => void) { const a = Math.floor((x - d) / CHUNK), b = Math.floor((x + d) / CHUNK), c = Math.floor((z - d) / CHUNK), e = Math.floor((z + d) / CHUNK); for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) for (const t of this.chunk(i, j)) f(t); }
  /** pushes a round body out of trees and stones; feet: how high it stands, so one can step over a low log */
  push(p: { x: number; z: number }, r: number, feet: number) { this.around(p.x, p.z, r + 1.6, t => { if (!t.r || feet > t.y + t.top - 0.05) return; const dx = p.x - t.x, dz = p.z - t.z, m = r + t.r, d2 = dx * dx + dz * dz; if (d2 >= m * m) return; const d = Math.sqrt(d2) || 0.01; p.x = t.x + dx / d * m; p.z = t.z + dz / d * m; }); }
  /** how far a bullet flies before soil, wood or stone stops it. out: what it met */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, most: number): { d: number; what: '' | 'soil' | 'wood' | 'stone' | 'water' } {
    let best = most, what: '' | 'soil' | 'wood' | 'stone' | 'water' = ''; const flat = Math.hypot(dx, dz);
    for (let d = 0, last = 0; d < most; last = d, d += d < 30 ? 0.5 : 1.5) { const y = oy + dy * d, g = this.at(ox + dx * d, oz + dz * d); if (y < g) { let a = last, b = d; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (oy + dy * m < this.at(ox + dx * m, oz + dz * m)) b = m; else a = m; } best = a; what = 'soil'; break; } if (y < 0 && g < 0) { best = Math.max(0, dy < 0 ? -oy / dy : d); what = 'water'; break; } if (y > 30 && dy > 0) break; }
    if (flat > 1e-4) { const seen = new Set<Thing>(), ux = dx / flat, uz = dz / flat; for (let d = 0; d <= best * flat + CHUNK / 2; d += CHUNK / 2) this.around(ox + ux * d, oz + uz * d, 1, t => { if (!t.r || seen.has(t)) return; seen.add(t); const px = t.x - ox, pz = t.z - oz, along = px * ux + pz * uz, side2 = px * px + pz * pz - along * along, r = t.r * 0.86; if (along <= 0 || side2 > r * r) return; const q = (along - Math.sqrt(r * r - side2)) / flat; if (q > 0 && q < best && oy + dy * q < t.y + t.top && oy + dy * q > t.y - 0.5) { best = q; what = t.k.startsWith('rock') ? 'stone' : 'wood'; } }); }
    return { d: best, what };
  }
  /** a free dry place about so far away */
  free(x: number, z: number, near: number, far: number, rnd: () => number, water = false) {
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, d = near + (far - near) * rnd(), p = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > EDGE - 8) continue; const h = this.at(p.x, p.z); if (water ? h > 0.1 || h < -1.6 : h < 0.75) continue; const q = { ...p }; this.push(q, 0.9, h); if (Math.hypot(q.x - p.x, q.z - p.z) < 0.01) return p; }
    return water ? null : { x: x + near, z };
  }
}
