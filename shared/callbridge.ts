import { Card, Rng, SPADE, bn, cardBn, deck, rankOf, shuffle, suitOf, SUIT_BN } from './cards';

export interface CBOpts { rounds: number; mustBeat: boolean }
export interface CBState {
  kind: 'callbridge'; opts: CBOpts;
  phase: 'bid' | 'play' | 'trickEnd' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number;
  hands: Card[][]; bids: (number | null)[]; won: number[];
  trick: { seat: number; card: Card }[]; winner: number;
  played: Card[]; voids: boolean[][]; scores: number[][]; // scores[round][seat]
}
export type CBAction = { t: 'bid'; n: number } | { t: 'play'; card: Card };
/** What one player is allowed to see. Other hands are only counts. */
export interface CBView extends Omit<CBState, 'hands'> { me: number; hand: Card[]; counts: number[] }

const N = 4;
const next = (s: number) => (s + 1) % N;
export const cbTotals = (scores: number[][]) =>
  [0, 1, 2, 3].map(i => Math.round(scores.reduce((t, r) => t + r[i], 0) * 10) / 10);

export function cbInit(opts: CBOpts, rng: Rng): CBState {
  const s: CBState = {
    kind: 'callbridge', opts, phase: 'bid', round: 0, dealer: Math.floor(rng() * N), turn: 0,
    hands: [], bids: [], won: [], trick: [], winner: -1, played: [], voids: [], scores: [],
  };
  deal(s, rng);
  return s;
}
function deal(s: CBState, rng: Rng) {
  // Re-deal if somebody has no spade or no picture card (common house rule)
  do {
    const d = shuffle(deck(), rng);
    s.hands = [0, 1, 2, 3].map(i => d.slice(i * 13, i * 13 + 13));
  } while (s.hands.some(h => !h.some(c => suitOf(c) === SPADE) || !h.some(c => rankOf(c) > 10)));
  s.bids = [null, null, null, null]; s.won = [0, 0, 0, 0];
  s.trick = []; s.played = []; s.winner = -1;
  s.voids = s.hands.map(() => [false, false, false, false]);
  s.turn = next(s.dealer); s.phase = 'bid';
}

export function trickWinner(trick: { seat: number; card: Card }[]) {
  let best = trick[0];
  for (const p of trick) {
    const a = suitOf(p.card), b = suitOf(best.card);
    if (a === b ? rankOf(p.card) > rankOf(best.card) : a === SPADE) best = p;
  }
  return best;
}
export function cbLegal(hand: Card[], trick: { seat: number; card: Card }[], mustBeat: boolean): Card[] {
  if (!trick.length) return hand;
  const led = suitOf(trick[0].card), best = trickWinner(trick).card;
  const same = hand.filter(c => suitOf(c) === led);
  if (same.length) {
    if (!mustBeat || suitOf(best) !== led) return same; // already trumped: any card of the suit
    const higher = same.filter(c => rankOf(c) > rankOf(best));
    return higher.length ? higher : same;
  }
  const trumps = hand.filter(c => suitOf(c) === SPADE);
  if (!mustBeat || !trumps.length) return hand;
  const over = suitOf(best) === SPADE ? trumps.filter(c => rankOf(c) > rankOf(best)) : trumps;
  return over.length ? over : hand;
}

export function cbAct(s: CBState, seat: number, a: CBAction): boolean {
  if (seat !== s.turn) return false;
  if (s.phase === 'bid' && a.t === 'bid') {
    if (!Number.isInteger(a.n) || a.n < 1 || a.n > 13) return false;
    s.bids[seat] = a.n;
    s.turn = next(seat);
    if (s.bids.every(b => b !== null)) s.phase = 'play';
    return true;
  }
  if (s.phase === 'play' && a.t === 'play') {
    if (!cbLegal(s.hands[seat], s.trick, s.opts.mustBeat).includes(a.card)) return false;
    if (s.trick.length && suitOf(a.card) !== suitOf(s.trick[0].card)) s.voids[seat][suitOf(s.trick[0].card)] = true;
    s.hands[seat] = s.hands[seat].filter(c => c !== a.card);
    s.trick.push({ seat, card: a.card }); s.played.push(a.card);
    if (s.trick.length < N) s.turn = next(seat);
    else { s.winner = trickWinner(s.trick).seat; s.won[s.winner]++; s.phase = 'trickEnd'; }
    return true;
  }
  return false;
}
/** Moves past trickEnd / roundEnd. */
export function cbAdvance(s: CBState, rng: Rng) {
  if (s.phase === 'trickEnd') {
    s.turn = s.winner; s.trick = []; s.winner = -1;
    if (s.hands[0].length) { s.phase = 'play'; return; }
    s.scores.push(s.bids.map((b, i) => cbScore(b!, s.won[i])));
    s.phase = 'roundEnd';
  } else if (s.phase === 'roundEnd') {
    if (s.round + 1 >= s.opts.rounds) { s.phase = 'over'; return; }
    s.round++; s.dealer = next(s.dealer); deal(s, rng);
  }
}
export const cbScore = (bid: number, won: number) => (won >= bid ? bid + (won - bid) / 10 : -bid);

export function cbView(s: CBState, me: number): CBView {
  const { hands, ...pub } = s;
  return { ...pub, me, hand: hands[me] ?? [], counts: hands.map(h => h.length) };
}

// ---------- Bot + tutor (both only ever see a CBView) ----------
export function estimateBid(hand: Card[]): number {
  let t = 0;
  const spades = hand.filter(c => suitOf(c) === SPADE);
  for (let s = 0; s < 4; s++) {
    const r = hand.filter(c => suitOf(c) === s).map(rankOf);
    if (s === SPADE) {
      if (r.includes(14)) t += 1;
      if (r.includes(13)) t += r.length > 1 ? 0.95 : 0.6;
      if (r.includes(12)) t += r.length > 2 ? 0.8 : 0.4;
      if (r.includes(11) && r.length > 3) t += 0.5;
      t += Math.max(0, r.length - 4) * 0.8;
    } else {
      if (r.includes(14)) t += r.length > 6 ? 0.6 : 0.9;
      if (r.includes(13)) t += r.length === 1 ? 0.25 : r.length > 5 ? 0.45 : 0.7;
      if (r.includes(12) && r.length > 2) t += 0.2;
      if (r.length <= 1 && spades.length >= 3) t += r.length ? 0.4 : 0.9;
    }
  }
  return Math.max(1, Math.min(13, Math.floor(t + 0.15)));
}

/** Fast rule-of-thumb play, used inside simulations. */
function quick(hand: Card[], trick: { seat: number; card: Card }[], mustBeat: boolean, need: number, rng: Rng): Card {
  const legal = cbLegal(hand, trick, mustBeat);
  if (legal.length === 1) return legal[0];
  const low = (cs: Card[]) => cs.reduce((a, b) => (key(b) < key(a) ? b : a));
  const key = (c: Card) => rankOf(c) + (suitOf(c) === SPADE ? 20 : 0);
  if (!trick.length) {
    const aces = legal.filter(c => rankOf(c) === 14 && suitOf(c) !== SPADE);
    if (need > 0 && aces.length) return aces[0];
    return rng() < 0.3 ? legal[Math.floor(rng() * legal.length)] : low(legal);
  }
  const win = legal.filter(c => trickWinner([...trick, { seat: -1, card: c }]).seat === -1);
  if (win.length && need > 0) {
    if (trick.length === 3) return low(win);
    const best = win.reduce((a, b) => (key(b) > key(a) ? b : a));
    return suitOf(best) === SPADE ? low(win) : best;
  }
  const lose = legal.filter(c => !win.includes(c));
  return low(lose.length ? lose : legal);
}

/** Deals the unseen cards at random in a way that fits what everybody has shown so far. */
function guessHands(v: CBView, rng: Rng): Card[][] {
  const seen = new Set([...v.hand, ...v.played]);
  const pool = deck().filter(c => !seen.has(c));
  for (let attempt = 0; attempt < 12; attempt++) {
    const strict = attempt < 11; // last attempt ignores voids rather than failing
    const hands: Card[][] = [[], [], [], []];
    hands[v.me] = [...v.hand];
    const cards = shuffle([...pool], rng);
    const allowed = (c: Card) => [0, 1, 2, 3].filter(i => i !== v.me && (!strict || !v.voids[i][suitOf(c)]));
    if (strict) cards.sort((a, b) => allowed(a).length - allowed(b).length);
    let ok = true;
    for (const c of cards) {
      const free = allowed(c).filter(i => hands[i].length < v.counts[i]);
      if (!free.length) { ok = false; break; }
      let r = rng() * free.reduce((t, i) => t + v.counts[i] - hands[i].length, 0);
      const pick = free.find(i => (r -= v.counts[i] - hands[i].length) < 0) ?? free[free.length - 1];
      hands[pick].push(c);
    }
    if (ok) return hands;
  }
  throw new Error('could not place cards');
}
function playout(v: CBView, hands: Card[][], first: Card, rng: Rng): number {
  const h = hands.map(x => [...x]), won = [...v.won];
  let trick = [...v.trick], turn = v.me, card: Card | null = first;
  while (true) {
    const c: Card = card ?? quick(h[turn], trick, v.opts.mustBeat, v.bids[turn]! - won[turn], rng);
    card = null;
    h[turn].splice(h[turn].indexOf(c), 1);
    trick.push({ seat: turn, card: c });
    if (trick.length === N) { turn = trickWinner(trick).seat; won[turn]++; trick = []; if (!h[turn].length) break; }
    else turn = next(turn);
  }
  const sc = won.map((w, i) => cbScore(v.bids[i]!, w));
  return sc[v.me] - (sc.reduce((a, b) => a + b, 0) - sc[v.me]) / 6;
}
export interface Hint { action: any; title: string; why: string }

export function cbBest(v: CBView, samples: number, rng: Rng): Card {
  const legal = cbLegal(v.hand, v.trick, v.opts.mustBeat);
  if (legal.length === 1) return legal[0];
  const total = legal.map(() => 0);
  for (let i = 0; i < samples; i++) {
    const hands = guessHands(v, rng);
    legal.forEach((c, k) => (total[k] += playout(v, hands, c, rng)));
  }
  let b = 0;
  for (let k = 1; k < legal.length; k++)
    if (total[k] > total[b] + 1e-9 || (Math.abs(total[k] - total[b]) < 1e-9 && rankOf(legal[k]) < rankOf(legal[b]))) b = k;
  return legal[b];
}
export const cbBot = (v: CBView, rng: Rng): CBAction =>
  v.phase === 'bid' ? { t: 'bid', n: estimateBid(v.hand) } : { t: 'play', card: cbBest(v, 12, rng) };

export function cbTutor(v: CBView, rng: Rng): Hint {
  if (v.phase === 'bid') {
    const n = estimateBid(v.hand);
    const sp = v.hand.filter(c => suitOf(c) === SPADE).length;
    const top = v.hand.filter(c => rankOf(c) >= 13).length;
    return { action: { t: 'bid', n }, title: `${bn(n)} কল দাও`, why: `তোমার হাতে স্পেড ${bn(sp)}টা, আর টেক্কা-রাজা মিলে ${bn(top)}টা। এতে ${bn(n)} পিট তোলা নিরাপদ।` };
  }
  const legal = cbLegal(v.hand, v.trick, v.opts.mustBeat);
  const card = cbBest(v, 150, rng);
  const need = v.bids[v.me]! - v.won[v.me], s = suitOf(card);
  const wins = trickWinner([...v.trick, { seat: v.me, card }]).seat === v.me;
  let why: string;
  if (legal.length === 1) why = 'নিয়ম অনুযায়ী এখন শুধু এই তাসটাই ফেলা যাবে।';
  else if (!v.trick.length)
    why = rankOf(card) === 14 ? 'টেক্কা দিয়ে শুরু করো, এই পিট পাওয়ার সুযোগ সবচেয়ে বেশি।'
      : rankOf(card) >= 12 ? `${SUIT_BN[s]}-এ তোমার জোর আছে, তাই এটা দিয়ে চাপ দাও।`
      : 'ছোট তাস দিয়ে শুরু করো, বড় তাসগুলো পরে কাজে লাগবে।';
  else if (wins && v.trick.length === 3) why = 'তুমি শেষে ফেলছ, এই তাসেই পিট তোমার।';
  else if (wins && s === SPADE && suitOf(v.trick[0].card) !== SPADE) why = 'এই রঙ তোমার হাতে নেই, তাই স্পেড দিয়ে কেটে পিট নাও।';
  else if (wins) why = 'এখন পর্যন্ত এটাই সবচেয়ে বড়, পিট পাওয়ার ভালো সুযোগ।';
  else why = 'এই পিট তোমার পাওয়ার কথা না, তাই কম দামের তাস ছেড়ে দাও।';
  if (need > 0) why += ` কল পূরণে আর ${bn(need)} পিট লাগবে।`;
  else why += ' তোমার কল পূরণ হয়ে গেছে।';
  return { action: { t: 'play', card }, title: `${cardBn(card)} ফেলো`, why };
}
