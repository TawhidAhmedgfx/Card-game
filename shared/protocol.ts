import type { GameAction, GameId, GameView, Opts, Table } from './table';

export interface User { id: string; name: string; bio: string; color: number; avatar: number; online: boolean; lastSeen: number; playing: string | null; admin: boolean }
export interface Msg { id: number; conv: string; from: string; text: string; kind: 'text' | 'call' | 'missed' | 'invite'; at: number; cid?: string }
export interface Stat { uid: string; game: GameId; played: number; won: number; points: number }
export interface RoomInfo { code: string; game: GameId; status: 'lobby' | 'playing'; host: string; players: number; max: number; bots: number }
export interface RoomView extends Omit<Table, 'state'> { view: GameView | null; mySeat: number }
export interface VoiceMember { sid: string; uid: string; mic: boolean; cam: boolean }
export interface Call { id: string; from: string; to: string; video: boolean; live: boolean; at: number }

/** Conversation id: the shared group chat, or the two member ids in a fixed order. */
export const GROUP = 'adda';
export const dmId = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export type ToServer =
  | { t: 'auth'; token: string; active: boolean }
  | { t: 'active'; on: boolean }
  | { t: 'msg'; conv: string; text: string; cid: string }
  | { t: 'history'; conv: string; before: number }
  | { t: 'read'; conv: string; id: number }
  | { t: 'typing'; conv: string }
  | { t: 'profile'; name: string; bio: string; color: number }
  | { t: 'device'; token: string }
  | { t: 'create'; game: GameId; opts: Opts }
  | { t: 'join'; code: string } | { t: 'leave' } | { t: 'start' } | { t: 'bot' } | { t: 'kick'; seat: number }
  | { t: 'invite'; uid: string } | { t: 'act'; a: GameAction } | { t: 'tutor'; on: boolean } | { t: 'react'; e: string }
  | { t: 'call'; to: string; video: boolean } | { t: 'accept'; id: string } | { t: 'hangup'; id: string }
  | { t: 'voice'; ch: string | null; mic: boolean; cam: boolean }
  | { t: 'rtc'; to: string; data: unknown }
  | { t: 'removeUser'; uid: string };

export type ToClient =
  | { t: 'hello'; me: string; sid: string; now: number; users: User[]; msgs: Msg[]; reads: { conv: string; uid: string; id: number }[]; stats: Stat[]; rooms: RoomInfo[]; calls: string[]; ice: unknown[] }
  | { t: 'user'; user: User } | { t: 'gone'; uid: string }
  | { t: 'msg'; msg: Msg } | { t: 'history'; conv: string; msgs: Msg[]; end: boolean }
  | { t: 'read'; conv: string; uid: string; id: number } | { t: 'typing'; conv: string; uid: string }
  | { t: 'rooms'; rooms: RoomInfo[] } | { t: 'room'; room: RoomView | null; now: number } | { t: 'react'; seat: number; e: string }
  | { t: 'stats'; stats: Stat[] }
  | { t: 'call'; call: Call | null; ended?: string }
  | { t: 'voice'; ch: string; members: VoiceMember[] } | { t: 'rtc'; from: string; data: any }
  | { t: 'logout' } | { t: 'err'; text: string };
export const REACTIONS = ['😂', '🔥', '😎', '😭', '👏', '😡', '🤔', '❤️'];
