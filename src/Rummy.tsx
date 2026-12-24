import { useEffect, useRef, type CSSProperties } from 'react';
import { Eye, Flag, Sparkles } from 'lucide-react';
import { cardName, type Card } from '../shared/cards';
import { canSee, finishCard, groups, type RMView } from '../shared/rummy';
import { actor, type GameAction } from '../shared/table';
import type { RoomView } from '../shared/protocol';
import { act } from './store';
import { num, pick, seatName, signed, t } from './i18n';
import { buzz } from './native';
import { sfx } from './sound';
import { Btn, PlayingCard, cx } from './ui';
import { MID, place, type Box } from './place';
import { Flying, type Drop } from './Play';

/** The middle of the table: the closed deck, the open cards, and what you may do now. */
export function Piles({ v, room, box, drop, dragging, tip }: { v: RMView; room: RoomView; box: Box; drop: Drop | null; dragging: boolean; tip?: GameAction }) {
  const ref = useRef<HTMLDivElement>(null), w = Math.min(box.wide ? box.h * 0.19 : box.w * 0.2, 92), n = room.seats.length, mine = v.me >= 0 && actor(v) === v.me && !room.hold, draw = mine && v.phase === 'draw', name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i]));
  const at = (seat: number) => { const p = place(seat, v.me, n, box); return { x: ((p.x - 50) / 100) * box.w, y: ((p.y - MID(box.wide)) / 100) * box.h }; }, prev = (() => { let i = v.turn; for (let k = 0; k < n; k++) { i = (i + n - 1) % n; if (!v.dropped[i]) return i; } return v.turn; })();
  const late = drop && v.phase === 'discard' && !v.pile.includes(drop.card) ? drop.card : null, pile = late === null ? v.pile : [...v.pile.slice(-3), late], sx = -w * 0.62, px = w * 0.62;
  const finish = mine && v.phase === 'discard' && (v.kind === 'rummy' || v.seen[v.me]) ? finishCard(v.kind, v.hand, v.joker) : null, see = mine && canSee(v), drop1 = draw && v.kind === 'rummy';
  const take = (from: 'stock' | 'pile') => { buzz(); sfx('deal', 0.8); act({ t: 'draw', from }); }, glow = (on: boolean) => on && 'rounded-lg outline-3 outline-offset-3 outline-gold', turns = v.moves.reduce((a, b) => a + b, 0);
  // Somebody else took a closed card: show it go to them
  const took = !mine && v.phase === 'discard' && v.me !== v.turn, goal = at(v.turn);
  return (
    <div ref={ref} className="relative">
      <div className="absolute" style={{ width: w, left: sx - w / 2, top: -w * 0.75 }}>
        <button aria-label={`${t('stock')} ${num(v.left)}`} disabled={!draw} onClick={() => take('stock')} className={cx('tapp relative block', draw && 'glowing', glow(tip?.t === 'draw' && tip.from === 'stock'))}>{[2, 1, 0].map(i => <span key={i} className={cx(i > 0 && 'absolute')} style={{ left: -i * 1.6, top: -i * 1.6 }}><PlayingCard c={null} w={w} /></span>)}<span className="absolute inset-x-0 bottom-1.5 mx-auto w-fit rounded-full bg-black/70 px-2 text-xs leading-5 font-bold">{num(v.left)}</span></button>
        {took && <span key={turns} className="given pointer-events-none absolute inset-0" style={{ '--tx': `${goal.x - sx}px`, '--ty': `${goal.y}px` } as CSSProperties}><PlayingCard c={null} w={w} /></span>}
      </div>
      <div className="absolute" style={{ width: w, left: px - w / 2, top: -w * 0.75 }}>
        {!pile.length && <span className="block rounded-lg border-2 border-dashed border-white/35" style={{ width: w, height: w * 1.5 }} />}
        {pile.slice(-3).map((c, i, a) => {
          const topmost = i === a.length - 1, r = ref.current?.getBoundingClientRect(), by = at(v.phase === 'draw' ? prev : v.turn), from = late === c && drop && r ? { x: drop.x - r.left - px, y: drop.y - r.top, s: 1.2, r: 0 } : { x: by.x - px, y: by.y, s: 0.4, r: 90 };
          return <div key={c} className={cx('absolute top-0 left-0', topmost && glow(tip?.t === 'draw' && tip.from === 'pile'), topmost && draw && 'glowing rounded-lg')} style={{ transform: `rotate(${topmost ? 0 : (i - a.length) * 6}deg)`, zIndex: i }}><Flying from={from}>{topmost ? <button aria-label={`${t('openCard')}: ${pick(cardName(c))}`} disabled={!draw} onClick={() => take('pile')} className="tapp block"><PlayingCard c={c} w={w} /></button> : <PlayingCard c={c} w={w} />}</Flying></div>;
        })}
      </div>
      <div className={cx('absolute flex w-max max-w-[94vw] items-center gap-2', box.wide ? 'flex-col items-start! -translate-y-1/2' : '-translate-x-1/2 flex-wrap justify-center')} style={box.wide ? { left: px + w * 0.5 + 18, top: 0 } : { top: w * 0.75 + 12 }}>
        {!dragging && <p className="title rounded-full bg-black/45 px-3.5 py-1.5 text-[15px] leading-tight">{mine ? t(v.phase === 'draw' ? 'drawOne' : 'throwOne') : t('thinking', name(v.turn))}</p>}
        {see && <Btn kind="white" className={cx('min-h-10 px-4', tip?.t === 'see' && 'ring-3 ring-gold')} onClick={() => { sfx('fan', 0.7); act({ t: 'see' }); }}><Eye size={18} />{t('seeJoker')}</Btn>}
        {finish !== null && <Btn className={cx('glow min-h-10 bg-gold! px-5 text-[#2a1c00]!')} onClick={() => { sfx('good'); act({ t: 'show', card: finish }); }}><Sparkles size={18} />{t('finish')}</Btn>}
        {drop1 && <Btn kind="soft" className={cx('min-h-10 bg-black/45! px-4 text-white!', tip?.t === 'drop' && 'ring-3 ring-gold')} onClick={() => { sfx('throw'); act({ t: 'drop' }); }}><Flag size={17} />{t('dropR')} {num(v.moves[v.me] ? -40 : -20)}</Btn>}
      </div>
    </div>
  );
}

/** The end of a round: everybody's cards, sorted, and what they cost. */
export function RummyEnd({ v, room, box }: { v: RMView; room: RoomView; box: Box }) {
  const name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i])), r = v.result, order = room.seats.map((_, i) => i).sort((a, b) => (r ? r.cost[b] - r.cost[a] : 0));
  useEffect(() => { if (r) sfx(r.winner === v.me ? 'good' : 'fan', 0.6); }, []);
  const w = box.wide ? 25 : 23, mini = (i: number): Card[][] => { const h = v.open?.[i] ?? [], g = groups({ kind: v.kind, hand: h, joker: v.joker, seen: v.seen, me: i }); return [...v.laid[i], ...g.melds.map(m => m.cards), ...(g.dead.length ? [g.dead] : [])]; };
  return (
    <div className="sheet noscroll absolute z-30 -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-[#12131c]/96 px-3.5 py-3" style={{ width: Math.min(box.w - 20, box.wide ? 560 : 420), maxHeight: box.h * (box.wide ? 0.78 : 0.6) }}>
      <h3 className="title mb-1.5 text-center text-lg">{!r || r.winner < 0 ? t('noWinner') : r.winner === v.me ? t('youWon') : t('xWon', name(r.winner))}</h3>
      <ul className="divide-y divide-white/10">{order.map(i => <li key={i} className={cx('flex items-center gap-2.5 py-1.5', !box.wide && 'flex-wrap')}><span className={cx('min-w-0 leading-tight', box.wide ? 'w-24' : 'flex-1')}><b className="block truncate text-sm font-semibold">{name(i)}</b><span className="text-xs text-white/60">{v.dropped[i] ? t('dropped') : v.kind === 'marriage' ? `${t('maal')} ${num(r?.maal[i] ?? 0)}` : ''}</span></span>
        <span className={cx('flex min-w-0 overflow-hidden', box.wide ? 'flex-1' : 'order-3 w-full')}>{mini(i).map((g, j) => <span key={j} className="flex" style={{ marginLeft: j ? 5 : 0 }}>{g.map((c, k) => <PlayingCard key={c} c={c} w={w} style={{ marginLeft: k ? -w * (v.kind === 'marriage' ? 0.66 : 0.55) : 0 }} />)}</span>)}</span>
        <b className={cx('w-14 shrink-0 text-right text-lg font-bold', (r?.cost[i] ?? 0) < 0 ? 'text-[#ff8d9a]' : 'text-good')}>{signed(r?.cost[i] ?? 0)}</b></li>)}</ul>
    </div>
  );
}
