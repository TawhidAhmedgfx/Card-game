import { useSyncExternalStore } from 'react';
import { secureRng } from '../shared/cards';
import { applyAction, botSeat, runDue, startGame, viewFor, type GameAction, type GameId, type Opts, type Table } from '../shared/table';
import type { Call, Msg, RoomInfo, RoomView, Stat, ToClient, ToServer, User, VoiceMember } from '../shared/protocol';
import { clearNotices, onVisible, ring, setupPush, tone } from './native';
import { voice } from './rtc';

export const SERVER = (import.meta.env.VITE_SERVER || (import.meta.env.DEV ? 'http://localhost:8787' : location.origin)).replace(/\/$/, '');
/** The app was built without a server address: only practice games work. */
export const NO_SERVER = SERVER.startsWith('https://localhost') || SERVER.startsWith('capacitor:');

export interface Prefs { cloth: 'shobuj' | 'lal' | 'neel'; sound: boolean; speak: boolean }
export interface State {
  token: string | null; me: string; sid: string; link: 'off' | 'wait' | 'on'; ready: boolean;
  users: Record<string, User>; msgs: Record<string, Msg[]>; ended: Record<string, boolean>; reads: Record<string, Record<string, number>>;
  typing: Record<string, { uid: string; at: number }>; stats: Stat[]; rooms: RoomInfo[];
  room: RoomView | null; skew: number; practice: Table | null; practiceTutor: boolean; reacts: { k: number; seat: number; e: string }[];
  call: Call | null; members: VoiceMember[]; voiceCh: string | null; mic: boolean; cam: boolean; speaking: Record<string, boolean>; streams: number;
  toast: { k: number; text: string; from?: string; open?: string } | null; prefs: Prefs;
  tab: 'games' | 'people' | 'inbox' | 'me'; chat: string | null; person: string | null; tableOpen: boolean; ice: any[]; demo: boolean;
}
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') }; } catch { return d; } };
const keep = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
const readToken = () => { try { return localStorage.getItem('token'); } catch { return null; } };
const fresh = { me: '', sid: '', link: 'off' as const, ready: false, users: {}, msgs: {}, ended: {}, reads: {}, typing: {}, stats: [], rooms: [], room: null, reacts: [], call: null, members: [], voiceCh: null, mic: true, cam: false, speaking: {}, streams: 0, chat: null, person: null, tableOpen: false, ice: [], demo: false };

let S: State = { ...fresh, token: readToken(), skew: 0, practice: null, practiceTutor: false, toast: null, tab: 'games', prefs: load<Prefs>('prefs', { cloth: 'shobuj', sound: true, speak: false }) };
const subs = new Set<() => void>();
export const get = () => S;
export const set = (p: Partial<State>) => { S = { ...S, ...p }; subs.forEach(f => f()); };
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => sel(S));
export const setPrefs = (p: Partial<Prefs>) => { const prefs = { ...S.prefs, ...p }; keep('prefs', JSON.stringify(prefs)); set({ prefs }); };
let tk = 0, toastTimer: ReturnType<typeof setTimeout>;
export const toast = (text: string, from?: string, open?: string) => { clearTimeout(toastTimer); set({ toast: { k: ++tk, text, from, open } }); toastTimer = setTimeout(() => set({ toast: null }), 3800); };
const sfx = (f: number[], l?: number, g?: number) => S.prefs.sound && tone(f, l, g);

// ---------- Connection ----------
let ws: WebSocket | null = null, retry = 0, timer: ReturnType<typeof setTimeout> | undefined, visible = !document.hidden, heard = 0;
/** Returns false when offline, so the caller can keep what the person typed. */
export function say(m: ToServer): boolean {
  if (S.demo) return demoSay(m);
  if (ws?.readyState === WebSocket.OPEN && (m.t === 'auth' || S.link === 'on')) { ws.send(JSON.stringify(m)); return true; }
  toast('ইন্টারনেট নেই, আবার যুক্ত হওয়ার চেষ্টা চলছে'); return false;
}
export function connect() {
  if (!S.token || NO_SERVER || (ws && ws.readyState <= WebSocket.OPEN)) return;
  clearTimeout(timer); set({ link: 'wait' });
  const w = (ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/ws`)); heard = Date.now();
  w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: S.token!, active: visible } satisfies ToServer));
  w.onmessage = e => { heard = Date.now(); if (e.data !== 'pong') receive(JSON.parse(e.data)); };
  w.onclose = () => { if (ws !== w) return; ws = null; set({ link: 'off' }); if (S.token) timer = setTimeout(connect, Math.min(15_000, 600 * 2 ** retry++)); };
}
setInterval(() => {
  if (ws?.readyState !== WebSocket.OPEN) return;
  if (Date.now() - heard > 45_000) return reconnect(); // half-dead mobile connection
  ws.send('ping');
}, 20_000);
function reconnect() { const old = ws; ws = null; try { old?.close(); } catch { /* gone */ } retry = 0; connect(); }
onVisible(on => {
  visible = on;
  if (on) { clearNotices(); if (!ws) { retry = 0; connect(); } else if (Date.now() - heard > 25_000) reconnect(); }
  if (ws?.readyState === WebSocket.OPEN && S.link === 'on') ws.send(JSON.stringify({ t: 'active', on } satisfies ToServer));
  if (on && S.chat) markRead(S.chat);
});
window.addEventListener('online', () => { retry = 0; connect(); });

export async function api(path: string, body: BodyInit | null, isJson = true) {
  const r = await fetch(SERVER + path, { method: 'POST', body, headers: { ...(isJson && { 'content-type': 'application/json' }), ...(S.token && { authorization: `Bearer ${S.token}` }) } })
    .catch(() => { throw new Error('সার্ভারে পৌঁছানো গেল না, ইন্টারনেট দেখো'); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? 'কাজটা হয়নি, আবার চেষ্টা করো');
  return j;
}
export async function enter(kind: 'signup' | 'login', name: string, pin: string, code: string) {
  const { token } = await api(`/api/${kind}`, JSON.stringify({ name, pin, code }));
  keep('token', token); set({ token }); retry = 0; connect();
}
export async function signOut(remove = false) {
  if (S.demo) return forget();
  if (remove) await api('/api/delete', '{}'); else await api('/api/logout', JSON.stringify({ device })).catch(() => {});
  forget();
}
function forget() { if (S.demo) { endPractice(); return set({ ...fresh, tab: 'games' }); } voice.leave(); ring(null); keep('token', null); const w = ws; ws = null; w?.close(); set({ ...fresh, token: null, tab: 'games' }); }
let device: string | undefined;

function receive(m: ToClient) {
  switch (m.t) {
    case 'hello': {
      retry = 0;
      const msgs: State['msgs'] = {}, reads: State['reads'] = {}, ended: State['ended'] = {};
      for (const x of m.msgs) (msgs[x.conv] ??= []).push(x);
      for (const r of m.reads) (reads[r.conv] ??= {})[r.uid] = r.id;
      const wasIn = S.voiceCh;
      set({ me: m.me, sid: m.sid, skew: m.now - Date.now(), users: Object.fromEntries(m.users.map(u => [u.id, u])), msgs, reads, ended, stats: m.stats, rooms: m.rooms, ice: m.ice, link: 'on', ready: true, room: null });
      if (S.call && !m.calls.includes(S.call.id)) gotCall(null, S.call.id); // ended while we were away
      if (wasIn && S.voiceCh) voice.rejoin();
      if (S.chat) markRead(S.chat);
      void setupPush(t => { device = t; say({ t: 'device', token: t }); }, openTarget);
      if (pending) { const p = pending; pending = null; openTarget(p); }
      return;
    }
    case 'logout': return forget();
    case 'user': return set({ users: { ...S.users, [m.user.id]: m.user } });
    case 'gone': { const users = { ...S.users }; delete users[m.uid]; return set({ users, person: S.person === m.uid ? null : S.person, chat: S.chat?.includes(m.uid) ? null : S.chat }); }
    case 'msg': {
      const { msg } = m, list = S.msgs[msg.conv] ?? [], typing = { ...S.typing }; delete typing[msg.conv];
      set({ msgs: { ...S.msgs, [msg.conv]: [...list.filter(x => !(x.id < 0 && x.cid === msg.cid)), msg] }, reads: { ...S.reads, [msg.conv]: { ...S.reads[msg.conv], [msg.from]: msg.id } }, typing });
      if (msg.from === S.me || msg.kind === 'call') return;
      if (S.chat === msg.conv && visible) return markRead(msg.conv);
      sfx([880, 1175], 0.07);
      toast(preview(msg), msg.from, msg.kind === 'invite' ? `join:${msg.text}` : `chat:${msg.conv}`);
      return;
    }
    case 'history': return set({ msgs: { ...S.msgs, [m.conv]: [...m.msgs, ...(S.msgs[m.conv] ?? [])] }, ended: { ...S.ended, [m.conv]: m.end } });
    case 'read': return set({ reads: { ...S.reads, [m.conv]: { ...S.reads[m.conv], [m.uid]: Math.max(m.id, S.reads[m.conv]?.[m.uid] ?? 0) } } });
    case 'typing': return set({ typing: { ...S.typing, [m.conv]: { uid: m.uid, at: Date.now() } } });
    case 'rooms': return set({ rooms: m.rooms });
    case 'stats': return set({ stats: m.stats });
    case 'room': return gotRoom(m.room, m.now - Date.now());
    case 'react': return showReact(m.seat, m.e);
    case 'call': return gotCall(m.call, m.ended);
    case 'voice': if (m.ch === S.voiceCh) { set({ members: m.members }); voice.sync(m.members); } else if (S.room && m.ch === `room:${S.room.code}`) set({ members: m.members }); return;
    case 'rtc': return voice.signal(m.from, m.data);
    case 'err': return toast(m.text);
  }
}
export const preview = (m: Msg) => (m.kind === 'invite' ? 'খেলতে ডাকছে' : m.kind === 'missed' ? 'কল ধরা হয়নি' : m.kind === 'call' ? 'কল হয়েছে' : m.text);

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

// ---------- Tables ----------
function gotRoom(room: RoomView | null, skew: number) {
  const a = S.room?.view, b = room?.view;
  if (b?.kind === 'callbridge' && b.played.length > (a?.kind === 'callbridge' ? a.played.length : 0)) sfx([320, 210], 0.03, 0.12);
  if (b && 'turn' in b && b.turn === b.me && (a as any)?.turn !== b.me && (b.phase === 'play' || b.phase === 'bet' || b.phase === 'bid')) sfx([523, 784], 0.08);
  if (S.room && !room && S.voiceCh?.startsWith('room:')) voice.leave();
  set({ room, skew, tableOpen: room ? (S.room?.code === room.code ? S.tableOpen : true) : false, ...(!room && !S.voiceCh && { members: [] }) });
}
export const joinRoom = (code: string) => { endPractice(); if (S.room?.code === code) return set({ tableOpen: true, chat: null, person: null }); if (say({ t: 'join', code })) set({ chat: null, person: null }); };
export const createRoom = (game: GameId, opts: Opts) => { endPractice(); if (S.demo) return startPractice(game, opts, game === 'callbridge' ? 3 : 5); say({ t: 'create', game, opts }); };
let rk = 0;
function showReact(seat: number, e: string) { const k = ++rk; set({ reacts: [...S.reacts, { k, seat, e }] }); setTimeout(() => set({ reacts: S.reacts.filter(r => r.k !== k) }), 2400); }

// Practice games run fully on the phone, no internet needed
let pt: ReturnType<typeof setTimeout> | undefined;
export function startPractice(game: GameId, opts: Opts, bots: number) {
  const t: Table = { code: '', game, opts, host: 'me', status: 'lobby', seats: [{ uid: 'me', name: S.users[S.me]?.name ?? 'তুমি', tutor: false, away: false }], state: null, due: 0, lastResult: null };
  for (let i = 0; i < bots; i++) t.seats.push(botSeat(t));
  startGame(t, secureRng, Date.now()); pushPractice(t);
}
function pushPractice(t: Table) {
  clearTimeout(pt);
  const room: RoomView = { ...structuredClone({ ...t, state: null }), mySeat: 0, view: structuredClone(viewFor(t, 0)) };
  gotRoom(room, 0); set({ practice: t, tableOpen: true });
  const human = t.state && t.due - Date.now() > 10_000;
  if (t.status === 'playing' && !human) pt = setTimeout(() => { runDue(t, secureRng, Date.now()); pushPractice(t); }, Math.max(0, t.due - Date.now()));
}
export const again = () => { const t = S.practice; if (t) { startGame(t, secureRng, Date.now()); pushPractice(t); } else say({ t: 'start' }); };
export function endPractice() { clearTimeout(pt); if (S.practice) set({ practice: null, room: null, tableOpen: false, practiceTutor: false }); }
export function act(a: GameAction) { const t = S.practice; if (t) { if (applyAction(t, 0, a, Date.now())) pushPractice(t); } else say({ t: 'act', a }); }
export const leaveTable = () => (S.practice ? endPractice() : say({ t: 'leave' }));
export const tutorOn = (s: State) => (s.practice ? s.practiceTutor : !!s.room?.seats[s.room.mySeat]?.tutor);
export const setTutor = (on: boolean) => (S.practice ? set({ practiceTutor: on }) : say({ t: 'tutor', on }));
export const react = (e: string) => (S.practice ? showReact(0, e) : say({ t: 'react', e }));

// ---------- Calls ----------
function gotCall(call: Call | null, ended?: string) {
  if (!call) { if (S.call && S.call.id === ended) { ring(null); if (S.voiceCh === `call:${ended}`) voice.leave(); set({ call: null }); sfx([440, 330], 0.12); } return; }
  const wasLive = S.call?.live; set({ call });
  if (call.live) { ring(null); if (!wasLive) { if (call.from === S.me || accepted === call.id) void voice.join(`call:${call.id}`, call.video); else set({ call: null }); } }
  else ring(call.from === S.me ? 'out' : 'in');
}
let accepted = '';
export const startCall = (to: string, video: boolean) => { if (!S.call) say({ t: 'call', to, video }); };
export const acceptCall = () => { if (S.call) { accepted = S.call.id; say({ t: 'accept', id: S.call.id }); } };
export const hangUp = () => { if (S.call) { ring(null); if (!say({ t: 'hangup', id: S.call.id })) { voice.leave(); set({ call: null }); } } };

// ---------- Demo: look around the whole app without a server ----------
export function startDemo() {
  const now = Date.now(), min = 60_000;
  const u = (id: string, name: string, color: number, ago: number, bio = ''): User => ({ id, name, color, bio, avatar: 0, online: !ago, lastSeen: now - ago * min, playing: null, admin: false });
  const users = [u('me', 'তুমি', 3, 0), u('d1', 'ডেমো রাকিব', 0, 0, 'এটা ডেমো বন্ধু'), u('d2', 'ডেমো সুমন', 1, 0), u('d3', 'ডেমো নাহিদ', 2, 12), u('d4', 'ডেমো তানভীর', 4, 190)];
  const msg = (id: number, conv: string, from: string, text: string, ago: number, kind: Msg['kind'] = 'text'): Msg => ({ id, conv, from, text, kind, at: now - ago * min });
  const st = (uid: string, game: GameId, played: number, won: number, points: number): Stat => ({ uid, game, played, won, points });
  set({ ...fresh, demo: true, me: 'me', sid: 'demo', link: 'on', ready: true, tab: 'games', skew: 0, users: Object.fromEntries(users.map(x => [x.id, x])),
    msgs: { adda: [msg(1, 'adda', 'd1', 'আজ রাতে কে কে খেলবে?', 42), msg(2, 'adda', 'd2', 'আমি আছি', 40)], 'd1:me': [msg(3, 'd1:me', 'd1', 'এক রাউন্ড কল ব্রিজ হবে?', 9)], 'd3:me': [msg(4, 'd3:me', 'd3', '', 30, 'missed')] },
    reads: { adda: { me: 2 }, 'd3:me': { me: 4 } }, stats: [st('d1', 'callbridge', 9, 4, 61.3), st('me', 'callbridge', 8, 3, 52.1), st('d2', 'callbridge', 9, 2, 40.6), st('d2', 'teenpatti', 5, 3, 840), st('me', 'teenpatti', 5, 1, -120)] });
}
function demoSay(m: ToServer): boolean {
  if (m.t === 'read') { set({ reads: { ...S.reads, [m.conv]: { ...S.reads[m.conv], me: m.id } } }); return true; }
  if (m.t === 'msg') { setTimeout(() => S.demo && receive({ t: 'msg', msg: { id: Date.now(), conv: m.conv, from: 'me', text: m.text, kind: 'text', at: Date.now(), cid: m.cid } }), 150); return true; }
  if (m.t === 'profile') { set({ users: { ...S.users, me: { ...S.users.me, name: m.name.trim() || 'তুমি', bio: m.bio, color: m.color } } }); return true; }
  if (m.t === 'typing') return true;
  toast('ডেমোতে এটা চলবে না। সার্ভার চালু হলে আসল বন্ধুদের সাথে কাজ করবে'); return false;
}
