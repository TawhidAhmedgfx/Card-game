import type { Quality } from './quality';
/** A page cannot feel how hot a phone is. It can notice the signs: the same work takes longer and longer (a hot phone slows itself down), pictures come late, and somebody has played for a long time.
 *  Then one thing after the other is taken away, and it stays away until the match is over. */
export const LEVELS = 6;
/** what is left at a level: first fewer points, then the shadows of moving things, grass, distance, people far away */
export const ease = (q: Quality, level: number): Quality => ({ ...q, res: q.res * (level > 1 ? 0.72 : level > 0 ? 0.85 : 1), live: q.live && level < 3, grass: level > 3 ? 0 : q.grass, fx: level > 3 ? q.fx * 0.7 : q.fx, view: level > 4 ? Math.max(150, q.view * 0.72) : q.view, people: level > 5 ? Math.max(8, Math.round(q.people * 0.6)) : q.people });
/** Kept between matches: playing on without a rest starts a little cooler. ms: time of play that no rest has made good */
export const heat = { level: 0, ms: 0, last: 0, acted: false };
const REST = 5 * 60_000, LONG = 12 * 60_000, BLOCK = 300, middle = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]!;
export class Guard {
  private work: number[] = []; private n = 0; private span = 0; private blocks = 0; private base = 0; private hot = 0; private late = 0; private hold = 0;
  constructor(now: number) { const rest = now - heat.last; heat.ms = Math.max(0, heat.ms - Math.max(0, rest) * 1.5); heat.level = rest > REST || !heat.last ? 0 : Math.min(2, heat.level); heat.acted = false; heat.last = now; }
  /** After every picture. work: how long it took. load: how much there was to do (1 = usual). gap: time since the last one, want: what it should be. Says true when something has to go. */
  picture(now: number, work: number, load: number, gap: number, want: number): boolean {
    heat.last = now; if (gap > 400) { this.n = 0; this.span = 0; this.work = []; return false; }  // came back from somewhere else
    heat.ms += gap; this.hold -= gap; this.n++; this.span += gap; this.work.push(work / load); const long = Math.min(3, Math.floor(heat.ms / LONG)); if (heat.level < long) return this.less();
    if (this.n % 90 === 0) { const slow = this.span / 90 > want * 1.22; this.span = 0; this.late = slow ? this.late + 1 : 0; if (this.late >= 2 && this.hold <= 0) return this.less(); }
    if (this.work.length < BLOCK) return false; const m = middle(this.work); this.work = []; this.blocks++;
    if (this.blocks <= 3) { this.base = this.base ? Math.min(this.base, m) : m; return false; }  // how fast the phone is while it is cool
    this.hot = m > this.base * 1.3 && m > this.base + 1 ? this.hot + 1 : 0; return this.hot >= 3 && this.hold <= 0 && this.less();
  }
  private less() { this.late = this.hot = 0; if (heat.level >= LEVELS) return false; heat.level++; heat.acted = true; this.hold = 25_000; return true; }
}
