// A card is a number 0..51. suit = floor(c/13), rank = c%13+2 (11=J 12=Q 13=K 14=A)
// Games with more than one deck add 52 for each further deck, so every card stays unique
export type Card = number;
export type Rng = () => number;
export const SPADE = 0, HEART = 1, CLUB = 2, DIAMOND = 3;
export const face = (c: Card): Card => c % 52;
export const suitOf = (c: Card) => Math.floor(face(c) / 13);
export const rankOf = (c: Card) => (c % 13) + 2;
export const makeCard = (suit: number, rank: number): Card => suit * 13 + rank - 2;

/** Text in both app languages. */
export interface Lang2 { bn: string; en: string }
export const L = (bn: string, en: string): Lang2 => ({ bn, en });
export const bn = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[+d]);
export const SUIT = [L('স্পেড', 'Spades'), L('হার্ট', 'Hearts'), L('ক্লাব', 'Clubs'), L('ডায়মন্ড', 'Diamonds')];
const RANK: Record<number, Lang2> = { 11: L('গোলাম', 'Jack'), 12: L('রানি', 'Queen'), 13: L('রাজা', 'King'), 14: L('টেক্কা', 'Ace') };
export const cardName = (c: Card): Lang2 => {
  const r = RANK[rankOf(c)], s = SUIT[suitOf(c)];
  return L(`${s.bn}-এর ${r?.bn ?? bn(rankOf(c))}`, `${r?.en ?? rankOf(c)} of ${s.en}`);
};

export function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const deck = () => Array.from({ length: 52 }, (_, i) => i);
// Alternating colours, high to low, so a fanned hand is easy to read
const SUIT_ORDER = [SPADE, HEART, CLUB, DIAMOND];
export const sortHand = (h: Card[]) =>
  [...h].sort((a, b) => SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || rankOf(b) - rankOf(a) || a - b);
/** Cryptographic random, so nobody can predict a deal. */
export const secureRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
