import { useEffect, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { again, go, set, useStore } from './store';
import { seatName, signed, t } from './i18n';
import { Avatar, Btn, Crown, cx } from './ui';
import type { Box } from './place';

export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = ref.current!, g = c.getContext('2d')!, W = (c.width = c.clientWidth), H = (c.height = c.clientHeight), hues = ['#ffc145', '#f0485e', '#27c587', '#4c8dff', '#b45cff', '#ffffff'];
    const make = (burst: boolean, i: number) => { const l = i % 2 === 0, a = burst ? (l ? -0.95 : -2.2) + (Math.random() - 0.5) * 0.9 : 0, v = 7 + Math.random() * 10; return { x: burst ? (l ? 0 : W) : Math.random() * W, y: burst ? H * 0.85 : -20 - Math.random() * H * 0.7, vx: burst ? Math.cos(a) * v * (W / 640) : (Math.random() - 0.5) * 1.2, vy: burst ? Math.sin(a) * v * (H / 380) : 1.4 + Math.random() * 1.8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, c: hues[i % hues.length] }; };
    const bits = [...Array.from({ length: 110 }, (_, i) => make(true, i)), ...Array.from({ length: 70 }, (_, i) => make(false, i))]; let raf = 0, was = performance.now(); const from = was + 700;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const d = Math.min(3, (now - was) / 16.7); was = now; g.clearRect(0, 0, W, H); if (now < from) return;
      for (const b of bits) {
        b.vy += 0.16 * d; if (b.vy > 3.1) b.vy = 3.1; b.vx *= 0.985 ** d; b.x += b.vx * d; b.y += b.vy * d; b.r += b.vr * d;
        if (b.y > H + 20 && now - from < 6500) { b.y = -20; b.x = Math.random() * W; b.vx = 0; }
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 2.3)); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); g.restore();
      }
    };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full" />;
}
function Count({ to }: { to: number }) {
  const [x, setX] = useState(0);
  useEffect(() => { const from = performance.now() + 900; let raf = 0; const f = (now: number) => { const k = Math.max(0, Math.min(1, (now - from) / 900)); setX(to * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [to]);
  return <>{signed(Number.isInteger(to) ? Math.round(x) : x)}</>;
}
/** The winner, or everyone on the winning side, steps forward. */
export function Win({ box }: { box: Box }) {
  const { win, users, me, practice, room, matches } = useStore(s => s); if (!win || !room) return null;
  const { rows, winners } = win.result, uid = practice ? 'me' : me, face = (u: string | null) => (u === 'me' ? users[me] ?? null : u ? users[u] ?? null : null), label = (r: (typeof rows)[0]) => (r.uid === uid ? t('you') : r.uid ? face(r.uid)?.name ?? r.name : seatName(r));
  const mine = !practice && rows.slice(0, winners).some(r => r.uid === me) ? matches.find(m => m.at === win.result.id && !m.lan) : undefined;
  const top = rows.slice(0, winners), rest = rows.slice(winners), iWon = top.some(r => r.uid === uid), host = practice || room.host === me, big = Math.min(box.wide ? box.h * 0.36 : box.w * 0.34, 150) * (winners > 1 ? 0.76 : 1);
  return (
    <div role="dialog" aria-label={t('ended')} className="fade absolute inset-0 z-45 overflow-hidden text-white" style={{ background: 'radial-gradient(circle at 50% 40%, rgb(18 18 34 / .88), rgb(5 5 11 / .97) 70%)' }}>
      <Confetti />
      <div className={cx('relative flex h-full items-center justify-center gap-x-10 gap-y-5 px-6 py-4', !box.wide && 'flex-col')}>
        <div className={cx('relative text-center', box.wide && 'min-w-[42%]')}>
          <div className="rays absolute top-[42%] left-1/2 aspect-square w-[150vmin] -translate-x-1/2 -translate-y-1/2" style={{ marginLeft: '-0px' }} />
          <div className="relative flex justify-center gap-5">{top.map((r, i) => <div key={i} className="forward pt-9" style={{ animationDelay: `${i * 0.18}s` }}><div className="relative mx-auto w-fit"><span className="crown absolute left-1/2 z-10" style={{ top: -big * 0.27 }}><Crown size={big * 0.5} /></span><div className="glow shine rounded-full"><Avatar u={face(r.uid)} name={label(r)} size={big} /></div></div>
            <p className="title mt-3.5 max-w-44 truncate text-2xl">{label(r)}</p><p className="title text-xl text-gold"><Count to={r.score} /></p></div>)}</div>
          <p className="rise relative mt-1 text-lg font-semibold" style={{ animationDelay: '1s' }}>{iWon && top.length === 1 ? t('youWon') : top.length > 1 ? t('winners') : t('winner')}</p>
        </div>
        <div className="rise relative z-30 w-full max-w-sm" style={{ animationDelay: '1.35s' }}>
          <ol className="noscroll max-h-[46vh] space-y-1.5 overflow-y-auto">{rest.map((r, i) => <li key={i} className={cx('flex items-center gap-3 rounded-2xl px-3.5 py-1.5', r.uid === uid ? 'bg-white/20' : 'bg-white/9')}><b className="w-5 text-center text-white/60">{signed(i + winners + 1).replace('+', '')}</b><Avatar u={face(r.uid)} name={label(r)} size={32} /><span className="min-w-0 flex-1 truncate font-semibold">{label(r)}</span><b className={cx(r.score < 0 ? 'text-[#ff9aa6]' : 'text-white')}>{signed(r.score)}</b></li>)}</ol>
          <div className="mt-4 flex gap-3"><Btn kind="white" className="flex-1" onClick={() => set({ win: null })}>{t('cont')}</Btn>{host && room.mySeat >= 0 && <Btn className="flex-1" onClick={() => again()}>{t('again')}</Btn>}</div>
          {mine && <button onClick={() => { set({ win: null }); go({ k: 'compose', kind: 'win', match: mine.id }); }} className="tapp mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-white/14 font-semibold"><Share2 size={18} />{t('shareWin')}</button>}
        </div>
      </div>
    </div>
  );
}
