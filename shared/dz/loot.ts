import { AMMO, BOMBS, FITS, GUNS, isGun, LOOT, packOf, USES, type Kind, type Rules } from './config';
import type { World } from './world';
/** What lies where. Phone and server make the same list from the same number, so it never has to be sent. */
export type Thing = { id: number; k: Kind; n: number; x: number; y: number; z: number; fridge?: number; gun?: { ammo: number; fit: string[] } };
export const rng = (s: number) => { s >>>= 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const draw = (r: () => number, l: [Kind, number][]) => { let s = 0; for (const x of l) s += x[1]; let v = r() * s; for (const x of l) if ((v -= x[1]) <= 0) return x[0]; return l[0]![0]; };
export type Fridge = { x: number; y: number; z: number; yaw: number; c: string };
export const fridgesOf = (w: World): Fridge[] => w.head.spots.filter(s => s.k === 'fridge').map(s => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, c: s.n ?? 'w' }));
export function makeLoot(w: World, seed: number, rules: Pick<Rules, 'guns' | 'mission'>): Thing[] {
  const r = rng(seed ^ 0x5bd1e995), out: Thing[] = []; if (rules.mission === 'range') return out; const okGun = (k: Kind) => !isGun(k) || rules.guns === 'all' || (rules.guns === 'pistols' ? GUNS[k].k === 'pistol' || GUNS[k].k === 'melee' : rules.guns === 'snipers' ? GUNS[k].k === 'sniper' || GUNS[k].k === 'marksman' || GUNS[k].k === 'melee' : GUNS[k].k === 'melee');
  const usable = rules.guns === 'melee' ? (k: Kind) => !(k in AMMO) && !(k in FITS) : () => true, put = (k: Kind, x: number, y: number, z: number, n = 1, fridge?: number) => { const t: Thing = { id: out.length, k, n, x, y, z }; if (fridge !== undefined) t.fridge = fridge; if (isGun(k)) { const f: string[] = []; if (GUNS[k].fits && r() < 0.14) f.push(GUNS[k].fits![Math.floor(r() * GUNS[k].fits!.length)]!); t.gun = { ammo: Math.round(GUNS[k].mag * (0.4 + r() * 0.6)), fit: f }; } out.push(t); };
  let fr = 0; for (const s of w.head.spots) {
    if (s.k === 'fridge') { const n = 1 + Math.floor(r() * 3), c = Math.cos(s.yaw), q = Math.sin(s.yaw); for (let i = 0; i < n; i++) put(draw(r, LOOT.fridge), s.x - q * 0.22 + c * (r() - 0.5) * 0.3, s.y + [0.53, 0.93, 0.06][i]!, s.z - c * 0.22 - q * (r() - 0.5) * 0.3, 1, fr); fr++; continue; }
    const l = s.k === 'loot' || s.k === 'deep' || s.k === 'roof' || s.k === 'food' ? LOOT[s.k] : null; if (!l) continue; const p = s.k === 'loot' ? 0.66 : s.k === 'deep' ? 1 : s.k === 'roof' ? 0.4 : 0.55; if (r() > p) { r(); continue; }
    const n = s.k === 'deep' ? 4 : 1; for (let i = 0; i < n; i++) { const k = draw(r, l); if (!okGun(k) || !usable(k)) continue; const a = r() * 6.283, d = n > 1 ? 0.7 : 0, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; put(k, x, s.y, z, packOf(k)); if (isGun(k) && GUNS[k].ammo) { put(GUNS[k].ammo!, x + Math.cos(a) * 0.45, s.y, z + Math.sin(a) * 0.45, packOf(GUNS[k].ammo!)); if (r() < 0.6) put(GUNS[k].ammo!, x - Math.sin(a) * 0.45, s.y, z + Math.cos(a) * 0.45, packOf(GUNS[k].ammo!)); } }
  } return out;
}
export const kindGroup = (k: string) => isGun(k) ? 'gun' : k in AMMO ? 'ammo' : k in BOMBS ? 'bomb' : k in USES ? 'use' : k in FITS ? 'fit' : /^vest|^helm|^bag/.test(k) ? 'wear' : 'other';
