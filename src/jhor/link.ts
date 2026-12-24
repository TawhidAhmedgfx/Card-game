// How the game talks to the referee: over the internet in a match, directly in practice.
import { HZ } from '../../shared/jhor/data';
import { Battle, unpackAll, type Pose, type Setup, type Start, type Tell, type Told } from '../../shared/jhor/battle';

export interface Hooks { start(s: Start, slot: number): void; told(m: Told): void; poses?(at: number, list: Pose[]): void; line(ok: boolean): void; gone(): void }
export interface Link { readonly battle: Battle | null; send(m: Tell): void; frame(now: number): void; now(): number; close(): void }

export class Local implements Link {
  battle: Battle;
  constructor(set: Setup, private hooks: Hooks) { this.battle = new Battle(set, Date.now(), (m, s) => { if (s === undefined || s === 0) hooks.told(m); }, true); hooks.start(this.battle.start(Date.now()), 0); }
  send(m: Tell) { this.battle.tell(0, m, Date.now()); }
  frame(now: number) { this.battle.tick(now); }
  now() { return Date.now(); }
  close() { /* nothing to close */ }
}
/** Messages wait up to a twelfth of a second and travel together: fewer of them, and the server stays within its free limits. */
export class Online implements Link {
  battle = null; private ws: WebSocket | null = null; private box: Tell[] = []; private pose: Tell | null = null; private sent = 0; private skew = 0; private best = Infinity; private over = false; private tries = 0; private heard = 0; private last = '';
  constructor(private url: string, private hooks: Hooks) { this.open(); }
  private open() {
    const w = (this.ws = new WebSocket(this.url)); w.binaryType = 'arraybuffer'; this.heard = performance.now();
    w.onmessage = e => {
      this.heard = performance.now();
      if (typeof e.data !== 'string') { const { at, list } = unpackAll(e.data), full = this.now(), t = full - ((full - at) % 2 ** 32), late = Date.now() - at; if (late < this.best) this.best = late; return this.hooks.poses?.(t, list); }
      const m = JSON.parse(e.data); if (m.start) { this.tries = 0; this.skew = m.start.now - Date.now(); this.hooks.line(true); this.hooks.start(m.start, m.slot); } else if (m.gone) { this.over = true; w.close(); this.hooks.gone(); } else for (const x of m.e as Told[]) this.hooks.told(x);
    };
    w.onclose = () => { if (this.ws !== w || this.over) return; this.hooks.line(false); if (++this.tries > 8) { this.over = true; return this.hooks.gone(); } setTimeout(() => !this.over && this.open(), Math.min(4000, 400 * 2 ** this.tries)); };
  }
  send(m: Tell) { if (m[0] === 'p') this.pose = m; else { this.box.push(m); if (this.box.length > 60) this.box.shift(); } }
  frame() {
    const t = performance.now(); if (t - this.sent < 1000 / HZ || this.ws?.readyState !== WebSocket.OPEN) { if (t - this.heard > 9000 && this.ws?.readyState === WebSocket.OPEN) this.ws.close(); return; }
    // Somebody who stands still does not need to repeat it
    const p = this.pose && JSON.stringify(this.pose), out = [...(p && (p !== this.last || t - this.sent > 900) ? [this.pose!] : []), ...this.box]; if (!out.length && t - this.sent < 2500) return;
    this.ws.send(JSON.stringify(out)); this.sent = t; this.last = p ?? this.last; this.pose = null; this.box = [];
  }
  now() { return Date.now() + this.skew; }
  close() { this.over = true; this.ws?.close(); }
}
