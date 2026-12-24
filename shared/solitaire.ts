import { Card, L, Lang2, Rng, cardName, deck, rankOf, shuffle, suitOf } from './cards';

// Klondike, one card at a time, on the phone only. Every deal handed out has been solved once by the hint below, so it can be won.
export interface Pile { down: Card[]; up: Card[] }
export interface SLState { stock: Card[]; waste: Card[]; done: number[]; piles: Pile[]; moves: number } // done[suit] = how many cards are home
export type Spot = { at: 'waste' } | { at: 'pile'; i: number; n: number } | { at: 'done'; suit: number }; // n = how many cards from the end
export type SLMove = { t: 'draw' } | { t: 'move'; from: Spot; to: { at: 'pile'; i: number } | { at: 'done' } };

const low = (c: Card) => (rankOf(c) === 14 ? 1 : rankOf(c)), red = (c: Card) => suitOf(c) % 2 === 1, last = <T,>(a: T[]) => a[a.length - 1];
export const slWon = (s: SLState) => s.done.every(n => n === 13);
function fresh(rng: Rng): SLState { const d = shuffle(deck(), rng), piles = Array.from({ length: 7 }, (_, i) => ({ down: d.splice(0, i), up: d.splice(0, 1) })); return { stock: d, waste: [], done: [0, 0, 0, 0], piles, moves: 0 }; }
export function slDeal(rng: Rng): SLState {
  let s = fresh(rng);
  for (let k = 0; k < 300; k++) { const t = structuredClone(s); for (let i = 0; i < 260 && !slWon(t); i++) { const h = slHint(t); if (!h || !slDo(t, h)) break; } if (slWon(t)) return s; s = fresh(rng); }
  return s;
}
export const slCards = (s: SLState, f: Spot): Card[] => (f.at === 'waste' ? s.waste.slice(-1) : f.at === 'pile' ? s.piles[f.i].up.slice(-f.n) : s.done[f.suit] ? [f.suit * 13 + (s.done[f.suit] === 1 ? 12 : s.done[f.suit] - 2)] : []);
export function slCan(s: SLState, m: SLMove): boolean {
  if (m.t === 'draw') return s.stock.length + s.waste.length > 0;
  const c = slCards(s, m.from); if (!c.length || (m.from.at === 'pile' && m.from.n > s.piles[m.from.i].up.length)) return false;
  if (m.to.at === 'done') return c.length === 1 && m.from.at !== 'done' && low(c[0]) === s.done[suitOf(c[0])] + 1;
  const p = s.piles[m.to.i]; if (m.from.at === 'pile' && m.from.i === m.to.i) return false;
  return p.up.length ? red(last(p.up)) !== red(c[0]) && low(last(p.up)) === low(c[0]) + 1 : !p.down.length && low(c[0]) === 13;
}
export function slDo(s: SLState, m: SLMove): boolean {
  if (!slCan(s, m)) return false; s.moves++;
  if (m.t === 'draw') { if (s.stock.length) s.waste.push(s.stock.pop()!); else { s.stock = s.waste.reverse(); s.waste = []; } return true; }
  const c = slCards(s, m.from);
  if (m.from.at === 'waste') s.waste.pop(); else if (m.from.at === 'done') s.done[m.from.suit]--; else { const p = s.piles[m.from.i]; p.up.splice(-m.from.n); if (!p.up.length && p.down.length) p.up.push(p.down.pop()!); }
  if (m.to.at === 'done') s.done[suitOf(c[0])]++; else s.piles[m.to.i].up.push(...c);
  return true;
}
/** The best simple move, or null when nothing helps any more. */
export function slHint(s: SLState): SLMove | null {
  const safe = (c: Card) => low(c) <= 2 || low(c) <= Math.min(...[0, 1, 2, 3].filter(x => x % 2 !== suitOf(c) % 2).map(x => s.done[x])) + 2, home = (m: SLMove) => slCan(s, m) && m;
  const ends: Spot[] = [...s.piles.map((p, i) => ({ at: 'pile' as const, i, n: 1, on: p.up.length })).filter(x => x.on).map(({ on: _, ...x }) => x), { at: 'waste' }];
  for (const from of ends) { const m = home({ t: 'move', from, to: { at: 'done' } }); if (m && safe(slCards(s, from)[0])) return m; }
  // Turning over a hidden card beats everything else; the deepest pile first
  const by = s.piles.map((p, i) => ({ p, i })).filter(x => x.p.up.length && (x.p.down.length || low(x.p.up[0]) !== 13)).sort((a, b) => b.p.down.length - a.p.down.length);
  const need = s.piles.some(p => p.up.length && p.down.length && low(p.up[0]) === 13) || (s.waste.length && low(last(s.waste)) === 13);
  for (const { p, i } of by) for (let j = 0; j < 7; j++) if ((p.down.length || need) && slCan(s, { t: 'move', from: { at: 'pile', i, n: p.up.length }, to: { at: 'pile', i: j } })) return { t: 'move', from: { at: 'pile', i, n: p.up.length }, to: { at: 'pile', i: j } };
  for (let j = 0; j < 7; j++) if (slCan(s, { t: 'move', from: { at: 'waste' }, to: { at: 'pile', i: j } })) return { t: 'move', from: { at: 'waste' }, to: { at: 'pile', i: j } };
  for (const from of ends) { const m = home({ t: 'move', from, to: { at: 'done' } }); if (m) return m; }
  const all = [...s.stock, ...s.waste], any = all.some(c => low(c) === s.done[suitOf(c)] + 1 || s.piles.some(p => (p.up.length ? red(last(p.up)) !== red(c) && low(last(p.up)) === low(c) + 1 : !p.down.length && low(c) === 13)));
  return any ? { t: 'draw' } : null;
}
export function slWhy(s: SLState, m: SLMove): { title: Lang2; line: Lang2 } {
  if (m.t === 'draw') return { title: L('নতুন তাস তোলো', 'Turn a new card'), line: L('টেবিলে এখন কাজের চাল নেই, তবে স্টকে এমন তাস আছে যা বসবে।', 'Nothing useful is left on the table, but the deck still holds a card that fits.') };
  const c = slCards(s, m.from)[0], n = cardName(c), opens = m.from.at === 'pile' && m.from.n === s.piles[m.from.i].up.length && s.piles[m.from.i].down.length > 0;
  if (m.to.at === 'done') return { title: L(`${n.bn} উপরে তোলো`, `Send the ${n.en} home`), line: L('এই তাস নিচে আর কাজে লাগবে না, উপরে তুললেই লাভ।', 'You no longer need this card below, so sending it up only helps.') };
  const t = s.piles[m.to.i], on = t.up.length ? cardName(last(t.up)) : null;
  return { title: on ? L(`${n.bn} রাখো ${on.bn}-এর উপর`, `Put the ${n.en} on the ${on.en}`) : L(`${n.bn} খালি ঘরে রাখো`, `Move the ${n.en} to the empty column`), line: opens ? L('এতে নিচের একটা উল্টানো তাস খুলবে। যত তাস খোলে, তত পথ বাড়ে।', 'This turns over a hidden card. Every card you open gives you more ways to go.') : L('এতে সিঁড়ি লম্বা হয়, আর হাতের তাস কাজে লেগে যায়।', 'This makes the run longer and puts a loose card to use.') };
}
