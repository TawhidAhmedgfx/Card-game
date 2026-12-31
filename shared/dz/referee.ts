// One match of Dead Zone in the phone of the host, for people in the same hotspot. Does what server/src/arena.ts does on the internet, and can stand still while the host is away.
import { beatOf, type Rules } from './config'; import { Match, type Row, type Setup, type Tell } from './match'; import { pack, pick, sentAt, unpack } from './wire'; import type { World } from './world';

export interface Opening extends Setup { tickets: Record<string, number> }
/** the end of a line to one phone. The own phone has one too, without a wire. */
export interface End { send(d: ArrayBuffer | string): void; close(): void }
interface Line { slot: number; eye: number; mates: Set<number>; own: boolean }
/** a phone that says nothing for so long has left */
const LOST_MS = 45_000; export const AWAY_MS = 60_000;
export class Referee {
  m: Match | null = null; ended = 0; private lines = new Map<End, Line>(); private early: [End, string, boolean][] = []; private seen = new Map<number, number>(); private n = 0; private held = 0; private lost = 0; private timer: ReturnType<typeof setInterval> | null = null; private why = '';
  constructor(readonly set: Opening, private done: (rows: Row[], rules: Rules) => void) {}
  now() { return (this.held || Date.now()) - this.lost; }
  /** the phone of the host has loaded the town: now it can begin */
  begin(w: World) { if (this.m || this.ended) return; const now = this.now(); this.m = new Match({ id: this.set.id, seed: this.set.seed, rules: this.set.rules, seats: this.set.seats }, w, now); for (const s of this.set.seats) if (!s.bot) this.seen.set(s.slot, now + 90_000); this.timer = setInterval(() => this.beat(), 1000 / beatOf(this.set.rules)); const l = this.early; this.early = []; for (const [e, k, own] of l) this.enter(e, k, own); }
  enter(e: End, ticket: string, own = false) {
    const slot = this.set.tickets[ticket], f = slot === undefined ? null : this.m?.at(slot); if (this.ended || slot === undefined || (this.m && !f?.here)) { e.send(`{"gone":"${this.ended ? 'over' : 'no'}"}`); e.close(); return; }
    if (!this.m) { this.early.push([e, ticket, own]); return; } for (const [old, l] of this.lines) if (l.slot === slot) { this.lines.delete(old); old.close(); }
    this.lines.set(e, { slot, eye: slot, own, mates: new Set(this.m.all.filter(q => q.team === f!.team && q.slot !== slot).map(q => q.slot)) }); this.seen.set(slot, this.now()); this.greet(e, slot); if (this.held) this.halt(e);
  }
  private greet(e: End, slot: number) { const now = this.now(); e.send(JSON.stringify({ hello: this.m!.hello(slot, now), time: now })); }
  private halt(e: End) { this.give(e, pack(this.now(), [], [['hold', this.why, Math.max(0, Math.ceil((AWAY_MS - (Date.now() - this.held)) / 1000))]])); }
  private give(e: End, d: ArrayBuffer | string) { try { e.send(d); } catch { this.lines.delete(e); } }
  /** The host is away: nothing moves, everybody sees why. When he comes back everybody gets the place and the time once more. */
  hold(on: boolean, why = '') { if (on === !!this.held || this.ended) return; if (on) { this.held = Date.now(); this.why = why; for (const e of [...this.lines.keys()]) this.halt(e); } else { this.lost += Date.now() - this.held; this.held = 0; const now = this.now(); for (const [e, l] of [...this.lines]) { this.seen.set(l.slot, now); this.greet(e, l.slot); } } }
  /** his phone is still in the network, for example it is loading the town once more: the place stays his */
  alive(uid: string) { const f = this.m?.all.find(x => x.uid === uid); if (f && this.seen.has(f.slot)) this.seen.set(f.slot, this.now()); }
  drop(e: End) { this.lines.delete(e); this.early = this.early.filter(x => x[0] !== e); }
  leave(uid: string) { const f = this.m?.all.find(x => x.uid === uid); if (!f) return; this.m!.leave(f.slot, this.now()); for (const [e, l] of [...this.lines]) if (l.slot === f.slot) { this.lines.delete(e); e.send('{"gone":"left"}'); e.close(); } }
  /** the end, with the score so far */
  stop() { const m = this.m; if (!m) { this.close(); return; } if (this.held) { this.lost += Date.now() - this.held; this.held = 0; } const d = m.duel?.s; m.finish(this.now(), !d || d.a === d.b ? -1 : d.a > d.b ? 0 : 1); this.beat(); }
  hear(e: End, d: ArrayBuffer) {
    const l = this.lines.get(e), m = this.m, now = this.now(); if (!l || !m || d.byteLength > 16_000) return; this.seen.set(l.slot, now); const x = unpack(d); if (!x) return;
    if (!this.held && x.poses.length < 140) for (const p of x.poses) if (Number.isFinite(p.x + p.y + p.z)) m.pose(l.slot, p, now, sentAt(x.time, now));
    for (const t of x.tells.slice(0, 120)) { if (t[0] === 'ping?') { this.give(e, pack(now, [], [['pong']])); continue; } if (this.held) continue; if (t[0] === 'eye') { const q = Number(t[1]); if (m.at(l.slot)?.dead && m.at(q)) l.eye = q; continue; } try { m.tell(l.slot, t, now); } catch (err) { console.error('referee', t[0], err); } }
  }
  /** A phone that is busy drawing hardly lets its clocks tick: then every picture sees to it that the match goes on. */
  nudge() { if (this.m && Date.now() - this.last > 1150 / beatOf(this.set.rules)) this.beat(); }
  private last = 0; private beat() {
    const m = this.m; if (!m) return; this.last = Date.now(); if (this.held) { const left = AWAY_MS - (Date.now() - this.held); if (left <= 0) this.stop(); else if (this.n++ % beatOf(this.set.rules) === 0) for (const e of [...this.lines.keys()]) this.halt(e); return; }
    const now = this.now(); this.n++; if (!m.over) { try { m.tick(now); } catch (e) { console.error('referee tick', e); } for (const f of m.all) if (!f.bot && f.here && now - (this.seen.get(f.slot) ?? now) > LOST_MS) m.leave(f.slot, now); }
    const box = m.box; m.box = []; const poses = m.over ? [] : m.poses(now);
    for (const [e, l] of [...this.lines]) {
      const me = m.at(l.slot)!; if (!me.dead) l.eye = l.slot; const at = m.at(l.eye) ?? me, tells: Tell[] = []; for (const b of box) { const to = b.to; if (to === undefined || to === l.slot || (typeof to === 'object' && Math.hypot(to.x - at.x, to.z - at.z) < to.r)) tells.push(b.m); }
      const p = poses.length ? pick(poses, { x: at.x, y: at.y, z: at.z, slot: l.slot }, l.mates, this.n, at.y > 60) : []; if (p.length || tells.length || this.n % 8 === 0) this.give(e, pack(now, p, tells));
    }
    if (m.over && !this.ended) { this.ended = Date.now(); this.done(m.over, this.set.rules); } if (this.ended && Date.now() - this.ended > 5000) this.close();
  }
  close() { this.ended ||= Date.now(); if (this.timer) clearInterval(this.timer); this.timer = null; for (const e of [...this.lines.keys(), ...this.early.map(x => x[0])]) e.close(); this.lines.clear(); this.early = []; this.m = null; }
  /** a line without a wire, for the phone the match runs on: it looks like a WebSocket */
  socket(ticket: string): WebSocket {
    const s = { readyState: 1 as number, binaryType: 'arraybuffer', onmessage: null as ((e: { data: unknown }) => void) | null, onclose: null as (() => void) | null, send: (d: ArrayBuffer) => { const c = d.slice(0); queueMicrotask(() => this.hear(end, c)); }, close: () => { if (s.readyState === 3) return; s.readyState = 3; this.drop(end); queueMicrotask(() => s.onclose?.()); } };
    const end: End = { send: d => queueMicrotask(() => s.onmessage?.({ data: d })), close: () => { if (s.readyState === 3) return; s.readyState = 3; queueMicrotask(() => s.onclose?.()); } }; queueMicrotask(() => this.enter(end, ticket, true)); return s as unknown as WebSocket;
  }
}
