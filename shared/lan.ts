// Playing by hotspot: the phone of the host is the small server. One room, either a card table or Dead Zone, with the same messages as on the internet, so all screens stay the same.
import { secureRng } from './cards'; import { checkRules, CREW, DUEL, groundOfRules, HEROES, MISSIONS, RULES, type HeroId, type Rules } from './dz/config'; import { checkStyle, type FightDo, type FightView, type Seated } from './dz/lobby'; import { EMOTES } from './dz/road'; import type { Row, Seat } from './dz/match'; import { Referee } from './dz/referee';
import { REACTIONS, type Match, type RoomView, type ToClient, type ToServer, type User } from './protocol'; import { actor, applyAction, botSeat, cleanOpts, comeBack, GAMES, newTable, openHands, runDue, schedule, scoresOf, startGame, viewFor, type GameId, type Opts, type Said, type Table } from './table';
export { AWAY_MS } from './dz/referee'; import { AWAY_MS } from './dz/referee';
/** both sides have to speak the same: raised when a message changes */
export const LAN = 1, LAN_MOST = 10;
export type LanGame = GameId | 'jhor';
/** Who somebody is, without the internet. key: a secret of his phone, so that nobody else can take his place. */
export interface LanMe { id: string; key: string; name: string; color: number; pic: string; style: unknown; lv: number; /** the level before 3.5: what was open then stays open. Phones before 3.5 do not send it, they get what their level had opened in the old way */ keep?: number }
export interface LanPerson { uid: string; here: boolean; ms: number }
export type ToHost = ToServer | { t: 'lanHi'; lan: number; v: string; me: LanMe } | { t: 'lanPing'; ms: number };
export type LanMatch = Match & { key: string; lan: true };
export type FromHost = ToClient | { t: 'lanYou'; host: string; game: LanGame } | { t: 'lanPeople'; list: LanPerson[] } | { t: 'lanPong' } | { t: 'lanHold'; on: boolean; name: string; left: number } | { t: 'lanNo'; code: 'lan_old' | 'lan_new' | 'lan_full' | 'lan_taken' | 'kicked' | 'closed'; v?: string } | { t: 'lanMatch'; match: LanMatch };
export interface Wire { send(m: FromHost): void; close(): void }
interface P { me: LanMe; wire: Wire | null; ms: number; heard: number }
interface Room { id: string; host: string; rules: Rules; players: Seated[]; status: 'lobby' | 'playing'; arena: string; tickets: Record<string, string>; side: Record<string, number>; in: string[]; since: number }
const clean1 = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u200b\u200e\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const abc = 'abcdefghijkmnpqrstuvwxyz23456789', id = (n: number) => Array.from({ length: n }, () => abc[Math.floor(secureRng() * 32)]).join('');
/** the part of a version that must be the same: 3.2.1 and 3.2.4 play together */
export const kin = (v: string) => v.split('.').slice(0, 2).join('.'), older = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
const FACES = Object.keys(HEROES) as HeroId[], NAMES = ['রাজু', 'সুমন', 'টুটুল', 'মিলন', 'রতন', 'বাবু', 'শিমুল', 'পলাশ', 'সোহাগ', 'নয়ন', 'কাজল', 'লিটন', 'মামুন', 'রিপন', 'শাকিল', 'রনি', 'ইমন', 'সজীব', 'আরিফ', 'সাগর', 'আকাশ', 'বৃষ্টি', 'শিউলি', 'লাবণী', 'সুমি', 'মিতু'];
/** a picture is a small JPEG or WebP inside the text, nothing else */
const picOk = (p: unknown) => typeof p === 'string' && p.length < 60_000 && /^data:image\/(jpeg|webp|png);base64,[\w+/=]+$/.test(p) ? p : '';
export const cleanMe = (x: LanMe): LanMe => ({ id: String(x.id).replace(/[^\w-]/g, '').slice(0, 40), key: String(x.key).slice(0, 60), name: clean1(x.name, 24) || '?', color: Math.abs(Math.floor(Number(x.color) || 0)) % 8, pic: picOk(x.pic), lv: Math.max(1, Math.min(100, Math.floor(Number(x.lv) || 1))), keep: Math.max(0, Math.min(100, Math.floor(Number(x.keep ?? x.lv) || 0))), style: checkStyle(x.style, Math.max(1, Number(x.lv) || 1), Number(x.keep ?? x.lv) || 0) });

export class LanHub {
  people = new Map<string, P>(); table: Table | null = null; fight: Room | null = null; ref: Referee | null = null; private out = new Set<string>(); private held = 0; private dead = false; private last = 0; private code: string;
  constructor(code: string, readonly host: string, readonly game: LanGame, private v: string) { this.code = code; }
  // ---- coming and going ----
  /** The first words of somebody. Returns his id, or nothing when he cannot stay. */
  hi(wire: Wire, m: Extract<ToHost, { t: 'lanHi' }>): string | null {
    const no = (code: Extract<FromHost, { t: 'lanNo' }>['code']) => { wire.send({ t: 'lanNo', code, v: this.v }); wire.close(); return null; }; if (this.dead) return no('closed'); if (m.lan !== LAN || kin(m.v) !== kin(this.v)) return no(older(m.v, this.v) ? 'lan_old' : 'lan_new');
    const me = cleanMe(m.me); if (!me.id || this.out.has(me.id)) return no('kicked'); const was = this.people.get(me.id); if (was && was.me.key !== me.key) return no('lan_taken'); if (!was && this.people.size >= LAN_MOST) return no('lan_full');
    if (was) { const w = was.wire; was.wire = wire; was.me = me; was.heard = Date.now(); if (w && w !== wire) w.close(); } else this.people.set(me.id, { me, wire, ms: 0, heard: Date.now() });
    this.to(me.id, { t: 'lanYou', host: this.host, game: this.game }); for (const p of this.people.values()) { this.to(me.id, { t: 'user', user: this.user(p.me.id) }); if (p.me.id !== me.id) this.to(p.me.id, { t: 'user', user: this.user(me.id) }); }
    if (this.game === 'jhor') this.enterFight(me.id); else this.enterTable(me.id); this.showPeople(); if (this.held) this.to(me.id, this.holding()); return me.id;
  }
  user(uid: string): User { const p = this.people.get(uid)!, m = p.me; return { id: uid, name: m.name, bio: '', color: m.color, avatar: 0, online: !!p.wire, lastSeen: 0, playing: null, admin: false, joined: 0, no: ['voice', 'video', 'chat'], pic: m.pic }; }
  to(uid: string, m: FromHost) { const p = this.people.get(uid); if (p?.wire) try { p.wire.send(m); } catch { p.wire = null; } }
  private all(m: FromHost) { for (const u of this.people.keys()) this.to(u, m); }
  showPeople() { const list = [...this.people.values()].map(p => ({ uid: p.me.id, here: !!p.wire, ms: p.ms })); this.all({ t: 'lanPeople', list }); }
  /** the line broke: his place stays */
  lost(uid: string, wire: Wire) { const p = this.people.get(uid); if (!p || p.wire !== wire) return; p.wire = null; for (const q of this.people.keys()) if (q !== uid) this.to(q, { t: 'user', user: this.user(uid) }); this.showPeople(); if (this.table) this.showTable(); }
  /** he left, or was sent away */
  go(uid: string, code?: 'kicked') { const p = this.people.get(uid); if (!p || uid === this.host) return; if (code) this.out.add(uid); this.leaveTable(uid); this.leaveFight(uid); if (code) this.to(uid, { t: 'lanNo', code }); p.wire?.close(); this.people.delete(uid); this.showPeople(); }
  close() { if (this.dead) return; this.dead = true; this.ref?.close(); for (const [u, p] of this.people) if (u !== this.host) { this.to(u, { t: 'lanNo', code: 'closed' }); p.wire?.close(); } this.people.clear(); this.table = null; this.fight = null; }
  // ---- the host is away ----
  private holding(): FromHost { return { t: 'lanHold', on: !!this.held, name: this.people.get(this.host)?.me.name ?? '', left: this.held ? Math.max(0, Math.ceil((AWAY_MS - (Date.now() - this.held)) / 1000)) : 0 }; }
  hold(on: boolean) { if (on === !!this.held || this.dead) return; const now = Date.now(); if (on) this.held = now; else { const d = now - this.held; this.held = 0; if (this.table?.due) this.table.due += d; } this.ref?.hold(on, this.people.get(this.host)?.me.name ?? ''); this.all(this.holding()); if (!on && this.table) this.showTable(); }
  // ---- time ----
  tick() {
    const now = Date.now(); if (this.dead) return; const t = this.table;
    // Whoever has said nothing for a while is not there, even if the line looks open. After my own sleep everybody gets a new chance.
    if (now - this.last > 2000) for (const p of this.people.values()) p.heard = now; this.last = now; for (const [u, p] of this.people) if (p.wire && u !== this.host && now - p.heard > 7000) { const w = p.wire; this.lost(u, w); w.close(); }
    if (this.held) { if (now - this.held > AWAY_MS && t?.status === 'playing') { this.held = 0; this.endTable(); this.all(this.holding()); } return; }
    if (t?.status === 'playing' && t.due <= now) { try { if (runDue(t, secureRng, now, u => !!this.people.get(u)?.wire).over) this.tableDone(t); } catch (e) { console.error('table broke', e); this.endTable(); } this.showTable(); }
  }
  // ---- what they say ----
  hear(uid: string, m: ToHost) {
    const p = this.people.get(uid); if (!p || this.dead) return; p.heard = Date.now(); if (m.t === 'lanPing') { this.ref?.alive(uid); const was = p.ms; p.ms = Math.max(0, Math.min(9999, Number(m.ms) || 0)); this.to(uid, { t: 'lanPong' }); if (Math.abs(was - p.ms) > 25) this.showPeople(); return; }
    if (m.t === 'dz') { if (m.do === 'style') { p.me.style = checkStyle(m.style, p.me.lv, p.me.keep); const q = this.fight?.players.find(x => x.uid === uid); if (q && this.fight!.status === 'lobby') { q.style = checkStyle(m.style, q.lv, p.me.keep); this.showFight(); } } return; }
    if (m.t === 'fight') return this.onFight(uid, m); if (m.t === 'leave' && uid !== this.host) return this.go(uid); if (this.table) this.onTable(uid, m as ToServer, this.table);
  }
  // ---- cards ----
  open(opts: Partial<Opts>) { if (this.game === 'jhor') return; this.table = newTable(this.code, this.game, { watch: true, ...opts, open: true }, this.host, this.people.get(this.host)!.me.name, id(8)); this.showTable(); }
  private view(t: Table, uid: string): RoomView { const { state: _s, out: _o, ...rest } = t, mySeat = t.seats.findIndex(s => s.uid === uid); return structuredClone({ ...rest, mySeat, view: viewFor(t, mySeat), hands: mySeat < 0 ? openHands(t) : null }); }
  private inside(t: Table) { return [...t.seats.flatMap(s => s.uid ?? []), ...t.watchers]; }
  private showTable() { const t = this.table; if (t) for (const u of this.inside(t)) this.to(u, { t: 'room', room: this.view(t, u), now: Date.now() }); }
  private enterTable(uid: string) {
    const t = this.table; if (!t) return; if (this.inside(t).includes(uid)) { comeBack(t, uid, Date.now()); return this.showTable(); }
    const me = { uid, name: this.people.get(uid)!.me.name, tutor: false, away: false }, bot = t.hold ? t.hold.seat : t.seats.findIndex(s => !s.uid); if (t.status === 'lobby' && t.seats.length < GAMES[t.game].max) t.seats.push(me); else if (bot >= 0) { t.seats[bot] = me; if (t.hold) { t.hold = null; schedule(t, Date.now()); } } else t.watchers.push(uid); this.showTable();
  }
  private leaveTable(uid: string) {
    const t = this.table; if (!t) return; t.watchers = t.watchers.filter(x => x !== uid); t.wants = t.wants.filter(w => w.uid !== uid); const i = t.seats.findIndex(s => s.uid === uid);
    if (i >= 0) { if (t.status === 'playing') { const name = t.seats[i].name; t.seats[i] = botSeat(t); if (t.seats.some(s => s.uid)) { t.hold = { seat: i, name }; schedule(t, Date.now()); } } else { t.seats.splice(i, 1); for (const w of t.wants) w.seat = -1; } } this.to(uid, { t: 'room', room: null, now: Date.now() }); this.showTable();
  }
  /** the host did not come back: the scores so far count */
  private endTable() { const t = this.table; if (!t?.state) return; const sc = scoresOf(t.state), rows = t.seats.map((s, i) => ({ name: s.name, uid: s.uid, score: sc[i]! })).sort((a, b) => b.score - a.score); t.result = { id: Date.now(), rows, winners: rows.filter(r => r.score === rows[0]!.score).length }; t.status = 'lobby'; t.state = null; t.due = 0; t.hold = null; this.tableDone(t); this.showTable(); }
  private tableDone(t: Table) { const r = t.result!; this.record({ game: t.game, rows: r.rows, winners: r.winners }); }
  private record(x: Pick<Match, 'game' | 'rows' | 'winners'>) { const match: LanMatch = { id: -Date.now(), at: Date.now(), key: id(16), lan: true, ...x }; for (const r of x.rows) if (r.uid) this.to(r.uid, { t: 'lanMatch', match }); }
  private onTable(uid: string, m: ToServer, t: Table) {
    const now = Date.now(), seat = t.seats.findIndex(s => s.uid === uid), boss = t.host === uid, err = (code: string) => this.to(uid, { t: 'err', code }), show = () => this.showTable();
    switch (m.t) {
      case 'opts': { if (!boss) return; const o = cleanOpts(t.game, { ...t.opts, ...m.opts }); t.opts = t.status === 'lobby' ? o : { ...t.opts, watch: o.watch }; if (!t.opts.watch) for (const w of [...t.watchers]) { t.watchers = t.watchers.filter(x => x !== w); this.to(w, { t: 'room', room: null, now }); } return show(); }
      case 'join': return this.enterTable(uid); case 'bot': if (boss && t.status === 'lobby' && t.seats.length < GAMES[t.game].max) { t.seats.push(botSeat(t)); show(); } return;
      case 'kick': { const s = t.seats[m.seat]; if (!s || !boss || s.uid === uid || (t.status !== 'lobby' && !s.uid)) return; if (s.uid) return this.go(s.uid, 'kicked'); t.seats.splice(m.seat, 1); for (const w of t.wants) w.seat = -1; return show(); }
      case 'resume': if (seat >= 0 && t.hold) { t.hold = null; schedule(t, now); show(); } return; case 'start': if (boss && t.status === 'lobby') { startGame(t, secureRng, now); show(); } return;
      case 'act': if (this.held || seat < 0 || !applyAction(t, seat, m.a, now, secureRng)) return; t.seats[seat].away = false; return show(); case 'tutor': if (seat >= 0) { t.seats[seat].tutor = !!m.on; show(); } return;
      case 'react': if (REACTIONS.includes(m.e)) for (const u of this.inside(t)) this.to(u, { t: 'react', seat, uid, e: m.e }); return; case 'say': { const text = clean1(m.text, 200); if (!text) return; const said: Said = { id: now * 100 + Math.floor(secureRng() * 100), uid, text, at: now }; t.said = [...t.said, said].slice(-40); for (const u of this.inside(t)) this.to(u, { t: 'said', said }); return; }
      case 'askPlay': { if (seat >= 0 || !t.watchers.includes(uid)) return; const i = t.seats[m.seat] ? m.seat : -1; if (i >= 0 && t.seats[i].uid === t.host) return err('host_seat'); t.wants = [...t.wants.filter(w => w.uid !== uid), { uid, seat: i }].slice(-20); return show(); }
      case 'letPlay': {
        const w = t.wants.find(x => x.uid === m.uid); if (!w || !boss) return; if (!m.ok) { t.wants = t.wants.filter(x => x !== w); this.to(w.uid, { t: 'err', code: 'want_no' }); return show(); } const pick = Number.isInteger(m.seat) ? m.seat! : w.seat, bot = t.seats.findIndex(s => !s.uid), i = t.seats[pick] ? pick : t.hold ? t.hold.seat : t.status === 'lobby' && t.seats.length < GAMES[t.game].max ? t.seats.length : bot; if (i < 0) return err('pick_seat'); if (t.seats[i]?.uid === t.host) return err('host_seat');
        const was = t.seats[i]?.uid ?? null, held = t.hold?.seat === i; t.watchers = t.watchers.filter(x => x !== w.uid); t.wants = t.wants.filter(x => x !== w).map(x => x.seat === i ? { ...x, seat: -1 } : x); t.seats[i] = { uid: w.uid, name: this.people.get(w.uid)?.me.name ?? '', tutor: false, away: !this.people.get(w.uid)?.wire }; if (held) t.hold = null; if (was) { if (t.opts.watch) t.watchers.push(was); else this.to(was, { t: 'room', room: null, now }); this.to(was, { t: 'err', code: 'swapped', name: t.seats[i].name }); } if (t.state && (held || (!t.hold && actor(t.state) === i))) schedule(t, now); return show();
      }
    }
  }
  // ---- Dead Zone ----
  openFight(rules: Partial<Rules>) { const f: Room = { id: id(8), host: this.host, rules: checkRules({ ...RULES, ...rules, size: 'custom' }), players: [], status: 'lobby', arena: '', tickets: {}, side: {}, in: [], since: 0 }; this.fight = f; this.enterFight(this.host); }
  private places(f: Room) { return f.rules.side || DUEL.most; }
  private free(f: Room) { if (f.rules.mode !== 'all') { const n = [0, 1].map(t => f.players.filter(p => p.team === t && !p.sit).length), t = n[0]! <= n[1]! ? 0 : 1; return n[t]! >= this.places(f) ? -1 : t; } for (let t = 0; ; t++) if (!f.players.some(p => p.team === t && !p.sit)) return t; }
  private two(f: Room) { const n = [0, 0], most = this.places(f); for (const p of f.players) { if (p.sit) continue; let t = p.team === 1 ? 1 : p.team === 0 ? 0 : n[0]! <= n[1]! ? 0 : 1; if (n[t]! >= most) t = 1 - t; if (n[t]! >= most) { p.sit = true; continue; } p.team = t; n[t]!++; } }
  private enterFight(uid: string) { const f = this.fight; if (!f) return; if (!f.players.some(p => p.uid === uid)) { const m = this.people.get(uid)!.me, t = this.free(f), lv = m.lv; f.players.push({ uid, team: Math.max(0, t), ready: false, style: checkStyle(m.style, lv, m.keep), lv, sit: t < 0 }); } this.showFight(); }
  private showFight() { const f = this.fight; if (!f) return; for (const p of f.players) { const v: FightView = { id: f.id, code: this.code, host: f.host, kind: 'custom', rules: f.rules, open: false, status: f.status, uids: f.players.map(q => q.uid), players: f.players, arena: f.status === 'playing' && f.tickets[p.uid] ? `/arena/${f.arena}?k=${f.tickets[p.uid]}` : null, voice: '', since: f.since, found: 0, left: 0 }; this.to(p.uid, { t: 'fight', room: structuredClone(v) }); } }
  private leaveFight(uid: string) { const f = this.fight; if (!f) return; if (f.in.includes(uid)) this.ref?.leave(uid); f.players = f.players.filter(p => p.uid !== uid); delete f.tickets[uid]; f.in = f.in.filter(x => x !== uid); this.to(uid, { t: 'fight', room: null }); this.showFight(); }
  private onFight(uid: string, m: FightDo) {
    const f = this.fight; if (!f) return; const boss = f.host === uid, lobby = f.status === 'lobby', me = f.players.find(p => p.uid === uid), err = (code: string) => this.to(uid, { t: 'err', code }), show = () => this.showFight(); if (!me) return;
    switch (m.do) {
      case 'leave': if (f.in.includes(uid) && f.status === 'playing') { this.ref?.leave(uid); f.in = f.in.filter(x => x !== uid); delete f.tickets[uid]; if (uid !== this.host) return this.go(uid); return show(); } if (uid !== this.host) this.go(uid); return;
      case 'set': { if (!boss || !lobby || !m.rules) return; const was = f.rules; f.rules = { ...checkRules({ ...f.rules, ...m.rules }), size: 'custom' }; if (f.rules.mode !== 'all' && (was.mode === 'all' || was.side !== f.rules.side)) this.two(f); return show(); }
      case 'team': { const t = Number(m.team), two = f.rules.mode !== 'all', who = typeof m.uid === 'string' && boss ? f.players.find(p => p.uid === m.uid) : me; if (!who || !lobby || !Number.isInteger(t) || t < 0 || t > (two ? 1 : 49) || (who.team === t && !who.sit)) return; if (f.players.filter(x => x.team === t && !x.sit).length >= (two ? this.places(f) : 10)) return err('team_full'); who.team = t; who.sit = false; if (who !== me) who.ready = false; return show(); }
      case 'mix': { if (!boss || !lobby || f.rules.mode === 'all') return; const l = f.players.filter(p => !p.sit); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(secureRng() * (i + 1)); [l[i], l[j]] = [l[j]!, l[i]!]; } const first = secureRng() < 0.5 ? 0 : 1; l.forEach((p, i) => { p.team = (i + first) % 2; }); return show(); }
      case 'swap': if (!boss || !lobby || f.rules.mode === 'all') return; for (const p of f.players) if (!p.sit) p.team = 1 - p.team; f.rules.names = [f.rules.names[1], f.rules.names[0]]; return show();
      case 'sit': if (!lobby || (m.on && !f.rules.watch)) return; if (!m.on) { const t = this.free(f); if (t < 0) return err('team_full'); me.team = t; } me.sit = !!m.on; return show();
      case 'ready': if (lobby) { me.ready = !!m.on; show(); } return; case 'kick': if (boss && m.uid !== uid) this.go(m.uid, 'kicked'); return;
      case 'say': { const text = clean1(m.text, 120); if (text) for (const p of f.players) this.to(p.uid, { t: 'fightSay', uid, text }); return; } case 'emo': if (Number.isInteger(m.i) && m.i >= 0 && m.i < EMOTES.length) for (const p of f.players) this.to(p.uid, { t: 'fightSay', uid, emo: m.i }); return;
      case 'start': if (boss && lobby) this.startFight(f, err); return;
    }
  }
  private startFight(f: Room, err: (code: string) => void) {
    const here = f.players.filter(p => this.people.get(p.uid)?.wire), play = here.filter(p => !p.sit), R = f.rules, M = MISSIONS[R.mission], two = R.mode !== 'all'; if (here.some(p => p.uid !== f.host && !p.ready)) return err('not_ready'); if (!play.length || (!M.pve && !R.bots && new Set(play.map(p => p.team)).size < 2)) return err('need_two');
    const seats: Seat[] = [], tickets: Record<string, number> = {}, names = [...(groundOfRules(R) ? CREW : []), ...[...NAMES].sort(() => secureRng() - 0.5)], people = play.length, bot = (team: number) => seats.push({ slot: seats.length, uid: null, name: names[Math.max(0, seats.length - people) % names.length]!, team, bot: true, lv: 1 + Math.floor(secureRng() * 20), style: { hero: FACES[Math.floor(secureRng() * FACES.length)]!, topC: [0x9a3b2e, 0x4d7a3a, 0x2f7d78, 0x3a5f94, 0x8f8f86, 0xc06a2c][Math.floor(secureRng() * 6)]!, skin: 1 + Math.floor(secureRng() * 4) } }); f.tickets = {}; f.side = {}; f.in = [];
    const person = (p: Seated, t: number) => { const k = id(20), slot = seats.length; seats.push({ slot, uid: p.uid, name: this.people.get(p.uid)!.me.name, team: p.sit ? 90 + slot : t, bot: false, lv: p.lv, style: p.style, ...(p.sit && { sit: true }) }); f.tickets[p.uid] = k; tickets[k] = slot; f.in.push(p.uid); };
    if (two) { for (const p of here) person(p, p.team); const have = [0, 1].map(t => play.filter(p => p.team === t).length), want = R.side || Math.max(...have); if (R.bots) for (const t of [0, 1]) for (let i = have[t]!; i < want; i++) bot(t); for (const s of seats) if (s.team < 2) s.style = { ...s.style, topC: DUEL.cloth[s.team]! }; }
    else if (M.pve) { for (const p of here) person(p, 0); if (R.bots) while (seats.length < 4) bot(0); }
    else { const ids = [...new Set(play.map(p => p.team))].sort((a, b) => a - b); for (const p of here) person(p, ids.indexOf(p.team)); let team = ids.length; const size = Math.max(1, ...ids.map(t => play.filter(p => p.team === t).length)); /* as many as in practice, that is what one phone carries: the referee itself needs 0.2 % of a core with 15 fighters */ if (R.bots) while (seats.length + size <= 20) { for (let i = 0; i < size; i++) bot(team); team++; } }
    f.arena = id(12); f.status = 'playing'; f.since = Date.now(); for (const p of f.players) p.ready = false; this.ref?.close(); const arena = f.arena; this.ref = new Referee({ id: arena, seed: Math.floor(secureRng() * 4294967296), rules: R, seats, tickets }, rows => this.fightDone(arena, rows)); this.showFight();
  }
  private fightDone(arena: string, rows: Row[]) { const f = this.fight; if (!f || f.arena !== arena) return; f.status = 'lobby'; f.arena = ''; f.tickets = {}; f.in = []; f.since = 0; this.showFight(); /* everybody who was there, and the best stand-ins up to twelve */ const best = [...rows].sort((a, b) => a.place - b.place || b.kills - a.kills), people = best.filter(r => r.uid), keep = new Set([...new Set([...people, ...best])].slice(0, 12)), l = best.filter(r => keep.has(r)); if (people.length) this.record({ game: 'jhor', rows: l.map(r => ({ name: r.name, uid: r.uid, score: r.score, kills: r.kills, dmg: r.dmg })), winners: l.filter(r => r.win).length }); }
  /** the match ends because the host ended it, or could not open it */
  stopFight() { this.ref?.stop(); const f = this.fight; if (f?.status === 'playing' && !this.ref?.m) this.fightDone(f.arena, []); }
}
