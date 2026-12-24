import { Card, L, Lang2, Rng, bn, shuffle, suitOf } from './cards';

/** Pieces shared by the trick games with partners (29 and Bridge). Seats 0+2 play against 1+3. */
export interface Play { seat: number; card: Card }
export const next = (s: number) => (s + 1) % 4;
export const mate = (s: number) => (s + 2) % 4;
export const side = (s: number) => s % 2;
/** For every card you may play: chance to take the trick, chance that the plan works, and overall worth. Best first. */
export interface Look { card: Card; take: number; make: number; value: number }
export interface Lesson { action: any; title: Lang2; lines: Lang2[]; looks?: Look[] }
export const pct = (x: number) => Math.round(x * 100);

/** Deals the cards nobody has seen at random, in a way that fits what each player has shown so far. */
export function guess(known: (Card[] | null)[], counts: number[], pool: Card[], voids: boolean[][], rng: Rng): Card[][] {
  for (let attempt = 0; attempt < 12; attempt++) {
    const strict = attempt < 11, hands = known.map(k => (k ? [...k] : [])), can = (c: Card) => [0, 1, 2, 3].filter(i => !known[i] && (!strict || !voids[i][suitOf(c)]));
    const cards = shuffle([...pool], rng); if (strict) cards.sort((a, b) => can(a).length - can(b).length);
    let ok = true;
    for (const c of cards) {
      const free = can(c).filter(i => hands[i].length < counts[i]);
      if (!free.length) { if (known.every((k, i) => k || hands[i].length >= counts[i])) break; ok = false; break; }
      let r = rng() * free.reduce((t, i) => t + counts[i] - hands[i].length, 0);
      hands[free.find(i => (r -= counts[i] - hands[i].length) < 0) ?? free[free.length - 1]].push(c);
    }
    if (ok) return hands;
  }
  throw new Error('could not place cards');
}
/** The lines every lesson ends with: odds, and how it compares with the best card. */
export function odds(me: Look, looks: Look[], plan: Lang2, name: (c: Card) => Lang2): Lang2[] {
  const out = [L(`ফল: এই পিট পাওয়ার সম্ভাবনা ${bn(pct(me.take))}%, ${plan.bn} ${bn(pct(me.make))}%।`, `Result: ${pct(me.take)}% to take this trick, ${pct(me.make)}% ${plan.en}.`)];
  if (looks[0].card !== me.card && looks[0].make - me.make > 0.07) out.push(L(`${name(looks[0].card).bn} দিলে সেটা ${bn(pct(looks[0].make))}% হতো।`, `The ${name(looks[0].card).en} would make it ${pct(looks[0].make)}%.`));
  return out;
}
export const ONLY = L('নিয়ম অনুযায়ী এখন শুধু এই তাসটাই ফেলা যায়।', 'This is the only card the rules allow right now.');
export const NOT_NOW = L('নিয়মে এই তাস এখন দেওয়া যাবে না। প্রথমে যে রঙ পড়েছে সেটাই দিতে হবে।', 'The rules do not allow this card now. You have to follow the suit that was led.');
