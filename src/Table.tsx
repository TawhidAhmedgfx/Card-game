import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowLeft, Bot, Copy, Eye, GraduationCap, LogOut, Menu, Mic, MicOff, Phone, PhoneOff, Plus, Smile, UserPlus, Video, VideoOff, X } from 'lucide-react';
import { bn, cardBn, secureRng, sortHand, type Card } from '../shared/cards';
import { cbLegal, cbTotals, type CBView } from '../shared/callbridge';
import { tpActive, tpName, tpOptions, type TPView } from '../shared/teenpatti';
import { GAMES, TURN_MS, actor, scoresOf, tutorHint, type GameAction } from '../shared/table';
import { REACTIONS, type RoomView, type VoiceMember } from '../shared/protocol';
import { act, again, get, leaveTable, react, say, set, setTutor, toast, tutorOn, useStore } from './store';
import { buzz, speak } from './native';
import { voice } from './rtc';
import { Avatar, Btn, Chip, IconBtn, PlayingCard, Sheet, Switch, cx } from './ui';
import { Rules } from './rules';

interface Box { w: number; h: number; wide: boolean }
function useBox() {
  const ref = useRef<HTMLDivElement>(null), [box, setBox] = useState<Box>({ w: 800, h: 360, wide: true });
  useEffect(() => { const o = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; setBox({ w, h, wide: w > h * 1.1 }); }); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, box] as const;
}
/** Seat centres in percent. You sit bottom left (or bottom centre on a tall screen); the rest go round the rim. */
function place(i: number, me: number, n: number, wide: boolean) {
  const k = (i - me + n) % n;
  if (k === 0) return wide ? { x: 8.5, y: 80 } : { x: 14, y: 73 };
  if (n === 2) return { x: 50, y: wide ? 13 : 10 };
  // Even steps along the rim itself, so ten players do not crowd at the ends
  const c = wide ? { x: 50, y: 43, rx: n > 6 ? 43.5 : 41, ry: 30, asp: 0.45 } : { x: 50, y: 37, rx: 38, ry: 27, asp: 1.9 };
  const half = n <= 4 ? 90 * ((n - 2) / 2) : n > 6 ? 104 : 96, pts: { x: number; y: number; d: number }[] = [];
  for (let t = -half; t <= half; t += 2) {
    const r = ((270 + t) * Math.PI) / 180, x = c.x + c.rx * Math.cos(r), y = c.y + c.ry * Math.sin(r), q = pts.at(-1);
    pts.push({ x, y, d: q ? q.d + Math.hypot(x - q.x, (y - q.y) * c.asp) : 0 });
  }
  const want = (pts.at(-1)!.d * (k - 1)) / (n - 2);
  return pts.find(q => q.d >= want - 1e-6) ?? pts.at(-1)!;
}
const TABLE = (wide: boolean): CSSProperties => (wide ? { left: '10%', right: '10%', top: '9%', height: '74%' } : { left: '7%', right: '7%', top: '10%', height: '55%' });
const MID = (wide: boolean) => (wide ? 42 : 37);

export function TableScreen({ room }: { room: RoomView }) {
  const s = useStore(x => x), v = room.view, practice = !!s.practice, tutor = useStore(tutorOn), [ref, box] = useBox();
  const [menu, setMenu] = useState(false), [quit, setQuit] = useState(false), [emo, setEmo] = useState(false), [score, setScore] = useState(false);
  const ch = `room:${room.code}`, inVoice = s.voiceCh === ch, members = practice ? [] : s.members;
  const round = 'size-10 bg-black/45 text-white';
  return (
    <div className="room sides fixed inset-0 z-20 text-ink"><div ref={ref} className="relative size-full overflow-hidden">
      <div className="rim absolute" style={TABLE(box.wide)}><div className={cx('felt', s.prefs.cloth)} /></div>
      {v ? <Playing room={room} v={v} members={members} tutor={tutor} box={box} /> : <Lobby room={room} members={members} />}
      <div className="top absolute top-0 left-0 z-30 flex items-center gap-1.5 p-2 [--pt:8px]">
        <IconBtn label="ফিরে যাও" className={round} onClick={() => (practice ? setQuit(true) : set({ tableOpen: false }))}><ArrowLeft size={20} /></IconBtn>
        <button disabled={!v} onClick={() => setScore(true)} className="rounded-lg bg-black/45 px-3 py-1 text-left leading-tight"><b className="block text-sm font-semibold">{GAMES[room.game].name}</b><span className="block text-xs text-gold">{v ? `রাউন্ড ${bn(v.round + 1)}/${bn(room.opts.rounds)}, স্কোর` : practice ? 'প্র্যাকটিস' : `কোড ${bn(room.code)}`}</span></button>
      </div>
      <div className="top absolute top-0 right-0 z-30 flex items-center gap-1.5 p-2 [--pt:8px]">
        {!practice && (inVoice ? <>
          <IconBtn label={s.mic ? 'মাইক বন্ধ করো' : 'মাইক চালু করো'} onClick={() => voice.setMic(!s.mic)} className={cx(round, !s.mic && 'bg-red')}>{s.mic ? <Mic size={19} /> : <MicOff size={19} />}</IconBtn>
          <IconBtn label={s.cam ? 'ক্যামেরা বন্ধ করো' : 'ক্যামেরা চালু করো'} onClick={() => voice.setCam(!s.cam)} className={round}>{s.cam ? <Video size={19} /> : <VideoOff size={19} />}</IconBtn>
          <IconBtn label="ভয়েস ছাড়ো" onClick={() => voice.leave()} className={cx(round, 'bg-red')}><PhoneOff size={17} /></IconBtn>
        </> : <button onClick={() => (s.voiceCh ? toast('আগে চলতি কলটা শেষ করো') : voice.join(ch))} className="flex h-10 items-center gap-1.5 rounded-full bg-[#259957] px-3.5 text-sm font-semibold text-white"><Phone size={16} />ভয়েস{members.length > 0 && ` (${bn(members.length)})`}</button>)}
        {v && <IconBtn label="রিঅ্যাকশন" className={round} onClick={() => setEmo(!emo)}><Smile size={20} /></IconBtn>}
        <IconBtn label="মেনু" className={round} onClick={() => setMenu(true)}><Menu size={20} /></IconBtn>
      </div>
      {emo && <div className="absolute top-14 right-2 z-40 grid grid-cols-4 gap-1 rounded-xl border border-gold/60 bg-[#1c130e] p-2">{REACTIONS.map(e => <button key={e} className="size-11 text-3xl active:scale-90" onClick={() => { react(e); setEmo(false); }}>{e}</button>)}</div>}
      {score && v && <Sheet title="স্কোর" onClose={() => setScore(false)}><Scores room={room} v={v} /></Sheet>}
      {menu && <Sheet title="মেনু" onClose={() => setMenu(false)}>
        <div className="rounded-xl bg-soft px-4"><Switch on={tutor} onChange={setTutor} label="AI টিউটর" note="কোন তাস ফেলতে হবে দেখাবে। খেলার মধ্যে নিজের ছবি চেপে ধরলেও চালু হয়।" /></div>{!practice && <p className="mt-1 text-sm text-mute">চালু থাকলে তোমার ছবির পাশে টুপি চিহ্ন সবাই দেখবে।</p>}
        <h3 className="mt-4 mb-1 font-show text-lg font-bold text-gold">{GAMES[room.game].name} খেলার নিয়ম</h3><Rules game={room.game} />
        <Btn kind="danger" className="mt-4 w-full" onClick={() => { setMenu(false); setQuit(true); }}><LogOut size={19} />টেবিল ছাড়ো</Btn></Sheet>}
      {quit && <Sheet title="টেবিল ছাড়বে?" onClose={() => setQuit(false)}><p className="text-mute">{practice ? 'প্র্যাকটিস এখানেই শেষ হবে।' : v ? 'তোমার জায়গায় বট খেলবে। এই ম্যাচের স্কোর তুমি পাবে না।' : 'পরে আবার বসতে পারবে।'}</p><Btn kind="danger" className="mt-4 w-full" onClick={() => { leaveTable(); setQuit(false); }}>টেবিল ছাড়ো</Btn></Sheet>}
    </div></div>
  );
}

const wonText = (names: string[]) => (names.length === 1 && names[0] === 'তুমি' ? 'তুমি জিতেছ' : `${names.join(' ও ')} জিতেছে`);

function Lobby({ room, members }: { room: RoomView; members: VoiceMember[] }) {
  const { users, me, practice } = useStore(s => s), host = room.host === me || !!practice, g = GAMES[room.game], [ask, setAsk] = useState(false), res = room.lastResult;
  const free = Object.values(users).filter(u => u.id !== me && !room.seats.some(s => s.uid === u.id)).sort((a, b) => +b.online - +a.online);
  const panel = 'min-w-0 flex-1 rounded-xl border border-gold/50 bg-card px-4 py-2.5';
  return (
    <div className="noscroll absolute inset-0 z-10 overflow-y-auto"><div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center gap-3 px-4 pt-14 pb-3">
      <div className="flex flex-wrap gap-3 *:basis-72">
        {res && <div className={panel}><h2 className="font-show text-2xl leading-tight font-bold text-gold">{wonText(res.filter(r => r.score === res[0].score).map(r => (r.uid === me || r.uid === 'me' ? 'তুমি' : r.name)))}!</h2>
          <ol className="mt-1 divide-y divide-line">{res.map((r, i) => <li key={i} className="flex items-center gap-2.5 py-1"><Avatar u={r.uid ? users[r.uid === 'me' ? me : r.uid] : null} name={r.name} size={26} /><span className="flex-1 truncate font-medium">{r.name}</span><b className="font-show text-lg">{r.score > 0 ? '+' : ''}{bn(r.score)}</b></li>)}</ol></div>}
        {!practice && <div className={panel}>
          <button className="flex w-full items-center justify-between text-left" onClick={() => navigator.clipboard?.writeText(room.code).then(() => toast('কোড কপি হয়েছে'), () => {})}><span className="text-mute">টেবিল কোড <b className="ml-2 align-middle font-show text-3xl leading-none font-bold tracking-wide text-gold">{bn(room.code)}</b></span><Copy size={19} className="text-mute" /></button>
          <ul className="mt-1 divide-y divide-line">{room.seats.map((p, i) => <li key={i} className="flex min-h-12 items-center gap-2.5"><Avatar u={p.uid ? users[p.uid] : null} name={p.name} size={34} dot /><span className="min-w-0 flex-1 truncate font-medium">{p.name}{p.uid === room.host && <span className="ml-2 text-sm text-mute">মালিক</span>}</span>{p.uid && members.some(m => m.uid === p.uid) && <Mic size={17} className="text-leaf" />}{host && p.uid !== me && <IconBtn label={`${p.name}-কে সরাও`} onClick={() => say({ t: 'kick', seat: i })}><X size={18} /></IconBtn>}</li>)}</ul></div>}
      </div>
      {!practice && room.game === 'callbridge' && room.seats.length < 4 && host && <p className="text-center text-sm text-mute">৪ জন না হলে বাকি জায়গায় বট বসবে।</p>}
      <div className="flex flex-wrap justify-center gap-3">
        {!practice && room.seats.length < g.max && <Btn kind="line" onClick={() => setAsk(true)}><UserPlus size={19} />বন্ধু ডাকো</Btn>}
        {!practice && host && room.seats.length < g.max && <Btn kind="line" onClick={() => say({ t: 'bot' })}><Bot size={19} />বট বসাও</Btn>}
        {host ? <Btn className="px-8 text-lg" onClick={again}>{res ? 'আবার খেলো' : 'খেলা শুরু করো'}</Btn> : <p className="rounded-lg bg-black/45 px-5 py-3 font-medium">{users[room.host]?.name} শুরু করলেই খেলা শুরু হবে</p>}
      </div>
      {ask && <Sheet title="কাকে ডাকবে?" onClose={() => setAsk(false)}>{free.length ? <ul className="divide-y divide-line">{free.map(u => <InviteRow key={u.id} id={u.id} />)}</ul> : <p className="text-mute">আর কেউ বাকি নেই।</p>}</Sheet>}
    </div></div>
  );
}
function InviteRow({ id }: { id: string }) {
  const u = useStore(s => s.users[id]), [done, setDone] = useState(false);
  return <li className="flex min-h-15 items-center gap-3"><Avatar u={u} size={42} dot /><span className="flex-1 truncate font-medium">{u.name}</span><Btn className="min-h-10 px-4" disabled={done} onClick={() => { if (say({ t: 'invite', uid: id })) setDone(true); }}>{done ? 'ডাকা হয়েছে' : <><Plus size={18} />ডাকো</>}</Btn></li>;
}
function Scores({ room, v }: { room: RoomView; v: CBView | TPView }) {
  const sc = scoresOf(v);
  if (v.kind === 'teenpatti') return <ol className="divide-y divide-line">{room.seats.map((p, i) => ({ p, i })).sort((a, b) => v.chips[b.i] - v.chips[a.i]).map(({ p, i }) => <li key={i} className="flex py-2"><span className="flex-1 font-medium">{p.name}</span><span className="w-24 text-right">{bn(v.chips[i])}</span><b className="w-20 text-right">{sc[i] > 0 ? '+' : ''}{bn(sc[i])}</b></li>)}</ol>;
  return <table className="w-full table-fixed text-center"><thead><tr>{room.seats.map((p, i) => <th key={i} className="truncate px-1 pb-2 font-semibold text-gold">{p.name}</th>)}</tr></thead><tbody>{v.scores.map((r, k) => <tr key={k} className="border-t border-line">{r.map((x, i) => <td key={i} className={cx('py-1.5', x < 0 && 'text-[#ff8d95]')}>{bn(x)}</td>)}</tr>)}<tr className="border-t-2 border-gold font-show text-lg font-bold">{cbTotals(v.scores).map((x, i) => <td key={i} className="py-1.5">{bn(x)}</td>)}</tr></tbody></table>;
}

/** Where a card left your finger, so it lands from there. */
interface Drop { card: Card; x: number; y: number }

function Playing({ room, v, members, tutor, box }: { room: RoomView; v: CBView | TPView; members: VoiceMember[]; tutor: boolean; box: Box }) {
  const { prefs } = useStore(s => s), who = actor(v), mine = who === v.me, { wide } = box;
  const [drop, setDrop] = useState<Drop | null>(null), [dragging, setDragging] = useState(false);
  const key = v.kind === 'callbridge' ? `${v.round}${v.phase}${v.played.length}${mine}` : `${v.round}${v.phase}${v.turn}${v.pot}${v.seen[v.me]}`;
  const hint = useMemo(() => (tutor && mine ? tutorHint(v, secureRng) : null), [tutor, key]);
  useEffect(() => { if (hint && prefs.speak) void speak(`${hint.title}। ${hint.why}`); }, [hint]);
  useEffect(() => { if (mine) buzz(); }, [mine]);
  // If the server never confirms the card (lost connection), it goes back to the hand
  useEffect(() => { if (!drop) return; const t = setTimeout(() => setDrop(null), 3500); return () => clearTimeout(t); }, [drop]);
  useEffect(() => { if (v.kind === 'callbridge' && drop && (v.phase !== 'play' || v.played.includes(drop.card))) setDrop(null); }, [v, drop]);
  return (
    <>
      {room.seats.map((_, i) => <Seat key={i} room={room} v={v} i={i} members={members} tutor={tutor} box={box} clockKey={key} />)}
      <div className="absolute left-1/2 z-10" style={{ top: `${MID(wide)}%` }}>
        {dragging && <div className="absolute size-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-dashed border-gold bg-gold/15" />}
        {v.kind === 'callbridge' ? <Trick v={v} room={room} drop={drop} dragging={dragging} box={box} tipBid={hint?.action.t === 'bid' ? hint.action.n : null} /> : <Pot v={v} room={room} />}
      </div>
      {hint && <div className={cx('absolute z-30 rounded-lg border border-gold bg-[#1c130e]/95 px-3 py-1.5', wide ? 'right-2 bottom-2 w-[18.5%] min-w-36' : 'inset-x-3 bottom-[34%]')}><b className="flex items-center gap-1.5 leading-snug font-semibold text-gold"><GraduationCap size={17} className="shrink-0" />{hint.title}</b><p className="text-[13px] leading-snug">{hint.why}</p></div>}
      {v.kind === 'callbridge'
        ? <Hand key={v.round} v={v} box={box} hidden={drop?.card ?? null} tip={hint?.action.t === 'play' ? hint.action.card : null} onDrag={setDragging} onPlay={(card, x, y) => { flushSync(() => setDrop({ card, x, y })); act({ t: 'play', card }); }} />
        : <TeenPattiHand v={v} box={box} tip={hint?.action} />}
    </>
  );
}

function Seat({ room, v, i, members, tutor, box, clockKey }: { room: RoomView; v: CBView | TPView; i: number; members: VoiceMember[]; tutor: boolean; box: Box; clockKey: string }) {
  const { users, me, practice, speaking, reacts } = useStore(s => s), hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const p = room.seats[i], n = room.seats.length, self = i === v.me, { x, y } = place(i, v.me, n, box.wide), turn = actor(v) === i;
  const u = self ? users[me] ?? null : p.uid ? users[p.uid] ?? null : null, vm = members.find(m => m.uid === p.uid), size = n > 6 || box.h < 330 ? 40 : 48;
  const many = n > 6, out = v.kind === 'teenpatti' && (!v.sitting[i] || v.folded[i]), right = x > 55, open = v.kind === 'teenpatti' ? v.hands[i] : null;
  const info = v.kind === 'callbridge' ? (v.bids[i] === null ? '…' : `${bn(v.won[i])}/${bn(v.bids[i]!)}`) : bn(v.chips[i]);
  return (
    <div className={cx('absolute flex w-24 -translate-x-1/2 -translate-y-9 flex-col items-center', open && !self ? 'z-25' : 'z-20')} style={{ left: `clamp(46px, ${x}%, calc(100% - 46px))`, top: `max(${y}%, 40px)` }}>
      {/* the cards a rival still holds */}
      {!self && v.kind === 'callbridge' && v.counts[i] > 0 && <div className={cx('absolute top-1 flex', right ? 'right-[82%]' : 'left-[82%]')}>{Array.from({ length: v.counts[i] }, (_, k) => <PlayingCard key={k} c={null} w={20} style={{ marginLeft: k ? -16.5 : 0 }} />)}</div>}
      {!self && v.kind === 'teenpatti' && !out && <div className={cx('absolute z-10 flex', open ? 'top-[calc(100%+2px)]' : 'top-2', open ? '' : right ? (many ? 'right-[64%]' : 'right-[74%]') : many ? 'left-[64%]' : 'left-[74%]')}>{(open ?? [null, null, null]).map((c: Card | null, k: number) => <PlayingCard key={k} c={c} w={open ? 34 : many ? 16 : 20} style={{ marginLeft: k ? (open ? -14 : many ? -10 : -12) : 0 }} />)}</div>}
      <button aria-label={self ? 'তুমি' : p.name} key={turn ? clockKey : 'idle'} className={cx('relative z-10 rounded-full p-[3px]', turn ? 'clock' : 'bg-[#e0b458]', out && 'grayscale brightness-50')}
        style={turn ? ({ animationDuration: practice ? '99999s' : `${TURN_MS}ms`, animationDelay: practice ? '0s' : `${Math.min(0, room.due - get().skew - Date.now() - TURN_MS)}ms`, boxShadow: '0 0 14px 3px rgb(255 211 92 / .75)' } as CSSProperties) : undefined}
        onClick={() => !self && u && set({ person: u.id })} onContextMenu={e => e.preventDefault()}
        onPointerDown={() => { if (self) hold.current = setTimeout(() => { setTutor(!tutor); buzz(); toast(tutor ? 'টিউটর বন্ধ' : 'টিউটর চালু'); }, 650); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}>
        {vm?.cam ? <Cam sid={vm.sid} size={size + 14} /> : <Avatar u={u} name={p.name} size={size} className="block!" />}
        {vm && <span className={cx('absolute -bottom-0.5 -left-1 grid size-5 place-items-center rounded-full text-white', vm.mic ? 'bg-[#259957]' : 'bg-red', speaking[vm.sid] && 'ring-3 ring-gold')}>{vm.mic ? <Mic size={11} /> : <MicOff size={11} />}</span>}
        {(self ? tutor : p.tutor) && <span title="টিউটর চালু" className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-gold text-brown"><GraduationCap size={12} /></span>}
      </button>
      <div className={cx(many ? 'min-w-16' : 'min-w-19', 'z-10 -mt-1.5 rounded-md border border-[#e0b458]/70 bg-[#1c130e] px-1.5 text-center leading-tight')}>
        <span className="block max-w-20 truncate text-xs leading-4 font-medium">{self ? 'তুমি' : p.name}{p.away && !self ? ' (নেই)' : ''}</span>
        <b className="flex items-center justify-center gap-1 text-sm leading-4.5 font-semibold text-gold">{v.kind === 'teenpatti' && <Chip size={12} />}{info}</b>
      </div>
      {v.kind === 'teenpatti' && v.last[i] && (self || !open) && <span className="z-10 mt-0.5 max-w-24 truncate rounded bg-[#f4efe0] px-1.5 text-[11px] leading-4 font-semibold text-[#24322a]">{v.last[i]}</span>}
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
  const ref = useRef<HTMLDivElement>(null), w = Math.min(box.wide ? box.h * 0.17 : box.w * 0.19, 88);
  const spot = [{ x: 0, y: box.wide ? 0.26 : 0.45 }, { x: -0.9, y: 0 }, { x: 0, y: box.wide ? -0.28 : -0.45 }, { x: 0.9, y: 0 }], tilt = [2, -5, -2, 6];
  const from = (seat: number) => { const p = place(seat, v.me, 4, box.wide); return { x: ((p.x - 50) / 100) * box.w, y: ((p.y - MID(box.wide)) / 100) * box.h }; };
  const cards = v.trick.map(t => ({ ...t })), late = drop && !v.played.includes(drop.card) && v.phase === 'play';
  if (late) cards.push({ seat: v.me, card: drop.card });
  const to = v.winner >= 0 ? from(v.winner) : null;
  if (v.phase === 'roundEnd') return <div className="absolute z-30 w-64 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-gold bg-card px-4 py-2.5"><h3 className="text-center font-show text-lg font-bold text-gold">রাউন্ড {bn(v.round + 1)} শেষ</h3>{room.seats.map((p, i) => <p key={i} className="flex justify-between"><span className="truncate">{p.name}</span><b className={cx('font-semibold', v.scores[v.round][i] < 0 && 'text-[#ff8d95]')}>{v.scores[v.round][i] > 0 ? '+' : ''}{bn(v.scores[v.round][i])}</b></p>)}</div>;
  if (v.phase === 'bid') return v.turn === v.me
    ? <div className="absolute z-30 w-76 -translate-x-1/2 -translate-y-[58%] rounded-xl border-2 border-gold bg-[#1c130e]/95 px-3 pt-1.5 pb-2.5"><p className="mb-1 text-center font-show text-base leading-tight font-bold">কয় পিট পাবে?</p><div className="grid grid-cols-7 gap-x-1.5 gap-y-2">{Array.from({ length: 13 }, (_, i) => i + 1).map(n => <button key={n} aria-label={`${bn(n)} কল`} onClick={() => act({ t: 'bid', n })} className={cx('key h-8 font-show text-lg leading-none', tipBid === n ? 'gold' : 'plain')}>{bn(n)}</button>)}</div></div>
    : <Say>{room.seats[v.turn].name} কল দিচ্ছে</Say>;
  return (
    <div ref={ref} className="relative">
      {!cards.length && !dragging && v.phase === 'play' && <Say>{v.turn === v.me ? 'তোমার চাল, তাস টেনে এখানে ফেলো' : `${room.seats[v.turn].name} শুরু করবে`}</Say>}
      {cards.map(({ seat, card }) => {
        const k = (seat - v.me + 4) % 4, f = from(seat), o = { x: spot[k].x * w, y: spot[k].y * w * 1.5 * 0.9 }, r = ref.current?.getBoundingClientRect();
        const d = drop?.card === card && r ? { x: drop.x - r.left - o.x, y: drop.y - r.top - o.y, s: 1.4 } : { x: f.x - o.x, y: f.y - o.y, s: 0.4 };
        return <div key={card} className={cx('absolute', to && 'taken')} style={{ width: w, left: o.x - w / 2, top: o.y - w * 0.75, '--tx': `${to ? to.x - o.x : 0}px`, '--ty': `${to ? to.y - o.y : 0}px` } as CSSProperties}>
          <Flying from={d}><PlayingCard c={card} w={w} style={{ transform: `rotate(${tilt[k]}deg)`, ...(seat === v.winner && { filter: 'drop-shadow(0 0 7px #ffd35c) drop-shadow(0 0 3px #ffd35c)' }) }} /></Flying></div>;
      })}
    </div>
  );
}
/** Keeps the starting point it was born with, whatever happens around it. */
function Flying({ from, children }: { from: { x: number; y: number; s: number }; children: React.ReactNode }) {
  const [f] = useState(from);
  return <div className="thrown" style={{ '--fx': `${f.x}px`, '--fy': `${f.y}px`, '--fs': f.s } as CSSProperties}>{children}</div>;
}
const Say = ({ children }: { children: React.ReactNode }) => <p className="absolute w-60 -translate-x-1/2 -translate-y-1/2 text-center font-show text-lg leading-tight font-bold text-white/90">{children}</p>;

/** Your hand. Hold a card, drag it to the middle and let go. A second tap on a raised card also plays it. */
function Hand({ v, box, hidden, tip, onPlay, onDrag }: { v: CBView; box: Box; hidden: Card | null; tip: Card | null; onPlay: (c: Card, x: number, y: number) => void; onDrag: (on: boolean) => void }) {
  const [up, setUp] = useState<Card | null>(null), [held, setHeld] = useState<Card | null>(null), [bad, setBad] = useState<Card | null>(null), [fresh, setFresh] = useState(true);
  const grab = useRef<{ x: number; y: number; far: boolean; moved: boolean } | null>(null);
  useEffect(() => { const t = setTimeout(() => setFresh(false), 1100); return () => clearTimeout(t); }, []);
  const mine = v.turn === v.me && v.phase === 'play' && hidden === null, ok = mine ? cbLegal(v.hand, v.trick, v.opts.mustBeat) : v.hand;
  const hand = useMemo(() => sortHand(v.hand), [v.hand]).filter(c => c !== hidden || v.played.includes(c));
  useEffect(() => { if (!mine) setUp(null); }, [mine]);
  const room = box.wide ? box.w * (box.w < 740 ? 0.56 : 0.62) : box.w - 16, w = box.wide ? Math.min(box.h * 0.25, 124) : Math.min(box.w * 0.21, 110);
  const step = hand.length > 1 ? Math.min(w * 0.62, (room - w) / (hand.length - 1)) : 0, mid = (hand.length - 1) / 2;
  const refuse = (c: Card) => { setBad(c); setTimeout(() => setBad(null), 320); toast('এই তাস এখন দেওয়া যাবে না'); };
  const end = (e: PointerEvent<HTMLButtonElement>, c: Card, cancel = false) => {
    const g = grab.current, el = e.currentTarget; grab.current = null; if (!g) return;
    setHeld(null); onDrag(false);
    const r = el.getBoundingClientRect(); el.style.transform = '';
    if (cancel) return;
    if (g.moved ? g.far : up === c) { if (!ok.includes(c)) return refuse(c); setUp(null); buzz(); onPlay(c, r.left + r.width / 2, r.top + r.height / 2); }
    else if (!g.moved) ok.includes(c) ? setUp(c) : refuse(c);
  };
  return (
    <div className={cx('bottom absolute bottom-0 left-1/2 z-20 w-max -translate-x-1/2', box.wide ? '[--pb:4px]' : '[--pb:26px]')}>
      <div className="hand flex justify-center">
        {hand.map((c, i) => (
          <button key={c} aria-label={cardBn(c)} data-legal={mine && ok.includes(c) ? '' : undefined}
            className={cx(fresh && 'dealt', !ok.includes(c) && 'no', (up === c || tip === c) && 'up', tip === c && 'tip', held === c && 'drag', bad === c && 'shake')}
            style={{ marginLeft: i ? step - w : 0, '--i': i, '--r': `${(i - mid) * (box.wide ? 1 : 1.3)}deg`, '--y': `${(i - mid) ** 2 * (box.wide ? 0.24 : 0.4)}px` } as CSSProperties}
            onKeyDown={e => { if (e.key === 'Enter' && mine) { const r = e.currentTarget.getBoundingClientRect(); ok.includes(c) ? onPlay(c, r.left + w / 2, r.top) : refuse(c); } }}
            onPointerDown={e => { if (!mine || e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, far: false, moved: false }; }}
            onPointerMove={e => {
              const g = grab.current; if (!g) return;
              const dx = e.clientX - g.x, dy = e.clientY - g.y;
              if (!g.moved && Math.hypot(dx, dy) < 9) return;
              if (!g.moved) { g.moved = true; setHeld(c); onDrag(true); }
              g.far = dy < -Math.max(46, box.h * 0.13);
              e.currentTarget.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-10, Math.min(10, dx * 0.03))}deg) scale(1.08)`;
            }}
            onPointerUp={e => end(e, c)} onPointerCancel={e => end(e, c, true)}><PlayingCard c={c} w={w} /></button>))}
      </div>
    </div>
  );
}

function Pot({ v, room }: { v: TPView; room: RoomView }) {
  const r = v.result, names = r && wonText(r.winners.map(i => (i === v.me ? 'তুমি' : room.seats[i].name))), stack = Math.min(7, 1 + Math.floor(v.pot / 80)), tint = ['#d23340', '#1f6fb5', '#259957', '#24322a'];
  return (
    <div className="absolute w-60 -translate-x-1/2 -translate-y-1/2 text-center">
      {r ? <div className="rounded-xl border-2 border-gold bg-[#1c130e]/95 px-3 py-2"><p className="font-show text-xl leading-tight font-bold text-gold">{names}</p><p className="flex items-center justify-center gap-1.5 font-medium"><Chip size={15} />{bn(r.pot)}{r.open && v.hands[r.winners[0]] ? `, ${tpName(v.hands[r.winners[0]]!)}` : ''}</p></div>
        : <><div className="mb-0.5 flex justify-center">{Array.from({ length: stack }, (_, i) => <span key={i} style={{ marginLeft: i ? -9 : 0 }}><Chip size={24} color={tint[i % 4]} /></span>)}</div>
          <p className="mx-auto w-fit rounded-full bg-black/45 px-4 font-show text-2xl leading-8 font-bold text-gold">{bn(v.pot)}</p><p className="mt-0.5 text-sm font-medium text-white/90">{v.phase === 'side' ? `${room.seats[v.side!.from].name} সাইড শো চেয়েছে` : v.turn === v.me ? 'তোমার পালা' : `${room.seats[v.turn].name} ভাবছে`}</p></>}
    </div>
  );
}
function TeenPattiHand({ v, box, tip }: { v: TPView; box: Box; tip?: GameAction }) {
  const o = tpOptions(v, v.me), h = v.hands[v.me], sit = v.sitting[v.me], w = box.wide ? Math.min(box.h * 0.225, 110) : 84;
  const is = (a: GameAction) => JSON.stringify(a) === JSON.stringify(tip);
  const B = ({ a, children, k }: { a: GameAction; children: React.ReactNode; k: string }) => <button onClick={() => { buzz(); act(a); }} className={cx('key min-h-11 min-w-17 flex-1 px-2 text-[15px] leading-[1.15]', k, is(a) && 'ring-3 ring-white')}>{children}</button>;
  return (
    <>
      <div className={cx('absolute left-1/2 z-10 -translate-x-1/2', box.wide ? 'bottom-1.5' : 'bottom-24')}>
        {sit ? <div className={cx('relative flex justify-center', v.folded[v.me] && 'brightness-50')}>{(h ?? [null, null, null]).map((c, i) => <PlayingCard key={`${v.round}${i}${c}`} c={c} w={w} style={{ marginLeft: i ? -w * 0.42 : 0, transform: `rotate(${(i - 1) * 7}deg) translateY(${Math.abs(i - 1) * 4}px)` }} />)}
          {o.see && <button onClick={() => act({ t: 'see' })} className={cx('key plain absolute inset-0 m-auto flex h-10 w-32 items-center justify-center gap-1.5', tip?.t === 'see' && 'ring-3 ring-gold')}><Eye size={18} />তাস দেখো</button>}
          {h && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 rounded bg-[#1c130e] px-2 text-sm leading-5 font-semibold whitespace-nowrap text-gold">{v.folded[v.me] ? 'প্যাক' : tpName(h)}</span>}</div>
          : <p className="w-60 rounded-lg bg-black/50 p-2 text-center text-sm font-medium">তোমার পয়েন্ট শেষ, বাকি খেলা দেখো।</p>}
      </div>
      <div className={cx('bottom absolute z-20 flex gap-2 [--pb:12px]', box.wide ? (tip ? 'right-[21%] bottom-0 w-[23%] min-w-44 flex-wrap' : 'right-2 bottom-0 w-[33%] min-w-56 flex-wrap') : 'inset-x-3 bottom-0')}>
        {o.reply && <><B a={{ t: 'reply', ok: false }} k="plain">না</B><B a={{ t: 'reply', ok: true }} k="gold">সাইড শো হ্যাঁ</B></>}
        {o.fold && <B a={{ t: 'fold' }} k="redk">প্যাক</B>}
        {o.side && <B a={{ t: 'side' }} k="plain">সাইড শো</B>}
        {o.show && <B a={{ t: 'show' }} k="plain">শো {bn(o.cost)}</B>}
        {o.dbl && <B a={{ t: 'bet', dbl: true }} k="green">ডাবল {bn(o.cost * 2)}</B>}
        {o.bet && <B a={{ t: 'bet', dbl: false }} k="gold">{v.seen[v.me] ? 'চাল' : 'ব্লাইন্ড'} {bn(o.cost)}</B>}
        {o.allin && <B a={{ t: 'allin' }} k="gold">সব দাও {bn(v.chips[v.me])}</B>}
        {!o.fold && !o.reply && sit && !v.folded[v.me] && v.phase === 'bet' && <p className="ml-auto self-end text-sm font-medium text-white/80">{bn(tpActive(v).length)} জন খেলছে</p>}
      </div>
    </>
  );
}
