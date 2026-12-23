import { Card, Rng, bn, deck, rankOf, shuffle, suitOf } from './cards';
import type { Hint } from './callbridge';

// Points only. There is no money anywhere in this game.
export interface TPOpts { rounds: number; boot: number; start: number }
export interface TPState {
  kind: 'teenpatti'; opts: TPOpts;
  phase: 'bet' | 'side' | 'roundEnd' | 'over';
  round: number; dealer: number; turn: number; stake: number; pot: number;
  chips: number[]; hands: Card[][]; seen: boolean[]; folded: boolean[]; sitting: boolean[]; // sitting = dealt in this round
  side: { from: number; to: number } | null; peeks: [number, number][];
  last: (string | null)[]; result: { winners: number[]; open: boolean; pot: number } | null;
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
export const TP_NAMES = ['হাই কার্ড', 'জোড়া', 'কালার', 'রান', 'পিওর রান', 'ট্রয়'];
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
    kind: 'teenpatti', opts, phase: 'bet', round: 0, dealer: Math.floor(rng() * n), turn: 0, stake: opts.boot, pot: 0,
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
  s.turn = nextActive(s, s.dealer); s.phase = 'bet';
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
  if (a.t === 'see') { if (!o.see) return false; s.seen[i] = true; s.last[i] = 'তাস দেখেছে'; return true; }
  if (a.t === 'reply') {
    if (!o.reply) return false;
    const { from, to } = s.side!;
    s.side = null; s.phase = 'bet';
    if (a.ok) {
      s.peeks.push([from, to]);
      // On a tie the player who asked loses
      const loser = tpRank(s.hands[from]) > tpRank(s.hands[to]) ? to : from;
      s.folded[loser] = true; s.last[loser] = 'সাইড শোতে হার';
    } else s.last[to] = 'সাইড শো না';
    pass(s, from); return true;
  }
  if (a.t === 'fold') {
    if (!o.fold) return false;
    s.folded[i] = true; s.last[i] = 'প্যাক'; pass(s, i); return true;
  }
  if (a.t === 'bet') {
    if (!(a.dbl ? o.dbl : o.bet)) return false;
    const n = o.cost * (a.dbl ? 2 : 1);
    pay(s, i, n); if (a.dbl) s.stake *= 2;
    s.last[i] = `${s.seen[i] ? 'চাল' : 'ব্লাইন্ড'} ${bn(n)}`; pass(s, i); return true;
  }
  if (a.t === 'side') {
    if (!o.side) return false;
    pay(s, i, o.cost); s.last[i] = 'সাইড শো?';
    s.side = { from: i, to: prevActive(s, i) }; s.phase = 'side'; return true;
  }
  if (a.t === 'show') {
    if (!o.show) return false;
    const other = tpActive(s).find(x => x !== i)!;
    pay(s, i, o.cost); s.last[i] = 'শো';
    finish(s, [tpRank(s.hands[i]) > tpRank(s.hands[other]) ? i : other], true); return true;
  }
  if (a.t === 'allin') { if (!o.allin) return false; pay(s, i, s.chips[i]); s.last[i] = 'সব পয়েন্ট'; showdown(s); return true; }
  return false;
}
function pass(s: TPState, from: number) {
  const a = tpActive(s);
  if (a.length === 1) return finish(s, a, false);
  if (s.pot >= potLimit(s.opts)) return showdown(s);
  s.turn = nextActive(s, from);
}
export function tpAdvance(s: TPState, rng: Rng) {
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
export function tpTutor(v: TPView, rng: Rng): Hint {
  const o = tpOptions(v, v.me), hand = v.hands[v.me];
  const rivals = Math.max(1, tpActive(v).length - 1);
  if (!v.seen[v.me] || !hand) {
    if (o.reply) return { action: { t: 'reply', ok: false }, title: 'সাইড শো না করো', why: 'নিজের তাস না দেখে তুলনা করা ঝুঁকি।' };
    if (o.bet && v.stake === v.opts.boot && v.pot < v.opts.boot * (rivals + 4))
      return { action: { t: 'bet', dbl: false }, title: 'ব্লাইন্ড খেলো', why: 'এখনো খরচ কম। না দেখে খেললে অর্ধেক পয়েন্ট লাগে, আর বাকিরা চাপে থাকে।' };
    return { action: { t: 'see' }, title: 'তাস দেখে নাও', why: 'পয়েন্ট বাড়ছে, এখন না দেখে খেলা ঠিক হবে না।' };
  }
  const p = winChance(hand, rivals, 1500, rng), pct = `${bn(Math.round(p * 100))}%`, name = tpName(hand);
  const base = `তোমার হাতে ${name}। এলোমেলো তাসের বিপক্ষে জেতার সম্ভাবনা প্রায় ${pct}।`;
  if (o.reply) return p > 0.5
    ? { action: { t: 'reply', ok: true }, title: 'সাইড শো হ্যাঁ বলো', why: base }
    : { action: { t: 'reply', ok: false }, title: 'সাইড শো না বলো', why: `${base} তুলনা করলে হারার ভয় বেশি।` };
  if (o.allin) return p > 0.45
    ? { action: { t: 'allin' }, title: 'সব পয়েন্ট দাও', why: base }
    : { action: { t: 'fold' }, title: 'প্যাক করো', why: base };
  if (p < 0.8 / (rivals + 1)) return { action: { t: 'fold' }, title: 'প্যাক করো', why: `${base} এখানে আর পয়েন্ট দেওয়া ঠিক হবে না।` };
  if (o.show && p < 0.75) return { action: { t: 'show' }, title: 'শো চাও', why: `${base} বেশি টানার চেয়ে এখন তাস খোলা ভালো।` };
  if (o.dbl && p > 0.72) return { action: { t: 'bet', dbl: true }, title: 'ডাবল চাল দাও', why: `${base} হাত শক্ত, পট বাড়াও।` };
  return { action: { t: 'bet', dbl: false }, title: 'চাল দাও', why: base };
}
