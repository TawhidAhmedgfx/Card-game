import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Armchair, Bot, Eye, GraduationCap, Hand as HandIcon, LogOut, Menu, MessageSquareText, Mic, MicOff, Music2, PhoneOff, Plus, RotateCw, SendHorizontal, QrCode, Share2, Smile, UserMinus, UserPlus, Video, VideoOff, Volume2, X } from 'lucide-react';
import { GAMES, isDeal, scoresOf, type GameView } from '../shared/table';
import { REACTIONS, type RoomView, type VoiceMember } from '../shared/protocol';
import { again, leaveTable, react, say, set, setIdeas, setPrefs, skipDeal, toast, useStore } from './store';
import { num, pick, seatName, signed, t } from './i18n';
import { voice } from './rtc';
import { sfx } from './sound';
import { LanChip, LanSheet } from './Lan';
import { Avatar, Btn, Icon, Sheet, Switch, cx, tableSrc } from './ui';
import { Rules } from './rules';
import { OptsForm } from './Games';
import { CodeSheet, ShareSheet, SwapSheet, WantSheet } from './Share';
import { isPc, rotate } from './native';
import { place, type Box } from './place';
import { Playing, Seat } from './Play';
import { Win } from './Win';

const ROOM = { emerald: '#0f3d31', royal: '#142f66', ruby: '#4a1522', violet: '#2e1a63', carbon: '#262a33' };
function useBox() {
  const ref = useRef<HTMLDivElement>(null), [box, setBox] = useState<Box | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; if (w && h) setBox({ w, h, wide: w > h * 1.1 }); }); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, box] as const;
}
/** The table picture. On a tall screen it is turned, so the rim keeps its true thickness. */
function Felt({ box }: { box: Box }) {
  const art = useStore(s => s.prefs.table), { w, h, wide } = box;
  const len = wide ? Math.min(w * 0.86, (h * 0.86) / 0.478) : Math.min(h * 0.66, (w * 0.84) / 0.478);
  return <img src={tableSrc(art)} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ width: len, left: '50%', top: wide ? '45%' : '40%', transform: `translate(-50%, -50%) ${wide ? '' : 'rotate(90deg)'}` }} />;
}

export function TableScreen({ room }: { room: RoomView }) {
  const s = useStore(x => x), v = room.view, practice = !!s.practice, watching = room.mySeat < 0, [ref, box] = useBox();
  if (box) { box.lift = box.wide && practice && !!v && s.prefs.teach; box.tall = !box.wide && room.game === 'marriage' && !!v; }
  const boss = !practice && (room.host === s.me || !!s.users[s.me]?.admin);
  const [panel, setPanel] = useState<'menu' | 'quit' | 'emo' | 'score' | 'chat' | 'eyes' | 'ask' | 'want' | 'code' | 'swap' | null>(null), [sure, setSure] = useState(-1), ch = `room:${room.id}`, inVoice = s.voiceCh === ch, members = practice ? [] : s.members, close = () => setPanel(null);
  const mayTalk = !watching || room.talk.includes(s.me), round = 'size-10.5 bg-black/45 text-white backdrop-blur-md', chat = panel === 'chat', asked = room.asks.includes(s.me);
  useEffect(() => { if (chat && s.unsaid) set({ unsaid: 0 }); }, [chat, s.unsaid]);
  useEffect(() => { if (watching && s.members.some(m => m.sid === s.sid) && !mayTalk) voice.leave(); }, [mayTalk]);
  const join = () => (s.off.voice ? toast(t('e_off_voice'), { bad: true }) : s.voiceCh ? toast(t('endFirst')) : void voice.join(ch)), cam = () => (s.off.video && !s.cam ? toast(t('e_off_video'), { bad: true }) : void voice.setCam(!s.cam));
  // Somebody who watches would like to play. Without a free seat the host says who makes room.
  const want = boss ? room.wants.find(w => room.watchers.includes(w.uid)) : undefined, asking = watching && room.wants.some(w => w.uid === s.me), full = !!v && !room.hold && room.seats.every(x => x.uid);
  const accept = () => (want!.seat < 0 && full ? setPanel('swap') : say({ t: 'letPlay', uid: want!.uid, ok: true }));
  return (
    <div className="sides fixed inset-0 z-20 text-white" style={{ background: `radial-gradient(75% 90% at 50% 38%, ${ROOM[s.prefs.table]}, #0a0b10 88%)` }}><div ref={ref} className={cx('seats relative size-full overflow-hidden', box && !box.wide && 'up')}>
      {box && <>
        <Felt box={box} />
        {v ? <Playing room={room} v={v} members={members} box={box} onAsk={() => setPanel('ask')} /> : !s.win && <Lobby room={room} members={members} box={box} />}
        <div className="top pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 p-2.5 *:pointer-events-auto [--pt:10px]">
          <div className="flex min-w-0 items-center gap-2">
            <Icon label={t('back')} className={round} onClick={() => (practice ? setPanel('quit') : set({ tableOpen: false }))}><ArrowLeft size={21} /></Icon>
            {!box.wide && inVoice ? v && <button aria-label={t('score')} onClick={() => setPanel('score')} className="h-10.5 rounded-full bg-black/45 px-3.5 font-semibold backdrop-blur-md">{num(v.round + 1)}/{num(room.opts.rounds)}</button> : <button disabled={!v} onClick={() => setPanel('score')} className={cx('h-10.5 min-w-0 rounded-full bg-black/45 text-left backdrop-blur-md', box.wide ? 'px-4' : 'px-3', !v && box.w < 350 && 'hidden')}><b className="block truncate text-[14px] leading-[1.15] font-semibold">{pick(GAMES[room.game].name)}</b><span className="block truncate text-xs leading-[1.15] text-white/65">{v ? `${t('roundOf', num(v.round + 1), num(room.opts.rounds))}${box.wide ? `, ${t('score')}` : ''}` : practice ? t('practice') : room.code === room.id ? t('waiting') : box.wide ? `${t('code')} ${num(room.code)}` : `# ${num(room.code)}`}</span></button>}
            {room.watchers.length > 0 && <button aria-label={t('watchers')} onClick={() => setPanel('eyes')} className={cx('flex h-10.5 items-center gap-1.5 rounded-full bg-black/45 px-3.5 text-sm font-semibold backdrop-blur-md', !box.wide && 'absolute top-[calc(100%-2px)] left-2.5')}><Eye size={18} />{num(room.watchers.length)}</button>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {s.lan && <LanChip bare />}{!practice && !s.lan && mayTalk && (inVoice ? <>
              <Icon label={t(s.mic ? 'micOff' : 'micOn')} onClick={() => voice.setMic(!s.mic)} className={s.mic ? cx(round, 'bg-good/85') : 'size-10.5 bg-bad text-white'}>{s.mic ? <Mic size={19} /> : <MicOff size={19} />}</Icon>
              {box.wide && <Icon label={t(s.cam ? 'camOff' : 'camOn')} onClick={cam} className={cx(round, s.off.video && 'opacity-45')}>{s.cam ? <Video size={20} /> : <VideoOff size={20} />}</Icon>}
              <Icon label={t('leaveVoice')} onClick={() => voice.leave()} className="size-10.5 bg-bad text-white"><PhoneOff size={18} /></Icon>
            </> : <button aria-label={t('voice')} onClick={join} className="tapp flex h-10.5 min-w-10.5 items-center justify-center gap-2 rounded-full bg-good px-3 text-[15px] font-bold text-[#04130c]"><Mic size={18} />{box.wide && t('voice')}{members.length > 0 && ` ${num(members.length)}`}</button>)}
            {watching && !mayTalk && <button aria-label={t(asked ? 'asked' : 'askTalk')} disabled={asked} onClick={() => say({ t: 'askTalk' })} className="tapp flex h-10.5 items-center gap-2 rounded-full bg-good px-3.5 text-[15px] font-bold text-[#04130c] disabled:opacity-60"><HandIcon size={18} />{box.wide && t(asked ? 'asked' : 'askTalk')}</button>}
            {!practice && <Icon label={t('tableChat')} className={cx(round, 'relative')} onClick={() => setPanel(chat ? null : 'chat')}><MessageSquareText size={20} />{s.unsaid > 0 && !chat && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-xs font-bold">{num(s.unsaid)}</span>}</Icon>}
            <Icon label={t('react')} className={round} onClick={() => setPanel(panel === 'emo' ? null : 'emo')}><Smile size={21} /></Icon>
            <Icon label={t('menu')} className={round} onClick={() => setPanel('menu')}><Menu size={21} /></Icon>
          </div>
        </div>
        {watching && <div className="bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 p-2.5 [--pb:10px]">{v && <p className="flex min-h-10 items-center gap-2 rounded-full bg-black/45 px-4 text-sm font-semibold"><span className="live size-2 rounded-full bg-bad" />{t('youWatch')}</p>}<Btn className="pointer-events-auto ml-auto min-h-11 px-5" disabled={asking} onClick={() => setPanel('want')}><Armchair size={19} />{t(asking ? 'wantSent' : 'wantPlay')}</Btn></div>}
        {practice && v && isDeal(v) && <button onClick={skipDeal} className="bottom absolute right-0 bottom-0 z-40 m-3 h-10 rounded-full bg-white/18 px-5 font-semibold backdrop-blur-md">{t('skip')}</button>}
        <Crowd room={room} box={box} />
        {want && <div key={want.uid} role="alertdialog" aria-label={t('xWants', s.users[want.uid]?.name ?? '')} className="sheet absolute inset-x-0 top-16 z-41 mx-auto w-fit max-w-[92%] rounded-3xl bg-s1 p-3 text-ink shadow-2xl"><div className="flex items-center gap-3"><Avatar u={s.users[want.uid]} size={40} /><span className="min-w-0 flex-1 leading-tight font-semibold">{want.seat >= 0 && room.seats[want.seat] ? t('xWantsFor', s.users[want.uid]?.name ?? '', seatName(room.seats[want.seat])) : t('xWants', s.users[want.uid]?.name ?? '')}</span></div><div className="mt-2.5 flex gap-2.5"><Btn kind="soft" className="min-h-10 flex-1" onClick={() => say({ t: 'letPlay', uid: want.uid, ok: false })}>{t('no')}</Btn><Btn className="min-h-10 min-w-32 flex-1" onClick={accept}><UserPlus size={18} />{t('letIn')}</Btn></div></div>}
        {!watching && !practice && !want && room.asks.slice(0, 1).map(u => <div key={u} className="sheet absolute inset-x-0 top-16 z-40 mx-auto flex w-fit max-w-[92%] items-center gap-3 rounded-2xl bg-s1 py-2.5 pr-2.5 pl-3.5 text-ink shadow-2xl"><Avatar u={s.users[u]} size={36} /><span className="leading-tight font-medium">{t('xWantsTalk', s.users[u]?.name ?? '')}</span><Btn kind="soft" className="min-h-10 px-4" onClick={() => say({ t: 'allowTalk', uid: u, ok: false })}>{t('no')}</Btn><Btn className="min-h-10 px-4" onClick={() => say({ t: 'allowTalk', uid: u, ok: true })}>{t('allow')}</Btn></div>)}
        {panel === 'emo' && <><button aria-label={t('close')} className="absolute inset-0 z-30" onClick={close} /><div className="sheet absolute top-16 right-2.5 z-40 grid grid-cols-6 gap-0.5 rounded-3xl bg-black/75 p-2 backdrop-blur-xl max-sm:grid-cols-4">{REACTIONS.map(e => <button key={e} className="tapp size-12 text-[28px]" onClick={() => { react(e); close(); }}>{e}</button>)}</div></>}
        {chat && <TableChat room={room} box={box} onClose={close} />}
        {room.hold && v && <Hold room={room} box={box} onAsk={() => setPanel('ask')} />}
        <Win box={box} />
      </>}
      {panel === 'score' && v && <Sheet title={t('score')} onClose={close}><Scores room={room} v={v} /></Sheet>}
      {panel === 'eyes' && <Sheet title={t('watchers')} onClose={close}><ul className="divide-y divide-line">{room.watchers.map(u => <li key={u} className="flex min-h-15 items-center gap-3"><Avatar u={s.users[u]} size={42} /><span className="flex-1 truncate font-medium">{s.users[u]?.name}</span>{!watching && (room.talk.includes(u) ? <Btn kind="soft" className="min-h-10 px-4" onClick={() => say({ t: 'allowTalk', uid: u, ok: false })}><MicOff size={17} />{t('stopTalk')}</Btn> : room.asks.includes(u) && <Btn className="min-h-10 px-4" onClick={() => say({ t: 'allowTalk', uid: u, ok: true })}><Mic size={17} />{t('allow')}</Btn>)}</li>)}</ul></Sheet>}
      {panel === 'menu' && <Sheet title={t('menu')} onClose={close}>
        <div className="r divide-y divide-line bg-s2 px-4">
          {practice ? <Switch on={s.prefs.teach} onChange={teach => setPrefs({ teach })} label={t('tutorTrain')} note={t('tutorTrainNote')} icon={<GraduationCap size={21} className="text-acc" />} /> : !watching && <Switch on={s.prefs.ideas} onChange={setIdeas} label={t('tutorReal')} note={t('tutorRealNote')} icon={<GraduationCap size={21} className="text-acc" />} />}
          {!isPc && <button onClick={() => { close(); void rotate(); }} className="flex min-h-14 w-full items-center gap-3.5 text-left font-medium"><RotateCw size={21} className="text-acc" />{t('turnPhone')}</button>}
          {!practice && !watching && <button onClick={() => setPanel('ask')} className="flex min-h-14 w-full items-center gap-3.5 text-left font-medium">{s.lan ? <QrCode size={21} className="text-acc" /> : <Share2 size={21} className="text-acc" />}<span className="flex-1">{t(s.lan ? 'lan_share' : 'shareCode')}</span><b className="title text-lg tracking-wider">{num(room.code)}</b></button>}
          {inVoice && !box?.wide && <Switch on={s.cam} onChange={cam} label={t('camOn')} icon={<Video size={21} className="text-acc" />} />}
          <Switch on={s.prefs.sfx} onChange={x => setPrefs({ sfx: x })} label={t('sfx')} icon={<Volume2 size={21} className="text-acc" />} /><Switch on={s.prefs.music} onChange={x => setPrefs({ music: x })} label={t('music')} icon={<Music2 size={21} className="text-acc" />} />
        </div>
        {!practice && v && <><h3 className="title mt-5 mb-3 text-lg">{t('playersT')}</h3><ul className="r divide-y divide-line bg-s2 px-4">{room.seats.map((p, i) => <li key={i} className="flex min-h-14 items-center gap-3"><Avatar u={p.uid ? s.users[p.uid] : null} name={seatName(p)} bot={!p.uid} size={36} /><span className="min-w-0 flex-1 truncate font-medium">{i === room.mySeat ? t('you') : p.uid ? s.users[p.uid]?.name ?? p.name : seatName(p)}</span>{!p.uid ? <Btn kind="soft" className="min-h-10 bg-s1! px-3.5" onClick={() => setPanel('ask')}><UserPlus size={17} />{t('call')}</Btn> : boss && i !== room.mySeat && <Btn kind={sure === i ? 'bad' : 'soft'} className={cx('min-h-10 px-3.5', sure !== i && 'bg-s1! text-bad!')} onClick={() => { if (sure !== i) return setSure(i); say({ t: 'kick', seat: i }); setSure(-1); close(); }}><UserMinus size={17} />{t('removeP')}</Btn>}</li>)}</ul></>}
        {!practice && room.host === s.me && <><h3 className="title mt-5 mb-3 text-lg">{t('tableOpts')}</h3><OptsForm game={room.game} opts={room.opts} live={!!v} onChange={opts => say({ t: 'opts', opts })} /></>}
        <h3 className="title mt-5 mb-3 text-lg">{t('rules')}</h3><Rules game={room.game} />
        <Btn kind="bad" className="mt-5 w-full" onClick={() => setPanel('quit')}><LogOut size={19} />{t('leave')}</Btn></Sheet>}
      {panel === 'quit' && <Sheet title={t('leaveQ')} onClose={close}><p className="text-mute">{t(practice ? 'leavePractice' : v && !watching ? 'leavePlay' : 'leaveLobby')}</p><div className="mt-5 flex gap-3"><Btn kind="soft" className="flex-1" onClick={close}>{t('stay')}</Btn><Btn kind="bad" className="flex-1" onClick={() => { close(); leaveTable(); }}>{t('leave')}</Btn></div></Sheet>}
      {panel === 'ask' && (s.lan ? <LanSheet onClose={close} /> : <ShareSheet room={room} onClose={close} />)}
      {panel === 'want' && <WantSheet room={room} onClose={close} onCode={() => setPanel('code')} />}{panel === 'code' && <CodeSheet onClose={close} />}
      {panel === 'swap' && want && <SwapSheet room={room} uid={want.uid} onClose={close} />}
    </div></div>
  );
}

/** Somebody left for good. The match stands still until a new player sits down or the bot takes the cards. */
function Hold({ room, box, onAsk }: { room: RoomView; box: Box; onAsk: () => void }) {
  const skew = useStore(s => s.skew), [, tick] = useState(0), left = Math.max(0, Math.ceil((room.due - skew - Date.now()) / 1000));
  useEffect(() => { const i = setInterval(() => tick(x => x + 1), 500); return () => clearInterval(i); }, []);
  return (
    <div role="dialog" aria-label={t('holdTitle', room.hold!.name)} className="sheet absolute left-1/2 z-35 w-80 max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[#12131c]/96 p-4.5 text-center shadow-2xl" style={{ top: box.wide ? '50%' : '42%' }}>
      <h3 className="title text-xl">{t('holdTitle', room.hold!.name)}</h3><p className="mt-1 leading-snug text-white/75">{t('holdNote')}</p><p className="mt-1.5 text-sm font-semibold text-gold">{t('holdWait', num(left))}</p>
      {room.mySeat >= 0 && <div className="mt-3.5 flex gap-2.5"><Btn kind="soft" className="min-h-11 flex-1 bg-white/14! px-3 text-white!" onClick={() => say({ t: 'resume' })}><Bot size={18} />{t('botOn')}</Btn><Btn className="min-h-11 flex-1 px-3" onClick={onAsk}><UserPlus size={18} />{t('callFriends')}</Btn></div>}
    </div>
  );
}
/** What people who only watch say or send. They have no seat, so it floats in at the side. */
function Crowd({ room, box }: { room: RoomView; box: Box }) {
  const { bubbles, reacts, users } = useStore(s => s), out = Object.values(bubbles).filter(b => !room.seats.some(x => x.uid === b.uid)).slice(-3), emo = reacts.filter(r => r.seat < 0);
  return <>
    <div className="pointer-events-none absolute right-2.5 z-23 flex flex-col items-end gap-1.5" style={{ bottom: box.wide ? '29%' : '27%' }}>{out.map(b => <p key={b.id} className="sheet flex w-fit max-w-60 items-center gap-2 rounded-2xl bg-black/65 py-1 pr-3 pl-1 text-sm"><Avatar u={users[b.uid]} size={26} /><span className="line-clamp-2 leading-tight">{b.text}</span></p>)}</div>
    {emo.map((r, i) => <span key={r.k} className="pop pointer-events-none absolute z-30 flex flex-col items-center" style={{ right: 20 + (i % 4) * 50, bottom: '38%' }}><span className="text-5xl">{r.e}</span><span className="rounded-full bg-black/60 px-2 text-xs">{users[r.uid]?.name}</span></span>)}
  </>;
}
function TableChat({ room, box, onClose }: { room: RoomView; box: Box; onClose: () => void }) {
  const { users, me, off } = useStore(s => s), [text, setText] = useState(''), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [room.said.length]);
  return (
    <aside aria-label={t('tableChat')} className={cx('sheet absolute z-40 flex flex-col bg-black/80 backdrop-blur-xl', box.wide ? 'inset-y-0 right-0 w-76 max-w-[45%]' : 'inset-x-0 bottom-0 h-[52%] rounded-t-3xl')}>
      <header className="flex items-center justify-between py-1 pr-1.5 pl-4"><b className="font-semibold">{t('tableChat')}</b><Icon label={t('close')} onClick={onClose}><X size={21} /></Icon></header>
      <div className="noscroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 pb-2">{!room.said.length && <p className="pt-6 text-center text-white/60">{t('noMsgs')}</p>}{room.said.map(m => <div key={m.id} className="flex items-start gap-2.5"><Avatar u={users[m.uid]} size={28} /><p className="min-w-0 leading-snug wrap-anywhere"><b className={cx('font-semibold', m.uid === me ? 'text-gold' : 'text-white/65')}>{m.uid === me ? t('you') : users[m.uid]?.name}</b><br />{m.text}</p></div>)}<div ref={end} /></div>
      {off.chat ? <p className="bottom px-4 pt-2 text-center text-white/70 [--pb:14px]">{t('chatClosed')}</p> : <form className="bottom flex gap-2 p-2.5 [--pb:10px]" onSubmit={e => { e.preventDefault(); const x = text.trim(); if (x && say({ t: 'say', text: x })) setText(''); }}><input aria-label={t('sayHere')} value={text} onChange={e => setText(e.target.value)} maxLength={200} placeholder={t('sayHere')} className="h-11 min-w-0 flex-1 rounded-full bg-white/14 px-4 outline-none placeholder:text-white/50" /><button aria-label={t('send')} disabled={!text.trim()} onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} className="btn main size-11 min-h-0 shrink-0 rounded-full! p-0"><SendHorizontal size={19} /></button></form>}
    </aside>
  );
}

function Lobby({ room, members, box }: { room: RoomView; members: VoiceMember[]; box: Box }) {
  const s = useStore(x => x), practice = !!s.practice, watching = room.mySeat < 0, host = practice || room.host === s.me, g = GAMES[room.game], small = !box.wide && box.h < 640, [ask, setAsk] = useState(false);
  const chairs = practice ? room.seats.length : Math.min(g.max, Math.max(4, room.seats.length + 1)), res = room.result;
  return (
    <>
      {Array.from({ length: chairs }, (_, i) => {
        if (i < room.seats.length) return <Seat key={i} room={room} v={null} i={i} n={chairs} members={members} box={box} onKick={host && !practice && i !== room.mySeat ? () => say({ t: 'kick', seat: i }) : undefined} />;
        const { x, y } = place(i, room.mySeat, chairs, box);
        return <button key={i} disabled={watching} onClick={() => { sfx('tap'); setAsk(true); }} className="tapp absolute z-20 flex -translate-x-1/2 -translate-y-7 flex-col items-center gap-1" style={{ left: `clamp(48px, ${x}%, calc(100% - 48px))`, top: `max(${y}%, var(--top))` }}><span className="grid size-14 place-items-center rounded-full border-2 border-dashed border-white/45 bg-black/35">{watching ? null : <Plus size={24} />}</span>{!watching && !(box.wide && y < 22) && <span className="text-[13px] font-medium text-white/80">{t('callFriends')}</span>}</button>;
      })}
      <div className="absolute left-1/2 z-20 flex w-[min(56%,360px)] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 text-center max-sm:w-[50%]" style={{ top: box.wide ? '49%' : '39%' }}>
        {res ? <div><p className="title text-2xl">{(() => { const w = res.rows.slice(0, res.winners), me = practice ? 'me' : s.me; return w.length === 1 && w[0].uid === me ? t('youWon') : t('xWon', w.map(r => (r.uid === me ? t('you') : r.uid ? s.users[r.uid]?.name ?? r.name : seatName(r))).join(t('and'))); })()}</p><p className="mt-1 text-sm leading-snug text-white/70">{res.rows.map(r => `${r.uid === (practice ? 'me' : s.me) ? t('you') : r.uid ? s.users[r.uid]?.name ?? r.name : seatName(r)} ${signed(r.score)}`).join(', ')}</p></div>
          : !practice && !watching && <button aria-label={t('shareCode')} onClick={() => { sfx('tap'); setAsk(true); }} className="tapp">{!small && <span className="block text-sm text-white/65">{t('code')}</span>}<span data-code className={cx('title block tracking-[.14em]', small ? 'pt-3 text-4xl' : 'text-5xl')}>{num(room.code)}</span></button>}
        <div className={cx('flex items-center gap-2.5', !box.wide && 'flex-col')}>{!practice && !watching && <button onClick={() => { sfx('tap'); setAsk(true); }} className={cx('tapp flex items-center gap-2 rounded-full bg-white font-bold whitespace-nowrap text-[#14151f]', box.wide ? 'min-h-12 px-5' : 'min-h-10 px-4 text-[15px]')}>{s.lan ? <QrCode size={17} /> : <Share2 size={17} />}{t(s.lan ? 'lan_share' : 'shareCode')}</button>}
          {host ? <Btn className="min-h-12 px-9 text-lg" onClick={again}>{t(res ? 'again' : 'start')}</Btn> : <p className="rounded-full bg-black/45 px-5 py-2.5 font-medium">{t('hostStarts', s.users[room.host]?.name ?? '')}</p>}</div>
        {!practice && host && room.seats.length < g.max && <button onClick={() => { sfx('tap'); say({ t: 'bot' }); }} className="tapp flex min-h-10 items-center gap-2 rounded-full bg-black/40 px-4 text-[15px] font-semibold"><Bot size={18} />{t('addBot')}</button>}
        {!practice && !watching && !small && room.seats.length < g.min && <p className="text-[13px] text-white/65">{g.min === 4 ? t('botsFill') : ''}</p>}
      </div>
      {ask && (s.lan ? <LanSheet onClose={() => setAsk(false)} /> : <ShareSheet room={room} onClose={() => setAsk(false)} />)}
    </>
  );
}
function Scores({ room, v }: { room: RoomView; v: GameView }) {
  const sc = scoresOf(v), name = (i: number) => (i === v.me ? t('you') : seatName(room.seats[i]));
  if (v.kind === 'teenpatti') return <ol className="divide-y divide-line">{room.seats.map((_, i) => i).sort((a, b) => v.chips[b] - v.chips[a]).map(i => <li key={i} className="flex py-2.5"><span className="flex-1 font-medium">{name(i)}</span><span className="w-24 text-right text-mute">{num(v.chips[i])}</span><b className="w-20 text-right">{signed(sc[i])}</b></li>)}</ol>;
  return <table className="w-full table-fixed text-center"><thead><tr>{room.seats.map((_, i) => <th key={i} className="truncate px-1 pb-2.5 font-semibold text-mute">{name(i)}</th>)}</tr></thead><tbody>{v.scores.map((r, k) => <tr key={k} className="border-t border-line">{r.map((x, i) => <td key={i} className={cx('py-2', x < 0 && 'text-bad')}>{signed(x)}</td>)}</tr>)}<tr className="title border-t-2 border-acc text-lg">{sc.map((x, i) => <td key={i} className="py-2.5">{signed(x)}</td>)}</tr></tbody></table>;
}
