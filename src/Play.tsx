import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, GraduationCap, Mic, MicOff, X } from 'lucide-react';
import { cardName, secureRng, sortHand, type Card } from '../shared/cards';
import { cbLegal, type CBView } from '../shared/callbridge';
import { tpActive, tpName, tpOptions, type TPView } from '../shared/teenpatti';
import { tnLegal, tnMayOpen, tnSort, type TNView } from '../shared/twentynine';
import { STRAIN, brLegal, callName, type BRView } from '../shared/bridge';
import { groups, type RMView } from '../shared/rummy';
import { actor, explain, idea, isDeal, scoresOf, teach, type GameAction, type GameView } from '../shared/table';
import type { Lesson, Look } from '../shared/trick';
import type { RoomView, VoiceMember } from '../shared/protocol';
import { act, get, set, setIdeas, setPrefs, toast, useStore } from './store';
import { getLang, num, pick, seatName, signed, t, type Key } from './i18n';
import { buzz, speak } from './native';
import { voice } from './rtc';
import { sfx } from './sound';
import { Avatar, Chip, PlayingCard, cx } from './ui';
import { MID, handBox, place, type Box } from './place';
import { Deal } from './Deal';
import { BidPanel, Hud, RoundEnd, SuitMark } from './Bids';
import { Piles } from './Rummy';

export type TrickView = CBView | TNView | BRView;
export const isTrick = (v: GameView): v is TrickView => 'trick' in v;
/** The declarer in Bridge plays two hands. This is the one in use now. */
const dummyTurn = (v: GameView): v is BRView => v.kind === 'bridge' && v.phase === 'play' && v.turn === v.dummy && v.contract?.by === v.me && !!v.table;
/** Rows of card groups, ready to draw. Trick games have one group, Rummy shows what belongs together. */
interface Bunch { cards: Card[]; tag?: Key }
function handRows(v: Exclude<GameView, TPView>, wide: boolean): Bunch[][] {
  if (v.kind === 'twentynine') return [[{ cards: tnSort(v.hand) }]];
  if (v.kind === 'callbridge') return [[{ cards: sortHand(v.hand) }]];
  if (v.kind === 'bridge') return [[{ cards: sortHand(v.phase === 'play' && v.turn === v.dummy && v.contract?.by === v.me && v.table ? v.table : v.hand) }]];
  const hand = v.hand, g = groups(v as RMView), all: Bunch[] = [...g.melds.map(m => ({ cards: m.cards, tag: (m.type === 'wild' ? 'wildG' : m.type) as Key })), ...(g.dead.length ? [{ cards: g.dead, tag: 'loose' as Key }] : [])];
  if (wide || hand.length < 16) return [all];
  // Many cards on a narrow screen: two rows, cut between groups, or inside the loose cards
  const half = Math.ceil(hand.length / 2), top: Bunch[] = [], low: Bunch[] = []; let n = 0;
  for (const b of all) { const room = half - n; if (room <= 0) low.push(b); else if (b.cards.length <= room + 1) top.push(b); else if (b.tag === 'loose') { top.push({ ...b, cards: b.cards.slice(0, room) }); low.push({ ...b, cards: b.cards.slice(room) }); } else low.push(b); n += b.cards.length; }
  return low.length ? [top, low] : [top];
}
const legal = (v: Exclude<GameView, TPView>): Card[] => (v.kind === 'callbridge' ? cbLegal(v.hand, v.trick, v.opts.mustBeat) : v.kind === 'twentynine' ? tnLegal(v.hand, v.trick, v.opener === v.me ? v.trump : null) : v.kind === 'bridge' ? brLegal(v.turn === v.dummy && v.contract?.by === v.me && v.table ? v.table : v.hand, v.trick) : v.hand);
const gone = (v: GameView, c: Card) => (isTrick(v) ? v.phase !== 'play' || v.played.includes(c) : 'laid' in v ? v.phase !== 'discard' || v.pile.includes(c) : true);

/** Where a card left your finger, so it lands from there. */
export interface Drop { card: Card; x: number; y: number }

export function Playing({ room, v, members, box, onAsk }: { room: RoomView; v: GameView; members: VoiceMember[]; box: Box; onAsk: () => void }) {
  const { prefs, practice } = useStore(s => s), who = actor(v), mine = v.me >= 0 && who === v.me && !room.hold, { wide } = box, n = room.seats.length;
  const [drop, setDrop] = useState<Drop | null>(null), [dragging, setDragging] = useState(false), [ask, setAsk] = useState<Card | null>(null), [grade, setGrade] = useState<{ k: Key; tone: string } | null>(null);
  const key = JSON.stringify([v.round, v.phase, who, isTrick(v) && v.played.length, 'calls' in v && v.calls, v.kind === 'teenpatti' && [v.pot, v.seen[v.me]], v.kind === 'twentynine' && v.open, 'laid' in v && [v.moves, v.seen]]);
  // Practice: a full teacher. Real matches: only an idea, never a card.
  const lesson = useMemo<Lesson | null>(() => (practice && prefs.teach && mine ? teach(v, secureRng) : null), [prefs.teach, key]);
  const nudge = useMemo(() => (!practice && prefs.ideas && mine ? idea(v, secureRng) : null), [prefs.ideas, key]);
  const looks = lesson?.looks, side = !!practice && prefs.teach;
  useEffect(() => { if (prefs.speak) { const x = lesson ? `${pick(lesson.title)}. ${lesson.lines.map(pick).join(' ')}` : nudge ? pick(nudge) : ''; if (x) speak(x, getLang()); } }, [lesson, nudge]);
  useEffect(() => { setAsk(null); if (mine) buzz(); }, [key]);
  useEffect(() => { if (!grade) return; const i = setTimeout(() => setGrade(null), 2300); return () => clearTimeout(i); }, [grade]);
  // The last five seconds are counted out loud
  useEffect(() => { if (!mine || practice) return; const i = setInterval(() => { const left = room.due - get().skew - Date.now(); if (left > 0 && left < 5200) sfx('tick', 0.6); }, 1000); return () => clearInterval(i); }, [mine, room.due]);
  // If the server never confirms the card (lost connection), it goes back to the hand
  useEffect(() => { if (!drop) return; const i = setTimeout(() => setDrop(null), 3500); return () => clearTimeout(i); }, [drop]);
  useEffect(() => { if (drop && gone(v, drop.card)) setDrop(null); }, [v, drop]);
  const judge = (c: Card) => { const me = looks?.find(l => l.card === c); if (!me || looks!.length < 2) return; const d = looks![0].value - me.value; setGrade(d < 0.05 ? { k: 'gGreat', tone: '#27c587' } : d < 0.16 ? { k: 'gFine', tone: '#ffc145' } : { k: 'gBad', tone: '#f0485e' }); sfx(d < 0.16 ? 'good' : 'bad', 0.5); };
  const dealing = isDeal(v), rm = 'laid' in v ? (v as RMView) : null, rows = useMemo(() => (v.kind === 'teenpatti' ? [] : handRows(v, wide)), [v, wide]), hb = handBox(box, prefs.bigCards, side, v.kind, rows.length), low = v.kind === 'teenpatti' ? 215 : hb.tall + 50;
  const open = !dealing && v.me < 0 && v.kind !== 'teenpatti' ? room.hands : null, dummy = v.kind === 'bridge' && v.table && !dealing ? v.dummy : -1, tip = lesson?.action, busy = v.phase === 'bid' || v.phase === 'trump' || v.phase === 'roundEnd';
  const play = (card: Card, x: number, y: number) => { judge(card); flushSync(() => setDrop({ card, x, y })); act(rm ? { t: 'discard', card } : { t: 'play', card }); };
  return (
    <>
      {room.seats.map((_, i) => <Seat key={i} room={room} v={v} i={i} n={n} members={members} box={box} clockKey={room.hold ? 'hold' : key} onAsk={onAsk} />)}
      {v.kind !== 'callbridge' && v.kind !== 'teenpatti' && <Hud v={v} room={room} box={box} />}
      {dealing ? <Deal key={room.due} v={v} box={box} due={room.due} seats={n} side={side} />
        : <div className={cx('absolute left-1/2', busy ? 'z-26' : 'z-10')} style={{ top: `${MID(wide)}%` }}>
          {dragging && <div className="fade absolute grid size-44 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-dashed border-white/70 bg-white/12" />}
          {v.phase === 'roundEnd' && v.kind !== 'teenpatti' ? <RoundEnd v={v} room={room} box={box} /> : (v.phase === 'bid' || v.phase === 'trump') ? <BidPanel v={v as TrickView} room={room} box={box} tip={tip} />
            : isTrick(v) ? <Trick v={v} room={room} drop={drop} dragging={dragging} box={box} /> : rm ? <Piles v={rm} room={room} box={box} drop={drop} dragging={dragging} tip={tip} /> : <Pot v={v as TPView} room={room} />}
        </div>}
      {(open ?? (dummy >= 0 ? room.seats.map(() => null) : null))?.map((h, i) => { const cards = i === dummy && isTrick(v) ? (v as BRView).table : h; return cards && i !== v.me && <OpenHand key={i} cards={cards} i={i} me={v.me} n={n} box={box} sort={v.kind === 'twentynine' ? tnSort : sortHand} />; })}
      {grade && <p className={cx('sheet absolute z-40 rounded-2xl px-4 py-2.5 text-center leading-tight font-bold text-[#0b0c12]', wide ? 'right-2 bottom-2 w-[24.5%] min-w-46' : 'right-3 left-27')} style={{ background: grade.tone, ...(!wide && { bottom: low }) }}>{t(grade.k)}</p>}
      {lesson && !(dragging && !wide) && <Teacher lesson={lesson} v={v} ask={ask} looks={looks} box={box} low={low} onClose={() => setPrefs({ teach: false })} />}
      {nudge && <div className={cx('sheet absolute z-30 flex items-start gap-2 rounded-2xl bg-black/70 px-3.5 py-2.5 text-[13px] leading-snug backdrop-blur-md', wide ? (v.kind === 'teenpatti' ? 'bottom-24 left-2.5 w-52' : 'right-2.5 bottom-2.5 w-[17%] min-w-36') : 'right-3 left-27')} style={wide ? undefined : { bottom: low }}><GraduationCap size={17} className="mt-0.5 shrink-0 text-gold" /><span>{pick(nudge)}</span></div>}
      {v.kind === 'twentynine' && mine && tnMayOpen(v, v.hand, v.me) && <button onClick={() => { sfx('fan', 0.6); act({ t: 'open' }); }} className={cx('btn white absolute z-31 min-h-11 -translate-x-1/2 px-5', tip?.t === 'open' && 'ring-3 ring-gold')} style={wide ? { left: '68%', top: `${MID(true) - 7}%` } : { left: '50%', top: `calc(${MID(false)}% + 66px)` }}><Eye size={18} />{t('askTrump')}</button>}
      {dummyTurn(v) && <p className="absolute z-21 -translate-x-1/2 rounded-full bg-gold px-3.5 py-1 text-[13px] leading-tight font-bold whitespace-nowrap text-[#2a1c00]" style={{ left: `${hb.mid}%`, bottom: hb.tall + (wide ? 8 : 26) }}>{t('playDummy', seatName(room.seats[v.dummy]))}</p>}
      {v.me >= 0 && (v.kind === 'teenpatti' ? !dealing && <TeenPattiHand v={v} box={box} hb={hb} tip={tip} teaching={side} />
        : (!dealing || v.phase === 'deal2') && <Hand key={`${v.round}${dummyTurn(v)}${v.phase === 'deal2' ? '' : v.kind === 'twentynine' && v.phase !== 'bid' && v.phase !== 'trump'}`} v={v} rows={rows} box={box} hb={hb} hidden={drop?.card ?? null} mine={mine && (v.phase === 'play' || v.phase === 'discard') && !drop} tip={tip && 'card' in tip ? tip.card : null} teaching={!!lesson} onLook={setAsk} onDrag={setDragging} onPlay={play} />)}
    </>
  );
}
/** Cards lying open for everybody: the dummy in Bridge, or every hand when watchers may look. */
function OpenHand({ cards, i, me, n, box, sort }: { cards: Card[]; i: number; me: number; n: number; box: Box; sort: (h: Card[]) => Card[] }) {
  const p = place(i, me, n, box), k = (i - Math.max(0, me) + n) % n, { wide } = box, stack = n === 4 && k % 2 === 1 && cards.length > 8, w = wide ? Math.min(box.h * (stack ? 0.105 : 0.115), 44) : stack ? 34 : n > 4 ? 24 : 28, sorted = sort(cards), suits = stack ? [0, 1, 2, 3].map(s => sorted.filter(c => Math.floor((c % 52) / 13) === s)).filter(x => x.length) : [sorted];
  const step = stack ? w * 0.44 : Math.min(w * 0.5, (n > 4 ? 92 : wide ? 260 : 190) / Math.max(1, cards.length)), width = w + step * (Math.max(...suits.map(x => x.length)) - 1);
  return <div className={cx('pointer-events-none absolute z-21 flex -translate-x-1/2 flex-col', !stack && 'items-center')} style={{ left: `clamp(${width / 2 + 4}px, ${p.x}%, calc(100% - ${width / 2 + 4}px))`, top: `calc(max(${p.y}%, var(--top)) + ${wide ? (k === 2 && n === 4 ? 26 : 38) : 53}px)`, width }}>{suits.map((x, r) => <span key={r} className="flex" style={{ marginTop: r ? -w * 0.98 : 0 }}>{x.map((c, j) => <PlayingCard key={c} c={c} w={w} style={{ marginLeft: j ? step - w : 0 }} />)}</span>)}</div>;
}

/** Practice teacher: which card, why, and what it leads to. Raise any other card to see its result instead. */
function Teacher({ lesson, v, ask, looks, box, low, onClose }: { lesson: Lesson; v: GameView; ask: Card | null; looks?: Look[]; box: Box; low: number; onClose: () => void }) {
  const [open, setOpen] = useState(true), other = ask !== null && looks && v.kind !== 'teenpatti' && ask !== lesson.action.card, lines = other ? explain(v, ask, looks) : lesson.lines;
  return (
    <section aria-label={t('teacher')} className={cx('absolute z-30 flex flex-col rounded-2xl bg-[#12131c]/92 text-white shadow-xl backdrop-blur-md', box.wide ? 'right-2 bottom-2 max-h-[49%] w-[24.5%] min-w-46' : 'right-3 left-27')} style={box.wide ? undefined : { bottom: low, maxHeight: 'laid' in v ? Math.max(104, box.h * 0.61 - low - Math.min(box.w * 0.15, 69) - 62) : '38%' }}>
      <header className="flex items-center gap-2 py-1.5 pr-1 pl-3"><GraduationCap size={18} className="shrink-0 text-gold" /><b className="min-w-0 flex-1 text-[15px] leading-tight font-bold">{other ? t('ifYouPlay', pick(cardName(ask))) : pick(lesson.title)}</b>
        {!box.wide && <button aria-label={t(open ? 'shrink' : 'full')} aria-expanded={open} onClick={() => setOpen(!open)} className="grid size-8 place-items-center text-white/70">{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>}<button aria-label={t('close')} onClick={onClose} className="grid size-8 place-items-center text-white/70"><X size={17} /></button></header>
      {open && <div className="noscroll min-h-0 space-y-1.5 overflow-y-auto px-3 pb-2.5 text-[13px] leading-[1.28] text-white/90">{lines.map((l, i) => <p key={i}>{pick(l)}</p>)}{looks && !other && <p className="text-white/55">{t('tapCard')}</p>}</div>}
    </section>
  );
}

export function Seat({ room, v, i, n, members, box, clockKey, onKick, onAsk }: { room: RoomView; v: GameView | null; i: number; n: number; members: VoiceMember[]; box: Box; clockKey?: string; onKick?: () => void; onAsk?: () => void }) {
  const { users, me, practice, speaking, reacts, bubbles, prefs, skew } = useStore(s => s), hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const p = room.seats[i], self = i === room.mySeat, { x, y } = place(i, room.mySeat, n, box), turn = !!v && actor(v) === i && !room.hold, left = room.hold?.seat === i, uid = p.uid === 'me' ? me : p.uid, u = uid ? users[uid] ?? null : null, name = self ? t('you') : seatName(p);
  const vm = members.find(m => m.uid === p.uid), many = n > 6, size = many || box.h < 330 ? 42 : 50, tp = v?.kind === 'teenpatti' ? v : null, tr = v && isTrick(v) ? v : null, rm = v && 'laid' in v ? v : null, dealing = !!v && isDeal(v), team = v?.kind === 'twentynine' || v?.kind === 'bridge', side0 = Math.max(0, room.mySeat) % 2;
  const k = (i - Math.max(0, room.mySeat) + n) % n, flat = box.wide && n === 4 && k === 2, above = !box.wide && n === 4 && k % 2 === 1; // the top seat lies flat so its name never covers the played cards
  const watcherHand = tp && room.mySeat < 0 && room.hands ? room.hands[i] : null, out = tp ? !tp.sitting[i] || tp.folded[i] : !!rm?.dropped[i], right = x > 55, open = tp ? tp.hands[i] ?? watcherHand : null, tutor = self ? (practice ? prefs.teach : prefs.ideas) : p.tutor, note = tp?.last[i], b = p.uid ? bubbles[p.uid] : undefined;
  const ms = room.opts.turn * 1000, winner = tr?.winner === i || (tp?.result?.winners.includes(i) ?? false) || rm?.result?.winner === i, live = !!v && !practice, spot = v && !self && live && !p.uid && room.mySeat >= 0;
  const toggle = () => { buzz(25); if (practice) setPrefs({ teach: !prefs.teach }); else setIdeas(!prefs.ideas); toast(`${t('teacher')}: ${tutor ? t('off') : '✓'}`); };
  return (
    <div className={cx('absolute flex -translate-x-1/2 -translate-y-9 items-center', flat ? 'w-14' : 'w-26 flex-col', open && !self ? 'z-22' : 'z-20')} style={{ left: `clamp(50px, ${x}%, calc(100% - 50px))`, top: `max(${y}%, var(--top))` }}>
      {/* the cards a rival still holds */}
      {!self && tr && !dealing && !room.hands && tr.counts[i] > 0 && !(tr.kind === 'bridge' && tr.table && tr.dummy === i) && <div className={cx('absolute flex', above ? 'bottom-[calc(100%-4px)]' : flat ? 'top-3 left-[calc(100%+6px)]' : cx('top-1.5', right || (!box.wide && tr.kind !== 'callbridge') ? 'right-[80%]' : 'left-[80%]'))}>{Array.from({ length: tr.counts[i] }, (_, k) => <PlayingCard key={k} c={null} w={22} style={{ marginLeft: k ? -19 : 0 }} />)}</div>}
      {!self && tp && !dealing && !out && <div className={cx('absolute z-10 flex', open ? 'top-[calc(100%+2px)]' : cx('top-2', right ? 'right-[72%]' : 'left-[72%]'))}>{(open ?? [null, null, null]).map((c, k) => <PlayingCard key={k} c={c} w={open ? 36 : many ? 17 : 22} style={{ marginLeft: k ? (open ? -14 : many ? -11 : -13) : 0, transform: open ? undefined : `rotate(${(k - 1) * 9}deg)` }} />)}</div>}
      <button aria-label={name} key={turn ? clockKey : 'idle'} className={cx('relative z-10 rounded-full p-[3.5px]', turn ? 'clock' : 'bg-white/20', out && 'brightness-50 grayscale', winner && 'glow')}
        style={turn ? ({ animationDuration: practice ? '99999s' : `${ms}ms`, animationDelay: practice ? '0s' : `${Math.min(0, room.due - skew - Date.now() - ms)}ms`, boxShadow: '0 0 18px 4px rgb(255 193 69 / .55)' } as CSSProperties) : undefined}
        onClick={() => (spot ? onAsk?.() : !self && u && set({ person: u.id }))} onContextMenu={e => e.preventDefault()}
        onPointerDown={() => { if (self && v) hold.current = setTimeout(toggle, 650); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}>
        {vm?.cam ? <Cam sid={vm.sid} size={size + 14} /> : <Avatar u={u} name={name} size={size} className={cx(!u && !p.uid && 'hue')} />}
        {vm && <span className={cx('absolute -bottom-0.5 -left-1 grid size-5.5 place-items-center rounded-full text-white', vm.mic ? 'bg-[#169d67]' : 'bg-bad', speaking[vm.sid] && 'ring-3 ring-gold')}>{vm.mic ? <Mic size={12} /> : <MicOff size={12} />}</span>}
        {tutor && v && room.mySeat >= 0 && <span title={t('teacher')} className="absolute -top-1 -right-1 grid size-5.5 place-items-center rounded-full bg-gold text-[#2a1c00]"><GraduationCap size={13} /></span>}
      </button>
      {onKick && <button aria-label={`${name}: ${t('removeP')}`} onClick={onKick} className="absolute -top-1 right-4 z-20 grid size-6 place-items-center rounded-full bg-bad"><X size={14} strokeWidth={3} /></button>}
      <div className={cx('rounded-xl bg-[#0c0d14]/88 px-2.5 py-0.5 text-center', flat ? 'absolute right-[calc(100%-5px)] pr-3' : 'z-10 -mt-2', many ? 'min-w-16' : 'min-w-19')}>
        <span className={cx('block max-w-22 truncate text-xs leading-4.5 font-semibold', team && (i % 2 === side0 ? 'text-[#7fd4ff]' : 'text-[#ffa9a0]'))}>{name}{p.away && !self ? ` (${t('away')})` : ''}</span>
        {v && <SeatLine v={v} i={i} />}
        {!v && <span className="block pb-0.5 text-[11px] leading-3.5 text-white/60">{room.host === p.uid ? t('host') : p.uid ? num(i + 1) : t('bot')}</span>}
      </div>
      {spot && !left && <span className={cx(flat && 'absolute top-full', 'z-10 mt-1 rounded-full bg-white/85 px-2 text-[11px] leading-4.5 font-bold whitespace-nowrap text-[#14151f]')}>{t('callFriends')}</span>}
      {rm && !dealing && (rm.dropped[i] > 0 || (rm.kind === 'marriage' && rm.seen[i])) && <span className={cx(flat && 'absolute top-full', 'z-10 mt-1 rounded-full bg-white px-2 text-[11px] leading-4.5 font-bold whitespace-nowrap text-[#14151f]')}>{t(rm.dropped[i] ? 'dropped' : 'sawJoker')}</span>}
      {note && !dealing && (self || !open) && <span className={cx(flat && 'absolute top-full', 'z-10 mt-1 max-w-26 truncate rounded-full bg-white px-2 text-[11px] leading-4.5 font-bold text-[#14151f]')}>{t(`n_${note.k}` as Key, num(note.n ?? 0))}</span>}
      {b && <p key={b.id} className={cx('sheet pointer-events-none absolute z-30 line-clamp-3 w-max max-w-44 rounded-2xl bg-white px-3 py-1.5 text-sm leading-tight font-medium wrap-anywhere text-[#14151f]', y > 60 ? 'bottom-[calc(100%-22px)]' : 'top-[calc(100%+4px)]', x < 25 ? 'left-2' : x > 75 ? 'right-2' : '')}>{b.text}</p>}
      {reacts.filter(r => r.seat === i).map(r => <span key={r.k} className="pop pointer-events-none absolute -top-2 z-30 text-5xl">{r.e}</span>)}
    </div>
  );
}
/** The small line under a name: what matters most about this player right now. */
function SeatLine({ v, i }: { v: GameView; i: number }) {
  const base = 'flex items-center justify-center gap-1 pb-0.5 text-[13px] leading-4 font-bold';
  if (v.kind === 'teenpatti') return <b className={cx(base, 'text-gold')}><Chip size={12} />{num(v.chips[i])}</b>;
  if (v.kind === 'callbridge') return <b className={cx(base, v.bids[i] !== null && v.won[i] >= v.bids[i]! ? 'text-good' : 'text-gold')}>{v.bids[i] === null ? '–' : `${num(v.won[i])}/${num(v.bids[i]!)}`}</b>;
  if (v.kind === 'twentynine') { const c = v.calls[i]; return <b className={cx(base, 'text-gold')}>{v.phase === 'bid' || v.phase === 'trump' ? (c === null ? '–' : c === 'pass' ? t('passed') : num(c)) : v.high?.seat === i ? `${t('callN', num(v.high.n))}` : `${num(v.won[i])} ${t('trickW')}`}</b>; }
  if (v.kind === 'bridge') {
    const c = v.calls.findLast(x => x.seat === i)?.call;
    if (v.phase === 'bid' || v.phase === 'deal') return <b className={cx(base, 'text-gold')}>{!c ? '–' : typeof c === 'object' ? <>{num(c.level)}<SuitMark s={STRAIN[c.strain]} size={12} /></> : pick(callName(c))}</b>;
    return <b className={cx(base, 'text-gold')}>{v.contract?.by === i ? <>{num(v.contract.level)}<SuitMark s={STRAIN[v.contract.strain]} size={12} /></> : v.dummy === i ? t('dummyOf') : `${num(v.won[i])} ${t('trickW')}`}</b>;
  }
  return <b className={cx(base, 'text-gold')}>{signed(scoresOf(v)[i] ?? 0)}</b>;
}
export function Cam({ sid, size, className }: { sid: string; size?: number; className?: string }) {
  const n = useStore(s => s.streams), me = useStore(s => s.sid), cam = useStore(s => s.cam), ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const st = sid === me ? voice.local : voice.peers.get(sid)?.stream; if (ref.current && st && ref.current.srcObject !== st) { ref.current.srcObject = st; void ref.current.play().catch(() => {}); } }, [n, sid, me, cam]);
  return <video ref={ref} muted playsInline autoPlay className={cx('bg-black object-cover', !!size && 'rounded-full', sid === me && '-scale-x-100', className)} style={size ? { width: size, height: size } : undefined} />;
}

function Trick({ v, room, drop, dragging, box }: { v: TrickView; room: RoomView; drop: Drop | null; dragging: boolean; box: Box }) {
  const ref = useRef<HTMLDivElement>(null), w = Math.min(box.wide ? box.h * 0.175 : box.w * 0.185, 92), base = Math.max(0, v.me), name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i]));
  const spot = [{ x: 0, y: box.wide ? 0.27 : 0.45 }, { x: -0.88, y: 0 }, { x: 0, y: box.wide ? -0.28 : -0.45 }, { x: 0.88, y: 0 }], tilt = [2, -5, -2, 6];
  const from = (seat: number) => { const p = place(seat, v.me, 4, box); return { x: ((p.x - 50) / 100) * box.w, y: ((p.y - MID(box.wide)) / 100) * box.h }; };
  const cards = v.trick.map(x => ({ ...x })), late = drop && !v.played.includes(drop.card) && v.phase === 'play';
  if (late) cards.push({ seat: v.turn, card: drop.card });
  const to = v.winner >= 0 ? from(v.winner) : null;
  return (
    <div ref={ref} className="relative">
      {!cards.length && !dragging && v.phase === 'play' && <Say>{actor(v) === v.me ? t('yourLead') : t('xLeads', name(v.turn))}</Say>}
      {cards.map(({ seat, card }) => {
        const k = (seat - base + 4) % 4, f = from(seat), o = { x: spot[k].x * w, y: spot[k].y * w * 1.5 * 0.9 }, r = ref.current?.getBoundingClientRect(), mineNow = drop?.card === card && r;
        const d = mineNow ? { x: drop.x - r.left - o.x, y: drop.y - r.top - o.y, s: 1.4, r: 0 } : { x: f.x - o.x, y: f.y - o.y, s: 0.4, r: k === 1 ? -120 : 120 };
        return <div key={card} className={cx('absolute', to && 'taken')} style={{ width: w, left: o.x - w / 2, top: o.y - w * 0.75, '--tx': `${to ? to.x - o.x : 0}px`, '--ty': `${to ? to.y - o.y : 0}px` } as CSSProperties}>
          <Flying from={d}><PlayingCard c={card} w={w} style={{ transform: `rotate(${tilt[k]}deg)`, ...(seat === v.winner && { filter: 'drop-shadow(0 0 3px #ffcf5a) drop-shadow(0 0 9px #ffcf5a)' }) }} /></Flying></div>;
      })}
    </div>
  );
}
/** Keeps the starting point it was born with, whatever happens around it. */
export function Flying({ from, children }: { from: { x: number; y: number; s: number; r: number }; children: ReactNode }) {
  const [f] = useState(from);
  return <div className="thrown" style={{ '--fx': `${f.x}px`, '--fy': `${f.y}px`, '--fs': f.s, '--fr': `${f.r}deg` } as CSSProperties}>{children}</div>;
}
export const Say = ({ children }: { children: ReactNode }) => <p className="fade title absolute w-56 -translate-x-1/2 -translate-y-1/2 text-center text-lg text-balance text-white/85">{children}</p>;

/** Your hand. Hold a card, drag it to the middle and let go. A second tap on a raised card can also play it. */
function Hand({ v, rows, box, hb, hidden, mine, tip, teaching, onPlay, onDrag, onLook }: { v: Exclude<GameView, TPView>; rows: Bunch[][]; box: Box; hb: ReturnType<typeof handBox>; hidden: Card | null; mine: boolean; tip: Card | null; teaching: boolean; onPlay: (c: Card, x: number, y: number) => void; onDrag: (on: boolean) => void; onLook: (c: Card | null) => void }) {
  const tapPlay = useStore(s => s.prefs.tapPlay), [up, setUp] = useState<Card | null>(null), [held, setHeld] = useState<Card | null>(null), [bad, setBad] = useState<Card | null>(null), [fresh, setFresh] = useState(true), rm = 'laid' in v ? v : null;
  const grab = useRef<{ x: number; y: number; far: boolean; moved: boolean } | null>(null);
  useEffect(() => { if (v.phase === 'bid' || v.phase === 'draw') sfx('fan', 0.5, 1.2); const i = setTimeout(() => setFresh(false), 900); return () => clearTimeout(i); }, []);
  const ok = mine ? legal(v) : rows.flatMap(r => r.flatMap(b => b.cards));
  const raise = (c: Card | null) => { setUp(c); onLook(c); };
  useEffect(() => { if (!mine) setUp(null); }, [mine]);
  const w = hb.card, most = Math.max(...rows.map(r => r.reduce((a, b) => a + b.cards.length, 0))), gaps = Math.max(...rows.map(r => r.length - 1)), gap = rm ? Math.min(12, w * 0.16) : 0, step = most > 1 ? Math.min(w * (rm ? 0.5 : 0.62), (hb.span - w - gaps * gap) / (most - 1)) : 0;
  const refuse = (c: Card) => { setBad(c); setTimeout(() => setBad(null), 320); sfx('bad', 0.4); if (teaching) onLook(c); else toast(t('notNow'), { bad: true }); };
  const end = (e: PointerEvent<HTMLButtonElement>, c: Card, cancel = false) => {
    const g = grab.current, el = e.currentTarget; grab.current = null; if (!g) return;
    setHeld(null); onDrag(false);
    const r = el.getBoundingClientRect(); el.style.transform = '';
    if (cancel) return;
    if (g.moved ? g.far : tapPlay && up === c) { if (!ok.includes(c)) return refuse(c); setUp(null); buzz(); onPlay(c, r.left + r.width / 2, r.top + r.height / 2); }
    else if (!g.moved) { if (ok.includes(c)) { sfx('lift', 0.5); raise(up === c ? null : c); } else refuse(c); }
  };
  let at = -1;
  return (
    <div className={cx('bottom pointer-events-none absolute bottom-0 z-20 flex w-max -translate-x-1/2 flex-col items-center', box.wide ? '[--pb:4px]' : '[--pb:22px]')} style={{ left: `${hb.mid}%` }}>
      {rows.map((row, r) => { const n = row.reduce((a, b) => a + b.cards.length, 0), mid = (n - 1) / 2; let k = -1; return (
        <div key={r} className={cx('hand pointer-events-auto flex justify-center', fresh && 'fresh')} style={{ marginTop: r ? -w * 1.5 + hb.row : 0, zIndex: r }}>
          {row.map((b, j) => <span key={j} className="relative flex" style={{ marginLeft: j ? step - w + gap : 0 }}>
            {b.tag && <span className={cx('pointer-events-none absolute -top-[17px] left-0 z-10 max-w-full truncate rounded-full px-1.5 text-[10.5px] leading-4 font-bold whitespace-nowrap', b.tag === 'loose' ? 'text-white/60' : b.tag === 'pure' ? 'bg-good text-[#04130c]' : 'bg-gold text-[#2a1c00]')} style={{ maxWidth: Math.max(step * b.cards.length + gap, 30) }}>{t(b.tag)}</span>}
            {b.cards.map((c, m) => { k++; at++; const i = k; return (
              <button key={c} aria-label={pick(cardName(c))} data-legal={mine && ok.includes(c) ? '' : undefined}
                className={cx(!ok.includes(c) && 'no', (up === c || (tip === c && up === null)) && 'up', tip === c && 'tip', held === c && 'drag', bad === c && 'shake', rm?.fresh === c && 'new', c === hidden && !gone(v, c) && 'invisible')}
                style={{ marginLeft: m ? step - w : 0, animationDelay: `${at * 24}ms`, '--rot': `${rm ? 0 : (i - mid) * (box.wide ? 1 : 1.3) * (n < 9 ? 1.6 : 1)}deg`, '--y': `${rm ? 0 : (i - mid) ** 2 * (box.wide ? 0.24 : 0.4)}px` } as CSSProperties}
                onKeyDown={e => { if (e.key === 'Enter' && mine) { const q = e.currentTarget.getBoundingClientRect(); ok.includes(c) ? onPlay(c, q.left + w / 2, q.top) : refuse(c); } }}
                onPointerDown={e => { if (!mine || e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, far: false, moved: false }; }}
                onPointerMove={e => {
                  const g = grab.current; if (!g) return;
                  const dx = e.clientX - g.x, dy = e.clientY - g.y;
                  if (!g.moved && Math.hypot(dx, dy) < 9) return;
                  if (!g.moved) { g.moved = true; sfx('lift', 0.5); setHeld(c); onDrag(true); }
                  g.far = dy < -Math.max(46, box.h * 0.13);
                  e.currentTarget.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-10, Math.min(10, dx * 0.03))}deg) scale(1.08)`;
                }}
                onPointerUp={e => end(e, c)} onPointerCancel={e => end(e, c, true)}><PlayingCard c={c} w={w} /></button>); })}</span>)}
        </div>); })}
    </div>
  );
}

function Pot({ v, room }: { v: TPView; room: RoomView }) {
  const r = v.result, name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i])), stack = Math.min(9, 1 + Math.floor(v.pot / 60)), tint = ['#d23348', '#2b7fe0', '#1ea97c', '#23253a', '#e0a21e'];
  return (
    <div className="absolute w-60 -translate-x-1/2 -translate-y-1/2 text-center">
      {r ? <div className="sheet rounded-3xl bg-[#12131c]/94 px-4 py-3"><p className="title text-xl text-gold">{r.winners.length === 1 && r.winners[0] === v.me ? t('youWon') : t('xWon', r.winners.map(name).join(t('and')))}</p><p className="mt-1 flex items-center justify-center gap-1.5 font-semibold"><Chip size={16} />{num(r.pot)}{r.open && v.hands[r.winners[0]] ? `, ${pick(tpName(v.hands[r.winners[0]]!))}` : ''}</p></div>
        : <><div className="mb-1 flex justify-center">{Array.from({ length: stack }, (_, i) => <span key={i} className="drop-shadow-md" style={{ marginLeft: i ? -11 : 0, marginTop: i % 2 ? 5 : 0 }}><Chip size={26} color={tint[i % 5]} /></span>)}</div>
          <p className="title mx-auto w-fit rounded-full bg-black/45 px-5 py-0.5 text-3xl">{num(v.pot)}</p><p className="mt-1 text-sm font-medium text-white/80">{v.phase === 'side' ? t('wantsSide', name(v.side!.from)) : v.turn === v.me ? t('yourTurn') : t('thinking', name(v.turn))}</p></>}
    </div>
  );
}
function TeenPattiHand({ v, box, hb, tip, teaching }: { v: TPView; box: Box; hb: ReturnType<typeof handBox>; tip?: GameAction; teaching: boolean }) {
  const o = tpOptions(v, v.me), h = v.hands[v.me], sit = v.sitting[v.me], w = box.wide ? hb.card * 0.92 : 88, same = (a: GameAction) => JSON.stringify(a) === JSON.stringify(tip);
  const B = ({ a, children, k }: { a: GameAction; children: ReactNode; k: string }) => <button onClick={() => { buzz(); sfx(a.t === 'fold' ? 'throw' : 'tap'); act(a); }} className={cx('tapp min-h-12 min-w-18 flex-1 rounded-2xl px-2.5 text-[15px] leading-[1.15] font-bold shadow-lg', k, same(a) && 'ring-3 ring-gold ring-offset-2 ring-offset-[#0a0b10]')}>{children}</button>;
  return (
    <>
      <div className={cx('absolute z-10 -translate-x-1/2', box.wide ? 'bottom-2' : 'bottom-24')} style={{ left: `${box.wide ? 36 : 56}%` }}>
        {sit ? <div className={cx('relative flex justify-center', v.folded[v.me] && 'brightness-50')}>{(h ?? [null, null, null]).map((c, i) => <PlayingCard key={`${v.round}${i}${c}`} c={c} w={w} className="fade" style={{ marginLeft: i ? -w * 0.42 : 0, transform: `rotate(${(i - 1) * 7}deg) translateY(${Math.abs(i - 1) * 4}px)` }} />)}
          {o.see && <button onClick={() => { sfx('fan', 0.6); act({ t: 'see' }); }} className={cx('btn white absolute inset-0 m-auto h-11 min-h-0 w-36 px-3', tip?.t === 'see' && 'ring-3 ring-gold')}><Eye size={18} />{t('see')}</button>}
          {h && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 rounded-full bg-[#0c0d14]/92 px-3.5 py-0.5 text-sm font-bold whitespace-nowrap text-gold">{v.folded[v.me] ? t('pack') : pick(tpName(h))}</span>}</div>
          : <p className="w-60 rounded-2xl bg-black/50 p-3 text-center text-sm font-medium">{t('outOfPts')}</p>}
      </div>
      <div className="bottom absolute bottom-0 z-20 flex flex-wrap justify-end gap-2 [--pb:12px]" style={box.wide ? { left: '49%', right: teaching ? '25.5%' : 12 } : { left: 12, right: 12 }}>
        {o.reply && <><B a={{ t: 'reply', ok: false }} k="bg-white text-[#14151f]">{t('no')}</B><B a={{ t: 'reply', ok: true }} k="bg-acc text-on">{t('sideShow')}: {t('yes')}</B></>}
        {o.fold && <B a={{ t: 'fold' }} k="bg-bad">{t('pack')}</B>}
        {o.side && <B a={{ t: 'side' }} k="bg-white text-[#14151f]">{t('sideShow')}</B>}
        {o.show && <B a={{ t: 'show' }} k="bg-white text-[#14151f]">{t('show')} {num(o.cost)}</B>}
        {o.dbl && <B a={{ t: 'bet', dbl: true }} k="bg-gold text-[#2a1c00]">{t('double')} {num(o.cost * 2)}</B>}
        {o.bet && <B a={{ t: 'bet', dbl: false }} k="bg-good text-[#04130c]">{t(v.seen[v.me] ? 'chaal' : 'blind')} {num(o.cost)}</B>}
        {o.allin && <B a={{ t: 'allin' }} k="bg-gold text-[#2a1c00]">{t('allIn')} {num(v.chips[v.me])}</B>}
        {!o.fold && !o.reply && sit && !v.folded[v.me] && v.phase === 'bet' && <p className="rounded-full bg-black/40 px-4 py-2 text-sm font-medium">{t('stillIn', num(tpActive(v).length))}</p>}
      </div>
    </>
  );
}
