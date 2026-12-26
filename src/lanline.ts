// Playing by hotspot. In the phone of the host runs a LanHub (shared/lan.ts); a small server in the Android part lets the others in. Here the lines are joined to it, and on the other phones to the screens.
import { LAN, LanHub, type FromHost, type LanGame, type LanMatch, type LanMe, type ToHost, type Wire } from '../shared/lan'; import type { World } from '../shared/dz/world'; import type { FightDo } from '../shared/dz/lobby'; import type { ToServer, User } from '../shared/protocol'; import type { Opts } from '../shared/table'; import type { Rules } from '../shared/dz/config';
import { canLan, lanFind, lanHost, lanIps, lanJoin, lanLeave, lanStop, lanUpdate, lanWho, onLan, type LanEvent } from './native'; import { endPractice, get, near, receive, say, set, toast, watch, type LanState } from './store'; import { errText, t } from './i18n';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } }, json = <T,>(k: string): T | null => { try { return JSON.parse(read(k) ?? 'null') as T | null; } catch { return null; } };
const word = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// ---- who I am without the internet ----
const CARD = 'me-card'; type Kept = LanMe & { av: number; /** the picture once more, small enough for the answer to "who is there?" */ mini?: string };
/** kept whenever the server says who I am: name, colour, a small picture, my character */
export async function remember() {
  const s = get(), u = s.users[s.me]; if (!u || s.lan) return; const old = json<Kept>(CARD), same = old?.id === u.id, c: Kept = { id: u.id, key: same ? old!.key : word(24), name: u.name, color: u.color, pic: same && old!.av === u.avatar ? old!.pic : '', mini: same && old!.av === u.avatar ? old!.mini : '', av: u.avatar, style: s.dz?.style ?? (same ? old!.style : null), lv: s.dz ? levelNow(s.dz.xp) : same ? old!.lv : 1, keep: s.dz ? s.dz.keep : same ? old!.keep : 0 }; if (JSON.stringify(c) !== JSON.stringify(old)) keep(CARD, JSON.stringify(c));
  if (u.avatar && !c.pic) try { const b = await createImageBitmap(await (await fetch(`${s.server}/api/avatar/${u.id}?v=${u.avatar}`)).blob()), m = Math.min(b.width, b.height), cut = (px: number, q: number) => { const k = document.createElement('canvas'); k.width = k.height = px; const g = k.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - m) / 2, (b.height - m) / 2, m, m, 0, 0, px, px); return k.toDataURL('image/webp', q); }; keep(CARD, JSON.stringify({ ...c, pic: cut(112, 0.8), mini: cut(56, 0.6) })); } catch { /* next time */ }
}
/** level by experience, without loading the whole game: the same steps as levelOf */
let levelNow = (_xp: number) => 1; void import('../shared/dz/config').then(m => { levelNow = xp => m.levelOf(xp).lv; });
export const card = (): Kept | null => json<Kept>(CARD); export const guestCard = (name: string) => { const c: Kept = { id: `lan-${word(12)}`, key: word(24), name, color: Math.floor(Math.random() * 8), pic: '', av: 0, style: null, lv: 1, keep: 0 }; keep(CARD, JSON.stringify(c)); return c; };
let seenMe = ''; watch(s => { const u = s.ready ? s.users[s.me] : null, k = u ? `${u.id}|${u.name}|${u.color}|${u.avatar}|${s.dz?.xp ?? ''}|${JSON.stringify(s.dz?.style ?? '')}` : ''; if (k && k !== seenMe) { seenMe = k; void remember(); } });
/** my character may have been changed since */
const meNow = (): LanMe => { const c = card()!, d = json<{ style: unknown }>('dz-me'), { av: _, mini: __, ...me } = c; return { ...me, style: get().dz?.style ?? d?.style ?? c.style }; };
const user = (c: LanMe): User => ({ id: c.id, name: c.name, bio: '', color: c.color, avatar: 0, online: true, lastSeen: 0, playing: null, admin: false, joined: 0, no: [], pic: c.pic });

// ---- both sides ----
const put = (p: Partial<LanState>) => { const l = get().lan; if (l) set({ lan: { ...l, ...p } }); };
function hear(m: FromHost) {
  switch (m.t) {
    case 'lanYou': return put({ host: m.host, game: m.game, line: 'on' }); case 'lanPeople': return put({ people: m.list, ms: m.list.find(p => p.uid === get().me)?.ms ?? 0 });
    case 'lanPong': return pong(); case 'lanHold': return put({ hold: m.on ? { name: m.name, left: m.left } : null }); case 'lanMatch': return gotMatch(m.match);
    case 'lanNo': if (m.code === 'lan_old') { const b = base; quit(true); return set({ lanOld: { v: m.v ?? '', base: b } }); } quit(); return toast(m.code === 'lan_new' ? t(m.code, m.v ?? '') : m.code === 'kicked' || m.code === 'closed' ? errText(m.code) : t(m.code === 'lan_full' ? 'lan_full' : 'lan_taken'), { bad: true, long: true });
    case 'user': { const old = get().users[m.user.id]; return set({ users: { ...get().users, [m.user.id]: { ...m.user, ...(m.user.id === get().me && old ? { ...old, pic: m.user.pic || old.pic } : {}) } } }); }
    default: return receive(m);
  }
}
/** Results wait here until there is internet again. */
const DONE = 'lan-done'; const waiting = () => json<LanMatch[]>(DONE) ?? [];
function gotMatch(m: LanMatch) { keep(DONE, JSON.stringify([m, ...waiting()].slice(0, 60))); set({ matches: [m, ...get().matches] }); }
near.hello = () => { const l = waiting().filter(m => m.rows.some(r => r.uid === get().me)); if (!l.length) return; set({ matches: [...l.filter(m => !get().matches.some(x => x.key === m.key)), ...get().matches] }); if (say({ t: 'hotspot', list: l.slice(0, 40) })) keep(DONE, JSON.stringify(waiting().filter(m => !l.slice(0, 40).some(x => x.key === m.key)))); };
function enter(l: Pick<LanState, 'hosting' | 'game' | 'code' | 'ips' | 'port' | 'hostName'>) { endPractice(); const s = get(), me = card()!; if (s.link === 'on' && !s.lan) { if (s.room) say({ t: 'leave' }); if (s.fight) say({ t: 'fight', do: 'leave' }); } set({ me: me.id, users: { ...s.users, [me.id]: { ...(s.users[me.id] ?? user(me)), pic: me.pic } }, room: null, fight: null, arena: null, tableOpen: false, lan: { ...l, host: '', people: [], line: 'wait', ms: 0, hold: null } }); }
/** out of the room, whichever side I was on */
export function quit(line0 = false) {
  const s = get(); if (!s.lan) return; clearInterval(beat); clearTimeout(again); gone = true; hub?.close(); hub = null; const w = line; line = null; w?.close(); if (s.lan.hosting) lanStop(); else if (!line0) lanLeave(); near.say = null; near.arena = null;
  set({ lan: null, room: null, fight: null, tableOpen: false, win: null, ...(s.arena && 'url' in s.arena && !s.arenaDone && { arena: null, leaving: false }), stack: s.stack.filter(p => p.k !== 'dz' && p.k !== 'lan') });
}
let beat: ReturnType<typeof setInterval> | undefined, again: ReturnType<typeof setTimeout> | undefined, gone = false;

// ---- the host ----
let hub: LanHub | null = null, own = '', door = { port: 0, secret: '' };
/** the town is loaded in this phone: the referee can begin */
export const hostTown = (w: World) => { hub?.ref?.begin(w); };
/** called with every picture of the game: a phone that is busy drawing hardly lets its clocks tick, and the match of all others hangs on them */
export const hostBeat = () => { hub?.ref?.nudge(); };
const whoNow = () => { const c = card()!, l = get().lan; return { n: c.name, c: c.color, mini: (c.mini?.length ?? 0) < 2600 ? c.mini : '', g: l?.game ?? '', v: __VERSION__, count: hub?.people.size ?? 1, id: c.id, lan: LAN }; };
export function host(game: LanGame, x: { opts?: Partial<Opts>; rules?: Partial<Rules> } = {}): boolean {
  if (get().lan) quit(); const me = meNow(), code = String(1000 + crypto.getRandomValues(new Uint16Array(1))[0]! % 9000), r = lanHost({ code, who: { ...whoNow(), g: game } }); if (!r?.port) { toast(t('lan_fail'), { bad: true }); return false; }
  door = r; gone = false; own = me.id; enter({ hosting: true, game, code, ips: r.ips, port: r.port, hostName: me.name }); const h = hub = new LanHub(code, me.id, game, __VERSION__), wire: Wire = { send: m => { const c = structuredClone(m); queueMicrotask(() => { if (hub === h) hear(c); }); }, close: () => {} };
  near.say = m => { if (m.t === 'leave' || (m.t === 'fight' && m.do === 'leave' && h.fight?.status !== 'playing')) { quit(); return true; } h.hear(own, structuredClone(m)); return true; }; near.arena = path => { const k = new URLSearchParams(path.split('?')[1]).get('k')!; return () => h.ref!.socket(k); };
  h.hi(wire, { t: 'lanHi', lan: LAN, v: __VERSION__, me }); if (game === 'jhor') h.openFight(x.rules ?? {}); else h.open(x.opts ?? {}); clearInterval(beat); beat = setInterval(() => h.tick(), 100); return true;
}
/** the match of Dead Zone is ended for everybody by the host */
export const stopMatch = () => hub?.stopFight();
function came(e: LanEvent) {
  const h = hub; if (e.t === 'found') { found.set(e.id || `${e.ip}:${e.port}`, { ...e, at: Date.now() }); return tell(); } if (e.t === 'net') { put({ ips: e.ips }); nets = e.ips; return tell(); } if (!h || !door.port) return;
  if (e.t === 'want') return void give(e.id, e.a); if (e.t !== 'in') return; const w = new WebSocket(`ws://localhost:${door.port}/host/${e.id}?s=${door.secret}`); w.binaryType = 'arraybuffer';
  if (e.a) { const ref = h.ref, end = { send: (d: ArrayBuffer | string) => { if (w.readyState === 1) w.send(d); }, close: () => w.close() }; w.onopen = () => ref ? ref.enter(end, e.a) : w.close(); w.onmessage = x => { if (x.data instanceof ArrayBuffer) ref?.hear(end, x.data); }; w.onclose = () => ref?.drop(end); return; }
  let uid: string | null = null; const wire: Wire = { send: m => { if (w.readyState === 1) w.send(JSON.stringify(m)); }, close: () => setTimeout(() => w.close(), 60) }; w.onmessage = x => { if (typeof x.data !== 'string' || x.data.length > 90_000) return; let m: ToHost; try { m = JSON.parse(x.data) as ToHost; } catch { return; } if (!m || typeof m !== 'object') return; if (m.t === 'lanHi') { if (!uid) { uid = h.hi(wire, m); lanWho(whoNow()); } } else if (uid) try { h.hear(uid, m); } catch (err) { console.error('lan', m.t, err); } }; w.onclose = () => { if (uid) { h.lost(uid, wire); lanWho(whoNow()); } };
}
/** somebody lacks a file of Dead Zone and gets mine */
async function give(id: number, name: string) {
  const w = new WebSocket(`ws://localhost:${door.port}/give/${id}?s=${door.secret}`); w.binaryType = 'arraybuffer'; const open = new Promise<void>((ok, no) => { w.onopen = () => ok(); w.onclose = () => no(new Error('shut')); });
  try { const { mine } = await import('./dz/pack'), b = await mine(name.replace(/^dz\//, ''), import.meta.env.DEV && !import.meta.env.VITE_SERVER ? '' : get().server ?? ''); await open; if (!b) return w.send(''); w.send(String(b.byteLength)); let at = 0; const next = () => { if (at < b.byteLength) { w.send(b.slice(at, at + 65536)); at += 65536; } }; w.onmessage = next; for (let i = 0; i < 16; i++) next(); } catch (e) { console.error('give', name, e); w.close(); }
}
// the host leaves the app, gets a call or switches the screen off: everybody waits
let away = false; watch(s => { if (s.away === away) return; away = s.away; if (hub) { hub.hold(away); if (away) hub.tick(); } });

// ---- the others ----
export interface Found { ip: string; port: number; n: string; g: string; v: string; c: number; id: string; at: number; pic: string; color: number }
const found = new Map<string, Found>(), ears = new Set<() => void>(); let nets: string[] = [], tell = () => { for (const f of [...ears]) f(); }; export const rooms = () => [...found.values()].filter(f => Date.now() - f.at < 7000), ips = () => nets;
/** looks for rooms as long as somebody listens */
export function search(f: () => void) { ears.add(f); nets = lanIps(); found.clear(); if (ears.size === 1) lanFind(true); const k = setInterval(() => { nets = lanIps(); f(); }, 2500); return () => { ears.delete(f); clearInterval(k); if (!ears.size) lanFind(false); }; }
let line: WebSocket | null = null, base = '', asked = 0; const pong = () => { ms = Math.round(performance.now() - asked); }; let ms = 0;
/** where files of the game can be fetched from the host, or nothing */
export const source = () => { const l = get().lan; return l && !l.hosting && base ? { url: (n: string) => `http://${base}/pack/dz/${n}?k=${l.code}` } : null; };
/** the offer to take the newer app from the host is over */
export const oldDone = (take: boolean) => { set({ lanOld: null, ...(take && { update: 0, latest: get().lanOld?.v || get().latest }) }); if (take) lanUpdate(); else lanLeave(); };
/** nothing: it worked. Otherwise what went wrong */
export async function join(ip: string, port: number, code: string): Promise<'reach' | 'code' | null> {
  if (get().lan) quit(); const r = lanJoin(ip, port); if (!r?.port) return 'reach'; const b = `localhost:${r.port}/${r.secret}`; let who: { n: string; g: LanGame } | null = null; for (let i = 0; i < 3 && !who; i++) try { who = await (await fetch(`http://${b}/who`, { signal: AbortSignal.timeout(4000) })).json(); } catch { await new Promise(ok => setTimeout(ok, 500)); } if (!who) { lanLeave(); return 'reach'; }
  const w = await new Promise<WebSocket | null>(ok => { const x = new WebSocket(`ws://${b}/link?k=${code}`); x.onopen = () => ok(x); x.onerror = () => ok(null); }); if (!w) { lanLeave(); return 'code'; }
  base = b; gone = false; enter({ hosting: false, game: who.g, code, ips: [ip], port, hostName: who.n }); near.say = send; near.arena = path => `ws://${b}/link?k=${code}&a=${new URLSearchParams(path.split('?')[1]).get('k')}`; use(w); clearInterval(beat); beat = setInterval(ping, 1500); return null;
}
let quiet = 0, down = 0;
function use(w: WebSocket) { line = w; quiet = Date.now(); down = 0; w.send(JSON.stringify({ t: 'lanHi', lan: LAN, v: __VERSION__, me: meNow() } satisfies ToHost)); w.onmessage = e => { quiet = Date.now(); if (line === w && typeof e.data === 'string') hear(JSON.parse(e.data) as FromHost); }; w.onclose = () => broke(w); }
function broke(w: WebSocket) { if (line !== w || gone) return; line = null; w.close(); down ||= Date.now(); put({ line: 'wait' }); reach(); }
/** The line broke. For a minute it tries again, his place is kept that long. */
function reach() { clearTimeout(again); if (gone) return; if (Date.now() - down > 62_000) { quit(); return toast(t('lan_lost'), { bad: true, long: true }); } const l = get().lan!, w = new WebSocket(`ws://${base}/link?k=${l.code}`), k = setTimeout(() => w.close(), 4000); w.onopen = () => { clearTimeout(k); if (gone) return w.close(); use(w); }; w.onclose = () => { clearTimeout(k); if (!gone) again = setTimeout(reach, 1000); }; }
function ping() { if (line?.readyState !== 1) return; if (Date.now() - quiet > 5000) return broke(line); asked = performance.now(); line.send(JSON.stringify({ t: 'lanPing', ms } satisfies ToHost)); }
function send(m: ToServer): boolean { const inMatch = m.t === 'fight' && (m as FightDo).do === 'leave'; if (line?.readyState !== 1) { if (m.t === 'leave' || inMatch) { quit(); return true; } toast(t('lan_wait'), { bad: true }); return false; } line.send(JSON.stringify(m)); if (m.t === 'leave' || inMatch) setTimeout(quit, 80); return true; }
if (canLan()) onLan(came);
/** for the tests: my own view of the table and my own words, nothing that the screen does not have */
(globalThis as { __lan?: unknown }).__lan = { room: () => get().room, fight: () => get().fight, lan: () => get().lan, say, matches: () => get().matches, away: () => get().away, why: () => { const h = hub as unknown as { held: number; ref: { held: number; last: number; ended: number; m: { duel?: { s?: { ph: string } } } | null } | null } | null; return h && `held ${!!h.held}${h.ref ? `, referee held ${!!h.ref.held} beat ${Date.now() - h.ref.last} ms ago ${h.ref.m?.duel?.s?.ph ?? ''}${h.ref.ended ? ' over' : ''}` : ''}`; } };
