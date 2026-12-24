import { Card, L, Lang2, Rng, SUIT, bn, cardName, deck, rankOf, shuffle, suitOf } from './cards';
import { NOT_NOW, ONLY, guess, mate, next, odds, side, type Lesson, type Look, type Play } from './trick';

// Contract Bridge. A strain is 0 clubs, 1 diamonds, 2 hearts, 3 spades, 4 no trump, lowest to highest.
export interface Contract { level: number; strain: number; by: number; dbl: 0 | 1 | 2 }
export type BRCall = 'pass' | 'x' | 'xx' | { level: number; strain: number };
export interface BRState {
  kind: 'bridge'; rounds: number; phase: 'deal' | 'bid' | 'play' | 'trickEnd' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number; hands: Card[][];
  calls: { seat: number; call: BRCall }[]; contract: Contract | null; dummy: number;
  trick: Play[]; winner: number; played: Card[]; voids: boolean[][]; won: number[]; scores: number[][];
}
export type BRAction = { t: 'call'; call: BRCall } | { t: 'play'; card: Card };
export interface BRView extends Omit<BRState, 'hands'> { me: number; hand: Card[]; counts: number[]; table: Card[] | null } // table = dummy's cards, open after the first lead
export const STRAIN = [2, 3, 1, 0, -1]; // strain -> suit
export const strainName = (s: number): Lang2 => (s === 4 ? L('নো ট্রাম্প', 'No trump') : SUIT[STRAIN[s]]);
const trumpOf = (c: Contract) => STRAIN[c.strain];

export function brInit(rounds: number, rng: Rng): BRState { const s = { kind: 'bridge', rounds, round: 0, dealer: Math.floor(rng() * 4), scores: [] as number[][] } as BRState; deal(s, rng); return s; }
function deal(s: BRState, rng: Rng) {
  const d = shuffle(deck(), rng);
  Object.assign(s, { phase: 'deal', turn: s.dealer, hands: [0, 1, 2, 3].map(i => d.slice(i * 13, i * 13 + 13)), calls: [], contract: null, dummy: -1, trick: [], winner: -1, played: [], voids: [0, 1, 2, 3].map(() => [false, false, false, false]), won: [0, 0, 0, 0] });
}
type Pub = BRState | BRView;
const high = (s: Pub) => s.calls.findLast(c => typeof c.call === 'object') as { seat: number; call: { level: number; strain: number } } | undefined;
export function brMay(s: Pub, seat: number, c: BRCall): boolean {
  if (c === 'pass') return true;
  const h = high(s), last = s.calls.findLast(x => x.call !== 'pass');
  if (c === 'x') return !!h && last === h && side(h.seat) !== side(seat);
  if (c === 'xx') return last?.call === 'x' && side(last.seat) !== side(seat);
  return typeof c === 'object' && c !== null && Number.isInteger(c.level) && c.level >= 1 && c.level <= 7 && Number.isInteger(c.strain) && c.strain >= 0 && c.strain <= 4 && (!h || c.level * 5 + c.strain > h.call.level * 5 + h.call.strain);
}
export function brWinner(trick: Play[], trump: number): Play { return trick.reduce((b, p) => (suitOf(p.card) === suitOf(b.card) ? (rankOf(p.card) > rankOf(b.card) ? p : b) : suitOf(p.card) === trump ? p : b)); }
export const brLegal = (hand: Card[], trick: Play[]) => { const same = trick.length ? hand.filter(c => suitOf(c) === suitOf(trick[0].card)) : []; return same.length ? same : hand; };
/** The declarer also plays the dummy's cards. */
export const brActor = (s: Pub) => (s.phase === 'play' && s.turn === s.dummy ? s.contract!.by : s.phase === 'bid' || s.phase === 'play' ? s.turn : -1);

export function brAct(s: BRState, seat: number, a: BRAction): boolean {
  if (seat !== brActor(s)) return false;
  if (s.phase === 'bid') {
    if (a.t !== 'call' || !brMay(s, seat, a.call)) return false;
    s.calls.push({ seat, call: typeof a.call === 'object' ? { level: a.call.level, strain: a.call.strain } : a.call }); s.turn = next(seat);
    const h = high(s), n = s.calls.length, tail = s.calls.slice(-3).every(c => c.call === 'pass');
    if (!h && n === 4) { s.scores.push([0, 0, 0, 0]); s.phase = 'roundEnd'; } // passed out
    else if (h && n > 3 && tail) {
      const first = s.calls.find(c => typeof c.call === 'object' && side(c.seat) === side(h.seat) && c.call.strain === h.call.strain)!, last = s.calls.findLast(c => c.call !== 'pass')!.call;
      s.contract = { ...h.call, by: first.seat, dbl: last === 'x' ? 1 : last === 'xx' ? 2 : 0 }; s.dummy = mate(first.seat); s.turn = next(first.seat); s.phase = 'play';
    }
    return true;
  }
  const who = s.turn; if (a.t !== 'play' || !brLegal(s.hands[who], s.trick).includes(a.card)) return false;
  if (s.trick.length && suitOf(a.card) !== suitOf(s.trick[0].card)) s.voids[who][suitOf(s.trick[0].card)] = true;
  s.hands[who] = s.hands[who].filter(c => c !== a.card); s.trick.push({ seat: who, card: a.card }); s.played.push(a.card);
  if (s.trick.length < 4) s.turn = next(who); else { s.winner = brWinner(s.trick, trumpOf(s.contract!)).seat; s.won[s.winner]++; s.phase = 'trickEnd'; }
  return true;
}
export const sideTricks = (s: Pub, seat: number) => s.won[seat] + s.won[mate(seat)];
/** Points for the side that did better. Positive = the declarer's side, negative = the defenders. */
export function brScore(c: Contract, tricks: number): number {
  const over = tricks - 6 - c.level, m = [1, 2, 4][c.dbl];
  if (over < 0) { const n = -over; return c.dbl ? -[0, 100, 300, 500][Math.min(3, n)] * (m / 2) - Math.max(0, n - 3) * 300 * (m / 2) : -50 * n; }
  const each = c.strain < 2 ? 20 : 30, base = (each * c.level + (c.strain === 4 ? 10 : 0)) * m;
  return base + (base >= 100 ? 300 : 50) + (c.level === 6 ? 500 : c.level === 7 ? 1000 : 0) + (c.dbl ? 50 * c.dbl + over * 100 * (m / 2) : over * each);
}
export function brAdvance(s: BRState, rng: Rng) {
  if (s.phase === 'deal') s.phase = 'bid';
  else if (s.phase === 'trickEnd') {
    s.turn = s.winner; s.trick = []; s.winner = -1; if (s.hands[0].length) { s.phase = 'play'; return; }
    const by = s.contract!.by, x = brScore(s.contract!, sideTricks(s, by)); s.scores.push([0, 1, 2, 3].map(i => (side(i) === side(by) ? Math.max(0, x) : Math.max(0, -x)))); s.phase = 'roundEnd';
  } else if (s.phase === 'roundEnd') { if (s.round + 1 >= s.rounds) { s.phase = 'over'; return; } s.round++; s.dealer = next(s.dealer); deal(s, rng); }
}
export function brView(s: BRState, me: number): BRView {
  const { hands, ...pub } = s; return { ...pub, me, hand: hands[me] ?? [], counts: hands.map(h => h.length), table: s.dummy >= 0 && s.played.length ? hands[s.dummy] : null };
}

// ---------- Bot + tutors ----------
export const hcp = (h: Card[]) => h.reduce((t, c) => t + Math.max(0, rankOf(c) - 10), 0);
const lens = (h: Card[]) => STRAIN.slice(0, 4).map(s => h.filter(c => suitOf(c) === s).length); // by strain
const calls = (v: BRView, seat: number) => v.calls.filter(c => c.seat === seat && typeof c.call === 'object').map(c => c.call as { level: number; strain: number });
/** Smallest strength and suit length a player has promised so far. */
function shown(v: BRView, seat: number) {
  const len = [0, 0, 0, 0]; let pts = 0; const mine = calls(v, seat); if (!mine.length) return { pts, len, bid: false };
  const before = v.calls.slice(0, v.calls.findIndex(c => c.seat === seat && typeof c.call === 'object')).filter(c => typeof c.call === 'object'), f = mine[0];
  const reply = before.some(c => c.seat === mate(seat)), over = before.length > 0 && !reply;
  if (reply) pts = f.level === 1 ? 6 : f.level === 2 ? 8 : 11; else if (over) pts = f.level === 1 ? 8 : 11; else pts = f.strain === 4 ? (f.level === 1 ? 15 : 20) : f.level === 1 ? 12 : f.level === 2 ? 6 : 7;
  mine.forEach((c, i) => { if (c.strain < 4) len[c.strain] = Math.max(len[c.strain] + (i && len[c.strain] ? 1 : 0), reply ? 4 : over ? 5 : c.level > 1 && !i ? 6 : c.strain >= 2 ? 5 : 3); });
  return { pts: pts + (mine.length > 1 ? 1 : 0), len, bid: true };
}
function chooseCall(v: BRView): { call: BRCall; why: Lang2 } {
  const p = hcp(v.hand), l = lens(v.hand), long = [3, 2, 1, 0].reduce((a, b) => (l[b] > l[a] ? b : a)), even = Math.min(...l) >= 2 && l.filter(x => x === 2).length <= 1, h = high(v), pal = shown(v, mate(v.me)), foe = h && side(h.seat) !== side(v.me);
  const say = (level: number, strain: number, bnT: string, enT: string) => (brMay(v, v.me, { level, strain }) ? { call: { level, strain } as BRCall, why: L(bnT, enT) } : null);
  const least = (strain: number) => (h ? h.call.level + (h.call.strain >= strain ? 1 : 0) : 1), P = bn(p), pass = (b: string, e: string) => ({ call: 'pass' as BRCall, why: L(b, e) });
  if (pal.bid) {
    // Partner has spoken: add both hands together and look for the right level
    const tot = p + pal.pts, fit = [3, 2].find(s => l[s] + pal.len[s] >= 8 && pal.len[s] > 0) ?? [1, 0].find(s => l[s] + pal.len[s] >= 8 && pal.len[s] > 2), strain = fit ?? 4, mine = calls(v, v.me).length;
    const goal = tot >= 37 ? 7 : tot >= 33 ? 6 : tot >= 25 ? (strain >= 2 && strain < 4 ? 4 : strain === 4 ? 3 : tot >= 28 ? 5 : 3) : tot >= 22 ? (strain === 4 ? 2 : 3) : fit !== undefined && p >= 6 ? 2 : 0;
    const T = bn(tot), at = Math.max(goal, least(strain));
    if (!mine && p >= 6 && fit === undefined) { const s = [2, 3, 1, 0].find(x => l[x] >= (least(x) > 1 ? 5 : 4) && !pal.len[x] && (least(x) === 1 || p >= 10)); if (s !== undefined && least(s) <= 2) { const r = say(least(s), s, `হাতে ${P} পয়েন্ট আর নতুন রঙ আছে, সঙ্গীকে সেটা জানাও।`, `You have ${p} points and a new suit. Tell your partner.`); if (r) return r; } }
    if (goal && at <= goal && !(h && side(h.seat) === side(v.me) && h.call.strain === strain && h.call.level >= goal)) { const r = say(goal, strain, `তোমার ${P} আর সঙ্গীর কমপক্ষে ${bn(pal.pts)}, মোট ${T}। ${strain < 4 ? 'রঙও মিলেছে' : 'রঙ মেলেনি, তাই নো ট্রাম্প'}।`, `Your ${p} and partner's ${pal.pts} or more make ${tot}. ${strain < 4 ? 'The suit fits too' : 'No suit fits, so no trump'}.`); if (r) return r; }
    if (!mine && p >= 6 && !foe && h && h.call.level === 1 && h.call.strain < 4) { const r = say(1, 4, `${P} পয়েন্ট আছে কিন্তু রঙ মেলেনি, তাই ১ নো ট্রাম্প।`, `${p} points but no fit, so one no trump.`); if (r) return r; }
    if (foe && h.call.level >= 4 && tot >= 24 && brMay(v, v.me, 'x')) return { call: 'x', why: L('ওরা অনেক উপরে উঠেছে, আর শক্তি তোমাদের দিকে। ডাবল দাও।', 'They have gone too high and you two hold the strength. Double.') };
    return pass(`মোট ${T} পয়েন্ট, এর উপরে গেলে ঝুঁকি বেশি।`, `About ${tot} together. Going higher is too risky.`);
  }
  if (!h) { // opening
    if (even && p >= 15 && p <= 17) { const r = say(1, 4, `${P} পয়েন্ট আর চার রঙই সমান, এটাই ১ নো ট্রাম্পের হাত।`, `${p} points and an even hand: a perfect one no trump.`); if (r) return r; }
    if (even && p >= 20) { const r = say(2, 4, `${P} পয়েন্ট, খুব জোরের হাত।`, `${p} points, a very strong hand.`); if (r) return r; }
    if (p >= 12) { const s = l[3] >= 5 ? 3 : l[2] >= 5 ? 2 : l[1] >= l[0] ? 1 : 0, r = say(1, s, `${P} পয়েন্ট আছে, ১২ হলেই শুরু করা যায়। এটা তোমার ভালো রঙ।`, `${p} points. Twelve is enough to open, and this is your best suit.`); if (r) return r; }
    if (p >= 6 && l[long] >= 6 && long > 0) { const r = say(2, long, 'পয়েন্ট কম কিন্তু লম্বা রঙ, ওদের পথ আটকাতে ২ থেকে শুরু।', 'Few points but a long suit. Open at two to get in their way.'); if (r) return r; }
    return pass(`${P} পয়েন্ট, শুরু করতে ১২ লাগে।`, `${p} points. You need about 12 to open.`);
  }
  if (foe && l[long] >= 5 && !calls(v, v.me).length) { const n = least(long); if ((n === 1 && p >= 8) || (n === 2 && p >= 11 && (l[long] >= 6 || p >= 13))) { const r = say(n, long, `${P} পয়েন্ট আর ৫টা বা বেশি ${strainName(long).bn}, ওদের মাঝে ঢুকে পড়ো।`, `${p} points and five or more ${strainName(long).en}. Step in.`); if (r) return r; } }
  return pass(`${P} পয়েন্টে এখন ঢোকার দরকার নেই।`, `With ${p} points there is no reason to step in now.`);
}
function quick(hand: Card[], trick: Play[], seat: number, trump: number): Card {
  const legal = brLegal(hand, trick); if (legal.length === 1) return legal[0];
  const k = (c: Card) => rankOf(c) + (suitOf(c) === trump ? 15 : 0), low = (cs: Card[]) => cs.reduce((a, b) => (k(b) < k(a) ? b : a));
  if (!trick.length) { const top = legal.find(c => rankOf(c) === 14 && suitOf(c) !== trump); if (top !== undefined) return top; const n = (s: number) => hand.filter(c => suitOf(c) === s).length; return legal.reduce((a, b) => (n(suitOf(b)) - rankOf(b) / 20 > n(suitOf(a)) - rankOf(a) / 20 ? b : a)); }
  const w = brWinner(trick, trump), wins = legal.filter(c => brWinner([...trick, { seat, card: c }], trump).seat === seat);
  if (!wins.length || (side(w.seat) === side(seat) && (trick.length === 3 || rankOf(w.card) >= 12))) return low(legal);
  return trick.length >= 2 ? low(wins) : rankOf(wins.reduce((a, b) => (k(b) > k(a) ? b : a))) >= 13 ? wins.reduce((a, b) => (k(b) > k(a) ? b : a)) : low(legal);
}
/** Works for your own hand and, as declarer, for the dummy's. */
export function brLook(v: BRView, samples: number, rng: Rng): Look[] {
  const c = v.contract!, trump = trumpOf(c), who = v.turn, from = who === v.me ? v.hand : v.table!, looks: Look[] = brLegal(from, v.trick).map(card => ({ card, take: 0, make: 0, value: 0 }));
  const known = [0, 1, 2, 3].map(i => (i === v.me ? v.hand : i === v.dummy && v.table ? v.table : null)), seen = new Set([...v.played, ...known.flatMap(k => k ?? [])]), pool = deck().filter(x => !seen.has(x)), us = side(v.me), decl = side(c.by), had = sideTricks(v, c.by), goal = 6 + c.level;
  for (let k = 0; k < samples; k++) {
    const hands = guess(known, v.counts, pool, v.voids, rng);
    for (const l of looks) {
      const h = hands.map(x => [...x]); let trick = [...v.trick], turn = who, first: Card | null = l.card, took: boolean | null = null, n = had;
      while (h.some(x => x.length)) {
        const x: Card = first ?? quick(h[turn], trick, turn, trump); first = null; h[turn].splice(h[turn].indexOf(x), 1); trick.push({ seat: turn, card: x });
        if (trick.length < 4) { turn = next(turn); continue; }
        turn = brWinner(trick, trump).seat; took ??= side(turn) === us; if (side(turn) === decl) n++; trick = [];
      }
      const good = (n >= goal) === (us === decl); l.take += +took! / samples; l.make += +good / samples; l.value += (+good + ((us === decl ? n : 13 - n) / 13) * 0.8) / samples;
    }
  }
  return looks.sort((a, b) => (Math.abs(a.value - b.value) > 1e-9 ? b.value - a.value : rankOf(a.card) - rankOf(b.card)));
}
export function brBot(v: BRView, rng: Rng): BRAction {
  if (v.phase === 'bid') return { t: 'call', call: chooseCall(v).call };
  const legal = brLegal(v.turn === v.me ? v.hand : v.table!, v.trick);
  return { t: 'play', card: legal.length === 1 ? legal[0] : brLook(v, 10, rng)[0].card };
}
export const callName = (c: BRCall): Lang2 => (c === 'pass' ? L('পাস', 'Pass') : c === 'x' ? L('ডাবল', 'Double') : c === 'xx' ? L('রি-ডাবল', 'Redouble') : L(`${bn(c.level)} ${strainName(c.strain).bn}`, `${c.level} ${strainName(c.strain).en}`));
export function brTeach(v: BRView, rng: Rng): Lesson {
  if (v.phase === 'bid') { const { call, why } = chooseCall(v), n = callName(call); return { action: { t: 'call', call }, title: call === 'pass' ? L('পাস দাও', 'Pass') : L(`${n.bn} ডাকো`, `Bid ${n.en}`), lines: [L(`তোমার হাতে ${bn(hcp(v.hand))} পয়েন্ট (টেক্কা ৪, রাজা ৩, রানি ২, গোলাম ১)।`, `You hold ${hcp(v.hand)} points (ace 4, king 3, queen 2, jack 1).`), why, ...(typeof call === 'object' ? [L(`ফল: জিতলে দুজনে মিলে ${bn(call.level + 6)} পিট নিতে হবে।`, `Result: if it stands, you two must take ${call.level + 6} tricks.`)] : [])] }; }
  const looks = brLook(v, 110, rng), b = looks[0].card;
  return { action: { t: 'play', card: b }, title: v.turn === v.me ? L(`${cardName(b).bn} ফেলো`, `Play the ${cardName(b).en}`) : L(`ডামি থেকে ${cardName(b).bn}`, `${cardName(b).en} from dummy`), lines: brExplain(v, b, looks), looks };
}
const PLAN_D = L('কন্ট্রাক্ট হওয়ার সম্ভাবনা', 'to make the contract'), PLAN_F = L('ওদের আটকানোর সম্ভাবনা', 'to beat the contract');
export function brExplain(v: BRView, card: Card, looks: Look[]): Lang2[] {
  const me = looks.find(l => l.card === card); if (!me) return [NOT_NOW];
  const c = v.contract!, t = trumpOf(c), w = v.trick.length ? brWinner(v.trick, t) : null, ours = w && side(w.seat) === side(v.me), takes = w && brWinner([...v.trick, { seat: v.turn, card }], t).seat === v.turn, us = side(v.me) === side(c.by), need = 6 + c.level - sideTricks(v, c.by), out: Lang2[] = [];
  if (looks.length === 1) out.push(ONLY);
  else if (!w) out.push(rankOf(card) === 14 ? L('টেক্কা দিয়ে শুরু, কেউ তুরুপ না করলে পিট নিশ্চিত।', 'Leading an ace. Unless it is trumped, the trick is sure.') : suitOf(card) === t ? L('রঙ টেনে নিলে ওরা পরে তুরুপ করতে পারবে না।', 'Drawing trumps stops them from ruffing later.') : L('এই রঙে তোমাদের তাস বেশি, ছোট তাসগুলোও পরে পিট হতে পারে।', 'You are long here, so even the small cards may become tricks.'));
  else if (ours && !takes) out.push(L('পিট তোমাদের দিকেই আছে, তাই ছোট তাস দাও।', 'Your side already has it, so play low.'));
  else if (takes) out.push(v.trick.length === 3 ? L('সবার শেষে ফেলছ, এই তাসেই পিট নিশ্চিত।', 'You are last, so this takes the trick for certain.') : L(`এখন এটাই সবচেয়ে বড়, পরে আরও ${bn(3 - v.trick.length)} জন ফেলবে।`, `Highest so far, with ${3 - v.trick.length} still to play.`));
  else out.push(L('এই পিট ধরা যাচ্ছে না, তাই কম দরকারি তাস ছাড়ো।', 'You cannot win this one, so let go of something you do not need.'));
  return [...out, ...odds(me, looks, us ? PLAN_D : PLAN_F, cardName), need > 0 ? L(us ? `কন্ট্রাক্টে আর ${bn(need)} পিট লাগবে।` : `ওদের আর ${bn(need)} পিট লাগবে।`, us ? `You need ${need} more trick${need > 1 ? 's' : ''}.` : `They need ${need} more trick${need > 1 ? 's' : ''}.`) : L('কন্ট্রাক্ট হয়ে গেছে, এখন বাড়তি পিট।', 'The contract is made. These are extra tricks.')];
}
export function brIdea(v: BRView): Lang2 {
  if (v.phase === 'bid') return L(`তোমার ${bn(hcp(v.hand))} পয়েন্ট। সঙ্গী কী বলেছে মিলিয়ে ভাবো, দুজনে ২৫ হলে গেমের কথা ভাবা যায়।`, `You hold ${hcp(v.hand)} points. Add what your partner showed. Around 25 together is enough for game.`);
  if (v.turn === v.dummy) return L('ডামির তাস আর তোমার তাস একসাথে দেখো। কোন হাতে পিট জিতলে পরে সুবিধা?', 'Look at both hands together. In which one do you want to win?');
  if (!v.trick.length) return L('কোন রঙে তোমাদের দুজনের জোর বেশি, সেটা মনে করো।', 'Remember which suit you two are strong in.');
  return side(brWinner(v.trick, trumpOf(v.contract!)).seat) === side(v.me) ? L('পিট তোমাদের দিকে। বড় তাস বাঁচানো যায় কি?', 'Your side is winning it. Can you save a big card?') : L('ওরা এগিয়ে। ধরার মতো তাস আছে, নাকি পরের জন্য রাখবে?', 'They are ahead. Win it now, or save your card for later?');
}
