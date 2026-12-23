import type { Card } from './cards';
import type { GameAction, GameId, GameView, Opts, Said, Table } from './table';

export interface User { id: string; name: string; bio: string; color: number; avatar: number; online: boolean; lastSeen: number; playing: GameId | null; admin: boolean; joined: number }
export interface Msg { id: number; conv: string; from: string; text: string; kind: 'text' | 'call' | 'missed' | 'invite'; at: number; cid?: string }
export interface Stat { uid: string; game: GameId; played: number; won: number; points: number; best: number }
export interface Match { id: number; game: GameId; at: number; winners: number; rows: { name: string; uid: string | null; score: number }[] }
export interface RoomInfo { code: string; game: GameId; status: 'lobby' | 'playing'; host: string; uids: (string | null)[]; max: number; watchers: number; round: number; rounds: number; canWatch: boolean }
export interface RoomView extends Omit<Table, 'state'> { view: GameView | null; mySeat: number; hands: Card[][] | null } // mySeat -1 = watching
export interface VoiceMember { sid: string; uid: string; mic: boolean; cam: boolean }
export interface Call { id: string; from: string; to: string; video: boolean; live: boolean; at: number }
/** Choices the server needs to know about. Everything else stays on the phone. */
export interface Account { lang: 'bn' | 'en'; msgs: boolean; calls: boolean; games: boolean; showOnline: boolean }
export const ACCOUNT: Account = { lang: 'bn', msgs: true, calls: true, games: true, showOnline: true };

/** Conversation id: the shared group chat, or the two member ids in a fixed order. */
export const GROUP = 'adda';
export const dmId = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export type ToServer =
  | { t: 'auth'; token: string; active: boolean; bg?: boolean }
  | { t: 'active'; on: boolean }
  | { t: 'msg'; conv: string; text: string; cid: string }
  | { t: 'history'; conv: string; before: number }
  | { t: 'read'; conv: string; id: number }
  | { t: 'typing'; conv: string }
  | { t: 'profile'; name: string; bio: string; color: number }
  | { t: 'account'; account: Account }
  | { t: 'create'; game: GameId; opts: Partial<Opts> } | { t: 'opts'; opts: Partial<Opts> }
  | { t: 'join'; code: string } | { t: 'watch'; code: string } | { t: 'leave' } | { t: 'start' } | { t: 'bot' } | { t: 'kick'; seat: number }
  | { t: 'invite'; uid: string } | { t: 'act'; a: GameAction } | { t: 'tutor'; on: boolean } | { t: 'react'; e: string } | { t: 'say'; text: string }
  | { t: 'askTalk' } | { t: 'allowTalk'; uid: string; ok: boolean }
  | { t: 'call'; to: string; video: boolean } | { t: 'accept'; id: string } | { t: 'hangup'; id: string }
  | { t: 'voice'; ch: string | null; mic: boolean; cam: boolean }
  | { t: 'rtc'; to: string; data: unknown }
  | { t: 'removeUser'; uid: string } | { t: 'groupCode'; code: string };

export type ToClient =
  | { t: 'hello'; me: string; sid: string; now: number; users: User[]; msgs: Msg[]; reads: { conv: string; uid: string; id: number }[]; stats: Stat[]; matches: Match[]; rooms: RoomInfo[]; calls: string[]; ice: unknown[]; account: Account; code: string | null }
  | { t: 'user'; user: User } | { t: 'gone'; uid: string }
  | { t: 'msg'; msg: Msg } | { t: 'history'; conv: string; msgs: Msg[]; end: boolean }
  | { t: 'read'; conv: string; uid: string; id: number } | { t: 'typing'; conv: string; uid: string }
  | { t: 'rooms'; rooms: RoomInfo[] } | { t: 'room'; room: RoomView | null; now: number }
  | { t: 'react'; seat: number; uid: string; e: string } | { t: 'said'; said: Said }
  | { t: 'match'; match: Match; stats: Stat[] }
  | { t: 'call'; call: Call | null; ended?: string }
  | { t: 'voice'; ch: string; members: VoiceMember[] } | { t: 'rtc'; from: string; data: any }
  | { t: 'code'; code: string } | { t: 'logout' } | { t: 'err'; code: string; name?: string };
/** Sent to the phone's background connection, already in the owner's language. */
export type ToPhone = { t: 'ready' } | { t: 'notice'; title: string; body: string; channel: 'messages' | 'calls' | 'games'; tag: string; open: string } | { t: 'unnotice'; tag: string } | { t: 'logout' };
export const REACTIONS = ['😂', '🔥', '😎', '😭', '👏', '😡', '🤔', '❤️', '😱', '🙏', '👑', '🫡'];
