import { DurableObject } from 'cloudflare:workers';
import { bn, secureRng, type Lang2 } from '../../shared/cards';
import { GAMES, applyAction, botSeat, cleanOpts, newTable, openHands, runDue, startGame, viewFor, type GameId, type Said, type Table } from '../../shared/table';
import { ACCOUNT, GROUP, REACTIONS, dmId, type Account, type Call, type Match, type Msg, type RoomInfo, type RoomView, type Stat, type ToClient, type ToPhone, type ToServer, type User, type VoiceMember } from '../../shared/protocol';

interface Env { HUB: DurableObjectNamespace<Hub>; ASSETS: Fetcher; GROUP_CODE?: string; TURN_KEY_ID?: string; TURN_KEY_TOKEN?: string }
const APP_URL = 'https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Tash-Adda.apk';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400' };
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: CORS });
const no = (error: string, status = 400) => json({ error }, status);

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (pathname === '/app') return Response.redirect(APP_URL, 302);
    if (pathname.startsWith('/api/') || pathname === '/ws') return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

/** bg = the phone's background connection: it only receives notifications and never counts as being online. */
interface Conn { sid: string; uid: string | null; active: boolean; bg: boolean; voice: { ch: string; mic: boolean; cam: boolean } | null; since: number }
type Room = Table & { emptySince?: number };
const MAX_MSG = 1000, RING_MS = 45_000, STALE_MS = 80_000, STALE_BG_MS = 40 * 60_000, IDLE_ROOM_MS = 15 * 60_000;
const id = (n: number) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => a[b % 32]).join(''); };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashPin(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, k, 256));
}
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u200b\u200e\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanCode = (s: unknown) => clean(s, 40).toLowerCase();
const account = (raw: unknown): Account => {
  let o: any = {}; try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { /* defaults */ }
  return { lang: o?.lang === 'en' ? 'en' : 'bn', msgs: o?.msgs !== false, calls: o?.calls !== false, games: o?.games !== false, showOnline: o?.showOnline !== false };
};

/** One object holds the whole group: people, chats, tables, calls. Plenty for a circle of friends. */
export class Hub extends DurableObject<Env> {
  sql = this.ctx.storage.sql;
  rooms = new Map<string, Room>();
  calls = new Map<string, Call>();
  budget = new Map<string, { n: number; at: number }>();
  ice: { list: unknown[]; until: number } = { list: [], until: 0 };
  code: string | null = null;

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
      CREATE TABLE IF NOT EXISTS live(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INT, until INT);`);
    for (const r of this.sql.exec<{ k: string; v: string }>('SELECT k, v FROM live')) {
      if (r.k === 'code') this.code = JSON.parse(r.v);
      else if (r.k.startsWith('r:')) this.rooms.set(r.k.slice(2), JSON.parse(r.v));
      else this.calls.set(r.k.slice(2), JSON.parse(r.v));
    }
    this.code ??= env.GROUP_CODE ? cleanCode(env.GROUP_CODE) : null;
  }

  // ---------- HTTP: sign up, sign in, pictures ----------
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/ws') {
      if (req.headers.get('upgrade') !== 'websocket') return no('websocket_only', 426);
      const [a, b] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(b);
      b.serializeAttachment({ sid: id(8), uid: null, active: false, bg: false, voice: null, since: Date.now() } satisfies Conn);
      await this.wake();
      return new Response(null, { status: 101, webSocket: a });
    }
    // fresh = nobody has joined yet, so the first person chooses the group code
    if (p === '/api/health') return json({ ok: true, app: 'tash-adda', fresh: this.code === null, relay: !!this.env.TURN_KEY_ID });
    if (p.startsWith('/api/avatar/')) {
      const row = this.sql.exec<{ data: ArrayBuffer }>('SELECT data FROM avatars WHERE uid=?', p.slice(12)).toArray()[0];
      return row ? new Response(row.data, { headers: { ...CORS, 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' } }) : no('none', 404);
    }
    if (req.method !== 'POST') return no('not_found', 404);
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
    if (p === '/api/logout') { this.sql.exec('DELETE FROM sessions WHERE hash=?', await sha(token)); return json({ ok: true }); }
    if (p === '/api/delete') { await this.removeUser(uid); return json({ ok: true }); }
    return no('not_found', 404);
  }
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
      if (this.code === null ? code.length < 4 : (await sha(code)) !== (await sha(this.code))) { if (this.code !== null) this.fail(ip); return no(this.code === null ? 'code_short' : 'code_wrong', 403); }
      const salt = id(16), h = await hashPin(pin, salt);
      if (this.sql.exec('SELECT 1 FROM users WHERE nkey=?', key).toArray().length) return no('name_taken', 409);
      uid = id(12);
      const first = this.sql.exec('SELECT 1 FROM users LIMIT 1').toArray().length === 0;
      if (this.code === null) { this.code = code; this.keep('code', code); }
      this.sql.exec('INSERT INTO users(id,name,nkey,pin,salt,color,last,admin,joined,account) VALUES(?,?,?,?,?,?,?,?,?,?)', uid, name, key, h, salt, Math.floor(Math.random() * 8), Date.now(), first ? 1 : 0, Date.now(), JSON.stringify(account({ ...ACCOUNT, lang: b.lang })));
      this.pushUser(uid);
    } else {
      const u = this.sql.exec<{ id: string; pin: string; salt: string }>('SELECT id, pin, salt FROM users WHERE nkey=?', key).toArray()[0];
      if (!u || (await hashPin(pin, u.salt)) !== u.pin) { this.fail(ip); this.fail(`n:${key}`); return no('login_wrong', 403); }
      this.sql.exec('DELETE FROM fails WHERE k=?', `n:${key}`);
      uid = u.id;
    }
    const token = id(40);
    this.sql.exec('INSERT INTO sessions VALUES(?,?)', await sha(token), uid);
    return json({ token, uid });
  }
  async removeUser(uid: string) {
    this.leaveRoom(uid);
    for (const c of [...this.calls.values()]) if (c.from === uid || c.to === uid) await this.endCall(c);
    this.sql.exec('DELETE FROM msgs WHERE sender=? OR conv LIKE ? OR conv LIKE ?', uid, `${uid}:%`, `%:${uid}`);
    for (const q of ['users WHERE id', 'avatars WHERE uid', 'sessions WHERE uid', 'reads WHERE uid', 'stats WHERE uid']) this.sql.exec(`DELETE FROM ${q}=?`, uid);
    for (const [ws, c] of this.conns()) if (c.uid === uid) { this.send(ws, { t: 'logout' }); this.save(ws, { ...c, uid: null, voice: null }); ws.close(4001, 'removed'); }
    this.all({ t: 'gone', uid });
  }

  // ---------- Connections ----------
  conns(): [WebSocket, Conn][] { return this.ctx.getWebSockets().filter(w => w.readyState === WebSocket.OPEN).map(w => [w, w.deserializeAttachment() as Conn]); }
  save(ws: WebSocket, c: Conn) { ws.serializeAttachment(c); }
  send(ws: WebSocket, m: ToClient | ToPhone) { try { ws.send(JSON.stringify(m)); } catch { /* closing */ } }
  to(uid: string, m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid === uid && !c.bg) this.send(ws, m); }
  all(m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid && !c.bg) this.send(ws, m); }
  online(uid: string) { return this.conns().some(([, c]) => c.uid === uid && c.active); }
  here(uid: string) { return this.conns().some(([, c]) => c.uid === uid && !c.bg); }

  user(r: any): User {
    const room = this.roomOf(r.id), show = account(r.account).showOnline;
    return { id: r.id, name: r.name, bio: r.bio, color: r.color, avatar: r.avatar, joined: r.joined, admin: !!r.admin, online: show && this.online(r.id), lastSeen: show ? r.last : 0, playing: show && room?.status === 'playing' ? room.game : null };
  }
  users() { return this.sql.exec('SELECT * FROM users').toArray().map(r => this.user(r)); }
  getUser(uid: string) { const r = this.sql.exec('SELECT * FROM users WHERE id=?', String(uid)).toArray()[0]; return r ? this.user(r) : null; }
  accountOf(uid: string) { return account(this.sql.exec<{ account: string }>('SELECT account FROM users WHERE id=?', uid).toArray()[0]?.account); }
  pushUser(uid: string) { const user = this.getUser(uid); if (user) this.all({ t: 'user', user }); }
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
      this.save(ws, { ...c, uid, active: !!m.active && !m.bg, bg: !!m.bg });
      return m.bg ? this.catchUp(ws, uid) : this.hello(ws, uid, c.sid);
    }
    if (!c.uid) return ws.close(4001, 'sign in first');
    if (c.bg) return;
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
    const mine = this.sql.exec<{ conv: string }>('SELECT DISTINCT conv FROM msgs WHERE conv=? OR conv LIKE ? OR conv LIKE ?', GROUP, `${uid}:%`, `%:${uid}`).toArray();
    const reads = this.sql.exec<any>('SELECT conv, uid, id FROM reads WHERE conv=? OR conv LIKE ? OR conv LIKE ?', GROUP, `${uid}:%`, `%:${uid}`).toArray(), me = this.getUser(uid)!;
    this.send(ws, {
      t: 'hello', me: uid, sid, now: Date.now(), users: this.users(), msgs: mine.flatMap(({ conv }) => this.history(conv, Number.MAX_SAFE_INTEGER)), reads,
      stats: this.stats(), matches: this.matches(), rooms: this.roomList(), calls: [...this.calls.values()].filter(x => x.from === uid || x.to === uid).map(x => x.id),
      ice: await this.iceServers(), account: this.accountOf(uid), code: me.admin ? this.code : null,
    });
    const room = this.roomOf(uid) ?? this.watching(uid);
    if (room) { delete room.emptySince; this.send(ws, { t: 'room', room: this.roomView(room, uid), now: Date.now() }); }
    const call = [...this.calls.values()].find(x => x.to === uid && !x.live);
    if (call) this.send(ws, { t: 'call', call });
    this.touch(uid);
  }
  history(conv: string, before: number): Msg[] {
    return this.sql.exec<any>('SELECT id, conv, sender AS "from", text, kind, at FROM msgs WHERE conv=? AND id<? ORDER BY id DESC LIMIT 40', conv, before).toArray().reverse();
  }
  stats() { return this.sql.exec<any>('SELECT uid, game, played, won, points, best FROM stats').toArray() as Stat[]; }
  matches(): Match[] { return this.sql.exec<any>('SELECT * FROM matches ORDER BY id DESC LIMIT 120').toArray().map(r => ({ ...r, rows: JSON.parse(r.rows) })); }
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
    switch (m.t) {
      case 'active':
        if (c.active !== !!m.on) { this.save(ws, { ...c, active: !!m.on }); this.touch(uid); }
        return;
      case 'msg': {
        const text = String(m.text ?? '').trim().slice(0, MAX_MSG);
        if (text && this.canUse(uid, m.conv)) await this.post(m.conv, uid, text, 'text', String(m.cid).slice(0, 40));
        return;
      }
      case 'history': {
        if (!this.canUse(uid, m.conv)) return;
        const msgs = this.history(m.conv, Number(m.before) || 0);
        return this.send(ws, { t: 'history', conv: m.conv, msgs, end: msgs.length < 40 });
      }
      case 'read': {
        if (!this.canUse(uid, m.conv) || !Number.isInteger(m.id)) return;
        this.sql.exec('INSERT INTO reads VALUES(?,?,?) ON CONFLICT(conv, uid) DO UPDATE SET id=MAX(id, excluded.id)', m.conv, uid, m.id);
        this.phone(uid, { t: 'unnotice', tag: `chat:${m.conv}` });
        return this.conv(m.conv, { t: 'read', conv: m.conv, uid, id: m.id });
      }
      case 'typing': if (this.canUse(uid, m.conv)) this.conv(m.conv, { t: 'typing', conv: m.conv, uid }, uid); return;
      case 'profile': {
        const name = clean(m.name, 24), key = name.toLowerCase();
        if (name.length < 2) return err('name_short');
        if (this.sql.exec('SELECT 1 FROM users WHERE nkey=? AND id<>?', key, uid).toArray().length) return err('name_taken');
        this.sql.exec('UPDATE users SET name=?, nkey=?, bio=?, color=? WHERE id=?', name, key, clean(m.bio, 80), Math.abs(Number(m.color) | 0) % 8, uid);
        if (room) { room.seats[seat].name = name; this.changed(room, false); }
        return this.pushUser(uid);
      }
      case 'account': this.sql.exec('UPDATE users SET account=? WHERE id=?', JSON.stringify(account(m.account)), uid); return this.pushUser(uid);
      case 'removeUser': if (this.getUser(uid)?.admin && m.uid !== uid && this.getUser(m.uid)) await this.removeUser(m.uid); return;
      case 'groupCode': {
        const code = cleanCode(m.code);
        if (!this.getUser(uid)?.admin) return;
        if (code.length < 4) return err('code_short');
        this.code = code; this.keep('code', code);
        return this.to(uid, { t: 'code', code });
      }

      // ----- tables -----
      case 'create': {
        if (!Object.hasOwn(GAMES, String(m.game))) return;
        this.leaveRoom(uid);
        let code: string;
        do code = String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)); while (this.rooms.has(code));
        const t = newTable(code, m.game, m.opts, uid, this.getUser(uid)!.name);
        this.rooms.set(code, t);
        return this.changed(t);
      }
      case 'opts': {
        if (room?.host !== uid) return;
        const o = cleanOpts(room.game, { ...room.opts, ...m.opts });
        // During a match only "who may watch" can change, or a host could peek through a friend
        room.opts = room.status === 'lobby' ? o : { ...room.opts, watch: o.watch };
        if (!room.opts.watch) for (const w of [...room.watchers]) this.unwatch(room, w);
        return this.changed(room);
      }
      case 'join': {
        const t = this.rooms.get(String(m.code)), g = t && GAMES[t.game];
        if (!t || !g) return err('no_table');
        if (t === room) return this.showRoom(t);
        const free = t.seats.findIndex(s => s.uid === null), full = t.status === 'playing' || t.seats.length >= g.max;
        if (full && free < 0) return err(t.status === 'playing' ? 'no_seat' : 'table_full');
        this.leaveRoom(uid);
        const me = { uid, name: this.getUser(uid)!.name, tutor: false, away: false };
        if (full) t.seats[free] = me; else t.seats.push(me); // take over a bot's hand, or a new chair
        delete t.emptySince;
        this.changed(t); return this.pushUser(uid);
      }
      case 'watch': {
        const t = this.rooms.get(String(m.code));
        if (!t) return err('no_table');
        if (t === room) return this.showRoom(t);
        if (!t.opts.watch) return err('no_watch');
        this.leaveRoom(uid);
        if (!t.watchers.includes(uid)) t.watchers.push(uid);
        return this.changed(t);
      }
      case 'leave': return this.leaveRoom(uid);
      case 'bot': if (room?.host === uid && room.status === 'lobby' && room.seats.length < GAMES[room.game].max) { room.seats.push(botSeat(room)); this.changed(room); } return;
      case 'kick': {
        const s = room?.seats[m.seat];
        if (!room || !s || room.host !== uid || room.status !== 'lobby' || s.uid === uid) return;
        if (s.uid) this.leaveRoom(s.uid); else { room.seats.splice(m.seat, 1); this.changed(room); }
        return;
      }
      case 'start':
        if (room?.host !== uid || room.status !== 'lobby') return;
        startGame(room, secureRng, now); this.changed(room);
        for (const s of room.seats) if (s.uid) this.pushUser(s.uid);
        return;
      case 'act':
        if (!room || seat < 0 || !applyAction(room, seat, m.a, now)) return;
        room.seats[seat].away = false;
        return this.changed(room, false);
      case 'tutor': if (room) { room.seats[seat].tutor = !!m.on; this.changed(room, false); } return;
      case 'react': if (at && REACTIONS.includes(m.e)) this.inRoom(at, { t: 'react', seat, uid, e: m.e }); return;
      case 'say': {
        const text = clean(m.text, 200);
        if (!at || !text) return;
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
      case 'invite':
        if (at && this.getUser(m.uid) && m.uid !== uid) await this.post(dmId(uid, m.uid), uid, at.code, 'invite');
        return;

      // ----- calls -----
      case 'call': {
        const other = this.getUser(m.to);
        if (!other || m.to === uid) return;
        const busy = (u: string) => [...this.calls.values()].some(x => x.from === u || x.to === u);
        if (busy(uid)) return;
        if (busy(m.to)) return err('busy', other.name);
        const call: Call = { id: id(10), from: uid, to: m.to, video: !!m.video, live: false, at: now };
        this.calls.set(call.id, call); this.keep(`c:${call.id}`, call);
        this.to(uid, { t: 'call', call }); this.to(m.to, { t: 'call', call });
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
        const ch = typeof m.ch === 'string' && this.canSpeak(uid, m.ch) ? m.ch : null;
        this.save(ws, { ...c, voice: ch ? { ch, mic: !!m.mic, cam: !!m.cam } : null });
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
  canUse(uid: string, conv: string) { return conv === GROUP || (typeof conv === 'string' && conv.split(':').length === 2 && conv.split(':').includes(uid) && conv.split(':').every(x => !!this.getUser(x))); }
  conv(conv: string, m: ToClient, except?: string) { if (conv === GROUP) { for (const [ws, c] of this.conns()) if (c.uid && !c.bg && c.uid !== except) this.send(ws, m); } else for (const u of conv.split(':')) if (u !== except) this.to(u, m); }
  async post(conv: string, from: string, text: string, kind: Msg['kind'], cid?: string) {
    const at = Date.now();
    const mid = this.sql.exec<{ id: number }>('INSERT INTO msgs(conv, sender, text, kind, at) VALUES(?,?,?,?,?) RETURNING id', conv, from, text, kind, at).one().id;
    this.sql.exec('INSERT INTO reads VALUES(?,?,?) ON CONFLICT(conv, uid) DO UPDATE SET id=excluded.id', conv, from, mid);
    const msg: Msg = { id: mid, conv, from, text, kind, at, cid };
    this.conv(conv, { t: 'msg', msg });
    const people = conv === GROUP ? this.sql.exec<{ id: string }>('SELECT id FROM users').toArray().map(u => u.id) : conv.split(':');
    for (const u of people) if (u !== from && !this.online(u)) this.notifyMsg(u, msg);
  }

  // ---------- Notifications: to the phone's background connection ----------
  phone(uid: string, m: ToPhone) { let sent = false; for (const [ws, c] of this.conns()) if (c.uid === uid && c.bg) { this.send(ws, m); sent = true; } return sent; }
  notify(uid: string, channel: 'messages' | 'calls' | 'games', tag: string, open: string, title: string, body: Lang2) {
    const a = this.accountOf(uid);
    if (channel === 'messages' ? !a.msgs : channel === 'calls' ? !a.calls : !a.games) return true; // switched off on purpose
    return this.phone(uid, { t: 'notice', channel, tag, open, title, body: body[a.lang] });
  }
  notifyMsg(uid: string, m: Msg) {
    if (m.kind === 'call') return;
    const name = this.getUser(m.from)?.name ?? '', group = m.conv === GROUP, lang = this.accountOf(uid).lang;
    const body: Lang2 = m.kind === 'invite' ? { bn: `খেলতে ডাকছে, টেবিল ${bn(m.text)}`, en: `Invites you to table ${m.text}` } : m.kind === 'missed' ? { bn: 'তোমাকে কল দিয়েছিল', en: 'Missed call' } : { bn: m.text.slice(0, 180), en: m.text.slice(0, 180) };
    const ok = this.notify(uid, m.kind === 'invite' ? 'games' : 'messages', `chat:${m.conv}`, m.kind === 'invite' ? `join:${m.text}` : `chat:${m.conv}`, group ? `${name} (${lang === 'bn' ? 'সবার আড্ডা' : 'Everyone'})` : name, body);
    if (ok) this.sql.exec('UPDATE users SET noticed=MAX(noticed, ?) WHERE id=?', m.id, uid);
  }
  /** The phone was unreachable for a while: tell it what it missed. */
  catchUp(ws: WebSocket, uid: string) {
    this.send(ws, { t: 'ready' });
    if (this.online(uid)) return;
    const noticed = this.sql.exec<{ noticed: number }>('SELECT noticed FROM users WHERE id=?', uid).one().noticed;
    const missed = this.sql.exec<any>(`SELECT m.id, m.conv, m.sender AS "from", m.text, m.kind, m.at FROM msgs m LEFT JOIN reads r ON r.conv=m.conv AND r.uid=? WHERE (m.conv=? OR m.conv LIKE ? OR m.conv LIKE ?) AND m.sender<>? AND m.id>? AND m.id>COALESCE(r.id,0) AND m.at>? ORDER BY m.id DESC LIMIT 5`,
      uid, GROUP, `${uid}:%`, `%:${uid}`, uid, noticed, Date.now() - 3 * 86400_000).toArray().reverse() as Msg[];
    for (const m of missed) this.notifyMsg(uid, m);
    const call = [...this.calls.values()].find(x => x.to === uid && !x.live);
    if (call) this.notify(uid, 'calls', 'call', 'call', this.getUser(call.from)?.name ?? '', { bn: 'কল দিচ্ছে, ধরতে চাপো', en: 'Calling you. Tap to answer' });
  }

  // ---------- Tables ----------
  roomOf(uid: string) { return [...this.rooms.values()].find(r => r.seats.some(s => s.uid === uid)) ?? null; }
  watching(uid: string) { return [...this.rooms.values()].find(r => r.watchers.includes(uid)) ?? null; }
  roomList(): RoomInfo[] {
    return [...this.rooms.values()].map(r => ({ code: r.code, game: r.game, status: r.status, host: r.host, uids: r.seats.map(s => s.uid), max: GAMES[r.game].max, watchers: r.watchers.length, round: (r.state?.round ?? 0) + 1, rounds: r.opts.rounds, canWatch: r.opts.watch }));
  }
  roomView(r: Room, uid: string): RoomView {
    const { state: _hidden, emptySince: _e, ...rest } = r, mySeat = r.seats.findIndex(s => s.uid === uid);
    return { ...rest, mySeat, view: viewFor(r, mySeat), hands: mySeat < 0 ? openHands(r) : null };
  }
  inside(r: Room) { return [...r.seats.flatMap(s => s.uid ?? []), ...r.watchers]; }
  inRoom(r: Room, m: ToClient) { for (const u of this.inside(r)) this.to(u, m); }
  showRoom(r: Room) { for (const u of this.inside(r)) this.to(u, { t: 'room', room: this.roomView(r, u), now: Date.now() }); }
  changed(r: Room, list = true) {
    this.keep(`r:${r.code}`, r); this.showRoom(r);
    if (list) this.all({ t: 'rooms', rooms: this.roomList() });
    this.ctx.waitUntil(this.wake());
  }
  /** Takes somebody out of the table's voice chat. */
  mute(uid: string, r: Room) {
    const ch = `room:${r.code}`; let was = false;
    for (const [ws, c] of this.conns()) if (c.uid === uid && c.voice?.ch === ch) { this.save(ws, { ...c, voice: null }); this.send(ws, { t: 'voice', ch, members: [] }); was = true; }
    if (was) this.showVoice(ch);
  }
  unwatch(r: Room, uid: string) {
    r.watchers = r.watchers.filter(x => x !== uid); r.talk = r.talk.filter(x => x !== uid); r.asks = r.asks.filter(x => x !== uid);
    this.mute(uid, r); this.to(uid, { t: 'room', room: null, now: Date.now() });
  }
  leaveRoom(uid: string) {
    const w = this.watching(uid);
    if (w) { this.unwatch(w, uid); this.changed(w); }
    const r = this.roomOf(uid);
    if (!r) return;
    const i = r.seats.findIndex(s => s.uid === uid);
    if (r.status === 'playing') { r.seats[i] = botSeat(r); r.due = Math.min(r.due, r.state!.phase === 'deal' ? r.due : Date.now() + 1500); } else r.seats.splice(i, 1);
    this.mute(uid, r);
    this.to(uid, { t: 'room', room: null, now: Date.now() });
    const heir = r.seats.find(s => s.uid);
    if (!heir) this.closeRoom(r); else { if (r.host === uid) r.host = heir.uid!; this.changed(r); }
    this.pushUser(uid);
  }
  closeRoom(r: Room) {
    this.rooms.delete(r.code); this.keep(`r:${r.code}`, null);
    for (const u of this.inside(r)) { this.mute(u, r); this.to(u, { t: 'room', room: null, now: Date.now() }); this.pushUser(u); }
    this.all({ t: 'rooms', rooms: this.roomList() });
  }
  record(r: Room) {
    const { rows, winners } = r.result!, humans = rows.filter(x => x.uid);
    if (humans.length < 2) return; // practice against bots does not count
    for (const x of humans) this.sql.exec('INSERT INTO stats VALUES(?,?,1,?,?,?) ON CONFLICT(uid, game) DO UPDATE SET played=played+1, won=won+excluded.won, points=points+excluded.points, best=MAX(best, excluded.best)', x.uid!, r.game, x.score === rows[0].score ? 1 : 0, x.score, x.score);
    const at = Date.now(), mid = this.sql.exec<{ id: number }>('INSERT INTO matches(game, at, winners, rows) VALUES(?,?,?,?) RETURNING id', r.game, at, winners, JSON.stringify(rows)).one().id;
    this.all({ t: 'match', match: { id: mid, game: r.game, at, winners, rows }, stats: this.stats() });
  }

  // ---------- Calls and voice ----------
  canSpeak(uid: string, ch: string) {
    if (ch.startsWith('room:')) { const r = this.rooms.get(ch.slice(5)); return !!r && (r.seats.some(s => s.uid === uid) || r.talk.includes(uid)); }
    const c = this.calls.get(ch.slice(5));
    return ch.startsWith('call:') && !!c?.live && (c.from === uid || c.to === uid);
  }
  members(ch: string): VoiceMember[] { return this.conns().filter(([, c]) => c.uid && c.voice?.ch === ch).map(([, c]) => ({ sid: c.sid, uid: c.uid!, mic: c.voice!.mic, cam: c.voice!.cam })); }
  showVoice(ch: string) {
    const m: ToClient = { t: 'voice', ch, members: this.members(ch) };
    if (ch.startsWith('room:')) { const r = this.rooms.get(ch.slice(5)); if (r) this.inRoom(r, m); }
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
    if (conns.some(([, c]) => !c.bg) || this.rooms.size) at = Math.min(at, now + 60_000); else if (conns.length) at = Math.min(at, now + 20 * 60_000);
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
          const { over } = runDue(r, secureRng, now);
          if (over) { this.record(r); for (const s of r.seats) if (s.uid) this.pushUser(s.uid); }
          this.changed(r, over || r.state?.phase === 'deal');
        } catch (e) { console.error('table broke', r.code, e); this.closeRoom(r); }
      }
    }
    for (const c of [...this.calls.values()]) {
      if (!c.live && now - c.at >= RING_MS) await this.endCall(c);
      else if (c.live && now - c.at > 12_000 && this.members(`call:${c.id}`).length < 2) await this.endCall(c);
    }
    await this.wake();
  }
}
