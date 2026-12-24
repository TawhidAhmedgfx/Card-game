import { Card, L, Lang2, Rng, SUIT, bn, cardName, deck, rankOf, shuffle, suitOf } from './cards';
import { NOT_NOW, ONLY, guess, mate, next, odds, side, type Lesson, type Look, type Play } from './trick';

// 29: 32 cards, partners across. J 9 A 10 K Q 8 7 from high to low; J=3, 9=2, A=1, 10=1, last trick 1 more.
export interface TNState {
  kind: 'twentynine'; rounds: number;
  phase: 'deal' | 'bid' | 'trump' | 'deal2' | 'play' | 'trickEnd' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number;
  hands: Card[][]; rest: Card[][];            // rest = the second four cards, dealt after the call
  calls: (number | 'pass' | null)[]; high: { seat: number; n: number } | null;
  trump: number | null; open: boolean; opener: number; // opener = who asked in this trick and must trump
  pair: number; target: number;               // pair = seat that showed king and queen of trumps
  trick: Play[]; winner: number; played: Card[]; voids: boolean[][]; won: number[]; pts: number[]; scores: number[][];
}
export type TNAction = { t: 'bid'; n: number } | { t: 'pass' } | { t: 'trump'; suit: number } | { t: 'open' } | { t: 'play'; card: Card };
export interface TNView extends Omit<TNState, 'hands' | 'rest'> { me: number; hand: Card[]; counts: number[] }

const POWER: Record<number, number> = { 11: 8, 9: 7, 14: 6, 10: 5, 13: 4, 12: 3, 8: 2, 7: 1 }, POINTS: Record<number, number> = { 11: 3, 9: 2, 14: 1, 10: 1 };
export const power = (c: Card) => POWER[rankOf(c)];
export const points = (c: Card) => POINTS[rankOf(c)] ?? 0;
export const tnSort = (h: Card[]) => { const o = [0, 1, 2, 3]; return [...h].sort((a, b) => o.indexOf(suitOf(a)) - o.indexOf(suitOf(b)) || power(b) - power(a)); };
const sum = (t: Play[]) => t.reduce((a, p) => a + points(p.card), 0);

export function tnInit(rounds: number, rng: Rng): TNState {
  const s = { kind: 'twentynine', rounds, round: 0, dealer: Math.floor(rng() * 4), scores: [] as number[][] } as TNState;
  deal(s, rng); return s;
}
function deal(s: TNState, rng: Rng) {
  const d = shuffle(deck().filter(c => rankOf(c) >= 7), rng);
  Object.assign(s, { phase: 'deal', turn: next(s.dealer), hands: [0, 1, 2, 3].map(i => d.slice(i * 4, i * 4 + 4)), rest: [0, 1, 2, 3].map(i => d.slice(16 + i * 4, 20 + i * 4)), calls: [null, null, null, null], high: null,
    trump: null, open: false, opener: -1, pair: -1, target: 0, trick: [], winner: -1, played: [], voids: [0, 1, 2, 3].map(() => [false, false, false, false]), won: [0, 0, 0, 0], pts: [0, 0] });
}
export function tnWinner(trick: Play[], trump: number | null): Play {
  return trick.reduce((b, p) => (suitOf(p.card) === suitOf(b.card) ? (power(p.card) > power(b.card) ? p : b) : suitOf(p.card) === trump ? p : b));
}
export function tnLegal(hand: Card[], trick: Play[], mustTrump: number | null): Card[] {
  if (!trick.length) return hand;
  const same = hand.filter(c => suitOf(c) === suitOf(trick[0].card)); if (same.length) return same;
  const t = mustTrump === null ? [] : hand.filter(c => suitOf(c) === mustTrump);
  return t.length ? t : hand;
}
const must = (s: TNState | TNView, seat: number) => (s.opener === seat ? s.trump : null);
/** May this player ask to see the trump now? */
export const tnMayOpen = (s: TNState | TNView, hand: Card[], seat: number) => s.phase === 'play' && s.turn === seat && !s.open && s.trick.length > 0 && !hand.some(c => suitOf(c) === suitOf(s.trick[0].card));
export const minBid = (s: TNState | TNView) => (s.high ? s.high.n + 1 : 16);

export function tnAct(s: TNState, seat: number, a: TNAction): boolean {
  if (seat !== s.turn) return false;
  if (s.phase === 'bid') {
    if (a.t === 'bid') { if (!Number.isInteger(a.n) || a.n < minBid(s) || a.n > 28) return false; s.calls[seat] = a.n; s.high = { seat, n: a.n }; }
    else if (a.t === 'pass') s.calls[seat] = 'pass'; else return false;
    const left = [0, 1, 2, 3].filter(i => s.calls[i] !== 'pass');
    if (left.length === 1 && !s.high) { s.high = { seat: left[0], n: 16 }; s.calls[left[0]] = 16; } // three passed: the last one plays 16
    if ((left.length === 1 && s.high) || s.high?.n === 28) { s.phase = 'trump'; s.turn = s.high!.seat; s.target = s.high!.n; return true; }
    do s.turn = next(s.turn); while (s.calls[s.turn] === 'pass');
    return true;
  }
  if (s.phase === 'trump') { if (a.t !== 'trump' || ![0, 1, 2, 3].includes(a.suit)) return false; s.trump = a.suit; s.phase = 'deal2'; return true; }
  if (s.phase !== 'play') return false;
  if (a.t === 'open') { if (!tnMayOpen(s, s.hands[seat], seat)) return false; s.open = true; s.opener = seat; return true; }
  if (a.t !== 'play' || !tnLegal(s.hands[seat], s.trick, must(s, seat)).includes(a.card)) return false;
  if (s.trick.length && suitOf(a.card) !== suitOf(s.trick[0].card)) s.voids[seat][suitOf(s.trick[0].card)] = true;
  s.hands[seat] = s.hands[seat].filter(c => c !== a.card); s.trick.push({ seat, card: a.card }); s.played.push(a.card);
  if (s.trick.length < 4) { s.turn = next(seat); return true; }
  s.winner = tnWinner(s.trick, s.open ? s.trump : null).seat; s.won[s.winner]++;
  s.pts[side(s.winner)] += sum(s.trick) + (s.hands[0].length ? 0 : 1);
  // King and queen of trumps in one hand, shown once their side has taken a trick after the trump is open
  if (s.open && s.pair < 0) for (const i of [s.winner, mate(s.winner)]) if (s.hands[i].filter(c => suitOf(c) === s.trump && (rankOf(c) === 13 || rankOf(c) === 12)).length === 2) {
    s.pair = i; s.target = side(i) === side(s.high!.seat) ? Math.max(16, s.high!.n - 4) : Math.min(28, s.high!.n + 4); break;
  }
  s.phase = 'trickEnd'; return true;
}
export function tnAdvance(s: TNState, rng: Rng) {
  if (s.phase === 'deal') s.phase = 'bid';
  else if (s.phase === 'deal2') { s.hands = s.hands.map((h, i) => [...h, ...s.rest[i]]); s.rest = [[], [], [], []]; s.phase = 'play'; s.turn = next(s.dealer); }
  else if (s.phase === 'trickEnd') {
    s.turn = s.winner; s.trick = []; s.winner = -1; s.opener = -1;
    if (s.hands[0].length) { s.phase = 'play'; return; }
    const by = side(s.high!.seat), good = s.pts[by] >= s.target ? by : 1 - by;
    s.scores.push([0, 1, 2, 3].map(i => +(side(i) === good))); s.phase = 'roundEnd';
  } else if (s.phase === 'roundEnd') { if (s.round + 1 >= s.rounds) { s.phase = 'over'; return; } s.round++; s.dealer = next(s.dealer); deal(s, rng); }
}
export function tnView(s: TNState, me: number): TNView {
  const { hands, rest: _, ...pub } = s;
  return { ...pub, trump: s.open || s.high?.seat === me ? s.trump : null, me, hand: hands[me] ?? [], counts: hands.map(h => h.length) };
}

// ---------- Bot + tutors, only ever from a TNView ----------
const worth = (hand: Card[], s: number) => hand.reduce((t, c) => t + (suitOf(c) === s ? { 11: 3.4, 9: 2.4, 14: 1.5, 10: 1.3 }[rankOf(c)] ?? 0.9 : { 11: 1.7, 9: 0.5, 14: 0.5 }[rankOf(c)] ?? 0), 0);
const bestSuit = (hand: Card[]) => [0, 1, 2, 3].reduce((a, b) => (worth(hand, b) > worth(hand, a) ? b : a));
export const tnEstimate = (hand: Card[]) => Math.min(24, Math.floor(12.4 + worth(hand, bestSuit(hand))));

function quick(hand: Card[], trick: Play[], seat: number, trump: number, open: boolean, needTrump: boolean): Card {
  const legal = tnLegal(hand, trick, needTrump ? trump : null); if (legal.length === 1) return legal[0];
  const cheap = (cs: Card[]) => cs.reduce((a, b) => (points(b) * 10 + power(b) + (suitOf(b) === trump ? 6 : 0) < points(a) * 10 + power(a) + (suitOf(a) === trump ? 6 : 0) ? b : a));
  if (!trick.length) return legal.find(c => rankOf(c) === 11) ?? cheap(legal);
  const t = open ? trump : null, w = tnWinner(trick, t), ours = side(w.seat) === side(seat), wins = legal.filter(c => tnWinner([...trick, { seat, card: c }], t).seat === seat);
  if (ours && (trick.length === 3 || rankOf(w.card) === 11)) { const fat = legal.filter(c => !(rankOf(c) === 11 && suitOf(c) !== suitOf(trick[0].card))); return (fat.length ? fat : legal).reduce((a, b) => (points(b) > points(a) || (points(b) === points(a) && power(b) < power(a)) ? b : a)); }
  if (wins.length && !ours) return trick.length === 3 ? wins.reduce((a, b) => (points(b) - power(b) / 20 > points(a) - power(a) / 20 ? b : a)) : wins.reduce((a, b) => (power(b) > power(a) ? b : a));
  return cheap(legal);
}
export function tnLook(v: TNView, samples: number, rng: Rng): Look[] {
  const looks: Look[] = tnLegal(v.hand, v.trick, must(v, v.me)).map(card => ({ card, take: 0, make: 0, value: 0 })), seen = new Set([...v.hand, ...v.played]), pool = deck().filter(c => rankOf(c) >= 7 && !seen.has(c)), by = side(v.high!.seat), us = side(v.me);
  for (let k = 0; k < samples; k++) {
    const hands = guess([0, 1, 2, 3].map(i => (i === v.me ? v.hand : null)), v.counts, pool, v.voids, rng), trump = v.trump ?? Math.floor(rng() * 4);
    for (const l of looks) {
      const h = hands.map(x => [...x]), pts = [...v.pts]; let trick = [...v.trick], turn = v.me, open = v.open, first: Card | null = l.card, took: boolean | null = null;
      while (h.some(x => x.length)) {
        let forced = false;
        if (!first && trick.length && !open && !h[turn].some(c => suitOf(c) === suitOf(trick[0].card)) && side(tnWinner(trick, null).seat) !== side(turn) && h[turn].some(c => suitOf(c) === trump)) { open = true; forced = true; }
        const c: Card = first ?? quick(h[turn], trick, turn, trump, open, forced); first = null;
        h[turn].splice(h[turn].indexOf(c), 1); trick.push({ seat: turn, card: c });
        if (trick.length < 4) { turn = next(turn); continue; }
        turn = tnWinner(trick, open ? trump : null).seat; took ??= side(turn) === us; pts[side(turn)] += sum(trick) + (h.some(x => x.length) ? 0 : 1); trick = [];
      }
      const good = (pts[by] >= v.target) === (by === us); l.take += +took! / samples; l.make += +good / samples; l.value += (+good + (pts[us] - pts[1 - us]) / 90) / samples;
    }
  }
  return looks.sort((a, b) => (Math.abs(a.value - b.value) > 1e-9 ? b.value - a.value : power(a.card) - power(b.card)));
}
/** Asking for the trump pays when the other side is taking a trick worth having. */
const wantsOpen = (v: TNView) => tnMayOpen(v, v.hand, v.me) && side(tnWinner(v.trick, null).seat) !== side(v.me) && (v.trump === null ? sum(v.trick) >= 1 : v.hand.some(c => suitOf(c) === v.trump) && sum(v.trick) >= 1);
const callFor = (v: TNView): TNAction => { const n = minBid(v), e = tnEstimate(v.hand), ally = v.high && side(v.high.seat) === side(v.me); return n <= 28 && n + (ally ? 2 : 0) <= e ? { t: 'bid', n } : { t: 'pass' }; };
export function tnBot(v: TNView, rng: Rng): TNAction {
  if (v.phase === 'bid') return callFor(v);
  if (v.phase === 'trump') return { t: 'trump', suit: bestSuit(v.hand) };
  if (wantsOpen(v)) return { t: 'open' };
  const legal = tnLegal(v.hand, v.trick, must(v, v.me));
  return { t: 'play', card: legal.length === 1 ? legal[0] : tnLook(v, 12, rng)[0].card };
}
const PLAN = L('তোমার দলের রাউন্ড জেতার সম্ভাবনা', 'for your side to win the round');
export function tnTeach(v: TNView, rng: Rng): Lesson {
  if (v.phase === 'bid') {
    const a = callFor(v), e = tnEstimate(v.hand), s = bestSuit(v.hand), n = v.hand.filter(c => suitOf(c) === s).length;
    return { action: a, title: a.t === 'bid' ? L(`${bn(a.n)} কল দাও`, `Bid ${a.n}`) : L('পাস দাও', 'Pass'), lines: [
      L(`${SUIT[s].bn} তোমার সবচেয়ে জোরের রঙ, ${bn(n)}টা তাস। এই হাতে মোটামুটি ${bn(Math.max(15, e))} পর্যন্ত নিরাপদ।`, `${SUIT[s].en} is your strongest suit with ${n} cards. This hand is good for about ${Math.max(15, e)}.`),
      L('গোলাম ৩, নয় ২, টেক্কা আর দশ ১ করে। রঙের গোলাম হাতে থাকলে সাহস করা যায়।', 'Jack 3, nine 2, ace and ten 1 each. With the jack of trumps you can be brave.'),
      a.t === 'bid' ? L('ফল: কল পূরণ হলে তোমার দল ১ পয়েন্ট, না হলে ওরা পাবে।', 'Result: make it and your side scores 1, miss it and they do.') : L('ফল: অন্যরা কল নেবে, তোমার দল ওদের আটকাবে।', 'Result: the others take the contract and your side tries to stop them.')] };
  }
  if (v.phase === 'trump') { const s = bestSuit(v.hand); return { action: { t: 'trump', suit: s }, title: L(`${SUIT[s].bn} রঙ করো`, `Make ${SUIT[s].en} trumps`), lines: [L('যে রঙে তাস বেশি আর গোলাম-নয় আছে সেটাই রঙ করা ভালো।', 'Pick the suit where you are longest and hold the jack or nine.'), L('অন্যরা এটা দেখবে না, যতক্ষণ কেউ রঙ দেখতে না চায়।', 'Nobody sees it until someone asks for the trump.')] }; }
  if (wantsOpen(v)) return { action: { t: 'open' }, title: L('রঙ দেখতে চাও', 'Ask for the trump'), lines: [L(`${SUIT[suitOf(v.trick[0].card)].bn} তোমার নেই, আর পিটে ${bn(sum(v.trick))} পয়েন্ট আছে। রঙ খুললে তুরুপ করে পিট নেওয়া যায়।`, `You have no ${SUIT[suitOf(v.trick[0].card)].en} and ${sum(v.trick)} point${sum(v.trick) === 1 ? ' is' : 's are'} on the table. Once the trump is open you can take it.`), L('রঙ খোলার পর হাতে রঙের তাস থাকলে সেটা দিতেই হবে।', 'After asking, you must play a trump if you have one.')] };
  const looks = tnLook(v, 170, rng), b = looks[0].card;
  return { action: { t: 'play', card: b }, title: L(`${cardName(b).bn} ফেলো`, `Play the ${cardName(b).en}`), lines: tnExplain(v, b, looks), looks };
}
export function tnExplain(v: TNView, card: Card, looks: Look[]): Lang2[] {
  const me = looks.find(l => l.card === card); if (!me) return [NOT_NOW];
  const t = v.open ? v.trump : null, w = v.trick.length ? tnWinner(v.trick, t) : null, ours = w && side(w.seat) === side(v.me), takes = w && tnWinner([...v.trick, { seat: v.me, card }], t).seat === v.me, p = points(card), out: Lang2[] = [];
  if (looks.length === 1) out.push(ONLY);
  else if (!w) out.push(rankOf(card) === 11 ? L('গোলাম এই খেলার সবচেয়ে বড় তাস। রঙ না খোলা পর্যন্ত এটা কেউ মারতে পারবে না।', 'The jack is the highest card in this game. Until the trump opens nobody can beat it.') : p ? L(`এতে ${bn(p)} পয়েন্ট আছে। কেউ গোলাম দিলে সেটা হারাবে।`, `It carries ${p} point${p > 1 ? 's' : ''}. A jack would take it from you.`) : L('পয়েন্ট ছাড়া তাস দিয়ে শুরু করলে হারলেও ক্ষতি নেই।', 'Leading a card without points costs nothing if it loses.'));
  else if (ours) out.push(p ? L(`পিট এখন তোমার সঙ্গীর। ${bn(p)} পয়েন্টের তাস দিয়ে দলের ঝুলি ভরো।`, `Your partner is winning this. Feed it a card worth ${p}.`) : L('পিট সঙ্গীর কাছে আছে, তাই বড় তাস খরচ করার দরকার নেই।', 'Your partner has this trick, so there is no need to spend a big card.'));
  else if (takes) out.push(L(`এই তাসে তুমি এগিয়ে যাচ্ছ, পিটে ${bn(sum(v.trick) + p)} পয়েন্ট।`, `This card puts you ahead, with ${sum(v.trick) + p} point${sum(v.trick) + p === 1 ? '' : 's'} on the table.`));
  else out.push(p ? L(`পিট ওদের, আর এই তাসে ${bn(p)} পয়েন্ট ওদের দিয়ে দিচ্ছ।`, `They are winning it, and this card hands them ${p} more.`) : L('পিট ওদের, তাই পয়েন্ট ছাড়া তাস দেওয়াই ভালো।', 'They are winning it, so give a card without points.'));
  const by = side(v.high!.seat), need = v.target - v.pts[by];
  return [...out, ...odds(me, looks, PLAN, cardName), side(v.me) === by ? L(need > 0 ? `তোমার দলের আর ${bn(need)} পয়েন্ট লাগবে।` : 'তোমার দলের কল হয়ে গেছে।', need > 0 ? `Your side needs ${need} more.` : 'Your side has made its call.') : L(need > 0 ? `ওদের আর ${bn(need)} পয়েন্ট লাগবে, আটকাও।` : 'ওদের কল হয়ে গেছে।', need > 0 ? `They need ${need} more. Hold them off.` : 'They have made their call.')];
}
export function tnIdea(v: TNView): Lang2 {
  if (v.phase === 'bid') return L('সবচেয়ে লম্বা রঙটা দেখো, তাতে গোলাম বা নয় আছে কি? না থাকলে বেশি দূর যেও না।', 'Look at your longest suit. Is the jack or nine in it? If not, do not go far.');
  if (v.phase === 'trump') return L('কোন রঙে তাস বেশি আর জোর বেশি, দুটোই ভাবো।', 'Think about both length and strength in each suit.');
  if (!v.trick.length) return L('গোলাম কোথায় আছে ভেবে শুরু করো। পয়েন্টের তাস একা ছেড়ো না।', 'Think about where the jacks are. Do not send a point card out alone.');
  if (tnMayOpen(v, v.hand, v.me)) return L('এই রঙ তোমার নেই। পিটের পয়েন্ট দেখে ভাবো, রঙ খোলার সময় হয়েছে কি?', 'You are out of this suit. Is this trick worth opening the trump for?');
  return side(tnWinner(v.trick, v.open ? v.trump : null).seat) === side(v.me) ? L('পিট সঙ্গীর দিকে। পয়েন্ট দেবে, নাকি বাঁচাবে?', 'Your partner is ahead. Add points or save them?') : L('পিট ওদের দিকে। ধরতে পারলে ধরো, না পারলে পয়েন্ট বাঁচাও।', 'They are ahead. Take it if you can, otherwise keep your points.');
}
