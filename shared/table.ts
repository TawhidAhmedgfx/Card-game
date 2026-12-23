import { Rng } from './cards';
import { CBAction, CBOpts, CBState, CBView, Hint, cbAct, cbAdvance, cbBot, cbInit, cbTotals, cbTutor, cbView } from './callbridge';
import { TPAction, TPOpts, TPState, TPView, tpAct, tpActive, tpAdvance, tpBot, tpInit, tpTutor, tpView } from './teenpatti';

export type GameId = 'callbridge' | 'teenpatti';
export type GameState = CBState | TPState;
export type GameView = CBView | TPView;
export type GameAction = CBAction | TPAction;
export type Opts = { rounds: number; mustBeat?: boolean };

export interface Seat { uid: string | null; name: string; tutor: boolean; away: boolean } // uid null = bot
export interface Table {
  code: string; game: GameId; opts: Opts; host: string; status: 'lobby' | 'playing';
  seats: Seat[]; state: GameState | null; due: number; // due = when the next automatic step happens
  lastResult: { name: string; uid: string | null; score: number }[] | null;
}
export const GAMES: Record<GameId, { name: string; min: number; max: number; rounds: number[] }> = {
  callbridge: { name: 'কল ব্রিজ', min: 4, max: 4, rounds: [1, 3, 5] },
  teenpatti: { name: 'তিন পাত্তি', min: 2, max: 10, rounds: [5, 10, 20] },
};
export const TURN_MS = 30_000;
const BOT_NAMES = ['রহিম বট', 'করিম বট', 'মন্টু বট', 'ঝন্টু বট', 'পিন্টু বট', 'মিন্টু বট', 'লাল্টু বট', 'বল্টু বট', 'নান্টু বট'];
export const botSeat = (t: Table): Seat => ({
  uid: null, tutor: false, away: false, name: BOT_NAMES.find(n => !t.seats.some(s => s.name === n)) ?? 'বট',
});

export function startGame(t: Table, rng: Rng, now: number) {
  while (t.seats.length < GAMES[t.game].min) t.seats.push(botSeat(t));
  t.state = t.game === 'callbridge'
    ? cbInit({ rounds: t.opts.rounds, mustBeat: t.opts.mustBeat ?? true } satisfies CBOpts, rng)
    : tpInit(t.seats.length, { rounds: t.opts.rounds, boot: 10, start: 1000 } satisfies TPOpts, rng);
  t.status = 'playing'; t.lastResult = null; t.seats.forEach(s => (s.away = false));
  schedule(t, now);
}
/** Which seat has to act, or -1 while a result is on show. */
export function actor(s: GameState | GameView): number {
  if (s.phase === 'bid' || s.phase === 'play' || s.phase === 'bet') return s.turn;
  return s.phase === 'side' ? (s as TPState).side!.to : -1;
}
function schedule(t: Table, now: number) {
  const s = t.state!, i = actor(s);
  if (i < 0) t.due = now + (s.phase === 'trickEnd' ? 1500 : 7000);
  else t.due = now + (t.seats[i].uid === null || t.seats[i].away ? 1000 : TURN_MS);
}
export function applyAction(t: Table, seat: number, a: GameAction, now: number): boolean {
  const s = t.state;
  if (!s || t.status !== 'playing' || !a || typeof a !== 'object') return false;
  const before = actor(s), phase = s.phase;
  const ok = s.kind === 'callbridge' ? cbAct(s, seat, a as CBAction) : tpAct(s, seat, a as TPAction);
  // Looking at your cards on somebody else's turn must not give them extra time
  if (ok && !(a.t === 'see' && before !== seat && phase === s.phase)) schedule(t, now);
  return ok;
}
/** Runs the automatic step that is due: bot move, timed-out player, or next trick / round. */
export function runDue(t: Table, rng: Rng, now: number): { over: boolean } {
  const s = t.state!, i = actor(s);
  if (i < 0) {
    s.kind === 'callbridge' ? cbAdvance(s, rng) : tpAdvance(s, rng);
    if (s.phase === 'over') { finish(t); return { over: true }; }
    schedule(t, now);
  } else {
    const human = t.seats[i].uid !== null;
    if (human) t.seats[i].away = true;
    // An absent Teen Patti player folds, so a bot never spends their points
    const a: GameAction = s.kind === 'callbridge' ? cbBot(cbView(s, i), rng)
      : human ? (s.phase === 'side' ? { t: 'reply', ok: false } : { t: 'fold' }) : tpBot(tpView(s, i), rng);
    if (!applyAction(t, i, a, now)) throw new Error(`bot made an illegal move: ${JSON.stringify(a)}`);
  }
  return { over: false };
}
export const scoresOf = (s: GameState | GameView): number[] =>
  s.kind === 'callbridge' ? cbTotals(s.scores) : s.chips.map(c => c - s.opts.start);
function finish(t: Table) {
  const sc = scoresOf(t.state!);
  t.lastResult = t.seats.map((s, i) => ({ name: s.name, uid: s.uid, score: sc[i] })).sort((a, b) => b.score - a.score);
  t.status = 'lobby'; t.state = null; t.due = 0;
}
export const viewFor = (t: Table, seat: number): GameView | null =>
  !t.state ? null : t.state.kind === 'callbridge' ? cbView(t.state, seat) : tpView(t.state, seat);
export function tutorHint(v: GameView, rng: Rng): Hint | null {
  if (v.kind === 'callbridge') return actor(v) === v.me ? cbTutor(v, rng) : null;
  return actor(v) === v.me && tpActive(v).includes(v.me) ? tpTutor(v, rng) : null;
}
