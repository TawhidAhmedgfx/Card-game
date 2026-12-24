import { Card, face, rankOf, suitOf } from './cards';

export interface Meld { cards: Card[]; type: 'pure' | 'run' | 'set' | 'wild' } // pure = a sequence (or three identical cards) without help from a joker
export interface Sorted { melds: Meld[]; dead: Card[]; ok: boolean; pure: boolean; runs: number }
export type Wild = (c: Card) => boolean;
export const cardPts = (c: Card) => (rankOf(c) >= 10 ? 10 : rankOf(c));
const bits = (x: number) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
/** Every way to pick one card from each list. */
const each = (lists: number[][]) => lists.reduce<number[][]>((a, l) => a.flatMap(x => l.map(y => [...x, y])), [[]]);

interface Way { mask: number; need: number; type: Meld['type'] }
/** Finds the best way to group a hand of up to 14 cards. three = groups of exactly three (Marriage). */
export function arrange(input: Card[], wild: Wild, three = false): Sorted {
  const cards = [...input].sort((a, b) => +wild(a) - +wild(b) || face(a) - face(b)), n = cards.length, W = cards.reduce((m, c, i) => (wild(c) ? m | (1 << i) : m), 0), jokers = bits(W);
  const ways: Way[][] = cards.map(() => []), seen = new Set<string>(), add = (idx: number[], need: number, type: Meld['type']) => { const mask = idx.reduce((m, i) => m | (1 << i), 0), k = `${mask}.${need}.${type}`; if (!seen.has(k)) { seen.add(k); for (const i of idx) ways[i].push({ mask, need, type }); } };
  const at = (s: number, r: number) => cards.flatMap((c, i) => (suitOf(c) === s && rankOf(c) === (r === 1 ? 14 : r) ? [i] : [])), plain = (l: number[]) => l.filter(i => !(W & (1 << i)));
  for (let s = 0; s < 4; s++) for (let lo = 1; lo <= 12; lo++) for (let len = 3; len <= (three ? 3 : 5) && lo + len - 1 <= 14; len++) {
    const slots = Array.from({ length: len }, (_, k) => at(s, lo + k));
    if (slots.every(l => l.length)) for (const x of each(slots)) add(x, 0, 'pure');
    const nat = slots.map(plain), have = nat.filter(l => l.length), miss = len - have.length;
    if (len <= 4 && miss > 0 && miss <= jokers && have.length >= 2) for (const x of each(have)) add(x, miss, 'run');
  }
  for (let r = 2; r <= 14; r++) {
    const by = [0, 1, 2, 3].map(s => at(s, r)), nat = by.map(plain);
    if (three) for (const l of by) if (l.length >= 3) add(l.slice(0, 3), 0, 'pure');
    for (let m = 1; m < 16; m++) { const pick = nat.filter((_, s) => m & (1 << s)), k = bits(m); if (pick.some(l => !l.length) || (three && k > 3)) continue; const need = Math.max(0, 3 - k); if (need <= jokers) for (const x of each(pick)) add(x, need, 'set'); }
  }
  type Best = { cost: number; way: Way | null; nextMask: number; pure: number; runs: number }; const memo = new Map<number, Best>();
  const solve = (mask: number, pure: number, runs: number): Best => {
    const key = mask * 6 + pure * 3 + runs, hit = memo.get(key); if (hit) return hit;
    const free = mask & ~W; let best: Best;
    if (!free) { const left = bits(mask), odd = three ? left % 3 : 0; best = { cost: odd * 4 + (three ? 0 : (pure ? 0 : 26) + (runs >= 2 ? 0 : 13)), way: null, nextMask: 0, pure, runs }; }
    else {
      const i = 31 - Math.clz32(free & -free), rest = mask & ~(1 << i), skip = solve(rest, pure, runs);
      best = { cost: skip.cost + cardPts(cards[i]) + 3, way: null, nextMask: rest, pure, runs };
      for (const w of ways[i]) {
        if ((w.mask & mask) !== w.mask) continue;
        let m = mask & ~w.mask, need = w.need; if (bits(m & W) < need) continue;
        while (need--) { const j = m & W; m &= ~(j & -j); }
        const p = pure || w.type === 'pure' ? 1 : 0, r = Math.min(2, runs + (w.type === 'set' ? 0 : 1)), c = solve(m, p, r).cost - 0.01;
        if (c < best.cost) best = { cost: c, way: w, nextMask: m, pure: p, runs: r };
      }
    }
    memo.set(key, best); return best;
  };
  const melds: Meld[] = [], dead: Card[] = []; let mask = (1 << n) - 1, pure = 0, runs = 0;
  while (mask & ~W) {
    const b = solve(mask, pure, runs), used = mask & ~b.nextMask, got = cards.filter((_, i) => used & (1 << i));
    if (b.way) melds.push({ cards: b.way.type === 'pure' || b.way.type === 'run' ? order(got, wild, b.way.type === 'pure') : got, type: b.way.type }); else dead.push(...got);
    mask = b.nextMask; pure = b.pure; runs = b.runs;
  }
  const spare = cards.filter((_, i) => mask & (1 << i)); // jokers that nothing needed
  if (three) while (spare.length >= 3) melds.push({ cards: spare.splice(0, 3), type: 'wild' });
  else if (spare.length && melds.some(m => m.type !== 'pure')) melds.find(m => m.type !== 'pure')!.cards.push(...spare.splice(0));
  else if (spare.length) melds.push({ cards: spare.splice(0), type: 'wild' });
  dead.push(...spare);
  return { melds: melds.sort((a, b) => 'pure run set wild'.indexOf(a.type) - 'pure run set wild'.indexOf(b.type)), dead: dead.sort((a, b) => suitOf(a) - suitOf(b) || rankOf(b) - rankOf(a)), pure: !!pure, runs, ok: !dead.length && (three || (!!pure && runs >= 2)) };
}
/** Low to high, ace low next to a two, jokers standing in the gaps. */
function order(cards: Card[], wild: Wild, pure: boolean): Card[] {
  const nat = cards.filter(c => pure || !wild(c)), jok = cards.filter(c => !nat.includes(c)), low = nat.some(c => rankOf(c) === 2 || rankOf(c) === 3) && nat.some(c => rankOf(c) === 14), r = (c: Card) => (low && rankOf(c) === 14 ? 1 : rankOf(c));
  nat.sort((a, b) => r(a) - r(b)); const out: Card[] = [];
  for (const c of nat) { while (out.length && jok.length && r(nat[nat.indexOf(c) - 1]) + 1 + (out.length - 1 - out.lastIndexOf(nat[nat.indexOf(c) - 1])) < r(c)) out.push(jok.shift()!); out.push(c); }
  return [...out, ...jok];
}
/** Marriage before the joker is known: up to `want` separate pure groups of three. */
export function pureThrees(hand: Card[], want = 3): Card[][] {
  const h = [...hand].sort((a, b) => face(a) - face(b)), all: Card[][] = [], at = (s: number, r: number) => h.filter(c => suitOf(c) === s && rankOf(c) === (r === 1 ? 14 : r));
  for (let s = 0; s < 4; s++) { for (let r = 2; r <= 14; r++) { const l = at(s, r); if (l.length >= 3) all.push(l.slice(0, 3)); } for (let lo = 1; lo <= 12; lo++) { const l = [at(s, lo), at(s, lo + 1), at(s, lo + 2)]; if (l.every(x => x.length)) all.push(...each(l)); } }
  let best: Card[][] = [];
  const go = (from: number, used: Set<Card>, got: Card[][]) => {
    if (got.length > best.length) best = [...got]; if (best.length >= want) return;
    for (let i = from; i < all.length && best.length < want; i++) if (!all[i].some(c => used.has(c))) { all[i].forEach(c => used.add(c)); got.push(all[i]); go(i + 1, used, got); got.pop(); all[i].forEach(c => used.delete(c)); }
  };
  go(0, new Set(), []); return best;
}
export const pureGroup = (g: Card[]) => pureThrees(g, 1).length === 1 && g.length === 3;
