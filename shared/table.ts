import { Card, L, Lang2, Rng } from './cards';
import { CBAction, CBOpts, CBState, CBView, Lesson, cbAct, cbAdvance, cbBot, cbIdea, cbInit, cbTeach, cbTotals, cbView } from './callbridge';
import { TPAction, TPOpts, TPState, TPView, tpAct, tpActive, tpAdvance, tpBot, tpIdea, tpInit, tpTeach, tpView } from './teenpatti';

export type GameId = 'callbridge' | 'teenpatti';
export type GameState = CBState | TPState;
export type GameView = CBView | TPView;
export type GameAction = CBAction | TPAction;
export interface Opts {
  rounds: number; mustBeat: boolean; turn: number; // seconds to think
  watch: boolean; showHands: boolean;              // may others watch, and do they see the hands
}

export interface Seat { uid: string | null; name: string; tutor: boolean; away: boolean } // uid null = bot, name = its key
export interface Said { id: number; uid: string; text: string; at: number }
export interface Result { id: number; rows: { name: string; uid: string | null; score: number }[]; winners: number }
export interface Table {
  code: string; game: GameId; opts: Opts; host: string; status: 'lobby' | 'playing';
  seats: Seat[]; state: GameState | null; due: number; // due = when the next automatic step happens
  watchers: string[]; talk: string[]; asks: string[];  // people watching, those allowed to speak, those asking to
  said: Said[]; result: Result | null;
}
export const GAMES: Record<GameId, { name: Lang2; min: number; max: number; rounds: number[]; about: Lang2 }> = {
  callbridge: { name: L('কল ব্রিজ', 'Call Bridge'), min: 4, max: 4, rounds: [1, 3, 5], about: L('স্পেড তুরুপ, কল পূরণ করলেই পয়েন্ট', 'Spades are trumps. Make your call to score') },
  teenpatti: { name: L('তিন পাত্তি', 'Teen Patti'), min: 2, max: 10, rounds: [5, 10, 20], about: L('তিন তাসের সাহসের খেলা, শুধু পয়েন্ট', 'Three cards and some nerve, points only') },
};
export const TURNS = [20, 30, 60];
export const BOTS: Record<string, Lang2> = {
  rahim: L('রহিম', 'Rahim'), karim: L('করিম', 'Karim'), montu: L('মন্টু', 'Montu'), jhontu: L('ঝন্টু', 'Jhontu'), pintu: L('পিন্টু', 'Pintu'),
  mintu: L('মিন্টু', 'Mintu'), laltu: L('লাল্টু', 'Laltu'), boltu: L('বল্টু', 'Boltu'), nantu: L('নান্টু', 'Nantu'),
};
export const botSeat = (t: Pick<Table, 'seats'>): Seat => ({ uid: null, tutor: false, away: false, name: Object.keys(BOTS).find(n => !t.seats.some(s => s.name === n && !s.uid)) ?? 'rahim' });
export const cleanOpts = (g: GameId, o: Partial<Opts> | undefined): Opts => ({
  rounds: GAMES[g].rounds.includes(o?.rounds as number) ? o!.rounds! : GAMES[g].rounds[1], mustBeat: o?.mustBeat !== false,
  turn: TURNS.includes(o?.turn as number) ? o!.turn! : 30, watch: o?.watch !== false, showHands: o?.showHands === true,
});
export const newTable = (code: string, game: GameId, opts: Partial<Opts> | undefined, host: string, name: string): Table => ({
  code, game, host, status: 'lobby', state: null, due: 0, result: null, opts: cleanOpts(game, opts),
  seats: [{ uid: host, name, tutor: false, away: false }], watchers: [], talk: [], asks: [], said: [],
});

/** How long the shuffle and deal take on screen. Everybody waits for it, so it is the same for all. */
export const SHUFFLE_MS = 3300;
export const dealStep = (cards: number) => (cards > 30 ? 46 : 85);
export const dealMs = (cards: number) => SHUFFLE_MS + cards * dealStep(cards) + 700;
export const dealtCards = (s: GameState | GameView) => (s.kind === 'callbridge' ? 52 : s.sitting.filter(Boolean).length * 3);

export function startGame(t: Table, rng: Rng, now: number) {
  while (t.seats.length < GAMES[t.game].min) t.seats.push(botSeat(t));
  t.state = t.game === 'callbridge'
    ? cbInit({ rounds: t.opts.rounds, mustBeat: t.opts.mustBeat } satisfies CBOpts, rng)
    : tpInit(t.seats.length, { rounds: t.opts.rounds, boot: 10, start: 1000 } satisfies TPOpts, rng);
  t.status = 'playing'; t.result = null; t.seats.forEach(s => (s.away = false));
  schedule(t, now);
}
/** Which seat has to act, or -1 while cards are dealt or a result is on show. */
export function actor(s: GameState | GameView): number {
  if (s.phase === 'bid' || s.phase === 'play' || s.phase === 'bet') return s.turn;
  return s.phase === 'side' ? (s as TPState).side!.to : -1;
}
function schedule(t: Table, now: number) {
  const s = t.state!, i = actor(s);
  if (i < 0) t.due = now + (s.phase === 'deal' ? dealMs(dealtCards(s)) : s.phase === 'trickEnd' ? 1500 : 6500);
  else t.due = now + (t.seats[i].uid === null || t.seats[i].away ? 1100 : t.opts.turn * 1000);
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
    if (s.phase === 'over') { finish(t, now); return { over: true }; }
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
function finish(t: Table, now: number) {
  const sc = scoresOf(t.state!), rows = t.seats.map((s, i) => ({ name: s.name, uid: s.uid, score: sc[i] })).sort((a, b) => b.score - a.score);
  t.result = { id: now, rows, winners: rows.filter(r => r.score === rows[0].score).length };
  t.status = 'lobby'; t.state = null; t.due = 0;
}
/** seat -1 = somebody watching */
export const viewFor = (t: Table, seat: number): GameView | null =>
  !t.state ? null : t.state.kind === 'callbridge' ? cbView(t.state, seat) : tpView(t.state, seat);
/** The hands a watcher may see: only when the table allows it, and never during the deal. */
export const openHands = (t: Table): Card[][] | null => (t.opts.showHands && t.state && t.state.phase !== 'deal' ? t.state.hands : null);
const mayAct = (v: GameView) => v.me >= 0 && actor(v) === v.me && (v.kind === 'callbridge' || tpActive(v).includes(v.me));
export const teach = (v: GameView, rng: Rng): Lesson | null => (!mayAct(v) ? null : v.kind === 'callbridge' ? cbTeach(v, rng) : tpTeach(v, rng));
export const idea = (v: GameView, rng: Rng): Lang2 | null => (!mayAct(v) ? null : v.kind === 'callbridge' ? cbIdea(v) : tpIdea(v, rng));
