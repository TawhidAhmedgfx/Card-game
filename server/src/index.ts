import { DurableObject } from 'cloudflare:workers';
import { bn, secureRng } from '../../shared/cards';
import { GAMES, applyAction, botSeat, runDue, startGame, viewFor, type GameId, type Table } from '../../shared/table';
import { GROUP, REACTIONS, dmId, type Call, type Msg, type RoomInfo, type RoomView, type Stat, type ToClient, type ToServer, type User, type VoiceMember } from '../../shared/protocol';
import { sendPush, type Push } from './push';

interface Env {
  HUB: DurableObjectNamespace<Hub>; ASSETS: Fetcher;
  GROUP_CODE?: string; FIREBASE_SERVICE_ACCOUNT?: string; TURN_KEY_ID?: string; TURN_KEY_TOKEN?: string;
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400' };
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: CORS });

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (pathname.startsWith('/api/') || pathname === '/ws') return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

interface Conn { sid: string; uid: string | null; active: boolean; voice: { ch: string; mic: boolean; cam: boolean } | null; since: number }
const MAX_MSG = 1000, RING_MS = 45_000, STALE_MS = 80_000, IDLE_ROOM_MS = 15 * 60_000;
const id = (n: number) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => a[b % 32]).join(''); };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashPin(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, k, 256));
}
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** One object holds the whole group: people, chats, tables, calls. Plenty for a circle of friends. */
export class Hub extends DurableObject<Env> {
  sql = this.ctx.storage.sql;
  rooms = new Map<string, Table & { emptySince?: number }>();
  calls = new Map<string, Call>();
  budget = new Map<string, { n: number; at: number }>();
  ice: { list: unknown[]; until: number } = { list: [], until: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT, nkey TEXT UNIQUE, pin TEXT, salt TEXT, bio TEXT DEFAULT '', color INT DEFAULT 0, avatar INT DEFAULT 0, last INT DEFAULT 0, admin INT DEFAULT 0);
      CREATE TABLE IF NOT EXISTS avatars(uid TEXT PRIMARY KEY, data BLOB);
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, uid TEXT);
      CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY, uid TEXT);
      CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, conv TEXT, sender TEXT, text TEXT, kind TEXT, at INT);
      CREATE INDEX IF NOT EXISTS msgs_conv ON msgs(conv, id);
      CREATE TABLE IF NOT EXISTS reads(conv TEXT, uid TEXT, id INT, PRIMARY KEY(conv, uid));
      CREATE TABLE IF NOT EXISTS stats(uid TEXT, game TEXT, played INT, won INT, points REAL, PRIMARY KEY(uid, game));
      CREATE TABLE IF NOT EXISTS live(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INT, until INT);`);
    for (const r of this.sql.exec<{ k: string; v: string }>('SELECT k, v FROM live'))
      r.k.startsWith('r:') ? this.rooms.set(r.k.slice(2), JSON.parse(r.v)) : this.calls.set(r.k.slice(2), JSON.parse(r.v));
  }

  // ---------- HTTP: sign up, sign in, pictures ----------
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/ws') {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket only' }, 426);
      const [a, b] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(b);
      b.serializeAttachment({ sid: id(8), uid: null, active: false, voice: null, since: Date.now() } satisfies Conn);
      await this.wake();
      return new Response(null, { status: 101, webSocket: a });
    }
    if (p === '/api/health') return json({ ok: true, app: 'tash-adda', push: !!this.env.FIREBASE_SERVICE_ACCOUNT, relay: !!this.env.TURN_KEY_ID });
    if (p.startsWith('/api/avatar/')) {
      const row = this.sql.exec<{ data: ArrayBuffer }>('SELECT data FROM avatars WHERE uid=?', p.slice(12)).toArray()[0];
      return row ? new Response(row.data, { headers: { ...CORS, 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' } }) : json({ error: 'none' }, 404);
    }
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    if (p === '/api/signup' || p === '/api/login') return this.enter(req, p === '/api/signup');
    const uid = await this.session((req.headers.get('authorization') ?? '').replace('Bearer ', ''));
    if (!uid) return json({ error: 'আবার লগইন করো' }, 401);
    if (p === '/api/avatar') {
      const d = await req.arrayBuffer(), h = new Uint8Array(d);
      if (d.byteLength > 150_000 || h[0] !== 0xff || h[1] !== 0xd8) return json({ error: 'ছবিটা নেওয়া গেল না, অন্য ছবি দাও' }, 400);
      this.sql.exec('INSERT OR REPLACE INTO avatars VALUES(?,?)', uid, d);
      this.sql.exec('UPDATE users SET avatar=? WHERE id=?', Date.now(), uid);
      this.pushUser(uid);
      return json({ ok: true });
    }
    if (p === '/api/logout') {
      const { device } = await req.json<{ device?: string }>().catch(() => ({ device: undefined }));
      this.sql.exec('DELETE FROM sessions WHERE hash=?', await sha(req.headers.get('authorization')!.slice(7)));
      if (device) this.sql.exec('DELETE FROM devices WHERE token=? AND uid=?', device, uid);
      return json({ ok: true });
    }
    if (p === '/api/delete') { await this.removeUser(uid); return json({ ok: true }); }
    return json({ error: 'not found' }, 404);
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
    const name = clean(b.name, 24), pin = String(b.pin ?? ''), key = name.toLowerCase();
    const ip = `ip:${req.headers.get('cf-connecting-ip') ?? 'local'}`;
    if (name.length < 2) return json({ error: 'নাম কমপক্ষে ২ অক্ষরের দাও' }, 400);
    if (!/^\d{4,8}$/.test(pin)) return json({ error: 'পিন ৪ থেকে ৮ সংখ্যার হতে হবে' }, 400);
    if (this.blocked(ip, 20) || this.blocked(`n:${key}`, 6)) return json({ error: 'অনেকবার ভুল হয়েছে, ১৫ মিনিট পরে চেষ্টা করো' }, 429);
    let uid: string;
    if (isNew) {
      if (!this.env.GROUP_CODE) return json({ error: 'সার্ভারে গ্রুপ কোড সেট করা হয়নি' }, 503);
      if (await sha(String(b.code ?? '').trim().toLowerCase()) !== await sha(this.env.GROUP_CODE.trim().toLowerCase())) { this.fail(ip); return json({ error: 'গ্রুপ কোড মেলেনি' }, 403); }
      const salt = id(16), h = await hashPin(pin, salt);
      if (this.sql.exec('SELECT 1 FROM users WHERE nkey=?', key).toArray().length) return json({ error: 'এই নামে একজন আছে, অন্য নাম দাও বা লগইন করো' }, 409);
      uid = id(12);
      const first = this.sql.exec('SELECT 1 FROM users LIMIT 1').toArray().length === 0;
      this.sql.exec('INSERT INTO users(id,name,nkey,pin,salt,color,last,admin) VALUES(?,?,?,?,?,?,?,?)', uid, name, key, h, salt, Math.floor(Math.random() * 6), Date.now(), first ? 1 : 0);
      this.pushUser(uid);
    } else {
      const u = this.sql.exec<{ id: string; pin: string; salt: string }>('SELECT id, pin, salt FROM users WHERE nkey=?', key).toArray()[0];
      if (!u || (await hashPin(pin, u.salt)) !== u.pin) { this.fail(ip); this.fail(`n:${key}`); return json({ error: 'নাম বা পিন মেলেনি' }, 403); }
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
    this.sql.exec("DELETE FROM msgs WHERE sender=? OR conv LIKE ? OR conv LIKE ?", uid, `${uid}:%`, `%:${uid}`);
    for (const q of ['users WHERE id', 'avatars WHERE uid', 'sessions WHERE uid', 'devices WHERE uid', 'reads WHERE uid', 'stats WHERE uid']) this.sql.exec(`DELETE FROM ${q}=?`, uid);
    for (const [ws, c] of this.conns()) if (c.uid === uid) { this.send(ws, { t: 'logout' }); this.save(ws, { ...c, uid: null, voice: null }); ws.close(4001, 'removed'); }
    this.all({ t: 'gone', uid });
  }

  // ---------- Connections ----------
  conns(): [WebSocket, Conn][] { return this.ctx.getWebSockets().filter(w => w.readyState === WebSocket.OPEN).map(w => [w, w.deserializeAttachment() as Conn]); }
  save(ws: WebSocket, c: Conn) { ws.serializeAttachment(c); }
  send(ws: WebSocket, m: ToClient) { try { ws.send(JSON.stringify(m)); } catch { /* closing */ } }
  to(uid: string, m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid === uid) this.send(ws, m); }
  all(m: ToClient) { for (const [ws, c] of this.conns()) if (c.uid) this.send(ws, m); }
  online(uid: string) { return this.conns().some(([, c]) => c.uid === uid && c.active); }

  user(r: any): User {
    const room = this.roomOf(r.id);
    return { id: r.id, name: r.name, bio: r.bio, color: r.color, avatar: r.avatar, lastSeen: r.last, admin: !!r.admin, online: this.online(r.id), playing: room?.status === 'playing' ? room.game : null };
  }
  users() { return this.sql.exec('SELECT * FROM users').toArray().map(r => this.user(r)); }
  getUser(uid: string) { const r = this.sql.exec('SELECT * FROM users WHERE id=?', uid).toArray()[0]; return r ? this.user(r) : null; }
  pushUser(uid: string) { const user = this.getUser(uid); if (user) this.all({ t: 'user', user }); }
  touch(uid: string) { this.sql.exec('UPDATE users SET last=? WHERE id=?', Date.now(), uid); this.pushUser(uid); }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 32_000) return ws.close(1009, 'too big');
    const c = ws.deserializeAttachment() as Conn, now = Date.now();
    const b = this.budget.get(c.sid);
    if (!b || now - b.at > 10_000) this.budget.set(c.sid, { n: 1, at: now });
    else if (++b.n > 300) return ws.close(1008, 'too fast');
    let m: ToServer;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'auth') {
      const uid = await this.session(String(m.token));
      if (!uid) { this.send(ws, { t: 'logout' }); return ws.close(4001, 'signed out'); }
      this.save(ws, { ...c, uid, active: !!m.active });
      return this.hello(ws, uid, c.sid);
    }
    if (!c.uid) return ws.close(4001, 'sign in first');
    try { await this.handle(ws, c, c.uid, m); }
    catch (e) { console.error(e); this.send(ws, { t: 'err', text: 'কাজটা হয়নি, আবার চেষ্টা করো' }); }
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
    const convs = this.sql.exec<{ conv: string }>('SELECT DISTINCT conv FROM msgs WHERE conv=? OR conv LIKE ? OR conv LIKE ?', GROUP, `${uid}:%`, `%:${uid}`).toArray();
    const msgs = convs.flatMap(({ conv }) => this.history(conv, Number.MAX_SAFE_INTEGER));
    const reads = this.sql.exec<any>('SELECT conv, uid, id FROM reads WHERE conv=? OR conv LIKE ? OR conv LIKE ?', GROUP, `${uid}:%`, `%:${uid}`).toArray();
    this.send(ws, { t: 'hello', me: uid, sid, now: Date.now(), users: this.users(), msgs, reads, stats: this.stats(), rooms: this.roomList(), calls: [...this.calls.values()].filter(x => x.from === uid || x.to === uid).map(x => x.id), ice: await this.iceServers() });
    const room = this.roomOf(uid);
    if (room) { delete room.emptySince; this.send(ws, { t: 'room', room: this.roomView(room, uid), now: Date.now() }); }
    const call = [...this.calls.values()].find(x => x.to === uid && !x.live);
    if (call) this.send(ws, { t: 'call', call });
    this.touch(uid);
  }
  history(conv: string, before: number): Msg[] {
    return this.sql.exec<any>('SELECT id, conv, sender AS "from", text, kind, at FROM msgs WHERE conv=? AND id<? ORDER BY id DESC LIMIT 40', conv, before).toArray().reverse();
  }
  stats() { return this.sql.exec<any>('SELECT uid, game, played, won, points FROM stats').toArray() as Stat[]; }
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
    const room = this.roomOf(uid), now = Date.now();
    const seat = room ? room.seats.findIndex(s => s.uid === uid) : -1;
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
        return this.conv(m.conv, { t: 'read', conv: m.conv, uid, id: m.id });
      }
      case 'typing': if (this.canUse(uid, m.conv)) this.conv(m.conv, { t: 'typing', conv: m.conv, uid }, uid); return;
      case 'profile': {
        const name = clean(m.name, 24), key = name.toLowerCase();
        if (name.length < 2) return this.send(ws, { t: 'err', text: 'নাম কমপক্ষে ২ অক্ষরের দাও' });
        if (this.sql.exec('SELECT 1 FROM users WHERE nkey=? AND id<>?', key, uid).toArray().length) return this.send(ws, { t: 'err', text: 'এই নামে একজন আছে, অন্য নাম দাও' });
        this.sql.exec('UPDATE users SET name=?, nkey=?, bio=?, color=? WHERE id=?', name, key, clean(m.bio, 80), Math.abs(Number(m.color) | 0) % 6, uid);
        if (room) { room.seats[seat].name = name; this.showRoom(room); }
        return this.pushUser(uid);
      }
      case 'device': if (typeof m.token === 'string' && m.token.length < 400) this.sql.exec('INSERT OR REPLACE INTO devices VALUES(?,?)', m.token, uid); return;
      case 'removeUser': if (this.getUser(uid)?.admin && m.uid !== uid) await this.removeUser(m.uid); return;

      // ----- tables -----
      case 'create': {
        const g = GAMES[m.game as GameId];
        if (!g) return;
        this.leaveRoom(uid);
        let code: string;
        do code = String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)); while (this.rooms.has(code));
        const t: Table = {
          code, game: m.game, host: uid, status: 'lobby', state: null, due: 0, lastResult: null,
          opts: { rounds: g.rounds.includes(m.opts?.rounds) ? m.opts.rounds : g.rounds[1], mustBeat: m.opts?.mustBeat !== false },
          seats: [{ uid, name: this.getUser(uid)!.name, tutor: false, away: false }],
        };
        this.rooms.set(code, t);
        return this.changed(t);
      }
      case 'join': {
        const t = this.rooms.get(String(m.code));
        if (!t) return this.send(ws, { t: 'err', text: 'এই কোডের কোনো টেবিল নেই' });
        if (t === room) return this.showRoom(t);
        const free = t.seats.findIndex(s => s.uid === null);
        if (free < 0 && (t.status === 'playing' || t.seats.length >= GAMES[t.game].max)) return this.send(ws, { t: 'err', text: t.status === 'playing' ? 'খেলা চলছে, খালি জায়গা নেই' : 'টেবিল ভরা' });
        this.leaveRoom(uid);
        const me = { uid, name: this.getUser(uid)!.name, tutor: false, away: false };
        if (free >= 0 && (t.status === 'playing' || t.seats.length >= GAMES[t.game].max)) t.seats[free] = me; // take over a bot's hand
        else t.seats.push(me);
        delete t.emptySince;
        this.changed(t); return this.pushUser(uid);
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
      case 'react': if (room && REACTIONS.includes(m.e)) for (const s of room.seats) if (s.uid) this.to(s.uid, { t: 'react', seat, e: m.e }); return;
      case 'invite':
        if (room && this.getUser(m.uid) && m.uid !== uid) await this.post(dmId(uid, m.uid), uid, room.code, 'invite');
        return;

      // ----- calls -----
      case 'call': {
        const other = this.getUser(m.to);
        if (!other || m.to === uid) return;
        const busy = (u: string) => [...this.calls.values()].some(x => x.from === u || x.to === u);
        if (busy(uid)) return;
        if (busy(m.to)) return this.send(ws, { t: 'err', text: `${other.name} এখন অন্য কলে আছে` });
        const call: Call = { id: id(10), from: uid, to: m.to, video: !!m.video, live: false, at: now };
        this.calls.set(call.id, call); this.keep(`c:${call.id}`, call);
        this.to(uid, { t: 'call', call }); this.to(m.to, { t: 'call', call });
        if (!this.online(m.to)) this.push(m.to, { title: `${this.getUser(uid)!.name} কল দিচ্ছে`, body: 'ধরতে এখানে চাপো', channel: 'calls', tag: 'call', open: 'call' });
        return this.wake();
      }
      case 'accept': {
        const call = this.calls.get(m.id);
        if (!call || call.to !== uid || call.live) return;
        call.live = true; call.at = now; this.keep(`c:${call.id}`, call);
        this.to(call.from, { t: 'call', call }); this.to(call.to, { t: 'call', call });
        return;
      }
      case 'hangup': { const call = this.calls.get(m.id); if (call && (call.from === uid || call.to === uid)) await this.endCall(call); return; }
      case 'voice': {
        const ch = m.ch && this.canSpeak(uid, m.ch) ? m.ch : null;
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
  conv(conv: string, m: ToClient, except?: string) { if (conv === GROUP) { for (const [ws, c] of this.conns()) if (c.uid && c.uid !== except) this.send(ws, m); } else for (const u of conv.split(':')) if (u !== except) this.to(u, m); }
  async post(conv: string, from: string, text: string, kind: Msg['kind'], cid?: string) {
    const at = Date.now();
    const mid = this.sql.exec<{ id: number }>('INSERT INTO msgs(conv, sender, text, kind, at) VALUES(?,?,?,?,?) RETURNING id', conv, from, text, kind, at).one().id;
    this.sql.exec('INSERT INTO reads VALUES(?,?,?) ON CONFLICT(conv, uid) DO UPDATE SET id=excluded.id', conv, from, mid);
    this.conv(conv, { t: 'msg', msg: { id: mid, conv, from, text, kind, at, cid } });
    const name = this.getUser(from)?.name ?? '';
    const targets = (conv === GROUP ? this.sql.exec<{ id: string }>('SELECT id FROM users').toArray().map(u => u.id) : conv.split(':')).filter(u => u !== from && !this.online(u));
    if (kind === 'call') return;
    const body = kind === 'invite' ? `খেলতে ডাকছে, টেবিল কোড ${bn(text)}` : kind === 'missed' ? 'কল ধরা হয়নি' : text.slice(0, 180);
    for (const u of targets) this.push(u, { title: conv === GROUP ? `${name} (আড্ডা)` : name, body, channel: kind === 'invite' ? 'games' : 'messages', tag: `${kind}:${conv}`, open: kind === 'invite' ? `join:${text}` : `chat:${conv}` });
  }
  push(uid: string, p: Push) {
    const acc = this.env.FIREBASE_SERVICE_ACCOUNT, tokens = this.sql.exec<{ token: string }>('SELECT token FROM devices WHERE uid=?', uid).toArray().map(r => r.token);
    if (!acc || !tokens.length) return;
    this.ctx.waitUntil(sendPush(acc, tokens, p).then(dead => dead.forEach(t => this.sql.exec('DELETE FROM devices WHERE token=?', t))).catch(e => console.error('push', e)));
  }

  // ---------- Tables ----------
  roomOf(uid: string) { return [...this.rooms.values()].find(r => r.seats.some(s => s.uid === uid)) ?? null; }
  roomList(): RoomInfo[] {
    return [...this.rooms.values()].map(r => ({ code: r.code, game: r.game, status: r.status, host: r.host, players: r.seats.length, max: GAMES[r.game].max, bots: r.seats.filter(s => !s.uid).length }));
  }
  roomView(r: Table, uid: string): RoomView {
    const { state: _hidden, ...rest } = r, mySeat = r.seats.findIndex(s => s.uid === uid);
    return { ...rest, mySeat, view: viewFor(r, mySeat) };
  }
  showRoom(r: Table) { for (const s of r.seats) if (s.uid) this.to(s.uid, { t: 'room', room: this.roomView(r, s.uid), now: Date.now() }); }
  changed(r: Table, list = true) {
    this.keep(`r:${r.code}`, r); this.showRoom(r);
    if (list) this.all({ t: 'rooms', rooms: this.roomList() });
    this.ctx.waitUntil(this.wake());
  }
  leaveRoom(uid: string) {
    const r = this.roomOf(uid);
    if (!r) return;
    const i = r.seats.findIndex(s => s.uid === uid);
    if (r.status === 'playing') { r.seats[i] = botSeat(r); r.due = Math.min(r.due, Date.now() + 1500); } else r.seats.splice(i, 1);
    this.to(uid, { t: 'room', room: null, now: Date.now() });
    for (const [ws, c] of this.conns()) if (c.uid === uid && c.voice?.ch === `room:${r.code}`) { this.save(ws, { ...c, voice: null }); this.showVoice(`room:${r.code}`); }
    const heir = r.seats.find(s => s.uid);
    if (!heir) this.closeRoom(r); else { if (r.host === uid) r.host = heir.uid!; this.changed(r); }
    this.pushUser(uid);
  }
  closeRoom(r: Table) {
    this.rooms.delete(r.code); this.keep(`r:${r.code}`, null);
    for (const s of r.seats) if (s.uid) { this.to(s.uid, { t: 'room', room: null, now: Date.now() }); this.pushUser(s.uid); }
    this.all({ t: 'rooms', rooms: this.roomList() });
  }
  record(r: Table) {
    const res = r.lastResult!, humans = res.filter(x => x.uid);
    if (humans.length < 2) return; // practice against bots does not count
    for (const x of humans) this.sql.exec('INSERT INTO stats VALUES(?,?,1,?,?) ON CONFLICT(uid, game) DO UPDATE SET played=played+1, won=won+excluded.won, points=points+excluded.points', x.uid!, r.game, x.score === res[0].score ? 1 : 0, x.score);
    this.all({ t: 'stats', stats: this.stats() });
  }

  // ---------- Calls and voice ----------
  canSpeak(uid: string, ch: string) {
    if (ch.startsWith('room:')) return this.roomOf(uid)?.code === ch.slice(5);
    const c = this.calls.get(ch.slice(5));
    return ch.startsWith('call:') && !!c?.live && (c.from === uid || c.to === uid);
  }
  members(ch: string): VoiceMember[] { return this.conns().filter(([, c]) => c.uid && c.voice?.ch === ch).map(([, c]) => ({ sid: c.sid, uid: c.uid!, mic: c.voice!.mic, cam: c.voice!.cam })); }
  showVoice(ch: string) {
    const m: ToClient = { t: 'voice', ch, members: this.members(ch) };
    if (ch.startsWith('room:')) this.rooms.get(ch.slice(5))?.seats.forEach(s => s.uid && this.to(s.uid, m));
    else { const c = this.calls.get(ch.slice(5)); if (c) { this.to(c.from, m); this.to(c.to, m); } }
  }
  async voiceLeft(ch: string) {
    this.showVoice(ch);
    // A dropped connection gets a few seconds to come back before the call ends
    const c = ch.startsWith('call:') ? this.calls.get(ch.slice(5)) : null;
    if (c?.live) await this.wake(Date.now() + 12_000);
  }
  async endCall(c: Call) {
    this.calls.delete(c.id); this.keep(`c:${c.id}`, null);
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
    if (this.ctx.getWebSockets().length || this.rooms.size) at = Math.min(at, now + 60_000);
    if (at < Infinity) { const cur = await this.ctx.storage.getAlarm(); if (cur === null || cur > at || cur < now) await this.ctx.storage.setAlarm(Math.max(at, now + 1)); }
  }
  async alarm() {
    const now = Date.now();
    // Phones that vanished without saying goodbye
    for (const w of this.ctx.getWebSockets()) {
      const c = w.deserializeAttachment() as Conn, heard = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? c.since;
      if (now - Math.max(heard, c.since) > STALE_MS) await this.dropped(w);
    }
    for (const r of [...this.rooms.values()]) {
      const here = r.seats.some(s => s.uid && this.conns().some(([, c]) => c.uid === s.uid));
      if (here) delete r.emptySince; else r.emptySince ??= now;
      if (r.emptySince && now - r.emptySince >= IDLE_ROOM_MS) { this.closeRoom(r); continue; }
      if (r.status === 'playing' && r.due <= now) {
        try {
          const { over } = runDue(r, secureRng, now);
          if (over) { this.record(r); for (const s of r.seats) if (s.uid) this.pushUser(s.uid); }
          this.changed(r, over);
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
