import { BOMBS, type BombId } from './config'; import { BARS, newHit, WATER, type World } from './world';
/** The way of a thrown bomb: the same steps on every phone and on the server, so all see it lie in the same place. */
const H = newHit(); export const G = 17, DT = 1 / 60;
export type Path = { at: number[]; ms: number; pts: number[]; hits: number[] };  // pts: x,y,z every 1/30 s; hits: times of a bounce
export function fly(w: World, k: BombId, o: number[], v: number[], fuse: number): Path {
  let x = o[0]!, y = o[1]!, z = o[2]!, vx = v[0]!, vy = v[1]!, vz = v[2]!, t = 0; const B = BOMBS[k], pts = [x, y, z], hits: number[] = [], r = 0.06; let still = false;
  for (let i = 1; t < fuse; i++) {
    t += DT * 1000; if (!still) { vy -= G * DT; let dx = vx * DT, dy = vy * DT, dz = vz * DT; for (let b = 0; b < 2; b++) { const l = Math.hypot(dx, dy, dz); if (l < 1e-6) break; if (!w.ray(x, y, z, dx / l, dy / l, dz / l, l + r, BARS, H)) { x += dx; y += dy; z += dz; break; } if (B.hit) { x = H.x + H.nx * 0.08; y = H.y + H.ny * 0.08; z = H.z + H.nz * 0.08; pts.push(x, y, z); return { at: [x, y, z], ms: t, pts, hits: [t] }; } const k2 = Math.max(0, H.t - r) / l; x += dx * k2; y += dy * k2; z += dz * k2; const n = vx * H.nx + vy * H.ny + vz * H.nz; if (Math.abs(n) > 1.2) hits.push(t); const e = H.m === 3 || H.m === 5 ? 0.24 : 0.42, f = H.ny > 0.6 ? 0.78 : 0.86; vx = (vx - n * H.nx) * f - e * n * H.nx; vy = (vy - n * H.ny) * f - e * n * H.ny; vz = (vz - n * H.nz) * f - e * n * H.nz; dx = vx * DT * (1 - k2); dy = vy * DT * (1 - k2); dz = vz * DT * (1 - k2); if (H.ny > 0.7 && Math.hypot(vx, vy, vz) < 0.5) { still = true; break; } } if (y < WATER) { vx *= 0.9; vz *= 0.9; vy = Math.max(vy, -1.4); } const g = w.land(x, z); if (y < g) { y = g + 0.03; vy = Math.abs(vy) * 0.2; } }
    if (i % 2 === 0) pts.push(x, y, z);
  } return { at: [x, y, z], ms: fuse, pts, hits };
}
