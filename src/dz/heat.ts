import type { Quality } from './quality';
/** A page cannot feel how hot a phone is. It can notice the signs: the same work takes longer and longer (a hot phone slows itself down), or pictures come late. How long somebody has played is no sign.
 *  Then one thing after the other is taken away, first what one hardly sees: far shadows, people far away, effects; then distance and grass. Sharpness goes last, and never without a word: who chose High or Ultra is asked. */
export const FREE = 3, LEVELS = 5;
export const ease = (q: Quality, level: number): Quality => ({ ...q, reach: q.reach * (level > 0 ? 0.6 : 1), people: level > 0 ? Math.max(8, Math.round(q.people * (level > 2 ? 0.5 : 0.7))) : q.people, fx: level > 0 ? q.fx * 0.75 : q.fx, view: level > 1 ? Math.max(150, q.view * (level > 2 ? 0.65 : 0.82)) : q.view, grass: level > 1 ? q.grass * (level > 2 ? 0.35 : 0.7) : q.grass, less: level > 4 ? 0.8 : level > 3 ? 0.9 : 1 });
/** Even steps matter more than many: a screen shows 60, 90 or 120 pictures a second, so we draw each one of them, each second or each third. rates: what this screen can show evenly, the most first */
export const rates = (hz: number, most: number) => { const l: number[] = []; for (let n = 1; n < 9; n++) { const f = hz / n; if (f < 28) break; if (f <= most * 1.05) l.push(f); } return l.length ? l : [Math.min(hz, most)]; };
/** of this match only. down: steps of quality the player gave up when he was asked */
export const heat = { level: 0, down: 0, /** how many steps fewer pictures a second than wished for */ slow: 0, acted: false };
const BLOCK = 300, middle = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]!;
export class Guard {
  private work: number[] = []; private n = 0; private span = 0; private blocks = 0; private base = 0; private hot = 0; private late = 0; private hold = 20_000; private no = false;
  constructor() { heat.level = heat.down = heat.slow = 0; heat.acted = false; }
  /** After every picture. work: how long it took. load: how much there was to do (1 = usual). gap: time since the last one, want: what it should be. mine: the player chose this sharpness, so it is his. */
  picture(work: number, load: number, gap: number, want: number, mine: boolean, can = false): 'less' | 'ask' | 'slow' | null {
    if (gap > 400) { this.n = 0; this.span = 0; this.work = []; return null; }  // came back from somewhere else
    this.hold -= gap; this.n++; this.span += gap; this.work.push(work / load);
    if (this.n % 90 === 0) { const slow = this.span / 90 > want * 1.22; this.span = 0; this.late = slow ? this.late + 1 : 0; if (this.late >= 2 && (this.hold <= 0 || can && this.hold < 14_000)) return this.less(mine, can); }
    if (this.work.length < BLOCK) return null; const m = middle(this.work); this.work = []; this.blocks++;
    if (this.blocks <= 3) { this.base = this.base ? Math.min(this.base, m) : m; return null; }  // how fast the phone is while it is cool
    this.hot = m > this.base * 1.3 && m > this.base + 1 ? this.hot + 1 : 0; return this.hot >= 3 && this.hold <= 0 ? this.less(mine, can) : null;
  }
  private less(mine: boolean, can: boolean): 'less' | 'ask' | 'slow' | null { this.late = this.hot = 0; if (can) { /* fewer pictures first: nothing else helps as much, and it stays even */ heat.slow++; this.fresh(); return 'slow'; } this.hold = 25_000; if (heat.level < (mine ? FREE : LEVELS)) { heat.level++; heat.acted = true; return 'less'; } if (!mine || this.no) return null; return 'ask'; }
  /** what the player said. Yes: one step of quality down, and what was taken away comes back. No: he is not asked again in this match. */
  answer(yes: boolean) { this.hold = 25_000; if (!yes) { this.no = true; return; } heat.down++; heat.level = 0; heat.acted = true; this.fresh(); }
  /** the picture has become another one: learn again how long it takes */
  fresh() { this.blocks = 0; this.base = 0; this.work = []; this.hold = Math.max(this.hold, 12_000); }
}
