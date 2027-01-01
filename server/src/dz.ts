// Dead Zone: parties, the search for opponents, custom rooms, and what accounts have reached. A match itself runs in its own object, see arena.ts.
import { bn, L } from '../../shared/cards';
import { checkRules, CREW, dayOf, DUEL, duelled, FIVE, goalsOf, groundOfRules, isBera, HEROES, levelOf, MISSIONS, PLACES, rankOf, RULES, season, SIZES, squadRules, type HeroId, type Rules, type Style } from '../../shared/dz/config';
import type { Row, Seat } from '../../shared/dz/match';
import { checkStyle, NEW_CARD, ROOM_MAX, type BoardRow, type Card, type DzDo, type FightDo, type FightInfo, type FightView, type Mine, type NowRow, type Seated } from '../../shared/dz/lobby';
import { checkFace, EMOTES, mayUse, takeOver } from '../../shared/dz/road';
import { dmId, isGroup, type ToClient } from '../../shared/protocol';
import { clean, id, type Hub } from './index';

interface Fight { id: string; code: string; host: string; kind: 'squad' | 'custom'; rules: Rules; open: boolean; status: 'lobby' | 'finding' | 'playing'; players: Seated[]; out: string[]; arena: string; tickets: Record<string, string>; in: string[] /* who plays the running match */; side: Record<string, number>; since: number; empty: number; /** who called whom, until he comes or says later */ asks?: { by: string; to: string; at: number }[] }
/** the oldest generation that can play by these rules: two teams came with 3.2, the small grounds with 4.0, Call Off Bera with 4.1, its four grounds with 4.2 */
const needs = (r: Rules) => isBera(r) ? 9 : groundOfRules(r) ? 7 : r.mode !== 'all' ? 2 : 1;
const IDLE = 10 * 60_000, ALONE = 7000, TOGETHER = 14_000, LONGEST = 30 * 60_000, AGAIN = 25_000 /* the same friend is called again after this at the earliest */;
export const DZ_TABLES = 'CREATE TABLE IF NOT EXISTS dz(uid TEXT PRIMARY KEY, d TEXT, xp INT DEFAULT 0, rp INT DEFAULT 0, season INT DEFAULT 0, wins INT DEFAULT 0, kills INT DEFAULT 0);';
const BOTS = ['রাজু', 'সুমন', 'টুটুল', 'মিলন', 'রতন', 'বাবু', 'শিমুল', 'পলাশ', 'জুয়েল', 'সোহাগ', 'নয়ন', 'কাজল', 'লিটন', 'মামুন', 'রিপন', 'শাকিল', 'হাসান', 'রনি', 'ইমন', 'সজীব', 'তারেক', 'আরিফ', 'ফাহিম', 'নাঈম', 'সাগর', 'আকাশ', 'বিপ্লব', 'হিমেল', 'রুবেল', 'মুন্না', 'ঝর্ণা', 'বৃষ্টি', 'শিউলি', 'চাঁদনী', 'লাবণী', 'পাখি', 'রিমা', 'সুমি', 'মিতু', 'নিশি', 'আঁখি', 'পারুল', 'জবা', 'বেলী', 'কলি', 'রূপা', 'তমা', 'দোলা', 'ঊর্মি', 'কেয়া'];
const FACES = Object.keys(HEROES) as HeroId[], rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n, botStyle = (): Style => { const C = [0x9a3b2e, 0x4d7a3a, 0x2f7d78, 0x3a5f94, 0x8f8f86, 0x4a4a4c, 0xc06a2c, 0xe8e2d4]; return { hero: FACES[rnd(FACES.length)], topC: C[rnd(8)], lowC: C[rnd(8)], skin: 1 + rnd(4), bag: rnd(5), chute: rnd(6) }; };
export class Fights {
  rooms = new Map<string, Fight>(); private look: ReturnType<typeof setTimeout> | null = null;
  constructor(private h: Hub) {}
  private keep(r: Fight, gone = false) { this.h.keep(`f:${r.code}`, gone ? null : r); }
  arenaOf(uid: string) { const r = this.of(uid); return r?.status === 'playing' && r.tickets[uid] ? r.arena : ''; }
  sitsIn(uid: string, code: string) { return !!this.rooms.get(code)?.players.some(p => p.uid === uid); }
  of(uid: string) { return [...this.rooms.values()].find(r => r.players.some(p => p.uid === uid)) ?? null; }
  playing(uid: string) { const r = this.of(uid); return !!r && r.status === 'playing' && r.in.includes(uid); }
  private info(r: Fight, uid: string): FightInfo { const inside = r.players.some(p => p.uid === uid); return { id: r.id, code: inside || this.h.isAdmin(uid) ? r.code : '', host: r.host, kind: r.kind, rules: r.rules, open: r.open, status: r.status, uids: r.players.map(p => p.uid) }; }
  view(r: Fight, uid: string): FightView { const g = r.status === 'finding' ? this.group(r) : [], first = g.length ? Math.min(...g.map(x => x.since)) : 0; return { ...this.info(r, uid), players: r.players, arena: r.status === 'playing' && r.tickets[uid] ? `/arena/${r.arena}?k=${r.tickets[uid]}` : null, voice: r.status === 'playing' && uid in r.side ? `dz:${r.arena}:${r.side[uid]}` : `dz:${r.id}:all`, since: r.since, found: g.reduce((n, x) => n + x.players.length, 0), left: first ? Math.max(0, first + this.wait(g) - Date.now()) : 0 }; }
  list(uid: string) { const pals = new Set(this.h.social.friends(uid)), boss = this.h.isAdmin(uid); return [...this.rooms.values()].filter(r => boss || r.open || r.players.some(p => p.uid === uid || pals.has(p.uid))).map(r => this.info(r, uid)); }
  private users(l: { uids: string[] }[]) { return this.h.social.users([...new Set(l.flatMap(r => r.uids))]); }
  greet(uid: string, send: (m: ToClient) => void, other: boolean) { const list = this.list(uid), r = this.of(uid); send({ t: 'fights', list, users: this.users(list) }); if (r) { r.empty = 0; send({ t: 'fight', room: { ...this.view(r, uid), other }, users: this.users([{ uids: r.players.map(p => p.uid) }]) }); } }
  private show(r: Fight, list = true) { this.keep(r); const users = this.users([{ uids: r.players.map(p => p.uid) }]); for (const p of r.players) this.h.to(p.uid, { t: 'fight', room: this.view(r, p.uid), users }); if (list) this.showAll(); }
  showAll() { for (const u of this.h.awake()) { const list = this.list(u); this.h.to(u, { t: 'fights', list, users: this.users(list) }); } }
  /** What travels in an inbox. */
  has(code: string) { return this.rooms.has(code); }
  private seated(uid: string, team: number): Seated { const c = this.card(uid), lv = levelOf(c.xp).lv; return { uid, team, ready: false, style: checkStyle(c.style, lv, c.keep), lv, sit: false }; }

  async handle(uid: string, m: FightDo, err: (code: string, name?: string) => void) {
    const h = this.h, r = this.of(uid), boss = !!r && r.host === uid, lobby = r?.status === 'lobby', me = r?.players.find(p => p.uid === uid);
    switch (m.do) {
      case 'make': {
        if (h.off.games || h.off.zone) return err('off_games'); if (m.kind !== 'squad' && m.kind !== 'custom') return; h.leaveRoom(uid); await this.leave(uid);
        let code: string; do code = String(10000 + rnd(90000)); while (this.rooms.has(code)); const asked = checkRules({ ...RULES, ...m.rules, ...(m.kind === 'custom' && { size: 'custom' as const }) }), rules = m.kind === 'custom' ? asked : squadRules(asked); if (h.lowest(new Set([uid])) < needs(rules)) return err('need_update');
        const f: Fight = { id: id(8), code, host: uid, kind: m.kind, rules, open: !!m.open, status: 'lobby', players: [this.seated(uid, 0)], out: [], arena: '', tickets: {}, in: [], side: {}, since: 0, empty: 0 }; this.rooms.set(code, f); return this.show(f);
      }
      case 'join': {
        if (h.blocked(`code:${uid}`, 20)) return err('too_many'); const f = this.rooms.get(String(m.code)); if (!f) { h.fail(`code:${uid}`); return err('no_table'); }
        if (f === r) return this.show(f, false); if (f.out.includes(uid)) return err('shut_out'); if (m.ask && f.status === 'playing') return err('fight_busy'); if (m.ask && f.players.length >= this.most(f)) return err('fight_full'); if (f.players.length >= ROOM_MAX[f.kind]) return err('fight_full'); if (h.lowest(new Set([uid])) < needs(f.rules)) return err('need_update'); if (f.kind === 'custom' && f.rules.mode !== 'all' && !f.rules.watch && f.players.filter(p => !p.sit).length >= 2 * this.places(f)) return err('fight_full');
        h.leaveRoom(uid); await this.leave(uid); if (f.status === 'finding') this.idle(f); const t = f.kind === 'custom' ? this.free(f) : 0, q = this.seated(uid, Math.max(0, t)); q.sit = t < 0; f.players.push(q); f.empty = 0; this.answer(f, uid, true); return this.show(f);
      }
      case 'later': { const f = this.rooms.get(String(m.code)); if (f) { this.answer(f, uid, false); this.keep(f); } return; }
      case 'leave': return this.leave(uid);
      case 'set': if (!r || !boss || !lobby) return; if (m.rules && typeof m.rules === 'object') { const was = r.rules; r.rules = checkRules({ ...r.rules, ...m.rules }); if (r.kind === 'custom') r.rules.size = 'custom'; else r.rules = squadRules(r.rules); if (r.rules.mode !== 'all') { if (h.lowest(new Set(r.players.map(p => p.uid))) < needs(r.rules)) { r.rules = was; return err('old_app'); } if (r.kind === 'custom' && (was.mode === 'all' || was.side !== r.rules.side)) this.two(r); } } if (typeof m.open === 'boolean') r.open = m.open; return this.show(r);
      case 'team': { const t = Number(m.team), two = !!r && r.rules.mode !== 'all', who = typeof m.uid === 'string' && boss ? r!.players.find(p => p.uid === m.uid) : me; if (!r || !who || !lobby || r.kind !== 'custom' || !Number.isInteger(t) || t < 0 || t > (two ? 1 : 49)) return; if (who.team === t && !who.sit) return; if (r.players.filter(x => x.team === t && !x.sit).length >= (two ? this.places(r) : 10)) return err('team_full'); who.team = t; who.sit = false; if (who !== me) who.ready = false; return this.show(r, false); }
      case 'mix': { if (!r || !boss || !lobby || r.rules.mode === 'all') return; const l = r.players.filter(p => !p.sit); for (let i = l.length - 1; i > 0; i--) { const j = rnd(i + 1); [l[i], l[j]] = [l[j]!, l[i]!]; } const first = rnd(2); l.forEach((p, i) => { p.team = (i + first) % 2; }); return this.show(r, false); }
      case 'swap': if (!r || !boss || !lobby || r.rules.mode === 'all') return; for (const p of r.players) if (!p.sit) p.team = 1 - p.team; r.rules.names = [r.rules.names[1], r.rules.names[0]]; return this.show(r, false);
      case 'sit': if (!r || !me || !lobby || r.kind !== 'custom' || (m.on && !r.rules.watch)) return; if (!m.on && r.rules.mode !== 'all') { const t = this.free(r); if (t < 0) return err('team_full'); me.team = t; } me.sit = !!m.on; return this.show(r, false);
      case 'ready': if (!r || !me || !lobby) return; me.ready = !!m.on; return this.show(r, false);
      case 'lead': if (!r || !boss || !r.players.some(p => p.uid === m.uid)) return; r.host = m.uid; return this.show(r);
      case 'kick': { const f = h.isAdmin(uid) ? this.of(m.uid) : r; if (!f || !(f.host === uid || h.isAdmin(uid)) || m.uid === uid || !f.players.some(p => p.uid === m.uid)) return; f.out.push(m.uid); await this.leave(m.uid); return h.to(m.uid, { t: 'err', code: 'kicked' }); }
      case 'close': { const f = [...this.rooms.values()].find(x => x.id === m.id); if (!f || !(f.host === uid || h.isAdmin(uid))) return; for (const p of f.players) if (p.uid !== uid) h.to(p.uid, { t: 'err', code: 'closed' }); return this.close(f); }
      case 'share': { if (!r || !Array.isArray(m.convs)) return; let n = 0; for (const conv of [...new Set(m.convs.map(String))].slice(0, 60)) if (h.canSend(uid, conv)) { if (!isGroup(conv)) this.welcome(r, uid, conv.split(':').find(x => x !== uid)!); await h.post(conv, uid, r.code, 'invite'); n++; } return n ? h.to(uid, { t: 'ok', code: 'shared' }) : undefined; }
      case 'invite': {
        if (!r || m.uid === uid || !h.getUser(m.uid) || h.social.barred(uid, m.uid) || r.players.some(p => p.uid === m.uid)) return; const pal = h.canSend(uid, dmId(uid, m.uid)), now = Date.now(); if (!pal && !h.isAdmin(uid)) return;
        if (r.asks?.some(a => a.by === uid && a.to === m.uid && now - a.at < AGAIN)) return; this.welcome(r, uid, m.uid); if (boss && lobby && r.kind === 'squad' && r.rules.size === 'solo') { r.rules.size = 'squad'; this.show(r); } /* nobody is called into a team of one */
        r.asks = [...(r.asks ?? []).filter(a => now - a.at < LONGEST && !(a.by === uid && a.to === m.uid)), { by: uid, to: m.uid, at: now }]; this.keep(r);
        if (h.accountOf(m.uid).games) h.to(m.uid, { t: 'dzAsk', ask: { by: uid, code: r.code, what: this.what(r), n: r.players.length, most: this.most(r), at: now }, user: h.getUser(uid)! });
        if (pal) return h.post(dmId(uid, m.uid), uid, r.code, 'invite'); h.social.note(m.uid, 'invite', uid, r.code, 'jhor', L(`${this.game(r).bn} খেলতে ডাকছে, রুম ${bn(r.code)}`, `Invites you to ${this.game(r).en}, room ${r.code}`)); return;
      }
      case 'say': { const text = String(m.text ?? '').trim().slice(0, 120); if (!r || !me || !text || h.off.chat) return; for (const p of r.players) h.to(p.uid, { t: 'fightSay', uid, text }); return; }
      case 'emo': if (r && me && Number.isInteger(m.i) && m.i >= 0 && m.i < EMOTES.length && (() => { const c = this.card(uid); return mayUse('emote', m.i, levelOf(c.xp).lv, c.keep); })()) for (const p of r.players) h.to(p.uid, { t: 'fightSay', uid, emo: m.i }); return;
      case 'cancel': if (!r || r.status !== 'finding' || !me) return; { const g = this.group(r).filter(x => x !== r); this.idle(r); this.show(r); for (const x of g) this.show(x, false); } return;
      case 'start': {
        if (!r || !boss || !lobby) return; if (h.off.games || h.off.zone) return err('off_games'); const here = r.players.filter(p => h.here(p.uid)); if (!here.length) return; if (here.some(p => p.uid !== uid && !p.ready)) return err('not_ready');
        if (r.kind === 'custom') { const play = here.filter(p => !p.sit); if (!play.length) return err('need_two'); if (r.rules.mode !== 'all') { if (h.lowest(new Set(here.map(p => p.uid))) < needs(r.rules)) return err('old_app'); if (!r.rules.bots && new Set(play.map(p => p.team)).size < 2) return err('need_two'); return this.begin([r], err); } if (!MISSIONS[r.rules.mission].pve && !r.rules.bots && new Set(play.map(p => p.team)).size < 2) return err('need_two'); return this.begin([r], err); }
        if (MISSIONS[r.rules.mission].pve) return this.begin([r], err); if (here.length > this.most(r)) return err('too_many_team'); if (h.lowest(new Set(here.map(p => p.uid))) < needs(r.rules)) return err('old_app'); r.status = 'finding'; r.since = Date.now(); for (const x of this.group(r)) this.show(x, x === r); this.watch(); return;
      }
    }
  }
  /** parties that look for the same kind of match */
  /** on the small grounds all search together, whichever ground and mode they chose: who has waited longest decides */
  private group(r: Fight) { return [...this.rooms.values()].filter(x => x.status === 'finding' && !!groundOfRules(x.rules) === !!groundOfRules(r.rules) && isBera(x.rules) === isBera(r.rules) && x.rules.mission === r.rules.mission && x.rules.size === r.rules.size).sort((a, b) => a.since - b.since); }
  private wait(g: Fight[]) { return g.length > 1 ? TOGETHER : ALONE; }
  private watch() { if (this.look) return; const f = () => { this.look = null; void this.match().catch(e => console.error('match', e)).then(() => { if ([...this.rooms.values()].some(r => r.status === 'finding')) this.watch(); }); }; this.look = setTimeout(f, 1000); }
  async match() {
    const now = Date.now(), seen = new Set<Fight>(); for (const r of [...this.rooms.values()]) { if (r.status !== 'finding' || seen.has(r)) continue; const g = this.group(r), five = !!groundOfRules(r.rules), cap = five ? 2 * FIVE : MISSIONS[r.rules.mission].fighters; g.forEach(x => seen.add(x)); const all = g.reduce((n, x) => n + x.players.length, 0); if (now - g[0].since < this.wait(g) && all < cap) continue; const go: Fight[] = []; let n = 0; const sides = five ? this.sides(g) : null; if (sides) { go.push(...sides.flat()); for (const x of go) x.rules = { ...g[0].rules }; } else for (const x of g) if (n + x.players.length <= cap) { go.push(x); n += x.players.length; } await this.begin(go, code => { for (const x of go) for (const p of x.players) this.h.to(p.uid, { t: 'err', code }); }, sides); }
  }
  /** parties stay together: each goes to the side with fewer people, if it still fits there */
  private sides(g: Fight[]): [Fight[], Fight[]] { const o: [Fight[], Fight[]] = [[], []], n = [0, 0]; for (const x of g) { const k = x.players.length, t = n[0]! <= n[1]! ? 0 : 1; if (n[t]! + k > FIVE) continue; o[t]!.push(x); n[t]! += k; } return o; }
  /** Puts people, and bots where people are missing, into one match. */
  private async begin(go: Fight[], err: (code: string) => void, five: [Fight[], Fight[]] | null = null) {
    const h = this.h, first = go[0], R = first.rules, M = MISSIONS[R.mission], now = Date.now(), arena = id(16), seats: Seat[] = [], tickets: Record<string, number> = {}; let team = 0; const names = [...BOTS].sort(() => rnd(3) - 1); if (groundOfRules(R)) names.unshift(...CREW); let called = 0; const bot = (t: number) => seats.push({ slot: seats.length, uid: null, name: names[called++ % names.length], team: t, bot: true, lv: 1 + rnd(20), style: botStyle() });
    const person = (r: Fight, p: Seated, t: number) => { const k = id(24), slot = seats.length; seats.push({ slot, uid: p.uid, name: h.getUser(p.uid)?.name ?? '', team: p.sit ? 90 + slot : t, bot: false, lv: p.lv, style: p.style, ...(p.sit && { sit: true }) }); r.tickets[p.uid] = k; tickets[k] = slot; if (!p.sit) r.side[p.uid] = t; r.in.push(p.uid); };
    for (const r of go) { r.tickets = {}; r.side = {}; r.in = []; }
    const people = go.flatMap(r => r.players.filter(p => h.here(p.uid)).map(p => ({ r, p })));
    if (R.mode !== 'all') { const side = (x: typeof people[0]) => five ? five[1].includes(x.r) ? 1 : 0 : x.p.team; for (const x of people) person(x.r, x.p, side(x)); const have = [0, 1].map(t => people.filter(x => side(x) === t && !x.p.sit).length), want = R.side || Math.max(...have); if (R.bots) for (const t of [0, 1]) for (let i = have[t]!; i < want; i++) bot(t); /* everybody wears the colour of his team */ for (const s of seats) if (s.team < 2) s.style = { ...s.style, topC: DUEL.cloth[s.team]! }; }
    else if (first.kind === 'custom' && !M.pve) { const ids = [...new Set(people.filter(x => !x.p.sit).map(x => x.p.team))].sort((a, b) => a - b); for (const { r, p } of people) person(r, p, ids.indexOf(p.team)); team = ids.length; const size = Math.max(1, ...ids.map(t => people.filter(x => x.p.team === t && !x.p.sit).length)); if (R.bots) while (seats.length < Math.min(M.fighters, Math.max(12, people.length + 8))) { for (let i = 0; i < size; i++) bot(team); team++; } }
    else if (M.pve) { for (const { r, p } of people) person(r, p, 0); if (R.bots) while (seats.length < 4) bot(0); }
    else { const size = SIZES[R.size].team; for (const r of go) { const l = r.players.filter(p => h.here(p.uid)); if (!l.length) continue; for (const p of l) person(r, p, team); if (R.bots !== false) for (let i = l.length; i < size; i++) bot(team); team++; } const want = Math.min(M.fighters, 30 + (people.length - 1) * 8); while (seats.length + size <= want || team < 2) { for (let i = 0; i < size; i++) bot(team); team++; } }
    for (const r of go) { r.arena = arena; r.status = 'playing'; r.since = now; for (const p of r.players) p.ready = false; }
    try { await h.arena(arena, h.nearest(new Set(people.map(x => x.p.uid)))).open({ id: arena, seed: crypto.getRandomValues(new Uint32Array(1))[0], rules: { ...R, gen: h.lowest(new Set(people.map(x => x.p.uid))) }, seats, tickets, chat: !h.off.chat }); } catch (e) { console.error('arena did not open', e); for (const r of go) { this.idle(r); this.show(r); } return err('failed'); }
    for (const r of go) { this.show(r); for (const u of r.in) h.pushUser(u); } void h.wake();
  }
  /** how many fit in one of two teams */
  private places(r: Fight) { return r.rules.side || DUEL.most; }
  /** the room now has two teams: everybody gets a place, the first come first; who finds none watches */
  private two(r: Fight) { const n = [0, 0], most = this.places(r); for (const p of r.players) { if (p.sit) continue; let t = p.team === 1 ? 1 : p.team === 0 ? 0 : n[0]! <= n[1]! ? 0 : 1; if (n[t]! >= most) t = 1 - t; if (n[t]! >= most) { p.sit = true; continue; } p.team = t; n[t]!++; } }
  private free(r: Fight) { if (r.rules.mode !== 'all') { const n = [0, 1].map(t => r.players.filter(p => p.team === t && !p.sit).length), t = n[0]! <= n[1]! ? 0 : 1; return n[t]! >= this.places(r) ? -1 : t; } for (let t = 0; ; t++) if (!r.players.some(p => p.team === t && !p.sit)) return t; }
  /** how many belong into the team, or into a room of one's own */
  private most(r: Fight) { const M = MISSIONS[r.rules.mission]; if (r.kind === 'squad' && groundOfRules(r.rules)) return FIVE; return r.kind === 'custom' ? r.rules.mode === 'all' ? ROOM_MAX.custom : 2 * this.places(r) : M.pve ? Math.max(4, Math.min(ROOM_MAX.squad, M.fighters)) : SIZES[r.rules.size].team; }
  private game(r: Fight) { return isBera(r.rules) ? L('কল অফ বেড়া', 'Call Off Bera') : L('ডেড জোন', 'Dead Zone'); }
  private what(r: Fight): { bn: string; en: string } { const m = r.rules.mode, a = m === 'all' ? MISSIONS[r.rules.mission].n : { rounds: L('দুই দলের রাউন্ড', 'Two teams, rounds'), fight: L('দুই দলের লড়াই', 'Two teams, fight'), last: L('শেষ দল', 'Last team') }[m], b = r.kind === 'squad' && groundOfRules(r.rules) ? PLACES[r.rules.place].n : r.kind === 'squad' && !MISSIONS[r.rules.mission].pve ? SIZES[r.rules.size].n : r.kind === 'custom' ? L('নিজেদের রুম', 'private room') : null; return b ? L(`${a.bn}, ${b.bn}`, `${a.en}, ${b.en}`) : a; }
  /** what a phone shows that was closed when somebody called */
  call(code: string) { const r = this.rooms.get(code); return r ? L(`তোমাকে ${isBera(r.rules) ? 'কল অফ বেড়ায়' : 'ডেড জোনে'} ডাকছে, দলে ${bn(r.players.length)}/${bn(this.most(r))} জন`, `Calls you into ${this.game(r).en}, ${r.players.length} of ${this.most(r)} are there`) : L('তোমাকে ডেড জোনে ডেকেছিল, সেই দল এখন আর নেই', 'Called you into Dead Zone, that team is gone by now'); }
  /** those who called him hear whether he comes */
  private answer(r: Fight, uid: string, ok: boolean) { const l = (r.asks ?? []).filter(a => a.to === uid); if (!l.length) return; r.asks = r.asks!.filter(a => a.to !== uid); for (const a of l) if (r.players.some(p => p.uid === a.by)) this.h.to(a.by, { t: 'dzAns', uid, ok }); }
  /** friends who have Dead Zone open. Who hides whether he is online is not in it */
  private now(uid: string): NowRow[] { const h = this.h; return h.social.friends(uid).filter(p => h.accountOf(p).showOnline && (h.inZone(p) || (h.online(p) && this.of(p)))).map(p => { const r = this.of(p), at = r && this.playing(p) ? 'match' as const : r && r.players.length > 1 ? 'team' as const : 'lobby' as const; return { uid: p, at, n: r?.players.length ?? 1, most: r ? this.most(r) : 4, since: at === 'match' ? r!.since : 0 }; }); }
  private welcome(r: Fight, by: string, uid: string) { if (r.host === by) r.out = r.out.filter(x => x !== uid); }
  private idle(r: Fight) { r.status = 'lobby'; r.arena = ''; r.tickets = {}; r.in = []; r.side = {}; r.since = 0; for (const p of r.players) p.ready = false; }
  async leave(uid: string) {
    const r = this.of(uid); if (!r) return; const was = r.status === 'playing' && r.in.includes(uid) ? r.arena : ''; if (r.status === 'finding') this.idle(r); r.players = r.players.filter(p => p.uid !== uid); delete r.tickets[uid]; delete r.side[uid]; r.in = r.in.filter(x => x !== uid); await this.h.muteFight(uid); this.h.to(uid, { t: 'fight', room: null });
    if (was) try { await this.h.arena(was).leave(uid); } catch (e) { console.error(e); }
    if (!this.rooms.has(r.code)) return; if (!r.players.length) await this.close(r); else { if (r.host === uid) r.host = r.players[0].uid; this.show(r); } this.h.pushUser(uid);
  }
  async close(r: Fight) {
    this.rooms.delete(r.code); this.keep(r, true); const all = r.in; if (r.status === 'playing' && all.length && ![...this.rooms.values()].some(x => x.arena === r.arena)) try { await this.h.arena(r.arena).stop(); } catch (e) { console.error(e); }
    for (const p of r.players) { await this.h.muteFight(p.uid); this.h.to(p.uid, { t: 'fight', room: null }); } for (const u of all) this.h.pushUser(u); this.showAll();
  }
  /** the owner turns Dead Zone off for everybody */
  async shut() { for (const a of new Set([...this.rooms.values()].map(r => r.arena).filter(Boolean))) try { await this.h.arena(a).stop(); } catch (e) { console.error(e); } for (const r of [...this.rooms.values()]) if (r.status === 'finding') { this.idle(r); this.show(r); } }

  // ---- what accounts have reached ----
  card(uid: string): Mine { const x = this.h.sql.exec<{ d: string }>('SELECT d FROM dz WHERE uid=?', uid).toArray()[0], c = x ? { ...NEW_CARD(uid), ...takeOver(JSON.parse(x.d)) } as Mine : NEW_CARD(uid), s = season(Date.now()), d = dayOf(Date.now()); if (c.season !== s) { c.rp = Math.round(c.rp * 0.5); c.season = s; } if (c.day !== d) { c.day = d; c.got = {}; c.paid = []; } return c; }
  private store(c: Mine) { this.h.sql.exec('INSERT INTO dz VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET d=excluded.d, xp=excluded.xp, rp=excluded.rp, season=excluded.season, wins=excluded.wins, kills=excluded.kills', c.uid, JSON.stringify(c), c.xp, c.rp, c.season, c.n.wins, c.n.kills); }
  private open(c: Mine): Card { const { day: _d, got: _g, paid: _p, keys: _k, v: _v, keep: _o, shown: _s, xp0: _x, ...rest } = c; return rest; }
  /** Since 3.5 a level needs other steps. Every account is taken over once, with the same level and all it had. */
  takeOver() { for (const x of this.h.sql.exec<{ uid: string; d: string }>('SELECT uid, d FROM dz').toArray()) { const o = JSON.parse(x.d); if ((o.v ?? 1) < 2) this.h.sql.exec('UPDATE dz SET d=?, xp=? WHERE uid=?', JSON.stringify({ ...o, ...takeOver(o) }), takeOver(o).xp!, x.uid); } }
  say(uid: string, m: DzDo) {
    const h = this.h; switch (m.do) {
      case 'now': return h.to(uid, { t: 'dzNow', list: this.now(uid) });
      case 'me': return h.to(uid, { t: 'dz', me: this.card(uid) });
      case 'who': return h.getUser(m.uid) ? h.to(uid, { t: 'dz', who: this.open(this.card(m.uid)) }) : undefined;
      case 'style': { const c = this.card(uid), lv = levelOf(c.xp).lv; c.style = checkStyle(m.style, lv, c.keep); this.store(c); const r = this.of(uid), p = r?.players.find(x => x.uid === uid); if (r && p) { p.style = c.style; p.lv = lv; this.show(r, false); } return h.to(uid, { t: 'dz', me: c }); }
      case 'face': { const c = this.card(uid), f = checkFace(m.face, c); c.face = { ...f, line: clean(f.line, 80) }; this.store(c); return h.to(uid, { t: 'dz', me: c }); }
      case 'shown': { const c = this.card(uid), lv = Math.min(levelOf(c.xp).lv, Math.floor(Number(m.lv) || 0)); if (lv <= c.shown) return; c.shown = lv; this.store(c); return h.to(uid, { t: 'dz', me: c }); }
      case 'keys': { if (JSON.stringify(m.keys ?? null).length > 9000) return; const c = this.card(uid); c.keys = m.keys ?? null; this.store(c); return; }
      case 'board': { const s = season(Date.now()), pals = new Set([uid, ...h.social.friends(uid)]), l = h.sql.exec<BoardRow & { season: number }>('SELECT uid, xp, rp, season, wins, kills FROM dz WHERE xp > 0').toArray().filter(x => h.getUser(x.uid) && (m.all || pals.has(x.uid))).map(x => ({ uid: x.uid, xp: x.xp, rp: x.season === s ? x.rp : Math.round(x.rp * 0.5), wins: x.wins, kills: x.kills })).sort((a, b) => b.rp - a.rp || b.xp - a.xp).slice(0, 50); return h.to(uid, { t: 'dzBoard', all: !!m.all, list: l, users: h.social.users(l.map(x => x.uid)) }); }
    }
  }
  /** Matches played by hotspot: a little experience, at most five of them a day. */
  hotspot(uid: string, n: number) { const c = this.card(uid), k = Math.min(n, Math.max(0, 5 - (c.got.hotspot ?? 0))); if (k <= 0) return; c.got.hotspot = (c.got.hotspot ?? 0) + k; c.xp += 8 * k; this.store(c); this.h.to(uid, { t: 'dz', me: c }); }
  /** An arena reports how its match ended. */
  done(arena: string, rows: Row[], R: Rules) {
    const h = this.h, rooms = [...this.rooms.values()].filter(x => x.arena === arena), winners = rows.filter(x => x.win).length, people = rows.filter(x => x.uid && h.getUser(x.uid)), now = Date.now(), range = R.mission === 'range', small = duelled(R);
    if (!range) for (const x of people) {
      const c = this.card(x.uid!), n = c.n, hero = c.style.hero, add = (k: string, v: number) => { if (v) c.got[k] = (c.got[k] ?? 0) + v; }; n.matches++; n.wins += +(x.win && !small); n.top10 += +(x.place <= 10 && !small); n.kills += x.kills; n.deaths += +!x.win; n.heads += x.heads; n.dmg += x.dmg; n.revs += x.revs; n.pieces += x.pieces; n.zeds += x.zeds; n.foes += x.foes; n.ms += x.ms; n.topKills = Math.max(n.topKills, x.kills); c.heroes[hero] = (c.heroes[hero] ?? 0) + 1; if (x.gun) c.guns[x.gun] = (c.guns[x.gun] ?? 0) + 1;
      add('kills', x.kills); add('zeds', x.zeds); add('play', 1); add('metal', x.pieces); add('eat', x.eat); add('heads', x.heads); add('top', +(x.place <= 10 && !small)); add('save', x.revs); add('dmg', x.dmg); let more = 0; for (const g of goalsOf(c.day)) if (!c.paid.includes(g.id) && (c.got[g.id] ?? 0) >= g.need) { c.paid.push(g.id); more += g.xp; }
      const pub = !MISSIONS[R.mission].pve && R.size !== 'custom', rp = pub ? x.rp : 0; c.xp += x.xp + more; c.rp = Math.max(0, c.rp + rp); c.best = Math.max(c.best, rankOf(c.rp)); c.past.unshift({ at: now, m: R.mission, size: R.size, place: x.place, n: rows.length, kills: x.kills, dmg: Math.round(x.dmg), xp: x.xp + more, rp, win: x.win, hero }); c.past.length = Math.min(20, c.past.length); this.store(c); h.to(x.uid!, { t: 'dz', me: c });
      h.sql.exec('INSERT INTO stats VALUES(?,?,1,?,?,?) ON CONFLICT(uid, game) DO UPDATE SET played=played+1, won=won+excluded.won, points=points+excluded.points, best=MAX(best, excluded.best)', x.uid!, 'jhor', x.win ? 1 : 0, x.score, x.score);
    }
    if (people.length && !range) {
      const list = rows.filter(x => x.uid || x.place <= 3).slice(0, 12).map(x => ({ name: x.name, uid: x.uid, score: x.score, kills: x.kills, dmg: Math.round(x.dmg) })), mid = h.sql.exec<{ id: number }>('INSERT INTO matches(game, at, winners, rows) VALUES(?,?,?,?) RETURNING id', 'jhor', now, Math.min(winners, list.length), JSON.stringify(list)).one().id;
      for (const x of people) { h.sql.exec('INSERT OR IGNORE INTO played VALUES(?,?)', x.uid!, mid); h.to(x.uid!, { t: 'match', match: { id: mid, game: 'jhor', at: now, winners: Math.min(winners, list.length), rows: list }, stats: h.stats(x.uid!) }); }
    }
    for (const r of rooms) { const was = r.in; this.idle(r); this.show(r); for (const u of was) h.pushUser(u); }
  }
  /** Rooms nobody looks at any more, and matches whose arena was lost. */
  async tidy(now: number) {
    for (const r of [...this.rooms.values()]) {
      if (r.players.some(p => this.h.here(p.uid)) || r.status === 'playing') r.empty = 0; else r.empty ||= now;
      if (r.empty && now - r.empty > IDLE) await this.close(r); else if (r.status === 'playing' && now - r.since > LONGEST) { this.idle(r); this.show(r); }
    }
    if ([...this.rooms.values()].some(r => r.status === 'finding')) this.watch();
  }
  /** dz:room:all in the lobby, dz:arena:3 for a team in a match, dz:arena:all for everybody there. Ten people at most, or phones get hot. */
  private inside(ch: string) { const [, k, who] = ch.split(':'), l: { uid: string; ok: boolean }[] = []; for (const r of this.rooms.values()) if (r.id === k) for (const p of r.players) l.push({ uid: p.uid, ok: who === 'all' }); else if (r.arena && r.arena === k) for (const u of r.in) l.push({ uid: u, ok: who === 'all' || String(r.side[u]) === who }); return l.filter(x => x.ok).map(x => x.uid); }
  maySpeak(uid: string, ch: string) { return this.inside(ch).includes(uid) && (this.h.members(ch).length < 10 || this.h.members(ch).some(m => m.uid === uid)); }
  listeners(ch: string) { return this.inside(ch); }
}
