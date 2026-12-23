import { Card, L, Lang2, Rng, bn, deck, rankOf, shuffle, suitOf } from './cards';
import type { Lesson } from './callbridge';

// Points only. There is no money anywhere in this game.
export interface TPOpts { rounds: number; boot: number; start: number }
/** The last thing a player did, shown beside them. */
export interface Note { k: 'see' | 'pack' | 'blind' | 'chaal' | 'side' | 'sideNo' | 'sideLost' | 'show' | 'all'; n?: number }
export interface TPState {
  kind: 'teenpatti'; opts: TPOpts;
  phase: 'deal' | 'bet' | 'side' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number; stake: number; pot: number;
  chips: number[]; hands: Card[][]; seen: boolean[]; folded: boolean[]; sitting: boolean[]; // sitting = dealt in this round
  side: { from: number; to: number } | null; peeks: [number, number][];
  last: (Note | null)[]; result: { winners: number[]; open: boolean; pot: number } | null;
}
export type TPAction =
  | { t: 'see' } | { t: 'fold' } | { t: 'bet'; dbl: boolean } | { t: 'side' } | { t: 'reply'; ok: boolean } | { t: 'show' } | { t: 'allin' };
export interface TPView extends Omit<TPState, 'hands'> { me: number; hands: (Card[] | null)[] }

/** Bigger is better: trail > pure sequence > sequence > colour > pair > high card. */
export function tpRank(h: Card[]): number {
  const r = h.map(rankOf).sort((a, b) => b - a);
  const flush = h.every(c => suitOf(c) === suitOf(h[0]));
  const wheel = r[0] === 14 && r[1] === 3 && r[2] === 2;
  const seq = (r[0] - r[1] === 1 && r[1] - r[2] === 1) || wheel;
  let cat = 0, k = r;
  if (r[0] === r[2]) cat = 5;
  else if (seq) { cat = flush ? 4 : 3; k = [wheel ? 13.5 : r[0], 0, 0]; } // A-2-3 is second to A-K-Q
  else if (flush) cat = 2;
  else if (r[0] === r[1] || r[1] === r[2]) { cat = 1; k = [r[1], r[1], r[0] === r[1] ? r[2] : r[0]]; }
  return cat * 1e6 + k[0] * 1e4 + k[1] * 100 + k[2];
}
export const TP_NAMES = [L('হাই কার্ড', 'High card'), L('জোড়া', 'Pair'), L('কালার', 'Colour'), L('রান', 'Sequence'), L('পিওর রান', 'Pure sequence'), L('ট্রয়', 'Trail')];
export const tpName = (h: Card[]) => TP_NAMES[Math.floor(tpRank(h) / 1e6)];

export const tpActive = (s: { sitting: boolean[]; folded: boolean[] }) =>
  s.sitting.map((x, i) => (x && !s.folded[i] ? i : -1)).filter(i => i >= 0);
const nextActive = (s: TPState, from: number, step = 1) => {
  const n = s.chips.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + step * k) % n) + n) % n;
    if (s.sitting[i] && !s.folded[i]) return i;
  }
  return from;
};

export function tpInit(n: number, opts: TPOpts, rng: Rng): TPState {
  const s: TPState = {
    kind: 'teenpatti', opts, phase: 'deal', round: 0, dealer: Math.floor(rng() * n), turn: 0, stake: opts.boot, pot: 0,
    chips: Array(n).fill(opts.start), hands: [], seen: [], folded: [], sitting: [], side: null, peeks: [], last: [], result: null,
  };
  deal(s, rng);
  return s;
}
function deal(s: TPState, rng: Rng) {
  const n = s.chips.length, d = shuffle(deck(), rng);
  s.sitting = s.chips.map(c => c >= s.opts.boot);
  s.hands = s.chips.map((_, i) => (s.sitting[i] ? d.slice(i * 3, i * 3 + 3) : []));
  s.seen = Array(n).fill(false); s.folded = Array(n).fill(false); s.last = Array(n).fill(null);
  s.side = null; s.peeks = []; s.result = null; s.stake = s.opts.boot; s.pot = 0;
  s.sitting.forEach((x, i) => { if (x) { s.chips[i] -= s.opts.boot; s.pot += s.opts.boot; } });
  s.turn = nextActive(s, s.dealer); s.phase = 'deal';
}
function finish(s: TPState, winners: number[], open: boolean) {
  const share = Math.floor(s.pot / winners.length);
  winners.forEach((w, i) => (s.chips[w] += share + (i === 0 ? s.pot - share * winners.length : 0)));
  s.result = { winners, open, pot: s.pot }; s.phase = 'roundEnd'; s.side = null;
}
function showdown(s: TPState) {
  const a = tpActive(s), best = Math.max(...a.map(i => tpRank(s.hands[i])));
  finish(s, a.filter(i => tpRank(s.hands[i]) === best), true);
}
const pay = (s: TPState, i: number, n: number) => { s.chips[i] -= n; s.pot += n; };
/** Cost of the smallest bet. Seen players pay twice what blind players pay. */
export const tpCost = (s: { seen: boolean[]; stake: number }, i: number) => (s.seen[i] ? 2 : 1) * s.stake;
const maxStake = (o: TPOpts) => o.boot * 32;
const potLimit = (o: TPOpts) => o.boot * 150;

export function tpOptions(s: Omit<TPState, 'hands'>, i: number) {
  const act = tpActive(s), cost = tpCost(s, i), prev = prevActive(s, i);
  const mine = s.phase === 'bet' && s.turn === i, can = s.chips[i] >= cost;
  return {
    cost, see: s.phase === 'bet' && act.includes(i) && !s.seen[i], fold: mine, bet: mine && can,
    dbl: mine && s.chips[i] >= cost * 2 && s.stake * 2 <= maxStake(s.opts),
    show: mine && can && act.length === 2,
    side: mine && can && act.length > 2 && s.seen[i] && s.seen[prev],
    allin: mine && !can, reply: s.phase === 'side' && s.side?.to === i,
  };
}
function prevActive(s: Omit<TPState, 'hands'>, i: number) { return nextActive(s as TPState, i, -1); }

export function tpAct(s: TPState, i: number, a: TPAction): boolean {
  const o = tpOptions(s, i);
  if (a.t === 'see') { if (!o.see) return false; s.seen[i] = true; s.last[i] = { k: 'see' }; return true; }
  if (a.t === 'reply') {
    if (!o.reply) return false;
    const { from, to } = s.side!;
    s.side = null; s.phase = 'bet';
    if (a.ok) {
      s.peeks.push([from, to]);
      // On a tie the player who asked loses
      const loser = tpRank(s.hands[from]) > tpRank(s.hands[to]) ? to : from;
      s.folded[loser] = true; s.last[loser] = { k: 'sideLost' };
    } else s.last[to] = { k: 'sideNo' };
    pass(s, from); return true;
  }
  if (a.t === 'fold') {
    if (!o.fold) return false;
    s.folded[i] = true; s.last[i] = { k: 'pack' }; pass(s, i); return true;
  }
  if (a.t === 'bet') {
    if (!(a.dbl ? o.dbl : o.bet)) return false;
    const n = o.cost * (a.dbl ? 2 : 1);
    pay(s, i, n); if (a.dbl) s.stake *= 2;
    s.last[i] = { k: s.seen[i] ? 'chaal' : 'blind', n }; pass(s, i); return true;
  }
  if (a.t === 'side') {
    if (!o.side) return false;
    pay(s, i, o.cost); s.last[i] = { k: 'side' };
    s.side = { from: i, to: prevActive(s, i) }; s.phase = 'side'; return true;
  }
  if (a.t === 'show') {
    if (!o.show) return false;
    const other = tpActive(s).find(x => x !== i)!;
    pay(s, i, o.cost); s.last[i] = { k: 'show' };
    finish(s, [tpRank(s.hands[i]) > tpRank(s.hands[other]) ? i : other], true); return true;
  }
  if (a.t === 'allin') { if (!o.allin) return false; pay(s, i, s.chips[i]); s.last[i] = { k: 'all' }; showdown(s); return true; }
  return false;
}
function pass(s: TPState, from: number) {
  const a = tpActive(s);
  if (a.length === 1) return finish(s, a, false);
  if (s.pot >= potLimit(s.opts)) return showdown(s);
  s.turn = nextActive(s, from);
}
export function tpAdvance(s: TPState, rng: Rng) {
  if (s.phase === 'deal') { s.phase = 'bet'; return; }
  if (s.phase !== 'roundEnd') return;
  if (s.round + 1 >= s.opts.rounds || s.chips.filter(c => c >= s.opts.boot).length < 2) { s.phase = 'over'; return; }
  s.round++;
  const n = s.chips.length;
  do s.dealer = (s.dealer + 1) % n; while (s.chips[s.dealer] < s.opts.boot);
  deal(s, rng);
}
/** Your own cards stay hidden from you too until you choose to look. */
export function tpView(s: TPState, me: number): TPView {
  const showAll = (s.phase === 'roundEnd' || s.phase === 'over') && s.result?.open;
  const hands = s.hands.map((h, i) => {
    if (i === me && (s.seen[i] || s.phase === 'roundEnd' || s.phase === 'over')) return h;
    if (showAll && s.sitting[i] && !s.folded[i]) return h;
    return s.peeks.some(([a, b]) => (a === me && b === i) || (b === me && a === i)) ? h : null;
  });
  return { ...s, me, hands };
}

// ---------- Bot + tutor ----------
function winChance(mine: Card[], rivals: number, samples: number, rng: Rng) {
  const rest = deck().filter(c => !mine.includes(c)), my = tpRank(mine);
  let w = 0;
  for (let k = 0; k < samples; k++) {
    for (let j = 0; j < rivals * 3; j++) { const x = j + Math.floor(rng() * (rest.length - j)); [rest[j], rest[x]] = [rest[x], rest[j]]; }
    let ok = true;
    for (let r = 0; r < rivals && ok; r++) ok = my > tpRank(rest.slice(r * 3, r * 3 + 3));
    if (ok) w++;
  }
  return w / samples;
}
export function tpBot(v: TPView, rng: Rng): TPAction {
  const o = tpOptions(v, v.me), hand = v.hands[v.me];
  if (o.reply) return { t: 'reply', ok: rng() < 0.7 };
  if (!v.seen[v.me]) {
    if (o.see && (v.stake > v.opts.boot || rng() < 0.4)) return { t: 'see' };
    return o.bet ? { t: 'bet', dbl: false } : { t: 'allin' };
  }
  const rivals = tpActive(v).length - 1, p = winChance(hand!, rivals, 60, rng), fair = 1 / (rivals + 1);
  if (o.allin) return p > 0.45 ? { t: 'allin' } : { t: 'fold' };
  if (p < fair * 0.75 && rng() > 0.08) return { t: 'fold' };
  if (o.show && (p < 0.72 || v.pot > v.opts.boot * 60)) return { t: 'show' };
  if (o.side && p < 0.6 && rng() < 0.4) return { t: 'side' };
  return { t: 'bet', dbl: o.dbl && p > 0.75 && rng() < 0.5 };
}
/** Training: what to do, why, and what each choice leads to. */
export function tpTeach(v: TPView, rng: Rng): Lesson {
  const o = tpOptions(v, v.me), hand = v.hands[v.me], rivals = Math.max(1, tpActive(v).length - 1);
  if (!v.seen[v.me] || !hand) {
    if (o.reply) return { action: { t: 'reply', ok: false }, title: L('সাইড শো না বলো', 'Say no to the side show'), lines: [L('নিজের তাস না দেখে তুলনা করলে হারার ঝুঁকি জানা যায় না।', 'Comparing cards you have not looked at is a blind risk.')] };
    if (o.bet && v.stake === v.opts.boot && v.pot < v.opts.boot * (rivals + 4)) return { action: { t: 'bet', dbl: false }, title: L('ব্লাইন্ড খেলো', 'Play blind'), lines: [
      L(`তাস না দেখলে খরচ অর্ধেক: এখন ${bn(o.cost)}, দেখলে লাগবে ${bn(o.cost * 2)}।`, `Without looking you pay half: ${o.cost} now, ${o.cost * 2} once you look.`), L('ফল: তুমি খেলায় থাকলে, আর বাকিরা বেশি দিয়ে চাপে থাকবে।', 'Result: you stay in while the others pay more.')] };
    return { action: { t: 'see' }, title: L('তাস দেখে নাও', 'Look at your cards'), lines: [L('পয়েন্ট বাড়ছে। এখন না দেখে খেললে দুর্বল হাতে অনেক হারাতে পারো।', 'The stakes are rising. Playing on unseen could cost a lot with a weak hand.'), L('ফল: এর পর থেকে দ্বিগুণ লাগবে, কিন্তু জেনে খেলবে।', 'Result: bets cost double from now on, but you will know what you hold.')] };
  }
  const p = winChance(hand, rivals, 1500, rng), P = Math.round(p * 100), name = tpName(hand);
  const base = L(`তোমার হাতে ${name.bn}। ${bn(rivals)} জনের বিপক্ষে জেতার সম্ভাবনা প্রায় ${bn(P)}%।`, `You have a ${name.en.toLowerCase()}. Against ${rivals} rival${rivals > 1 ? 's' : ''} it wins about ${P}% of the time.`);
  const say = (action: TPAction, title: Lang2, why: Lang2): Lesson => ({ action, title, lines: [base, why] });
  if (o.reply) return p > 0.5
    ? say({ t: 'reply', ok: true }, L('সাইড শো হ্যাঁ বলো', 'Accept the side show'), L('ফল: দুজনের তাস গোপনে মেলানো হবে, ছোট হাত প্যাক। তোমার হাত শক্ত।', 'Result: your cards are compared in secret and the lower hand packs. Yours is strong.'))
    : say({ t: 'reply', ok: false }, L('সাইড শো না বলো', 'Refuse the side show'), L('ফল: খেলা আগের মতো চলবে। মেলালে তোমার প্যাক হওয়ার ভয় বেশি।', 'Result: play goes on. If you compared, you would probably be the one to pack.'));
  if (o.allin) return p > 0.45
    ? say({ t: 'allin' }, L('বাকি সব দাও', 'Go all in'), L('ফল: সবার তাস খুলবে, বড় হাত পট নেবে।', 'Result: everyone shows and the best hand takes the pot.'))
    : say({ t: 'fold' }, L('প্যাক করো', 'Pack'), L('ফল: এই রাউন্ড শেষ, কিন্তু বাকি পয়েন্ট বাঁচবে।', 'Result: this round is over for you, but you keep your points.'));
  if (p < 0.8 / (rivals + 1)) return say({ t: 'fold' }, L('প্যাক করো', 'Pack'), L(`ফল: আর ${bn(o.cost)} খরচ হবে না। দুর্বল হাতে চাল দিলে বেশির ভাগ সময় পয়েন্ট যায়।`, `Result: you save ${o.cost}. Betting on a weak hand loses points most of the time.`));
  if (o.show && p < 0.75) return say({ t: 'show' }, L('শো চাও', 'Ask for a show'), L(`ফল: ${bn(o.cost)} দিয়ে দুজনের তাস এখনই খুলবে। মাঝারি হাতে লম্বা না টানাই ভালো।`, `Result: for ${o.cost} both hands open now. With a medium hand, do not drag it out.`));
  if (o.dbl && p > 0.72) return say({ t: 'bet', dbl: true }, L('ডাবল চাল দাও', 'Double the bet'), L('ফল: সবার খরচ দ্বিগুণ হবে। শক্ত হাতে পট বড় করাই লাভ।', 'Result: everyone pays double. With a strong hand you want a big pot.'));
  return say({ t: 'bet', dbl: false }, L('চাল দাও', 'Bet'), L(`ফল: ${bn(o.cost)} পটে যাবে, পালা পরের জনের। হাত ভালো, তবে ডাবল করার মতো না।`, `Result: ${o.cost} goes in and play passes on. A decent hand, but not worth doubling.`));
}
/** Real matches: only a feel for the situation. */
export function tpIdea(v: TPView, rng: Rng): Lang2 {
  const hand = v.hands[v.me], rivals = Math.max(1, tpActive(v).length - 1);
  if (!v.seen[v.me] || !hand) return L('ব্লাইন্ডে খরচ কম, কিন্তু পট বড় হলে তাস দেখার কথা ভাবো।', 'Blind is cheap, but think about looking once the pot grows.');
  const x = winChance(hand, rivals, 600, rng) * (rivals + 1);
  return x > 1.7 ? L('হাত বেশ শক্ত। কীভাবে পট বড় করা যায় ভাবো।', 'A strong hand. Think about how to grow the pot.')
    : x > 0.9 ? L('হাত মাঝারি। কজন টিকে আছে সেটা দেখে ঠিক করো।', 'A middling hand. Let the number of rivals left decide.')
    : L('হাত দুর্বল দিকে। আর কত খরচ করা ঠিক হবে, ভাবো।', 'On the weak side. How much more is it worth?');
}
