import raw from './folk.json'; import { rng } from './loot';
/** The people of the town: nobody can hurt them, and they never give points. The same ones at the same places on every phone; how they run is worked out by each phone. Places come from tools/dz/town/folk.ts. */
export type Does = 'sell' | 'tea' | 'cook' | 'sweep' | 'talk' | 'sit' | 'walk'; export const DOES: Does[] = ['sell', 'tea', 'cook', 'sweep', 'talk', 'sit', 'walk'];
export type P3 = [number, number, number]; export type Soul = { id: number; k: Does; at: P3; yaw: number; /** where he hides, and the door he shuts behind him (-1: there is none) */ home: P3; door: number; /** who walks: the other end */ to: P3 | null; sex: 0 | 1; old: boolean; /** chooses clothes and voice */ n: number };
const F = raw as { who: number[][]; doors: number[] }; export const HOMES = new Set(F.doors);
/** how many of each in a match: 25 */ export const CAST: Record<Does, number> = { sell: 2, tea: 3, cook: 3, sweep: 5, talk: 6, sit: 2, walk: 4 };
export function souls(seed: number): Soul[] {
  const r = rng(seed ^ 0x51ab3d7), out: Soul[] = []; for (const [i, k] of DOES.entries()) {
    const l = F.who.filter(o => o[0] === i), two = k === 'talk' ? 2 : 1, n = l.length / two, ids = Array.from({ length: n }, (_, q) => q); for (let q = n - 1; q > 0; q--) { const j = Math.floor(r() * (q + 1)); [ids[q], ids[j]] = [ids[j]!, ids[q]!]; }
    const free = (q: number) => Array.from({ length: two }, (_, t) => l[q * two + t]!).every(o => out.every(p => Math.hypot(p.at[0] - o[1]! / 100, p.at[2] - o[3]! / 100) > 1.5)); let left = CAST[k] / two;
    for (const q of ids) { if (!left) break; if (!free(q)) continue; left--; const pair = r() < 0.5 ? 1 : 0; for (let t = 0; t < two; t++) { const o = l[q * two + t]!, v = (j: number) => o[j]! / 100, w = r(); out.push({ id: 0, k, at: [v(1), v(2), v(3)], yaw: v(4), home: [v(5), v(6), v(7)], door: o[8]!, to: o.length > 9 ? [v(9), v(10), v(11)] : null, sex: k === 'cook' ? 1 : k === 'sell' || k === 'tea' || k === 'sit' ? 0 : k === 'talk' ? pair as 0 | 1 : w < 0.5 ? 1 : 0, old: k === 'sit' || r() < 0.25, n: Math.floor(r() * 1e6) }); } }
  }
  // a weak phone shows only the first ones: everybody is mixed, but who talks stays together
  const pairs: Soul[][] = []; for (let i = 0; i < out.length; i++) { const s = out[i]!; if (s.k === 'talk') { pairs.push([s, out[++i]!]); } else pairs.push([s]); } for (let q = pairs.length - 1; q > 0; q--) { const j = Math.floor(r() * (q + 1)); [pairs[q], pairs[j]] = [pairs[j]!, pairs[q]!]; } return pairs.flat().map((s, id) => ({ ...s, id }));
}
