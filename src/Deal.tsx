import { useEffect, useRef, useState } from 'react';
import { dealMs, dealStep, dealtCards, shuffleMs, type GameView } from '../shared/table';
import { get, useStore } from './store';
import { t } from './i18n';
import { sfx } from './sound';
import { backSrc } from './ui';
import { MID, handBox, place, type Box } from './place';

const ease = (x: number) => 1 - (1 - x) ** 3, inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const part = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
interface Pose { x: number; y: number; r: number; sx: number; sy: number }
const REST = (i: number): Pose => ({ x: 0, y: -i * 0.32, r: 0, sx: 1, sy: 1 });

/** One card of the deck at a moment of the show: cut, riffle, bridge, fan turn, square up. i counts from the bottom. */
function shuffled(i: number, t: number, w: number): Pose {
  const left = i % 2 === 0, side = left ? -1 : 1, k = i >> 1; // the two packets fall in turn, left and right
  // Cut: the deck opens into two packets
  const cut = inOut(part(t, 260, 640)), packet: Pose = { x: side * w * 0.62, y: -k * 0.62 - 4, r: side * 0.16, sx: 0.97, sy: 1 };
  if (t < 640) { const a = REST(i), drop = ease(part(t, 0, 240)); return { x: mix(a.x, packet.x, cut), y: mix(a.y, packet.y, cut) - Math.sin(cut * Math.PI) * w * 0.16 - (1 - drop) * w * 0.9, r: packet.r * cut, sx: 1, sy: 1 }; }
  // Riffle: thumbs lift the inner corners and cards fall one by one, left over right
  const fall = 720 + i * 13.6, f = part(t, fall, fall + 105), lift = ease(part(t, 640, 760));
  const laced: Pose = { x: side * w * 0.36, y: -i * 0.42, r: side * 0.05, sx: 1, sy: 1 };
  if (t < 1540) {
    const bend = lift * (1 - f) * (0.5 + 0.5 * (k / 26));
    const held: Pose = { x: packet.x - side * bend * w * 0.05, y: packet.y - bend * w * 0.42, r: packet.r - side * bend * 0.3, sx: 1 - bend * 0.12, sy: 1 };
    return { x: mix(held.x, laced.x, f), y: mix(held.y, laced.y, f * f), r: mix(held.r, laced.r, f), sx: mix(held.sx, 1, f), sy: 1 };
  }
  // Bridge: the laced halves arch up and cascade flat into one deck
  const push = inOut(part(t, 1540, 1900)), arch = Math.sin(Math.PI * part(t, 1540, 1900));
  if (t < 1900) return { x: laced.x * (1 - push), y: laced.y - arch * w * (0.3 + 0.004 * i), r: laced.r * (1 - push) + side * arch * 0.13, sx: 1 - arch * 0.1, sy: 1 - arch * 0.05 };
  // Flourish: a full fan that opens, turns once, and closes again
  const open = ease(part(t, 1930 + i * 2.2, 2300 + i * 2.2)), close = inOut(part(t, 2640 + (51 - i) * 1.6, 2960 + (51 - i) * 1.6)), a = open * (1 - close);
  const spin = inOut(part(t, 1960, 3040)) * Math.PI * 2, r = (i / 51 - 0.5) * 5.5 * a + spin, R = w * 0.62 * a, q = REST(i);
  return { x: Math.sin(r) * R, y: q.y - Math.cos(r) * R + R * 0.0, r, sx: 1, sy: 1 };
}

/** Draws the shuffle and then every single card on its way to a player. All phones follow the same clock. */
export function Deal({ v, box, due, seats, side }: { v: GameView; box: Box; due: number; seats: number; side: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), prefs = useStore(s => s.prefs), practice = useStore(s => !!s.practice), [giving, setGiving] = useState(v.phase === 'deal2');
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, dpr = Math.min(devicePixelRatio || 1, 2), { w: W, h: H, wide } = box;
    c.width = W * dpr; c.height = H * dpr;
    const count = dealtCards(v), step = dealStep(count), total = dealMs(v), SHUFFLE_MS = shuffleMs(v), again = SHUFFLE_MS === 0, many = v.kind === 'rummy' || v.kind === 'marriage', hb = handBox(box, prefs.bigCards, side, v.kind, !wide && v.kind === 'marriage' ? 2 : 1);
    const deckW = Math.min(wide ? H * 0.23 : W * 0.24, 104), cx0 = W / 2, cy0 = (H * MID(wide)) / 100;
    // The card back once, at exactly the size it is drawn
    let face: HTMLCanvasElement | null = null; const im = new Image();
    im.onload = () => { const f = document.createElement('canvas'); f.width = Math.round(deckW * dpr * 1.3); f.height = Math.round(f.width * 1.5); const q = f.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.drawImage(im, 0, 0, f.width, f.height); face = f; };
    im.src = backSrc(prefs.back);
    const inPlay = Array.from({ length: seats }, (_, i) => i).filter(i => v.kind !== 'teenpatti' || v.sitting[i]), first = inPlay.findIndex(i => i > v.dealer), order = first < 0 ? inPlay : [...inPlay.slice(first), ...inPlay.slice(0, first)];
    const per = count / order.length, spots = Array.from({ length: seats }, (_, i) => { const p = place(i, v.me, seats, box); return { x: (p.x / 100) * W, y: (Math.max(p.y, 0) / 100) * H }; });
    const target = (seat: number, nth: number): Pose & { s: number } => {
      const p = spots[seat];
      if (seat === v.me) { const s = hb.card / deckW, wide1 = per > 5 ? Math.min(hb.card * 0.62, (hb.span - hb.card) / (per - 1)) : hb.card * 0.58, m = nth - (per - 1) / 2; return { x: (W * hb.mid) / 100 + m * wide1, y: H - hb.card * (per > 3 ? 0.72 : 0.8) - (wide ? 4 : per > 3 ? 26 : 84), r: m * (per > 5 ? 0.018 : 0.12), sx: 1, sy: 1, s }; }
      const dir = p.x > W * 0.55 ? -1 : 1, mid = Math.abs(p.x - W / 2) < W * 0.06;
      return { x: p.x + dir * (mid ? 46 : 42) + nth * (per > 5 ? 2.2 : 7) * dir, y: p.y - 2, r: dir * 0.05, sx: 1, sy: 1, s: 24 / deckW };
    };
    const played = new Set<string>(), once = (k: string, f: () => void) => { if (!played.has(k)) { played.add(k); f(); } };
    const draw = (p: Pose, s = 1, shade = 1) => {
      const w = deckW * s, h = w * 1.5; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(p.sx, p.sy);
      g.globalAlpha = shade; g.drawImage(face!, -w / 2, -h / 2, w, h); g.globalAlpha = 1; g.lineWidth = 0.7; g.strokeStyle = 'rgb(0 0 0 / .28)'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * 0.08); g.stroke(); g.restore();
    };
    const quickRun = practice && prefs.shuffle === 'quick'; let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!face) return;
      const left = due - get().skew - Date.now(), T = quickRun ? total - left * 2 : total - left, calm = !practice && prefs.shuffle === 'off';
      const show = calm ? SHUFFLE_MS : !practice && prefs.shuffle === 'quick' ? Math.max(0, (T - SHUFFLE_MS / 2) * 2) : T;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const near = (at: number) => show >= at && show < at + 260;
      if (T < SHUFFLE_MS && !calm) { if (near(0)) once('lift', () => sfx('lift', 0.6)); if (near(680)) once('riffle', () => sfx('riffle', 1, 1.35)); if (near(1930)) once('fan', () => sfx('fan', 0.9)); if (near(2640)) once('fan2', () => sfx('fan', 0.55, 1.25)); }
      const gone = Math.max(0, Math.min(count, Math.floor((T - SHUFFLE_MS) / step) + 1)), sent = T < SHUFFLE_MS ? 0 : gone, low = again ? 0 : deckW * 0.2 * (1 - inOut(part(T, SHUFFLE_MS - 220, SHUFFLE_MS)));
      if (sent) once('giving', () => setGiving(true));
      // Soft shadow under the deck
      const rest = v.kind === 'twentynine' ? (sent || again ? (again ? 16 : 32) - sent : 52) : v.kind === 'teenpatti' ? 52 - Math.min(sent, 40) : many ? Math.max(16, 52 - sent) : 52 - sent;
      if (rest > 0) { g.save(); g.translate(cx0, cy0 + low + deckW * 0.1); g.scale(1, 0.72); const sh = g.createRadialGradient(0, 0, deckW * 0.2, 0, 0, deckW * 1.25); sh.addColorStop(0, 'rgb(0 0 0 / .42)'); sh.addColorStop(1, 'rgb(0 0 0 / 0)'); g.fillStyle = sh; g.fillRect(-deckW * 1.3, -deckW * 1.3, deckW * 2.6, deckW * 2.6); g.restore(); }
      const shrink = again ? 0.74 : mix(1, 0.74, inOut(part(T, SHUFFLE_MS - 220, SHUFFLE_MS)));
      for (let i = 0; i < rest; i++) { const p = T < SHUFFLE_MS ? shuffled(i, Math.min(show, SHUFFLE_MS), deckW) : REST(i); draw({ ...p, x: cx0 + p.x, y: cy0 + low + p.y }, shrink); }
      for (let k = 0; k < sent; k++) {
        const start = SHUFFLE_MS + k * step, f = ease(part(T, start, start + 300)), seat = order[k % order.length], to = target(seat, Math.floor(k / order.length)), own = seat === v.me;
        if (f < 0.35 && (step > 60 || k % 3 === 0)) once(`d${k}`, () => sfx('deal', own ? 0.8 : 0.45));
        const arc = Math.sin(f * Math.PI) * -12, spin = (1 - f) * (own ? 1.2 : 5);
        draw({ x: mix(cx0, to.x, f), y: mix(cy0 - rest * 0.3, to.y, f) + arc, r: to.r + spin, sx: 1, sy: 1 }, mix(0.74, to.s, f));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [due, box.w, box.h, prefs.back, prefs.shuffle, prefs.bigCards]);
  return <><canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-25 size-full" /><p className="absolute left-1/2 z-24 -translate-x-1/2 text-sm font-semibold text-white/75" style={{ top: `${MID(box.wide) + (box.wide ? 26 : 16)}%` }}>{t(giving ? 'dealing' : 'shuffling')}</p></>;
}
