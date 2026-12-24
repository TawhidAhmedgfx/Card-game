import { Card, L, Lang2, Rng, bn, cardName, deck, face, rankOf, shuffle, suitOf } from './cards';
import { arrange, cardPts, pureGroup, pureThrees, type Meld, type Sorted } from './melds';
import type { Lesson, Look } from './trick';

// Rummy (13 cards, two decks) and Marriage (21 cards, three decks) share the same turn: take a card, give a card.
export interface RMState {
  kind: 'rummy' | 'marriage'; rounds: number; phase: 'deal' | 'draw' | 'discard' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number; hands: Card[][]; stock: Card[]; pile: Card[]; joker: Card;
  seen: boolean[]; laid: Card[][][];              // Marriage: who has seen the joker, and the three pure groups they showed for it
  dropped: number[]; moves: number[]; fresh: Card | null; mixes: number; // dropped = penalty taken, 0 = still in
  result: { winner: number; cost: number[]; maal: number[] } | null; scores: number[][];
}
export type RMAction = { t: 'draw'; from: 'stock' | 'pile' } | { t: 'discard'; card: Card } | { t: 'show'; card: Card } | { t: 'see' } | { t: 'drop' };
export interface RMView extends Omit<RMState, 'hands' | 'stock' | 'joker'> { me: number; hand: Card[]; counts: number[]; left: number; joker: Card | null; open: Card[][] | null }

export function rmInit(kind: 'rummy' | 'marriage', seats: number, rounds: number, rng: Rng): RMState { const s = { kind, rounds, round: 0, dealer: Math.floor(rng() * seats), scores: [] as number[][], hands: Array.from({ length: seats }, () => []) } as unknown as RMState; deal(s, rng); return s; }
export const handSize = (k: 'rummy' | 'marriage') => (k === 'rummy' ? 13 : 21);
function deal(s: RMState, rng: Rng) {
  const n = s.hands.length, k = handSize(s.kind), d = shuffle(Array.from({ length: s.kind === 'rummy' ? 2 : 3 }, (_, i) => deck().map(c => c + i * 52)).flat(), rng);
  Object.assign(s, { phase: 'deal', turn: (s.dealer + 1) % n, hands: s.hands.map((_, i) => d.slice(i * k, i * k + k)), joker: d[n * k], pile: [d[n * k + 1]], stock: d.slice(n * k + 2), seen: s.hands.map(() => false), laid: s.hands.map(() => []), dropped: s.hands.map(() => 0), moves: s.hands.map(() => 0), fresh: null, mixes: 0, result: null });
}
/** Rummy: every card of the joker's rank. Marriage: also the cards one above and one below it in its own suit. */
export const isWild = (kind: 'rummy' | 'marriage', joker: Card | null) => (c: Card) => joker !== null && (rankOf(c) === rankOf(joker) || (kind === 'marriage' && suitOf(c) === suitOf(joker) && [1, 12].includes(Math.abs(rankOf(c) - rankOf(joker)))));
export const maalOf = (cards: Card[], joker: Card) => {
  const n = [0, 0, 0, 0], up = (rankOf(joker) - 1) % 13, down = (rankOf(joker) + 10) % 13; // rank index of the card above and below
  for (const c of cards) { const r = rankOf(c) - 2, same = suitOf(c) === suitOf(joker); if (face(c) === face(joker)) n[0]++; else if (same && r === up) n[1]++; else if (same && r === down) n[2]++; else if (rankOf(c) === rankOf(joker) && suitOf(c) % 2 === suitOf(joker) % 2) n[3]++; }
  return [0, 3, 8, 15][n[0]] + [0, 2, 5, 10][n[1]] + [0, 2, 5, 10][n[2]] + [0, 5, 15, 25][n[3]] + 3 * Math.min(n[0], n[1], n[2]);
};
const inPlay = (s: Pick<RMState, 'dropped'>) => s.dropped.flatMap((d, i) => (d ? [] : [i]));
/** What a losing hand costs in Rummy. */
export function handCost(hand: Card[], joker: Card): number {
  const w = isWild('rummy', joker), a = arrange(hand, w), sum = (c: Card[]) => c.reduce((t, x) => t + (w(x) ? 0 : cardPts(x)), 0);
  const free = !a.pure ? [] : a.runs < 2 ? a.melds.filter(m => m.type === 'pure').flatMap(m => m.cards) : a.melds.flatMap(m => m.cards);
  return Math.min(80, sum(hand.filter(c => !free.includes(c))));
}
/** The card you can put down to finish with the rest in order, or null. */
export function finishCard(kind: 'rummy' | 'marriage', hand: Card[], joker: Card | null): Card | null {
  if (hand.length !== (kind === 'rummy' ? 14 : 13) || joker === null) return null;
  const w = isWild(kind, joker), three = kind === 'marriage', a = arrange(hand, w, three), good = (c: Card) => arrange(hand.filter(x => x !== c), w, three).ok;
  if (a.dead.length > (three ? 3 : 1)) return null;
  const tries = a.dead.length ? a.dead : [...a.melds].sort((x, y) => y.cards.length - x.cards.length).flatMap(m => m.cards);
  return tries.find(good) ?? null;
}
function end(s: RMState, winner: number) {
  const n = s.hands.length, cost = s.hands.map(() => 0), maal = s.hands.map(() => 0);
  if (winner >= 0 && s.kind === 'rummy') s.hands.forEach((h, i) => { if (i !== winner) cost[i] = -(s.dropped[i] || handCost(h, s.joker)); });
  if (winner >= 0 && s.kind === 'marriage') {
    s.hands.forEach((h, i) => { if (s.seen[i]) maal[i] = maalOf([...h, ...s.laid[i].flat()], s.joker); });
    const total = maal.reduce((a, b) => a + b, 0); s.hands.forEach((_, i) => { if (i !== winner) cost[i] = n * maal[i] - total - (s.seen[i] ? 3 : 10); });
  }
  if (winner >= 0) cost[winner] = -cost.reduce((a, b) => a + b, 0);
  s.result = { winner, cost, maal }; s.scores.push(cost); s.phase = 'roundEnd';
}
function pass(s: RMState) { s.moves[s.turn]++; s.fresh = null; do s.turn = (s.turn + 1) % s.hands.length; while (s.dropped[s.turn]); s.phase = 'draw'; }
export function rmAct(s: RMState, seat: number, a: RMAction, rng: Rng): boolean {
  if (seat !== s.turn) return false; const h = s.hands[seat];
  if (s.phase === 'draw') {
    if (a.t === 'drop' && s.kind === 'rummy' && inPlay(s).length > 1) { s.dropped[seat] = s.moves[seat] ? 40 : 20; const left = inPlay(s); if (left.length === 1) end(s, left[0]); else pass(s); return true; }
    if (a.t !== 'draw') return false;
    if (a.from === 'pile') { if (!s.pile.length) return false; s.fresh = s.pile.pop()!; }
    else { if (a.from !== 'stock') return false; if (!s.stock.length) { if (++s.mixes > 2) { end(s, -1); return true; } s.stock = shuffle(s.pile.splice(0, s.pile.length - 1), rng); } s.fresh = s.stock.pop()!; }
    h.push(s.fresh); s.phase = 'discard'; return true;
  }
  if (s.phase !== 'discard') return false;
  if (a.t === 'see') { if (s.kind !== 'marriage' || s.seen[seat]) return false; const g = pureThrees(h); if (g.length < 3) return false; s.laid[seat] = g; s.hands[seat] = h.filter(c => !g.flat().includes(c)); s.seen[seat] = true; return true; }
  if ((a.t !== 'discard' && a.t !== 'show') || !h.includes(a.card)) return false;
  const rest = h.filter(c => c !== a.card);
  if (a.t === 'show') { if (s.kind === 'marriage' ? !s.seen[seat] || !s.laid[seat].every(pureGroup) : false) return false; if (!arrange(rest, isWild(s.kind, s.joker), s.kind === 'marriage').ok) return false; }
  s.hands[seat] = rest; s.pile.push(a.card);
  if (a.t === 'show') end(s, seat); else pass(s);
  return true;
}
export function rmAdvance(s: RMState, rng: Rng) {
  if (s.phase === 'deal') s.phase = 'draw';
  else if (s.phase === 'roundEnd') { if (s.round + 1 >= s.rounds) { s.phase = 'over'; return; } s.round++; s.dealer = (s.dealer + 1) % s.hands.length; deal(s, rng); }
}
export function rmView(s: RMState, me: number): RMView {
  const { hands, stock, joker, ...pub } = s, done = s.phase === 'roundEnd';
  return { ...pub, pile: s.pile.slice(-4), fresh: s.turn === me ? s.fresh : null, me, hand: hands[me] ?? [], counts: hands.map(h => h.length), left: stock.length, joker: s.kind === 'rummy' || s.seen[me] || done ? joker : null, open: done ? hands : null };
}

// ---------- Bot + tutors ----------
/** How your hand looks when it is sorted into groups. Before the joker is seen, Marriage only counts pure groups. */
export function groups(v: Pick<RMView, 'kind' | 'hand' | 'joker' | 'seen' | 'me'>): Sorted {
  if (v.kind === 'marriage' && !v.seen[v.me]) { const g = pureThrees(v.hand, 7), used = new Set(g.flat()); return { melds: g.map(cards => ({ cards, type: 'pure' as const })), dead: v.hand.filter(c => !used.has(c)).sort((a, b) => suitOf(a) - suitOf(b) || rankOf(b) - rankOf(a) || a - b), ok: false, pure: g.length > 0, runs: g.length }; }
  return arrange(v.hand, isWild(v.kind, v.joker), v.kind === 'marriage');
}
/** How many other cards in the hand could still make a group with this one. */
function friends(c: Card, hand: Card[], pureOnly: boolean): number {
  let t = 0; for (const x of hand) { if (x === c) continue; const d = Math.min(Math.abs(rankOf(x) - rankOf(c)), rankOf(c) === 14 ? rankOf(x) - 1 : 99, rankOf(x) === 14 ? rankOf(c) - 1 : 99); if (suitOf(x) === suitOf(c)) t += d === 0 ? (pureOnly ? 1.6 : 0) : d === 1 ? 2 : d === 2 ? 1.1 : 0; else if (d === 0 && !pureOnly) t += 1.4; }
  return t;
}
/** Smaller is better: loose cards, minus how close they are to becoming groups. */
function rate(v: RMView, hand: Card[]) { const g = groups({ ...v, hand }), pureOnly = v.kind === 'marriage' && !v.seen[v.me], w = isWild(v.kind, v.joker); return g.dead.reduce((t, c) => t + (w(c) ? 0 : 9 - Math.min(5, friends(c, g.dead, pureOnly))), 0) + (v.kind === 'rummy' ? (g.pure ? 0 : 14) + (g.runs >= 2 ? 0 : 7) : 0); }
function rankDiscards(v: RMView): Look[] {
  const g = groups(v), w = isWild(v.kind, v.joker), pureOnly = v.kind === 'marriage' && !v.seen[v.me], held = new Set(g.melds.flatMap(m => m.cards));
  return v.hand.map(card => { const loss = w(card) ? 60 : held.has(card) ? 40 : friends(card, g.dead, pureOnly) * 7 - cardPts(card) * 0.8; return { card, take: 0, make: 0, value: -loss / 60 }; }).sort((a, b) => b.value - a.value);
}
const top = (v: RMView) => v.pile[v.pile.length - 1];
function wantsPile(v: RMView): boolean {
  if (!v.pile.length) return false; const c = top(v), w = isWild(v.kind, v.joker); if (w(c)) return true;
  const now = groups(v), then = groups({ ...v, hand: [...v.hand, c] }); return then.melds.some(m => m.cards.includes(c)) && (then.melds.flatMap(m => m.cards).length > now.melds.flatMap(m => m.cards).length || (v.kind === 'rummy' && (+then.pure > +now.pure || then.runs > now.runs)));
}
export const canSee = (v: RMView) => v.kind === 'marriage' && v.phase === 'discard' && v.turn === v.me && !v.seen[v.me] && pureThrees(v.hand).length >= 3;
export function rmBot(v: RMView, rng: Rng): RMAction {
  if (v.phase === 'draw') { if (v.kind === 'rummy' && !v.moves[v.me] && v.counts.length > 2 && rate(v, v.hand) > 92 && rng() < 0.7) return { t: 'drop' }; return { t: 'draw', from: wantsPile(v) ? 'pile' : 'stock' }; }
  if (canSee(v)) return { t: 'see' };
  const f = finishCard(v.kind, v.hand, v.joker); if (f !== null) return { t: 'show', card: f };
  return { t: 'discard', card: rankDiscards(v)[0].card };
}
const list = (c: Card[]): Lang2 => L(c.map(x => cardName(x).bn).join(', '), c.map(x => cardName(x).en).join(', '));
const TYPE = { pure: L('খাঁটি সিকোয়েন্স', 'a pure sequence'), run: L('জোকার দিয়ে সিকোয়েন্স', 'a sequence with a joker'), set: L('সেট', 'a set'), wild: L('জোকার', 'jokers') };
const goalLine = (v: RMView, g: Sorted): Lang2 => (v.kind === 'rummy'
  ? !g.pure ? L('আগে জোকার ছাড়া একটা সিকোয়েন্স বানাও। ওটা না থাকলে হারলে সব তাসের পয়েন্ট কাটা যায়।', 'First build one sequence without a joker. Without it every card counts against you if you lose.') : g.runs < 2 ? L('খাঁটি সিকোয়েন্স হয়েছে। আর একটা সিকোয়েন্স লাগবে, তাতে জোকার চলবে।', 'You have the pure sequence. You need one more sequence, and a joker is fine there.') : L(`দুটো সিকোয়েন্স আছে। বাকি ${bn(g.dead.length)}টা তাস সাজালেই শেষ।`, `Two sequences done. Fit the other ${g.dead.length} card${g.dead.length === 1 ? '' : 's'} and you can finish.`)
  : !v.seen[v.me] ? L(`জোকার দেখতে ৩টা খাঁটি গ্রুপ লাগবে, হয়েছে ${bn(Math.min(3, g.melds.length))}টা।`, `You need 3 pure groups to see the joker. You have ${Math.min(3, g.melds.length)}.`) : L(`শেষ করতে বাকি ১২ তাসে ৪টা গ্রুপ লাগবে, হয়েছে ${bn(g.melds.length)}টা।`, `To finish, the other 12 cards need 4 groups. You have ${g.melds.length}.`));
export function rmTeach(v: RMView): Lesson {
  const g = groups(v);
  if (v.phase === 'draw') {
    const pile = wantsPile(v), c = top(v), m = pile ? groups({ ...v, hand: [...v.hand, c] }).melds.find(x => x.cards.includes(c)) : null;
    return pile ? { action: { t: 'draw', from: 'pile' }, title: L(`${cardName(c).bn} তুলে নাও`, `Take the ${cardName(c).en}`), lines: [m && !isWild(v.kind, v.joker)(c) ? L(`এটা দিয়ে ${TYPE[m.type].bn} হয়: ${list(m.cards).bn}।`, `It makes ${TYPE[m.type].en}: ${list(m.cards).en}.`) : L('এটা জোকার, যেকোনো তাসের জায়গায় বসে।', 'This is a joker. It can stand in for any card.'), L('তবে সবাই দেখবে তুমি কী নিলে।', 'Everybody sees what you take, though.'), goalLine(v, g)] }
      : { action: { t: 'draw', from: 'stock' }, title: L('নতুন তাস তোলো', 'Draw from the deck'), lines: [v.pile.length ? L(`খোলা ${cardName(c).bn} তোমার কোনো গ্রুপে বসে না। অচেনা তাসে সুযোগ বেশি, আর কেউ দেখেও না।`, `The open ${cardName(c).en} fits none of your groups. An unknown card has more chances, and nobody sees it.`) : L('খোলা তাস নেই।', 'There is no open card.'), goalLine(v, g)] };
  }
  if (canSee(v)) return { action: { t: 'see' }, title: L('জোকার দেখো', 'See the joker'), lines: [L('তোমার ৩টা খাঁটি গ্রুপ হয়ে গেছে। ওগুলো নামিয়ে জোকার দেখে নাও।', 'You have three pure groups. Lay them down and look at the joker.'), L('ফল: এখন থেকে জোকার ব্যবহার করতে পারবে, আর হারলে ১০ এর বদলে ৩ পয়েন্ট যাবে।', 'Result: from now on you can use jokers, and losing costs 3 instead of 10.')] };
  const f = finishCard(v.kind, v.hand, v.joker);
  if (f !== null) return { action: { t: 'show', card: f }, title: L('শেষ করো!', 'Finish!'), lines: [L(`${cardName(f).bn} ফেলে তাস দেখাও। বাকি সব তাস সাজানো হয়ে গেছে।`, `Put down the ${cardName(f).en} and show. Everything else is in order.`)] };
  const looks = rankDiscards(v), c = looks[0].card;
  return { action: { t: 'discard', card: c }, title: L(`${cardName(c).bn} ফেলো`, `Discard the ${cardName(c).en}`), lines: rmExplain(v, c, looks), looks };
}
export function rmExplain(v: RMView, card: Card, looks: Look[]): Lang2[] {
  const g = groups(v), m = g.melds.find(x => x.cards.includes(card)), near = friends(card, g.dead, v.kind === 'marriage' && !v.seen[v.me]), out: Lang2[] = [];
  if (isWild(v.kind, v.joker)(card)) out.push(L('এটা জোকার! যেকোনো গ্রুপে লাগে, কখনোই ফেলা ঠিক না।', 'This is a joker! It fits any group. Never throw it away.'));
  else if (m) out.push(L(`এটা ফেললে ${TYPE[m.type].bn} ভেঙে যাবে: ${list(m.cards).bn}।`, `Throwing it breaks ${TYPE[m.type].en}: ${list(m.cards).en}.`));
  else if (near >= 2) out.push(L('পাশের তাস তোমার হাতে আছে, একটা তাস এলেই গ্রুপ হতে পারে। রাখাই ভালো।', 'You hold its neighbour, so one more card could complete a group. Better keep it.'));
  else if (near > 0) out.push(L('এর সাথে মেলার সুযোগ অল্প, অন্যগুলোর চেয়ে কম কাজের।', 'It has only a slim chance to fit, less than your other cards.'));
  else out.push(L('এই তাস কোনো গ্রুপে লাগছে না, আশেপাশের তাসও নেই।', 'This card fits no group and has no neighbours in your hand.'));
  if (v.kind === 'rummy' && !m) out.push(L(`ফল: হারলে ${bn(isWild(v.kind, v.joker)(card) ? 0 : cardPts(card))} পয়েন্ট কম কাটা যাবে।`, `Result: ${isWild(v.kind, v.joker)(card) ? 0 : cardPts(card)} fewer points against you if you lose.`));
  if (looks[0].card !== card) out.push(L(`${cardName(looks[0].card).bn} ফেলা বেশি নিরাপদ।`, `The ${cardName(looks[0].card).en} is safer to throw.`));
  out.push(goalLine(v, g)); return out;
}
export function rmIdea(v: RMView): Lang2 {
  const g = groups(v);
  if (v.phase === 'draw') return L('খোলা তাসটা তোমার কোনো গ্রুপ পূরণ করে কি? না করলে নতুন তাসে সুযোগ বেশি।', 'Does the open card complete a group? If not, the deck gives you better chances.');
  if (canSee(v)) return L('তোমার খাঁটি গ্রুপ গুনে দেখো, জোকার দেখার সময় হয়তো হয়েছে।', 'Count your pure groups. It may be time to see the joker.');
  return !g.pure ? L('জোকার ছাড়া সিকোয়েন্স আগে। একা পড়ে থাকা বড় তাস ছাড়ার কথা ভাবো।', 'A sequence without jokers comes first. Think about dropping lonely big cards.') : L('কোন তাসের আশেপাশে আর কিছু নেই, সেটা খুঁজে দেখো।', 'Look for the card that has no neighbours left.');
}
export type { Meld, Sorted };
