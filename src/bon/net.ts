// The line between the phones of one group. The server only passes on what one says to the others (server/src/bon.ts); whoever has been there longest leads and lets the animals think.
import { get } from '../store';
import type { ModeId, Size } from './rules';
export interface Mate { slot: number; uid: string; name: string }
export interface Room { code: string; slot: number; lead: number; size: Size; mode: ModeId; list: Mate[]; /** when the hunt began, 0: not yet */ run: number }
export type Why = 'full' | 'none' | 'busy' | 'auth' | 'net' | 'left';
export class Line {
  room: Room | null = null; private ws: WebSocket | null = null; private shut = false; private tries = 0; private timer: ReturnType<typeof setTimeout> | undefined; private beat: ReturnType<typeof setInterval> | undefined; private heard = 0;
  onRoom: (r: Room) => void = () => {}; onEnd: (w: Why) => void = () => {}; onMsg: (from: number, m: unknown) => void = () => {}; /** everybody starts now */ onStart: (r: Room) => void = () => {};
  constructor(private code: string, private make: { size: Size; mode: ModeId } | null) { this.open(); this.beat = setInterval(() => { if (this.ws?.readyState === 1) { if (performance.now() - this.heard > 25_000) this.ws.close(); else this.raw('{"t":"ping"}'); } }, 8000); }
  private open() {
    const s = get(), base = (s.server ?? location.origin).replace(/^http/, 'ws'), ws = this.ws = new WebSocket(`${base}/arena/bon${this.code}`); this.heard = performance.now();
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', token: s.token, ...(this.make && !this.room && { make: this.make }) }));
    ws.onmessage = e => { this.heard = performance.now(); let m: unknown; try { m = JSON.parse(String(e.data)); } catch { return; } if (Array.isArray(m)) return this.onMsg(m[0] as number, m[1]); const x = m as { t: string; why?: Why; room?: Room }; if (x.t === 'no') { this.shut = true; this.close(); this.onEnd(x.why ?? 'net'); } else if (x.t === 'room' && x.room) { this.tries = 0; const was = this.room; this.room = x.room; this.onRoom(x.room); if (x.room.run && !was?.run) this.onStart(x.room); } };
    ws.onclose = () => { if (this.shut || this.ws !== ws) return; if (++this.tries > 6) { this.close(); this.onEnd('net'); return; } this.timer = setTimeout(() => this.open(), Math.min(4000, 400 * this.tries)); };
  }
  private raw(t: string) { if (this.ws?.readyState === 1) this.ws.send(t); }
  /** to all others */ send(m: unknown) { this.raw(JSON.stringify([m])); }
  start() { this.raw('{"t":"start"}'); } again() { this.raw('{"t":"again"}'); } set(mode: ModeId) { this.raw(JSON.stringify({ t: 'set', mode })); }
  get leads() { return !!this.room && this.room.lead === this.room.slot; }
  close() { this.shut = true; clearTimeout(this.timer); clearInterval(this.beat); try { this.ws?.close(1000); } catch { /* closed */ } this.ws = null; }
}
