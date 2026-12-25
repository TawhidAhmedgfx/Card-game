// Parties and rooms of Dead Zone before and after a match, and what an account remembers. Codes have five digits, those of card tables four.
import { BAGC, CHUTES, COLORS, EXTRAS, HEROES, LOWS, TOPS, type HeroId, type MissionId, type Rules, type Size, type Style } from './config';
export type Seated = { uid: string; team: number; ready: boolean; style: Style; lv: number; sit: boolean };
/** squad: everybody in one team, strangers and bots are found for them. custom: only the people in the room, in any teams. */
export interface FightInfo { id: string; code: string; host: string; kind: 'squad' | 'custom'; rules: Rules; open: boolean; status: 'lobby' | 'finding' | 'playing'; uids: string[] }  // code is empty for those who may not hand it out
export interface FightView extends FightInfo { players: Seated[]; arena: string | null /* where my running match is */; voice: string /* the talk channel of my team in the match */; since: number; found: number /* people waiting with us */; left: number /* ms until it starts anyway */ }
export const isFightCode = (c: string) => /^\d{5}$/.test(c), ROOM_MAX = { squad: 10, custom: 50 } as const;
export type FightDo =
  | { t: 'fight'; do: 'make'; kind: 'squad' | 'custom'; rules: Partial<Rules>; open: boolean } | { t: 'fight'; do: 'join'; code: string } | { t: 'fight'; do: 'leave' }
  | { t: 'fight'; do: 'set'; rules?: Partial<Rules>; open?: boolean } | { t: 'fight'; do: 'team'; team: number; /** the host may seat others */ uid?: string } | { t: 'fight'; do: 'mix' } | { t: 'fight'; do: 'swap' } | { t: 'fight'; do: 'sit'; on: boolean } | { t: 'fight'; do: 'ready'; on: boolean } | { t: 'fight'; do: 'lead'; uid: string }
  | { t: 'fight'; do: 'start' } | { t: 'fight'; do: 'cancel' } | { t: 'fight'; do: 'kick'; uid: string } | { t: 'fight'; do: 'share'; convs: string[] } | { t: 'fight'; do: 'invite'; uid: string } | { t: 'fight'; do: 'close'; id: string } | { t: 'fight'; do: 'say'; text: string } | { t: 'fight'; do: 'emo'; i: number };
export type Past = { at: number; m: MissionId; size: Size; place: number; n: number; kills: number; dmg: number; xp: number; rp: number; win: boolean; hero: HeroId };
/** what an account remembers about Dead Zone */
export type Card = { uid: string; xp: number; rp: number; season: number; best: number; style: Style; n: { matches: number; wins: number; top10: number; kills: number; deaths: number; heads: number; dmg: number; revs: number; pieces: number; zeds: number; foes: number; ms: number; topKills: number }; heroes: Partial<Record<HeroId, number>>; guns: Record<string, number>; past: Past[] };
export type Mine = Card & { day: number; got: Record<string, number>; paid: string[]; keys: unknown };
export type BoardRow = { uid: string; xp: number; rp: number; wins: number; kills: number };
export type DzDo = { t: 'dz'; do: 'me' } | { t: 'dz'; do: 'who'; uid: string } | { t: 'dz'; do: 'style'; style: Style } | { t: 'dz'; do: 'keys'; keys: unknown } | { t: 'dz'; do: 'board'; all: boolean };
export const NEW_CARD = (uid: string): Mine => ({ uid, xp: 0, rp: 0, season: 0, best: 0, style: { hero: 'rafi', topC: COLORS[[...uid].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length]! }, n: { matches: 0, wins: 0, top10: 0, kills: 0, deaths: 0, heads: 0, dmg: 0, revs: 0, pieces: 0, zeds: 0, foes: 0, ms: 0, topKills: 0 }, heroes: {}, guns: {}, past: [], day: 0, got: {}, paid: [], keys: null });
/** only what exists and what this level has opened */
export function checkStyle(x: unknown, lv: number): Style {
  const s = (x && typeof x === 'object' ? x : {}) as Partial<Style>, hero: HeroId = typeof s.hero === 'string' && Object.hasOwn(HEROES, s.hero) && HEROES[s.hero].lv <= lv ? s.hero : 'rafi', sex = HEROES[hero].sex, o: Style = { hero };
  const n = (v: unknown, m: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < m ? v : undefined, col = (v: unknown) => typeof v === 'number' && (COLORS.includes(v) || v === HEROES[hero].topC || v === HEROES[hero].lowC) ? v : undefined, has = (l: { id: string; sex?: 0 | 1; lv: number }[], v: unknown) => l.find(q => q.id === v && (q.sex === undefined || q.sex === sex) && q.lv <= lv)?.id;
  const put = <K extends keyof Style>(k: K, v: Style[K] | undefined) => { if (v !== undefined) o[k] = v; }; put('skin', n(s.skin, 6)); put('hair', n(s.hair, 5)); put('topC', col(s.topC)); put('lowC', col(s.lowC)); put('top', has(TOPS, s.top)); put('low', has(LOWS, s.low)); put('extra', has(EXTRAS, s.extra)); put('bag', n(s.bag, BAGC.length)); put('chute', n(s.chute, CHUTES.length)); return o;
}
