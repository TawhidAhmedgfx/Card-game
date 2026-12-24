export interface Box { w: number; h: number; wide: boolean; lift?: boolean; tall?: boolean } // lift: the last seat moves up to leave room for the tutor. tall: two rows of cards in your hand
/** Seat centres in percent. You sit bottom left (bottom centre when only watching); the rest go round the rim. */
export function place(i: number, me: number, n: number, { wide, lift, tall }: Box) {
  const k = (i - Math.max(0, me) + n) % n;
  if (k === 0) return me < 0 ? { x: 50, y: wide ? 80 : 69 } : wide ? { x: 8.5, y: 79 } : { x: 13, y: tall ? 66 : 74 };
  if (n === 2) return { x: 50, y: wide ? 14 : 12 };
  // Even steps along the rim itself, so ten players do not crowd at the ends
  const c = wide ? { x: 50, y: 43, rx: n > 6 ? 43 : 40, ry: 28, asp: 0.45 } : { x: 50, y: 39, rx: 38, ry: 26, asp: 1.9 };
  const half = n <= 4 ? 90 * ((n - 2) / 2) : n > 6 ? 104 : 96, pts: { x: number; y: number; d: number }[] = [];
  for (let a = -half; a <= half; a += 2) {
    const r = ((270 + a) * Math.PI) / 180, x = c.x + c.rx * Math.cos(r), y = c.y + c.ry * Math.sin(r), q = pts.at(-1);
    pts.push({ x, y, d: q ? q.d + Math.hypot(x - q.x, (y - q.y) * c.asp) : 0 });
  }
  const want = (pts.at(-1)!.d * (k - 1)) / (n - 2);
  const at = pts.find(q => q.d >= want - 1e-6) ?? pts.at(-1)!;
  return lift && k === n - 1 ? { x: at.x, y: at.y - (n > 6 ? 3 : 10) } : at;
}
export const MID = (wide: boolean) => (wide ? 42 : 39);
/** Where your own cards are, how big they get and how high they reach. row = distance between two rows. */
export function handBox(box: Box, big: boolean, side: boolean, kind = '', rows = 1) {
  const { w, h, wide } = box, k = big ? 1.12 : 1, many = kind === 'rummy' || kind === 'marriage', few = kind === 'twentynine';
  const card = (wide ? Math.min(h * (many ? 0.225 : 0.25), 128) : Math.min(w * (kind === 'marriage' ? 0.165 : many ? 0.185 : few ? 0.215 : 0.2), 108)) * k, row = card * 1.06;
  return { mid: wide ? (side ? 46.5 : 50) : 50, span: wide ? w * (side ? 0.55 : w < 740 ? 0.58 : 0.64) : w - 16, card, row, tall: card * 1.5 + (rows - 1) * row + (many ? 18 : 0) };
}
