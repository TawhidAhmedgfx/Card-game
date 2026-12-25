import { describe, expect, it } from 'vitest'; import { away, free, type Box } from '../src/dz/panel';
const room: Box = { x: 6, y: 6, w: 903, h: 400 }, size = { w: 340, h: 280 }, at = (p: { x: number; y: number }, s = size, r = room): Box => ({ x: r.x + p.x * (r.w - s.w), y: r.y + p.y * (r.h - s.h), ...s });
describe('the panel of the button editor', () => {
  it('goes away from a chosen button wherever that lies, and stays on the screen', () => { for (let x = 30; x < 880; x += 25) for (let y = 30; y < 380; y += 25) { const b = { x: x - 27, y: y - 27, w: 54, h: 54 }, p = away(b, { x: 0.36, y: 0.3 }, size, room), q = at(p); expect(free(q, b), `${x},${y}`).toBe(true); expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(1); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(1); } });
  it('hides as little as it can where nothing is free', () => { const r = { x: 6, y: 6, w: 556, h: 308 }, s = { w: 300, h: 290 }, b = { x: 250, y: 120, w: 80, h: 80 }, q = at(away(b, { x: 0.5, y: 0.5 }, s, r), s, r); expect(q.x === 6 || q.x + q.w === 562).toBe(true); });
  it('takes the nearest free place', () => { const b = { x: 200, y: 100, w: 54, h: 54 }, p = at(away(b, { x: 0.36, y: 0.3 }, size, room)); expect(Math.abs(p.x - (6 + 0.36 * 563))).toBeLessThan(150); });
});
