import { Card, L, Lang2, Rng } from './cards';
import { cbAct, cbAdvance, cbBot, cbExplain, cbIdea, cbInit, cbTeach, cbTotals, cbView, type CBAction, type CBState, type CBView } from './callbridge';
import { tpAct, tpActive, tpAdvance, tpBot, tpIdea, tpInit, tpTeach, tpView, type TPAction, type TPState, type TPView } from './teenpatti';
import { tnAct, tnAdvance, tnBot, tnExplain, tnIdea, tnInit, tnTeach, tnView, type TNAction, type TNState, type TNView } from './twentynine';
import { brAct, brActor, brAdvance, brBot, brExplain, brIdea, brInit, brTeach, brView, type BRAction, type BRState, type BRView } from './bridge';
import { handSize, rmAct, rmAdvance, rmBot, rmExplain, rmIdea, rmInit, rmTeach, rmView, type RMAction, type RMState, type RMView } from './rummy';
import type { Lesson, Look } from './trick';
export type { Lesson, Look };

/** Games people play together. Solitaire is for one person and lives only on the phone. */
export type GameId = 'callbridge' | 'twentynine' | 'teenpatti' | 'marriage' | 'rummy' | 'bridge';
export type GameState = CBState | TPState | TNState | BRState | RMState;
export type GameView = CBView | TPView | TNView | BRView | RMView;
export type GameAction = CBAction | TPAction | TNAction | BRAction | RMAction;
export interface Opts {
  rounds: number; mustBeat: boolean; turn: number; // seconds to think
  watch: boolean; showHands: boolean;              // may others watch, and do they see the hands
  open: boolean;                                   // open to everybody, or only to friends
}

export interface Seat { uid: string | null; name: string; tutor: boolean; away: boolean; auto?: number } // uid null = bot, name = its key. away = the app is closed. auto = how often time ran out
export interface Said { id: number; uid: string; text: string; at: number }
export interface Result { id: number; rows: { name: string; uid: string | null; score: number }[]; winners: number }
export interface Table {
  id: string; code: string; // the id may be known to all and only lets you watch, the code lets you sit down
  game: GameId; opts: Opts; host: string; status: 'lobby' | 'playing';
  seats: Seat[]; state: GameState | null; due: number; // due = when the next automatic step happens
  watchers: string[]; talk: string[]; asks: string[];  // people watching, those allowed to speak, those asking to
  said: Said[]; result: Result | null;
  hold: { seat: number; name: string } | null;         // somebody left: the match waits here for a new player
  wants: { uid: string; seat: number }[];              // people watching who ask to play, in whose place (-1 = any free one)
  out: string[];                                       // removed by the host: the code no longer works for them
}
interface Info { name: Lang2; min: number; max: number; rounds: number[]; about: Lang2; team?: boolean }
export const GAMES: Record<GameId, Info> = {
  callbridge: { name: L('কল ব্রিজ', 'Call Bridge'), min: 4, max: 4, rounds: [1, 3, 5], about: L('স্পেড তুরুপ, কল পূরণ করলেই পয়েন্ট', 'Spades are trumps. Make your call to score') },
  twentynine: { name: L('২৯', '29'), min: 4, max: 4, rounds: [3, 5, 9], team: true, about: L('সঙ্গী নিয়ে লুকানো রঙের খেলা', 'Partners, a secret trump, and the mighty jack') },
  marriage: { name: L('ম্যারেজ', 'Marriage'), min: 2, max: 5, rounds: [1, 3, 5], about: L('২১ তাস, লুকানো জোকার আর মালের হিসাব', '21 cards, a hidden joker and bonus points') },
  rummy: { name: L('রামি', 'Rummy'), min: 2, max: 6, rounds: [1, 3, 5], about: L('১৩ তাস সাজাও, সবার আগে দেখাও', 'Sort 13 cards and show them first') },
  teenpatti: { name: L('তিন পাত্তি', 'Teen Patti'), min: 2, max: 10, rounds: [5, 10, 20], about: L('তিন তাসের সাহসের খেলা, শুধু পয়েন্ট', 'Three cards and some nerve, points only') },
  bridge: { name: L('ব্রিজ', 'Bridge'), min: 4, max: 4, rounds: [1, 3, 5], team: true, about: L('সঙ্গী নিয়ে ডাক আর কন্ট্রাক্টের খেলা', 'Bid with your partner, then make the contract') },
};
export const TURNS = [20, 30, 60];
export const BOTS: Record<string, Lang2> = {
  rahim: L('রহিম', 'Rahim'), karim: L('করিম', 'Karim'), montu: L('মন্টু', 'Montu'), jhontu: L('ঝন্টু', 'Jhontu'), pintu: L('পিন্টু', 'Pintu'),
  mintu: L('মিন্টু', 'Mintu'), laltu: L('লাল্টু', 'Laltu'), boltu: L('বল্টু', 'Boltu'), nantu: L('নান্টু', 'Nantu'),
};
export const botSeat = (t: Pick<Table, 'seats'>): Seat => ({ uid: null, tutor: false, away: false, name: Object.keys(BOTS).find(n => !t.seats.some(s => s.name === n && !s.uid)) ?? 'rahim' });
export const cleanOpts = (g: GameId, o: Partial<Opts> | undefined): Opts => ({
  rounds: GAMES[g].rounds.includes(o?.rounds as number) ? o!.rounds! : GAMES[g].rounds[1], mustBeat: o?.mustBeat !== false,
  turn: TURNS.includes(o?.turn as number) ? o!.turn! : 30, watch: o?.watch !== false, showHands: o?.showHands === true, open: o?.open === true,
});
export const newTable = (code: string, game: GameId, opts: Partial<Opts> | undefined, host: string, name: string, id = ''): Table => ({
  id, code, game, host, status: 'lobby', state: null, due: 0, result: null, opts: cleanOpts(game, opts),
  seats: [{ uid: host, name, tutor: false, away: false }], watchers: [], talk: [], asks: [], said: [], hold: null, wants: [], out: [],
});

// ---------- One set of functions per game ----------
interface Engine {
  init(seats: number, o: Opts, rng: Rng): GameState; act(s: any, seat: number, a: any, rng: Rng): boolean; advance(s: any, rng: Rng): void; view(s: any, me: number): GameView;
  bot(v: any, rng: Rng): GameAction; teach(v: any, rng: Rng): Lesson; explain?(v: any, c: Card, l: Look[]): Lang2[]; idea(v: any, rng: Rng): Lang2; scores(s: any): number[];
}
const add = (s: { scores: number[][]; hands?: unknown[]; counts?: unknown[] }) => { const n = s.scores[0]?.length ?? (s.hands ?? s.counts)!.length; return Array.from({ length: n }, (_, i) => s.scores.reduce((t, r) => t + r[i], 0)); };
const rummy = (kind: 'rummy' | 'marriage'): Engine => ({ init: (n, o, r) => rmInit(kind, n, o.rounds, r), act: rmAct, advance: rmAdvance, view: rmView, bot: rmBot, teach: rmTeach, explain: rmExplain, idea: rmIdea, scores: add });
const E: Record<GameId, Engine> = {
  callbridge: { init: (_, o, r) => cbInit({ rounds: o.rounds, mustBeat: o.mustBeat }, r), act: cbAct, advance: cbAdvance, view: cbView, bot: cbBot, teach: cbTeach, explain: cbExplain, idea: cbIdea, scores: s => cbTotals(s.scores) },
  teenpatti: { init: (n, o, r) => tpInit(n, { rounds: o.rounds, boot: 10, start: 1000 }, r), act: tpAct, advance: tpAdvance, view: tpView, bot: tpBot, teach: tpTeach, idea: tpIdea, scores: s => s.chips.map((c: number) => c - s.opts.start) },
  twentynine: { init: (_, o, r) => tnInit(o.rounds, r), act: tnAct, advance: tnAdvance, view: tnView, bot: tnBot, teach: tnTeach, explain: tnExplain, idea: tnIdea, scores: add },
  bridge: { init: (_, o, r) => brInit(o.rounds, r), act: brAct, advance: brAdvance, view: brView, bot: brBot, teach: brTeach, explain: brExplain, idea: brIdea, scores: add },
  rummy: rummy('rummy'), marriage: rummy('marriage'),
};

/** How long the shuffle and deal take on screen. Everybody waits for it, so it is the same for all. */
export const SHUFFLE_MS = 3300;
export const dealStep = (cards: number) => (cards > 60 ? 28 : cards > 30 ? 46 : 85);
export const isDeal = (s: { phase: string }) => s.phase === 'deal' || s.phase === 'deal2';
/** Cards that fly out now. 29 deals its second four without another shuffle. */
export const dealtCards = (s: GameState | GameView) => (s.kind === 'callbridge' || s.kind === 'bridge' ? 52 : s.kind === 'twentynine' ? 16 : s.kind === 'teenpatti' ? s.sitting.filter(Boolean).length * 3 : s.dropped.length * handSize(s.kind));
export const shuffleMs = (s: { phase: string }) => (s.phase === 'deal2' ? 0 : SHUFFLE_MS);
export const dealMs = (s: GameState | GameView) => shuffleMs(s) + dealtCards(s) * dealStep(dealtCards(s)) + 700;

export function startGame(t: Table, rng: Rng, now: number) {
  while (t.seats.length < GAMES[t.game].min) t.seats.push(botSeat(t));
  t.state = E[t.game].init(t.seats.length, t.opts, rng);
  t.status = 'playing'; t.result = null; t.hold = null; t.seats.forEach(s => (s.away = false));
  schedule(t, now);
}
/** Which seat has to act, or -1 while cards are dealt or a result is on show. */
export function actor(s: GameState | GameView): number {
  if (s.kind === 'bridge') return brActor(s);
  if (s.phase === 'side') return (s as TPState).side!.to;
  return ['bid', 'trump', 'play', 'bet', 'draw', 'discard'].includes(s.phase) ? s.turn : -1;
}
/** How long a new player may take to fill a seat before a bot carries on. */
export const HOLD_MS = 120_000;
/** Somebody who closed the app and already missed a turn holds up the table only this long. Everybody else always gets the full time. */
export const ABSENT_MS = 6000;
export function schedule(t: Table, now: number) {
  const s = t.state!, i = actor(s);
  if (t.hold) t.due = now + HOLD_MS;
  else if (i < 0) t.due = now + (isDeal(s) ? dealMs(s) : s.phase === 'trickEnd' ? 1500 : s.kind === 'rummy' || s.kind === 'marriage' ? 11_000 : 6500);
  else t.due = now + (t.seats[i].uid === null ? 1100 : t.seats[i].away ? ABSENT_MS : t.opts.turn * 1000);
}
/** A player opened the app again. If it is their turn, they get the whole time for it. */
export function comeBack(t: Table, uid: string, now: number): boolean {
  const i = t.seats.findIndex(s => s.uid === uid); if (i < 0 || !t.seats[i].away) return false;
  t.seats[i].away = false; if (t.state && !t.hold && actor(t.state) === i) schedule(t, now); return true;
}
export function applyAction(t: Table, seat: number, a: GameAction, now: number, rng: Rng): boolean {
  const s = t.state;
  if (!s || t.status !== 'playing' || t.hold || !a || typeof a !== 'object') return false;
  const before = actor(s), phase = s.phase, ok = E[t.game].act(s, seat, a, rng);
  // Looking at your cards on somebody else's turn must not give them extra time
  if (ok && !(a.t === 'see' && s.kind === 'teenpatti' && before !== seat && phase === s.phase)) schedule(t, now);
  return ok;
}
/** Runs the automatic step that is due: bot move, timed-out player, or next trick / round. A timed-out player only loses this one move. */
export function runDue(t: Table, rng: Rng, now: number, here: (uid: string) => boolean = () => true): { over: boolean } {
  const s = t.state!, i = actor(s), g = E[t.game];
  if (t.hold) { t.hold = null; schedule(t, now); return { over: false }; } // nobody came: the bot takes over
  if (i < 0) {
    g.advance(s, rng);
    if (s.phase === 'over') { finish(t, now); return { over: true }; }
    schedule(t, now);
  } else {
    const seat = t.seats[i], human = seat.uid !== null;
    if (human) { seat.away = !here(seat.uid!); seat.auto = (seat.auto ?? 0) + 1; }
    // An absent Teen Patti player folds, so a bot never spends their points
    const a: GameAction = human && s.kind === 'teenpatti' ? (s.phase === 'side' ? { t: 'reply', ok: false } : { t: 'fold' }) : g.bot(g.view(s, i), rng);
    if (!applyAction(t, i, a, now, rng)) throw new Error(`bot made an illegal move: ${JSON.stringify(a)}`);
  }
  return { over: false };
}
export const scoresOf = (s: GameState | GameView): number[] => E[s.kind].scores(s);
function finish(t: Table, now: number) {
  const sc = scoresOf(t.state!), rows = t.seats.map((s, i) => ({ name: s.name, uid: s.uid, score: sc[i] })).sort((a, b) => b.score - a.score);
  t.result = { id: now, rows, winners: rows.filter(r => r.score === rows[0].score).length };
  t.status = 'lobby'; t.state = null; t.due = 0;
}
/** seat -1 = somebody watching */
export const viewFor = (t: Table, seat: number): GameView | null => (t.state ? E[t.game].view(t.state, seat) : null);
/** The hands a watcher may see: only when the table allows it, and never during the deal. */
export const openHands = (t: Table): Card[][] | null => (t.opts.showHands && t.state && !isDeal(t.state) ? t.state.hands : null);
const mayAct = (v: GameView) => v.me >= 0 && actor(v) === v.me && (v.kind !== 'teenpatti' || tpActive(v).includes(v.me));
export const teach = (v: GameView, rng: Rng): Lesson | null => (mayAct(v) ? E[v.kind].teach(v, rng) : null);
export const explain = (v: GameView, c: Card, l: Look[]): Lang2[] => E[v.kind].explain?.(v, c, l) ?? [];
export const idea = (v: GameView, rng: Rng): Lang2 | null => (mayAct(v) ? E[v.kind].idea(v, rng) : null);
