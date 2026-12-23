// A card is a number 0..51. suit = floor(c/13), rank = c%13+2 (11=J 12=Q 13=K 14=A)
export type Card = number;
export type Rng = () => number;
export const SPADE = 0, HEART = 1, CLUB = 2, DIAMOND = 3;
export const suitOf = (c: Card) => Math.floor(c / 13);
export const rankOf = (c: Card) => (c % 13) + 2;
export const makeCard = (suit: number, rank: number): Card => suit * 13 + rank - 2;
export const SUIT_BN = ['স্পেড', 'হার্ট', 'ক্লাব', 'ডায়মন্ড'];
export const rankText = (c: Card) => ['J', 'Q', 'K', 'A'][rankOf(c) - 11] ?? String(rankOf(c));
const RANK_BN: Record<number, string> = { 11: 'গোলাম', 12: 'রানি', 13: 'রাজা', 14: 'টেক্কা' };
export const bn = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[+d]);
export const cardBn = (c: Card) => `${SUIT_BN[suitOf(c)]}-এর ${RANK_BN[rankOf(c)] ?? bn(rankOf(c))}`;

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
  [...h].sort((a, b) => SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || rankOf(b) - rankOf(a));
/** Cryptographic random, so nobody can predict a deal. */
export const secureRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
