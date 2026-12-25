/** Where a movable panel stands. All places in points of the screen, XY as a share of the room that is left for it. */
export type XY = { x: number; y: number }; export type Box = { x: number; y: number; w: number; h: number };
const GAP = 8; export const free = (p: Box, b: Box) => p.x > b.x + b.w + GAP || p.x + p.w < b.x - GAP || p.y > b.y + b.h + GAP || p.y + p.h < b.y - GAP;
const over = (p: Box, b: Box) => Math.max(0, Math.min(p.x + p.w, b.x + b.w) - Math.max(p.x, b.x)) * Math.max(0, Math.min(p.y + p.h, b.y + b.h) - Math.max(p.y, b.y));
/** The nearest place where the panel does not lie on button b; when there is none, the one that hides the least of it. Of two equal places the one that hides fewer other buttons. */
export function away(b: Box, from: XY, size: { w: number; h: number }, room: Box, others: Box[] = []): XY {
  const W = Math.max(1, room.w - size.w), H = Math.max(1, room.h - size.h), xs = [0, 0.25, 0.5, 0.75, 1, (b.x - GAP - 1 - size.w - room.x) / W, (b.x + b.w + GAP + 1 - room.x) / W], ys = [0, 0.5, 1, from.y, (b.y - GAP - 1 - size.h - room.y) / H, (b.y + b.h + GAP + 1 - room.y) / H]; let best = from, least = Infinity;
  for (const x of xs) for (const y of ys) { if (x < 0 || x > 1 || y < 0 || y > 1) continue; const p = { x: room.x + x * W, y: room.y + y * H, ...size }, cost = (free(p, b) ? 0 : 1e6 + over(p, b)) + Math.hypot((x - from.x) * W, (y - from.y) * H) + others.filter(o => over(p, o) > o.w * o.h * 0.3).length * 25; if (cost < least) { least = cost; best = { x, y }; } }
  return best;
}
