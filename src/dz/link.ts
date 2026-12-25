import { Match, type Pose, type Setup, type Tell } from '../../shared/dz/match'; import { pack, unpack } from '../../shared/dz/wire'; import type { World } from '../../shared/dz/world';
/** How the game talks to the referee: over the internet, or directly when somebody plays alone. */
export type Hello = ReturnType<Match['hello']>; export interface Hooks { hello(h: Hello): void; tell(m: Tell): void; poses(at: number, l: Pose[]): void; line(ok: boolean): void; gone(why?: string): void }
export interface Link { offline: boolean; send(m: Tell): void; pose(l: Pose[], calm: boolean): void; frame(now: number): void; now(): number; ping: number; /** how many ms late the others are shown: as little as this line allows without jerks */ buffer: number; hide(on: boolean): void; close(): void }
export class Local implements Link {
  offline = true; ping = 0; buffer = 60; match: Match; private next = 0; private lost = 0; private hid = 0;
  constructor(set: Setup, w: World, private h: Hooks, private slot = 0) { this.match = new Match(set, w, this.now()); setTimeout(() => h.hello(structuredClone(this.match.hello(slot, this.now()))), 0); }
  /** alone, the clock stands still while the app is in the background */
  hide(on: boolean) { if (on) this.hid ||= Date.now(); else if (this.hid) { this.lost += Date.now() - this.hid; this.hid = 0; } } now() { return (this.hid || Date.now()) - this.lost; }
  send(m: Tell) { this.match.tell(this.slot, structuredClone(m), this.now()); this.flush(); } pose(l: Pose[]) { const n = this.now(); for (const p of l) this.match.pose(this.slot, p, n); }
  frame() { const n = this.now(); if (n >= this.next) { this.next = n + 100; this.match.tick(n); this.flush(); } } private flush() { const b = this.match.box; if (!b.length) return; this.match.box = []; for (const x of b) if (typeof x.to !== 'number' || x.to === this.slot) this.h.tell(structuredClone(x.m)); } close() { /* nothing is open */ }
}
/** One message carries everything of the last moments. Fewer when nothing happens, more in a fight. */
export class Online implements Link {
  offline = false; ping = 0; buffer = 170; private early = 1e9; private shake = 60; private ws: WebSocket | null = null; private box: Tell[] = []; private poses: Pose[] = []; private sent = 0; private skew = 0; private over = false; private tries = 0; private heard = 0; private calm = false; private asked = 0; private pinged = 0; bytes = 0; count = 0;
  constructor(private url: string, private h: Hooks) { this.open(); }
  private open() {
    const w = this.ws = new WebSocket(this.url); w.binaryType = 'arraybuffer'; this.heard = performance.now();
    w.onmessage = e => { this.heard = performance.now(); if (typeof e.data === 'string') { const m = JSON.parse(e.data) as { hello?: Hello; gone?: string; time?: number }; if (m.hello) { this.tries = 0; this.skew = m.time! - Date.now(); this.h.line(true); this.h.hello(m.hello); } else if (m.gone !== undefined) { this.over = true; w.close(); this.h.gone(m.gone); } return; } const d = unpack(e.data as ArrayBuffer); if (!d) return; const n = this.now(), t = n - ((n - d.time) % 4294967296 + 4294967296) % 4294967296, late = n - t; if (late < 5000) { if (late < 30 || late > 2000) this.skew -= late > 2000 ? late - 60 : 0; } if (d.poses.length) { this.early = Math.min(this.early + 0.4, late); this.shake = Math.max(this.shake * 0.985, Math.min(260, late - this.early)); this.buffer += (this.early + Math.max(115, Math.min(270, 90 + this.shake)) - this.buffer) * 0.08; this.h.poses(t, d.poses); } for (const m of d.tells) { if (m[0] === 'pong') this.ping = Math.round(performance.now() - this.asked); else this.h.tell(m); } };
    w.onclose = () => { if (this.ws !== w || this.over) return; this.h.line(false); if (++this.tries > 9) { this.over = true; return this.h.gone('lost'); } setTimeout(() => { if (!this.over) this.open(); }, Math.min(4000, 350 * 2 ** this.tries)); };
  }
  send(m: Tell) { this.box.push(m); if (this.box.length > 120) this.box.shift(); } pose(l: Pose[], calm: boolean) { this.poses = l; this.calm = calm; }
  frame() { const t = performance.now(), open = this.ws?.readyState === WebSocket.OPEN; if (!open) return; if (t - this.heard > 9000) { this.ws!.close(); return; } const hot = this.box.some(m => typeof m[0] === 'string' && !['say', 'emo', 'pin'].includes(m[0])), gap = hot ? 60 : !this.poses.length && !this.box.length ? 2500 : this.calm ? 400 : 100; if (t - this.sent < gap) return; if (t - this.pinged > 4000) { this.pinged = t; this.asked = t; this.box.push(['ping?']); } const b = pack(this.now(), this.poses, this.box); this.bytes += b.byteLength; this.count++; this.ws!.send(b); this.sent = t; this.box = []; }
  now() { return Date.now() + this.skew; } hide() { /* the others go on playing */ } close() { this.over = true; this.ws?.close(); }
}
