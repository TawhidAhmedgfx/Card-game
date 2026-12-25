import { duelled, type Mode, RIDES, type Rules } from './config'; import { rng } from './loot'; import { WATER, type World } from './world';
/** Motorbikes and CNGs. The one in front drives and says where it is; whoever sits behind goes along. */
export type CarK = 'bike' | 'cng'; export type Car = { id: number; k: CarK; x: number; y: number; z: number; yaw: number; who: number[] /* slot on each seat, -1 empty */; hp: number; /** when it blows up, ms of the referee's clock; 0: it does not burn */ burn: number; dead: boolean; by: number };
/** seats: right, up, forward of the hips' ground point. max: metres a second */
export const CARS: Record<CarK, { on: { bn: string; en: string }; seats: [number, number, number][]; max: number; back: number; acc: number; turn: number; r: number; dist: number; wheel: number }> = {
  bike: { on: { bn: 'মোটরসাইকেলে ওঠো', en: 'Ride the motorbike' }, seats: [[0, 0.3, -0.12], [0, 0.38, -0.55]], max: 18, back: 3, acc: 7.5, turn: 1.75, r: 0.48, dist: 4.4, wheel: 0.3 },
  cng: { on: { bn: 'সিএনজিতে ওঠো', en: 'Get into the CNG' }, seats: [[0, 0.16, 0.3], [-0.27, 0.2, -0.55], [0.27, 0.2, -0.55]], max: 12, back: 3, acc: 4.2, turn: 1.35, r: 0.72, dist: 5.6, wheel: 0.24 } };
/** beside the roads, somewhere else in every match */
export function carSpots(w: World, seed: number, R: Pick<Rules, 'mission'> & { mode?: Mode }): Car[] {
  if (R.mission === 'range' || duelled(R)) return []; const r = rng(seed ^ 0x3c6ef35f), roads = w.head.roads.filter(q => q.k !== 'path'), out: Car[] = [], want: CarK[] = ['bike', 'cng', 'bike', 'bike', 'cng', 'bike', 'cng', 'bike', 'bike', 'cng'];
  for (let e = 0; e < 900 && out.length < want.length; e++) { const q = roads[Math.floor(r() * roads.length)]!, i = Math.floor(r() * (q.p.length - 1)), [ax, az] = q.p[i]!, [bx, bz] = q.p[i + 1]!, l = Math.hypot(bx - ax, bz - az); if (l < 6) continue; const t = 0.1 + r() * 0.8, side = r() < 0.5 ? 1 : -1, dx = (bx - ax) / l, dz = (bz - az) / l, off = Math.max(0.6, q.w / 2 - 0.9), x = ax + dx * l * t - dz * side * off, z = az + dz * l * t + dx * side * off, y = w.land(x, z);
    if (Math.abs(x) > 470 || z > 372 || z < -470 || y < WATER + 0.7 || !w.fits(x, y + 0.1, z, 1, 1.7) || out.some(c => Math.hypot(c.x - x, c.z - z) < 85)) continue; const f = w.floor(x, y + 0.5, z, 0.3, 0.6).y; out.push({ id: out.length, k: want[out.length]!, x: Math.round(x * 100) / 100, y: Math.round(f * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.atan2(dx * -side, dz * -side), who: CARS[want[out.length]!].seats.map(() => -1), hp: RIDES.hp[want[out.length]!], burn: 0, dead: false, by: -1 }); }
  return out;
}
