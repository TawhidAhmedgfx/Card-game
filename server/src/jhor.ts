// ঝড়: the rooms where people gather before a match. The match itself runs in its own object, see arena.ts.
import { bn, L } from '../../shared/cards';
import { MAPS, MATCH_MS, MAX_PLAYERS, MODES, TEAM, type MapId, type Mode } from '../../shared/jhor/data';
import type { Row } from '../../shared/jhor/battle';
import type { FightDo, FightInfo, FightView } from '../../shared/jhor/lobby';
import { dmId, isGroup, type ToClient } from '../../shared/protocol';
import { id, type Hub } from './index';

interface Fight { id: string; code: string; host: string; mode: Mode; map: MapId; open: boolean; status: 'lobby' | 'playing'; players: { uid: string; team: number }[]; out: string[]; arena: string; tickets: Record<string, string>; in: string[] /* who plays the running match */; since: number; empty: number }
const IDLE = 10 * 60_000;
export class Fights {
  rooms = new Map<string, Fight>();
  constructor(private h: Hub) {}
  private keep(r: Fight, gone = false) { this.h.keep(`f:${r.code}`, gone ? null : r); }
  of(uid: string) { return [...this.rooms.values()].find(r => r.players.some(p => p.uid === uid)) ?? null; }
  playing(uid: string) { const r = this.of(uid); return !!r && r.status === 'playing' && r.in.includes(uid); }
  private info(r: Fight, uid: string): FightInfo { const inside = r.players.some(p => p.uid === uid); return { id: r.id, code: inside || this.h.isAdmin(uid) ? r.code : '', host: r.host, mode: r.mode, map: r.map, open: r.open, status: r.status, uids: r.players.map(p => p.uid) }; }
  view(r: Fight, uid: string): FightView { return { ...this.info(r, uid), players: r.players, arena: r.status === 'playing' && r.tickets[uid] ? `/arena/${r.arena}?k=${r.tickets[uid]}` : null, since: r.since }; }
  list(uid: string) { const pals = new Set(this.h.social.friends(uid)), boss = this.h.isAdmin(uid); return [...this.rooms.values()].filter(r => boss || r.open || r.players.some(p => p.uid === uid || pals.has(p.uid))).map(r => this.info(r, uid)); }
  private users(l: { uids: string[] }[]) { return this.h.social.users([...new Set(l.flatMap(r => r.uids))]); }
  greet(uid: string, send: (m: ToClient) => void) { const list = this.list(uid), r = this.of(uid); send({ t: 'fights', list, users: this.users(list) }); if (r) { r.empty = 0; send({ t: 'fight', room: this.view(r, uid), users: this.users([{ uids: r.players.map(p => p.uid) }]) }); } }
  private show(r: Fight, list = true) { this.keep(r); const users = this.users([{ uids: r.players.map(p => p.uid) }]); for (const p of r.players) this.h.to(p.uid, { t: 'fight', room: this.view(r, p.uid), users }); if (list) this.showAll(); }
  showAll() { for (const u of this.h.awake()) { const list = this.list(u); this.h.to(u, { t: 'fights', list, users: this.users(list) }); } }
  private seat(r: Fight): number { const n = TEAM[r.mode]; for (let t = 0; ; t++) if (r.players.filter(p => p.team === t).length < n) return t; }
  private sort(r: Fight) { const n = TEAM[r.mode]; r.players.forEach((p, i) => { p.team = Math.floor(i / n); }); }
  /** What travels in an inbox. Phones older than 2.2 show it as a table and are told to update. */
  has(code: string) { return this.rooms.has(code); }

  async handle(uid: string, m: FightDo, err: (code: string, name?: string) => void) {
    const h = this.h, r = this.of(uid), boss = !!r && r.host === uid, lobby = r?.status === 'lobby';
    switch (m.do) {
      case 'make': {
        if (h.off.games) return err('off_games'); if (!Object.hasOwn(MODES, String(m.mode)) || !Object.hasOwn(MAPS, String(m.map))) return; h.leaveRoom(uid); await this.leave(uid);
        let code: string; do code = String(10000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000)); while (this.rooms.has(code));
        const f: Fight = { id: id(8), code, host: uid, mode: m.mode, map: m.map, open: !!m.open, status: 'lobby', players: [{ uid, team: 0 }], out: [], arena: '', tickets: {}, in: [], since: 0, empty: 0 }; this.rooms.set(code, f); return this.show(f);
      }
      case 'join': {
        if (h.blocked(`code:${uid}`, 20)) return err('too_many'); const f = this.rooms.get(String(m.code)); if (!f) { h.fail(`code:${uid}`); return err('no_table'); }
        if (f === r) return this.show(f, false); if (f.out.includes(uid)) return err('shut_out'); if (f.players.length >= MAX_PLAYERS) return err('fight_full');
        h.leaveRoom(uid); await this.leave(uid); f.players.push({ uid, team: this.seat(f) }); f.empty = 0; return this.show(f);
      }
      case 'leave': return this.leave(uid);
      case 'set':
        if (!r || !boss || !lobby) return; if (m.mode && Object.hasOwn(MODES, m.mode) && m.mode !== r.mode) { r.mode = m.mode; this.sort(r); } if (m.map && Object.hasOwn(MAPS, m.map)) r.map = m.map; if (typeof m.open === 'boolean') r.open = m.open; return this.show(r);
      case 'team': { const p = r?.players.find(x => x.uid === uid), t = Number(m.team); if (!r || !p || !lobby || r.mode === 'solo' || !Number.isInteger(t) || t < 0 || t >= MAX_PLAYERS / TEAM[r.mode]) return; if (r.players.filter(x => x.team === t).length >= TEAM[r.mode]) return err('team_full'); p.team = t; await h.muteFight(uid, r.id); return this.show(r, false); }
      case 'kick': if (!r || !(boss || h.isAdmin(uid)) || m.uid === uid || !r.players.some(p => p.uid === m.uid)) return; r.out.push(m.uid); await this.leave(m.uid); return h.to(m.uid, { t: 'err', code: 'kicked' });
      case 'close': { const f = [...this.rooms.values()].find(x => x.id === m.id); if (!f || !(f.host === uid || h.isAdmin(uid))) return; for (const p of f.players) if (p.uid !== uid) h.to(p.uid, { t: 'err', code: 'closed' }); return this.close(f); }
      case 'share': { if (!r || !Array.isArray(m.convs)) return; let n = 0; for (const conv of [...new Set(m.convs.map(String))].slice(0, 60)) if (h.canSend(uid, conv)) { if (!isGroup(conv)) this.welcome(r, uid, conv.split(':').find(x => x !== uid)!); await h.post(conv, uid, r.code, 'invite'); n++; } return n ? h.to(uid, { t: 'ok', code: 'shared' }) : undefined; }
      case 'invite': {
        if (!r || m.uid === uid || !h.getUser(m.uid)) return; this.welcome(r, uid, m.uid); if (h.canSend(uid, dmId(uid, m.uid))) return h.post(dmId(uid, m.uid), uid, r.code, 'invite');
        if (h.isAdmin(uid)) h.social.note(m.uid, 'invite', uid, r.code, 'jhor', L(`ঝড় খেলতে ডাকছে, রুম ${bn(r.code)}`, `Invites you to Jhor, room ${r.code}`)); return;
      }
      case 'start': {
        if (!r || !boss || !lobby) return; if (h.off.games) return err('off_games'); const here = r.players.filter(p => h.here(p.uid)); if (new Set(here.map(p => p.team)).size < 2) return err('need_two');
        const now = Date.now(), players = here.map((p, slot) => ({ slot, uid: p.uid, name: h.getUser(p.uid)?.name ?? '', team: p.team, tint: r.mode === 'solo' ? slot : p.team })), tickets: Record<string, number> = {}; r.tickets = {}; for (const p of players) { const k = id(24); r.tickets[p.uid] = k; tickets[k] = p.slot; }
        r.arena = id(16); r.status = 'playing'; r.since = now; r.in = players.map(p => p.uid);
        try { await h.arena(r.arena).open({ id: r.id, mode: r.mode, map: r.map, seed: crypto.getRandomValues(new Uint32Array(1))[0], players, tickets, chat: !h.off.chat }); } catch (e) { console.error('arena did not open', e); this.idle(r); this.show(r); return err('failed'); }
        this.show(r); for (const u of r.in) h.pushUser(u); return void h.wake();
      }
    }
  }
  private welcome(r: Fight, by: string, uid: string) { if (r.host === by) r.out = r.out.filter(x => x !== uid); }
  private idle(r: Fight) { r.status = 'lobby'; r.arena = ''; r.tickets = {}; r.in = []; }
  async leave(uid: string) {
    const r = this.of(uid); if (!r) return; const was = r.status === 'playing' && r.in.includes(uid) ? r.arena : ''; r.players = r.players.filter(p => p.uid !== uid); delete r.tickets[uid]; r.in = r.in.filter(x => x !== uid); await this.h.muteFight(uid, r.id); this.h.to(uid, { t: 'fight', room: null });
    if (was) try { await this.h.arena(was).leave(uid); } catch (e) { console.error(e); }
    if (!this.rooms.has(r.code)) return; if (!r.players.length) await this.close(r); else { if (r.host === uid) r.host = r.players[0].uid; this.show(r); } this.h.pushUser(uid);
  }
  async close(r: Fight) {
    this.rooms.delete(r.code); this.keep(r, true); const all = r.in; if (r.status === 'playing') try { await this.h.arena(r.arena).stop(); } catch (e) { console.error(e); }
    for (const p of r.players) { await this.h.muteFight(p.uid, r.id); this.h.to(p.uid, { t: 'fight', room: null }); } for (const u of all) this.h.pushUser(u); this.showAll();
  }
  done(fid: string, rows: Row[]) {
    const r = [...this.rooms.values()].find(x => x.id === fid), h = this.h, winners = rows.filter(x => x.win).length, people = rows.filter(x => x.uid && h.getUser(x.uid));
    if (people.length > 1) {
      for (const x of people) h.sql.exec('INSERT INTO stats VALUES(?,?,1,?,?,?) ON CONFLICT(uid, game) DO UPDATE SET played=played+1, won=won+excluded.won, points=points+excluded.points, best=MAX(best, excluded.best)', x.uid!, 'jhor', x.win ? 1 : 0, x.score, x.score);
      const at = Date.now(), list = rows.map(x => ({ name: x.name, uid: x.uid, score: x.score, kills: x.kills, dmg: x.dmg })), mid = h.sql.exec<{ id: number }>('INSERT INTO matches(game, at, winners, rows) VALUES(?,?,?,?) RETURNING id', 'jhor', at, winners, JSON.stringify(list)).one().id;
      for (const x of people) { h.sql.exec('INSERT OR IGNORE INTO played VALUES(?,?)', x.uid!, mid); h.to(x.uid!, { t: 'match', match: { id: mid, game: 'jhor', at, winners, rows: list }, stats: h.stats(x.uid!) }); }
    }
    if (!r) return; const was = r.in; this.idle(r); this.show(r); for (const u of was) h.pushUser(u);
  }
  /** Rooms nobody looks at any more, and matches whose arena was lost. */
  async tidy(now: number) {
    for (const r of [...this.rooms.values()]) {
      if (r.players.some(p => this.h.here(p.uid)) || r.status === 'playing') r.empty = 0; else r.empty ||= now;
      if (r.empty && now - r.empty > IDLE) await this.close(r); else if (r.status === 'playing' && now - r.since > MATCH_MS[r.mode] + 90_000) { this.idle(r); this.show(r); }
    }
  }
  /** jhor:room:all or jhor:room:3 (a team). Ten people at most, or phones get hot. */
  maySpeak(uid: string, ch: string) { const [, rid, who] = ch.split(':'), r = [...this.rooms.values()].find(x => x.id === rid), p = r?.players.find(x => x.uid === uid); return !!p && (who === 'all' ? this.h.members(ch).length < 10 || this.h.members(ch).some(m => m.uid === uid) : String(p.team) === who); }
  listeners(ch: string) { const [, rid, who] = ch.split(':'), r = [...this.rooms.values()].find(x => x.id === rid); return r ? r.players.filter(p => who === 'all' || String(p.team) === who).map(p => p.uid) : []; }
}
