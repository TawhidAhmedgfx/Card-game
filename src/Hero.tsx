import type { CSSProperties } from 'react';
import type { GameId } from '../shared/table';
import { backSrc, cardSrc, cx, tableSrc } from './ui';
import { useStore } from './store';

// Real cards on the real table: the picture always matches the theme, table and card back you chose.
const FAN: Record<GameId, number[]> = { callbridge: [8, 9, 10, 11, 12], teenpatti: [25, 12, 38] };
/** The big picture at the top of Home and Login. It melts into the page below. */
export function Hero({ game, className }: { game: GameId; className?: string }) {
  const { table, back } = useStore(s => s.prefs), cards = FAN[game], mid = (cards.length - 1) / 2, w = 'min(27vw, 128px)';
  return (
    <div aria-hidden className={cx('overflow-hidden', className)}>
      <div className="absolute inset-0" style={{ background: 'radial-gradient(90% 75% at 50% 22%, color-mix(in srgb, var(--acc) 62%, transparent), transparent 72%), radial-gradient(60% 45% at 85% 75%, color-mix(in srgb, var(--hot) 34%, transparent), transparent 70%)' }} />
      <img src={tableSrc(table)} alt="" draggable={false} className="absolute top-[24%] left-1/2 w-[185%] max-w-none sm:w-[125%]" style={{ transform: 'translateX(-50%) perspective(900px) rotateX(36deg)' }} />
      {[[-1.55, .52, -28], [1.42, .74, 24]].map(([x, y, r], i) => <img key={i} src={backSrc(back)} alt="" draggable={false} className="absolute top-[11%] left-1/2 rounded-md" style={{ width: `calc(${w} * .72)`, transform: `translate(calc(-50% + ${w} * ${x}), calc(${w} * ${y})) rotate(${r}deg)`, filter: 'drop-shadow(0 8px 12px rgb(0 0 0 / .45))' }} />)}
      <div className="absolute top-[14%] left-1/2">
        {cards.map((c, i) => <img key={c} src={cardSrc(c)} alt="" draggable={false} className="absolute top-0 left-0 rounded-md" style={{ width: w, maxWidth: 'none', transformOrigin: '50% 165%', transform: `translateX(-50%) rotate(${(i - mid) * (cards.length > 3 ? 13 : 17)}deg)`, filter: 'drop-shadow(0 6px 10px rgb(0 0 0 / .42))' } as CSSProperties} />)}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[62%]" style={{ background: 'linear-gradient(transparent, color-mix(in srgb, var(--bg) 72%, transparent) 45%, var(--bg) 88%)' }} />
    </div>
  );
}
