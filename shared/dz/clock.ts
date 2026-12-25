// The day of a match: what hour it is, and when it rains. Worked out from the number of the match, so every phone sees the same sky.
import { CLOCK, type Rules } from './config'; import { rng } from './loot';
export interface SkyPlan { /** hour at the start */ from: number; run: boolean; /** when the rain begins and ends, ms of the match */ rain: [number, number] | null }
export interface Hour { h: number; /** 0 dry .. 1 full rain */ wet: number }
const DAY = CLOCK.day, ALL = CLOCK.day + CLOCK.night, clamp = (v: number) => Math.max(0, Math.min(1, v));
/** ms since sunrise <-> hour of the day; the night passes a little faster */
const hourAt = (ms: number) => { const t = ((ms % ALL) + ALL) % ALL; return t < DAY ? 6 + 12 * t / DAY : (18 + 12 * (t - DAY) / CLOCK.night) % 24; }, msAt = (h: number) => { const x = ((h - 6) % 24 + 24) % 24; return x < 12 ? x / 12 * DAY : DAY + (x - 12) / 12 * CLOCK.night; };
export const FIXED = { day: 10, evening: 16.15, night: 0, rain: 11 } as const;
export function skyPlan(seed: number, R: Pick<Rules, 'weather'>): SkyPlan {
  const r = rng(seed ^ 0x2c1b3c6d); r(); if (R.weather !== 'auto') return { from: FIXED[R.weather], run: false, rain: R.weather === 'rain' ? [-1e9, 1e12] : null };
  // half of the matches begin by day, half at night, and always so that the sun sets or rises within a few minutes
  const night = r() < 0.5, before = CLOCK.soon[0] + r() * (CLOCK.soon[1] - CLOCK.soon[0]), from = hourAt((night ? ALL : DAY) - before), wet = r() < CLOCK.rain, at = 60_000 + r() * 480_000; return { from, run: true, rain: wet ? [at, at + 130_000 + r() * 110_000] : null };
}
export function skyAt(p: SkyPlan, ms: number): Hour { const h = p.run ? hourAt(msAt(p.from) + Math.max(0, ms)) : p.from, e = CLOCK.blend; return { h, wet: p.rain ? Math.min(clamp((ms - p.rain[0]) / e), clamp((p.rain[1] - ms) / e)) : 0 }; }
/** how dark it is: 0 by day, 1 in the middle of the night */
export const darkAt = (h: number) => h < 12 ? clamp((6.1 - h) / 1.1) : clamp((h - 17.9) / 1.1);
/** what a phone up to 3.1 gets told, it knows only three kinds of sky */
export const oldSky = (p: SkyPlan) => p.rain && p.rain[0] < 0 ? 'rain' as const : p.from > 8 && p.from < 15 ? 'day' as const : 'evening' as const;
