/** Houses you can walk into: walls with doors and windows, stairs, balconies, roofs, and what stands in the rooms. */
import { placed, at, box, prop, chance, cyl, door, extra, F, inside, lamp, pane, pick, poster, quad, rnd, rod, sign, slab, solid, spot, stairs, wire, type Tint, type V } from './kit';
import { bed, table, chair, sofa, almirah, fridge, stove, shelf, tv, fan, desk, sacks, tank, plantpot, counter, crate, rack, gas } from './props';
export type Op = { at: number; w: number; y0: number; y1: number; k: 'door' | 'gap' | 'win' | 'grill' | 'hole' | 'shutter'; lock?: number; hood?: boolean };
type Face = { l: string; t?: Tint };
/** A wall from (x0,z0) to (x1,z1). Its left side seen along the way is A, the other B. */
export function wall(x0: number, z0: number, x1: number, z1: number, y: number, h: number, t: number, ops: Op[], A: Face, B: Face, o: { soft?: boolean; ends?: string; cap?: boolean; frame?: Tint } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0); if (L < 0.05) return;
  at(x0, y, z0, yaw, () => {
    const piece = (a: number, b: number, lo: number, hi: number, skip: string) => { if (b - a < 0.01 || hi - lo < 0.01) return; box((a + b) / 2, lo, 0, b - a, hi - lo, t, A.l, { tint: A.t, back: B.l, backTint: B.t, skip: skip + (o.cap ? '' : hi >= h - 0.01 ? 't' : '') + (lo <= 0.01 ? 'b' : ''), f: o.soft ? F.soft : 0 }); };
    const s = [...ops].sort((a, b) => a.at - b.at); let x = 0; for (const p of s) { const a = p.at - p.w / 2, b = p.at + p.w / 2; piece(x, a, 0, h, ''); piece(a, b, 0, p.y0, 'ew'); piece(a, b, p.y1, h, 'ew'); opening(p, t, o.frame); x = b; } piece(x, L, 0, h, '');
  });
}
function opening(p: Op, t: number, _frame?: Tint) {
  const h = +(p.y1 - p.y0).toFixed(2), w = +p.w.toFixed(2), m = p.at, f = 0.055, T = t > 0.15 ? 0.25 : 0.15;
  if (p.k === 'hole' || p.k === 'gap') return; const frame = (sill: boolean) => { const wood = { tint: pick<Tint>([[0.5, 0.42, 0.34], [0.32, 0.45, 0.42], [0.62, 0.55, 0.44]]), no: true }; box(-w / 2 + f / 2, 0, 0, f, h, T, 'wood', { ...wood, skip: 'tb' }); box(w / 2 - f / 2, 0, 0, f, h, T, 'wood', { ...wood, skip: 'tb' }); box(0, h - f, 0, w, f, T, 'wood', { ...wood, skip: 'tew' }); if (sill) box(0, 0, 0, w + 0.1, f, T + 0.1, 'conc', { no: true, skip: 'b' }); };
  if (p.k === 'door') { prop(`df${w}x${h}`, 3, m, p.y0, 0, 0, () => frame(false)); door(m, p.y0, 0, 0, p.w - 0.1, h - 0.05, p.lock ? 1 : 0, p.lock); return; }
  if (p.k === 'shutter') { const up = Math.round(rnd(5, 9)) / 10; box(m, p.y0 + h * up, 0, p.w, h * (1 - up), 0.05, 'shutter', { tint: pick<Tint>([[0.55, 0.62, 0.7], [0.5, 0.6, 0.5], [0.62, 0.6, 0.56], [0.7, 0.45, 0.35]]), tag: 0, cut: 9, skip: 'ewt' }); return; }
  const leaf = chance(0.35), gr = p.k === 'grill';
  prop(`w${gr ? 'g' : 'n'}${leaf ? 'l' : ''}${w}x${h}x${T}`, 3, m, p.y0, 0, 0, () => { frame(true); if (gr) { const n = Math.max(3, Math.round(w / 0.15)), o = { no: true, skip: 'tb', tint: [0.45, 0.5, 0.45] as Tint }; for (let i = 1; i < n; i++) box(-w / 2 + w * i / n, 0, 0, 0.014, h, 0.014, 'rust', o); for (const q of [0.33, 0.66]) box(0, h * q, 0, w, 0.014, 0.02, 'rust', { ...o, skip: 'ew' }); solid(0, 0, 0, 0, w, h, 0.05, 2, F.bars | F.see); } if (leaf) { const c = pick<Tint>([[0.35, 0.55, 0.5], [0.5, 0.36, 0.26], [0.32, 0.42, 0.6]]); for (const s of [-1, 1]) at(s * w / 2, 0, T / 2, s * -rnd(1.9, 2.8) + (s < 0 ? Math.PI : 0), () => box(w / 4, 0.02, 0, w / 2, h - 0.04, 0.03, 'bplank', { no: true, tint: c })); } });
  if (!gr && chance(0.62)) pane(m, p.y0 + f, 0, 0, p.w - f * 2, h - f * 2);
  if (p.hood !== false) box(m, p.y1 + 0.12, t / 2 + 0.22, p.w + 0.36, 0.07, 0.46, 'conc', { tag: 0, cut: 9, skip: 'n' });
}
const win = (at: number, w = 1.3, k: Op['k'] = 'win', y0 = 0.9, y1 = 2.2): Op => ({ at, w, y0, y1, k }); const dor = (at: number, w = 1.05, lock?: number): Op => ({ at, w, y0: 0, y1: 2.15, k: 'door', lock }); const gap = (at: number, w = 1.3, y1 = 2.35): Op => ({ at, w, y0: 0, y1, k: 'gap' });
export type Style = { out: Face; base?: Face; in: Face; floor: string; frame?: Tint };
export const STYLES: Style[] = [
  { out: { l: 'yellow', t: [1, 1, 1] }, in: { l: 'white', t: [0.92, 0.95, 0.88] }, floor: 'mosaic' }, { out: { l: 'plaster', t: [0.5, 0.95, 0.94] }, in: { l: 'white', t: [0.78, 0.92, 0.95] }, floor: 'floor' }, { out: { l: 'plaster', t: [1.06, 0.74, 0.6] }, in: { l: 'white', t: [1, 0.93, 0.82] }, floor: 'mosaic' },
  { out: { l: 'plaster', t: [1.08, 1.08, 1.06] }, in: { l: 'white', t: [0.96, 0.88, 0.75] }, floor: 'floor' }, { out: { l: 'crumb' }, in: { l: 'white', t: [1, 0.86, 0.6] }, floor: 'floor' }, { out: { l: 'oldbrick' }, in: { l: 'white', t: [0.86, 0.84, 0.76] }, floor: 'floor' }, { out: { l: 'worn' }, in: { l: 'white', t: [0.96, 0.78, 0.63] }, floor: 'floor' },
  { out: { l: 'plaster', t: [1.1, 1.04, 0.86] }, in: { l: 'white', t: [0.82, 0.93, 0.84] }, floor: 'mosaic' }, { out: { l: 'brick' }, in: { l: 'white', t: [0.88, 0.87, 0.84] }, floor: 'slab' }, { out: { l: 'greenp' }, in: { l: 'white', t: [0.86, 0.95, 0.84] }, floor: 'floor' }, { out: { l: 'plaster', t: [1.04, 0.62, 0.72] }, in: { l: 'white', t: [0.98, 0.9, 0.9] }, floor: 'mosaic' }];
/** ceilings are whitewashed, so rooms get light from above */
const lime = { under: 'white', underTint: [1.02, 1, 0.95] as Tint };
export type House = { w: number; d: number; n: number; style: Style; fh?: number; balcony?: boolean; shop?: number[]; roof?: 'flat' | 'open'; kind?: 'home' | 'office' | 'school' | 'thana' | 'bank' | 'factory' | 'empty'; signs?: [number, number][]; locked?: number };
/** Rectangular house. Front faces +z. Stairs in the back left corner, a hall in front of them, rooms around. */
export function house(o: House) {
  const { w, d, n, style: S } = o, fh = o.fh ?? 3.05, X = w / 2, Z = d / 2, T = 0.22, sw = 2.9, sd = 5.0, zm = -Z + sd, xs = -X + sw, plinth = 0.45, frame = S.frame, wide = w > 8.4, xh = wide ? Math.min(X - 3, -X + w * 0.52) : X, kind = o.kind ?? 'home', out = S.out, inn = S.in, shop = o.shop?.length ? o.shop : null;
  box(0, -0.6, 0, w + 0.3, plinth + 0.6, d + 0.3, out.l === 'brick' ? 'brick' : 'cement', { top: 'slab', skip: 'b' });
  if (shop) stepUp(0, Z + 0.15, plinth, w - 0.5); else stepUp((xh - X) / 2, Z + 0.15, plinth, 1.8); spot('porch', (xh - X) / 2, 0, Z + 2, 0);
  for (let f = 0; f < n; f++) {  // the walls go up to the next floor: a slab lies only over the rooms, not over the stairs
    const y = plinth + f * fh, top = f === n - 1, H = fh - 0.16;
    inside(1, () => quad([xs, y + 0.012, Z - T], [X - T, y + 0.012, Z - T], [X - T, y + 0.012, -Z + T], [xs, y + 0.012, -Z + T], S.floor)); inside(1, () => quad([-X + T, y + 0.012, Z - T], [xs, y + 0.012, Z - T], [xs, y + 0.012, zm - 0.9], [-X + T, y + 0.012, zm - 0.9], S.floor));
    // ceiling, with a hole over the stairs
    const cy = y + H; box((xs + X) / 2, cy, 0, X - xs, 0.16, d, 'slab', { ...lime, tag: 0, cut: 2 }); box((-X + xs) / 2, cy, (zm - 0.9 + Z) / 2, sw, 0.16, Z - zm + 0.9, 'slab', { ...lime, tag: 0, cut: 2 }); if (top && o.roof === 'open') { /* stays open */ }
    // front
    const fw: Op[] = [], bal = f > 0 && o.balcony !== false && kind === 'home', fk: Op['k'] = f === 0 ? 'grill' : 'win', big = kind === 'office' || kind === 'bank' || kind === 'thana';
    if (shop && f === 0) for (const s of shop) fw.push({ at: s, w: 2.7, y0: 0, y1: 2.55, k: 'shutter' });
    else if (f === 0) { fw.push(dor((xh + X) / 2, big ? 1.5 : 1.15, o.locked)); if ((xh + X) / 2 > 2.6) fw.push(win(1.1, 1, fk)); if (wide) fw.push(win((xh + X) + (X - xh) / 2, 1.5, fk)); }
    else { if (bal) fw.push(dor((xh + X) / 2, 1)); else fw.push(win((xh + X) / 2, 1.5, fk)); if (wide) fw.push(win((xh + X) + (X - xh) / 2, 1.6, fk)); }
    wall(-X, Z - T / 2, X, Z - T / 2, y, fh, T, fw, out, inn, { frame, cap: top });
    wall(X - T / 2, Z, X - T / 2, -Z, y, fh, T, [win(Z - zm > 4 ? (Z - zm) / 2 : 1.6, 1.3, chance(0.5) ? 'win' : 'grill'), win(Z - zm + sd / 2, 1.2, chance(0.5) ? 'win' : 'grill')], out, inn, { frame, cap: top });
    const back: Op[] = [win(X - (xs + X) / 2, 1.2, chance(0.4) ? 'win' : 'grill'), win(w - sw / 2, 0.9, 'hole', 1.5, 2.2)]; if (f === 0 && kind !== 'bank' && chance(0.75)) back[0] = dor(X - (xs + X) / 2, 1); wall(X, -Z + T / 2, -X, -Z + T / 2, y, fh, T, back, out, inn, { frame, cap: top }); if (f === 0) stepUp((xs + X) / 2, -Z - 0.15, plinth, 1.3, -1);
    wall(-X + T / 2, -Z, -X + T / 2, Z, y, fh, T, Z - zm > 3.2 ? [win(sd + (Z - zm) / 2, 1.3, chance(0.5) ? 'win' : 'grill')] : [], out, inn, { frame, cap: top });
    // inside walls
    inside(1, () => {
      const xk = X - xs > 5.4 ? xs + (X - xs) * 0.42 : X, t = 0.12, mid: Op[] = [gap(sw / 2 + 0.05, sw - 0.5)]; const into = (x: number) => mid.push({ ...dor(x + X, 0.95), k: chance(0.7) ? 'door' : 'gap' });
      if (kind !== 'factory') {
        if (xk < X) { into(Math.min(xh - 0.8, (xs + xk) / 2)); into((Math.max(xk, xh) + X) / 2); wall(xk, zm, xk, -Z + T, y, H, t, xh < xk + 0.6 && mid.length < 3 ? [dor(1)] : [], inn, inn); } else into((xs + X) / 2);
        wall(-X + T, zm, X - T, zm, y, fh, t, mid.map(m => ({ ...m, at: m.at - T })), inn, inn); wall(xs, -Z + T, xs, zm, y, fh, t, [], inn, inn); if (wide) wall(xh, Z - T, xh, zm, y, H, t, [{ ...dor((Z - zm) * 0.55, 1), k: 'gap' }], inn, inn);
      }
      ceil = H; furnish(kind, f, { x0: -X + T, x1: xh, z0: zm + 0.1, z1: Z - T, y }, wide ? { x0: xh + 0.1, x1: X - T, z0: zm + 0.1, z1: Z - T, y } : null, { x0: xs + 0.1, x1: xk - 0.06, z0: -Z + T, z1: zm - 0.1, y }, xk < X ? { x0: xk + 0.1, x1: X - T, z0: -Z + T, z1: zm - 0.1, y } : null, shop && f === 0 ? shop.length : 0);
      // stairs: up along the left, turn, up along the right
      const run = 3.1, half = fh / 2, zs = zm - 0.9; at(-X + T + 0.62, y, zs - run / 2, Math.PI, () => stairs(0, 0, 0, 1.2, half, run, 8, 'floor', lime)); flip(-X + T + 0.62, xs - 0.7, y, zs, run, half, sw - T); if (!top) bulb((-X + xs) / 2, y + half + fh - 0.16, zs - run - 0.45, 5.5);
    });
    if (bal) { const bw = Math.min(xh + X, 5.2), bx = (xh - X) / 2; box(bx, y - 0.12, Z + 0.6, bw, 0.14, 1.25, 'conc', { cut: 2 }); railing(bx - bw / 2, Z + 1.18, bx + bw / 2, Z + 1.18, y); railing(bx - bw / 2, Z, bx - bw / 2, Z + 1.18, y); railing(bx + bw / 2, Z + 1.18, bx + bw / 2, Z, y); if (chance(0.5)) clothes([bx - bw / 2 + 0.2, y + 2.1, Z + 1.0], [bx + bw / 2 - 0.2, y + 2.1, Z + 1.0]); if (chance(0.5)) plantpot(bx + bw / 2 - 0.35, y, Z + 0.9); }
    box(0, y + H + 0.02, 0, w + 0.16, 0.12, d + 0.16, 'conc', { no: true, skip: 'tb', cut: 3 });
  }
  roof(o, plinth + n * fh, S, zm, xs, X, Z, T); if (o.signs) for (const [i, x] of o.signs) sign(i, x, plinth + 2.62, Z + 0.12, 2.6, 0.62 * 2);
}
/** the second flight runs back towards the front, beside the first */
function flip(xa: number, xb: number, y: number, zs: number, run: number, half: number, sw: number) {
  const zl = zs - run; box((xa + xb) / 2, y + half - 0.14, zl - 0.45, sw, 0.14, 0.9, 'floor', { ...lime, cut: 9 }); at(xb, y + half, zs - run / 2, 0, () => stairs(0, 0, 0, 1.2, half, run, 8, 'floor', lime)); rod([(xa + xb) / 2, y + 0.9, zs], [(xa + xb) / 2, y + half + 0.9, zl], 0.02, 'rust', { tag: 2, cut: 9 });
}
function stepUp(x: number, z: number, h: number, w: number, dir = 1) { for (let i = 0; i < 2; i++) box(x, 0, z + dir * (0.3 * (1.5 - i) - 0.15), w, h * (i + 1) / 3, 0.3, 'cement', { skip: 'b', no: true, cut: 9 }); at(x, 0, z + dir * 0.45, dir > 0 ? Math.PI : 0, () => solid(1, 0, -0.05, 0, w, h + 0.05, 0.95, 0)); }
export function railing(x0: number, z0: number, x1: number, z1: number, y: number, h = 0.95) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(2, Math.round(L / 0.22)); prop(`rail${L.toFixed(1)}x${h}`, 1, x0, y, z0, yaw, () => { for (let i = 0; i <= n; i++) box(L * i / n, 0, 0, 0.018, h, 0.018, 'rust', { tag: 2, no: true, skip: 'tb', cut: 9, tint: [0.5, 0.55, 0.5] }); box(L / 2, h, 0, L, 0.04, 0.06, 'wood', { tag: 2, no: true, cut: 9 }); solid(0, L / 2, 0, 0, L, h, 0.06, 2, F.bars | F.see); });
}
export function clothes(a: V, b: V) {
  wire(a, b, 0.12, 0.008); const n = Math.floor(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.75), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]); for (let i = 0; i < n; i++) if (chance(0.75)) { const t = (i + 0.5) / n, w = 0.55, h = pick([0.55, 0.8, 1.1]); const cc = `cloth${Math.round(w * 10)}x${Math.round(h * 4)}`; prop(cc, 6, a[0] + (b[0] - a[0]) * t, a[1] - h - 0.48 * t * (1 - t) + 0.02, a[2] + (b[2] - a[2]) * t, yaw + rnd(-0.12, 0.12), () => { const l = pick(['check', 'cloth', 'cloth', 'check']), c = pick<Tint>([[0.9, 0.25, 0.22], [0.25, 0.5, 0.8], [0.95, 0.9, 0.8], [0.3, 0.65, 0.4], [0.9, 0.65, 0.2], [0.6, 0.3, 0.6]]); box(0, 0, 0, w, h, 0.012, l, { no: true, tint: c, cut: 0.6 }); }); }
}
function roof(o: House, y: number, S: Style, zm: number, xs: number, X: number, Z: number, T: number) {
  const moss = (x0: number, x1: number, z0: number, z1: number, lay = 'mossy') => box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.03, z1 - z0, lay, { no: true, skip: 'nsewb', cut: 2, tint: lay === 'mossy' ? [1.3, 1.16, 1.1] : undefined });  // never over the opening of the stairs: who comes up would stand in it up to the chest
  moss(xs, X - 0.05, -Z + 0.05, Z - 0.05); moss(-X + 0.05, xs, zm, Z - 0.05); moss(-X + 0.05, xs, zm - 0.9, zm, S.floor); const h = 0.85, t = 0.14, A = S.out; for (const [a, b, c, d] of [[-X, Z - t / 2, X, Z - t / 2], [X - t / 2, Z, X - t / 2, -Z], [X, -Z + t / 2, -X, -Z + t / 2], [-X + t / 2, -Z, -X + t / 2, Z]] as const) wall(a, b, c, d, y, h, t, [], A, { l: 'cement' }, { cap: true });
  // the little room over the stairs
  const sw = xs + X, zc = zm - 0.9; at(0, y, 0, 0, () => { wall(xs, zm, xs, -Z + t, 0, 2.3, 0.14, [], { l: 'cement' }, S.in, {}); wall(-X + t, zm, xs, zm, 0, 2.3, 0.14, [{ at: (sw - t) / 2, w: 1.0, y0: 0, y1: 2, k: chance(0.6) ? 'door' : 'gap' }], { l: 'cement' }, S.in, {}); wall(-X + t / 2, -Z, -X + t / 2, zm, 0.85, 1.45, 0.14, [], A, S.in); wall(xs, -Z + t / 2, -X, -Z + t / 2, 0.85, 1.45, 0.14, [], A, S.in); box((-X + xs) / 2, 2.3, (-Z + zm) / 2, sw + 0.3, 0.12, zm + Z + 0.3, 'slab', { ...lime, cut: 2 }); });
  void zc; void T; const tx = X - 1.3, tz = -Z + 1.4; if (chance(0.8)) at(tx, y, tz, 0, () => { for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) box(a!, 0, b!, 0.2, 1.1, 0.2, 'brick', { cut: 9 }); box(0, 1.1, 0, 1.6, 0.12, 1.6, 'slab', { cut: 9 }); tank(0, 1.22, 0); });
  if (chance(0.7) && o.w > 7) clothes([-X + sw + 0.8, y + 1.9, Z - 1], [X - 0.8, y + 1.9, Z - 1.2]); for (let i = 0; i < 3; i++) if (chance(0.5)) plantpot(rnd(xs + 0.5, X - 0.5), y, Z - 0.5); if (chance(0.45)) for (let i = 0; i < 5; i++) rod([X - 0.3 - i * 0.5, y, -Z + 0.2], [X - 0.3 - i * 0.5, y + rnd(1, 1.5), -Z + 0.2], 0.012, 'rust', { tag: 2, seg: 3, cut: 9 }); spot('roof', (xs + X) / 2, y, 0); spot('loot', rnd(xs + 0.6, X - 1), y, rnd(-1, Z - 1)); if (chance(0.5)) crate(rnd(xs + 1, X - 2), y, Z - 1.6);
}
/** a bare bulb on a short wire: every room and every landing has one */
const bulb = (x: number, y: number, z: number, r = 6) => extra(() => { prop('bulb', 1, x, y, z, 0, () => { rod([0, -0.16, 0], [0, 0, 0], 0.006, 'dark', { seg: 3, no: true, cut: 9 }); cyl(0, -0.2, 0, 0.018, 0.05, 'dark', { seg: 6, no: true, cut: 9 }); cyl(0, -0.29, 0, 0.034, 0.09, 'white', { r1: 0.022, seg: 8, no: true, cut: 9, tint: [1.6, 1.55, 1.4] }); }); lamp(x, y - 0.26, z, r); });
let ceil = 2.89;  // how high the ceiling of the rooms is that are being furnished
type Room = { x0: number; x1: number; z0: number; z1: number; y: number };
/** Puts furniture along the walls. Nothing stands in the way of the doors, which sit in the middle of the dividing wall. */
function furnish(kind: string, f: number, hall: Room, front: Room | null, a: Room, b: Room | null, shops: number) {
  const W = (r: Room) => r.x1 - r.x0, D = (r: Room) => r.z1 - r.z0, lootIn = (r: Room, n = 1) => { for (let i = 0; i < n; i++) spot('loot', rnd(r.x0 + 0.5, r.x1 - 0.5), r.y, rnd(r.z0 + 0.5, r.z1 - 0.5)); }; const L = Math.PI / 2;
  spot('room', (hall.x0 + hall.x1) / 2, hall.y, (hall.z0 + hall.z1) / 2); if (chance(0.7)) fan((hall.x0 + hall.x1) / 2, hall.y + ceil, (hall.z0 + hall.z1) / 2); bulb((hall.x0 + hall.x1) / 2 + 0.9, hall.y + ceil, (hall.z0 + hall.z1) / 2, 7);
  for (const r of [front, a, b]) if (r) bulb((r.x0 + r.x1) / 2, r.y + ceil, (r.z0 + r.z1) / 2);
  if (kind === 'empty') { lootIn(hall, 2); lootIn(a); if (b) lootIn(b); return; }
  if (kind === 'factory') { return; }
  if (shops) { for (const r of front ? [hall, front] : [hall]) { counter((r.x0 + r.x1) / 2, r.y, r.z1 - 1.1, Math.min(2.2, W(r) - 1.2)); rack(r.x0 + 0.25, r.y, r.z0 + D(r) * 0.62, L, Math.min(2, D(r) - 1.6)); if (chance(0.6)) sacks(r.x1 - 0.5, r.y, r.z0 + 0.7, 3); lootIn(r, 2); } if (b) lootIn(b); stove(a.x0 + 0.7, a.y, a.z0 + 0.45); lootIn(a); spot('food', a.x0 + 1.4, a.y + 0.02, a.z0 + 0.8); return; }
  if (kind === 'school') { for (const r of [hall, front, b]) if (r) { for (let i = 0; i < Math.floor((W(r) - 1.4) / 1.7); i++) for (let j = 0; j < Math.floor((D(r) - 1.6) / 1.25); j++) desk(r.x0 + 1.3 + i * 1.7, r.y, r.z0 + 1.4 + j * 1.25, 0); box(r.x1 - 0.03, r.y + 0.9, (r.z0 + r.z1) / 2, 0.04, 1.1, 2.2, 'dark', { no: true, tag: 1, tint: [0.7, 1.5, 0.9], cut: 9 }); lootIn(r, 2); } lootIn(a); return; }
  if (kind !== 'home') { for (const r of [hall, front, b]) if (r) { table(r.x1 - 1, r.y, r.z0 + D(r) * 0.55, 1.4, 0.7, L); chair(r.x1 - 1.7, r.y, r.z0 + D(r) * 0.55, -L); chair(r.x1 - 0.45, r.y, r.z0 + D(r) * 0.55, L); almirah(r.x0 + 0.32, r.y, r.z0 + 0.7, L, [0.5, 0.56, 0.6]); if (chance(0.5)) shelf(r.x0 + 0.2, r.y, r.z1 - 1, L); lootIn(r, 2); } lootIn(a, 2); spot('deep', (a.x0 + a.x1) / 2, a.y, (a.z0 + a.z1) / 2); return; }
  // a home: living room, bedrooms, kitchen
  if (f === 0) { sofa(hall.x0 + 0.5, hall.y, (hall.z0 + hall.z1) / 2 + 0.2, L); table(hall.x0 + 1.5, hall.y, (hall.z0 + hall.z1) / 2 + 0.2, 0.9, 0.55, L, 0.42); if (W(hall) > 3.4) tv(hall.x1 - 0.3, hall.y, hall.z1 - 1.1, -L); } else { table((hall.x0 + hall.x1) / 2, hall.y, hall.z0 + D(hall) * 0.45, 1.5, 0.85, 0); chair((hall.x0 + hall.x1) / 2 - 0.45, hall.y, hall.z0 + D(hall) * 0.45 + 0.75, Math.PI + rnd(-0.4, 0.4)); chair((hall.x0 + hall.x1) / 2 + 0.4, hall.y, hall.z0 + D(hall) * 0.45 - 0.75, rnd(-0.4, 0.4)); spot('food', (hall.x0 + hall.x1) / 2, hall.y + 0.77, hall.z0 + D(hall) * 0.45); }
  lootIn(hall); if (front) { bed(front.x1 - 0.85, front.y, front.z1 - 1.15, 0); almirah(front.x0 + 0.32, front.y, front.z1 - 0.75, L); if (D(front) > 3.4) table(front.x1 - 0.4, front.y, front.z0 + 0.7, 0.9, 0.5, L); lootIn(front); }
  if (f === 0 || !b) { stove(a.x0 + 0.75, a.y, a.z0 + 0.4); fridge(a.x1 - 0.42, a.y, a.z0 + 0.42, 0); shelf(a.x0 + 0.2, a.y, a.z0 + D(a) * 0.55, L); gas(a.x0 + 1.75, a.y, a.z0 + 0.3); if (a.x1 - a.x0 < 2.7) placed.pop(); /* in a narrow kitchen the bottle would stand inside the fridge: not drawn there */ spot('food', a.x0 + 0.7, a.y + 0.86, a.z0 + 0.4); } else { bed(a.x0 + 0.85, a.y, a.z0 + 1.15, Math.PI); }
  lootIn(a); if (b) { bed(b.x1 - 0.85, b.y, b.z0 + 1.15, Math.PI); almirah(b.x0 + 0.75, b.y, b.z0 + 0.32, 0); if (chance(0.5)) chair(b.x0 + 0.6, b.y, b.z1 - 0.9, rnd(0, 6)); lootIn(b); }
  if (chance(0.5)) poster(Math.floor(rnd(16)), hall.x0 + 0.01, hall.y + 1.3, hall.z0 + 0.8, 0.6, L);
}
/** Village house of tin on a mud plinth, or of mud with a thatched roof. */
export function tinhouse(w: number, d: number, k: 'tin' | 'mud', rooms = 1) {
  const X = w / 2, Z = d / 2, y = 0.42, h = 2.35, t = k === 'mud' ? 0.3 : 0.06, col = k === 'mud' ? null : pick<Tint>([[0.75, 0.85, 0.9], [0.55, 0.75, 0.68], [0.85, 0.82, 0.78], [0.8, 0.6, 0.5]]), A: Face = k === 'mud' ? { l: 'soil', t: [1.35, 1.25, 1.15] } : { l: chance(0.5) ? 'tin' : 'rusttin', t: col! }, B: Face = k === 'mud' ? { l: 'soil', t: [1.6, 1.52, 1.42] } : { l: 'mat', t: [1.95, 1.85, 1.65] }, soft = k === 'tin';
  box(0, -0.5, 0, w + 1.2, y + 0.5, d + 1.4, 'soil', { tint: [1.2, 1.12, 1.05], skip: 'b' }); stepUp(0, Z + 0.7, y, 1.6); inside(1, () => quad([-X, y + 0.012, Z], [X, y + 0.012, Z], [X, y + 0.012, -Z], [-X, y + 0.012, -Z], 'path', { tint: [1.5, 1.42, 1.32] }));
  wall(-X, Z - t / 2, X, Z - t / 2, y, h, t, [win(X * 0.45, 0.8, 'hole', 0.95, 1.85), dor(X, 0.95), win(X * 1.55, 0.8, 'hole', 0.95, 1.85)], A, B, { soft }); wall(X - t / 2, Z, X - t / 2, -Z, y, h, t, [win(Z, 0.75, 'hole', 0.95, 1.8)], A, B, { soft }); wall(X, -Z + t / 2, -X, -Z + t / 2, y, h, t, chance(0.6) ? [dor(X * 0.6, 0.9)] : [win(X, 0.8, 'hole', 0.95, 1.8)], A, B, { soft }); wall(-X + t / 2, -Z, -X + t / 2, Z, y, h, t, [win(Z, 0.75, 'hole', 0.95, 1.8)], A, B, { soft });
  if (rooms > 1) inside(1, () => wall(-X * 0.2, Z - t, -X * 0.2, -Z + t, y, h, 0.05, [gap(1.1, 0.95, 2)], { l: 'mat' }, { l: 'mat' }, { soft: true }));
  for (const [a, b] of [[-X, Z + 0.55], [0.8, Z + 0.55], [X, Z + 0.55]]) cyl(a!, y, b!, 0.05, h - 0.12, 'bamboo', { seg: 6 }); gable(w + 0.9, d + 2.2, y + h, k === 'mud' ? 1.7 : 1.15, k === 'mud' ? 'thatch' : chance(0.55) ? 'rusttin' : 'tin', k === 'mud' ? 0.22 : 0.03, A, X, Z, t, soft);
  inside(1, () => { const yy = y; bed(X - 0.95, yy, -Z + 1.25, Math.PI); if (chance(0.7)) sacks(-X + 0.6, yy, -Z + 0.6, 3); if (chance(0.6)) shelf(-X + 0.25, yy, 0.3, Math.PI / 2); spot('loot', rnd(-X + 0.7, 0), yy, rnd(-Z + 0.8, Z - 0.6)); spot('loot', rnd(0, X - 0.7), yy, rnd(0, Z - 0.6)); spot('room', 0, yy, 0); if (chance(0.6)) spot('food', -X + 0.7, yy + 0.3, Z - 0.7); });
}
/** Two sloping halves, with the triangles under them. Ridge along x. */
export function gable(w: number, d: number, y: number, h: number, lay: string, t: number, end?: Face, X = w / 2, Z = d / 2, tw = 0.06, soft = false) {
  const D = d / 2, W = w / 2, l = Math.hypot(D, h), nx = h / l, ny = D / l, drop = 0.18, lo = y - drop, hi = y + h - drop + 0.05;
  for (const s of [1, -1]) { const a: V = [-s * W, lo, s * D], b: V = [s * W, lo, s * D], c: V = [s * W, hi, 0], e: V = [-s * W, hi, 0], up = (p: V): V => [p[0], p[1] + t * ny, p[2] + s * t * nx]; quad(up(a), up(b), up(c), up(e), lay, { tag: 0, cut: 1.6 }); quad(b, a, e, c, lay, { tag: 0, cut: 1.6 }); if (t > 0.05) { quad(a, b, up(b), up(a), lay); quad(b, c, up(c), up(b), lay); quad(e, a, up(a), up(e), lay); } at(0, lo, s * D / 2, s > 0 ? Math.PI : 0, () => solid(1, 0, -0.05, 0, w, hi - lo + 0.05, D, lay === 'thatch' ? 5 : 2, F.soft | 16)); }
  if (end) { const k = (hi - lo) / D, yy = (z: number) => hi - k * Math.abs(z) - 0.02, b = Math.min(y, yy(Z)); for (const s of [-1, 1]) { const x = s * (X - tw / 2); const f = (q: number, r: number) => { const p: V[] = [[x + q, b, r > 0 ? -Z : Z], [x + q, b, r > 0 ? Z : -Z], [x + q, yy(0), 0]]; quad([x + q, b, -r * Z], [x + q, b, r * Z], [x + q, yy(Z), r * Z], [x + q, yy(Z), -r * Z], end.l, { tint: end.t }); quad([x + q, yy(Z), -r * Z], [x + q, yy(Z), r * Z], [x + q, yy(0), 0], [x + q, yy(0), 0], end.l, { tint: end.t, cut: 9 }); void p; }; f(s * tw / 2, -s); f(-s * tw / 2, s); at(x, b, 0, 0, () => solid(0, 0, 0, 0, tw, yy(0) - b, Z, end.l, soft ? F.soft : 0)); } }
}
/** A row of tin-roofed bazar shops with shutters, open to the street (+z). */
export function shops(n: number, signs: number[], d = 5) {
  const w = 3.4, X = n * w / 2, Z = d / 2, y = 0.35, h = 2.85, S = pick(STYLES); box(0, -0.5, 0, n * w + 0.3, y + 0.5, d + 1.6, 'cement', { top: 'floor', skip: 'b' }); const ops: Op[] = []; for (let i = 0; i < n; i++) ops.push({ at: w * (i + 0.5), w: w - 0.5, y0: 0, y1: 2.45, k: 'shutter' });
  wall(-X, Z, X, Z, y, h, 0.2, ops, S.out, S.in); wall(X, Z, X, -Z, y, h, 0.2, [], S.out, S.in); wall(X, -Z, -X, -Z, y, h, 0.2, Array.from({ length: n }, (_, i): Op => i % 2 ? win(w * (i + 0.5), 0.9, 'grill', 1.2, 2.1) : dor(w * (i + 0.5), 0.95)), S.out, S.in); wall(-X, -Z, -X, Z, y, h, 0.2, [], S.out, S.in);
  inside(1, () => { for (let i = 0; i < n; i++) { const x = -X + w * (i + 0.5); if (i) wall(x - w / 2, -Z, x - w / 2, Z, y, h, 0.12, i % 2 ? [gap(1.2, 0.9, 2.1)] : [], S.in, S.in); counter(x + 0.3, y, Z - 0.95, 1.7); rack(x - w / 2 + 0.3, y, -0.4, Math.PI / 2, 2.2); if (chance(0.6)) sacks(x + w / 2 - 0.55, y, -Z + 1.9, 4); if (chance(0.5)) crate(x + 0.9, y, -Z + 0.8); spot('loot', x + rnd(-0.4, 0.8), y, rnd(-1.4, 0.4)); if (chance(0.6)) spot('loot', x + rnd(0, 1), y, -Z + 1); if (chance(0.5)) spot('food', x + 0.3, y + 0.98, Z - 0.95); } });
  // roof leaning to the back, long in front
  const f: V[] = [[-X - 0.3, y + h + 0.45, Z + 1.7], [X + 0.3, y + h + 0.45, Z + 1.7], [X + 0.3, y + h - 0.02, -Z - 0.4], [-X - 0.3, y + h - 0.02, -Z - 0.4]], lay = chance(0.6) ? 'rusttin' : 'tin'; quad(f[0]!, f[1]!, f[2]!, f[3]!, lay, { cut: 1.6 }); quad(f[1]!, f[0]!, f[3]!, f[2]!, lay, { cut: 1.6, tint: [0.7, 0.7, 0.7] }); at(0, y + h - 0.1, (1.7 - 0.4) / 2, 0, () => solid(1, 0, 0, 0, X * 2 + 0.6, 0.55, d + 2.1, 2, F.soft | 16)); wall(-X, Z, X, Z, y + h, 0.3, 0.12, [], S.out, S.in);
  for (let i = 0; i <= n; i++) rod([-X + w * i, y, Z + 0.75], [-X + w * i, y + h + 0.24, Z + 0.75], 0.04, 'bamboo', { seg: 6, tag: 0 }); signs.forEach((s, i) => { if (i < n) sign(s, -X + w * (i + 0.5), y + 2.35, Z + 0.86, 2.7, 0.8); }); spot('porch', 0, 0, Z + 3);
}
/** A big open hall: factory, warehouse, market shed. */
export function hall(w: number, d: number, h: number, o: { wall: Face; roof: string; doors?: Op[]; back?: Op[]; bays?: number; left?: Op[]; right?: Op[]; soft?: boolean; floor?: string }) {
  const X = w / 2, Z = d / 2, y = 0.2, B: Face = { l: o.wall.l, t: (o.wall.t ?? [1, 1, 1]).map(v => v * 0.85) as Tint }, high = (L: number): Op[] => Array.from({ length: Math.floor(L / 4) }, (_, i): Op => ({ at: L * (i + 0.5) / Math.floor(L / 4), w: 1.8, y0: h - 1.5, y1: h - 0.6, k: 'hole' }));
  box(0, -0.5, 0, w + 0.6, y + 0.5, d + 0.6, 'cement', { top: o.floor ?? 'floor', skip: 'b' }); const mixd = (L: number, x?: Op[]) => [...(x ?? []), ...high(L).filter(q => !(x ?? []).some(p => Math.abs(p.at - q.at) < (p.w + q.w) / 2 + 0.1))];
  wall(-X, Z, X, Z, y, h, 0.2, mixd(w, o.doors), o.wall, B, { soft: o.soft }); wall(X, Z, X, -Z, y, h, 0.2, mixd(d, o.right), o.wall, B, { soft: o.soft }); wall(X, -Z, -X, -Z, y, h, 0.2, mixd(w, o.back), o.wall, B, { soft: o.soft }); wall(-X, -Z, -X, Z, y, h, 0.2, mixd(d, o.left), o.wall, B, { soft: o.soft });
  gable(w + 1, d + 1.4, y + h, d * 0.16, o.roof, 0.04, o.wall, X, Z, 0.2, o.soft); const n = o.bays ?? Math.max(2, Math.round(w / 5)); for (let i = 1; i < n; i++) { const x = -X + w * i / n; for (const z of d > 12 ? [-Z / 2.2, Z / 2.2] : []) box(x, y, z, 0.28, h + d * 0.08, 0.28, 'pmetal', { tint: [0.5, 0.55, 0.6], tag: 1 }); rod([x, y + h - 0.1, -Z], [x, y + h + d * 0.155, 0], 0.07, 'rust', { tag: 1, seg: 4, cut: 9 }); rod([x, y + h - 0.1, Z], [x, y + h + d * 0.155, 0], 0.07, 'rust', { tag: 1, seg: 4, cut: 9 }); rod([x, y + h - 0.1, -Z], [x, y + h - 0.1, Z], 0.06, 'rust', { tag: 1, seg: 4, cut: 9 }); lamp(x, y + h - 0.4, 0, 12); }
}
export { slab };
