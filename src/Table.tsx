import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Bot, ChevronDown, Copy, Eye, GraduationCap, LogOut, Menu, Mic, MicOff, Phone, PhoneOff, Plus, Smile, UserPlus, Video, VideoOff, X } from 'lucide-react';
import { bn, cardBn, secureRng, sortHand, type Card } from '../shared/cards';
import { cbLegal, cbTotals, type CBView } from '../shared/callbridge';
import { tpActive, tpName, tpOptions, type TPView } from '../shared/teenpatti';
import { GAMES, TURN_MS, actor, scoresOf, tutorHint, type GameAction } from '../shared/table';
import { REACTIONS, type RoomView, type VoiceMember } from '../shared/protocol';
import { act, again, get, leaveTable, react, say, set, setTutor, toast, tutorOn, useStore } from './store';
import { buzz, speak } from './native';
import { voice } from './rtc';
import { Avatar, Btn, IconBtn, PlayingCard, Sheet, Switch, cx } from './ui';
import { Rules } from './rules';

/** Where each player sits: you at the bottom, the rest around the cloth. */
function place(i: number, me: number, n: number): { x: number; y: number } {
  const k = (((i - me) % n) + n) % n, a = Math.PI / 2 + (k / n) * 2 * Math.PI;
  const rx = 39, ry = n > 6 ? 38 : 37;
  return { x: 50 + rx * Math.cos(a), y: (n > 6 ? 49 : 47) + ry * Math.sin(a) };
}
export function TableScreen({ room }: { room: RoomView }) {
  const s = useStore(x => x), v = room.view, practice = !!s.practice, tutor = useStore(tutorOn);
  const [help, setHelp] = useState(false), [quit, setQuit] = useState(false), [emo, setEmo] = useState(false), [score, setScore] = useState(false);
  const ch = `room:${room.code}`, inVoice = s.voiceCh === ch, members = practice ? [] : s.members;
  return (
    <div className={cx('gamcha fixed inset-0 z-20 flex flex-col text-white', s.prefs.cloth)}>
      <header className="top bg-black/25"><div className="mx-auto flex max-w-4xl items-center gap-0.5 px-1 py-0.5">
        <IconBtn label="ছোট করে রাখো" onClick={() => (practice ? setQuit(true) : set({ tableOpen: false }))}><ChevronDown /></IconBtn>
        <button className="min-w-0 flex-1 text-left leading-tight" onClick={() => v && setScore(true)}><b className="block truncate font-show text-lg font-bold">{GAMES[room.game].name}</b><span className="block truncate text-sm text-white/85">{v ? `রাউন্ড ${bn(v.round + 1)}/${bn(room.opts.rounds)}${inVoice ? '' : ', স্কোর দেখো'}` : practice ? 'প্র্যাকটিস' : `কোড ${bn(room.code)}`}</span></button>
        {!practice && (inVoice ? <>
          <IconBtn label={s.mic ? 'মাইক বন্ধ করো' : 'মাইক চালু করো'} onClick={() => voice.setMic(!s.mic)} className={cx(!s.mic && 'bg-red')}>{s.mic ? <Mic size={21} /> : <MicOff size={21} />}</IconBtn>
          <IconBtn label={s.cam ? 'ক্যামেরা বন্ধ করো' : 'ক্যামেরা চালু করো'} onClick={() => voice.setCam(!s.cam)}>{s.cam ? <Video size={21} /> : <VideoOff size={21} />}</IconBtn>
          <IconBtn label="ভয়েস ছাড়ো" onClick={() => voice.leave()} className="bg-red"><PhoneOff size={19} /></IconBtn>
        </> : <button onClick={() => (s.voiceCh ? toast('আগে চলতি কলটা শেষ করো') : voice.join(ch))} className="flex min-h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-semibold text-[#0b5b3f]"><Phone size={17} />ভয়েস{members.length > 0 && ` (${bn(members.length)})`}</button>)}
        <IconBtn label="রিঅ্যাকশন" onClick={() => setEmo(!emo)}><Smile size={22} /></IconBtn>
        <IconBtn label="মেনু" onClick={() => setHelp(true)}><Menu size={22} /></IconBtn>
      </div></header>
      <div className="par" />
      {emo && <div className="absolute top-24 right-2 z-40 grid grid-cols-4 gap-1 rounded-2xl bg-card p-2 shadow-xl">{REACTIONS.map(e => <button key={e} className="size-12 text-3xl active:scale-90" onClick={() => { react(e); setEmo(false); }}>{e}</button>)}</div>}
      {v ? <Playing room={room} v={v} members={members} tutor={tutor} /> : <Lobby room={room} members={members} />}
      {score && v && <Sheet title="স্কোর" onClose={() => setScore(false)}><Scores room={room} v={v} /></Sheet>}
      {help && <Sheet title={`${GAMES[room.game].name} খেলার নিয়ম`} onClose={() => setHelp(false)}><Rules game={room.game} />
        <div className="mt-4 rounded-xl bg-soft px-4"><Switch on={tutor} onChange={setTutor} label="AI টিউটর" note="কোন তাস ফেলতে হবে দেখাবে। খেলার মধ্যে নিজের ছবি চেপে ধরলেও চালু হয়।" /></div>{!practice && <p className="mt-2 text-sm text-mute">টিউটর চালু থাকলে তোমার নামের পাশে ছোট টুপি চিহ্ন সবাই দেখবে।</p>}
        <Btn kind="line" className="mt-4 w-full" onClick={() => { setHelp(false); setQuit(true); }}><LogOut size={19} />টেবিল ছাড়ো</Btn></Sheet>}
      {quit && <Sheet title="টেবিল ছাড়বে?" onClose={() => setQuit(false)}><p className="text-mute">{practice ? 'প্র্যাকটিস এখানেই শেষ হবে।' : v ? 'তোমার জায়গায় বট খেলবে। এই ম্যাচের স্কোর তুমি পাবে না।' : 'পরে আবার বসতে পারবে।'}</p><Btn kind="danger" className="mt-4 w-full" onClick={() => { leaveTable(); setQuit(false); }}>টেবিল ছাড়ো</Btn></Sheet>}
    </div>
  );
}

function Lobby({ room, members }: { room: RoomView; members: VoiceMember[] }) {
  const { users, me, practice } = useStore(s => s), host = room.host === me || !!practice, g = GAMES[room.game], [ask, setAsk] = useState(false);
  const free = Object.values(users).filter(u => u.id !== me && !room.seats.some(s => s.uid === u.id)).sort((a, b) => +b.online - +a.online);
  return (
    <div className="noscroll flex-1 overflow-y-auto"><div className="mx-auto max-w-md space-y-4 p-4">
      {room.lastResult && <div className="rounded-2xl bg-card p-5 text-ink"><h2 className="font-show text-2xl font-bold">{room.lastResult.filter(r => r.score === room.lastResult![0].score).map(r => r.name).join(' ও ')} জিতেছে!</h2>
        <ol className="mt-2 divide-y divide-line">{room.lastResult.map((r, i) => <li key={i} className="flex items-center gap-3 py-2"><Avatar u={r.uid ? users[r.uid] : null} name={r.name} size={36} /><span className="flex-1 truncate font-medium">{r.name}</span><b className="font-show text-lg">{r.score > 0 ? '+' : ''}{bn(r.score)}</b></li>)}</ol></div>}
      {!practice && <div className="rounded-2xl bg-card p-5 text-ink">
        <button className="flex w-full items-center justify-between text-left" onClick={() => navigator.clipboard?.writeText(room.code).then(() => toast('কোড কপি হয়েছে'), () => {})}><span><span className="text-mute">টেবিল কোড</span><b className="block font-show text-4xl leading-tight font-bold tracking-wide">{bn(room.code)}</b></span><Copy className="text-mute" /></button>
        <ul className="mt-2 divide-y divide-line">{room.seats.map((p, i) => <li key={i} className="flex min-h-14 items-center gap-3"><Avatar u={p.uid ? users[p.uid] : null} name={p.name} size={40} dot /><span className="min-w-0 flex-1 truncate font-medium">{p.name}{p.uid === room.host && <span className="ml-2 text-sm text-mute">টেবিলের মালিক</span>}</span>{p.uid && members.some(m => m.uid === p.uid) && <Mic size={17} className="text-leaf" />}{host && p.uid !== me && <IconBtn label={`${p.name}-কে সরাও`} onClick={() => say({ t: 'kick', seat: i })}><X size={18} /></IconBtn>}</li>)}</ul>
        {room.seats.length < g.max && <div className="mt-3 flex gap-2"><Btn kind="soft" className="flex-1 px-2" onClick={() => setAsk(true)}><UserPlus size={19} />বন্ধু ডাকো</Btn>{host && <Btn kind="soft" className="flex-1 px-2" onClick={() => say({ t: 'bot' })}><Bot size={19} />বট বসাও</Btn>}</div>}
        {room.game === 'callbridge' && room.seats.length < 4 && <p className="mt-3 text-sm text-mute">৪ জন না হলে বাকি জায়গায় বট বসে খেলা শুরু হবে।</p>}</div>}
      {host ? <Btn kind="danger" className="w-full text-lg" onClick={again}>{room.lastResult ? 'আবার খেলো' : 'খেলা শুরু করো'}</Btn> : <p className="rounded-xl bg-black/30 p-3 text-center font-medium">{users[room.host]?.name} শুরু করলেই খেলা শুরু হবে</p>}
      {ask && <Sheet title="কাকে ডাকবে?" onClose={() => setAsk(false)}>{free.length ? <ul className="divide-y divide-line text-ink">{free.map(u => <InviteRow key={u.id} id={u.id} />)}</ul> : <p className="text-mute">আর কেউ বাকি নেই।</p>}</Sheet>}
    </div></div>
  );
}
function InviteRow({ id }: { id: string }) {
  const u = useStore(s => s.users[id]), [done, setDone] = useState(false);
  return <li className="flex min-h-15 items-center gap-3"><Avatar u={u} size={42} dot /><span className="flex-1 truncate font-medium">{u.name}</span><Btn kind="soft" className="min-h-11 px-4" disabled={done} onClick={() => { if (say({ t: 'invite', uid: id })) setDone(true); }}>{done ? 'ডাকা হয়েছে' : <><Plus size={18} />ডাকো</>}</Btn></li>;
}

function Scores({ room, v }: { room: RoomView; v: CBView | TPView }) {
  const sc = scoresOf(v);
  if (v.kind === 'teenpatti') return <ol className="divide-y divide-line text-ink">{room.seats.map((p, i) => ({ p, i })).sort((a, b) => v.chips[b.i] - v.chips[a.i]).map(({ p, i }) => <li key={i} className="flex py-2.5"><span className="flex-1 font-medium">{p.name}</span><span className="w-24 text-right">{bn(v.chips[i])}</span><b className="w-20 text-right">{sc[i] > 0 ? '+' : ''}{bn(sc[i])}</b></li>)}</ol>;
  return <table className="w-full table-fixed text-center text-ink"><thead><tr>{room.seats.map((p, i) => <th key={i} className="truncate px-1 pb-2 font-semibold">{p.name}</th>)}</tr></thead><tbody>{v.scores.map((r, k) => <tr key={k} className="border-t border-line">{r.map((x, i) => <td key={i} className={cx('py-2', x < 0 && 'text-red')}>{bn(x)}</td>)}</tr>)}<tr className="border-t-2 border-ink font-show text-lg font-bold">{cbTotals(v.scores).map((x, i) => <td key={i} className="py-2">{bn(x)}</td>)}</tr></tbody></table>;
}

function Playing({ room, v, members, tutor }: { room: RoomView; v: CBView | TPView; members: VoiceMember[]; tutor: boolean }) {
  const { prefs, reacts, users, me, practice, speaking } = useStore(s => s), n = room.seats.length, who = actor(v), mine = who === v.me;
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const key = v.kind === 'callbridge' ? `${v.round}${v.phase}${v.played.length}${mine}` : `${v.round}${v.phase}${v.turn}${v.pot}${v.seen[v.me]}`;
  const hint = useMemo(() => (tutor && mine ? tutorHint(v, secureRng) : null), [tutor, key]);
  useEffect(() => { if (hint && prefs.speak) void speak(`${hint.title}। ${hint.why}`); }, [hint]);
  useEffect(() => { if (mine) buzz(); }, [mine]);
  const small = n > 6;
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        {room.seats.map((p, i) => {
          const { x, y } = place(i, v.me, n), self = i === v.me, u = self ? users[me] ?? null : p.uid ? users[p.uid] ?? null : null, vm = members.find(m => m.uid === p.uid), turn = who === i, size = small ? 44 : 54;
          const out = v.kind === 'teenpatti' && (!v.sitting[i] || v.folded[i]), vid = vm?.cam ? vm : null;
          return (
            <div key={i} className="absolute z-10 flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${x}%`, top: `max(${y}%, ${small ? 44 : 54}px)` }}>
              <button aria-label={self ? 'তুমি' : p.name} className={cx('relative rounded-full p-1', turn ? 'clock' : 'bg-black/20', out && 'opacity-50')} style={turn ? ({ animationDuration: practice ? '99999s' : `${TURN_MS}ms`, animationDelay: practice ? '0s' : `${Math.min(0, room.due - get().skew - Date.now() - TURN_MS)}ms` } as CSSProperties) : undefined} key={turn ? key : 'idle'}
                onClick={() => !self && u && set({ person: u.id })} onContextMenu={e => e.preventDefault()}
                onPointerDown={() => { if (self) hold.current = setTimeout(() => { setTutor(!tutor); buzz(); toast(tutor ? 'টিউটর বন্ধ' : 'টিউটর চালু'); }, 650); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}>
                {vid ? <Cam sid={vid.sid} size={size + 14} /> : <Avatar u={u} name={p.name} size={size} />}
                {vm && <span className={cx('absolute -bottom-0.5 -left-0.5 grid size-5.5 place-items-center rounded-full text-white', vm.mic ? 'bg-[#0b7a53]' : 'bg-red', speaking[vm.sid] && 'ring-3 ring-gold')}>{vm.mic ? <Mic size={12} /> : <MicOff size={12} />}</span>}
                {(self ? tutor : p.tutor) && <span title="টিউটর চালু" className="absolute -top-0.5 -right-0.5 grid size-5.5 place-items-center rounded-full bg-gold text-[#3a2a00]"><GraduationCap size={13} /></span>}
                {!p.uid && <span className="absolute -right-0.5 -bottom-0.5 grid size-5.5 place-items-center rounded-full bg-[#33463f]"><Bot size={13} /></span>}
              </button>
              <span className="mt-0.5 max-w-24 truncate rounded-md bg-black/45 px-1.5 text-sm leading-5 font-medium">{self ? 'তুমি' : p.name}{p.away && !self ? ' (নেই)' : ''}</span>
              <SeatNote v={v} i={i} />
              {v.kind === 'teenpatti' && !self && v.sitting[i] && !v.folded[i] && <div className={cx('flex', v.hands[i] ? 'mt-0.5' : cx('absolute top-1', x > 60 ? '-left-1' : '-right-1'))}>{(v.hands[i] ?? [null, null, null]).map((c: Card | null, k: number) => <PlayingCard key={k} c={c} w={v.hands[i] ? 30 : 15} style={{ marginLeft: k ? (v.hands[i] ? -9 : -9) : 0 }} />)}</div>}
              {reacts.filter(r => r.seat === i).map(r => <span key={r.k} className="pop pointer-events-none absolute -top-8 z-30 text-5xl">{r.e}</span>)}
            </div>
          );
        })}
        {v.kind === 'callbridge' ? <Trick v={v} room={room} /> : <Pot v={v} room={room} />}
      </div>
      {hint && <div className="mx-3 mb-2 flex items-start gap-3 rounded-xl bg-gold px-4 py-2.5 text-[#2e2100]"><GraduationCap className="mt-0.5 shrink-0" size={22} /><p className="flex-1 leading-snug"><b className="font-semibold">{hint.title}</b><span className="block text-sm">{hint.why}</span></p></div>}
      {v.kind === 'callbridge' ? <CallBridgeHand v={v} tip={hint?.action} /> : <TeenPattiHand v={v} tip={hint?.action} room={room} />}
    </div>
  );
}
export function Cam({ sid, size, className }: { sid: string; size?: number; className?: string }) {
  const n = useStore(s => s.streams), me = useStore(s => s.sid), cam = useStore(s => s.cam), ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const st = sid === me ? voice.local : voice.peers.get(sid)?.stream; if (ref.current && st && ref.current.srcObject !== st) { ref.current.srcObject = st; void ref.current.play().catch(() => {}); } }, [n, sid, me, cam]);
  return <video ref={ref} muted playsInline autoPlay className={cx('bg-black object-cover', !!size && 'rounded-full', sid === me && '-scale-x-100', className)} style={size ? { width: size, height: size } : undefined} />;
}
function SeatNote({ v, i }: { v: CBView | TPView; i: number }) {
  if (v.kind === 'callbridge') return <b className="text-sm leading-5 font-semibold drop-shadow">{v.bids[i] === null ? (v.turn === i ? 'কল ভাবছে' : '') : v.phase === 'bid' ? `কল ${bn(v.bids[i]!)}` : `${bn(v.won[i])}/${bn(v.bids[i]!)} পিট`}</b>;
  return <><b className="text-sm leading-4.5 font-semibold drop-shadow">{bn(v.chips[i])}</b>{v.last[i] && <span className="max-w-24 truncate rounded bg-white px-1.5 text-xs leading-4.5 font-semibold text-[#14332b]">{v.last[i]}</span>}</>;
}
function Trick({ v, room }: { v: CBView; room: RoomView }) {
  const off = (seat: number) => { const p = place(seat, v.me, 4); return { x: (p.x - 50) * 1.35, y: (p.y - 47) * 1.5 }; };
  const w = v.winner >= 0 ? off(v.winner) : null;
  return (
    <div className={cx('absolute top-[47%] left-1/2', v.phase === 'roundEnd' && 'z-20')}>
      {v.phase === 'roundEnd' ? <div className="w-64 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-4 text-ink shadow-xl"><h3 className="mb-1 text-center font-show text-xl font-bold">রাউন্ড {bn(v.round + 1)} শেষ</h3>{room.seats.map((p, i) => <p key={i} className="flex justify-between py-0.5"><span className="truncate">{p.name}</span><b className={cx('font-semibold', v.scores[v.round][i] < 0 && 'text-red')}>{v.scores[v.round][i] > 0 ? '+' : ''}{bn(v.scores[v.round][i])}</b></p>)}</div>
        : v.trick.map(({ seat, card }) => { const o = off(seat); return <div key={card} className={cx('absolute', w && 'taken')} style={{ '--tx': `${w ? w.x * 3 : 0}px`, '--ty': `${w ? w.y * 3 : 0}px`, zIndex: v.trick.findIndex(t => t.card === card), left: o.x - 30, top: o.y - 42 } as CSSProperties}><PlayingCard c={card} w={60} className={cx('thrown', seat === v.winner && 'ring-3 ring-gold')} style={{ '--fx': `${o.x * 2.4}px`, '--fy': `${o.y * 2.4}px` } as CSSProperties} /></div>; })}
      {v.phase === 'bid' && <p className="w-48 -translate-x-1/2 -translate-y-1/2 text-center font-show text-xl font-bold drop-shadow">{v.turn === v.me ? 'কয় পিট পাবে?' : `${room.seats[v.turn].name} কল দিচ্ছে`}</p>}
      {v.phase === 'play' && !v.trick.length && <p className="w-48 -translate-x-1/2 -translate-y-1/2 text-center font-show text-xl font-bold drop-shadow">{v.turn === v.me ? 'তোমার চাল, একটা তাস দাও' : `${room.seats[v.turn].name} শুরু করবে`}</p>}
    </div>
  );
}
function CallBridgeHand({ v, tip }: { v: CBView; tip?: GameAction }) {
  const [up, setUp] = useState<Card | null>(null), box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(360);
  useEffect(() => { const o = new ResizeObserver(e => setWide(e[0].contentRect.width)); if (box.current) o.observe(box.current); return () => o.disconnect(); }, []);
  const hand = useMemo(() => sortHand(v.hand), [v.hand]), mine = v.turn === v.me && v.phase === 'play', ok = mine ? cbLegal(v.hand, v.trick, v.opts.mustBeat) : hand;
  useEffect(() => { if (!mine) setUp(null); }, [mine]);
  const w = wide > 560 ? 84 : Math.min(76, wide * 0.19), ov = hand.length > 1 ? Math.min(6, (wide - w) / (hand.length - 1) - w) : 0, tipCard = tip?.t === 'play' ? tip.card : null, tipBid = tip?.t === 'bid' ? tip.n : null;
  return (
    <div className="bottom px-2 [--pb:14px]">
      {v.phase === 'bid' && v.turn === v.me && <div className="mx-auto mb-3 grid max-w-md grid-cols-7 gap-1.5 px-1">{Array.from({ length: 13 }, (_, i) => i + 1).map(n => <button key={n} aria-label={`${bn(n)} কল`} onClick={() => act({ t: 'bid', n })} className={cx('min-h-11 rounded-lg bg-white font-show text-lg font-bold text-[#14332b] active:scale-95', tipBid === n && 'ring-4 ring-gold')}>{bn(n)}</button>)}</div>}
      {mine && <p className="mb-1 text-center text-sm font-medium text-white/90">{up !== null ? 'আবার চাপলে তাস পড়বে' : 'তাসে চাপো'}</p>}
      <div ref={box} className="hand flex justify-center pt-6">
        {hand.map((c, i) => <button key={c} aria-label={cardBn(c)} disabled={!mine} onClick={() => { if (!ok.includes(c)) { setUp(null); return toast(v.trick.length ? 'এই তাস এখন দেওয়া যাবে না' : ''); } if (up === c) { setUp(null); act({ t: 'play', card: c }); } else setUp(c); }} className="relative rounded-lg" style={{ marginLeft: i ? ov : 0 }}><PlayingCard c={c} w={w} className={cx(i < hand.length - 1 && ov < -w * 0.3 && 'tight', !ok.includes(c) && 'no', up === c && 'up', tipCard === c && 'tip up')} /></button>)}
      </div>
    </div>
  );
}
function Pot({ v, room }: { v: TPView; room: RoomView }) {
  const r = v.result, names = r?.winners.map(i => room.seats[i].name).join(' ও ');
  return (
    <div className="absolute top-[47%] left-1/2 w-48 -translate-x-1/2 -translate-y-1/2 text-center drop-shadow">
      {r ? <><p className="font-show text-2xl leading-tight font-bold">{names} জিতেছে</p><p className="font-medium">পট {bn(r.pot)}{r.open && v.hands[r.winners[0]] ? `, ${tpName(v.hands[r.winners[0]]!)}` : ''}</p></>
        : <><p className="font-medium text-white/90">পট</p><p className="font-show text-5xl leading-none font-bold">{bn(v.pot)}</p><p className="mt-1 text-sm font-medium">{v.phase === 'side' ? `${room.seats[v.side!.from].name} সাইড শো চেয়েছে` : v.turn === v.me ? 'তোমার পালা' : `${room.seats[v.turn].name} ভাবছে`}</p></>}
    </div>
  );
}
function TeenPattiHand({ v, tip }: { v: TPView; tip?: GameAction; room: RoomView }) {
  const o = tpOptions(v, v.me), h = v.hands[v.me], sit = v.sitting[v.me];
  const is = (a: GameAction) => JSON.stringify(a) === JSON.stringify(tip);
  const B = ({ a, children, main, red }: { a: GameAction; children: React.ReactNode; main?: boolean; red?: boolean }) => <button onClick={() => { buzz(); act(a); }} className={cx('min-h-13 flex-1 rounded-xl px-2 leading-tight font-semibold active:scale-[.97]', main ? 'bg-gold text-[#2e2100]' : red ? 'bg-red' : 'bg-white text-[#14332b]', is(a) && 'ring-4 ring-gold ring-offset-2 ring-offset-black/40')}>{children}</button>;
  return (
    <div className="bottom mx-auto w-full max-w-lg px-3 [--pb:14px]">
      {sit ? <div className="relative mx-auto flex w-fit justify-center py-2" style={{ opacity: v.folded[v.me] ? 0.55 : 1 }}>{(h ?? [null, null, null]).map((c, i) => <PlayingCard key={`${i}${c}`} c={c} w={78} style={{ marginLeft: i ? -16 : 0, transform: `rotate(${(i - 1) * 6}deg) translateY(${Math.abs(i - 1) * 4}px)` }} />)}
        {o.see && <button onClick={() => act({ t: 'see' })} className={cx('absolute inset-0 m-auto flex h-11 w-36 items-center justify-center gap-1.5 rounded-full bg-white font-semibold text-[#14332b] shadow-lg', tip?.t === 'see' && 'ring-4 ring-gold')}><Eye size={19} />তাস দেখো</button>}</div> : <p className="py-4 text-center font-medium">তোমার পয়েন্ট শেষ, এই ম্যাচের বাকিটা দেখো।</p>}
      {h && sit && <p className="text-center font-show text-lg font-bold drop-shadow">{v.folded[v.me] ? 'প্যাক করেছ' : tpName(h)}</p>}
      <div className="mt-1 flex min-h-13 gap-2">
        {o.reply && <><B a={{ t: 'reply', ok: false }}>না</B><B a={{ t: 'reply', ok: true }} main>সাইড শো হ্যাঁ</B></>}
        {o.fold && <B a={{ t: 'fold' }} red>প্যাক</B>}
        {o.side && <B a={{ t: 'side' }}>সাইড শো</B>}
        {o.show && <B a={{ t: 'show' }}>শো<br /><span className="text-sm">{bn(o.cost)}</span></B>}
        {o.dbl && <B a={{ t: 'bet', dbl: true }}>ডাবল<br /><span className="text-sm">{bn(o.cost * 2)}</span></B>}
        {o.bet && <B a={{ t: 'bet', dbl: false }} main>{v.seen[v.me] ? 'চাল' : 'ব্লাইন্ড'}<br /><span className="text-sm">{bn(o.cost)}</span></B>}
        {o.allin && <B a={{ t: 'allin' }} main>বাকি সব দাও<br /><span className="text-sm">{bn(v.chips[v.me])}</span></B>}
        {!o.fold && !o.reply && sit && !v.folded[v.me] && v.phase === 'bet' && <p className="m-auto font-medium text-white/85">{bn(tpActive(v).length)} জন খেলছে</p>}
      </div>
    </div>
  );
}
