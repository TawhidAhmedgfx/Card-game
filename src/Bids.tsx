import { useState, type ReactNode } from 'react';
import { Club, Diamond, Heart, Spade } from 'lucide-react';
import { SUIT } from '../shared/cards';
import { minBid, type TNView } from '../shared/twentynine';
import { STRAIN, brMay, callName, sideTricks, strainName, type BRCall, type BRView } from '../shared/bridge';
import { actor, scoresOf, type GameAction, type GameView } from '../shared/table';
import type { RMView } from '../shared/rummy';
import type { RoomView } from '../shared/protocol';
import { act } from './store';
import { num, pick, seatName, signed, t } from './i18n';
import { sfx } from './sound';
import { PlayingCard, cx } from './ui';
import type { Box } from './place';
import { Say, type TrickView } from './Play';
import { RummyEnd } from './Rummy';

/** A suit sign drawn as a shape, so no phone turns it into an emoji. -1 = no trump */
export function SuitMark({ s, size = 18, dark }: { s: number; size?: number; dark?: boolean }) {
  if (s < 0) return <b style={{ fontSize: size * 0.8, lineHeight: 1 }}>NT</b>;
  const I = [Spade, Heart, Club, Diamond][s], c = s % 2 ? (dark ? '#d7263d' : '#ff6d7a') : dark ? '#14151f' : '#fff'; return <I size={size} color={c} fill={c} strokeWidth={1.5} className="shrink-0" />;
}
const nameOf = (room: RoomView, me: number, i: number) => (i === me ? t('you') : seatName(room.seats[i]));
const Panel = ({ title, children, w }: { title: ReactNode; children: ReactNode; w: number }) => <div className="sheet absolute z-30 max-w-[94vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[#12131c]/95 px-3.5 pt-2.5 pb-3.5" style={{ width: w }}><p className="title mb-2 text-center text-lg">{title}</p>{children}</div>;
const key = 'tapp grid min-h-10 min-w-0 place-items-center rounded-xl text-lg leading-none font-bold';

export function BidPanel({ v, room, box, tip }: { v: TrickView; room: RoomView; box: Box; tip?: GameAction }) {
  const mine = v.me >= 0 && actor(v) === v.me && !room.hold, who = nameOf(room, v.me, v.turn), row = box.wide && box.w > 780;
  if (v.phase === 'trump') return mine ? <TrumpPick tip={tip} /> : <Say>{t('xTrump', who)}</Say>;
  if (!mine) return <Say>{t('xCalling', who)}{v.kind === 'twentynine' && v.high && <span className="mt-1 block text-sm font-semibold text-gold">{t('bidNow', num(v.high.n), nameOf(room, v.me, v.high.seat))}</span>}</Say>;
  if (v.kind === 'bridge') return <BridgeBid v={v} room={room} box={box} tip={tip} />;
  const nine = v.kind === 'twentynine' ? v : null, from = nine ? 16 : 1, low = nine ? minBid(nine) : 1, best = tip?.t === 'bid' ? tip.n : null;
  return (
    <Panel title={nine ? <>{t('bidWhat')}{nine.high && <span className="block text-[13px] font-medium text-white/65">{t('bidNow', num(nine.high.n), nameOf(room, v.me, nine.high.seat))}</span>}</> : t('yourCall')} w={row ? 552 : 320}>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${row ? 13 : 7}, minmax(0, 1fr))` }}>{Array.from({ length: 13 }, (_, i) => i + from).map(n => <button key={n} disabled={n < low} aria-label={t('callN', num(n))} onClick={() => { sfx('chip'); act({ t: 'bid', n }); }} className={cx(key, n < low ? 'bg-white/5 text-white/25' : best === n ? 'bg-gold text-[#2a1c00]' : 'bg-white/14')}>{num(n)}</button>)}</div>
      {nine && <button onClick={() => { sfx('tap'); act({ t: 'pass' }); }} className={cx('tapp mx-auto mt-2 block min-h-10 w-full max-w-60 rounded-xl bg-bad font-bold', tip?.t === 'pass' && 'ring-3 ring-gold')}>{t('passed')}</button>}
    </Panel>
  );
}
function TrumpPick({ tip }: { tip?: GameAction }) {
  return <Panel title={<>{t('pickTrump')}<span className="block text-[13px] font-medium text-white/65">{t('trumpNote')}</span></>} w={300}><div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(s => <button key={s} aria-label={pick(SUIT[s])} onClick={() => { sfx('chip'); act({ t: 'trump', suit: s }); }} className={cx('tapp grid h-15 place-items-center rounded-2xl bg-white', tip?.t === 'trump' && tip.suit === s && 'ring-4 ring-gold')}><SuitMark s={s} size={32} dark /></button>)}</div></Panel>;
}
function BridgeBid({ v, room, box, tip }: { v: BRView; room: RoomView; box: Box; tip?: GameAction }) {
  const best = tip?.t === 'call' ? tip.call : null, may = (c: BRCall) => brMay(v, v.me, c), open = (l: number) => [0, 1, 2, 3, 4].some(strain => may({ level: l, strain })), first = [1, 2, 3, 4, 5, 6, 7].find(open) ?? 7;
  const [level, setLevel] = useState(typeof best === 'object' && best ? best.level : first), last = v.calls.findLast(c => c.call !== 'pass'), call = (c: BRCall) => { sfx(c === 'pass' ? 'tap' : 'chip'); act({ t: 'call', call: c }); }, hot = (c: BRCall) => JSON.stringify(c) === JSON.stringify(best) && 'ring-3 ring-gold';
  return (
    <Panel title={<>{t('bidWhat')}{last && <span className="block text-[13px] font-medium text-white/65">{t('bidNow', pick(callName(last.call)), nameOf(room, v.me, last.seat))}</span>}</>} w={box.wide ? 360 : 326}>
      <div className="grid grid-cols-7 gap-1.5">{[1, 2, 3, 4, 5, 6, 7].map(l => <button key={l} disabled={!open(l)} aria-pressed={l === level} aria-label={num(l)} onClick={() => { sfx('tap'); setLevel(l); }} className={cx(key, !open(l) ? 'bg-white/5 text-white/25' : l === level ? 'bg-acc' : 'bg-white/14')}>{num(l)}</button>)}</div>
      <div className="mt-1.5 grid grid-cols-5 gap-1.5">{[0, 1, 2, 3, 4].map(s => { const c = { level, strain: s }, on = may(c); return <button key={s} disabled={!on} aria-label={pick(strainName(s))} onClick={() => call(c)} className={cx('tapp flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white text-lg leading-none font-bold text-[#14151f]', !on && 'opacity-25', hot(c))}>{num(level)}<SuitMark s={STRAIN[s]} size={19} dark /></button>; })}</div>
      <div className="mt-1.5 flex gap-1.5"><button onClick={() => call('pass')} className={cx('tapp min-h-10 flex-1 rounded-xl bg-bad font-bold', hot('pass'))}>{t('passed')}</button>{may('x') && <button onClick={() => call('x')} className={cx('tapp min-h-10 flex-1 rounded-xl bg-gold font-bold text-[#2a1c00]', hot('x'))}>{t('dbl')}</button>}{may('xx') && <button onClick={() => call('xx')} className={cx('tapp min-h-10 flex-1 rounded-xl bg-gold font-bold text-[#2a1c00]', hot('xx'))}>{t('rdbl')}</button>}</div>
    </Panel>
  );
}

/** What everybody at the table has to keep in mind: the bid, the trump and how far each side is. */
export function Hud({ v, room, box }: { v: TNView | BRView | RMView; room: RoomView; box: Box }) {
  const cls = cx('absolute z-19 flex items-center gap-2.5 rounded-2xl bg-black/45 px-3 py-1.5 leading-tight font-semibold backdrop-blur-md', box.wide ? 'text-[13px]' : 'gap-2! px-2! text-xs', box.wide ? 'top-[calc(var(--sat,0px)+58px)] left-2.5' : 'top-[calc(var(--sat,0px)+62px)] right-2.5'), mine = Math.max(0, v.me) % 2;
  if (v.kind === 'twentynine') {
    if (!v.high || v.phase === 'bid' || v.phase === 'deal') return null; const ours = v.high.seat % 2 === mine;
    return <div aria-label={t('trumpT')} className={cls}><span className="grid size-9 place-items-center rounded-xl bg-white text-[#14151f]">{v.trump === null ? <span className="text-xl leading-none font-bold">?</span> : <SuitMark s={v.trump} size={22} dark />}</span><span><span className={cx('block', ours ? 'text-[#7fd4ff]' : 'text-[#ffa9a0]')}>{t('needPts', num(v.target))}</span><span className="text-[#7fd4ff]">{t('usPts')} {num(v.pts[mine])}</span><span className="ml-2 text-[#ffa9a0]">{t('themPts')} {num(v.pts[1 - mine])}</span></span></div>;
  }
  if (v.kind === 'bridge') {
    const c = v.contract; if (!c) return null; const by = c.by % 2, need = c.level + 6;
    return <div aria-label={t('contract')} className={cls}><span className="flex h-9 items-center gap-1 rounded-xl bg-white px-2 text-lg leading-none font-bold text-[#14151f]">{num(c.level)}<SuitMark s={STRAIN[c.strain]} size={19} dark />{c.dbl > 0 && <span className="text-sm text-bad">{'×'.repeat(c.dbl)}</span>}</span><span><span className="block text-white/70">{nameOf(room, v.me, c.by)}</span><span className={by === mine ? 'text-[#7fd4ff]' : 'text-[#ffa9a0]'}>{t('tricksT', num(sideTricks(v, c.by)), num(need))}</span></span></div>;
  }
  const j = v.joker; return <div aria-label={t('joker')} className={cx(cls, 'py-1! pr-3 pl-1.5')}>{j === null ? <span className="grid h-10 w-7 place-items-center rounded-md bg-white text-lg font-bold text-[#14151f]">?</span> : <PlayingCard c={j} w={28} />}<span className="text-white/80">{t('joker')}</span></div>;
}

export function RoundEnd({ v, room, box }: { v: Exclude<GameView, { kind: 'teenpatti' }>; room: RoomView; box: Box }) {
  if (v.kind === 'rummy' || v.kind === 'marriage') return <RummyEnd v={v} room={room} box={box} />;
  const name = (i: number) => nameOf(room, v.me, i), last = v.scores[v.round] ?? [], tot = scoresOf(v);
  const team = v.kind === 'twentynine' ? { by: v.high!.seat, ok: v.pts[v.high!.seat % 2] >= v.target, line: `${num(v.pts[v.high!.seat % 2])}/${num(v.target)}` } : v.kind === 'bridge' && v.contract ? { by: v.contract.by, ok: sideTricks(v, v.contract.by) >= v.contract.level + 6, line: `${num(sideTricks(v, v.contract.by))}/${num(v.contract.level + 6)}` } : null;
  return (
    <div className="sheet absolute z-30 w-68 max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[#12131c]/95 px-4 py-3">
      <h3 className="title text-center text-lg">{t('roundOver', num(v.round + 1))}</h3>
      {v.kind !== 'callbridge' && <p className={cx('mb-1 text-center text-sm font-semibold', team ? (team.ok ? 'text-good' : 'text-[#ff8d9a]') : 'text-white/70')}>{team ? `${name(team.by)}: ${t(team.ok ? 'madeIt' : 'failedIt')} ${team.line}` : t('allPassed')}</p>}
      {room.seats.map((_, i) => <p key={i} className="flex items-center gap-2 py-0.5"><span className="min-w-0 flex-1 truncate font-medium">{name(i)}</span><span className="w-12 text-center text-sm text-white/60">{v.kind === 'callbridge' ? `${num(v.won[i])}/${num(v.bids[i]!)}` : num(tot[i])}</span><b className={cx('w-13 text-right font-bold', last[i] < 0 ? 'text-[#ff8d9a]' : last[i] > 0 ? 'text-good' : 'text-white/60')}>{signed(last[i] ?? 0)}</b></p>)}
    </div>
  );
}
