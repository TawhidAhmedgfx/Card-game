import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, GraduationCap, Mic, MicOff, X } from 'lucide-react';
import { cardName, secureRng, sortHand, type Card } from '../shared/cards';
import { cbExplain, cbLegal, type CBView, type Lesson, type Look } from '../shared/callbridge';
import { tpActive, tpName, tpOptions, type TPView } from '../shared/teenpatti';
import { actor, idea, teach, type GameAction, type GameView } from '../shared/table';
import type { RoomView, VoiceMember } from '../shared/protocol';
import { act, get, set, setIdeas, setPrefs, toast, useStore } from './store';
import { getLang, num, pick, seatName, signed, t, type Key } from './i18n';
import { buzz, speak } from './native';
import { voice } from './rtc';
import { sfx } from './sound';
import { Avatar, Chip, PlayingCard, cx } from './ui';
import { MID, handBox, place, type Box } from './place';
import { Deal } from './Deal';

/** Where a card left your finger, so it lands from there. */
interface Drop { card: Card; x: number; y: number }

export function Playing({ room, v, members, box }: { room: RoomView; v: GameView; members: VoiceMember[]; box: Box }) {
  const { prefs, practice } = useStore(s => s), who = actor(v), mine = v.me >= 0 && who === v.me, { wide } = box, n = room.seats.length;
  const [drop, setDrop] = useState<Drop | null>(null), [dragging, setDragging] = useState(false), [ask, setAsk] = useState<Card | null>(null), [grade, setGrade] = useState<{ k: Key; tone: string } | null>(null);
  const key = v.kind === 'callbridge' ? `${v.round}${v.phase}${v.played.length}${who}` : `${v.round}${v.phase}${v.turn}${v.pot}${v.me >= 0 && v.seen[v.me]}`;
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
  useEffect(() => { if (v.kind === 'callbridge' && drop && (v.phase !== 'play' || v.played.includes(drop.card))) setDrop(null); }, [v, drop]);
  const judge = (c: Card) => { const me = looks?.find(l => l.card === c); if (!me || looks!.length < 2) return; const d = looks![0].value - me.value; setGrade(d < 0.05 ? { k: 'gGreat', tone: '#27c587' } : d < 0.16 ? { k: 'gFine', tone: '#ffc145' } : { k: 'gBad', tone: '#f0485e' }); sfx(d < 0.16 ? 'good' : 'bad', 0.5); };
  const dealing = v.phase === 'deal', open = room.hands, hb = handBox(box, prefs.bigCards, side), low = v.kind === 'callbridge' ? hb.card * 1.5 + 50 : 215;
  return (
    <>
      {room.seats.map((_, i) => <Seat key={i} room={room} v={v} i={i} n={n} members={members} box={box} clockKey={key} />)}
      {dealing ? <Deal key={room.due} v={v} box={box} due={room.due} seats={n} side={side} />
        : <div className={cx('absolute left-1/2', v.phase === 'bid' || v.phase === 'roundEnd' ? 'z-26' : 'z-10')} style={{ top: `${MID(wide)}%` }}>
          {dragging && <div className="fade absolute grid size-44 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-dashed border-white/70 bg-white/12" />}
          {v.kind === 'callbridge' ? <Trick v={v} room={room} drop={drop} dragging={dragging} box={box} tipBid={lesson?.action.t === 'bid' ? lesson.action.n : null} /> : <Pot v={v} room={room} />}
        </div>}
      {open && v.me < 0 && !dealing && v.kind === 'callbridge' && open.map((h, i) => { const p = place(i, v.me, 4, box), w = Math.min(wide ? box.h * 0.095 : 26, 40); return <div key={i} className="pointer-events-none absolute z-21 flex -translate-x-1/2" style={{ left: `clamp(${w * 3.4}px, ${p.x}%, calc(100% - ${w * 3.4}px))`, top: `calc(${p.y}% + ${wide ? 44 : 46}px)` }}>{sortHand(h).map((c, k) => <PlayingCard key={c} c={c} w={w} style={{ marginLeft: k ? -w * 0.55 : 0 }} />)}</div>; })}
      {grade && <p className={cx('sheet absolute z-40 rounded-2xl px-4 py-2.5 text-center leading-tight font-bold text-[#0b0c12]', wide ? 'right-2 bottom-2 w-[24.5%] min-w-46' : 'right-3 left-27')} style={{ background: grade.tone, ...(!wide && { bottom: low }) }}>{t(grade.k)}</p>}
      {lesson && !(dragging && !wide) && <Teacher lesson={lesson} v={v} ask={ask} looks={looks} box={box} low={low} onClose={() => setPrefs({ teach: false })} />}
      {nudge && <div className={cx('sheet absolute z-30 flex items-start gap-2 rounded-2xl bg-black/70 px-3.5 py-2.5 text-[13px] leading-snug backdrop-blur-md', wide ? (v.kind === 'teenpatti' ? 'bottom-24 left-2.5 w-52' : 'right-2.5 bottom-2.5 w-[17%] min-w-36') : 'right-3 left-27')} style={wide ? undefined : { bottom: low }}><GraduationCap size={17} className="mt-0.5 shrink-0 text-gold" /><span>{pick(nudge)}</span></div>}
      {v.me >= 0 && !dealing && (v.kind === 'callbridge'
        ? <Hand key={v.round} v={v} box={box} hb={hb} hidden={drop?.card ?? null} tip={lesson?.action.t === 'play' ? lesson.action.card : null} teaching={!!lesson} onLook={setAsk} onDrag={setDragging} onPlay={(card, x, y) => { judge(card); flushSync(() => setDrop({ card, x, y })); act({ t: 'play', card }); }} />
        : <TeenPattiHand v={v} box={box} hb={hb} tip={lesson?.action} teaching={side} />)}
    </>
  );
}

/** Practice teacher: which card, why, and what it leads to. Raise any other card to see its result instead. */
function Teacher({ lesson, v, ask, looks, box, low, onClose }: { lesson: Lesson; v: GameView; ask: Card | null; looks?: Look[]; box: Box; low: number; onClose: () => void }) {
  const [open, setOpen] = useState(true), other = ask !== null && looks && v.kind === 'callbridge' && ask !== lesson.action.card, lines = other ? cbExplain(v as CBView, ask, looks) : lesson.lines;
  return (
    <section aria-label={t('teacher')} className={cx('absolute z-30 flex flex-col rounded-2xl bg-[#12131c]/92 text-white shadow-xl backdrop-blur-md', box.wide ? 'right-2 bottom-2 max-h-[49%] w-[24.5%] min-w-46' : 'right-3 left-27 max-h-[40%]')} style={box.wide ? undefined : { bottom: low }}>
      <header className="flex items-center gap-2 py-1.5 pr-1 pl-3"><GraduationCap size={18} className="shrink-0 text-gold" /><b className="min-w-0 flex-1 text-[15px] leading-tight font-bold">{other ? t('ifYouPlay', pick(cardName(ask))) : pick(lesson.title)}</b>
        {!box.wide && <button aria-label={t(open ? 'shrink' : 'full')} aria-expanded={open} onClick={() => setOpen(!open)} className="grid size-8 place-items-center text-white/70">{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>}<button aria-label={t('close')} onClick={onClose} className="grid size-8 place-items-center text-white/70"><X size={17} /></button></header>
      {open && <div className="noscroll min-h-0 space-y-1.5 overflow-y-auto px-3 pb-2.5 text-[13px] leading-[1.28] text-white/90">{lines.map((l, i) => <p key={i}>{pick(l)}</p>)}{looks && !other && <p className="text-white/55">{t('tapCard')}</p>}</div>}
    </section>
  );
}

export function Seat({ room, v, i, n, members, box, clockKey, onKick }: { room: RoomView; v: GameView | null; i: number; n: number; members: VoiceMember[]; box: Box; clockKey?: string; onKick?: () => void }) {
  const { users, me, practice, speaking, reacts, bubbles, prefs, skew } = useStore(s => s), hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const p = room.seats[i], self = i === room.mySeat, { x, y } = place(i, room.mySeat, n, box), turn = !!v && actor(v) === i, uid = p.uid === 'me' ? me : p.uid, u = uid ? users[uid] ?? null : null, name = self ? t('you') : seatName(p);
  const vm = members.find(m => m.uid === p.uid), many = n > 6, size = many || box.h < 330 ? 42 : 50, tp = v?.kind === 'teenpatti' ? v : null, cb = v?.kind === 'callbridge' ? v : null, dealing = v?.phase === 'deal';
  const k = (i - Math.max(0, room.mySeat) + n) % n, flat = box.wide && n === 4 && k === 2, above = !box.wide && n === 4 && k % 2 === 1; // the top seat lies flat so its name never covers the played cards
  const watcherHand = tp && room.mySeat < 0 && room.hands ? room.hands[i] : null, out = !!tp && (!tp.sitting[i] || tp.folded[i]), right = x > 55, open = tp ? tp.hands[i] ?? watcherHand : null, tutor = self ? (practice ? prefs.teach : prefs.ideas) : p.tutor, note = tp?.last[i], b = p.uid ? bubbles[p.uid] : undefined;
  const made = cb && cb.bids[i] !== null && cb.won[i] >= cb.bids[i]!, ms = room.opts.turn * 1000, winner = cb?.winner === i || (tp?.result?.winners.includes(i) ?? false);
  const toggle = () => { buzz(25); if (practice) setPrefs({ teach: !prefs.teach }); else setIdeas(!prefs.ideas); toast(`${t('teacher')}: ${tutor ? t('off') : '✓'}`); };
  return (
    <div className={cx('absolute flex -translate-x-1/2 -translate-y-9 items-center', flat ? 'w-14' : 'w-26 flex-col', open && !self ? 'z-22' : 'z-20')} style={{ left: `clamp(50px, ${x}%, calc(100% - 50px))`, top: `max(${y}%, 46px)` }}>
      {/* the cards a rival still holds */}
      {!self && cb && !dealing && !room.hands && cb.counts[i] > 0 && <div className={cx('absolute flex', above ? 'bottom-[calc(100%-4px)]' : flat ? 'top-3 left-[calc(100%+6px)]' : cx('top-1.5', right ? 'right-[80%]' : 'left-[80%]'))}>{Array.from({ length: cb.counts[i] }, (_, k) => <PlayingCard key={k} c={null} w={22} style={{ marginLeft: k ? -19 : 0 }} />)}</div>}
      {!self && tp && !dealing && !out && <div className={cx('absolute z-10 flex', open ? 'top-[calc(100%+2px)]' : cx('top-2', right ? 'right-[72%]' : 'left-[72%]'))}>{(open ?? [null, null, null]).map((c, k) => <PlayingCard key={k} c={c} w={open ? 36 : many ? 17 : 22} style={{ marginLeft: k ? (open ? -14 : many ? -11 : -13) : 0, transform: open ? undefined : `rotate(${(k - 1) * 9}deg)` }} />)}</div>}
      <button aria-label={name} key={turn ? clockKey : 'idle'} className={cx('relative z-10 rounded-full p-[3.5px]', turn ? 'clock' : 'bg-white/20', out && 'brightness-50 grayscale', winner && 'glow')}
        style={turn ? ({ animationDuration: practice ? '99999s' : `${ms}ms`, animationDelay: practice ? '0s' : `${Math.min(0, room.due - skew - Date.now() - ms)}ms`, boxShadow: '0 0 18px 4px rgb(255 193 69 / .55)' } as CSSProperties) : undefined}
        onClick={() => !self && u && set({ person: u.id })} onContextMenu={e => e.preventDefault()}
        onPointerDown={() => { if (self && v) hold.current = setTimeout(toggle, 650); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}>
        {vm?.cam ? <Cam sid={vm.sid} size={size + 14} /> : <Avatar u={u} name={name} size={size} className={cx(!u && !p.uid && 'hue')} />}
        {vm && <span className={cx('absolute -bottom-0.5 -left-1 grid size-5.5 place-items-center rounded-full text-white', vm.mic ? 'bg-[#169d67]' : 'bg-bad', speaking[vm.sid] && 'ring-3 ring-gold')}>{vm.mic ? <Mic size={12} /> : <MicOff size={12} />}</span>}
        {tutor && v && room.mySeat >= 0 && <span title={t('teacher')} className="absolute -top-1 -right-1 grid size-5.5 place-items-center rounded-full bg-gold text-[#2a1c00]"><GraduationCap size={13} /></span>}
      </button>
      {onKick && <button aria-label={`${name}: ${t('removeUser')}`} onClick={onKick} className="absolute -top-1 right-4 z-20 grid size-6 place-items-center rounded-full bg-bad"><X size={14} strokeWidth={3} /></button>}
      <div className={cx('rounded-xl bg-[#0c0d14]/88 px-2.5 py-0.5 text-center', flat ? 'absolute right-[calc(100%-5px)] pr-3' : 'z-10 -mt-2', many ? 'min-w-16' : 'min-w-19')}>
        <span className="block max-w-22 truncate text-xs leading-4.5 font-semibold">{name}{p.away && !self ? ` (${t('away')})` : ''}</span>
        {v && <b className={cx('flex items-center justify-center gap-1 pb-0.5 text-[13px] leading-4 font-bold', made ? 'text-good' : 'text-gold')}>{tp ? <><Chip size={12} />{num(tp.chips[i])}</> : cb!.bids[i] === null ? '–' : `${num(cb!.won[i])}/${num(cb!.bids[i]!)}`}</b>}
        {!v && <span className="block pb-0.5 text-[11px] leading-3.5 text-white/60">{room.host === p.uid ? t('host') : p.uid ? num(i + 1) : t('bot')}</span>}
      </div>
      {note && !dealing && (self || !open) && <span className={cx(flat && 'absolute top-full', 'z-10 mt-1 max-w-26 truncate rounded-full bg-white px-2 text-[11px] leading-4.5 font-bold text-[#14151f]')}>{t(`n_${note.k}` as Key, num(note.n ?? 0))}</span>}
      {b && <p key={b.id} className={cx('sheet pointer-events-none absolute z-30 line-clamp-3 w-max max-w-44 rounded-2xl bg-white px-3 py-1.5 text-sm leading-tight font-medium wrap-anywhere text-[#14151f]', y > 60 ? 'bottom-[calc(100%-22px)]' : 'top-[calc(100%+4px)]', x < 25 ? 'left-2' : x > 75 ? 'right-2' : '')}>{b.text}</p>}
      {reacts.filter(r => r.seat === i).map(r => <span key={r.k} className="pop pointer-events-none absolute -top-2 z-30 text-5xl">{r.e}</span>)}
    </div>
  );
}
export function Cam({ sid, size, className }: { sid: string; size?: number; className?: string }) {
  const n = useStore(s => s.streams), me = useStore(s => s.sid), cam = useStore(s => s.cam), ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const st = sid === me ? voice.local : voice.peers.get(sid)?.stream; if (ref.current && st && ref.current.srcObject !== st) { ref.current.srcObject = st; void ref.current.play().catch(() => {}); } }, [n, sid, me, cam]);
  return <video ref={ref} muted playsInline autoPlay className={cx('bg-black object-cover', !!size && 'rounded-full', sid === me && '-scale-x-100', className)} style={size ? { width: size, height: size } : undefined} />;
}

function Trick({ v, room, drop, dragging, box, tipBid }: { v: CBView; room: RoomView; drop: Drop | null; dragging: boolean; box: Box; tipBid: number | null }) {
  const ref = useRef<HTMLDivElement>(null), w = Math.min(box.wide ? box.h * 0.175 : box.w * 0.185, 92), base = Math.max(0, v.me), name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i]));
  const spot = [{ x: 0, y: box.wide ? 0.27 : 0.45 }, { x: -0.92, y: 0 }, { x: 0, y: box.wide ? -0.28 : -0.45 }, { x: 0.92, y: 0 }], tilt = [2, -5, -2, 6];
  const from = (seat: number) => { const p = place(seat, v.me, 4, box); return { x: ((p.x - 50) / 100) * box.w, y: ((p.y - MID(box.wide)) / 100) * box.h }; };
  const cards = v.trick.map(x => ({ ...x })), late = drop && !v.played.includes(drop.card) && v.phase === 'play';
  if (late) cards.push({ seat: v.me, card: drop.card });
  const to = v.winner >= 0 ? from(v.winner) : null, row = box.wide && box.w > 780;
  if (v.phase === 'roundEnd') return <div className="sheet absolute z-30 w-66 -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[#12131c]/94 px-4 py-3"><h3 className="title mb-1.5 text-center text-lg">{t('roundOver', num(v.round + 1))}</h3>{room.seats.map((_, i) => { const x = v.scores[v.round][i]; return <p key={i} className="flex items-center gap-2 py-0.5"><span className="min-w-0 flex-1 truncate font-medium">{name(i)}</span><span className="w-12 text-center text-sm text-white/60">{num(v.won[i])}/{num(v.bids[i]!)}</span><b className={cx('w-12 text-right font-bold', x < 0 ? 'text-[#ff8d9a]' : 'text-good')}>{signed(x)}</b></p>; })}</div>;
  if (v.phase === 'bid') return v.turn === v.me
    ? <div className={cx('sheet absolute z-30 -translate-x-1/2 rounded-3xl bg-[#12131c]/94 px-3.5 pt-2.5 pb-3.5', row ? 'w-138 -translate-y-[53%]' : box.wide ? 'w-80 -translate-y-[45%]' : 'w-80 max-w-[94vw] -translate-y-[56%]')}><p className="title mb-2 text-center text-lg">{t('yourCall')}</p><div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${row ? 13 : 7}, 1fr)` }}>{Array.from({ length: 13 }, (_, i) => i + 1).map(n => <button key={n} aria-label={t('callN', num(n))} onClick={() => { sfx('chip'); act({ t: 'bid', n }); }} className={cx('tapp grid h-9.5 place-items-center rounded-xl text-lg leading-none font-bold', tipBid === n ? 'bg-gold text-[#2a1c00]' : 'bg-white/14')}>{num(n)}</button>)}</div></div>
    : <Say>{t('xCalling', name(v.turn))}</Say>;
  return (
    <div ref={ref} className="relative">
      {!cards.length && !dragging && v.phase === 'play' && <Say>{v.turn === v.me ? t('yourLead') : t('xLeads', name(v.turn))}</Say>}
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
function Flying({ from, children }: { from: { x: number; y: number; s: number; r: number }; children: ReactNode }) {
  const [f] = useState(from);
  return <div className="thrown" style={{ '--fx': `${f.x}px`, '--fy': `${f.y}px`, '--fs': f.s, '--fr': `${f.r}deg` } as CSSProperties}>{children}</div>;
}
const Say = ({ children }: { children: ReactNode }) => <p className="fade title absolute w-56 -translate-x-1/2 -translate-y-1/2 text-center text-lg text-balance text-white/85">{children}</p>;

/** Your hand. Hold a card, drag it to the middle and let go. A second tap on a raised card can also play it. */
function Hand({ v, box, hb, hidden, tip, teaching, onPlay, onDrag, onLook }: { v: CBView; box: Box; hb: ReturnType<typeof handBox>; hidden: Card | null; tip: Card | null; teaching: boolean; onPlay: (c: Card, x: number, y: number) => void; onDrag: (on: boolean) => void; onLook: (c: Card | null) => void }) {
  const tapPlay = useStore(s => s.prefs.tapPlay), [up, setUp] = useState<Card | null>(null), [held, setHeld] = useState<Card | null>(null), [bad, setBad] = useState<Card | null>(null), [fresh, setFresh] = useState(true);
  const grab = useRef<{ x: number; y: number; far: boolean; moved: boolean } | null>(null);
  useEffect(() => { if (v.phase === 'bid') sfx('fan', 0.5, 1.2); const i = setTimeout(() => setFresh(false), 900); return () => clearTimeout(i); }, []);
  const mine = v.turn === v.me && v.phase === 'play' && hidden === null, ok = mine ? cbLegal(v.hand, v.trick, v.opts.mustBeat) : v.hand;
  const hand = useMemo(() => sortHand(v.hand), [v.hand]).filter(c => c !== hidden || v.played.includes(c));
  const raise = (c: Card | null) => { setUp(c); onLook(c); };
  useEffect(() => { if (!mine) setUp(null); }, [mine]);
  const w = hb.card, step = hand.length > 1 ? Math.min(w * 0.62, (hb.span - w) / (hand.length - 1)) : 0, mid = (hand.length - 1) / 2;
  const refuse = (c: Card) => { setBad(c); setTimeout(() => setBad(null), 320); sfx('bad', 0.4); if (teaching) onLook(c); else toast(t('notNow'), { bad: true }); };
  const end = (e: PointerEvent<HTMLButtonElement>, c: Card, cancel = false) => {
    const g = grab.current, el = e.currentTarget; grab.current = null; if (!g) return;
    setHeld(null); onDrag(false);
    const r = el.getBoundingClientRect(); el.style.transform = '';
    if (cancel) return;
    if (g.moved ? g.far : tapPlay && up === c) { if (!ok.includes(c)) return refuse(c); setUp(null); buzz(); onPlay(c, r.left + r.width / 2, r.top + r.height / 2); }
    else if (!g.moved) { if (ok.includes(c)) { sfx('lift', 0.5); raise(up === c ? null : c); } else refuse(c); }
  };
  return (
    <div className={cx('bottom absolute bottom-0 z-20 w-max -translate-x-1/2', box.wide ? '[--pb:4px]' : '[--pb:22px]')} style={{ left: `${hb.mid}%` }}>
      <div className={cx('hand flex justify-center', fresh && 'fresh')}>
        {hand.map((c, i) => (
          <button key={c} aria-label={pick(cardName(c))} data-legal={mine && ok.includes(c) ? '' : undefined}
            className={cx(!ok.includes(c) && 'no', (up === c || (tip === c && up === null)) && 'up', tip === c && 'tip', held === c && 'drag', bad === c && 'shake')}
            style={{ marginLeft: i ? step - w : 0, animationDelay: `${i * 34}ms`, '--rot': `${(i - mid) * (box.wide ? 1 : 1.3)}deg`, '--y': `${(i - mid) ** 2 * (box.wide ? 0.24 : 0.4)}px` } as CSSProperties}
            onKeyDown={e => { if (e.key === 'Enter' && mine) { const r = e.currentTarget.getBoundingClientRect(); ok.includes(c) ? onPlay(c, r.left + w / 2, r.top) : refuse(c); } }}
            onPointerDown={e => { if (!mine || e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, far: false, moved: false }; }}
            onPointerMove={e => {
              const g = grab.current; if (!g) return;
              const dx = e.clientX - g.x, dy = e.clientY - g.y;
              if (!g.moved && Math.hypot(dx, dy) < 9) return;
              if (!g.moved) { g.moved = true; sfx('lift', 0.5); setHeld(c); onDrag(true); }
              g.far = dy < -Math.max(46, box.h * 0.13);
              e.currentTarget.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-10, Math.min(10, dx * 0.03))}deg) scale(1.08)`;
            }}
            onPointerUp={e => end(e, c)} onPointerCancel={e => end(e, c, true)}><PlayingCard c={c} w={w} /></button>))}
      </div>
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
