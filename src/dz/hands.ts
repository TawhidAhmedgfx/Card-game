import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GunId } from '../../shared/dz/config'; import { B, REST, type Pose } from './motion';
/** How hands hold things. A hand has a direction of its fingers (f) and a side where the palm is (n). Every weapon says, in its own space, where the middle of each palm touches it and how the hand lies there. */
export type Spot3 = [number, number, number]; export type Hold = { /** where the palm touches */ c: Spot3; f: Spot3; n: Spot3; /** how far index, middle, ring and little finger bend at their three joints, then the thumb */ bend: Bend };
export type Bend = readonly (readonly [number, number, number])[];
const v = (p: Spot3) => new Vector3(...p);
/** the turn of a hand with its fingers along f and its palm towards n */
export const lay = (f: Vector3, n: Vector3) => { const z = f.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(), x = y.clone().cross(z); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); };
const FIST: Bend = [[1.15, 1.35, 0.7], [1.2, 1.35, 0.7], [1.2, 1.3, 0.7], [1.2, 1.2, 0.6], [0.55, 0.5, 0.6]];
/** round a pistol grip, the index finger on the trigger */
const TRIGGER: Bend = [[0.42, 0.72, 0.45], [1.12, 1.18, 0.62], [1.16, 1.18, 0.62], [1.2, 1.12, 0.55], [0.5, 0.35, 0.45]];
/** under a fore-end: the fingers go up on the far side, the thumb on the near side */
const CRADLE: Bend = [[0.62, 0.88, 0.5], [0.66, 0.92, 0.5], [0.7, 0.92, 0.5], [0.74, 0.88, 0.45], [0.28, 0.2, 0.25]];
export const OPEN: Bend = [[0.3, 0.4, 0.25], [0.35, 0.45, 0.25], [0.38, 0.45, 0.25], [0.4, 0.45, 0.25], [0.15, 0.15, 0.2]];
const grip = (z: number, half = 0.015, y = -0.02): Hold => ({ c: [-half + 0.001, y, z], f: [0.2, -0.33, 0.92], n: [0.95, 0.05, -0.2], bend: TRIGGER });
const under = (y: number, z: number): Hold => ({ c: [0.006, y, z], f: [-0.62, 0.08, 0.78], n: [-0.14, 0.98, -0.1], bend: CRADLE });
/** round the right hand, from the other side */
const beside: Hold = { c: [0.028, -0.034, -0.002], f: [-0.22, -0.3, 0.93], n: [-0.95, 0.05, -0.2], bend: [[0.75, 0.95, 0.5], [0.85, 0.95, 0.5], [0.9, 0.95, 0.5], [0.95, 0.9, 0.5], [0.35, 0.2, 0.2]] };
/** r: right hand. l: left hand, back to `near` along the barrel when an arm is too short. butt: the middle of the plate that lies on the shoulder. */
export type Holds = { r: Hold; l: Hold; near: number; butt: [y: number, z: number] };
export const HOLDS: Partial<Record<GunId, Holds>> = {
  ak: { r: grip(-0.021), l: under(0.027, 0.285), near: 0.225, butt: [0.006, -0.325] },
  m4: { r: grip(-0.02), l: under(0.054, 0.26), near: 0.19, butt: [0.031, -0.298] },
  mp: { r: grip(-0.018, 0.016), l: under(0.036, 0.185), near: 0.15, butt: [0.038, -0.262] },
  uz: { r: grip(-0.008, 0.017), l: under(0.011, 0.13), near: 0.115, butt: [0.028, -0.25] },
  shot: { r: { c: [-0.013, 0.012, -0.06], f: [0.2, -0.52, 0.83], n: [0.9, 0.2, -0.05], bend: TRIGGER }, l: under(0.03, 0.33), near: 0.26, butt: [-0.006, -0.368] },
  dmr: { r: grip(-0.021), l: under(0.038, 0.29), near: 0.21, butt: [0.02, -0.367] },
  sniper: { r: grip(-0.023, 0.017), l: under(0.032, 0.27), near: 0.19, butt: [0.014, -0.38] },
  lmg: { r: grip(-0.02), l: under(0.033, 0.29), near: 0.2, butt: [0.014, -0.342] },
  p9: { r: grip(-0.026), l: beside, near: 0, butt: [0, 0] }, p45: { r: grip(-0.026, 0.018), l: beside, near: 0, butt: [0, 0] },
};
/** the left hand at a magazine (from the side), on top at the bolt, and at an upright handle below the barrel */
export const AT_MAG: Hold = { c: [0.013, 0, 0], f: [-0.3, 0.32, 0.9], n: [-0.93, 0.05, -0.25], bend: [[0.9, 0.95, 0.5], [0.95, 0.95, 0.5], [1, 0.95, 0.5], [1, 0.9, 0.5], [0.5, 0.3, 0.3]] };
export const AT_BOLT: Hold = { c: [0, 0.012, 0], f: [-0.8, -0.1, 0.55], n: [-0.25, -0.95, -0.05], bend: [[0.8, 1.0, 0.5], [0.9, 1.05, 0.5], [0.95, 1.05, 0.5], [1, 1, 0.5], [0.3, 0.3, 0.3]] };
export const AT_POST: Hold = { c: [0.013, -0.045, 0], f: [-0.35, -0.12, 0.92], n: [-0.93, 0, -0.3], bend: FIST };
/** a handle in the fist: the blade comes out where the thumb is */
export const HAFT = { bend: FIST };
export const PALM = 0.078, THICK = 0.017;
type Side = { q: Quaternion; f: Vector3; n: Vector3; a: Vector3; ax: Vector3[]; first: number }; const sides = new Map<string, Side>();
/** the hand of the resting body */
export function side(sex: 0 | 1, right: boolean): Side {
  const key = `${sex}${right}`, old = sides.get(key); if (old) return old; const R = REST[sex]!, at = (i: number) => new Vector3(R[i * 3], R[i * 3 + 1], R[i * 3 + 2]), w = right ? B.handR : B.handL, th = w + 1, f = at(w + 7).sub(at(w)).normalize(), a = at(w + 4).sub(at(w + 13)).normalize(), n = a.clone().cross(f).multiplyScalar(right ? 1 : -1).normalize();  // index to little finger, across the fingers: towards the palm
  const ax: Vector3[] = []; for (const s of [w + 4, w + 7, w + 10, w + 13, th]) ax.push(at(s + 1).sub(at(s)).cross(n).normalize()); const o = { q: lay(f, n).invert(), f, n, a, ax, first: th }; sides.set(key, o); return o;
}
const q = new Quaternion();
/** bends the fingers; the body has to be solved from the hand on afterwards */
export function bend(p: Pose, sex: 0 | 1, right: boolean, b: Bend, w: number) {
  const s = side(sex, right); for (let i = 0; i < 5; i++) { const from = i === 4 ? s.first : s.first + 3 + i * 3; for (let k = 0; k < 3; k++) { q.setFromAxisAngle(s.ax[i]!, b[i]![k]!); const m = (from + k) * 4, o = p.q, d = o[m]! * q.x + o[m + 1]! * q.y + o[m + 2]! * q.z + o[m + 3]! * q.w < 0 ? -w : w, r = 1 - w, x = o[m]! * r + q.x * d, y = o[m + 1]! * r + q.y * d, z = o[m + 2]! * r + q.z * d, e = o[m + 3]! * r + q.w * d, l = 1 / (Math.hypot(x, y, z, e) || 1); o[m] = x * l; o[m + 1] = y * l; o[m + 2] = z * l; o[m + 3] = e * l; } }
}
/** where the wrist has to be so that the palm touches a place, and how the hand lies; both in the space of the weapon */
export function wrist(h: Hold, at: Spot3 | null, p: Vector3, o: Quaternion) { const l = lay(v(h.f), v(h.n)); o.copy(l); p.set(0, 0, 1).applyQuaternion(l).multiplyScalar(-PALM); p.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(l), -THICK); const c = at ?? h.c; p.x += c[0]; p.y += c[1]; p.z += c[2]; }
