/** What the three small grounds need besides the kit. The town (layout.ts) has its own copies: it must never change by accident, or old phones and new ones would see different walls. */
export * from './kit';
const hash = (x: number, z: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
export type Road = { p: [number, number][]; w: number; k: 'asphalt' | 'soling' | 'path' };
/** metres from the edge of the nearest road of that kind (below zero: on it) */
export function roadsOf(roads: Road[]) {
  const segs = roads.flatMap(r => r.p.slice(1).map((q, i) => ({ ax: r.p[i]![0], az: r.p[i]![1], bx: q[0], bz: q[1], w: r.w, k: r.k }))), segd = (s: (typeof segs)[number], x: number, z: number) => { const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); };
  return { roadAt: (x: number, z: number, k?: Road['k']) => { let m = 1e9; for (const s of segs) if (!k || s.k === k) m = Math.min(m, segd(s, x, z) - s.w / 2); return m; } };
}
