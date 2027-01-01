import { useSyncExternalStore } from 'react';
import { secureRng } from '../shared/cards';
import { actor, applyAction, botSeat, dealMs, isDeal, newTable, runDue, startGame, viewFor, type GameAction, type GameId, type Opts, type Result, type Said, type Table } from '../shared/table';
import { ACCOUNT, ALL_ON, isGroup, type Account, type AdminInfo, type Call, type Comment, type Group, type Match, type Msg, type Note, type Off, type PlayId, type Post, type Rel, type Row, type RoomInfo, type RoomView, type Stat, type ToClient, type ToServer, type User, type VoiceMember } from '../shared/protocol';
import { isFightCode, type Ask, type BoardRow, type Card as DzCard, type FightDo, type FightInfo, type FightView, type Mine, type NowRow } from '../shared/dz/lobby';
import type { Setup } from '../shared/dz/match';
import type { LanGame, LanPerson } from '../shared/lan';
import { errText, getLang, num, setLang, t, type Lang } from './i18n';
import { zonePc, zonePhone, showPc, isPc, onlyDz, background, bars, clearNotices, isApp, onActive, onOpen, setVibrate, shellLang, signInShell, signOutShell, takeOpen } from './native';
import { voice } from './rtc';
import { ring, sfx, soundHidden, tuneSound, type Track } from './sound';

// ---------- Settings that live on this phone ----------
export type Theme = 'plaxo' | 'midnight' | 'emerald' | 'ruby' | 'ocean' | 'gold' | 'light';
export type TableArt = 'emerald' | 'royal' | 'ruby' | 'violet' | 'carbon';
export type Back = 'red' | 'navy' | 'green' | 'black';
export interface Prefs {
  lang: Lang; theme: Theme; table: TableArt; back: Back; sfx: boolean; sfxVol: number; music: boolean; musicVol: number; track: Track;
  vibrate: boolean; shuffle: 'full' | 'quick' | 'off'; tapPlay: boolean; bigCards: boolean; teach: boolean; ideas: boolean; speak: boolean; bg: boolean;
}
const PREFS: Prefs = { lang: 'bn', theme: 'plaxo', table: 'emerald', back: 'red', sfx: true, sfxVol: 0.8, music: true, musicVol: 0.35, track: 'lounge', vibrate: true, shuffle: 'full', tapPlay: true, bigCards: false, teach: true, ideas: true, speak: false, bg: true };

/** Screens that open on top of the tabs, one over the other. Back closes the last one. */
export type Page = { k: 'cards' } | { k: 'dz'; /** Call Off Bera, not Dead Zone */ cob?: boolean } | { k: 'bon'; /** the jungle, and which way to hunt */ mode?: 'match' | 'trek' } | { k: 'game'; id: Exclude<PlayId, 'jhor'> } | { k: 'solo' } | { k: 'chat'; id: string } | { k: 'group'; id: string } | { k: 'newGroup' } | { k: 'settings' } | { k: 'cardSettings' } | { k: 'notes' } | { k: 'lan'; game?: LanGame | 'cards' } | { k: 'find' } | { k: 'post'; id: number } | { k: 'compose'; kind: Post['kind']; game?: PlayId; match?: number; solo?: { moves: number; secs: number } } | { k: 'admin' };
/** hosting: the room runs in this phone. line: how the phone of the host can be reached */
export interface LanState { hosting: boolean; game: LanGame; code: string; host: string; hostName: string; ips: string[]; port: number; people: LanPerson[]; line: 'wait' | 'on'; ms: number; hold: { name: string; left: number } | null }
export interface Feed { ids: number[]; end: boolean; busy: boolean }
export interface State {
  token: string | null; server: string | null; latest: string | null; me: string; sid: string; link: 'off' | 'wait' | 'on'; ready: boolean; away: boolean;
  users: Record<string, User>; msgs: Record<string, Msg[]>; ended: Record<string, boolean>; reads: Record<string, Record<string, number>>;
  typing: Record<string, { uid: string; at: number }>; stats: Stat[]; matches: Match[]; rooms: RoomInfo[]; account: Account;
  rels: Record<string, Rel>; groups: Record<string, Group>; nicks: Record<string, string>; notes: Note[]; posts: Record<number, Post>; feeds: Record<string, Feed>; comments: Record<number, Comment[]>;
  /** who may be meant by the @ that is being typed */ tagFound: User[]; found: { q: string; ids: string[]; end: boolean } | null; board: { week: boolean; rows: Row[] } | null; who: Record<string, { stats: Stat[]; friends: number; matches: Match[] }>; admin: AdminInfo | null; update: number | 'install' | 'allow' | 'open' | null;
  room: RoomView | null; skew: number; practice: Table | null; reacts: { k: number; seat: number; uid: string; e: string }[]; bubbles: Record<string, Said>; unsaid: number;
  win: { result: Result; game: GameId } | null;
  /** playing by hotspot, see lan.ts */ lan: LanState | null; /** the host has a newer app */ lanOld: { v: string; base: string } | null;
  fight: FightView | null; fights: FightInfo[]; arena: { practice: Setup } | { url: string | (() => WebSocket); id: string } | null; arenaDone: boolean; leaving: boolean; /** the app Dead Zone is on a phone of this account as well */ zoneApp: boolean; dz: Mine | null; /** who calls me into his room, newest first */ asks: Ask[]; /** I followed somebody, but his room is full, playing or gone */ noRoom: { why: 'full' | 'busy' | 'gone'; from: string; code: string } | null; dzNow: NowRow[] | null; dzWho: Record<string, DzCard>; dzBoard: { all: boolean; list: BoardRow[] } | null; lobbySay: Record<string, { k: number; text?: string; emo?: number }>;
  call: Call | null; members: VoiceMember[]; voiceCh: string | null; off: Off; mic: boolean; cam: boolean; speaker: boolean; speaking: Record<string, boolean>; streams: number;
  toast: { k: number; text: string; from?: string; open?: string; bad?: boolean } | null; prefs: Prefs;
  tab: 'home' | 'friends' | 'inbox' | 'me'; stack: Page[]; person: string | null; tableOpen: boolean; ice: any[];
}
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') }; } catch { return d; } };
const keep = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

// ---------- Where the server is ----------
/** The app reads this small file from our GitHub repo, so the server can move without a new install. */
const CONFIG = 'https://raw.githubusercontent.com/TawhidAhmedgfx/Card-game/main/app.json';
const fixed = import.meta.env.VITE_SERVER || (import.meta.env.DEV ? 'http://localhost:8787' : isApp ? '' : location.origin);
/** Both our repo and the server know the newest version. The higher one counts. */
const newest = (v: string) => { const n = (x: string | null) => (x ?? '0').split('.').reduce((a, b) => a * 1000 + (+b || 0), 0); if (n(v) <= n(S.latest)) return; set({ latest: v }); if (n(v) > n(__VERSION__) && S.token && !onlyDz && !(S.tab === 'home' && !S.stack.length && !S.tableOpen)) toast(`${t('upTitle', num(v))}. ${t('upTap')}`, { open: 'update', long: true }); };
export async function findServer() {
  if (!isApp && fixed) return;
  try {
    const j = await (await fetch(`${CONFIG}?t=${Math.floor(Date.now() / 60_000)}`, { cache: 'no-store' })).json();
    if (typeof j.version === 'string') newest(j.version);
    if (!fixed && typeof j.server === 'string' && /^https:\/\/[\w.-]+$/.test(j.server) && j.server !== S.server) { keep('server', j.server); set({ server: j.server }); connect(); }
  } catch { /* offline: use the address from last time */ }
}

const fresh = { me: '', sid: '', link: 'off' as const, ready: false, users: {}, msgs: {}, ended: {}, reads: {}, typing: {}, stats: [], matches: [], rooms: [], account: ACCOUNT, rels: {}, groups: {}, nicks: {}, notes: [], posts: {}, feeds: {}, comments: {}, tagFound: [], found: null, board: null, who: {}, admin: null, room: null, reacts: [], bubbles: {}, unsaid: 0, win: null, lan: null, lanOld: null, fight: null, fights: [], arena: null, arenaDone: false, leaving: false, zoneApp: false, dz: null, asks: [], noRoom: null, dzNow: null, dzWho: {}, dzBoard: null, lobbySay: {}, call: null, members: [], voiceCh: null, off: ALL_ON, mic: true, cam: false, speaker: true, speaking: {}, streams: 0, stack: [], person: null, tableOpen: false, ice: [] };
let S: State = { ...fresh, token: read('token'), server: fixed || read('server') || __SERVER__ || null, away: false, latest: null, skew: 0, practice: null, toast: null, update: null, tab: 'home', prefs: load<Prefs>('prefs', PREFS) };
const subs = new Set<() => void>();
export const get = () => S;
export const set = (p: Partial<State>) => { S = { ...S, ...p }; subs.forEach(f => f()); };
export const watch = (f: (s: State) => void) => { const g = () => f(S); subs.add(g); return () => { subs.delete(g); }; };
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => sel(S));

/** Opens a screen. If it is already open somewhere below, everything above it closes instead. */
export function go(p: Page) { const id = JSON.stringify(p), i = S.stack.findIndex(x => JSON.stringify(x) === id); set({ stack: i < 0 ? [...S.stack.filter(x => p.k !== 'dz' || x.k !== 'dz'), p] : S.stack.slice(0, i + 1), person: null, tableOpen: false }); }
export const back = () => set({ stack: S.stack.slice(0, -1) });
/** a screen with panels of its own closes those first */
export const hook: { back: (() => boolean) | null } = { back: null };
const chatNow = () => { const p = S.stack.at(-1); return p?.k === 'chat' && !S.tableOpen ? p.id : null; };
const mix = (list?: User[]) => (list?.length ? { users: { ...S.users, ...Object.fromEntries(list.map(u => [u.id, u])) } } : {});
export function setPrefs(p: Partial<Prefs>) {
  const prefs = { ...S.prefs, ...p }; keep('prefs', JSON.stringify(prefs)); applyPrefs(prefs); set({ prefs });
  if (p.lang && S.link === 'on') setAccount({ lang: p.lang });
}
export function applyPrefs(p = S.prefs) {
  setLang(p.lang); shellLang(p.lang); document.documentElement.dataset.theme = p.theme; setVibrate(p.vibrate);
  tuneSound({ sfx: p.sfx, sfxVol: p.sfxVol, music: p.music, musicVol: p.musicVol, track: p.track });
  bars(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), p.theme === 'light'); background(p.bg);
}
export const setAccount = (p: Partial<Account>) => { const account = { ...S.account, ...p }; if (say({ t: 'account', account })) set({ account }); };
let tk = 0, toastTimer: ReturnType<typeof setTimeout>;
/** On a PC: a notification of Windows while the window lies behind others or is minimised. Phones have their own, also when the app is closed. */
function ding(from: string | undefined, text: string, open: string) {
  const a = S.account, call = open === 'call', may = call ? a.calls : open.startsWith('join:') ? a.games : open.startsWith('chat:') ? a.msgs : a.social; if (!isPc || !may || (document.hasFocus() && !document.hidden) || (onlyDz && !/^join:\d{5}$/.test(open))) return;
  try { const n = new Notification((from && S.users[from]?.name) || (onlyDz ? 'Dead Zone' : 'Plaxo'), { body: text, silent: true, tag: call ? 'call' : open }); n.onclick = () => { showPc(); n.close(); if (!call) openTarget(open); }; } catch (e) { console.warn(e); }
}
export const toast = (text: string, x: { from?: string; open?: string; bad?: boolean; long?: boolean } = {}) => { if (x.open) ding(x.from, text, x.open); clearTimeout(toastTimer); set({ toast: { k: ++tk, text, ...x } }); toastTimer = setTimeout(() => set({ toast: null }), x.long ? 7000 : x.from ? 4500 : 2600); };

// ---------- Connection ----------
let ws: WebSocket | null = null, retry = 0, timer: ReturnType<typeof setTimeout> | undefined, visible = !document.hidden, heard = 0;
/** While somebody plays by hotspot, everything about tables and matches goes to the phone of the host. */
const NEAR = new Set<string>(['create', 'opts', 'join', 'watch', 'leave', 'start', 'bot', 'kick', 'resume', 'closeTable', 'act', 'tutor', 'react', 'say', 'askPlay', 'letPlay', 'askTalk', 'allowTalk', 'share', 'invite', 'fight'] satisfies ToServer['t'][]), FAR = new Set<string>(['room', 'fight', 'fightSay', 'react', 'said'] satisfies ToClient['t'][]);
export const near: { say: ((m: ToServer) => boolean) | null; arena: ((path: string) => string | (() => WebSocket)) | null; hello: (() => void) | null } = { say: null, arena: null, hello: null };
/** Returns false when offline, so the caller can keep what the person typed. */
export function say(m: ToServer): boolean {
  if (S.lan && near.say && NEAR.has(m.t)) return near.say(m);
  if (ws?.readyState === WebSocket.OPEN && S.link === 'on') { ws.send(JSON.stringify(m)); return true; }
  toast(t('offline'), { bad: true }); return false;
}
export const sendBytes = (b: Uint8Array<ArrayBuffer>) => { if (ws?.readyState === WebSocket.OPEN) ws.send(b); };
export function connect() {
  if (!S.token || !S.server || (ws && ws.readyState <= WebSocket.OPEN)) return;
  clearTimeout(timer); set({ link: 'wait' });
  const w = (ws = new WebSocket(`${S.server.replace(/^http/, 'ws')}/ws`)); heard = Date.now(); w.binaryType = 'arraybuffer';
  w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: S.token!, active: visible, v: __VERSION__ } satisfies ToServer));
  w.onmessage = e => { heard = Date.now(); if (typeof e.data !== 'string') voice.bytes(new Uint8Array(e.data)); else if (e.data !== 'pong') { const m = JSON.parse(e.data) as ToClient; if (!(S.lan && FAR.has(m.t))) receive(m); } };
  w.onclose = () => { if (ws !== w) return; ws = null; set({ link: 'off' }); if (S.token) timer = setTimeout(connect, Math.min(15_000, 600 * 2 ** retry++)); };
}
setInterval(() => {
  if (ws?.readyState !== WebSocket.OPEN) return;
  if (Date.now() - heard > 45_000) return reconnect(); // half-dead mobile connection
  ws.send('ping');
}, 20_000);
function reconnect() { const old = ws; ws = null; try { old?.close(); } catch { /* gone */ } retry = 0; connect(); }
function seen(on: boolean) {
  if (on === visible && S.away === !on) return;  // the page can begin while the phone still shows something else
  visible = on; soundHidden(!on); set({ away: !on });
  if (on) { clearNotices(); void findServer(); if (!ws) { retry = 0; connect(); } else if (Date.now() - heard > 25_000) reconnect(); }
  if (ws?.readyState === WebSocket.OPEN && S.link === 'on') ws.send(JSON.stringify({ t: 'active', on } satisfies ToServer));
  { const c = chatNow(); if (on && c) markRead(c); }
}
document.addEventListener('visibilitychange', () => seen(!document.hidden));
onActive(seen); // the Android app says it itself, a WebView does not always notice
addEventListener('online', () => { retry = 0; void findServer(); connect(); });

export class ApiError extends Error {}
export async function api(path: string, body: BodyInit | null, isJson = true) {
  const r = await fetch(S.server + path, { method: 'POST', body, headers: { ...(isJson && { 'content-type': 'application/json' }), ...(S.token && { authorization: `Bearer ${S.token}` }) } })
    .catch(() => { throw new ApiError(t('e_net')); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(errText(j.error ?? 'failed'));
  return j;
}
export async function enter(kind: 'signup' | 'login', name: string, pin: string, code: string) {
  const { token } = await api(`/api/${kind}`, JSON.stringify({ name, pin, code, lang: getLang() }));
  keep('token', token); endPractice(); set({ token }); retry = 0; connect();
}
export async function signOut(remove = false) { if (remove) await api('/api/delete', '{}'); else await api('/api/logout', '{}').catch(() => {}); forget(); }
function forget() { voice.leave(); ring(null); signOutShell(); keep('token', null); const w = ws; ws = null; w?.close(); set({ ...fresh, token: null, tab: 'home' }); }

export function receive(m: ToClient) {
  switch (m.t) {
    case 'hello': {
      retry = 0;
      const msgs: State['msgs'] = {}, reads: State['reads'] = {};
      for (const x of m.msgs) (msgs[x.conv] ??= []).push(x);
      for (const r of m.reads) (reads[r.conv] ??= {})[r.uid] = r.id;
      newest(m.latest); const wasIn = S.voiceCh, first = !S.ready;
      set({ me: m.me, sid: m.sid, skew: m.now - Date.now(), users: { ...S.users, ...Object.fromEntries(m.users.map(u => [u.id, u])) }, rels: m.rels, groups: Object.fromEntries(m.groups.map(g => [g.id, g])), nicks: Object.fromEntries(m.nicks.map(n => [`${n.conv}|${n.uid}`, n.name])), notes: m.notes, msgs, reads, ended: {}, stats: m.stats, matches: m.matches, rooms: m.rooms, ice: m.ice, account: m.account, off: m.off ?? ALL_ON, zoneApp: !!m.zoneApp, link: 'on', ready: true, ...(!S.practice && !S.lan && { room: null }) }); near.hello?.(); if (S.arena && 'url' in S.arena && !S.lan && !S.arenaDone) fight({ do: 'enter', win: WIN, force: false }); // still mine?
      if (S.call && !m.calls.includes(S.call.id)) gotCall(null, S.call.id); // ended while we were away
      if (wasIn && S.voiceCh) voice.rejoin();
      { const c = chatNow(); if (c) markRead(c); }
      for (const f of new Set(['all', ...Object.keys(S.feeds)])) loadFeed(f, true);
      if (m.account.lang !== S.prefs.lang) setAccount({ lang: S.prefs.lang });
      signInShell(S.server!, S.token!); background(S.prefs.bg);
      const o = pending ?? (first ? takeOpen() : null); pending = null; if (o) openTarget(o);
      return;
    }
    case 'off': set({ off: m.off }); if (m.off.video && S.cam) void voice.setCam(false); return;
    case 'logout': forget(); if (m.why === 'banned') toast(t('banNote'), { bad: true }); return;
    case 'user': return set({ users: { ...S.users, [m.user.id]: m.user } });
    case 'gone': { const users = { ...S.users }; delete users[m.uid]; return set({ users, person: S.person === m.uid ? null : S.person, stack: S.stack.filter(p => !(p.k === 'chat' && p.id.split(':').includes(m.uid))) }); }
    case 'msg': {
      const { msg } = m, list = S.msgs[msg.conv] ?? [], typing = { ...S.typing }; delete typing[msg.conv];
      set({ msgs: { ...S.msgs, [msg.conv]: [...list.filter(x => !(x.id < 0 && x.cid === msg.cid)), msg] }, reads: { ...S.reads, [msg.conv]: { ...S.reads[msg.conv], [msg.from]: msg.id } }, typing });
      if (msg.from === S.me || msg.kind === 'call' || msg.kind === 'info') return;
      if (msg.kind === 'invite' && isFightCode(msg.text) && (!S.account.games || S.asks.some(a => a.by === msg.from && a.code === msg.text))) return;  // the card says it, or he wants none
      sfx('msg', 0.7);
      if (chatNow() === msg.conv && visible) return markRead(msg.conv);
      toast(preview(msg), { from: msg.from, open: msg.kind === 'invite' && !(S.lan && isFightCode(msg.text)) ? `join:${msg.text}` : `chat:${msg.conv}` });
      return;
    }
    case 'history': return set({ msgs: { ...S.msgs, [m.conv]: [...m.msgs, ...(S.msgs[m.conv] ?? [])] }, ended: { ...S.ended, [m.conv]: m.end } });
    case 'read': return set({ reads: { ...S.reads, [m.conv]: { ...S.reads[m.conv], [m.uid]: Math.max(m.id, S.reads[m.conv]?.[m.uid] ?? 0) } } });
    case 'typing': return set({ typing: { ...S.typing, [m.conv]: { uid: m.uid, at: Date.now() } } });
    case 'rooms': return set({ rooms: m.rooms, ...mix(m.users) });
    case 'match': return set({ matches: [m.match, ...S.matches.filter(x => !(m.match.key && x.key === m.match.key))], stats: m.stats });
    case 'room': if (m.users) set(mix(m.users)); return gotRoom(m.room, m.now - Date.now());
    case 'fights': return set({ fights: m.list, ...mix(m.users) });
    case 'fight': return gotFight(m.room, m.users);
    case 'fightGo': return gotGo(m.ok);
    case 'zoneApp': return set({ zoneApp: true });
    case 'fightSay': return set({ lobbySay: { ...S.lobbySay, [m.uid]: { k: Date.now(), text: m.text, emo: m.emo } } });
    case 'dz': return set({ ...(m.me && { dz: m.me }), ...(m.who && { dzWho: { ...S.dzWho, [m.who.uid]: m.who } }) });
    case 'dzNow': return set({ dzNow: m.list });
    case 'dzAsk': if (S.lan) return; sfx('msg', 0.8); set({ ...mix([m.user]), asks: [m.ask, ...S.asks.filter(a => a.by !== m.ask.by)].slice(0, 4) }); return ding(m.ask.by, `${t('askYou')}: ${m.ask.what[getLang()]}`, `join:${m.ask.code}`);
    case 'dzAns': return toast(t(m.ok ? 'askYes' : 'askLater', S.users[m.uid]?.name ?? ''));
    case 'dzBoard': return set({ dzBoard: { all: m.all, list: m.list }, ...mix(m.users) });
    case 'react': return showReact(m.seat, m.uid, m.e);
    case 'said': return gotSaid(m.said);
    case 'call': if (m.user) set(mix([m.user])); return gotCall(m.call, m.ended);
    case 'voice':
      if (m.ch === S.voiceCh) { if (!m.members.length) return voice.leave(); set({ members: m.members }); voice.sync(m.members); } // empty = we were taken out
      else if (S.room && m.ch === `room:${S.room.id}`) set({ members: m.members });
      return;
    case 'rtc': return void voice.signal(m.from, m.data);
    // ----- people -----
    case 'rel': { const rels = { ...S.rels }; if (m.rel) rels[m.user.id] = m.rel; else delete rels[m.user.id]; return set({ rels, ...mix([m.user]), ...(m.rel !== 'in' && { notes: S.notes.filter(n => !(n.kind === 'request' && n.from === m.user.id)) }) }); }
    case 'tagFound': return set({ tagFound: m.users });
    case 'found': return set({ ...mix(m.users), found: { q: m.q, ids: [...(m.from && S.found?.q === m.q ? S.found.ids : []), ...m.users.map(u => u.id)], end: m.end } });
    case 'who': return set({ who: { ...S.who, [m.uid]: { stats: m.stats, friends: m.friends, matches: m.matches } } });
    case 'board': return set({ ...mix(m.users), board: { week: m.week, rows: m.rows } });
    case 'note': set({ notes: [m.note, ...S.notes.filter(n => n.id !== m.note.id)].slice(0, 80), ...(m.user && mix([m.user])) }); if (m.note.kind === 'like') return; sfx('msg', 0.6); return toast(noteText(m.note), { ...(m.note.from && { from: m.note.from }), open: noteOpen(m.note) });
    // ----- feed -----
    case 'feed': { const old = m.before ? S.feeds[m.scope]?.ids ?? [] : []; return set({ ...mix(m.users), posts: { ...S.posts, ...Object.fromEntries(m.posts.map(p => [p.id, p])) }, feeds: { ...S.feeds, [m.scope]: { ids: [...old, ...m.posts.map(p => p.id).filter(i => !old.includes(i))], end: m.end, busy: false } } }); }
    case 'post': { const p = m.post, on = (k: string) => k === 'all' || k === p.uid || (k === 'friends' && (p.uid === S.me || S.rels[p.uid] === 'friend')); return set({ ...mix([...(m.users ?? []), m.user]), posts: { ...S.posts, [p.id]: p }, feeds: Object.fromEntries(Object.entries(S.feeds).map(([k, f]) => [k, on(k) && !f.ids.includes(p.id) ? { ...f, ids: [p.id, ...f.ids] } : f])) }); }
    case 'postStat': { const p = S.posts[m.id]; return p && set({ posts: { ...S.posts, [m.id]: { ...p, likes: m.likes, comments: m.comments, ...(m.mine !== undefined && { mine: m.mine }) } } }); }
    case 'postGone': { const posts = { ...S.posts }; delete posts[m.id]; return set({ posts, feeds: Object.fromEntries(Object.entries(S.feeds).map(([k, f]) => [k, { ...f, ids: f.ids.filter(i => i !== m.id) }])), stack: S.stack.filter(p => !(p.k === 'post' && p.id === m.id)) }); }
    case 'comments': { if (!m.post) { toast(t('postGone'), { bad: true }); return set({ stack: S.stack.filter(p => !(p.k === 'post' && p.id === m.id)) }); } return set({ ...mix(m.users), posts: { ...S.posts, [m.id]: m.post }, comments: { ...S.comments, [m.id]: m.list } }); }
    case 'comment': return set({ ...mix([...(m.users ?? []), m.user]), ...(S.comments[m.comment.post] && { comments: { ...S.comments, [m.comment.post]: [...S.comments[m.comment.post], m.comment] } }) });
    case 'commentGone': return S.comments[m.post] && set({ comments: { ...S.comments, [m.post]: S.comments[m.post].filter(c => c.id !== m.id && c.parent !== m.id) } });
    case 'commentStat': return S.comments[m.post] && set({ comments: { ...S.comments, [m.post]: S.comments[m.post].map(c => (c.id === m.id ? { ...c, likes: m.likes, mine: m.mine ?? c.mine } : c)) } });
    // ----- groups -----
    case 'group': set({ groups: { ...S.groups, [m.group.id]: m.group }, ...mix(m.users) }); if (m.mine) set({ stack: [...S.stack.filter(p => p.k !== 'newGroup'), { k: 'chat', id: m.group.id }] }); return;
    case 'groupGone': { const groups = { ...S.groups }, msgs = { ...S.msgs }; delete groups[m.id]; delete msgs[m.id]; return set({ groups, msgs, stack: S.stack.filter(p => !((p.k === 'chat' || p.k === 'group') && p.id === m.id)) }); }
    case 'nick': return set({ nicks: { ...S.nicks, [`${m.nick.conv}|${m.nick.uid}`]: m.nick.name } });
    case 'unsent': return set({ msgs: { ...S.msgs, [m.conv]: (S.msgs[m.conv] ?? []).filter(x => x.id !== m.id) } });
    case 'admin': return set({ admin: m.info, ...mix(m.info.banned) });
    case 'ok': return toast(t(m.code === 'posted' ? 'posted' : m.code === 'shared' ? 'sharedOk' : 'reported'));
    case 'err': { const why = asking && Date.now() - asking.at < 15_000 ? ({ fight_full: 'full', fight_busy: 'busy', no_table: 'gone' } as const)[m.code] : null; sfx('bad', 0.6); if (why) { set({ noRoom: { why, from: asking!.from, code: asking!.code } }); asking = null; return; } }
      return toast(errText(m.code, m.name), { bad: true });
  }
}
/** A person's nickname in this chat, or their own name. */
export const nameIn = (s: State, conv: string, uid: string) => s.nicks[`${conv}|${uid}`] || s.users[uid]?.name || '';
export const preview = (m: Msg, s = S) => (m.kind === 'invite' ? t('invites') : m.kind === 'missed' ? t('missed') : m.kind === 'call' ? t('callDone') : m.kind === 'image' ? t('sentPhoto') : m.kind === 'voice' ? t('sentVoice') : m.kind === 'info' ? infoText(m, s) : m.text);
export function infoText(m: Msg, s = S): string {
  try {
    const i = JSON.parse(m.text), who = m.from === s.me ? t('you') : s.users[m.from]?.name ?? '', whom = i.uid === s.me ? t('you') : s.users[i.uid]?.name ?? '';
    const say1 = (x: string) => (getLang() === 'en' ? x : (m.from === s.me ? x.replace('েছে', 'েছ') : x).replace('তুমি কে ', 'তোমাকে ').replace('তুমি এর ', 'তোমার ')); // Bengali verbs and pronouns change for "you"
    return say1(i.k === 'made' ? t('i_made', who) : i.k === 'photo' ? t('i_photo', who) : i.k === 'left' ? t('i_left', who) : i.k === 'name' ? t('i_name', who, i.name) : i.k === 'nick' ? (i.name ? t('i_nick', who, whom, i.name) : t('i_nick0', who, whom)) : i.k === 'add' ? t('i_add', who, whom) : i.k === 'kick' ? t('i_kick', who, whom) : i.k === 'ban' ? t('i_ban', who, whom) : t('i_admin', who, whom));
  } catch { return ''; }
}
export const noteText = (n: Note) => (n.kind === 'like' ? t('n_like', n.text) : n.kind === 'comment' ? t('n_comment', n.text) : n.kind === 'reply' ? t('n_reply', n.text) : n.kind === 'clike' ? t('n_clike', n.text) : n.kind === 'tag' ? t('n_tag', n.text) : n.kind === 'ctag' ? t('n_ctag', n.text) : n.kind === 'request' ? t('n_request') : n.kind === 'friend' ? t('n_friend') : n.kind === 'take' ? t('n_take') : n.kind === 'invite' ? t('n_invite', num(n.ref)) : n.kind === 'group' ? t('n_group', n.text) : n.text);
export const noteOpen = (n: Pick<Note, 'kind' | 'ref'>) => (n.kind === 'invite' ? `join:${n.ref}` : `note:${n.kind}:${n.ref}`);

// ---------- Chat ----------
let cid = 0;
const hold = (conv: string, m: Partial<Msg>) => set({ msgs: { ...S.msgs, [conv]: [...(S.msgs[conv] ?? []), { id: -cid, conv, from: S.me, text: '', kind: 'text', at: Date.now() + S.skew, ...m }] } });
export function sendText(conv: string, text: string): boolean {
  const c = `${S.sid}-${++cid}`;
  if (!say({ t: 'msg', conv, text, cid: c })) return false;
  hold(conv, { text, cid: c }); return true;
}
export const upload = async (b: Blob): Promise<string> => (await api('/api/file', b, false)).id;
/** Shows the picture or voice note at once, uploads it, then sends it. */
export async function sendFile(conv: string, kind: 'image' | 'voice', blob: Blob, extra: string) {
  const c = `${S.sid}-${++cid}`, url = URL.createObjectURL(blob);
  hold(conv, { text: `${url}|${extra}`, kind, cid: c });
  try { if (!say({ t: 'msg', conv, text: `${await upload(blob)}|${extra}`, kind, cid: c })) throw new ApiError(t('e_net')); }
  catch (e) { console.error(e); set({ msgs: { ...S.msgs, [conv]: (S.msgs[conv] ?? []).filter(m => m.cid !== c) } }); toast(e instanceof ApiError ? e.message : t('e_bad_file'), { bad: true }); }
}
export function markRead(conv: string) {
  const last = S.msgs[conv]?.findLast(m => m.id > 0);
  if (last && S.link === 'on' && (S.reads[conv]?.[S.me] ?? 0) < last.id) say({ t: 'read', conv, id: last.id });
}
export const unread = (s: State, conv: string) => { const r = s.reads[conv]?.[s.me] ?? 0; return (s.msgs[conv] ?? []).filter(m => m.id > r && m.from !== s.me && m.kind !== 'call' && m.kind !== 'info').length; };
export const openChat = (conv: string) => { go({ k: 'chat', id: conv }); markRead(conv); };
export const mayWrite = (s: State, conv: string) => (isGroup(conv) ? !!s.groups[conv] : s.rels[conv.split(':').find(x => x !== s.me)!] === 'friend');
export function loadFeed(scope: string, again = false) { const f = S.feeds[scope]; if (S.link !== 'on' || f?.busy || (f?.end && !again)) return; if (say({ t: 'feed', scope, before: again || !f ? 0 : f.ids.at(-1) ?? 0 })) set({ feeds: { ...S.feeds, [scope]: { ids: f?.ids ?? [], end: false, busy: true } } }); }
let pending: string | null = null;
/** Where a tapped notification leads. Waits for the connection when the app was closed. */
export function openTarget(o: string) {
  if (S.link !== 'on') { pending = o; return; }
  if (o.startsWith('chat:')) openChat(o.slice(5));
  if (o.startsWith('join:')) joinRoom(o.slice(5));
  if (o === 'table' && S.room) set({ tableOpen: true, person: null });
  if (o === 'update') { set({ stack: [], tab: 'home', person: null }); void findServer(); }
  if (o.startsWith('note:')) {
    const [, kind, ...rest] = o.split(':'), ref = rest.join(':');
    if (['like', 'comment', 'reply', 'clike', 'tag', 'ctag'].includes(kind)) go({ k: 'post', id: +ref });
    else if (kind === 'request') set({ stack: [], tab: 'friends', person: null, tableOpen: false });
    else if (kind === 'friend') set({ person: ref });
    else if (kind === 'group') openChat(ref);
    else go({ k: 'notes' });
  }
}
onOpen(openTarget);

// ---------- Tables ----------
function gotRoom(room: RoomView | null, skew: number) {
  const old = S.room, a = old?.view, b = room?.view, same = !!room && !!old && old.id === room.id;
  if (b && a && same) {
    if ('trick' in b && 'trick' in a) { if (b.played.length > a.played.length) sfx('throw'); if (b.phase === 'trickEnd' && a.phase !== 'trickEnd') sfx('collect', 0.5, 1, 0.8); }
    if (b.kind === 'teenpatti' && a.kind === 'teenpatti') { if (b.pot > a.pot && b.phase !== 'deal') sfx('chip'); if (b.phase === 'roundEnd' && a.phase !== 'roundEnd') sfx('pot', 1, 1, 0.3); }
    if ('laid' in b && 'laid' in a) { if (b.phase === 'discard' && a.phase === 'draw') sfx('deal', 0.7); else if (a.phase === 'discard' && b.phase !== 'discard') sfx('throw'); if (b.phase === 'roundEnd' && a.phase !== 'roundEnd') sfx('fan', 0.8, 1, 0.2); }
  }
  if (b && b.me >= 0 && actor(b) === b.me && !(a && actor(a) === a.me && a.phase === b.phase)) sfx('turn', 0.7);
  { const n = room && room.mySeat >= 0 ? room.seats[room.mySeat]?.auto ?? 0 : 0; if (same && !S.practice && n > (old!.seats[old!.mySeat]?.auto ?? 0) && old!.mySeat === room!.mySeat) toast(t('autoPlayed'), { bad: true }); }
  const over = same && room!.result && room!.result.id !== old!.result?.id && !!a;
  if (over) { const mine = room!.result!.rows.findIndex(r => r.uid === (S.practice ? 'me' : S.me)); sfx(room!.mySeat < 0 || mine < room!.result!.winners ? 'win' : 'lose', 0.9); }
  if (old && !room && S.voiceCh?.startsWith('room:')) voice.leave();
  set({ room, skew, tableOpen: room ? (same ? S.tableOpen : true) : false, ...(!same && { bubbles: {}, unsaid: 0, reacts: [], win: null }), ...(over && { win: { result: room!.result!, game: room!.game } }), ...(b && { win: null }), ...(!room && !S.voiceCh && { members: [] }) });
}
const goTable = { person: null };
export const joinRoom = (code: string) => { if (isFightCode(code)) return joinFight(code); endPractice(); if (S.room?.code === code) return set({ tableOpen: true, ...goTable }); if (say({ t: 'join', code })) set(goTable); };
/** The id of a table is enough to watch it. */
export const watchRoom = (id: string) => { endPractice(); if (S.room?.id === id) return set({ tableOpen: true, ...goTable }); if (say({ t: 'watch', code: id })) set(goTable); };
export const createRoom = (game: GameId, opts: Partial<Opts>) => { endPractice(); say({ t: 'create', game, opts }); };
let rk = 0;
function showReact(seat: number, uid: string, e: string) { const k = ++rk; sfx('pop'); set({ reacts: [...S.reacts, { k, seat, uid, e }] }); setTimeout(() => set({ reacts: S.reacts.filter(r => r.k !== k) }), 2600); }
export const react = (e: string) => (S.practice ? showReact(0, 'me', e) : say({ t: 'react', e }));
function gotSaid(x: Said) {
  if (!S.room) return;
  if (x.uid !== S.me) sfx('msg', 0.5);
  set({ room: { ...S.room, said: [...S.room.said, x].slice(-40) }, bubbles: { ...S.bubbles, [x.uid]: x }, unsaid: S.unsaid + (x.uid === S.me ? 0 : 1) });
  setTimeout(() => { if (S.bubbles[x.uid]?.id === x.id) { const bubbles = { ...S.bubbles }; delete bubbles[x.uid]; set({ bubbles }); } }, 5000);
}

// Practice games run fully on the phone, no internet needed
let pt: ReturnType<typeof setTimeout> | undefined;
export function startPractice(game: GameId, opts: Partial<Opts>, bots: number) {
  const p = newTable('', game, opts, 'me', S.users[S.me]?.name ?? '');
  for (let i = 0; i < bots; i++) p.seats.push(botSeat(p));
  startGame(p, secureRng, Date.now()); pushPractice(p);
}
function pushPractice(p: Table) {
  clearTimeout(pt);
  const { state, ...rest } = p, dealing = !!state && isDeal(state);
  // On your own table the shuffle may be as short as you like
  if (dealing && S.prefs.shuffle !== 'full') p.due = Date.now() + (S.prefs.shuffle === 'off' ? 60 : dealMs(state) / 2);
  const room: RoomView = { ...structuredClone({ ...rest, due: p.due }), mySeat: 0, view: structuredClone(viewFor(p, 0)), hands: null };
  gotRoom(room, 0); set({ practice: p, tableOpen: true });
  const mine = state && !dealing && p.due - Date.now() > 10_000;
  if (p.status === 'playing' && !mine) pt = setTimeout(() => { runDue(p, secureRng, Date.now()); pushPractice(p); }, Math.max(0, p.due - Date.now()));
}
export function skipDeal() { const p = S.practice; if (p?.state && isDeal(p.state)) { runDue(p, secureRng, Date.now()); pushPractice(p); } }
export const again = () => { set({ win: null }); const p = S.practice; if (p) { startGame(p, secureRng, Date.now()); pushPractice(p); } else say({ t: 'start' }); };
export function endPractice() { clearTimeout(pt); if (S.practice) set({ practice: null, room: null, tableOpen: false, win: null }); }
export function act(a: GameAction) { const p = S.practice; if (p) { if (applyAction(p, 0, a, Date.now(), secureRng)) pushPractice(p); } else say({ t: 'act', a }); }
export const leaveTable = () => (S.practice ? endPractice() : say({ t: 'leave' }));
/** In a real match this only gives ideas, and the others can see that it is on. */
export const setIdeas = (on: boolean) => { setPrefs({ ideas: on }); if (S.room && !S.practice && S.room.mySeat >= 0) say({ t: 'tutor', on }); };

// ---------- ডেড জোন ----------
export const fight = (m: { [K in FightDo['do']]: Omit<Extract<FightDo, { do: K }>, 't'> }[FightDo['do']]) => { if (m.do === 'make' || m.do === 'join') begun = Date.now(); return say({ t: 'fight', ...m } as FightDo); };
/** the invitation I follow right now */
let asking: { code: string; from: string; at: number } | null = null, wanted = '';
const joinFight = (code: string) => { if (!handOver(code)) joinHere(code); };
/** Plaxo and Dead Zone are both there: an invitation into Dead Zone opens in Dead Zone. Whoever already has a room here stays here. */
function handOver(code: string) {
  if (onlyDz || !isApp || S.lan || S.fight || S.arena) return false; const to = `join:${code}`, done = () => set({ person: null, asks: S.asks.filter(a => a.code !== code) });
  if (isPc) { if (!zonePc(to)) return false; done(); return true; }
  if (!S.zoneApp) return false; const had = document.hasFocus(); zonePhone(to); toast(t('toZone')); const end = Date.now() + 5000, i = setInterval(() => { if (S.away || (had && !document.hasFocus()) || S.fight?.code === code /* he is in the room already, by the other app */) { /* the other app comes to the front; a slow phone needs a while to draw it */ clearInterval(i); done(); } else if (Date.now() > end) { clearInterval(i); joinHere(code); } }, 100); return true;
}
/** the page of the game a party plays: Dead Zone, or Call Off Bera */
const zone = (): Page => { const r = S.fight?.rules; return { k: 'dz', ...(r?.place === 'bera' && (r.mode === 'rounds' || r.mode === 'fight') && { cob: true }) }; };
const joinHere = (code: string) => { endPractice(); const from = S.asks.find(a => a.code === code)?.by ?? Object.values(S.msgs).flat().filter(m => m.kind === 'invite' && m.text === code && m.from !== S.me).at(-1)?.from; set({ person: null, noRoom: null, asks: S.asks.filter(a => a.code !== code) }); if (S.fight?.code === code) return go(zone()); asking = from ? { code, from, at: Date.now() } : null; fight({ do: 'join', code, ...(from && { ask: true }) }); };
export const askLater = (a: Ask, tell = true) => { set({ asks: S.asks.filter(x => x !== a) }); if (tell && S.link === 'on') fight({ do: 'later', code: a.code }); };
/** the room of the other one is closed: a new one of mine, and he is called into it */
export const newTeam = (uid: string) => { set({ noRoom: null }); if (S.fight?.status === 'lobby') { go(zone()); fight({ do: 'invite', uid }); toast(t('askSent')); return; } let pick = {}; try { pick = JSON.parse(localStorage.getItem('dz-pick') ?? '{}') as object; } catch { /* private window */ } wanted = uid; fight({ do: 'make', kind: 'squad', rules: pick, open: false }); };
export const waitThere = (code: string) => { set({ noRoom: null }); fight({ do: 'join', code }); };
function gotFight(room: FightView | null, users?: User[]) {
  const old = S.fight; if (users) set(mix(users)); if (!room && S.voiceCh?.startsWith('dz:')) voice.leave();
  // The same account may be open in another app or on another device. What I did not begin here changes nothing on this screen.
  const fresh = !!room && (!old || old.id !== room.id), here = !!S.lan || (room?.other === false && (!S.zoneApp || !!room.arena)) /* the room may belong to the app Dead Zone, closed a moment ago: Home has a button into it */ || Date.now() - begun < 20_000, busy = !!S.arena && 'practice' in S.arena;
  set({ fight: room, asks: room ? S.asks.filter(a => a.code !== room.code) : S.asks, ...(!room && S.arena && 'url' in S.arena && !S.arenaDone && { arena: null, leaving: false }) });
  if (room?.arena && room.arena !== old?.arena && !room.other && (!busy || (fresh && here))) { if (S.lan) enterNow(); else { clearTimeout(gate); gate = setTimeout(enterFight, (onlyDz || S.stack.at(-1)?.k === 'dz') && document.hasFocus() ? 0 : S.away ? 2500 : 700); } } // the window he looks at asks first
  if (fresh && here) { asking = null; if (S.arena && 'practice' in S.arena) set({ arena: null, arenaDone: false, leaving: false }); go(zone()); if (wanted && room.host === S.me) { const uid = wanted; wanted = ''; fight({ do: 'invite', uid }); toast(t('askSent')); } }
}
/** which window this is, for the server */ const WIN = Math.random().toString(36).slice(2, 12);
let begun = 0, gate: ReturnType<typeof setTimeout> | undefined;
const enterNow = () => { const a = S.fight?.arena; clearTimeout(gate); if (!a || (S.arena && 'url' in S.arena && S.arena.id === a)) return; set({ arena: { url: S.lan && near.arena ? near.arena(a) : `${S.server!.replace(/^http/, 'ws')}${a}`, id: a }, arenaDone: false, leaving: false }); };
/** One window of an account plays a match. The server says whether it may be this one; force: also when another one has it. */
export const enterFight = (force = false) => { if (!S.fight?.arena) return; if (S.lan) return enterNow(); fight({ do: 'enter', win: WIN, force: force === true }); clearTimeout(gate); gate = setTimeout(enterNow, 4000); };
function gotGo(ok: boolean) { clearTimeout(gate); if (ok) return enterNow(); if (S.arena && 'url' in S.arena && !S.arenaDone) set({ arena: null, leaving: false }); if (!S.away) toast(t('elsewhere'), { long: true }); }
export const practiceFight = (p: Setup) => set({ arena: { practice: p }, arenaDone: false, leaving: false });
/** lost: I did not want to go, so by hotspot I stay in the room */
export const leaveArena = (lost = false) => { const a = S.arena, done = S.arenaDone || (lost && !!S.lan); set({ arena: null, leaving: false, arenaDone: false }); if (a && 'url' in a && !done) fight({ do: 'leave' }); };

// ---------- Calls ----------
function gotCall(call: Call | null, ended?: string) {
  if (!call) { if (S.call && S.call.id === ended) { ring(null); if (S.voiceCh === `call:${ended}`) voice.leave(); set({ call: null }); sfx('off'); } return; }
  const wasLive = S.call?.live; set({ call });
  if (call.live) { ring(null); if (!wasLive) { if (call.from === S.me || accepted === call.id) void voice.join(`call:${call.id}`, call.video); else set({ call: null }); } }
  else { ring(call.from === S.me ? 'out' : 'in'); if (call.from !== S.me) ding(call.from, t(call.video ? 'vCalling' : 'calling'), 'call'); }
}
let accepted = '';
export const startCall = (to: string, video: boolean) => { if (!S.call && say({ t: 'call', to, video })) set({ person: null }); };
export const acceptCall = () => { if (S.call) { accepted = S.call.id; say({ t: 'accept', id: S.call.id }); } };
export const hangUp = () => { if (S.call) { ring(null); if (!say({ t: 'hangup', id: S.call.id })) { voice.leave(); set({ call: null }); } } };
/** Your friends, those online first. */
export const people = (s: State) => Object.values(s.users).filter(u => s.rels[u.id] === 'friend').sort((a, b) => +b.online - +a.online || b.lastSeen - a.lastSeen);
