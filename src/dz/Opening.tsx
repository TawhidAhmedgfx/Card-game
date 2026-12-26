// The first seconds of Dead Zone: sparks run along the outline of the logo, it closes with a hit, light glides across, then the lobby comes out of it.
// Only places, sizes and opacity move, so the graphics chip does it alone, also on a phone with 2 GB.
import { useEffect, useRef, useState } from 'react';
import logo from './art/logo.webp'; import line from './art/logo-line.webp'; import bang from './art/logo.mp3?url'; import { RATIO, WAY } from './logo-way'; import { audio } from '../sound'; import { S } from './settings'; import { T } from './words'; import { getLang } from '../i18n';
const HIT = 1350, ALL = 2500, SEEN = 'dz-opening', BITS = 9; let over: Promise<void> = Promise.resolve(); /** when the opening is over */ export const opened = () => over;
const seen = () => { try { return !!localStorage.getItem(SEEN); } catch { return false; } };
export function Opening() {
  const [on, setOn] = useState(true), root = useRef<HTMLDivElement>(null), skip = useRef<() => void>(() => {}), ready = useRef(() => {});
  useState(() => { over = new Promise<void>(r => { ready.current = r; }); });
  useEffect(() => {
    const el = root.current!, all: Animation[] = [], q = (s: string) => [...el.querySelectorAll<HTMLElement>(s)], run = (e: Element, k: Keyframe[], o: KeyframeAnimationOptions) => { const a = e.animate(k, { fill: 'both', ...o }); all.push(a); return a; }; let src: AudioBufferSourceNode | null = null, gain: GainNode | null = null, dead = false, done = false;
    const end = () => { if (done) return; done = true; try { localStorage.setItem(SEEN, '1'); } catch { /* private window */ } ready.current(); setOn(false); };
    skip.current = () => { if (!seen() || done) return; if (gain) gain.gain.setTargetAtTime(0, audio().currentTime, 0.08); for (const a of all) a.pause(); const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'both' }); a.onfinish = end; };
    const go = (sound: AudioBuffer | null) => {
      if (dead) return; if (sound && S.master > 0) { const c = audio(); src = c.createBufferSource(); gain = c.createGain(); src.buffer = sound; gain.gain.value = 0.9 * S.master / 100; src.connect(gain).connect(c.destination); src.start(); }
      const box = q('[data-box]')[0]!, w = box.offsetWidth, h = box.offsetHeight;
      // the glowing outline comes from the point of the sword upwards: a window that slides up, and the picture in it slides down
      run(q('[data-win]')[0]!, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: HIT - 60, easing: 'cubic-bezier(.35,.1,.6,1)' }); run(q('[data-line]')[0]!, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], { duration: HIT - 60, easing: 'cubic-bezier(.35,.1,.6,1)' });
      q('[data-spark]').forEach((e, i) => { const way = WAY[i % 2]!, k = Math.floor(i / 2), late = k * 26; run(e, way.map(([x, y], j) => ({ transform: `translate(${(x * w).toFixed(1)}px, ${(y * h).toFixed(1)}px) scale(${((1 - k / BITS) * (0.75 + 0.45 * Math.abs(Math.sin(j * 1.7 + k)))).toFixed(2)})`, opacity: j === 0 ? 0 : 1 - k / BITS * 0.8 })), { duration: HIT - 40, delay: late, easing: 'cubic-bezier(.35,.1,.6,1)' }); run(e, [{ visibility: 'visible' }, { visibility: 'hidden' }], { duration: 1, delay: HIT + late, fill: 'forwards' }); });
      q('[data-fall]').forEach((e, i) => { const way = WAY[i % 2]!, at = Math.floor((i * 7.3) % (way.length - 6)) + 3, [x, y] = way[at]!, t = HIT * at / way.length, dx = ((i * 37) % 21 - 10) / 100 * w; run(e, [{ transform: `translate(${x * w}px, ${y * h}px) scale(1)`, opacity: 1 }, { transform: `translate(${x * w + dx}px, ${y * h + h * 0.34}px) scale(.2)`, opacity: 0 }], { duration: 620, delay: t, easing: 'cubic-bezier(.3,0,.8,.6)', fill: 'none' }); });
      run(q('[data-logo]')[0]!, [{ transform: 'scale(1.32)', opacity: 0 }, { transform: 'scale(.975)', opacity: 1, offset: 0.35 }, { transform: 'scale(1)', opacity: 1 }], { duration: 330, delay: HIT - 90, easing: 'ease-out' });
      run(q('[data-line]')[0]!.parentElement!, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: HIT, fill: 'forwards' }); run(q('[data-flash]')[0]!, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 0.95, transform: 'scale(1)', offset: 0.18 }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 480, delay: HIT - 50 });
      run(q('[data-ring]')[0]!, [{ opacity: 0.8, transform: 'scale(.25)' }, { opacity: 0, transform: 'scale(1.9)' }], { duration: 620, delay: HIT, easing: 'cubic-bezier(.1,.6,.3,1)', fill: 'forwards' }); run(box, [0, -7, 5, -3, 2, 0].map((d, i) => ({ transform: `translate(${d}px, ${i % 2 ? d * 0.6 : -d * 0.5}px)` })), { duration: 260, delay: HIT });
      run(q('[data-gleam]')[0]!, [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(430%) skewX(-18deg)' }], { duration: 560, delay: HIT + 330, easing: 'cubic-bezier(.4,0,.5,1)' });
      run(box.parentElement!, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.14)', opacity: 0 }], { duration: 330, delay: ALL - 330, easing: 'ease-in', fill: 'forwards' }); run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 330, delay: ALL - 250, fill: 'forwards' }).onfinish = end;
    };
    const pics = Promise.all(q('img').map(i => (i as HTMLImageElement).decode().catch(() => {}))), hear = fetch(bang).then(r => r.arrayBuffer()).then(b => audio().decodeAudioData(b)).catch(() => null), slow = new Promise<null>(r => setTimeout(() => r(null), 900)); void Promise.all([Promise.race([pics, slow]), Promise.race([hear, slow])]).then(([, s]) => go(s)); const last = setTimeout(end, 6000);
    return () => { dead = true; clearTimeout(last); for (const a of all) a.cancel(); try { src?.stop(); } catch { /* it has not begun */ } ready.current(); };
  }, []);
  if (!on) return null; const mask = `url(${logo}) center / 100% 100% no-repeat`;
  return <div ref={root} data-ui data-opening role="img" aria-label={T[getLang()].title} onPointerDown={() => skip.current()} className="absolute inset-0 z-[90] grid touch-none place-items-center overflow-hidden" style={{ background: 'radial-gradient(ellipse 70% 80% at 50% 52%, #241313 0, #0d0a0c 58%, #060506 100%)' }}>
    <div className="will-change-transform"><div data-box className="relative will-change-transform" style={{ width: `min(80vw, ${84 * RATIO}vh)`, aspectRatio: RATIO }}>
      <div data-flash className="absolute inset-[-45%] opacity-0" style={{ background: 'radial-gradient(closest-side, rgb(255 236 200 / .95), rgb(255 150 60 / .45) 34%, transparent 72%)' }} />
      <div className="absolute inset-0"><div data-win className="absolute inset-0 overflow-hidden" style={{ transform: 'translateY(100%)' }}><img data-line src={line} alt="" draggable={false} className="absolute inset-0 size-full" /></div></div>
      <img data-logo src={logo} alt="" draggable={false} className="absolute inset-0 size-full opacity-0 will-change-transform" />
      <div className="absolute inset-0 overflow-hidden" style={{ WebkitMask: mask, mask }}><div data-gleam className="absolute inset-y-0 left-0 w-1/4" style={{ transform: 'translateX(-130%)', background: 'linear-gradient(90deg, transparent, rgb(255 246 225 / .62), transparent)' }} /></div>
      <div data-ring className="absolute top-1/2 left-1/2 -mt-[24%] -ml-[24%] aspect-square w-[48%] rounded-full border-2 border-[#ffb45e] opacity-0" />
      {Array.from({ length: BITS * 2 }, (_, i) => <span key={i} data-spark className="absolute -top-2 -left-2 size-4 rounded-full opacity-0" style={{ background: 'radial-gradient(closest-side, #fff8e6, #ffbf5a 38%, rgb(255 110 20 / .5) 60%, transparent)' }} />)}
      {Array.from({ length: 22 }, (_, i) => <span key={i} data-fall className="absolute top-0 left-0 size-[3px] rounded-full bg-[#ffc873]" style={{ opacity: 0 }} />)}
    </div></div></div>;
}
