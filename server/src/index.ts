import { DurableObject } from 'cloudflare:workers';
import { bn, secureRng, type Lang2 } from '../../shared/cards';
import { GAMES, actor, applyAction, botSeat, cleanOpts, comeBack, isDeal, newTable, openHands, runDue, schedule, startGame, viewFor, type GameId, type Opts, type Said, type Table } from '../../shared/table';
import { ACCOUNT, ALL_ON, REACTIONS, dmId, isGroup, type Account, type Call, type Channel, type Match, type Msg, type Note, type Off, type Post, type RoomInfo, type RoomView, type Stat, type ToClient, type ToPhone, type ToServer, type User, type VoiceMember, type Way } from '../../shared/protocol';
import app from '../../app.json';
import { Social, TABLES } from './social';
import { DZ_TABLES, Fights } from './dz';
import { checkRules, GEN, GENS, type Rules as FightRules } from '../../shared/dz/config';
import type { Row as FightRow } from '../../shared/dz/match';
import { Arena, colo, nearTo } from './arena';
export { Arena };

interface Env { HUB: DurableObjectNamespace<Hub>; ARENA: DurableObjectNamespace<Arena>; ASSETS: Fetcher; GROUP_CODE?: string; TURN_KEY_ID?: string; APP_URL?: string; DZ_URL?: string; LATEST?: string; TURN_KEY_TOKEN?: string }
const FILES = 'https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/';
/** /app: each of the four apps asks for its own file, and never gets that of another one. Without a word it is Plaxo for phones, as always. */
const APPS: Record<string, string> = { dz: 'Dead-Zone.apk', pc: 'Plaxo-Setup.exe', dzpc: 'Dead-Zone-Setup.exe' };
const appUrl = (q: URLSearchParams, env: Pick<Env, 'APP_URL' | 'DZ_URL'>) => { const k = q.get('k') ?? ''; return Object.hasOwn(APPS, k) ? k === 'dz' && env.DZ_URL || FILES + APPS[k] : env.APP_URL ?? `${FILES}Plaxo.apk`; };
/** The account that owns the app. It got its rights when version 2 first started; a later account with this name gets nothing. */
const OWNER = 'tawhid ahmed';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400' };
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: CORS });
const no = (error: string, status = 400) => json({ error }, status);

export default {
  async fetch(req, env) {
    const { pathname, searchParams } = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (pathname === '/app') return Response.redirect(appUrl(searchParams, env), 302);
    if (/^\/arena\/bon\d{5}$/.test(pathname)) return env.ARENA.get(env.ARENA.idFromName(pathname.slice(7)), { locationHint: nearTo(req.cf?.continent as string | undefined, req.cf?.country as string | undefined) }).fetch(req);
    if (/^\/arena\/[a-z0-9]{16}$/.test(pathname)) return env.ARENA.get(env.ARENA.idFromName(pathname.slice(7))).fetch(req);
    if (pathname === '/api/dz') { const near = nearTo(req.cf?.continent as string | undefined, req.cf?.country as string | undefined); return Response.json({ ...await env.ARENA.get(env.ARENA.idFromName(`check-${near}`), { locationHint: near }).probe(), near, hub: await env.HUB.get(env.HUB.idFromName('main')).where() }); }
    if (pathname === '/ws') { const r = new Request(req); r.headers.set('x-near', nearTo(req.cf?.continent as string | undefined, req.cf?.country as string | undefined)); return env.HUB.get(env.HUB.idFromName('main')).fetch(r); }
    if (pathname.startsWith('/api/')) return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

/** bg = the phone's background connection: it only receives notifications and never counts as being online. */
interface Conn { sid: string; uid: string | null; active: boolean; bg: boolean; v: string; voice: { ch: string; mic: boolean; cam: boolean } | null; since: number; /** the part of the world he is in */ near?: string; /** he has Dead Zone open */ dz?: boolean; /** the app that is only Dead Zone, not Plaxo */ only?: boolean; /** the match this window plays, and which window it is */ in?: { arena: string; win: string } }
/** leads into a room of Dead Zone: five digits, those of card tables have four */
const isZone = (open: string) => /^join:\d{5}$/.test(open);
type Room = Table & { emptySince?: number };
/** Phones that still run version 1 know two games and plain messages. Anything newer would crash them, so it is left out or put into words. */
const V1 = ['callbridge', 'teenpatti'], HINT = 'Plaxo 2 দিয়ে দেখা যাবে, অ্যাপ আপডেট করো';
const msgV1 = (m: Msg): Msg => (m.kind === 'image' || m.kind === 'voice' ? { ...m, kind: 'text', text: HINT } : m);
function forV1(m: ToClient): ToClient | null {
  switch (m.t) {
    case 'hello': return { ...m, msgs: m.msgs.filter(x => x.kind !== 'info' && !x.conv.startsWith('g:')).map(msgV1), rooms: m.rooms.filter(r => V1.includes(r.game)), stats: m.stats.filter(x => V1.includes(x.game)), matches: m.matches.filter(x => V1.includes(x.game)), users: m.users.map(u => ({ ...u, playing: u.playing && V1.includes(u.playing) ? u.playing : null })) };
    case 'user': return { ...m, user: { ...m.user, playing: m.user.playing && V1.includes(m.user.playing) ? m.user.playing : null } };
    case 'rooms': return { ...m, rooms: m.rooms.filter(r => V1.includes(r.game)) };
    case 'room': return m.room && !V1.includes(m.room.game) ? null : m;
    case 'match': return V1.includes(m.match.game) ? { ...m, stats: m.stats.filter(x => V1.includes(x.game)) } : null;
    case 'msg': return m.msg.kind === 'info' || m.msg.conv.startsWith('g:') ? null : { ...m, msg: msgV1(m.msg) };
    case 'history': return { ...m, msgs: m.msgs.filter(x => x.kind !== 'info').map(msgV1) };
    default: return m;
  }
}
/** Version 2.0 does not know answers to comments and likes on them. */
const noteV2 = (n: Note): Note => (n.kind === 'reply' ? { ...n, kind: 'comment' } : n.kind === 'clike' ? { ...n, kind: 'like', text: '❤️' } : n);
/** Before 3.9.3 nobody knew tags; the list of notices would not open with one in it. */
const noteV393 = (n: Note): Note => (n.kind === 'tag' || n.kind === 'ctag' ? { ...n, kind: 'comment' } : n);
const forV393 = (m: ToClient): ToClient => (m.t === 'note' ? { ...m, note: noteV393(m.note) } : m.t === 'hello' ? { ...m, notes: m.notes.map(noteV393) } : m);
/** Before 2.2 nobody knew ঝড়. Its results and posts are left out or become plain ones. */
const J = 'jhor', plainPost = (p: Post): Post => (p.game !== J ? p : { ...p, kind: 'text', game: null, win: null }), plainUser = (u: User): User => (u.playing === J ? { ...u, playing: null } : u);
function forV21(m: ToClient): ToClient | null {
  if (m.t === 'match') return m.match.game === J ? null : { ...m, stats: m.stats.filter(x => x.game !== J) };
  let x: any = m; if ('users' in x && x.users) x = { ...x, users: x.users.map(plainUser) }; if ('user' in x && x.user) x = { ...x, user: plainUser(x.user) }; if ('stats' in x) x = { ...x, stats: x.stats.filter((s: Stat) => s.game !== J) }; if ('matches' in x) x = { ...x, matches: x.matches.filter((s: Match) => s.game !== J) }; if ('posts' in x) x = { ...x, posts: x.posts.map(plainPost) }; if ('post' in x && x.post && typeof x.post === 'object') x = { ...x, post: plainPost(x.post) };
  return x;
}
/** Version 2.2 had ঝড়, with other rooms and other matches. It hears nothing about the rooms of Dead Zone and is told to update when it tries. */
const forV22 = (m: ToClient): ToClient | null => (m.t === 'fight' || m.t === 'fights' || m.t === 'dz' || m.t === 'dzBoard' || m.t === 'fightSay' || m.t === 'dzAsk' || m.t === 'dzAns' || m.t === 'dzNow' ? null : m);
const older = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
const MAX_MSG = 1000, RING_MS = 45_000, STALE_MS = 80_000, STALE_BG_MS = 40 * 60_000, IDLE_ROOM_MS = 15 * 60_000;
export const id = (n: number) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => a[b % 32]).join(''); };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashPin(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, k, 256));
}
export const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u200b\u200e\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanCode = (s: unknown) => clean(s, 40).toLowerCase();
const account = (raw: unknown): Account => {
  let o: any = {}; try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { /* defaults */ }
  const { lang: _, ...rest } = ACCOUNT;
  return { lang: o?.lang === 'en' ? 'en' : 'bn', ...Object.fromEntries(Object.keys(rest).map(k => [k, o?.[k] !== false])) } as Account;
};

/** One object holds everything: people, chats, tables, calls. social.ts holds the feed, friends and groups. */
export class Hub extends DurableObject<Env> {
  sql = this.ctx.storage.sql;
  rooms = new Map<string, Room>();
  calls = new Map<string, Call>();
  budget = new Map<string, { n: number; at: number }>();
  ice: { list: unknown[]; until: number } = { list: [], until: 0 };
  code: string | null = null;
  openSignup = true;
  /** What the owner has closed for everybody. */
  off: Off = { ...ALL_ON };
  /** Notices for a phone that asks by itself, because Android closed its connection. */
  private basket: { uid: string; only: boolean; list: ToPhone[] } | null = null;
  /** The newest app. The two settings in Env exist for the emulator test. */
  get latest() { return this.env.LATEST ?? app.version; }
  social = new Social(this);
  fights = new Fights(this);
  /** where a match is opened for the first time, there it stays: near the players and not near this Hub */
  arena(name: string, near?: DurableObjectLocationHint) { return this.env.ARENA.get(this.env.ARENA.idFromName(name), near && { locationHint: near }); }
  where() { return colo(); }
  /** where most of these people are */
  /** The town (loot, clock, shops) must be the same on every phone of a match: so it is made the way the oldest app among them knows it. */
  lowest(uids: Set<string>) { let n = GEN; for (const [, c] of this.conns()) if (c.uid && !c.bg && uids.has(c.uid)) n = Math.min(n, 1 + GENS.filter(g => !older(c.v || '1.0.0', g)).length); return n; }
  nearest(uids: Set<string>): DurableObjectLocationHint { const n = new Map<string, number>(); for (const [, c] of this.conns()) if (c.uid && uids.has(c.uid)) { const k = c.near ?? 'apac-se'; n.set(k, (n.get(k) ?? 0) + (k === 'apac-se' ? 1.1 : 1)); } return ([...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'apac-se') as DurableObjectLocationHint; }
  /** An arena reports how its match ended. */
  async fightDone(fid: string, rows: FightRow[], rules: FightRules) { this.fights.done(fid, rows, rules); }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT, nkey TEXT UNIQUE, pin TEXT, salt TEXT, bio TEXT DEFAULT '', color INT DEFAULT 0, avatar INT DEFAULT 0, last INT DEFAULT 0, admin INT DEFAULT 0, joined INT DEFAULT 0, account TEXT DEFAULT '{}', noticed INT DEFAULT 0);
      CREATE TABLE IF NOT EXISTS avatars(uid TEXT PRIMARY KEY, data BLOB);
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, uid TEXT);
      CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, conv TEXT, sender TEXT, text TEXT, kind TEXT, at INT);
      CREATE INDEX IF NOT EXISTS msgs_conv ON msgs(conv, id);
      CREATE TABLE IF NOT EXISTS reads(conv TEXT, uid TEXT, id INT, PRIMARY KEY(conv, uid));
      CREATE TABLE IF NOT EXISTS stats(uid TEXT, game TEXT, played INT, won INT, points REAL, best REAL, PRIMARY KEY(uid, game));
      CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT, at INT, winners INT, rows TEXT);
      CREATE TABLE IF NOT EXISTS hotspot(uid TEXT, k TEXT, game TEXT, at INT, winners INT, rows TEXT, PRIMARY KEY(uid, k));
      CREATE TABLE IF NOT EXISTS live(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INT, until INT);` + TABLES + DZ_TABLES);
    const cols = this.sql.exec<{ name: string }>('PRAGMA table_info(users)').toArray().map(c => c.name);
    if (!cols.includes('banned')) this.sql.exec('ALTER TABLE users ADD COLUMN banned INT DEFAULT 0');
    if (!cols.includes('called')) this.sql.exec('ALTER TABLE users ADD COLUMN called INT DEFAULT 0'); // the last call into Dead Zone that the app of that name has shown
    if (!cols.includes('tagged')) this.sql.exec('ALTER TABLE users ADD COLUMN tagged INT DEFAULT 0'); // the last tag the phone has shown
    for (const t of ['posts', 'comments']) if (!this.sql.exec<{ name: string }>(`PRAGMA table_info(${t})`).toArray().some(c => c.name === 'tags')) this.sql.exec(`ALTER TABLE ${t} ADD COLUMN tags TEXT DEFAULT ''`);
    if (!cols.includes('told')) this.sql.exec("ALTER TABLE users ADD COLUMN told TEXT DEFAULT ''");
    if (!this.sql.exec<{ name: string }>('PRAGMA table_info(comments)').toArray().some(c => c.name === 'parent')) this.sql.exec("ALTER TABLE comments ADD COLUMN parent INT DEFAULT 0; ALTER TABLE comments ADD COLUMN whom TEXT DEFAULT ''");
    this.fights.takeOver();
    let v2 = false;
    for (const r of this.sql.exec<{ k: string; v: string }>('SELECT k, v FROM live')) {
      if (r.k === 'code') this.code = JSON.parse(r.v);
      else if (r.k === 'closed') this.openSignup = false;
      else if (r.k === 'v2') v2 = true;
      else if (r.k === 'off') this.off = { ...ALL_ON, ...JSON.parse(r.v) };
      else if (r.k.startsWith('r:')) { const t = JSON.parse(r.v) as Room; t.id ||= id(8); t.wants ??= []; t.out ??= []; this.rooms.set(t.code, t); } // a match may have begun before an update
      else if (r.k.startsWith('f:')) { const f = JSON.parse(r.v); if (f.rules) this.fights.rooms.set(f.code, { ...f, rules: checkRules(f.rules) }); /* a room of an older version learns the new rules */ else this.sql.exec('DELETE FROM live WHERE k=?', r.k); } // rooms of ঝড় end with version 3
      else this.calls.set(r.k.slice(2), JSON.parse(r.v));
    }
    this.code ??= env.GROUP_CODE ? cleanCode(env.GROUP_CODE) : null;
    if (!v2) this.upgrade();
  }
  /** Once, when version 2 starts: everybody who was here already is friends, and the old shared chat becomes their group. */
  private upgrade() {
    const now = Date.now(), all = this.sql.exec<{ id: string; nkey: string; admin: number }>('SELECT id, nkey, admin FROM users ORDER BY joined').toArray();
    for (const x of all) for (const y of all) if (x.id !== y.id) this.sql.exec("INSERT OR IGNORE INTO friends VALUES(?,?,'friend',?)", x.id, y.id, now);
    const owner = all.find(u => u.nkey === OWNER) ?? all.find(u => u.admin);
    if (owner) {
      this.sql.exec('UPDATE users SET admin=(id=?)', owner.id); this.sql.exec("INSERT OR IGNORE INTO groups VALUES('adda','সবার আড্ডা',?,0)", owner.id);
      all.forEach((u, i) => this.sql.exec("INSERT OR IGNORE INTO members VALUES('adda',?,?,?)", u.id, u.id === owner.id ? 'admin' : 'in', now + i));
    }
    for (const { conv } of this.sql.exec<{ conv: string }>("SELECT DISTINCT conv FROM msgs WHERE conv<>'adda'").toArray()) for (const u of conv.split(':')) this.sql.exec('INSERT OR IGNORE INTO dms VALUES(?,?)', u, conv);
    for (const m of this.sql.exec<{ id: number; rows: string }>('SELECT id, rows FROM matches').toArray()) for (const x of JSON.parse(m.rows) as Match['rows']) if (x.uid) this.sql.exec('INSERT OR IGNORE INTO played VALUES(?,?)', x.uid, m.id);
    for (const [code, r] of this.rooms) if (!('open' in r.opts)) { this.rooms.delete(code); this.keep(`r:${code}`, null); } // tables from the old version
    this.keep('v2', true);
  }

  // ---------- HTTP: sign up, sign in, pictures ----------
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/ws') {
      if (req.headers.get('upgrade') !== 'websocket') return no('websocket_only', 426);
      const [a, b] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(b);
      b.serializeAttachment({ sid: id(8), uid: null, active: false, bg: false, v: '', voice: null, since: Date.now(), near: req.headers.get('x-near') ?? undefined } satisfies Conn);
      await this.wake();
      return new Response(null, { status: 101, webSocket: a });
    }
    // open = anybody may make an account without a code
    if (p === '/api/health') return json({ ok: true, app: 'plaxo', version: this.latest, open: this.openSignup, fresh: this.sql.exec('SELECT 1 FROM users LIMIT 1').toArray().length === 0, relay: !!this.env.TURN_KEY_ID });
    if (p.startsWith('/api/avatar/')) {
      const row = this.sql.exec<{ data: ArrayBuffer }>('SELECT data FROM avatars WHERE uid=?', p.slice(12)).toArray()[0];
      return row ? new Response(row.data, { headers: { ...CORS, 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' } }) : no('none', 404);
    }
    if (p.startsWith('/api/file/')) {
      const row = this.sql.exec<{ data: ArrayBuffer; type: string }>('SELECT data, type FROM files WHERE id=?', p.slice(10)).toArray()[0];
      return row ? new Response(row.data, { headers: { ...CORS, 'content-type': row.type, 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'cache-control': 'private, max-age=31536000, immutable' } }) : no('none', 404);
    }
    if (req.method !== 'POST') return no('not_found', 404);
    if (Number(req.headers.get('content-length') ?? 0) > 1_000_000) return no('bad_file', 413);
    if (p === '/api/signup' || p === '/api/login') return this.enter(req, p === '/api/signup');
    const token = (req.headers.get('authorization') ?? '').replace('Bearer ', ''), uid = await this.session(token);
    if (!uid) return no('login_again', 401);
    if (p === '/api/avatar') {
      const d = await req.arrayBuffer(), h = new Uint8Array(d);
      if (d.byteLength > 400_000 || h[0] !== 0xff || h[1] !== 0xd8) return no('bad_picture');
      this.sql.exec('INSERT OR REPLACE INTO avatars VALUES(?,?)', uid, d);
      this.sql.exec('UPDATE users SET avatar=? WHERE id=?', Date.now(), uid);
      this.pushUser(uid);
      return json({ ok: true });
    }
    if (p === '/api/avatar/remove') { this.sql.exec('DELETE FROM avatars WHERE uid=?', uid); this.sql.exec('UPDATE users SET avatar=0 WHERE id=?', uid); this.pushUser(uid); return json({ ok: true }); }
    if (p === '/api/file') { const f = this.social.save(uid, await req.arrayBuffer()); return f ? json({ id: f }) : no('bad_file'); }
    if (p === '/api/group-photo') {
      const gid = url.searchParams.get('id') ?? '', g = this.social.group(gid), d = await req.arrayBuffer();
      if (!g?.members.some(m => m.uid === uid && m.admin)) return no('failed', 403); if (d.byteLength > 400_000 || this.social.sniff(new Uint8Array(d)) !== 'image/jpeg') return no('bad_picture');
      this.sql.exec('INSERT OR REPLACE INTO avatars VALUES(?,?)', gid, d); this.sql.exec('UPDATE groups SET photo=? WHERE id=?', Date.now(), gid); this.social.showGroup(gid); await this.social.info(gid, uid, { k: 'photo' }); return json({ ok: true });
    }
    if (p === '/api/missed') { const b = await req.json<any>().catch(() => ({})); return json({ notices: this.ask(uid, String(b.v ?? '').slice(0, 12), b.app === 'dz') }); }
    if (p === '/api/logout') { this.sql.exec('DELETE FROM sessions WHERE hash=?', await sha(token)); return json({ ok: true }); }
    if (p === '/api/delete') { await this.removeUser(uid); return json({ ok: true }); }
    return no('not_found', 404);
  }
  /** for a room of সুন্দর বন জঙ্গল: whose token is this? */
  async whois(token: string) { const uid = await this.session(token), u = uid && this.getUser(uid); return u ? { uid: uid!, name: u.name } : null; }
  gamesOff() { return !!(this.off.games || this.off.zone); }
  async session(token: string): Promise<string | null> {
    if (!token) return null;
    return this.sql.exec<{ uid: string }>('SELECT uid FROM sessions WHERE hash=?', await sha(token)).toArray()[0]?.uid ?? null;
  }
  /** Locks a name or network for 15 minutes after repeated wrong codes. */
  blocked(k: string, max: number) { const r = this.sql.exec<{ n: number; until: number }>('SELECT n, until FROM fails WHERE k=?', k).toArray()[0]; return !!r && r.until > Date.now() && r.n >= max; }
  fail(k: string) {
    const t = Date.now(), until = t + 15 * 60_000;
    this.sql.exec('INSERT INTO fails VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until < ? THEN 1 ELSE n + 1 END, until = ?', k, until, t, until);
  }
  async enter(req: Request, isNew: boolean): Promise<Response> {
    const b = await req.json<any>().catch(() => ({}));
    const name = clean(b.name, 24), pin = String(b.pin ?? ''), key = name.toLowerCase(), code = cleanCode(b.code);
    const ip = `ip:${req.headers.get('cf-connecting-ip') ?? 'local'}`;
    if (name.length < 2) return no('name_short');
    if (!/^\d{4,8}$/.test(pin)) return no('pin_format');
    if (this.blocked(ip, 20) || this.blocked(`n:${key}`, 6)) return no('too_many', 429);
    let uid: string;
    if (isNew) {
      if (!this.openSignup && (await sha(code)) !== (await sha(this.code ?? id(20)))) { this.fail(ip); return no('code_wrong', 403); }
      if (this.blocked(`new:${ip}`, 25)) return no('too_many', 429);
      const salt = id(16), h = await hashPin(pin, salt);
      if (this.sql.exec('SELECT 1 FROM users WHERE nkey=?', key).toArray().length) return no('name_taken', 409);
      uid = id(12);
      const first = this.sql.exec('SELECT 1 FROM users LIMIT 1').toArray().length === 0;
      this.fail(`new:${ip}`);
      this.sql.exec('INSERT INTO users(id,name,nkey,pin,salt,color,last,admin,joined,account) VALUES(?,?,?,?,?,?,?,?,?,?)', uid, name, key, h, salt, Math.floor(Math.random() * 8), Date.now(), first ? 1 : 0, Date.now(), JSON.stringify(account({ ...ACCOUNT, lang: b.lang })));
      this.pushUser(uid);
    } else {
      const u = this.sql.exec<{ id: string; pin: string; salt: string; banned: number }>('SELECT id, pin, salt, banned FROM users WHERE nkey=?', key).toArray()[0];
      if (!u || (await hashPin(pin, u.salt)) !== u.pin) { this.fail(ip); this.fail(`n:${key}`); return no('login_wrong', 403); }
      this.sql.exec('DELETE FROM fails WHERE k=?', `n:${key}`);
      if (u.banned) return no('banned', 403);
      uid = u.id;
    }
    const token = id(40);
    this.sql.exec('INSERT INTO sessions VALUES(?,?)', await sha(token), uid);
    return json({ token, uid });
  }
  async removeUser(uid: string) {
    this.leaveRoom(uid); await this.fights.leave(uid);
    await this.endCalls(uid); this.social.forget(uid);
    this.sql.exec('DELETE FROM msgs WHERE sender=?', uid);
    for (const q of ['users WHERE id', 'avatars WHERE uid', 'sessions WHERE uid', 'reads WHERE uid', 'stats WHERE uid', 'dz WHERE uid']) this.sql.exec(`DELETE FROM ${q}=?`, uid);
    this.kickOut(uid);
    this.all({ t: 'gone', uid });
  }
  async endCalls(uid: string) { for (const c of [...this.calls.values()]) if (c.from === uid || c.to === uid) await this.endCall(c); }
  kickOut(uid: string, why?: 'banned') { for (const [ws, c] of this.conns()) if (c.uid === uid) { this.send(ws, { t: 'logout', ...(why && { why }) }); this.save(ws, { ...c, uid: null, voice: null }); ws.close(4001, 'signed out'); } }

  // ---------- Connections ----------
  conns(): [WebSocket, Conn][] { return this.ctx.getWebSockets().filter(w => w.readyState === WebSocket.OPEN).map(w => [w, w.deserializeAttachment() as Conn]); }
  save(ws: WebSocket, c: Conn) { ws.serializeAttachment(c); }
  send(ws: WebSocket, m: ToClient | ToPhone) {
    const c = ws.deserializeAttachment() as Conn | null, old = !!c?.uid && !c.bg && older(c.v || '1.0.0', '2.1.0'), w0 = c?.uid && !c.bg && older(c.v || '1.0.0', '3.0.0') ? forV22(m as ToClient) : (m as ToClient), w = w0 && c?.uid && !c.bg && older(c.v || '1.0.0', '2.2.0') ? forV21(w0) : w0, y = old && w ? this.forV2(w as ToClient, c!.uid!) : w, x = old && !c!.v && y ? forV1(y as ToClient) : y;
    if (x) try { ws.send(JSON.stringify(c?.uid && !c.bg && older(c.v || '1.0.0', '3.9.3') ? forV393(x as ToClient) : x)); } catch { /* closing */ }
  }
  /** Phones with version 2.0 name a table's voice chat after its code. */
  private forV2(m: ToClient, uid: string): ToClient {
    if (m.t === 'note') return { ...m, note: noteV2(m.note) };
    if (m.t === 'hello') return { ...m, notes: m.notes.map(noteV2) };
    if (m.t !== 'voice' || !m.ch.startsWith('room:')) return m;
    const r = this.table(m.ch.slice(5)); return r ? { ...m, ch: `room:${this.codeFor(r, uid)}` } : m;
  }
  to(uid: string, m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid === uid && !c.bg) this.send(ws, m); }
  all(m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid && !c.bg) this.send(ws, m); }
  /** Everybody with the app open. */
  awake(): string[] { return [...new Set(this.conns().filter(([, c]) => c.uid && !c.bg).map(([, c]) => c.uid!))]; }
  isAdmin(uid: string) { return !!this.sql.exec<{ admin: number }>('SELECT admin FROM users WHERE id=?', uid).toArray()[0]?.admin; }
  online(uid: string) { return this.conns().some(([, c]) => c.uid === uid && c.active); }
  /** looks at Dead Zone right now. Phones before 3.6 do not say it */
  inZone(uid: string) { return this.conns().some(([, c]) => c.uid === uid && c.active && !!c.dz); }
  /** another open window or app of the same account */
  other(ws: WebSocket, uid: string, f: (c: Conn) => boolean) { return this.conns().find(([w, c]) => w !== ws && c.uid === uid && !c.bg && f(c)); }
  /** One account may have Plaxo and Dead Zone open, on one device or on two. The first window that asks plays the match, the other one leaves it alone. With force the match moves over here. */
  private play(ws: WebSocket, uid: string, win: string, force: boolean) {
    const arena = this.fights.arenaOf(uid); if (!arena) return; const o = this.other(ws, uid, c => c.in?.arena === arena && c.in!.win !== win);
    if (o && !force) return this.send(ws, { t: 'fightGo', ok: false }); if (o) { this.save(o[0], { ...o[1], in: undefined }); this.send(o[0], { t: 'fightGo', ok: false }); }
    this.save(ws, { ...(ws.deserializeAttachment() as Conn), in: { arena, win } }); this.send(ws, { t: 'fightGo', ok: true });
  }
  here(uid: string) { return this.conns().some(([, c]) => c.uid === uid && !c.bg); }

  user(r: any): User {
    const room = this.roomOf(r.id), a = account(r.account), show = a.showOnline;
    return { id: r.id, name: r.name, bio: r.bio, color: r.color, avatar: r.avatar, joined: r.joined, admin: !!r.admin, online: show && this.online(r.id), lastSeen: show ? r.last : 0, playing: !show ? null : room?.status === 'playing' ? room.game : this.fights.playing(r.id) ? 'jhor' : null, no: (['video', 'voice', 'chat'] as Way[]).filter(w => !a[w]) };
  }
  getUser(uid: string) { const r = this.sql.exec('SELECT * FROM users WHERE id=?', String(uid)).toArray()[0]; return r ? this.user(r) : null; }
  accountOf(uid: string) { return account(this.sql.exec<{ account: string }>('SELECT account FROM users WHERE id=?', uid).toArray()[0]?.account); }
  pushUser(uid: string) { const user = this.getUser(uid); if (user) for (const u of this.social.circle(uid)) this.to(u, { t: 'user', user }); }
  touch(uid: string) { this.sql.exec('UPDATE users SET last=? WHERE id=?', Date.now(), uid); this.pushUser(uid); }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const c = ws.deserializeAttachment() as Conn, now = Date.now();
    const b = this.budget.get(c.sid);
    if (!b || now - b.at > 10_000) this.budget.set(c.sid, { n: 1, at: now });
    else if (++b.n > 400) return ws.close(1008, 'too fast');
    if (typeof raw !== 'string') return this.relay(c, raw);
    if (raw.length > 32_000) return ws.close(1009, 'too big');
    let m: ToServer;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'auth') {
      const uid = await this.session(String(m.token));
      if (!uid) { this.send(ws, { t: 'logout' }); return ws.close(4001, 'signed out'); }
      this.save(ws, { ...c, uid, active: !!m.active && !m.bg, bg: !!m.bg, v: String(m.v ?? '').slice(0, 12), only: m.app === 'dz' });
      if (m.bg && m.app === 'dz') this.to(uid, { t: 'zoneApp' });
      return m.bg ? this.catchUp(ws, uid) : this.hello(ws, uid, c.sid);
    }
    if (!c.uid) return ws.close(4001, 'sign in first');
    if (c.bg) return this.got(c.uid, (m as any).t === 'got' ? String((m as any).ack) : '');
    try { await this.handle(ws, c, c.uid, m); }
    catch (e) { console.error(e); this.send(ws, { t: 'err', code: 'failed' }); }
  }
  async webSocketClose(ws: WebSocket) { await this.dropped(ws); }
  async webSocketError(ws: WebSocket) { await this.dropped(ws); }
  async dropped(ws: WebSocket) {
    const c = ws.deserializeAttachment() as Conn | null;
    if (!c?.uid) return;
    this.save(ws, { ...c, uid: null, voice: null });
    this.budget.delete(c.sid);
    try { ws.close(1000); } catch { /* already closed */ }
    if (c.voice) await this.voiceLeft(c.voice.ch);
    if (c.active) this.touch(c.uid);
  }

  async hello(ws: WebSocket, uid: string, sid: string) {
    const so = this.social, convs = so.convs(uid), rels = Object.fromEntries(this.sql.exec<any>('SELECT b, state FROM friends WHERE a=?', uid).toArray().map(r => [r.b, r.state])), rooms = this.roomList(uid);
    const users = new Map([...so.known(uid), ...so.users(rooms.flatMap(r => [r.host, ...r.uids]).filter(u => !!u) as string[])].map(u => [u.id, u]));
    this.send(ws, {
      t: 'hello', me: uid, sid, now: Date.now(), users: [...users.values()], rels, groups: so.groups(uid), nicks: so.nicks(convs), notes: so.notes(uid), msgs: convs.flatMap(c => this.history(c, Number.MAX_SAFE_INTEGER)),
      reads: convs.flatMap(c => this.sql.exec<any>('SELECT conv, uid, id FROM reads WHERE conv=?', c).toArray()), stats: this.stats(uid), matches: this.matches(uid, 80), rooms, calls: [...this.calls.values()].filter(x => x.from === uid || x.to === uid).map(x => x.id),
      ice: await this.iceServers(), account: this.accountOf(uid), latest: this.latest, off: this.off, zoneApp: this.conns().some(([, c]) => c.uid === uid && c.bg && c.only),
    });
    this.returned(uid); const room = this.roomOf(uid) ?? this.watching(uid);
    if (room) { delete room.emptySince; this.send(ws, { t: 'room', room: this.roomView(room, uid), now: Date.now(), users: so.users(this.inside(room)) }); }
    this.fights.greet(uid, x => this.send(ws, x), !!this.other(ws, uid, c => !!c.dz));
    const call = [...this.calls.values()].find(x => x.to === uid && !x.live);
    if (call) this.send(ws, { t: 'call', call, user: this.getUser(call.from)! });
    this.touch(uid);
  }
  /** Somebody looks at the app again: their cards are theirs from this moment on. */
  returned(uid: string) { const r = this.roomOf(uid); if (r && this.online(uid) && comeBack(r, uid, Date.now())) this.changed(r, false); }
  history(conv: string, before: number): Msg[] {
    return this.sql.exec<any>('SELECT id, conv, sender AS "from", text, kind, at FROM msgs WHERE conv=? AND id<? ORDER BY id DESC LIMIT 40', conv, before).toArray().reverse();
  }
  stats(uid: string) { return this.sql.exec<any>('SELECT uid, game, played, won, points, best FROM stats WHERE uid=?', uid).toArray() as Stat[]; }
  matches(uid: string, n: number): Match[] { return this.sql.exec<any>('SELECT m.* FROM played p JOIN matches m ON m.id=p.mid WHERE p.uid=? ORDER BY p.mid DESC LIMIT ?', uid, n).toArray().map(r => ({ ...r, rows: JSON.parse(r.rows) })).concat(this.sql.exec<any>('SELECT rowid, k, game, at, winners, rows FROM hotspot WHERE uid=? ORDER BY at DESC LIMIT ?', uid, Math.min(n, 30)).toArray().map(r => ({ id: -r.rowid, key: r.k, lan: true, game: r.game, at: r.at, winners: r.winners, rows: JSON.parse(r.rows) }))).sort((a: Match, b: Match) => b.at - a.at).slice(0, n); }
  /** Matches played by hotspot, sent afterwards. Nobody can check them: they only stand in the history of the one who sends them, no rank, no list of the best, and a few points of experience. */
  private hotspot(uid: string, list: unknown) {
    if (!Array.isArray(list)) return; const now = Date.now(); let fresh = 0;
    for (const m of list.slice(0, 40) as Match[]) {
      if (!m || !/^[a-z2-9]{16}$/.test(String(m.key)) || !(m.game === 'jhor' || Object.hasOwn(GAMES, String(m.game))) || !Array.isArray(m.rows) || !(m.at > now - 60 * 864e5 && m.at < now + 36e5)) continue;
      const n = (v: unknown) => Math.max(-99_999, Math.min(99_999, Math.round(Number(v) || 0))), rows = m.rows.slice(0, 12).map(r => ({ name: clean(r?.name, 24), uid: typeof r?.uid === 'string' ? r.uid.slice(0, 40) : null, score: n(r?.score), ...(m.game === 'jhor' && { kills: n(r?.kills), dmg: n(r?.dmg) }) })); if (!rows.some(r => r.uid === uid)) continue;
      fresh += this.sql.exec('INSERT OR IGNORE INTO hotspot VALUES(?,?,?,?,?,?)', uid, m.key!, m.game, Math.floor(m.at), Math.max(1, Math.min(rows.length, n(m.winners) || 1)), JSON.stringify(rows)).rowsWritten > 0 && m.game === 'jhor' ? 1 : 0;
    }
    this.sql.exec('DELETE FROM hotspot WHERE uid=? AND k NOT IN (SELECT k FROM hotspot WHERE uid=? ORDER BY at DESC LIMIT 60)', uid, uid); if (fresh) this.fights.hotspot(uid, fresh); this.pushUser(uid);
  }
  async iceServers() {
    const stun = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
    if (!this.env.TURN_KEY_ID || !this.env.TURN_KEY_TOKEN) return stun;
    if (this.ice.until < Date.now()) {
      try {
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${this.env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
          method: 'POST', headers: { authorization: `Bearer ${this.env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' }, body: '{"ttl":86400}',
        });
        if (!r.ok) throw new Error(String(r.status));
        this.ice = { list: [(await r.json<any>()).iceServers].flat(), until: Date.now() + 12 * 3600_000 };
      } catch (e) { console.error('relay unavailable', e); return stun; }
    }
    return this.ice.list;
  }

  async handle(ws: WebSocket, c: Conn, uid: string, m: ToServer) {
    const room = this.roomOf(uid), now = Date.now(), err = (code: string, name?: string) => this.send(ws, { t: 'err', code, name });
    const seat = room ? room.seats.findIndex(s => s.uid === uid) : -1, at = room ?? this.watching(uid);
    if (await this.social.handle(uid, m, x => this.send(ws, x))) return;
    // what is begun in one app must not end the match that runs in another one
    const starts = m.t === 'create' || m.t === 'join' || (m.t === 'fight' && (m.do === 'make' || (m.do === 'join' && !this.fights.sitsIn(uid, String(m.code)))));
    if (starts && this.fights.playing(uid) && this.other(ws, uid, c => !!c.dz)) return err('in_match');
    if (starts && m.t === 'fight' && room?.status === 'playing' && this.other(ws, uid, c => c.active)) return err('in_cards');
    if (m.t === 'fight' && m.do === 'enter') return this.play(ws, uid, String(m.win).slice(0, 12), !!m.force);
    if (m.t === 'fight') return older((ws.deserializeAttachment() as Conn).v || '1.0.0', '3.0.0') ? err('need_update') : this.fights.handle(uid, m, err); if (m.t === 'dz') return m.do === 'open' ? this.save(ws, { ...c, dz: !!m.on }) : this.fights.say(uid, m);
    switch (m.t) {
      case 'active':
        if (c.active !== !!m.on) { this.save(ws, { ...c, active: !!m.on }); this.touch(uid); }
        this.returned(uid);
        return;
      case 'msg': {
        const kind = m.kind === 'image' || m.kind === 'voice' ? m.kind : 'text', text = kind === 'text' ? String(m.text ?? '').trim().slice(0, MAX_MSG) : this.social.ownFile(uid, m.text, kind);
        if (!text) return;
        if (this.off.chat) return err('off_chat');
        if (!this.canSend(uid, m.conv)) return err('no_send');
        if (!isGroup(m.conv)) { const other = this.getUser(m.conv.split(':').find(x => x !== uid)!)!; if (other.no.includes('chat')) return err('no_chat', other.name); }
        return this.post(m.conv, uid, text, kind, String(m.cid).slice(0, 40));
      }
      case 'unsend': {
        const x = this.sql.exec<any>('SELECT * FROM msgs WHERE id=? AND sender=?', Number(m.id) || 0, uid).toArray()[0]; if (!x || !['text', 'image', 'voice'].includes(x.kind)) return;
        this.sql.exec('DELETE FROM msgs WHERE id=?', x.id); if (x.kind !== 'text') this.sql.exec('DELETE FROM files WHERE id=?', x.text.split('|')[0]);
        return this.conv(x.conv, { t: 'unsent', conv: x.conv, id: x.id });
      }
      case 'history': {
        if (!this.canRead(uid, m.conv)) return;
        const msgs = this.history(m.conv, Number(m.before) || 0);
        return this.send(ws, { t: 'history', conv: m.conv, msgs, end: msgs.length < 40 });
      }
      case 'read': {
        if (!this.canRead(uid, m.conv) || !Number.isInteger(m.id)) return;
        this.sql.exec('INSERT INTO reads VALUES(?,?,?) ON CONFLICT(conv, uid) DO UPDATE SET id=MAX(id, excluded.id)', m.conv, uid, m.id);
        this.phone(uid, { t: 'unnotice', tag: `chat:${m.conv}` });
        return this.conv(m.conv, { t: 'read', conv: m.conv, uid, id: m.id });
      }
      case 'typing': if (this.canRead(uid, m.conv)) this.conv(m.conv, { t: 'typing', conv: m.conv, uid }, uid); return;
      case 'profile': {
        const name = clean(m.name, 24), key = name.toLowerCase();
        if (name.length < 2) return err('name_short');
        if (this.sql.exec('SELECT 1 FROM users WHERE nkey=? AND id<>?', key, uid).toArray().length) return err('name_taken');
        this.sql.exec('UPDATE users SET name=?, nkey=?, bio=?, color=? WHERE id=?', name, key, clean(m.bio, 80), Math.abs(Number(m.color) | 0) % 8, uid);
        if (room) { room.seats[seat].name = name; this.changed(room, false); }
        return this.pushUser(uid);
      }
      case 'account': this.sql.exec('UPDATE users SET account=? WHERE id=?', JSON.stringify(account({ ...this.accountOf(uid), ...m.account })), uid); return this.pushUser(uid); // an older app does not send every choice

      // ----- tables -----
      case 'create': if (this.off.games) return err('off_games'); await this.fights.leave(uid); return this.open(uid, m.game, m.opts);
      case 'opts': {
        if (room?.host !== uid) return;
        const o = cleanOpts(room.game, { ...room.opts, ...m.opts });
        // During a match only "who may watch" can change, or a host could peek through a friend
        room.opts = room.status === 'lobby' ? o : { ...room.opts, watch: o.watch, open: o.open };
        if (!room.opts.watch) for (const w of [...room.watchers]) this.unwatch(room, w);
        return this.changed(room);
      }
      case 'join': if (this.fights.has(String(m.code))) return err('need_update'); if (this.rooms.has(String(m.code))) await this.fights.leave(uid); return this.join(uid, String(m.code), err);
      case 'watch': {
        const t = this.table(String(m.code));
        if (!t) return err('no_table');
        if (t === room) return this.showRoom(t);
        if (!t.opts.watch) return err('no_watch');
        if (t.out.includes(uid)) return err('shut_out');
        this.leaveRoom(uid);
        if (!t.watchers.includes(uid)) t.watchers.push(uid);
        return this.changed(t);
      }
      case 'hotspot': return this.hotspot(uid, m.list);
      case 'leave': return this.leaveRoom(uid);
      case 'bot': if (room?.host === uid && room.status === 'lobby' && room.seats.length < GAMES[room.game].max) { room.seats.push(botSeat(room)); this.changed(room); } return;
      case 'kick': { // the host of the table, or the owner of the app who sits or watches there
        const s = at?.seats[m.seat], boss = !!at && (at.host === uid || this.isAdmin(uid));
        if (!at || !s || !boss || s.uid === uid || (at.status !== 'lobby' && !s.uid)) return;
        if (s.uid) { at.out.push(s.uid); this.leaveRoom(s.uid); this.to(s.uid, { t: 'err', code: 'kicked' }); } else { at.seats.splice(m.seat, 1); for (const w of at.wants) w.seat = -1; this.changed(at); }
        return;
      }
      case 'resume': if (room?.hold) { room.hold = null; schedule(room, now); this.changed(room); } return; // let the bot play on
      case 'closeTable': { const t = this.table(String(m.code)); if (t && (this.isAdmin(uid) || t.host === uid)) { for (const u of this.inside(t)) if (u !== uid) this.to(u, { t: 'err', code: 'closed' }); this.closeRoom(t); } return; }
      case 'start':
        if (room?.host !== uid || room.status !== 'lobby') return; if (this.off.games) return err('off_games');
        startGame(room, secureRng, now); this.changed(room);
        for (const s of room.seats) if (s.uid) this.pushUser(s.uid);
        return;
      case 'act':
        if (!room || seat < 0 || !applyAction(room, seat, m.a, now, secureRng)) return;
        room.seats[seat].away = false;
        return this.changed(room, false);
      case 'tutor': if (room) { room.seats[seat].tutor = !!m.on; this.changed(room, false); } return;
      case 'react': if (at && REACTIONS.includes(m.e)) this.inRoom(at, { t: 'react', seat, uid, e: m.e }); return;
      case 'say': {
        const text = clean(m.text, 200);
        if (!at || !text) return; if (this.off.chat) return err('off_chat');
        const said: Said = { id: now * 100 + Math.floor(Math.random() * 100), uid, text, at: now };
        at.said = [...at.said, said].slice(-40); this.keep(`r:${at.code}`, at);
        return this.inRoom(at, { t: 'said', said });
      }
      case 'askTalk': if (at && !room && !at.talk.includes(uid) && !at.asks.includes(uid)) { at.asks.push(uid); this.changed(at, false); } return;
      case 'allowTalk': {
        if (!room || !room.watchers.includes(m.uid)) return;
        room.asks = room.asks.filter(x => x !== m.uid); room.talk = room.talk.filter(x => x !== m.uid);
        if (m.ok) room.talk.push(m.uid); else this.mute(m.uid, room);
        return this.changed(room, false);
      }
      case 'askPlay': { // somebody who watches would like to play, in the place of the person they name
        if (!at || room) return;
        const i = at.seats[m.seat] ? m.seat : -1; if (i >= 0 && at.seats[i].uid === at.host) return err('host_seat');
        at.wants = [...at.wants.filter(w => w.uid !== uid), { uid, seat: i }].slice(-20);
        if (!this.online(at.host)) { const n = i >= 0 && at.seats[i].uid ? at.seats[i].name : ''; this.notify(at.host, 'games', `want:${at.id}`, 'table', this.getUser(uid)!.name, { bn: n ? `${n}-এর জায়গায় খেলতে চায়` : 'তোমার টেবিলে খেলতে চায়', en: n ? `Would like to play instead of ${n}` : 'Would like to play at your table' }); }
        return this.changed(at, false);
      }
      case 'letPlay': {
        const w = at?.wants.find(x => x.uid === m.uid); if (!at || !w || (at.host !== uid && !this.isAdmin(uid))) return;
        if (!m.ok) { at.wants = at.wants.filter(x => x !== w); this.to(w.uid, { t: 'err', code: 'want_no' }); return this.changed(at, false); }
        const pick = Number.isInteger(m.seat) ? m.seat! : w.seat, bot = at.seats.findIndex(s => !s.uid), room4 = at.status === 'lobby' && at.seats.length < GAMES[at.game].max;
        const i = at.seats[pick] ? pick : at.hold ? at.hold.seat : room4 ? at.seats.length : bot;
        if (i < 0) return err('pick_seat'); if (at.seats[i]?.uid === at.host) return err('host_seat');
        return this.swap(at, w.uid, i);
      }
      case 'share': {
        if (!at || !Array.isArray(m.convs) || !this.maySit(at, uid)) return; let n = 0;
        for (const conv of [...new Set(m.convs.map(String))].slice(0, 60)) if (this.canSend(uid, conv)) { if (!isGroup(conv)) this.welcome(at, uid, conv.split(':').find(x => x !== uid)!); await this.post(conv, uid, at.code, 'invite'); n++; }
        return n ? this.send(ws, { t: 'ok', code: 'shared' }) : undefined;
      }
      case 'invite':
        if (!at || !this.getUser(m.uid) || m.uid === uid || !this.maySit(at, uid)) return;
        this.welcome(at, uid, m.uid);
        if (this.canSend(uid, dmId(uid, m.uid))) return this.post(dmId(uid, m.uid), uid, at.code, 'invite');
        if (this.isAdmin(uid)) this.social.note(m.uid, 'invite', uid, at.code, at.game, { bn: `খেলতে ডাকছে, টেবিল ${bn(at.code)}`, en: `Invites you to table ${at.code}` });
        return;

      // ----- calls -----
      case 'call': {
        const other = this.getUser(m.to);
        if (!other || m.to === uid || !this.canSend(uid, dmId(uid, m.to))) return;
        const way = m.video ? 'video' : 'voice'; if (this.off.voice) return err('off_voice'); if (this.off[way]) return err(`off_${way}`);
        if (other.no.includes('voice') || other.no.includes(way)) return err(other.no.includes('voice') ? 'no_voice' : 'no_video', other.name);
        const busy = (u: string) => [...this.calls.values()].some(x => x.from === u || x.to === u);
        if (busy(uid)) return;
        if (busy(m.to)) return err('busy', other.name);
        const call: Call = { id: id(10), from: uid, to: m.to, video: !!m.video, live: false, at: now };
        this.calls.set(call.id, call); this.keep(`c:${call.id}`, call);
        this.to(uid, { t: 'call', call }); this.to(m.to, { t: 'call', call, user: this.getUser(uid)! });
        if (!this.online(m.to)) this.notify(m.to, 'calls', 'call', 'call', this.getUser(uid)!.name, { bn: call.video ? 'ভিডিও কল দিচ্ছে, ধরতে চাপো' : 'কল দিচ্ছে, ধরতে চাপো', en: call.video ? 'Video calling you. Tap to answer' : 'Calling you. Tap to answer' });
        return this.wake();
      }
      case 'accept': {
        const call = this.calls.get(m.id);
        if (!call || call.to !== uid || call.live) return;
        call.live = true; call.at = now; this.keep(`c:${call.id}`, call);
        this.phone(uid, { t: 'unnotice', tag: 'call' });
        this.to(call.from, { t: 'call', call }); this.to(call.to, { t: 'call', call });
        return;
      }
      case 'hangup': { const call = this.calls.get(m.id); if (call && (call.from === uid || call.to === uid)) await this.endCall(call); return; }
      case 'voice': {
        const r = String(m.ch).startsWith('room:') ? this.table(String(m.ch).slice(5)) : null, want = r ? `room:${r.id}` : m.ch, ch = typeof want === 'string' && !this.off.voice && this.canSpeak(uid, want) ? want : null;
        this.save(ws, { ...c, voice: ch ? { ch, mic: !!m.mic, cam: !!m.cam && !this.off.video } : null });
        if (c.voice && c.voice.ch !== ch) await this.voiceLeft(c.voice.ch);
        if (ch) this.showVoice(ch);
        return;
      }
      case 'rtc': {
        const peer = this.conns().find(([, x]) => x.sid === m.to);
        if (peer && c.voice && peer[1].voice?.ch === c.voice.ch) this.send(peer[0], { t: 'rtc', from: c.sid, data: m.data });
        return;
      }
    }
  }

  // ---------- Messages ----------
  canRead(uid: string, conv: string) { return typeof conv === 'string' && (isGroup(conv) ? this.social.inGroup(conv, uid) : conv.split(':').length === 2 && conv.split(':').includes(uid) && conv.split(':').every(x => !!this.getUser(x))); }
  /** Private messages and calls are for friends. */
  canSend(uid: string, conv: string) { return this.canRead(uid, conv) && (isGroup(conv) || this.social.isFriend(uid, conv.split(':').find(x => x !== uid)!)); }
  people(conv: string) { return isGroup(conv) ? this.social.group(conv)?.members.map(m => m.uid) ?? [] : conv.split(':'); }
  conv(conv: string, m: ToClient, except?: string) { const who = new Set(this.people(conv)); for (const [ws, c] of this.conns()) if (c.uid && !c.bg && who.has(c.uid) && c.uid !== except) this.send(ws, m); }
  async post(conv: string, from: string, text: string, kind: Msg['kind'], cid?: string) {
    const at = Date.now();
    const mid = this.sql.exec<{ id: number }>('INSERT INTO msgs(conv, sender, text, kind, at) VALUES(?,?,?,?,?) RETURNING id', conv, from, text, kind, at).one().id;
    this.sql.exec('INSERT INTO reads VALUES(?,?,?) ON CONFLICT(conv, uid) DO UPDATE SET id=excluded.id', conv, from, mid);
    if (!isGroup(conv)) for (const u of conv.split(':')) this.sql.exec('INSERT OR IGNORE INTO dms VALUES(?,?)', u, conv);
    const msg: Msg = { id: mid, conv, from, text, kind, at, cid };
    this.conv(conv, { t: 'msg', msg });
    if (kind !== 'info') for (const u of this.people(conv)) if (u !== from && !this.online(u)) this.notifyMsg(u, msg);
  }

  // ---------- What the owner opens and closes for everybody ----------
  async setOff(what: keyof Off, off: boolean) {
    if (!Object.hasOwn(ALL_ON, what)) return;
    this.off = { ...this.off, [what]: off }; if (what === 'chat') for (const r of this.fights.rooms.values()) if (r.arena) this.ctx.waitUntil(this.arena(r.arena).quiet(off)); if (what === 'zone' && off) this.ctx.waitUntil(this.fights.shut()); this.keep('off', this.off); this.all({ t: 'off', off: this.off });
    if (!off || (what !== 'video' && what !== 'voice')) return;
    const chs = new Set(this.members_all().map(c => c.voice!.ch));
    if (what === 'voice') for (const c of [...this.calls.values()]) await this.endCall(c);
    for (const [ws, c] of this.conns()) if (c.voice) {
      if (what === 'video') { if (c.voice.cam) this.save(ws, { ...c, voice: { ...c.voice, cam: false } }); }
      else { this.save(ws, { ...c, voice: null }); this.send(ws, { t: 'voice', ch: c.voice.ch, members: [] }); }
    }
    for (const ch of chs) this.showVoice(ch);
  }
  private members_all() { return this.conns().map(([, c]) => c).filter(c => c.voice); }

  // ---------- Notifications: to the phone's background connection ----------
  phone(uid: string, m: ToPhone) { let sent = false; for (const [ws, c] of this.conns()) if (c.uid === uid && c.bg) { this.send(ws, m); sent = true; } return sent; }
  /** True when there is nothing left to do. A connection can be dead without the server knowing, so with an ack the phone itself has to say that the notice arrived. */
  notify(uid: string, channel: Channel, tag: string, open: string, title: string, body: Lang2, ack?: string, plaxo = false) {
    const a = this.accountOf(uid); let sent = false;
    if ((channel === 'messages' && !a.msgs) || (channel === 'calls' && !a.calls) || (channel === 'games' && !a.games) || (channel === 'social' && !a.social)) return true; // switched off on purpose
    // Somebody may have Plaxo and Dead Zone on his phone. A call into Dead Zone belongs to the app of that name when it is there, a phone call rings there only without Plaxo, all the rest belongs to Plaxo.
    const all = this.conns().filter(([, c]) => c.uid === uid && c.bg), zone = isZone(open), mine = (only: boolean) => plaxo ? !only : zone ? only || !all.some(([, c]) => c.only) : !only || (channel === 'calls' && !all.some(([, c]) => !c.only));
    if (this.basket?.uid === uid) { if (mine(this.basket.only)) this.basket.list.push({ t: 'notice', channel, tag, open, title, body: body[a.lang] }); return true; }
    // Version 1 of the app only knows the first three channels
    for (const [ws, c] of all) if (mine(!!c.only)) { this.send(ws, { t: 'notice', channel: c.v || !['social', 'updates'].includes(channel) ? channel : 'games', tag, open, title, body: body[a.lang], ...(ack && { ack }) }); if (!ack || older(c.v || '1.0.0', '2.1.0')) sent = true; }
    return sent;
  }
  private called(uid: string) { return this.sql.exec<{ called: number }>('SELECT called FROM users WHERE id=?', uid).toArray()[0]?.called ?? 0; }
  /** "m:12" = messages up to number 12 were shown, "d:12" = the same for calls into Dead Zone in the app of that name, "t:12" = for tags, "u:2.1.0" = heard about that version. */
  got(uid: string, ack: string) {
    if (/^d:\d+$/.test(ack)) return void this.sql.exec('UPDATE users SET called=MAX(called, ?) WHERE id=?', Math.min(+ack.slice(2), this.sql.exec<{ n: number | null }>('SELECT MAX(id) AS n FROM msgs').one().n ?? 0), uid);
    if (/^t:\d+$/.test(ack)) return void this.sql.exec('UPDATE users SET tagged=MAX(tagged, ?) WHERE id=?', Math.min(+ack.slice(2), this.sql.exec<{ n: number | null }>('SELECT MAX(id) AS n FROM notes').one().n ?? 0), uid);
    if (/^m:\d+$/.test(ack)) this.sql.exec('UPDATE users SET noticed=MAX(noticed, ?) WHERE id=?', Math.min(+ack.slice(2), this.sql.exec<{ n: number | null }>('SELECT MAX(id) AS n FROM msgs').one().n ?? 0), uid);
    else if (ack === `u:${this.latest}`) this.sql.exec('UPDATE users SET told=? WHERE id=?', this.latest, uid);
  }
  /** plaxo: the app Dead Zone did not answer, so Plaxo says it */
  notifyMsg(uid: string, m: Msg, plaxo = false) {
    if (m.kind === 'call' || m.kind === 'info') return;
    const nick = this.sql.exec<{ name: string }>('SELECT name FROM nicks WHERE conv=? AND uid=?', m.conv, m.from).toArray()[0]?.name, name = nick || this.getUser(m.from)?.name || '', group = isGroup(m.conv) ? this.social.group(m.conv)?.name : null, x = m.text.slice(0, 180);
    const body: Lang2 = m.kind === 'invite' ? m.text.length === 5 ? this.fights.call(m.text) : { bn: `খেলতে ডাকছে, টেবিল ${bn(m.text)}`, en: `Invites you to table ${m.text}` } : m.kind === 'missed' ? { bn: 'তোমাকে কল দিয়েছিল', en: 'Missed call' } : m.kind === 'image' ? { bn: 'একটা ছবি পাঠিয়েছে', en: 'Sent a picture' } : m.kind === 'voice' ? { bn: 'ভয়েস মেসেজ পাঠিয়েছে', en: 'Sent a voice message' } : { bn: x, en: x };
    // what the app Dead Zone has shown is counted by itself, or the messages before it would count as shown too
    const open = m.kind === 'invite' ? `join:${m.text}` : `chat:${m.conv}`, zone = !plaxo && isZone(open) && (this.basket?.uid === uid ? this.basket.only : this.conns().some(([, c]) => c.uid === uid && c.bg && c.only)), ack = `${zone ? 'd' : 'm'}:${m.id}`;
    if (this.notify(uid, m.kind === 'invite' ? 'games' : 'messages', `chat:${m.conv}`, open, group ? `${name} (${group})` : name, body, ack, plaxo)) this.got(uid, ack);
    // a line that has died looks open for a while: without an answer Plaxo says it
    else if (zone) setTimeout(() => { if (this.called(uid) < m.id && !this.online(uid)) this.notifyMsg(uid, m, true); }, 5000);
  }
  catchUp(ws: WebSocket, uid: string) { this.send(ws, { t: 'ready' }); const c = ws.deserializeAttachment() as Conn; this.missed(uid, c.v, !!c.only); }
  /** Android may close the background connection for good. The phone then asks for its notices every quarter of an hour. */
  ask(uid: string, v: string, only: boolean): ToPhone[] { const b = (this.basket = { uid, only, list: [] as ToPhone[] }); try { this.missed(uid, v, only); } finally { this.basket = null; } return b.list; }
  /** The phone was unreachable for a while: tell it what it missed. */
  missed(uid: string, version: string, only = false) {
    // One notice per new version. Version 1 does not say its number, and is always older.
    const v = version || '1.0.0', told = this.sql.exec<{ told: string }>('SELECT told FROM users WHERE id=?', uid).one().told;
    if (!only && older(v, this.latest) && told !== this.latest && this.notify(uid, 'updates', 'update', 'update', `Plaxo ${this.latest}`, { bn: `নতুন আপডেট এসেছে। অ্যাপ খুলে "আপডেট" চাপো।`, en: 'A new update is ready. Open the app and tap Update.' }, `u:${this.latest}`)) this.got(uid, `u:${this.latest}`);
    if (this.online(uid)) return;
    const noticed = this.sql.exec<{ noticed: number }>('SELECT noticed FROM users WHERE id=?', uid).one().noticed;
    const missed = this.sql.exec<any>(`SELECT m.id, m.conv, m.sender AS "from", m.text, m.kind, m.at FROM msgs m LEFT JOIN reads r ON r.conv=m.conv AND r.uid=? WHERE m.conv IN (SELECT gid FROM members WHERE uid=? AND state<>'ban' UNION SELECT conv FROM dms WHERE uid=?) AND m.kind<>'info' AND m.sender<>? AND m.id>? AND m.id>COALESCE(r.id,0) AND m.at>? AND ${only ? '' : 'NOT '}(m.kind='invite' AND LENGTH(m.text)=5${only ? '' : ' AND m.id<=?'}) ORDER BY m.id DESC LIMIT 5`,
      uid, uid, uid, uid, only ? Math.max(noticed, this.called(uid)) : noticed, Date.now() - 3 * 86400_000, ...(only ? [] : [this.called(uid)])).toArray().reverse() as Msg[];
    for (const m of missed) this.notifyMsg(uid, m);
    if (!only) this.social.missedTags(uid);
    const call = [...this.calls.values()].find(x => x.to === uid && !x.live);
    if (call) this.notify(uid, 'calls', 'call', 'call', this.getUser(call.from)?.name ?? '', { bn: 'কল দিচ্ছে, ধরতে চাপো', en: 'Calling you. Tap to answer' });
  }

  // ---------- Tables ----------
  roomOf(uid: string) { return [...this.rooms.values()].find(r => r.seats.some(s => s.uid === uid)) ?? null; }
  watching(uid: string) { return [...this.rooms.values()].find(r => r.watchers.includes(uid)) ?? null; }
  /** A table by its code or by its id. Only the code lets anybody sit down. */
  table(key: string) { return this.rooms.get(key) ?? [...this.rooms.values()].find(r => r.id === key) ?? null; }
  /** Who may hand out the code: the players and the owner of the app. */
  maySit(r: Room, uid: string) { return r.seats.some(s => s.uid === uid) || this.isAdmin(uid); }
  codeFor(r: Room, uid: string) { return this.maySit(r, uid) ? r.code : r.id; }
  /** The host calls somebody back whom he had removed. */
  private welcome(r: Room, by: string, uid: string) { if (r.host === by && r.out.includes(uid)) { r.out = r.out.filter(x => x !== uid); this.keep(`r:${r.code}`, r); } }
  /** Tables this person may see: open ones, those with a friend at them, and everything for the owner of the app. */
  roomList(uid: string): RoomInfo[] {
    const pals = new Set(this.social.friends(uid)), boss = this.isAdmin(uid);
    return [...this.rooms.values()].filter(r => boss || r.opts.open || this.inside(r).some(u => u === uid || pals.has(u))).map(r => ({ id: r.id, code: boss ? r.code : this.codeFor(r, uid), game: r.game, status: r.status, host: r.host, uids: r.seats.map(s => s.uid), max: GAMES[r.game].max, watchers: r.watchers.length, round: (r.state?.round ?? 0) + 1, rounds: r.opts.rounds, canWatch: r.opts.watch, open: r.opts.open }));
  }
  showRooms() { for (const u of this.awake()) { const rooms = this.roomList(u); this.to(u, { t: 'rooms', rooms, users: this.social.users(rooms.flatMap(r => [r.host, ...r.uids]).filter(x => !!x) as string[]) }); } }
  open(uid: string, game: GameId, opts: Partial<Opts>) {
    if (!Object.hasOwn(GAMES, String(game))) return;
    this.leaveRoom(uid);
    let code: string;
    do code = String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)); while (this.rooms.has(code));
    const t = newTable(code, game, opts, uid, this.getUser(uid)!.name, id(8));
    this.rooms.set(code, t); this.changed(t);
  }
  join(uid: string, code: string, err: (code: string) => void) {
    if (this.blocked(`code:${uid}`, 20)) return err('too_many');
    const t = this.rooms.get(code), g = t && GAMES[t.game], room = this.roomOf(uid);
    if (!t || !g) { if (this.table(code)) return err('need_code'); this.fail(`code:${uid}`); return err('no_table'); }
    if (t === room) return this.showRoom(t);
    if (t.out.includes(uid)) return err('shut_out');
    const free = t.hold ? t.hold.seat : t.seats.findIndex(s => s.uid === null), full = t.status === 'playing' || t.seats.length >= g.max;
    if (full && free < 0) return err(t.status === 'playing' ? 'no_seat' : 'table_full');
    this.leaveRoom(uid);
    const me = { uid, name: this.getUser(uid)!.name, tutor: false, away: false };
    if (full) t.seats[free] = me; else t.seats.push(me); // take over the cards and the score of that seat, or a new chair
    if (t.hold) { t.hold = null; schedule(t, Date.now()); }
    delete t.emptySince;
    this.changed(t); this.pushUser(uid);
  }
  /** The host lets somebody who watches take a seat. Whoever sat there stays as a watcher, the cards and the score stay with the seat. */
  swap(t: Room, uid: string, i: number) {
    const was = t.seats[i]?.uid ?? null, held = t.hold?.seat === i, now = Date.now();
    this.mute(uid, t); t.watchers = t.watchers.filter(x => x !== uid); t.talk = t.talk.filter(x => x !== uid); t.asks = t.asks.filter(x => x !== uid); t.wants = t.wants.filter(w => w.uid !== uid).map(w => (w.seat === i ? { ...w, seat: -1 } : w));
    t.seats[i] = { uid, name: this.getUser(uid)!.name, tutor: false, away: !this.online(uid) };
    if (held) t.hold = null;
    if (was) { this.mute(was, t); if (t.opts.watch) t.watchers.push(was); else this.to(was, { t: 'room', room: null, now }); this.to(was, { t: 'err', code: 'swapped', name: t.seats[i].name }); }
    if (t.state && (held || (!t.hold && actor(t.state) === i))) schedule(t, now);
    this.changed(t); this.pushUser(uid); if (was) this.pushUser(was);
  }
  roomView(r: Room, uid: string): RoomView {
    const { state: _hidden, emptySince: _e, out: _o, ...rest } = r, mySeat = r.seats.findIndex(s => s.uid === uid);
    return { ...rest, code: this.codeFor(r, uid), mySeat, view: viewFor(r, mySeat), hands: mySeat < 0 ? openHands(r) : null };
  }
  inside(r: Room) { return [...r.seats.flatMap(s => s.uid ?? []), ...r.watchers]; }
  inRoom(r: Room, m: ToClient) { for (const u of this.inside(r)) this.to(u, m); }
  showRoom(r: Room) { const users = this.social.users(this.inside(r)); for (const u of this.inside(r)) this.to(u, { t: 'room', room: this.roomView(r, u), now: Date.now(), users }); }
  changed(r: Room, list = true) {
    this.keep(`r:${r.code}`, r); this.showRoom(r);
    if (list) this.showRooms();
    this.ctx.waitUntil(this.wake());
  }
  /** Takes somebody out of the table's voice chat. */
  mute(uid: string, r: Room) {
    const ch = `room:${r.id}`; let was = false;
    for (const [ws, c] of this.conns()) if (c.uid === uid && c.voice?.ch === ch) { this.save(ws, { ...c, voice: null }); this.send(ws, { t: 'voice', ch, members: [] }); was = true; }
    if (was) this.showVoice(ch);
  }
  async muteFight(uid: string) { const chs = new Set<string>(); for (const [ws, c] of this.conns()) if (c.uid === uid && c.voice?.ch.startsWith('dz:')) { chs.add(c.voice.ch); this.save(ws, { ...c, voice: null }); this.send(ws, { t: 'voice', ch: c.voice.ch, members: [] }); } for (const ch of chs) this.showVoice(ch); }
  unwatch(r: Room, uid: string) {
    r.watchers = r.watchers.filter(x => x !== uid); r.talk = r.talk.filter(x => x !== uid); r.asks = r.asks.filter(x => x !== uid); r.wants = r.wants.filter(w => w.uid !== uid);
    this.mute(uid, r); this.to(uid, { t: 'room', room: null, now: Date.now() });
  }
  leaveRoom(uid: string) {
    const w = this.watching(uid);
    if (w) { this.unwatch(w, uid); this.changed(w); }
    const r = this.roomOf(uid);
    if (!r) return;
    const i = r.seats.findIndex(s => s.uid === uid);
    // The match waits a while for somebody new. The bot only takes the cards if nobody comes.
    if (r.status === 'playing') { const name = r.seats[i].name; r.seats[i] = botSeat(r); if (r.seats.some(s => s.uid)) { r.hold = { seat: i, name }; schedule(r, Date.now()); } } else { r.seats.splice(i, 1); for (const w of r.wants) w.seat = -1; }
    this.mute(uid, r);
    this.to(uid, { t: 'room', room: null, now: Date.now() });
    const heir = r.seats.find(s => s.uid);
    if (!heir) this.closeRoom(r); else { if (r.host === uid) r.host = heir.uid!; this.changed(r); }
    this.pushUser(uid);
  }
  closeRoom(r: Room) {
    this.rooms.delete(r.code); this.keep(`r:${r.code}`, null);
    for (const u of this.inside(r)) { this.mute(u, r); this.to(u, { t: 'room', room: null, now: Date.now() }); this.pushUser(u); }
    this.showRooms();
  }
  record(r: Room) {
    const { rows, winners } = r.result!, humans = rows.filter(x => x.uid);
    if (humans.length < 2) return; // practice against bots does not count
    for (const x of humans) this.sql.exec('INSERT INTO stats VALUES(?,?,1,?,?,?) ON CONFLICT(uid, game) DO UPDATE SET played=played+1, won=won+excluded.won, points=points+excluded.points, best=MAX(best, excluded.best)', x.uid!, r.game, x.score === rows[0].score ? 1 : 0, x.score, x.score);
    const at = r.result!.id, mid = this.sql.exec<{ id: number }>('INSERT INTO matches(game, at, winners, rows) VALUES(?,?,?,?) RETURNING id', r.game, at, winners, JSON.stringify(rows)).one().id;
    for (const u of new Set(humans.map(x => x.uid!))) this.sql.exec('INSERT OR IGNORE INTO played VALUES(?,?)', u, mid);
    for (const u of new Set(humans.map(x => x.uid!))) this.to(u, { t: 'match', match: { id: mid, game: r.game, at, winners, rows }, stats: this.stats(u) });
  }

  // ---------- Calls and voice ----------
  canSpeak(uid: string, ch: string) {
    if (ch.startsWith('dz:')) return this.fights.maySpeak(uid, ch);
    if (ch.startsWith('room:')) { const r = this.table(ch.slice(5)); return !!r && (r.seats.some(s => s.uid === uid) || r.talk.includes(uid)); }
    const c = this.calls.get(ch.slice(5));
    return ch.startsWith('call:') && !!c?.live && (c.from === uid || c.to === uid);
  }
  members(ch: string): VoiceMember[] { return this.conns().filter(([, c]) => c.uid && c.voice?.ch === ch).map(([, c]) => ({ sid: c.sid, uid: c.uid!, mic: c.voice!.mic, cam: c.voice!.cam })); }
  showVoice(ch: string) {
    const m: ToClient = { t: 'voice', ch, members: this.members(ch) };
    if (ch.startsWith('dz:')) { for (const u of this.fights.listeners(ch)) this.to(u, m); }
    else if (ch.startsWith('room:')) { const r = this.table(ch.slice(5)); if (r) this.inRoom(r, m); }
    else { const c = this.calls.get(ch.slice(5)); if (c) { this.to(c.from, m); this.to(c.to, m); } }
  }
  /** Voice for two phones that cannot reach each other directly: [count][8-char ids...][sound]. */
  relay(c: Conn, raw: ArrayBuffer) {
    const b = new Uint8Array(raw), n = b[0];
    if (!c.uid || !c.voice?.mic || !n || n > 20 || b.length > 6000 || b.length < 1 + n * 8) return;
    const out = new Uint8Array(8 + b.length - 1 - n * 8), text = new TextDecoder();
    out.set(new TextEncoder().encode(c.sid)); out.set(b.subarray(1 + n * 8), 8);
    const want = new Set(Array.from({ length: n }, (_, i) => text.decode(b.subarray(1 + i * 8, 9 + i * 8))));
    for (const [ws, x] of this.conns()) if (want.has(x.sid) && x.voice?.ch === c.voice.ch) try { ws.send(out); } catch { /* closing */ }
  }
  async voiceLeft(ch: string) {
    this.showVoice(ch);
    // A dropped connection gets a few seconds to come back before the call ends
    const c = ch.startsWith('call:') ? this.calls.get(ch.slice(5)) : null;
    if (c?.live) await this.wake(Date.now() + 12_000);
  }
  async endCall(c: Call) {
    this.calls.delete(c.id); this.keep(`c:${c.id}`, null);
    this.phone(c.to, { t: 'unnotice', tag: 'call' });
    this.to(c.from, { t: 'call', call: null, ended: c.id }); this.to(c.to, { t: 'call', call: null, ended: c.id });
    for (const [ws, x] of this.conns()) if (x.voice?.ch === `call:${c.id}`) this.save(ws, { ...x, voice: null });
    await this.post(dmId(c.from, c.to), c.from, c.live ? String(Math.round((Date.now() - c.at) / 1000)) : '', c.live ? 'call' : 'missed');
  }

  // ---------- Clock ----------
  keep(k: string, v: unknown) { v ? this.sql.exec('INSERT OR REPLACE INTO live VALUES(?,?)', k, JSON.stringify(v)) : this.sql.exec('DELETE FROM live WHERE k=?', k); }
  async wake(at = Infinity) {
    const now = Date.now();
    for (const r of this.rooms.values()) at = Math.min(at, r.due || Infinity, r.emptySince ? r.emptySince + IDLE_ROOM_MS : Infinity);
    for (const c of this.calls.values()) at = Math.min(at, c.live ? now + 15_000 : c.at + RING_MS);
    // With only background connections open there is little to watch, so the server mostly sleeps
    const conns = this.conns();
    if (conns.some(([, c]) => !c.bg) || this.rooms.size || this.fights.rooms.size) at = Math.min(at, now + 60_000); else if (conns.length) at = Math.min(at, now + 20 * 60_000);
    if (at < Infinity) { const cur = await this.ctx.storage.getAlarm(); if (cur === null || cur > at || cur < now) await this.ctx.storage.setAlarm(Math.max(at, now + 1)); }
  }
  async alarm() {
    const now = Date.now();
    // Phones that vanished without saying goodbye
    for (const w of this.ctx.getWebSockets()) {
      const c = w.deserializeAttachment() as Conn, heard = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? c.since;
      if (now - Math.max(heard, c.since) > (c.bg ? STALE_BG_MS : STALE_MS)) await this.dropped(w);
    }
    for (const r of [...this.rooms.values()]) {
      for (const w of [...r.watchers]) if (!this.here(w)) { this.unwatch(r, w); this.changed(r); }
      if (r.seats.some(s => s.uid && this.here(s.uid))) delete r.emptySince; else r.emptySince ??= now;
      if (r.emptySince && now - r.emptySince >= IDLE_ROOM_MS) { this.closeRoom(r); continue; }
      if (r.status === 'playing' && r.due <= now) {
        try {
          const { over } = runDue(r, secureRng, now, u => this.online(u));
          if (over) { this.record(r); for (const s of r.seats) if (s.uid) this.pushUser(s.uid); }
          this.changed(r, over || (!!r.state && isDeal(r.state)));
        } catch (e) { console.error('table broke', r.code, e); this.closeRoom(r); }
      }
    }
    await this.fights.tidy(now);
    for (const c of [...this.calls.values()]) {
      if (!c.live && now - c.at >= RING_MS) await this.endCall(c);
      else if (c.live && now - c.at > 12_000 && this.members(`call:${c.id}`).length < 2) await this.endCall(c);
    }
    await this.wake();
  }
}
