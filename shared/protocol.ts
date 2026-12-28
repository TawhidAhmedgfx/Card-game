import type { Tag } from './tags';
import type { Card } from './cards';
import type { Ask, BoardRow, Card as DzCard, DzDo, FightDo, FightInfo, FightView, Mine, NowRow } from './dz/lobby';
import type { GameAction, GameId, GameView, Opts, Said, Table } from './table';

/** Ways to reach each other. Everybody may close them for themselves, the owner of the app for all. */
export type Way = 'video' | 'voice' | 'chat';
/** What the owner has closed for everybody, for now. */
export type Off = Record<Way | 'posts' | 'games' | 'zone', boolean>;
export const ALL_ON: Off = { video: false, voice: false, chat: false, posts: false, games: false, zone: false };
export interface User { id: string; name: string; bio: string; color: number; avatar: number; online: boolean; lastSeen: number; playing: GameId | 'jhor' | null; admin: boolean; joined: number; no: Way[]; /** the picture itself, only by hotspot */ pic?: string }
/** friend = both agreed, in = they asked you, out = you asked them, blocked = you blocked them */
export type Rel = 'friend' | 'in' | 'out' | 'blocked';
/** text holds: a message; image "file|width|height"; voice "file|seconds"; info = something that happened in a group, as JSON */
export interface Msg { id: number; conv: string; from: string; text: string; kind: 'text' | 'call' | 'missed' | 'invite' | 'image' | 'voice' | 'info'; at: number; cid?: string }
export interface Info { k: 'made' | 'add' | 'left' | 'kick' | 'ban' | 'name' | 'photo' | 'nick' | 'admin'; uid?: string; name?: string }
export interface Group { id: string; name: string; photo: number; owner: string; members: { uid: string; admin: boolean }[]; banned: string[] }
export interface Nick { conv: string; uid: string; name: string }
export interface Stat { uid: string; game: GameId | 'jhor'; played: number; won: number; points: number; best: number }
export interface Match { /** played by hotspot: it counts for nothing. key: the same match from several phones */ lan?: boolean; key?: string; id: number; game: GameId | 'jhor'; at: number; winners: number; rows: { name: string; uid: string | null; score: number; kills?: number; dmg?: number }[] }
export interface Row { uid: string; won: number; played: number }

export type PlayId = GameId | 'solitaire' | 'jhor';
export interface Post {
  id: number; uid: string; at: number; text: string; pub: boolean; image: { id: string; w: number; h: number } | null;
  kind: 'text' | 'win' | 'challenge'; game: PlayId | null; win: { rows: Match['rows']; winners: number } | { moves: number; secs: number } | null;
  likes: Record<string, number>; mine: string | null; comments: number; /** who is tagged in the text */ tags?: Tag[];
}
/** parent = the comment this one answers (0 = none), whom = the person it answers */
export interface Comment { id: number; post: number; uid: string; text: string; at: number; parent: number; whom: string; likes: number; mine: boolean; tags?: Tag[] }
export interface Note { id: number; kind: 'like' | 'comment' | 'reply' | 'clike' | /* tagged in a post, in a comment */ 'tag' | 'ctag' | 'request' | 'friend' | 'take' | 'invite' | 'group' | 'news'; from: string | null; ref: string; text: string; at: number; seen: boolean }
export const LIKES = ['❤️', '👏', '😂', '😮', '😢', '🔥'];

/** code = the real one only for those who sit there and for the owner of the app. For others it repeats the id, which only lets you watch. */
export interface RoomInfo { id: string; code: string; game: GameId; status: 'lobby' | 'playing'; host: string; uids: (string | null)[]; max: number; watchers: number; round: number; rounds: number; canWatch: boolean; open: boolean }
export interface RoomView extends Omit<Table, 'state' | 'out'> { view: GameView | null; mySeat: number; hands: Card[][] | null } // mySeat -1 = watching
export interface VoiceMember { sid: string; uid: string; mic: boolean; cam: boolean }
export interface Call { id: string; from: string; to: string; video: boolean; live: boolean; at: number }
/** Choices the server needs to know about. Everything else stays on the phone. */
export interface Account { lang: 'bn' | 'en'; msgs: boolean; calls: boolean; games: boolean; social: boolean; showOnline: boolean; video: boolean; voice: boolean; chat: boolean }
export const ACCOUNT: Account = { lang: 'bn', msgs: true, calls: true, games: true, social: true, showOnline: true, video: true, voice: true, chat: true };
export interface AdminInfo { open: boolean; code: string; people: number; online: number; posts: number; size: number; banned: User[]; reports: { post: Post; n: number }[]; rooms: RoomInfo[]; fights?: FightInfo[]; off: Off }

/** Conversation id: "g:..." for a group (the very first one is "adda"), or the two member ids in a fixed order. */
export const isGroup = (conv: string) => conv === 'adda' || conv.startsWith('g:');
export const dmId = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export type FriendDo = 'add' | 'accept' | 'decline' | 'cancel' | 'remove' | 'block' | 'unblock';
export type ToServer =
  | { t: 'auth'; token: string; active: boolean; bg?: boolean; v?: string; /** the app that is only Dead Zone */ app?: 'dz' }
  | { t: 'active'; on: boolean }
  | { t: 'msg'; conv: string; text: string; cid: string; kind?: 'image' | 'voice' } | { t: 'unsend'; id: number }
  | { t: 'history'; conv: string; before: number } | { t: 'read'; conv: string; id: number } | { t: 'typing'; conv: string }
  | { t: 'profile'; name: string; bio: string; color: number } | { t: 'account'; account: Account }
  // people
  | { t: 'friend'; uid: string; do: FriendDo } | { t: 'find'; q: string; from: number } | { t: 'tagFind'; q: string; /** the post that is commented on */ post?: number } | { t: 'who'; uid: string } | { t: 'board'; week: boolean } | { t: 'seen' }
  // feed
  | { t: 'feed'; scope: string; before: number } // scope: "all", "friends" or a user id
  | { t: 'post'; text: string; image: string | null; pub: boolean; kind: Post['kind']; game?: PlayId; match?: number; solo?: { moves: number; secs: number }; /** chosen from the list */ tags?: string[] } | { t: 'unpost'; id: number }
  | { t: 'like'; id: number; e: string | null } | { t: 'comments'; id: number } | { t: 'comment'; id: number; text: string; to?: number; tags?: string[] } | { t: 'likeComment'; id: number; on: boolean } | { t: 'uncomment'; id: number } | { t: 'take'; id: number } | { t: 'report'; id: number }
  // groups
  | { t: 'newGroup'; name: string; uids: string[] } | { t: 'groupName'; id: string; name: string } | { t: 'groupAdd'; id: string; uids: string[] } | { t: 'groupKick'; id: string; uid: string; ban: boolean } | { t: 'groupUnban'; id: string; uid: string } | { t: 'groupAdmin'; id: string; uid: string; on: boolean } | { t: 'groupLeave'; id: string }
  | { t: 'nick'; conv: string; uid: string; name: string }
  // tables
  | { t: 'create'; game: GameId; opts: Partial<Opts> } | { t: 'opts'; opts: Partial<Opts> }
  | { t: 'join'; code: string } | { t: 'watch'; code: string } | { t: 'leave' } | { t: 'start' } | { t: 'bot' } | { t: 'kick'; seat: number } | { t: 'resume' } | { t: 'closeTable'; code: string }
  | { t: 'invite'; uid: string } | { t: 'share'; convs: string[] } | { t: 'askPlay'; seat: number } | { t: 'letPlay'; uid: string; ok: boolean; seat?: number }
  | { t: 'act'; a: GameAction } | { t: 'tutor'; on: boolean } | { t: 'react'; e: string } | { t: 'say'; text: string }
  | { t: 'askTalk' } | { t: 'allowTalk'; uid: string; ok: boolean }
  | { t: 'hotspot'; list: Match[] }
  | FightDo | DzDo
  // calls
  | { t: 'call'; to: string; video: boolean } | { t: 'accept'; id: string } | { t: 'hangup'; id: string }
  | { t: 'voice'; ch: string | null; mic: boolean; cam: boolean } | { t: 'rtc'; to: string; data: unknown }
  // the owner of the app
  | { t: 'admin' } | { t: 'ban'; uid: string; on: boolean } | { t: 'removeUser'; uid: string } | { t: 'signup'; open: boolean; code: string } | { t: 'news'; text: string } | { t: 'clearReport'; id: number } | { t: 'switch'; what: keyof Off; off: boolean };

export type ToClient =
  | { t: 'hello'; me: string; sid: string; now: number; users: User[]; rels: Record<string, Rel>; groups: Group[]; nicks: Nick[]; notes: Note[]; msgs: Msg[]; reads: { conv: string; uid: string; id: number }[]; stats: Stat[]; matches: Match[]; rooms: RoomInfo[]; calls: string[]; ice: unknown[]; account: Account; latest: string; off: Off; /** the app Dead Zone runs on a phone of this account */ zoneApp?: boolean }
  | { t: 'off'; off: Off }
  | { t: 'user'; user: User } | { t: 'gone'; uid: string } | { t: 'rel'; user: User; rel: Rel | null }
  | { t: 'tagFound'; q: string; users: User[] } | { t: 'found'; q: string; from: number; users: User[]; end: boolean } | { t: 'who'; uid: string; stats: Stat[]; friends: number; matches: Match[] } | { t: 'board'; week: boolean; rows: Row[]; users: User[] }
  | { t: 'feed'; scope: string; before: number; posts: Post[]; users: User[]; end: boolean } | { t: 'post'; post: Post; user: User; /** the tagged */ users?: User[] } | { t: 'postStat'; id: number; likes: Record<string, number>; comments: number; mine?: string | null } | { t: 'postGone'; id: number }
  | { t: 'comments'; id: number; post: Post | null; list: Comment[]; users: User[] } | { t: 'comment'; comment: Comment; user: User; users?: User[] } | { t: 'commentStat'; post: number; id: number; likes: number; mine?: boolean } | { t: 'commentGone'; post: number; id: number }
  | { t: 'note'; note: Note; user: User | null }
  | { t: 'group'; group: Group; users: User[]; mine?: boolean } | { t: 'groupGone'; id: string } | { t: 'nick'; nick: Nick }
  | { t: 'msg'; msg: Msg } | { t: 'unsent'; conv: string; id: number } | { t: 'history'; conv: string; msgs: Msg[]; end: boolean }
  | { t: 'read'; conv: string; uid: string; id: number } | { t: 'typing'; conv: string; uid: string }
  | { t: 'rooms'; rooms: RoomInfo[]; users: User[] } | { t: 'room'; room: RoomView | null; now: number; users?: User[] }
  | { t: 'fights'; list: FightInfo[]; users: User[] } | { t: 'fight'; room: FightView | null; users?: User[] } | { t: 'fightGo'; ok: boolean } | { t: 'zoneApp' } | { t: 'fightSay'; uid: string; text?: string; emo?: number } | { t: 'dz'; me?: Mine; who?: DzCard } | { t: 'dzBoard'; all: boolean; list: BoardRow[]; users: User[] } | { t: 'dzAsk'; ask: Ask; user: User } | { t: 'dzAns'; uid: string; ok: boolean } | { t: 'dzNow'; list: NowRow[] }
  | { t: 'react'; seat: number; uid: string; e: string } | { t: 'said'; said: Said }
  | { t: 'match'; match: Match; stats: Stat[] }
  | { t: 'call'; call: Call | null; ended?: string; user?: User }
  | { t: 'voice'; ch: string; members: VoiceMember[] } | { t: 'rtc'; from: string; data: any }
  | { t: 'admin'; info: AdminInfo } | { t: 'logout'; why?: 'banned' } | { t: 'err'; code: string; name?: string } | { t: 'ok'; code: string };
/** Sent to the phone's background connection, already in the owner's language. The phone repeats ack as { t: 'got', ack }, so the server knows that the notice really arrived. */
export type Channel = 'messages' | 'calls' | 'games' | 'social' | 'updates';
export type ToPhone = { t: 'ready' } | { t: 'notice'; title: string; body: string; channel: Channel; tag: string; open: string; ack?: string } | { t: 'unnotice'; tag: string } | { t: 'logout' };
export const REACTIONS = ['😂', '🔥', '😎', '😭', '👏', '😡', '🤔', '❤️', '😱', '🙏', '👑', '🫡'];
