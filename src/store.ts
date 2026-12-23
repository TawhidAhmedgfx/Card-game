import { useSyncExternalStore } from 'react';
import { secureRng } from '../shared/cards';
import { applyAction, botSeat, dealMs, dealtCards, newTable, runDue, startGame, viewFor, type GameAction, type GameId, type Opts, type Result, type Said, type Table } from '../shared/table';
import { ACCOUNT, type Account, type Call, type Match, type Msg, type RoomInfo, type RoomView, type Stat, type ToClient, type ToServer, type User, type VoiceMember } from '../shared/protocol';
import { errText, getLang, num, setLang, t, type Lang } from './i18n';
import { background, bars, clearNotices, isApp, onActive, onOpen, setVibrate, shellLang, signInShell, signOutShell, takeOpen } from './native';
import { voice } from './rtc';
import { ring, sfx, soundHidden, tuneSound, type Track } from './sound';

// ---------- Settings that live on this phone ----------
export type Theme = 'midnight' | 'emerald' | 'ruby' | 'ocean' | 'gold' | 'light';
export type TableArt = 'emerald' | 'royal' | 'ruby' | 'violet' | 'carbon';
export type Back = 'red' | 'navy' | 'green' | 'black';
export interface Prefs {
  lang: Lang; theme: Theme; table: TableArt; back: Back; sfx: boolean; sfxVol: number; music: boolean; musicVol: number; track: Track;
  vibrate: boolean; shuffle: 'full' | 'quick' | 'off'; tapPlay: boolean; bigCards: boolean; teach: boolean; ideas: boolean; speak: boolean; bg: boolean;
}
const PREFS: Prefs = { lang: 'bn', theme: 'midnight', table: 'emerald', back: 'red', sfx: true, sfxVol: 0.8, music: true, musicVol: 0.35, track: 'lounge', vibrate: true, shuffle: 'full', tapPlay: true, bigCards: false, teach: true, ideas: true, speak: false, bg: true };

export interface State {
  token: string | null; server: string | null; latest: string | null; me: string; sid: string; link: 'off' | 'wait' | 'on'; ready: boolean;
  users: Record<string, User>; msgs: Record<string, Msg[]>; ended: Record<string, boolean>; reads: Record<string, Record<string, number>>;
  typing: Record<string, { uid: string; at: number }>; stats: Stat[]; matches: Match[]; rooms: RoomInfo[]; account: Account; code: string | null;
  room: RoomView | null; skew: number; practice: Table | null; reacts: { k: number; seat: number; uid: string; e: string }[]; bubbles: Record<string, Said>; unsaid: number;
  win: { result: Result; game: GameId } | null;
  call: Call | null; members: VoiceMember[]; voiceCh: string | null; mic: boolean; cam: boolean; speaker: boolean; speaking: Record<string, boolean>; streams: number;
  toast: { k: number; text: string; from?: string; open?: string; bad?: boolean } | null; prefs: Prefs;
  tab: 'home' | 'friends' | 'inbox' | 'me'; chat: string | null; person: string | null; settings: boolean; tableOpen: boolean; ice: any[];
}
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') }; } catch { return d; } };
const keep = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

// ---------- Where the server is ----------
/** The app reads this small file from our GitHub repo, so the server can move without a new install. */
const CONFIG = 'https://raw.githubusercontent.com/TawhidAhmedgfx/Card-game/main/app.json';
const fixed = import.meta.env.VITE_SERVER || (import.meta.env.DEV ? 'http://localhost:8787' : isApp ? '' : location.origin);
export async function findServer() {
  if (!isApp && fixed) return;
  try {
    const j = await (await fetch(`${CONFIG}?t=${Math.floor(Date.now() / 60_000)}`, { cache: 'no-store' })).json();
    if (typeof j.version === 'string') set({ latest: j.version });
    if (!fixed && typeof j.server === 'string' && /^https:\/\/[\w.-]+$/.test(j.server) && j.server !== S.server) { keep('server', j.server); set({ server: j.server }); connect(); }
  } catch { /* offline: use the address from last time */ }
}

const fresh = { me: '', sid: '', link: 'off' as const, ready: false, users: {}, msgs: {}, ended: {}, reads: {}, typing: {}, stats: [], matches: [], rooms: [], account: ACCOUNT, code: null, room: null, reacts: [], bubbles: {}, unsaid: 0, win: null, call: null, members: [], voiceCh: null, mic: true, cam: false, speaker: true, speaking: {}, streams: 0, chat: null, person: null, settings: false, tableOpen: false, ice: [] };
let S: State = { ...fresh, token: read('token'), server: fixed || read('server') || __SERVER__ || null, latest: null, skew: 0, practice: null, toast: null, tab: 'home', prefs: load<Prefs>('prefs', PREFS) };
const subs = new Set<() => void>();
export const get = () => S;
export const set = (p: Partial<State>) => { S = { ...S, ...p }; subs.forEach(f => f()); };
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => sel(S));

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
export const toast = (text: string, x: { from?: string; open?: string; bad?: boolean } = {}) => { clearTimeout(toastTimer); set({ toast: { k: ++tk, text, ...x } }); toastTimer = setTimeout(() => set({ toast: null }), x.from ? 4500 : 2600); };

// ---------- Connection ----------
let ws: WebSocket | null = null, retry = 0, timer: ReturnType<typeof setTimeout> | undefined, visible = !document.hidden, heard = 0;
/** Returns false when offline, so the caller can keep what the person typed. */
export function say(m: ToServer): boolean {
  if (ws?.readyState === WebSocket.OPEN && S.link === 'on') { ws.send(JSON.stringify(m)); return true; }
  toast(t('offline'), { bad: true }); return false;
}
export const sendBytes = (b: Uint8Array<ArrayBuffer>) => { if (ws?.readyState === WebSocket.OPEN) ws.send(b); };
export function connect() {
  if (!S.token || !S.server || (ws && ws.readyState <= WebSocket.OPEN)) return;
  clearTimeout(timer); set({ link: 'wait' });
  const w = (ws = new WebSocket(`${S.server.replace(/^http/, 'ws')}/ws`)); heard = Date.now(); w.binaryType = 'arraybuffer';
  w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: S.token!, active: visible } satisfies ToServer));
  w.onmessage = e => { heard = Date.now(); if (typeof e.data !== 'string') voice.bytes(new Uint8Array(e.data)); else if (e.data !== 'pong') receive(JSON.parse(e.data)); };
  w.onclose = () => { if (ws !== w) return; ws = null; set({ link: 'off' }); if (S.token) timer = setTimeout(connect, Math.min(15_000, 600 * 2 ** retry++)); };
}
setInterval(() => {
  if (ws?.readyState !== WebSocket.OPEN) return;
  if (Date.now() - heard > 45_000) return reconnect(); // half-dead mobile connection
  ws.send('ping');
}, 20_000);
function reconnect() { const old = ws; ws = null; try { old?.close(); } catch { /* gone */ } retry = 0; connect(); }
function seen(on: boolean) {
  if (on === visible) return;
  visible = on; soundHidden(!on);
  if (on) { clearNotices(); void findServer(); if (!ws) { retry = 0; connect(); } else if (Date.now() - heard > 25_000) reconnect(); }
  if (ws?.readyState === WebSocket.OPEN && S.link === 'on') ws.send(JSON.stringify({ t: 'active', on } satisfies ToServer));
  if (on && S.chat) markRead(S.chat);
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

function receive(m: ToClient) {
  switch (m.t) {
    case 'hello': {
      retry = 0;
      const msgs: State['msgs'] = {}, reads: State['reads'] = {};
      for (const x of m.msgs) (msgs[x.conv] ??= []).push(x);
      for (const r of m.reads) (reads[r.conv] ??= {})[r.uid] = r.id;
      const wasIn = S.voiceCh, first = !S.ready;
      set({ me: m.me, sid: m.sid, skew: m.now - Date.now(), users: Object.fromEntries(m.users.map(u => [u.id, u])), msgs, reads, ended: {}, stats: m.stats, matches: m.matches, rooms: m.rooms, ice: m.ice, account: m.account, code: m.code, link: 'on', ready: true, ...(!S.practice && { room: null }) });
      if (S.call && !m.calls.includes(S.call.id)) gotCall(null, S.call.id); // ended while we were away
      if (wasIn && S.voiceCh) voice.rejoin();
      if (S.chat) markRead(S.chat);
      if (m.account.lang !== S.prefs.lang) setAccount({ lang: S.prefs.lang });
      signInShell(S.server!, S.token!); background(S.prefs.bg);
      const o = pending ?? (first ? takeOpen() : null); pending = null; if (o) openTarget(o);
      return;
    }
    case 'logout': return forget();
    case 'user': return set({ users: { ...S.users, [m.user.id]: m.user } });
    case 'gone': { const users = { ...S.users }; delete users[m.uid]; return set({ users, person: S.person === m.uid ? null : S.person, chat: S.chat?.includes(m.uid) ? null : S.chat }); }
    case 'msg': {
      const { msg } = m, list = S.msgs[msg.conv] ?? [], typing = { ...S.typing }; delete typing[msg.conv];
      set({ msgs: { ...S.msgs, [msg.conv]: [...list.filter(x => !(x.id < 0 && x.cid === msg.cid)), msg] }, reads: { ...S.reads, [msg.conv]: { ...S.reads[msg.conv], [msg.from]: msg.id } }, typing });
      if (msg.from === S.me || msg.kind === 'call') return;
      sfx('msg', 0.7);
      if (S.chat === msg.conv && visible) return markRead(msg.conv);
      toast(preview(msg), { from: msg.from, open: msg.kind === 'invite' ? `join:${msg.text}` : `chat:${msg.conv}` });
      return;
    }
    case 'history': return set({ msgs: { ...S.msgs, [m.conv]: [...m.msgs, ...(S.msgs[m.conv] ?? [])] }, ended: { ...S.ended, [m.conv]: m.end } });
    case 'read': return set({ reads: { ...S.reads, [m.conv]: { ...S.reads[m.conv], [m.uid]: Math.max(m.id, S.reads[m.conv]?.[m.uid] ?? 0) } } });
    case 'typing': return set({ typing: { ...S.typing, [m.conv]: { uid: m.uid, at: Date.now() } } });
    case 'rooms': return set({ rooms: m.rooms });
    case 'match': return set({ matches: [m.match, ...S.matches], stats: m.stats });
    case 'room': return gotRoom(m.room, m.now - Date.now());
    case 'react': return showReact(m.seat, m.uid, m.e);
    case 'said': return gotSaid(m.said);
    case 'call': return gotCall(m.call, m.ended);
    case 'voice':
      if (m.ch === S.voiceCh) { if (!m.members.length) return voice.leave(); set({ members: m.members }); voice.sync(m.members); } // empty = we were taken out
      else if (S.room && m.ch === `room:${S.room.code}`) set({ members: m.members });
      return;
    case 'rtc': return void voice.signal(m.from, m.data);
    case 'code': set({ code: m.code }); return toast(t('codeSaved'));
    case 'err': sfx('bad', 0.6); return toast(errText(m.code, m.name), { bad: true });
  }
}
export const preview = (m: Msg) => (m.kind === 'invite' ? t('invites') : m.kind === 'missed' ? t('missed') : m.kind === 'call' ? t('callDone') : m.text);

// ---------- Chat ----------
let cid = 0;
export function sendText(conv: string, text: string): boolean {
  const c = `${S.sid}-${++cid}`;
  if (!say({ t: 'msg', conv, text, cid: c })) return false;
  set({ msgs: { ...S.msgs, [conv]: [...(S.msgs[conv] ?? []), { id: -cid, conv, from: S.me, text, kind: 'text', at: Date.now() + S.skew, cid: c }] } });
  return true;
}
export function markRead(conv: string) {
  const last = S.msgs[conv]?.findLast(m => m.id > 0);
  if (last && S.link === 'on' && (S.reads[conv]?.[S.me] ?? 0) < last.id) say({ t: 'read', conv, id: last.id });
}
export const unread = (s: State, conv: string) => { const r = s.reads[conv]?.[s.me] ?? 0; return (s.msgs[conv] ?? []).filter(m => m.id > r && m.from !== s.me && m.kind !== 'call').length; };
export const openChat = (conv: string) => { set({ chat: conv, person: null, tableOpen: false }); markRead(conv); };
let pending: string | null = null;
/** Where a tapped notification leads. Waits for the connection when the app was closed. */
export function openTarget(o: string) {
  if (S.link !== 'on') { pending = o; return; }
  if (o.startsWith('chat:')) openChat(o.slice(5));
  if (o.startsWith('join:')) joinRoom(o.slice(5));
}
onOpen(openTarget);

// ---------- Tables ----------
function gotRoom(room: RoomView | null, skew: number) {
  const old = S.room, a = old?.view, b = room?.view, same = !!room && old?.code === room.code;
  if (b && a && same) {
    if (b.kind === 'callbridge' && a.kind === 'callbridge') { if (b.played.length > a.played.length) sfx('throw'); if (b.phase === 'trickEnd' && a.phase !== 'trickEnd') sfx('collect', 0.5, 1, 0.8); }
    if (b.kind === 'teenpatti' && a.kind === 'teenpatti') { if (b.pot > a.pot && b.phase !== 'deal') sfx('chip'); if (b.phase === 'roundEnd' && a.phase !== 'roundEnd') sfx('pot', 1, 1, 0.3); }
  }
  if (b && 'turn' in b && b.me >= 0 && b.turn === b.me && !(a && a.phase !== 'deal' && (a as any).turn === b.me && a.phase !== 'trickEnd') && (b.phase === 'play' || b.phase === 'bet' || b.phase === 'bid')) sfx('turn', 0.7);
  const over = same && room!.result && room!.result.id !== old!.result?.id && !!a;
  if (over) { const mine = room!.result!.rows.findIndex(r => r.uid === (S.practice ? 'me' : S.me)); sfx(room!.mySeat < 0 || mine < room!.result!.winners ? 'win' : 'lose', 0.9); }
  if (old && !room && S.voiceCh?.startsWith('room:')) voice.leave();
  set({ room, skew, tableOpen: room ? (same ? S.tableOpen : true) : false, ...(!same && { bubbles: {}, unsaid: 0, reacts: [], win: null }), ...(over && { win: { result: room!.result!, game: room!.game } }), ...(b && { win: null }), ...(!room && !S.voiceCh && { members: [] }) });
}
const goTable = { chat: null, person: null, settings: false };
export const joinRoom = (code: string) => { endPractice(); if (S.room?.code === code) return set({ tableOpen: true, ...goTable }); if (say({ t: 'join', code })) set(goTable); };
export const watchRoom = (code: string) => { endPractice(); if (S.room?.code === code) return set({ tableOpen: true, ...goTable }); if (say({ t: 'watch', code })) set(goTable); };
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
  const { state, ...rest } = p, dealing = state?.phase === 'deal';
  // On your own table the shuffle may be as short as you like
  if (dealing && S.prefs.shuffle !== 'full') p.due = Date.now() + (S.prefs.shuffle === 'off' ? 60 : dealMs(dealtCards(state)) / 2);
  const room: RoomView = { ...structuredClone({ ...rest, due: p.due }), mySeat: 0, view: structuredClone(viewFor(p, 0)), hands: null };
  gotRoom(room, 0); set({ practice: p, tableOpen: true });
  const mine = state && !dealing && p.due - Date.now() > 10_000;
  if (p.status === 'playing' && !mine) pt = setTimeout(() => { runDue(p, secureRng, Date.now()); pushPractice(p); }, Math.max(0, p.due - Date.now()));
}
export function skipDeal() { const p = S.practice; if (p?.state?.phase === 'deal') { runDue(p, secureRng, Date.now()); pushPractice(p); } }
export const again = () => { set({ win: null }); const p = S.practice; if (p) { startGame(p, secureRng, Date.now()); pushPractice(p); } else say({ t: 'start' }); };
export function endPractice() { clearTimeout(pt); if (S.practice) set({ practice: null, room: null, tableOpen: false, win: null }); }
export function act(a: GameAction) { const p = S.practice; if (p) { if (applyAction(p, 0, a, Date.now())) pushPractice(p); } else say({ t: 'act', a }); }
export const leaveTable = () => (S.practice ? endPractice() : say({ t: 'leave' }));
/** In a real match this only gives ideas, and the others can see that it is on. */
export const setIdeas = (on: boolean) => { setPrefs({ ideas: on }); if (S.room && !S.practice && S.room.mySeat >= 0) say({ t: 'tutor', on }); };

// ---------- Calls ----------
function gotCall(call: Call | null, ended?: string) {
  if (!call) { if (S.call && S.call.id === ended) { ring(null); if (S.voiceCh === `call:${ended}`) voice.leave(); set({ call: null }); sfx('off'); } return; }
  const wasLive = S.call?.live; set({ call });
  if (call.live) { ring(null); if (!wasLive) { if (call.from === S.me || accepted === call.id) void voice.join(`call:${call.id}`, call.video); else set({ call: null }); } }
  else ring(call.from === S.me ? 'out' : 'in');
}
let accepted = '';
export const startCall = (to: string, video: boolean) => { if (!S.call && say({ t: 'call', to, video })) set({ person: null }); };
export const acceptCall = () => { if (S.call) { accepted = S.call.id; say({ t: 'accept', id: S.call.id }); } };
export const hangUp = () => { if (S.call) { ring(null); if (!say({ t: 'hangup', id: S.call.id })) { voice.leave(); set({ call: null }); } } };
export const people = (s: State) => Object.values(s.users).filter(u => u.id !== s.me).sort((a, b) => +b.online - +a.online || b.lastSeen - a.lastSeen);
