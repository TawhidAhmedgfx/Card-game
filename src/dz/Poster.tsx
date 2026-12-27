// The film posters of Dead Zone: while the game opens, while files are fetched and while a match loads. The pictures were made by Tawhid.
// Another picture: put dz-name.webp (1716 x 736) into dzpack/ and add one line to PICS.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MissionId } from '../../shared/dz/config'; import { getLang } from '../i18n'; import { cx } from '../ui'; import cover from './art/dz-cover.webp'; import tall from './art/dz-cover-tall.webp'; import { DzMark } from './Mark'; import { atHand, shelved } from './pack';
type L2 = { bn: string; en: string }; const L = (bn: string, en: string): L2 => ({ bn, en });
/** All in % of the picture. wide: which part a wide screen shows, as object-position. mid: what stands in the middle of an upright screen. to: the slow zoom goes there. dark: how dark it gets behind the words. low: something down there has to stay visible upright, so the logo goes to the top. */
type Pic = { mission: MissionId; line: L2; wide: number; mid: number; to: [number, number]; dark: number; low?: boolean; bits: 'spark' | 'dust' };
const PICS = {
  cover: { mission: 'classic', line: L('শেষ পর্যন্ত টিকে থাকো।', 'Hold out to the very end.'), wide: 85, mid: 64, to: [64, 17], dark: 0.62, bits: 'spark' },
  operation: { mission: 'zone', line: L('জেনোরিয়াম নিয়ে বেঁচে ফেরো।', 'Take the Xenorium and come back alive.'), wide: 95, mid: 75, to: [75, 38], dark: 0.55, low: true, bits: 'dust' },
  zombie: { mission: 'night', line: L('ভোর পর্যন্ত লড়ে যাও।', 'Keep fighting until dawn.'), wide: 75, mid: 70, to: [66, 26], dark: 0.6, bits: 'spark' },
  rescue: { mission: 'rescue', line: L('জিম্মিকে নিরাপদে ফিরিয়ে আনো।', 'Bring the hostage home safely.'), wide: 85, mid: 80, to: [76, 29], dark: 0.9, bits: 'dust' },
  bomb: { mission: 'bomb', line: L('সময় ফুরানোর আগেই থামাও।', 'Stop it before the time runs out.'), wide: 90, mid: 70, to: [70, 25], dark: 0.4, bits: 'dust' },
  convoy: { mission: 'convoy', line: L('রসদ ছিনিয়ে নাও।', 'Seize the supplies.'), wide: 75, mid: 68, to: [70, 22], dark: 0.72, bits: 'spark' },
} satisfies Record<string, Pic>;
export type PicId = keyof typeof PICS; const ALL = Object.keys(PICS) as PicId[], LAST = 'dz-poster', file = (p: PicId) => `dz-${p}.webp`;
/** the picture of a mission; without one of its own (classic, shooting range, two teams) it takes the next in turn */
export const picOf = (m: MissionId | undefined): PicId | null => m === 'classic' ? null : ALL.find(p => PICS[p].mission === m) ?? null;
export const lineOf = (p: PicId) => PICS[p].line[getLang()];
/** the next one of those that are on the phone, never the same twice in a row */
export const nextOf = (last: string | null, have: PicId[]): PicId => { const i = ALL.indexOf(last as PicId); for (let k = 1; k <= ALL.length; k++) { const p = ALL[(i + k) % ALL.length]!; if (have.includes(p)) return p; } return 'cover'; };
const turn = async (): Promise<PicId> => { const have = await shelved(ALL.map(file)), p = nextOf(localStorage.getItem(LAST), ALL.filter(x => x === 'cover' || have.includes(file(x)))); try { localStorage.setItem(LAST, p); } catch { /* private window */ } return p; };
/** want: a certain picture, or null for the next in turn. The picture is unpacked before it is given, so nothing flashes; one that is missing becomes the cover. */
export function usePic(want: PicId | null, on = true) {
  const [got, setGot] = useState<{ id: PicId; src: string } | null>(null);
  useEffect(() => {
    if (!on) return; let live = true, own = ''; void (async () => {
      let id = want ?? await turn().catch(() => 'cover' as const), src = cover; if (id !== 'cover') { const b = await atHand(file(id)).catch(() => null); if (b) src = own = URL.createObjectURL(new Blob([b], { type: 'image/webp' })); else { console.warn(`Dead Zone: ${file(id)} is missing`); id = 'cover'; } }
      if (id === 'cover' && innerHeight > innerWidth) src = tall; const i = new Image(); i.src = src; await i.decode().catch(() => {}); if (live) setGot({ id, src });
    })(); return () => { live = false; if (own) setTimeout(() => URL.revokeObjectURL(own), 1500); };
  }, [want, on]);
  return got;
}
const RATIO = 1716 / 736, TALL = { from: 0.5002, share: 720 / 2576 };
/** where the whole picture lies on a screen of w by h, so that the faces stay on it */
export const place = (p: PicId, w: number, h: number) => {
  const q = PICS[p], W = Math.max(w, h * RATIO), H = W / RATIO, keep = (v: number) => Math.min(0, Math.max(w - W, v)); return { width: W, height: H, left: h > w ? keep(w / 2 - q.mid / 100 * W) : (w - W) * q.wide / 100, top: (h - H) * 0.2 };
};
const BITS = Array.from({ length: 14 }, (_, i) => ({ left: `${(i * 37 + 11) % 100}%`, top: `${38 + (i * 23) % 60}%`, size: 2 + i % 3, late: -(i * 1.37) % 9, long: 7 + (i * 5) % 6 }));
export function Poster({ pic, children }: { pic: ReturnType<typeof usePic>; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 0, h: 0 }); useLayoutEffect(() => { const e = root.current!, f = () => setBox({ w: e.clientWidth, h: e.clientHeight }), o = new ResizeObserver(f); f(); o.observe(e); return () => o.disconnect(); }, []);
  const q: Pic | null = pic && PICS[pic.id], up = box.h > box.w, d = q?.dark ?? 0.6, at = pic && box.w ? place(pic.id, box.w, box.h) : null, own = pic?.src === tall, high = up && !!q?.low, logo = <DzMark size={Math.max(40, Math.min(66, box.h * (up ? 0.055 : 0.075)))} className="-ml-1" />;
  return <div ref={root} className="absolute inset-0 overflow-hidden bg-[#0a0d0e]">
    {pic && at && q && <div aria-hidden className="dz-show absolute" style={at}><div className="dz-zoom size-full" style={{ transformOrigin: `${q.to[0]}% ${q.to[1]}%` }}><img src={own && !up ? cover : pic.src} alt="" draggable={false} data-pic={pic.id} className="absolute top-0 h-full max-w-none" style={own && up ? { left: `${TALL.from * 100}%`, width: `${TALL.share * 100}%` } : { left: 0, width: '100%' }} /></div></div>}
    <div className="absolute inset-0" style={{ background: high ? 'linear-gradient(rgb(8 11 12 / .72), rgb(8 11 12 / .3) 20%, transparent 32%, transparent 78%, rgb(8 11 12 / .86) 87%, rgb(8 11 12 / .95))' : up ? 'linear-gradient(rgb(8 11 12 / .3), transparent 18%, transparent 46%, rgb(8 11 12 / .82) 72%, rgb(8 11 12 / .95))' : `radial-gradient(ellipse 72% 96% at 0 100%, rgb(8 11 12 / ${d}) 0, rgb(8 11 12 / ${d * 0.86}) 42%, transparent 78%), linear-gradient(0deg, rgb(8 11 12 / ${d * 0.8}), transparent 46%)` }} />
    <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 78% 88% at 58% 46%, transparent 62%, rgb(4 6 7 / .6))' }} />
    {q && <div aria-hidden className="absolute inset-0">{BITS.map((b, i) => <span key={i} className={cx('dz-bit absolute rounded-full', q.bits === 'spark' ? 'bg-[#ffb45e]' : 'bg-[#efe6d2]')} style={{ left: b.left, top: b.top, width: b.size, height: b.size, animationDelay: `${b.late}s`, animationDuration: `${b.long}s`, '--o': q.bits === 'spark' ? 0.9 : 0.45 } as CSSProperties} />)}</div>}
    <div className="noscroll absolute inset-x-6 bottom-[max(26px,env(safe-area-inset-bottom))] max-h-[calc(100%-70px)] overflow-y-auto landscape:right-auto landscape:bottom-[max(20px,env(safe-area-inset-bottom))] landscape:left-[max(28px,env(safe-area-inset-left),3.2vw)] landscape:w-[calc(40vw-max(28px,env(safe-area-inset-left),3.2vw))] landscape:max-w-xl">{!high && logo}{children}</div>{high && <div className="absolute inset-x-0 top-[max(20px,env(safe-area-inset-top))] text-center">{logo}</div>}
  </div>;
}
/** the name of the mission, one sentence, a thin bar with percent */
export const Words = ({ name, line, part }: { name?: string; line: string; part: number }) => { const p = Math.max(0, Math.min(100, Math.round(part * 100))), en = getLang() === 'en', say = en ? String(p) : String(p).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[+d]!); return <div data-words>{name && <p className="title shade mt-2 text-[max(26px,min(4vh,42px))] leading-tight">{name}</p>}<p className={cx('shade text-[max(16px,min(2.4vh,24px))] leading-snug font-medium text-white/92', name ? 'mt-1' : 'mt-2.5')}>{line}</p><div className="mt-4 flex items-center gap-3" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><span className="h-[3px] min-w-0 flex-1 overflow-hidden bg-white/25"><span className="block h-full origin-left bg-[var(--acc)] transition-transform duration-300" style={{ transform: `scaleX(${p / 100})` }} /></span><span className="shade w-11 text-right text-[14px] font-semibold tabular-nums">{say}%</span></div></div>; };
/** goes away softly instead of all at once */
export function Soft({ on, top, children }: { on: boolean; /** also over the wish to turn the phone */ top?: boolean; children: ReactNode }) { const [up, setUp] = useState(on), kept = useRef(children); if (on) kept.current = children; useEffect(() => { if (on) { setUp(true); return; } const t = setTimeout(() => setUp(false), 520); return () => clearTimeout(t); }, [on]); return on || up ? <div data-ui className={cx('absolute inset-0 transition-opacity duration-500', top ? 'z-[81]' : 'z-10', !on && 'pointer-events-none opacity-0')}>{on ? children : kept.current}</div> : null; }
