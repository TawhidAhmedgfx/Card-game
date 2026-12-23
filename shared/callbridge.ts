import { Card, L, Lang2, Rng, SPADE, SUIT, bn, cardName, deck, rankOf, shuffle, suitOf } from './cards';

export interface CBOpts { rounds: number; mustBeat: boolean }
export interface CBState {
  kind: 'callbridge'; opts: CBOpts;
  phase: 'deal' | 'bid' | 'play' | 'trickEnd' | 'roundEnd' | 'over';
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
    kind: 'callbridge', opts, phase: 'deal', round: 0, dealer: Math.floor(rng() * N), turn: 0,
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
  s.turn = next(s.dealer); s.phase = 'deal';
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
/** Moves past the deal, a finished trick or a finished round. */
export function cbAdvance(s: CBState, rng: Rng) {
  if (s.phase === 'deal') s.phase = 'bid';
  else if (s.phase === 'trickEnd') {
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
/** Plays one imagined game to the end, starting with `first`. */
function playout(v: CBView, hands: Card[][], first: Card, rng: Rng) {
  const h = hands.map(x => [...x]), won = [...v.won];
  let trick = [...v.trick], turn = v.me, card: Card | null = first, took: boolean | null = null;
  while (true) {
    const c: Card = card ?? quick(h[turn], trick, v.opts.mustBeat, v.bids[turn]! - won[turn], rng);
    card = null;
    h[turn].splice(h[turn].indexOf(c), 1);
    trick.push({ seat: turn, card: c });
    if (trick.length === N) { turn = trickWinner(trick).seat; took ??= turn === v.me; won[turn]++; trick = []; if (!h[turn].length) break; }
    else turn = next(turn);
  }
  const sc = won.map((w, i) => cbScore(v.bids[i]!, w));
  return { took: took!, made: won[v.me] >= v.bids[v.me]!, value: sc[v.me] - (sc.reduce((a, b) => a + b, 0) - sc[v.me]) / 6 };
}
export interface Look { card: Card; take: number; make: number; value: number }
/** For every card you may play: chance to take this trick, chance to make your call, and overall worth. Best first. */
export function cbLook(v: CBView, samples: number, rng: Rng): Look[] {
  const looks = cbLegal(v.hand, v.trick, v.opts.mustBeat).map(card => ({ card, take: 0, make: 0, value: 0 }));
  for (let i = 0; i < samples; i++) {
    const hands = guessHands(v, rng);
    for (const l of looks) { const r = playout(v, hands, l.card, rng); l.take += +r.took / samples; l.make += +r.made / samples; l.value += r.value / samples; }
  }
  return looks.sort((a, b) => (Math.abs(a.value - b.value) > 1e-9 ? b.value - a.value : rankOf(a.card) - rankOf(b.card)));
}
export const cbBot = (v: CBView, rng: Rng): CBAction => {
  if (v.phase === 'bid') return { t: 'bid', n: estimateBid(v.hand) };
  const legal = cbLegal(v.hand, v.trick, v.opts.mustBeat);
  return { t: 'play', card: legal.length === 1 ? legal[0] : cbLook(v, 12, rng)[0].card };
};

// ---------- Tutor ----------
export interface Lesson { action: any; title: Lang2; lines: Lang2[]; looks?: Look[] }
const pct = (x: number) => Math.round(x * 100);

/** Training: says what to do, why, and what it leads to. */
export function cbTeach(v: CBView, rng: Rng): Lesson {
  if (v.phase === 'bid') {
    const n = estimateBid(v.hand), sp = v.hand.filter(c => suitOf(c) === SPADE).length, top = v.hand.filter(c => rankOf(c) >= 13).length;
    return { action: { t: 'bid', n }, title: L(`${bn(n)} কল দাও`, `Call ${n}`), lines: [
      L(`তোমার স্পেড ${bn(sp)}টা, টেক্কা-রাজা ${bn(top)}টা। টেক্কা প্রায় নিশ্চিত পিট, আর ৪টার বেশি স্পেড থাকলে বাড়তি পিট আসে।`, `You hold ${sp} spade${sp === 1 ? '' : 's'} and ${top} high card${top === 1 ? '' : 's'} (ace or king). An ace is almost a sure trick, and every spade past the fourth adds one.`),
      L(`ফল: কল পূরণ হলে +${bn(n)}, না হলে -${bn(n)}।`, `Result: make it and score +${n}, miss it and lose ${n}.`)] };
  }
  const looks = cbLook(v, 160, rng), best = looks[0].card;
  return { action: { t: 'play', card: best }, title: L(`${cardName(best).bn} ফেলো`, `Play the ${cardName(best).en}`), lines: cbExplain(v, best, looks), looks };
}
/** What happens if you play this card. Works for any card in the hand, not only the best one. */
export function cbExplain(v: CBView, card: Card, looks: Look[]): Lang2[] {
  const me = looks.find(l => l.card === card);
  if (!me) return [L('নিয়মে এই তাস এখন দেওয়া যাবে না। প্রথমে যে রঙ পড়েছে সেটাই দিতে হবে।', 'The rules do not allow this card now. You have to follow the suit that was led.')];
  const need = v.bids[v.me]! - v.won[v.me], s = suitOf(card), led = v.trick.length ? suitOf(v.trick[0].card) : s, above = 14 - rankOf(card), after = 3 - v.trick.length;
  const wins = trickWinner([...v.trick, { seat: v.me, card }]).seat === v.me, out: Lang2[] = [];
  if (looks.length === 1) out.push(L('নিয়ম অনুযায়ী এখন শুধু এই তাসটাই ফেলা যায়।', 'This is the only card the rules allow right now.'));
  else if (!v.trick.length) out.push(
    rankOf(card) === 14 && s !== SPADE ? L('এই রঙে টেক্কার চেয়ে বড় কিছু নেই। কেউ তুরুপ না করলে পিট তোমার।', 'Nothing beats the ace in this suit. Unless someone trumps it, the trick is yours.')
      : s === SPADE ? L('স্পেড দিয়ে শুরু করলে সবার তুরুপ বের হয়ে আসে, পরে তোমার বড় তাস নিরাপদ হয়।', 'Leading spades pulls trumps out of everyone, so your big cards are safer later.')
      : rankOf(card) >= 11 ? L(`বড় তাস দিয়ে শুরু। এর উপরে আরও ${bn(above)}টা তাস আছে, কারও হাতে থাকলে পিট হারাবে।`, `You are leading high. ${above} bigger card${above > 1 ? 's' : ''} could still beat it.`)
      : L('ছোট তাসে শুরু করলে অন্যরা বড় তাস খরচ করে, তোমারগুলো পরের জন্য থাকে।', 'Leading low makes others spend big cards and keeps yours for later.'));
  else if (wins && after === 0) out.push(L('তুমি সবার শেষে ফেলছ, তাই এই তাসেই পিট নিশ্চিত তোমার।', 'You are last to play, so this card takes the trick for certain.'));
  else if (wins && s === SPADE && led !== SPADE) out.push(L(`${SUIT[led].bn} তোমার হাতে নেই, তাই স্পেড দিয়ে তুরুপ। কেউ বড় স্পেড দিলেই শুধু হারবে।`, `You have no ${SUIT[led].en}, so you trump with a spade. Only a bigger spade can beat you.`));
  else if (wins) out.push(L(`এখন পর্যন্ত এটাই সবচেয়ে বড়। তবে তোমার পরে আরও ${bn(after)} জন ফেলবে।`, `This is the highest so far, but ${after} more will play after you.`));
  else out.push(L('এই তাসে পিট হবে না। তাই কাজে কম লাগে এমন তাস ছাড়াই ভালো।', 'This card cannot win the trick, so give away something you do not need.'));
  out.push(L(`ফল: পিট পাওয়ার সম্ভাবনা ${bn(pct(me.take))}%, কল পূরণ হওয়ার সম্ভাবনা ${bn(pct(me.make))}%।`, `Result: ${pct(me.take)}% to take this trick, ${pct(me.make)}% to make your call.`));
  if (looks[0].card !== card && looks[0].value - me.value > 0.12) out.push(L(`${cardName(looks[0].card).bn} দিলে কল পূরণের সম্ভাবনা ${bn(pct(looks[0].make))}% হতো।`, `The ${cardName(looks[0].card).en} would make it ${pct(looks[0].make)}%.`));
  else out.push(need > 0 ? L(`কল পূরণে আর ${bn(need)} পিট লাগবে।`, `You still need ${need} more trick${need > 1 ? 's' : ''}.`) : L('তোমার কল হয়ে গেছে, এখন প্রতি পিটে শুধু ০.১ বাড়ে।', 'Your call is made. Each extra trick only adds 0.1.'));
  return out;
}
/** Real matches: a nudge about how to think, never which card. */
export function cbIdea(v: CBView): Lang2 {
  if (v.phase === 'bid') {
    const n = estimateBid(v.hand), a = Math.max(1, n - 1);
    return L(`বড় তাস আর স্পেড গুনে দেখো। মোটামুটি ${bn(a)} থেকে ${bn(n + 1)} এর মধ্যে ভাবো।`, `Count your big cards and spades. Think somewhere between ${a} and ${n + 1}.`);
  }
  const legal = cbLegal(v.hand, v.trick, v.opts.mustBeat), need = v.bids[v.me]! - v.won[v.me];
  if (!v.trick.length) return need > 0 ? L('এখনো পিট দরকার। যে রঙে তোমার জোর বেশি, সেটা দিয়ে শুরুর কথা ভাবো।', 'You still need tricks. Think about leading your strongest suit.') : L('কল হয়ে গেছে। এখন ঝুঁকি কম নিলেই চলে।', 'Your call is made. No need to take risks now.');
  if (legal.length === 1) return L('এখানে ভাবার কিছু নেই, নিয়মে একটাই পথ।', 'Nothing to decide here, the rules leave one way.');
  const can = legal.some(c => trickWinner([...v.trick, { seat: v.me, card: c }]).seat === v.me), led = suitOf(v.trick[0].card);
  if (!can) return L('এই পিট ধরা কঠিন। কোন তাসটা পরে কম কাজে লাগবে ভাবো।', 'This trick is hard to win. Which card will you miss the least?');
  if (!legal.some(c => suitOf(c) === led)) return L('এই রঙ তোমার নেই। তুরুপ করবে নাকি বাঁচিয়ে রাখবে, ভেবে দেখো।', 'You are out of this suit. Trump it, or save your spades?');
  return need > 0 ? L('পিট ধরার সুযোগ আছে। কত বড় তাস খরচ করা দরকার, সেটা ভাবো।', 'You can win this one. How big a card is it worth?') : L('পিট না নিলেও চলে। বড় তাস ছাড়ার ভালো সময় কিনা দেখো।', 'You do not need this trick. Is it a good time to let go of a big card?');
}
