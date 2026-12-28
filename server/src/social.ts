// Friends, feed, groups, pictures and voice notes, notifications inside the app, and what the owner may do.
import { bn, type Lang2 } from '../../shared/cards';
import { GAMES } from '../../shared/table';
import { LIKES, isGroup, type AdminInfo, type Comment, type Group, type Info, type Match, type Nick, type Note, type Post, type Rel, type Row, type ToServer, type User } from '../../shared/protocol';
import { findTags, TAGS, type Tag } from '../../shared/tags';
import { clean, cleanCode, id, type Hub } from './index';

const PAGE = 12, PLAYS = [...Object.keys(GAMES), 'solitaire', 'jhor'];
const L = (bnText: string, en: string): Lang2 => ({ bn: bnText, en });
const list = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter(y => typeof y === 'string'))].slice(0, 60) : []);
const tagsOf = (r: { tags?: string }): Tag[] => (r.tags ? JSON.parse(r.tags) : []);
const TAGGED = { tag: (x: string) => L(`তোমাকে একটা পোস্টে ট্যাগ করেছে: ${x}`, `Tagged you in a post: ${x}`), ctag: (x: string) => L(`একটা কমেন্টে তোমাকে ট্যাগ করেছে: ${x}`, `Tagged you in a comment: ${x}`) };
export const TABLES = `
  CREATE TABLE IF NOT EXISTS friends(a TEXT, b TEXT, state TEXT, at INT, PRIMARY KEY(a, b));
  CREATE INDEX IF NOT EXISTS friends_b ON friends(b, state);
  CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, at INT, text TEXT, image TEXT, pub INT, kind TEXT, game TEXT, win TEXT);
  CREATE INDEX IF NOT EXISTS posts_uid ON posts(uid, id);
  CREATE TABLE IF NOT EXISTS likes(post INT, uid TEXT, e TEXT, PRIMARY KEY(post, uid));
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY AUTOINCREMENT, post INT, uid TEXT, text TEXT, at INT);
  CREATE INDEX IF NOT EXISTS comments_post ON comments(post, id);
  CREATE TABLE IF NOT EXISTS clikes(comment INT, uid TEXT, PRIMARY KEY(comment, uid));
  CREATE TABLE IF NOT EXISTS reports(post INT, uid TEXT, PRIMARY KEY(post, uid));
  CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY, name TEXT, owner TEXT, photo INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS members(gid TEXT, uid TEXT, state TEXT, at INT, PRIMARY KEY(gid, uid));
  CREATE INDEX IF NOT EXISTS members_uid ON members(uid);
  CREATE TABLE IF NOT EXISTS nicks(conv TEXT, uid TEXT, name TEXT, PRIMARY KEY(conv, uid));
  CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, uid TEXT, type TEXT, at INT, data BLOB);
  CREATE INDEX IF NOT EXISTS files_uid ON files(uid);
  CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, kind TEXT, sender TEXT, ref TEXT, text TEXT, at INT, seen INT DEFAULT 0);
  CREATE INDEX IF NOT EXISTS notes_uid ON notes(uid, id);
  CREATE TABLE IF NOT EXISTS dms(uid TEXT, conv TEXT, PRIMARY KEY(uid, conv));
  CREATE TABLE IF NOT EXISTS played(uid TEXT, mid INT, PRIMARY KEY(uid, mid));`; // the last two save reading every message or match to find one person's

export class Social {
  counts = new Map<string, number[]>();
  constructor(readonly hub: Hub) {}
  get sql() { return this.hub.sql; }
  rows<T = any>(q: string, ...a: any[]): T[] { return this.sql.exec<any>(q, ...a).toArray() as T[]; }
  /** Slows down anybody who posts, asks or uploads far more than a person would. */
  tooMuch(uid: string, what: string, max: number) { const k = `${what}:${uid}`, now = Date.now(), l = (this.counts.get(k) ?? []).filter(t => now - t < 3600_000); if (l.length >= max) return true; l.push(now); this.counts.set(k, l); return false; }

  // ---------- Friends ----------
  friends(uid: string): string[] { return this.rows<{ b: string }>("SELECT b FROM friends WHERE a=? AND state='friend'", uid).map(r => r.b); }
  rel(a: string, b: string): Rel | null { return this.rows<{ state: Rel }>('SELECT state FROM friends WHERE a=? AND b=?', a, b)[0]?.state ?? null; }
  isFriend(a: string, b: string) { return this.rel(a, b) === 'friend'; }
  barred(a: string, b: string) { return this.rel(a, b) === 'blocked' || this.rel(b, a) === 'blocked'; }
  private setRel(a: string, b: string, s: Rel | null) { if (s) this.sql.exec('INSERT OR REPLACE INTO friends VALUES(?,?,?,?)', a, b, s, Date.now()); else this.sql.exec('DELETE FROM friends WHERE a=? AND b=?', a, b); const user = this.hub.getUser(b); if (user) this.hub.to(a, { t: 'rel', user, rel: s }); }
  makeFriends(a: string, b: string) { this.setRel(a, b, 'friend'); this.setRel(b, a, 'friend'); }
  friend(uid: string, other: string, act: string): void {
    if (other === uid || !this.hub.getUser(other)) return;
    const mine = this.rel(uid, other), theirs = this.rel(other, uid);
    switch (act) {
      case 'add':
        if (theirs === 'blocked' || mine === 'friend' || mine === 'out' || this.tooMuch(uid, 'ask', 60)) return;
        if (mine === 'in') return this.friend(uid, other, 'accept');
        this.setRel(uid, other, 'out'); this.setRel(other, uid, 'in'); return this.note(other, 'request', uid, uid, '', L('তোমাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছে', 'Sent you a friend request'));
      case 'accept': if (mine !== 'in') return; this.makeFriends(uid, other); this.sql.exec("DELETE FROM notes WHERE uid=? AND kind='request' AND sender=?", uid, other); return this.note(other, 'friend', uid, uid, '', L('তোমার ফ্রেন্ড রিকোয়েস্ট গ্রহণ করেছে', 'Accepted your friend request'));
      case 'decline': case 'cancel': case 'remove': if (mine && mine !== 'blocked') { this.setRel(uid, other, null); if (theirs !== 'blocked') this.setRel(other, uid, null); this.sql.exec("DELETE FROM notes WHERE kind='request' AND ((uid=? AND sender=?) OR (uid=? AND sender=?))", uid, other, other, uid); } return;
      case 'block': this.setRel(uid, other, 'blocked'); if (theirs !== 'blocked' && theirs) this.setRel(other, uid, null); return;
      case 'unblock': if (mine === 'blocked') this.setRel(uid, other, null); return;
    }
  }
  find(uid: string, q: string, from: number): { users: User[]; end: boolean } {
    const like = `%${clean(q, 40).toLowerCase().replace(/[\\%_]/g, '\\$&')}%`, l = this.rows("SELECT * FROM users WHERE banned=0 AND id<>? AND nkey LIKE ? ESCAPE '\\' AND id NOT IN (SELECT a FROM friends WHERE b=? AND state='blocked') ORDER BY nkey LIMIT 31 OFFSET ?", uid, like, uid, Math.max(0, from | 0));
    return { users: l.slice(0, 30).map(r => this.hub.user(r)), end: l.length < 31 };
  }
  /** Whom one may tag: friends first, then names that begin so, then who was here last. post = only those who can see it. */
  tagFind(uid: string, raw: string, post: any): User[] {
    const q = clean(raw, 24).toLowerCase().replace(/[\\%_]/g, '\\$&');
    return this.rows("SELECT u.* FROM users u LEFT JOIN friends f ON f.a=? AND f.b=u.id AND f.state='friend' WHERE u.banned=0 AND u.id<>? AND u.nkey LIKE ? ESCAPE '\\' ORDER BY f.b IS NULL, u.nkey NOT LIKE ? ESCAPE '\\', u.last DESC LIMIT 60", uid, uid, `%${q}%`, `${q}%`).filter(r => !this.barred(uid, r.id) && (!post || this.sees(r.id, post))).slice(0, 8).map(r => this.hub.user(r));
  }
  /** Who is tagged in this text. ok: may this one be tagged here? */
  private tagsIn(uid: string, text: string, raw: unknown, ok: (u: string) => boolean): Tag[] {
    if (!text.includes('@')) return []; const may = (u: string) => u === uid || (!this.barred(uid, u) && ok(u)), picks = list(raw).slice(0, TAGS).map(u => this.hub.getUser(u)).filter((u): u is User => !!u && may(u.id));
    return findTags(text, picks, names => { const r = this.rows(`SELECT id, name FROM users WHERE banned=0 AND nkey IN (${names.map(() => '?').join()}) ORDER BY LENGTH(nkey) DESC LIMIT 1`, ...names)[0]; return r && may(r.id) ? r : null; });
  }
  /** Tells those who are tagged, each once. Returns them. */
  private tell(uid: string, tags: Tag[], kind: 'tag' | 'ctag', post: number, text: string): Set<string> {
    const who = new Set(tags.map(t => t.uid).filter(u => u !== uid)); for (const u of who) if (!this.tooMuch(uid, 'tag', 150)) this.note(u, kind, uid, String(post), text.slice(0, 120), TAGGED[kind](text.slice(0, 120))); return who;
  }
  /** Tags the phone has not shown, because its connection was closed. */
  missedTags(uid: string) {
    const from = this.rows<{ tagged: number }>('SELECT tagged FROM users WHERE id=?', uid)[0]?.tagged ?? 0;
    for (const n of this.rows("SELECT id, kind, sender, ref, text FROM notes WHERE uid=? AND id>? AND kind IN ('tag','ctag') AND seen=0 AND at>? ORDER BY id DESC LIMIT 5", uid, from, Date.now() - 3 * 864e5).reverse()) this.ring(uid, n.id, n.kind, n.sender, n.ref, TAGGED[n.kind as 'tag' | 'ctag'](n.text));
  }
  private ring(uid: string, nid: number, kind: Note['kind'], from: string | null, ref: string, body: Lang2) {
    const ack = kind === 'tag' || kind === 'ctag' ? `t:${nid}` : undefined; // the phone says that it has shown it, or hears it again later
    if (this.hub.notify(uid, kind === 'invite' || kind === 'take' ? 'games' : 'social', `note:${kind}:${ref}`, kind === 'invite' ? `join:${ref}` : `note:${kind}:${ref}`, (from && this.hub.getUser(from)?.name) || 'Plaxo', body, ack) && ack) this.hub.got(uid, ack);
  }
  board(week: boolean): Row[] {
    if (!week) return this.rows<Row>('SELECT uid, SUM(won) AS won, SUM(played) AS played FROM stats GROUP BY uid ORDER BY won DESC, played LIMIT 50');
    const m = new Map<string, Row>();
    for (const r of this.rows<{ rows: string; winners: number }>('SELECT rows, winners FROM matches WHERE at>? ORDER BY id DESC LIMIT 3000', Date.now() - 7 * 864e5)) (JSON.parse(r.rows) as Match['rows']).forEach((x, i) => { if (x.uid) { const y = m.get(x.uid) ?? { uid: x.uid, won: 0, played: 0 }; y.played++; if (i < r.winners) y.won++; m.set(x.uid, y); } });
    return [...m.values()].filter(r => this.hub.getUser(r.uid)).sort((a, b) => b.won - a.won || a.played - b.played).slice(0, 50);
  }
  /** Everybody whose screen shows this person: friends, group members, people at the same table. */
  circle(uid: string): Set<string> {
    const s = new Set<string>([uid, ...this.friends(uid), ...this.rows<{ uid: string }>("SELECT DISTINCT uid FROM members WHERE state<>'ban' AND gid IN (SELECT gid FROM members WHERE uid=? AND state<>'ban')", uid).map(r => r.uid)]);
    const r = this.hub.roomOf(uid) ?? this.hub.watching(uid); if (r) for (const u of this.hub.inside(r)) s.add(u); return s;
  }
  known(uid: string): User[] {
    const s = this.circle(uid); for (const r of this.rows<{ b: string }>('SELECT b FROM friends WHERE a=?', uid)) s.add(r.b);
    for (const c of this.convs(uid)) if (!isGroup(c)) for (const u of c.split(':')) s.add(u);
    for (const n of this.notes(uid)) if (n.from) s.add(n.from);
    return [...s].map(u => this.hub.getUser(u)).filter(u => !!u) as User[];
  }
  convs(uid: string): string[] { return [...new Set([...this.rows<{ gid: string }>("SELECT gid FROM members WHERE uid=? AND state<>'ban'", uid).map(r => r.gid), ...this.rows<{ conv: string }>('SELECT conv FROM dms WHERE uid=?', uid).map(r => r.conv)])]; }

  // ---------- Notifications inside the app ----------
  notes(uid: string): Note[] { return this.rows('SELECT id, kind, sender AS "from", ref, text, at, seen FROM notes WHERE uid=? ORDER BY id DESC LIMIT 40', uid).map(n => ({ ...n, seen: !!n.seen })); }
  /** body = also tell the phone, when the app is closed */
  note(uid: string, kind: Note['kind'], from: string | null, ref: string, text: string, body?: Lang2) {
    if (from === uid) return;
    const at = Date.now(), nid = this.sql.exec<{ id: number }>('INSERT INTO notes(uid, kind, sender, ref, text, at) VALUES(?,?,?,?,?,?) RETURNING id', uid, kind, from, ref, text, at).one().id, user = from ? this.hub.getUser(from) : null;
    this.sql.exec('DELETE FROM notes WHERE uid=? AND id<=(SELECT id FROM notes WHERE uid=? ORDER BY id DESC LIMIT 1 OFFSET 80)', uid, uid);
    this.hub.to(uid, { t: 'note', note: { id: nid, kind, from, ref, text, at, seen: false }, user });
    if (body && !this.hub.online(uid)) this.ring(uid, nid, kind, from, ref, body); else if (kind === 'tag' || kind === 'ctag') this.hub.got(uid, `t:${nid}`); // seen in the app already
  }

  // ---------- Feed ----------
  /** Whoever is tagged sees the post too, also when it is for friends only */
  private sees(uid: string, r: { uid: string; pub: number; tags?: string }) { return r.uid === uid || (!this.barred(uid, r.uid) && (!!r.pub || this.isFriend(uid, r.uid) || this.hub.isAdmin(uid) || tagsOf(r).some(t => t.uid === uid))); }
  toPost(r: any, uid: string): Post {
    const likes: Record<string, number> = {}; for (const l of this.rows<{ e: string; n: number }>('SELECT e, COUNT(*) AS n FROM likes WHERE post=? GROUP BY e', r.id)) likes[l.e] = l.n;
    const [f, w, h] = String(r.image ?? '').split('|');
    return { id: r.id, uid: r.uid, at: r.at, text: r.text, pub: !!r.pub, image: f ? { id: f, w: +w, h: +h } : null, kind: r.kind, game: r.game, win: r.win ? JSON.parse(r.win) : null, likes, mine: this.rows<{ e: string }>('SELECT e FROM likes WHERE post=? AND uid=?', r.id, uid)[0]?.e ?? null, comments: this.rows<{ n: number }>('SELECT COUNT(*) AS n FROM comments WHERE post=?', r.id)[0].n, ...(r.tags && { tags: tagsOf(r) }) };
  }
  feed(uid: string, scope: string, before: number) {
    const b = before > 0 ? before : Number.MAX_SAFE_INTEGER, posts: any[] = []; let at = b, end = false;
    // Hidden posts are skipped, so read on until the page is full
    while (posts.length < PAGE && !end) {
      const l = scope === 'all' ? this.rows('SELECT * FROM posts WHERE id<? ORDER BY id DESC LIMIT 30', at)
        : scope === 'friends' ? this.rows("SELECT * FROM posts WHERE id<? AND (uid=? OR uid IN (SELECT b FROM friends WHERE a=? AND state='friend')) ORDER BY id DESC LIMIT 30", at, uid, uid)
        : this.rows('SELECT * FROM posts WHERE id<? AND uid=? ORDER BY id DESC LIMIT 30', at, scope);
      end = l.length < 30; for (const r of l) { at = r.id; if (this.sees(uid, r)) posts.push(r); if (posts.length === PAGE) { end = false; break; } }
    }
    return { t: 'feed' as const, scope, before, end, posts: posts.map(r => this.toPost(r, uid)), users: this.users(posts.flatMap(r => [r.uid, ...tagsOf(r).map(t => t.uid)])) };
  }
  users(ids: string[]) { return [...new Set(ids)].map(u => this.hub.getUser(u)).filter(u => !!u) as User[]; }
  get(pid: unknown, uid: string) { const r = this.rows('SELECT * FROM posts WHERE id=?', Number(pid) || 0)[0]; return r && this.sees(uid, r) ? r : null; }
  private everyone(r: any, f: (uid: string) => any) { for (const u of this.hub.awake()) if (this.sees(u, r)) { const m = f(u); if (m) this.hub.to(u, m); } }
  private stat(r: any, actor?: string) { const p = this.toPost(r, ''); this.everyone(r, u => ({ t: 'postStat', id: r.id, likes: p.likes, comments: p.comments, ...(u === actor && { mine: this.toPost(r, u).mine }) })); }
  post(uid: string, m: Extract<ToServer, { t: 'post' }>): string | null {
    let text = String(m.text ?? '').replace(/\r/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, 2000), win: string | null = null, game: string | null = null;
    const image = m.image ? this.ownFile(uid, m.image, 'image') : null, kind = m.kind === 'win' || m.kind === 'challenge' ? m.kind : 'text';
    if (kind !== 'text') { if (kind === 'challenge' ? !Object.hasOwn(GAMES, String(m.game)) : !PLAYS.includes(String(m.game))) return 'failed'; game = String(m.game); }
    if (kind === 'win' && game === 'solitaire') win = JSON.stringify({ moves: Math.max(1, Math.min(9999, Number(m.solo?.moves) | 0)), secs: Math.max(1, Math.min(99999, Number(m.solo?.secs) | 0)) });
    else if (kind === 'win') { // only a match you really won
      const x = this.rows('SELECT * FROM matches WHERE id=?', Number(m.match) || 0)[0], rows = x ? (JSON.parse(x.rows) as Match['rows']) : [], i = rows.findIndex(r => r.uid === uid);
      if (!x || i < 0 || i >= x.winners) return 'failed'; game = x.game; win = JSON.stringify({ rows, winners: x.winners });
    }
    if (kind === 'text' && !text && !image) return 'empty_post'; if (this.hub.off.posts) return 'off_posts';
    if (this.tooMuch(uid, 'post', 30)) return 'slow_down'; const tags = this.tagsIn(uid, text, m.tags, () => true);
    const r = this.sql.exec<any>('INSERT INTO posts(uid, at, text, image, pub, kind, game, win, tags) VALUES(?,?,?,?,?,?,?,?,?) RETURNING *', uid, Date.now(), text, image, m.pub === false ? 0 : 1, kind, game, win, tags.length ? JSON.stringify(tags) : '').one(), user = this.hub.getUser(uid)!, users = this.users(tags.map(t => t.uid));
    this.everyone(r, u => ({ t: 'post', post: this.toPost(r, u), user, users })); this.tell(uid, tags, 'tag', r.id, text); return null;
  }
  removePost(pid: number) {
    const r = this.rows('SELECT * FROM posts WHERE id=?', pid)[0]; if (!r) return;
    this.sql.exec('DELETE FROM clikes WHERE comment IN (SELECT id FROM comments WHERE post=?)', pid);
    for (const q of ['posts WHERE id', 'likes WHERE post', 'comments WHERE post', 'reports WHERE post']) this.sql.exec(`DELETE FROM ${q}=?`, pid);
    this.sql.exec("DELETE FROM notes WHERE kind IN ('like','comment','reply','clike','tag','ctag') AND ref=?", String(pid)); if (r.image) this.sql.exec('DELETE FROM files WHERE id=?', r.image.split('|')[0]);
    this.hub.all({ t: 'postGone', id: pid });
  }
  toComment(c: any, uid: string): Comment { return { id: c.id, post: c.post, uid: c.uid, text: c.text, at: c.at, parent: c.parent ?? 0, whom: c.whom ?? '', likes: this.rows<{ n: number }>('SELECT COUNT(*) AS n FROM clikes WHERE comment=?', c.id)[0].n, mine: this.rows('SELECT 1 FROM clikes WHERE comment=? AND uid=?', c.id, uid).length > 0, ...(c.tags && { tags: tagsOf(c) }) }; }
  comments(pid: number, uid: string): Comment[] { return this.rows('SELECT * FROM comments WHERE post=? ORDER BY id DESC LIMIT 300', pid).reverse().map(c => this.toComment(c, uid)); }

  // ---------- Groups ----------
  group(gid: string): Group | null {
    const g = this.rows('SELECT * FROM groups WHERE id=?', gid)[0]; if (!g) return null; const m = this.rows<{ uid: string; state: string }>('SELECT uid, state FROM members WHERE gid=? ORDER BY at', gid);
    return { id: g.id, name: g.name, photo: g.photo, owner: g.owner, members: m.filter(x => x.state !== 'ban').map(x => ({ uid: x.uid, admin: x.state === 'admin' })), banned: m.filter(x => x.state === 'ban').map(x => x.uid) };
  }
  groups(uid: string) { return this.rows<{ gid: string }>("SELECT gid FROM members WHERE uid=? AND state<>'ban'", uid).map(r => this.group(r.gid)).filter(g => !!g) as Group[]; }
  inGroup(gid: string, uid: string) { return this.rows("SELECT 1 FROM members WHERE gid=? AND uid=? AND state<>'ban'", gid, uid).length > 0; }
  private leads(gid: string, uid: string) { return this.rows("SELECT 1 FROM members WHERE gid=? AND uid=? AND state='admin'", gid, uid).length > 0; }
  showGroup(gid: string, maker?: string) { const group = this.group(gid); if (!group) return; const users = this.users([...group.members.map(m => m.uid), ...group.banned]); for (const m of group.members) this.hub.to(m.uid, { t: 'group', group, users, ...(m.uid === maker && { mine: true }) }); }
  info(gid: string, by: string, i: Info) { return this.hub.post(gid, by, JSON.stringify(i), 'info'); }
  async makeGroup(uid: string, name: string, uids: unknown) {
    const n = clean(name, 40), who = list(uids).filter(u => this.isFriend(uid, u)); if (n.length < 2 || this.tooMuch(uid, 'group', 15)) return;
    const gid = `g:${id(10)}`, now = Date.now(); this.sql.exec('INSERT INTO groups VALUES(?,?,?,0)', gid, n, uid); this.sql.exec('INSERT INTO members VALUES(?,?,?,?)', gid, uid, 'admin', now);
    who.forEach((u, i) => this.sql.exec('INSERT INTO members VALUES(?,?,?,?)', gid, u, 'in', now + 1 + i)); this.showGroup(gid, uid); await this.info(gid, uid, { k: 'made', name: n }); for (const u of who) this.note(u, 'group', uid, gid, n, L(`তোমাকে "${n}" গ্রুপে নিয়েছে`, `Added you to "${n}"`));
  }
  async groupAct(uid: string, m: ToServer) {
    const gid = 'id' in m ? String(m.id) : '', g = this.group(gid); if (!g || !this.inGroup(gid, uid)) return; const boss = this.leads(gid, uid), target = 'uid' in m ? String(m.uid) : '';
    switch (m.t) {
      case 'groupName': { const n = clean(m.name, 40); if (!boss || n.length < 2) return; this.sql.exec('UPDATE groups SET name=? WHERE id=?', n, gid); this.showGroup(gid); return this.info(gid, uid, { k: 'name', name: n }); }
      case 'groupAdd': for (const u of list(m.uids)) if (this.isFriend(uid, u) && !g.members.some(x => x.uid === u) && !g.banned.includes(u) && g.members.length < 200) { this.sql.exec('INSERT INTO members VALUES(?,?,?,?)', gid, u, 'in', Date.now()); this.showGroup(gid); await this.info(gid, uid, { k: 'add', uid: u }); this.note(u, 'group', uid, gid, g.name, L(`তোমাকে "${g.name}" গ্রুপে নিয়েছে`, `Added you to "${g.name}"`)); } return;
      case 'groupKick': { if (!boss || target === uid || target === g.owner || !g.members.some(x => x.uid === target)) return; await this.info(gid, uid, { k: m.ban ? 'ban' : 'kick', uid: target }); if (m.ban) this.sql.exec("UPDATE members SET state='ban' WHERE gid=? AND uid=?", gid, target); else this.sql.exec('DELETE FROM members WHERE gid=? AND uid=?', gid, target); this.hub.to(target, { t: 'groupGone', id: gid }); return this.showGroup(gid); }
      case 'groupUnban': if (boss) { this.sql.exec("DELETE FROM members WHERE gid=? AND uid=? AND state='ban'", gid, target); this.showGroup(gid); } return;
      case 'groupAdmin': if (uid !== g.owner || target === uid || !g.members.some(x => x.uid === target)) return; this.sql.exec('UPDATE members SET state=? WHERE gid=? AND uid=?', m.on ? 'admin' : 'in', gid, target); this.showGroup(gid); if (m.on) await this.info(gid, uid, { k: 'admin', uid: target }); return;
      case 'groupLeave': return this.leaveGroup(gid, uid);
    }
  }
  async leaveGroup(gid: string, uid: string) {
    const g = this.group(gid); if (!g) return; await this.info(gid, uid, { k: 'left', uid }); this.sql.exec('DELETE FROM members WHERE gid=? AND uid=?', gid, uid); this.hub.to(uid, { t: 'groupGone', id: gid });
    const rest = g.members.filter(m => m.uid !== uid); if (!rest.length) { this.dropConv(gid); this.sql.exec('DELETE FROM groups WHERE id=?', gid); this.sql.exec('DELETE FROM members WHERE gid=?', gid); return; }
    if (g.owner === uid) { const heir = (rest.find(m => m.admin) ?? rest[0]).uid; this.sql.exec('UPDATE groups SET owner=? WHERE id=?', heir, gid); this.sql.exec("UPDATE members SET state='admin' WHERE gid=? AND uid=?", gid, heir); }
    this.showGroup(gid);
  }
  dropConv(conv: string) { for (const m of this.rows<{ text: string }>("SELECT text FROM msgs WHERE conv=? AND kind IN ('image','voice')", conv)) this.sql.exec('DELETE FROM files WHERE id=?', m.text.split('|')[0]); this.sql.exec('DELETE FROM msgs WHERE conv=?', conv); this.sql.exec('DELETE FROM reads WHERE conv=?', conv); this.sql.exec('DELETE FROM nicks WHERE conv=?', conv); }
  nicks(convs: string[]): Nick[] { return convs.flatMap(c => this.rows<Nick>('SELECT conv, uid, name FROM nicks WHERE conv=?', c)); }
  async nick(uid: string, conv: string, who: string, raw: string) {
    if (!this.hub.canRead(uid, conv) || !(isGroup(conv) ? this.inGroup(conv, who) : conv.split(':').includes(who))) return;
    const name = clean(raw, 24); if (name) this.sql.exec('INSERT OR REPLACE INTO nicks VALUES(?,?,?)', conv, who, name); else this.sql.exec('DELETE FROM nicks WHERE conv=? AND uid=?', conv, who);
    this.hub.conv(conv, { t: 'nick', nick: { conv, uid: who, name } }); await this.info(conv, uid, { k: 'nick', uid: who, name });
  }

  // ---------- Pictures and voice notes ----------
  /** Returns the file's real type, or null when it is not one we accept. */
  sniff(h: Uint8Array): string | null {
    const s = String.fromCharCode(...h.subarray(0, 12));
    if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg'; if (s.startsWith('\x89PNG')) return 'image/png'; if (s.startsWith('RIFF') && s.endsWith('WEBP')) return 'image/webp';
    if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) return 'audio/webm'; if (s.startsWith('OggS')) return 'audio/ogg'; if (s.slice(4, 8) === 'ftyp') return 'audio/mp4'; return null;
  }
  save(uid: string, d: ArrayBuffer): string | null { const type = this.sniff(new Uint8Array(d)); if (!type || d.byteLength > 900_000 || this.tooMuch(uid, 'file', 150)) return null; const f = id(20); this.sql.exec('INSERT INTO files VALUES(?,?,?,?,?)', f, uid, type, Date.now(), d); return f; }
  /** "file|a|b" when the file is this person's own and of the right sort, else null. */
  ownFile(uid: string, text: unknown, kind: 'image' | 'voice'): string | null {
    const [f, a, b] = String(text ?? '').split('|'), r = this.rows<{ type: string }>('SELECT type FROM files WHERE id=? AND uid=?', f, uid)[0]; if (!r?.type.startsWith(kind === 'image' ? 'image/' : 'audio/')) return null;
    const n = (x: string, max: number) => Math.max(1, Math.min(max, Number(x) | 0)); return kind === 'image' ? `${f}|${n(a, 5000)}|${n(b, 5000)}` : `${f}|${n(a, 600)}`;
  }

  // ---------- Everything a client can ask for ----------
  async handle(uid: string, m: ToServer, reply: (x: any) => void): Promise<boolean> {
    const h = this.hub, err = (code: string) => reply({ t: 'err', code });
    switch (m.t) {
      case 'friend': this.friend(uid, String(m.uid), m.do); return true;
      case 'find': reply({ t: 'found', q: m.q, from: m.from, ...this.find(uid, String(m.q ?? ''), Number(m.from)) }); return true;
      case 'tagFind': { const r = m.post ? this.get(m.post, uid) : null; if (!m.post || r) reply({ t: 'tagFound', q: String(m.q ?? ''), users: this.tagFind(uid, String(m.q ?? ''), r) }); return true; }
      case 'who': { const u = String(m.uid); if (h.getUser(u)) reply({ t: 'who', uid: u, stats: h.stats(u), friends: this.friends(u).length, matches: h.matches(u, 8) }); return true; }
      case 'board': { const rows = this.board(!!m.week); reply({ t: 'board', week: !!m.week, rows, users: this.users(rows.map(r => r.uid)) }); return true; }
      case 'seen': this.sql.exec('UPDATE notes SET seen=1 WHERE uid=?', uid); return true;
      case 'feed': reply(this.feed(uid, String(m.scope), Number(m.before))); return true;
      case 'post': { const e = this.post(uid, m); if (e) err(e); else reply({ t: 'ok', code: 'posted' }); return true; }
      case 'unpost': { const r = this.get(m.id, uid); if (r && (r.uid === uid || h.isAdmin(uid))) this.removePost(r.id); return true; }
      case 'like': {
        const r = this.get(m.id, uid); if (!r) return true;
        if (m.e === null) this.sql.exec('DELETE FROM likes WHERE post=? AND uid=?', r.id, uid);
        else if (LIKES.includes(m.e)) { const had = this.rows('SELECT 1 FROM likes WHERE post=? AND uid=?', r.id, uid).length; this.sql.exec('INSERT OR REPLACE INTO likes VALUES(?,?,?)', r.id, uid, m.e); if (!had && !this.rows("SELECT 1 FROM notes WHERE uid=? AND kind='like' AND sender=? AND ref=?", r.uid, uid, String(r.id)).length) this.note(r.uid, 'like', uid, String(r.id), m.e); }
        this.stat(r, uid); return true;
      }
      case 'comments': { const r = this.get(m.id, uid), l = r ? this.comments(r.id, uid).filter(c => !this.barred(uid, c.uid)) : []; reply({ t: 'comments', id: Number(m.id) || 0, post: r ? this.toPost(r, uid) : null, list: l, users: this.users([...(r ? [r.uid] : []), ...(r ? tagsOf(r).map(x => x.uid) : []), ...l.flatMap(c => [c.uid, c.whom, ...(c.tags ?? []).map(x => x.uid)])]) });
        if (r) for (const n of this.rows<{ kind: string }>("UPDATE notes SET seen=1 WHERE uid=? AND ref=? AND kind IN ('tag','ctag') AND seen=0 RETURNING kind", uid, String(r.id))) h.phone(uid, { t: 'unnotice', tag: `note:${n.kind}:${r.id}` }); return true; }
      case 'comment': {
        const r = this.get(m.id, uid), text = String(m.text ?? '').trim().slice(0, 500); if (!r || !text) return true; if (this.tooMuch(uid, 'comment', 120)) { err('slow_down'); return true; }
        if (h.off.posts) { err('off_posts'); return true; }
        // An answer to an answer stays under the same first comment
        const to = m.to ? this.rows('SELECT * FROM comments WHERE id=? AND post=?', Number(m.to) || 0, r.id)[0] : null, parent = to ? to.parent || to.id : 0; if (m.to && !to) { err('failed'); return true; }
        const tags = this.tagsIn(uid, text, m.tags, u => this.sees(u, r));
        const c = this.toComment(this.sql.exec<any>('INSERT INTO comments(post, uid, text, at, parent, whom, tags) VALUES(?,?,?,?,?,?,?) RETURNING *', r.id, uid, text, Date.now(), parent, to?.uid ?? '', tags.length ? JSON.stringify(tags) : '').one(), uid), user = h.getUser(uid)!, users = this.users(tags.map(x => x.uid));
        this.everyone(r, () => ({ t: 'comment', comment: c, user, users })); this.stat(r); const t = text.slice(0, 120), told = this.tell(uid, tags, 'ctag', r.id, text); // whoever is tagged hears that, and not the same comment a second time
        if (to && to.uid !== uid && !told.has(to.uid) && !this.barred(uid, to.uid)) this.note(to.uid, 'reply', uid, String(r.id), t, L(`তোমার কমেন্টের রিপ্লাই দিয়েছে: ${t}`, `Replied to your comment: ${t}`));
        // The owner of the post, and those in the same thread (or in all of them for a new comment)
        const talk = parent ? this.rows<{ uid: string }>('SELECT DISTINCT uid FROM comments WHERE id=? OR parent=?', parent, parent) : this.rows<{ uid: string }>('SELECT DISTINCT uid FROM comments WHERE post=? AND parent=0', r.id);
        for (const u of new Set([r.uid, ...talk.map(x => x.uid)])) if (u !== uid && u !== to?.uid && !told.has(u) && !this.barred(uid, u)) this.note(u, 'comment', uid, String(r.id), t, L(`কমেন্ট করেছে: ${t}`, `Commented: ${t}`)); return true;
      }
      case 'likeComment': {
        const c = this.rows('SELECT * FROM comments WHERE id=?', Number(m.id) || 0)[0], r = c && this.get(c.post, uid); if (!r) return true;
        const had = this.rows('SELECT 1 FROM clikes WHERE comment=? AND uid=?', c.id, uid).length > 0; if (had === !!m.on) return true;
        if (m.on) this.sql.exec('INSERT INTO clikes VALUES(?,?)', c.id, uid); else this.sql.exec('DELETE FROM clikes WHERE comment=? AND uid=?', c.id, uid);
        const likes = this.toComment(c, uid).likes, t = c.text.slice(0, 80); this.everyone(r, u => ({ t: 'commentStat', post: r.id, id: c.id, likes, ...(u === uid && { mine: !!m.on }) }));
        if (m.on && !this.barred(uid, c.uid) && !this.rows("SELECT 1 FROM notes WHERE uid=? AND kind='clike' AND sender=? AND ref=? AND text=?", c.uid, uid, String(r.id), t).length) this.note(c.uid, 'clike', uid, String(r.id), t, L(`তোমার কমেন্টে লাইক দিয়েছে: ${t}`, `Liked your comment: ${t}`)); return true;
      }
      case 'uncomment': { const c = this.rows<Comment>('SELECT * FROM comments WHERE id=?', Number(m.id) || 0)[0], r = c && this.get(c.post, uid); if (c && r && (c.uid === uid || r.uid === uid || h.isAdmin(uid))) { this.sql.exec('DELETE FROM clikes WHERE comment IN (SELECT id FROM comments WHERE id=? OR parent=?)', c.id, c.id); this.sql.exec('DELETE FROM comments WHERE id=? OR parent=?', c.id, c.id); h.all({ t: 'commentGone', post: c.post, id: c.id }); this.stat(r); } return true; }
      case 'report': { const r = this.get(m.id, uid); if (r) { this.sql.exec('INSERT OR IGNORE INTO reports VALUES(?,?)', r.id, uid); reply({ t: 'ok', code: 'reported' }); } return true; }
      case 'take': return this.take(uid, m.id, err);
      case 'newGroup': await this.makeGroup(uid, m.name, m.uids); return true;
      case 'groupName': case 'groupAdd': case 'groupKick': case 'groupUnban': case 'groupAdmin': case 'groupLeave': await this.groupAct(uid, m); return true;
      case 'nick': await this.nick(uid, String(m.conv), String(m.uid), m.name); return true;
      case 'admin': case 'ban': case 'removeUser': case 'signup': case 'news': case 'clearReport': case 'switch': if (h.isAdmin(uid)) await this.admin(uid, m, reply); return true;
    }
    return false;
  }
  /** Somebody accepts a challenge: sit at the poster's open table, or open one and call them over. */
  private async take(uid: string, pid: number, err: (c: string) => void) {
    const h = this.hub, r = this.get(pid, uid); if (!r || r.kind !== 'challenge' || r.uid === uid) return true;
    if (h.off.games) { err('off_games'); return true; } const theirs = h.roomOf(r.uid); if (theirs && theirs.game === r.game && theirs.status === 'lobby' && theirs.seats.length < GAMES[theirs.game].max) { h.join(uid, theirs.code, err); return true; }
    h.open(uid, r.game, { open: true }); const t = h.roomOf(uid); if (!t) return true;
    const g = GAMES[t.game].name; this.note(r.uid, 'invite', uid, t.code, t.game, L(`তোমার চ্যালেঞ্জ নিয়েছে! ${g.bn}, টেবিল ${bn(t.code)}`, `Took your challenge! ${g.en}, table ${t.code}`)); return true;
  }

  // ---------- The owner of the app ----------
  adminInfo(uid: string): AdminInfo {
    const h = this.hub, n = (q: string) => this.rows<{ n: number }>(q)[0].n;
    return { open: h.openSignup, code: h.code ?? '', people: n('SELECT COUNT(*) AS n FROM users'), online: h.awake().length, posts: n('SELECT COUNT(*) AS n FROM posts'), size: this.sql.databaseSize, banned: this.rows('SELECT * FROM users WHERE banned=1').map(r => h.user(r)), rooms: h.roomList(uid), fights: h.fights.list(uid), off: h.off,
      reports: this.rows<{ post: number; n: number }>('SELECT post, COUNT(*) AS n FROM reports GROUP BY post ORDER BY n DESC LIMIT 30').flatMap(r => { const p = this.rows('SELECT * FROM posts WHERE id=?', r.post)[0]; return p ? [{ post: this.toPost(p, uid), n: r.n }] : []; }) };
  }
  async admin(uid: string, m: ToServer, reply: (x: any) => void) {
    const h = this.hub;
    switch (m.t) {
      case 'ban': { const u = h.getUser(String(m.uid)); if (!u || u.id === uid || u.admin) return; this.sql.exec('UPDATE users SET banned=? WHERE id=?', m.on ? 1 : 0, u.id); if (m.on) { h.leaveRoom(u.id); await h.fights.leave(u.id); await h.endCalls(u.id); this.sql.exec('DELETE FROM sessions WHERE uid=?', u.id); h.kickOut(u.id, 'banned'); } break; }
      case 'removeUser': if (m.uid !== uid && h.getUser(String(m.uid))) await h.removeUser(String(m.uid)); break;
      case 'signup': { const code = cleanCode(m.code); if (!m.open && code.length < 4) return reply({ t: 'err', code: 'code_short' }); h.openSignup = !!m.open; h.keep('closed', m.open ? null : 1); if (code.length >= 4) { h.code = code; h.keep('code', code); } break; }
      case 'news': { const text = String(m.text ?? '').trim().slice(0, 300); if (text) for (const u of this.rows<{ id: string }>('SELECT id FROM users WHERE banned=0')) this.note(u.id, 'news', uid, String(Date.now()), text, L(text, text)); break; }
      case 'switch': await h.setOff(m.what, !!m.off); break;
      case 'clearReport': this.sql.exec('DELETE FROM reports WHERE post=?', Number(m.id) || 0); break;
    }
    const users = this.users(this.rows<{ uid: string }>('SELECT DISTINCT p.uid FROM reports r JOIN posts p ON p.id=r.post').map(r => r.uid)); for (const user of users) reply({ t: 'user', user });
    reply({ t: 'admin', info: this.adminInfo(uid) });
  }
  forget(uid: string) {
    for (const g of this.groups(uid)) { if (g.members.length < 2) { this.dropConv(g.id); this.sql.exec('DELETE FROM groups WHERE id=?', g.id); } else if (g.owner === uid) { const heir = g.members.find(m => m.uid !== uid)!.uid; this.sql.exec('UPDATE groups SET owner=? WHERE id=?', heir, g.id); this.sql.exec("UPDATE members SET state='admin' WHERE gid=? AND uid=?", g.id, heir); } }
    for (const { conv } of this.rows<{ conv: string }>('SELECT conv FROM dms WHERE uid=?', uid)) { this.dropConv(conv); this.sql.exec('DELETE FROM dms WHERE conv=?', conv); }
    for (const p of this.rows<{ id: number }>('SELECT id FROM posts WHERE uid=?', uid)) this.removePost(p.id);
    for (const q of ['friends WHERE a', 'friends WHERE b', 'likes WHERE uid', 'clikes WHERE uid', 'comments WHERE uid', 'reports WHERE uid', 'members WHERE uid', 'nicks WHERE uid', 'files WHERE uid', 'notes WHERE uid', 'notes WHERE sender', 'played WHERE uid', 'hotspot WHERE uid']) this.sql.exec(`DELETE FROM ${q}=?`, uid);
  }
}
