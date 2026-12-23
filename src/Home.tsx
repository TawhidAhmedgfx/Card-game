import { useEffect, useMemo, useState } from 'react';
import { Bot, Camera, Check, CheckCheck, ChevronLeft, ChevronRight, Download, LogOut, MessageCircle, Mic, Phone, PhoneMissed, Send, Spade, Swords, Trophy, User as UserIcon, Users, Video } from 'lucide-react';
import { bn, makeCard } from '../shared/cards';
import { GAMES, type GameId } from '../shared/table';
import { GROUP, dmId, type Msg, type User } from '../shared/protocol';
import { NO_SERVER, SERVER, api, createRoom, endPractice, get, joinRoom, markRead, openChat, openTarget, preview, say, sendText, set, setPrefs, signOut, startCall, startPractice, toast, unread, useStore } from './store';
import { isApp } from './native';
import { Avatar, Btn, COLORS, IconBtn, Pick, PlayingCard, Sheet, Switch, ago, clock, cx } from './ui';
import { Rules } from './rules';

export function useNow(ms = 30_000) { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n + get().skew; }
const people = (users: Record<string, User>, me: string) => Object.values(users).filter(u => u.id !== me).sort((a, b) => +b.online - +a.online || b.lastSeen - a.lastSeen);
const status = (u: User, now: number) => (u.playing ? `${GAMES[u.playing as GameId].name} খেলছে` : u.online ? 'এখন অনলাইনে' : ago(u.lastSeen, now));

export function Home() {
  const tab = useStore(s => s.tab), link = useStore(s => s.link), s = useStore(x => x);
  const n = useMemo(() => Object.keys(s.msgs).reduce((t, c) => t + unread(s, c), 0), [s.msgs, s.reads]);
  const TABS = [['games', 'খেলা', Spade], ['people', 'বন্ধুরা', Users], ['inbox', 'ইনবক্স', MessageCircle], ['me', 'প্রোফাইল', UserIcon]] as const;
  return (
    <div className="felt h-full"><div className="mx-auto flex h-full max-w-xl flex-col">
      <div className="top" />
      {link !== 'on' && <p className="bg-gold px-4 py-1.5 text-center text-sm font-medium text-[#3a2a00]">ইন্টারনেট নেই, আবার যুক্ত হওয়ার চেষ্টা চলছে…</p>}
      <main className="noscroll flex-1 overflow-y-auto">{tab === 'games' ? <Games /> : tab === 'people' ? <People /> : tab === 'inbox' ? <Inbox /> : <Me />}</main>
      <nav className="bottom flex border-t-2 border-[#e0b458] bg-[#1c130e]">
        {TABS.map(([k, l, I]) => (
          <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => set({ tab: k })} className={cx('relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm font-medium', tab === k ? 'text-gold' : 'text-[#c9b9a6]')}>
            <I size={23} strokeWidth={tab === k ? 2.4 : 2} />{l}
            {k === 'inbox' && n > 0 && <span className="absolute top-2 left-1/2 ml-1.5 min-w-5 rounded-full bg-red px-1.5 text-center text-xs leading-5 font-semibold text-white">{bn(n)}</span>}
          </button>))}
      </nav>
    </div></div>
  );
}

// ---------- Games ----------
const FAN: Record<GameId, number[]> = { callbridge: [makeCard(0, 14), makeCard(0, 13), makeCard(1, 12), makeCard(3, 11)], teenpatti: [makeCard(1, 14), makeCard(2, 14), makeCard(3, 14)] };
function Games() {
  const { users, me, rooms, room, practice, stats, demo } = useStore(s => s), now = useNow();
  const [setup, setSetup] = useState<GameId | null>(null), [code, setCode] = useState('');
  const friends = people(users, me), on = friends.filter(u => u.online);
  return (
    <div className="space-y-5 px-4 pt-4 pb-8">
      <header className="flex items-center gap-3"><button aria-label="আমার প্রোফাইল" onClick={() => set({ tab: 'me' })} className="rounded-full bg-[#e0b458] p-[3px]"><Avatar u={users[me]} size={50} className="block!" /></button>
        <div className="min-w-0 flex-1"><h1 className="truncate font-show text-xl leading-tight font-bold">{users[me]?.name}</h1><p className="text-sm text-mute">{bn(on.length)} জন বন্ধু অনলাইনে</p></div>
        <span className="flex items-center gap-1.5 rounded-full bg-black/40 py-1.5 pr-3.5 pl-2 font-show text-lg leading-none font-bold text-gold"><Trophy size={19} />{bn(stats.filter(x => x.uid === me).reduce((t, x) => t + x.won, 0))} জয়</span></header>
      {demo && <p className="rounded-lg bg-black/35 px-3 py-2 text-sm">ডেমো চলছে: বন্ধু, মেসেজ আর স্কোরগুলো নমুনা।</p>}
      <UpdateNotice />
      {friends.length > 0 && <div className="noscroll -mx-4 flex gap-3 overflow-x-auto px-4">{friends.map(u => (
        <button key={u.id} onClick={() => set({ person: u.id })} className="w-15 shrink-0 text-center"><Avatar u={u} size={56} dot className={cx(!u.online && 'opacity-55')} /><span className="block truncate text-sm">{u.name}</span></button>))}</div>}
      {room && !practice && <button onClick={() => set({ tableOpen: true })} className="flex min-h-14 w-full items-center justify-between rounded-lg bg-gold px-4 text-left font-semibold text-brown">{GAMES[room.game].name} টেবিলে ফিরে যাও<ChevronRight /></button>}
      <section className="space-y-3">
        {(Object.keys(GAMES) as GameId[]).map(g => (
          <button key={g} onClick={() => setSetup(g)} className="relative block h-44 w-full overflow-hidden rounded-xl bg-[#2a1c14] text-left active:brightness-90">
            <span className="rim absolute -top-6 -right-6 -left-6 h-40"><span className={cx('felt block', g === 'teenpatti' && 'neel')} /></span>
            <span className="absolute inset-x-0 top-3 flex justify-center">{FAN[g].map((c, i) => <PlayingCard key={c} c={c} w={66} style={{ marginLeft: i ? -26 : 0, transform: `rotate(${(i - (FAN[g].length - 1) / 2) * 11}deg) translateY(${Math.abs(i - (FAN[g].length - 1) / 2) ** 2 * 5}px)` }} />)}</span>
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-[#1c130e] px-4 py-2"><span><b className="block font-show text-xl leading-tight font-bold text-gold">{GAMES[g].name}</b><span className="block text-sm leading-tight text-[#d9cbb8]">{g === 'callbridge' ? '৪ জন' : '২ থেকে ১০ জন'}</span></span><span className="key gold px-6 py-1.5">খেলো</span></span>
          </button>))}
      </section>
      <section>
        <h2 className="font-show text-lg font-bold">খোলা টেবিল</h2>
        {rooms.length === 0 ? <p className="text-mute">এখন কোনো টেবিল নেই। উপরের একটা খেলা বেছে নতুন টেবিল খোলো।</p> : <ul className="divide-y divide-line">{rooms.map(r => (
          <li key={r.code} className="flex items-center gap-3 py-3"><Avatar u={users[r.host]} size={42} /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{users[r.host]?.name}-এর {GAMES[r.game].name}</p><p className="text-sm text-mute">{bn(r.players - r.bots)} জন{r.bots ? `, ${bn(r.bots)} বট` : ''}{r.status === 'playing' ? ', খেলা চলছে' : ''}</p></div>
            {(r.status === 'lobby' && r.players < r.max) || r.bots > 0 || r.code === room?.code ? <Btn kind="soft" className="min-h-11 px-4" onClick={() => joinRoom(r.code)}>বসো</Btn> : <span className="text-sm text-mute">ভরা</span>}</li>))}</ul>}
        <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (code.length === 4) { joinRoom(code); setCode(''); } }}>
          <input aria-label="টেবিল কোড" placeholder="টেবিল কোড" inputMode="numeric" maxLength={4} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-soft px-4 text-lg" /><Btn kind="line" disabled={code.length !== 4}>ঢোকো</Btn></form>
      </section>
      {setup && <Setup game={setup} now={now} onClose={() => setSetup(null)} />}
    </div>
  );
}
function Setup({ game, onClose }: { game: GameId; now: number; onClose: () => void }) {
  const g = GAMES[game], [rounds, setRounds] = useState(g.rounds[1]), [mustBeat, setBeat] = useState(true), [bots, setBots] = useState(4), [rules, setRules] = useState(false);
  if (rules) return <Sheet title={`${g.name} খেলার নিয়ম`} onClose={() => setRules(false)}><Rules game={game} /></Sheet>;
  return (
    <Sheet title={g.name} onClose={onClose}>
      <div className="space-y-4">
        <div><p className="mb-1 font-medium">কয় রাউন্ড</p><Pick value={rounds} onChange={setRounds} options={g.rounds.map(r => [r, bn(r)])} /></div>
        {game === 'callbridge' && <Switch on={mustBeat} onChange={setBeat} label="বড় তাস থাকলে মারতেই হবে" note="বন্ধ করলে শুধু রঙ মেলালেই চলবে" />}
        <Btn className="w-full" onClick={() => { createRoom(game, { rounds, mustBeat }); onClose(); }}><Users size={20} />বন্ধুদের সাথে টেবিল খোলো</Btn>
        {game === 'teenpatti' && <div><p className="mb-1 font-medium">প্র্যাকটিসে কয়টা বট</p><Pick value={bots} onChange={setBots} options={[1, 2, 4, 6, 9].map(b => [b, bn(b)])} /></div>}
        <Btn kind="line" className="w-full" onClick={() => { endPractice(); if (get().room) return toast('আগে চলতি টেবিল ছাড়ো'); startPractice(game, { rounds, mustBeat }, game === 'callbridge' ? 3 : bots); onClose(); }}><Bot size={20} />বটের সাথে প্র্যাকটিস</Btn>
        <button className="min-h-11 w-full font-medium text-leaf" onClick={() => setRules(true)}>খেলার নিয়ম পড়ো</button>
      </div>
    </Sheet>
  );
}
const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
function UpdateNotice() {
  const [v, setV] = useState<string | null>(null);
  const android = isApp || /Android/.test(navigator.userAgent);
  useEffect(() => { if (android && !NO_SERVER) fetch(`${SERVER}/version.json`, { cache: 'no-store' }).then(r => r.json()).then(j => { if (!isApp || newer(j.version, __VERSION__)) setV(j.version); }).catch(() => {}); }, []);
  if (!v) return null;
  return <button onClick={() => window.open(`${SERVER}/tash-adda.apk`, '_system')} className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-soft px-4 text-left"><Download className="shrink-0 text-leaf" /><span><b className="font-semibold">{isApp ? `নতুন ভার্সন ${bn(v)} এসেছে` : 'Android অ্যাপ নামাও'}</b><span className="block text-sm text-mute">{isApp ? 'আপডেট করলে তোমার কিছুই মুছবে না' : 'নোটিফিকেশন পেতে অ্যাপ লাগবে'}</span></span></button>;
}

// ---------- People ----------
function People() {
  const { users, me, stats } = useStore(s => s), now = useNow(), [board, setBoard] = useState<GameId>('callbridge'), [view, setView] = useState<'all' | 'score'>('all');
  const rank = stats.filter(s => s.game === board && users[s.uid]).sort((a, b) => b.won - a.won || b.points - a.points);
  return (
    <div className="space-y-4 px-5 pt-5 pb-8">
      <h1 className="font-show text-2xl font-bold">বন্ধুরা</h1>
      <Pick value={view} onChange={setView} options={[['all', 'সবাই'], ['score', 'স্কোরবোর্ড']]} />
      {view === 'all' ? (
        people(users, me).length ? <ul className="divide-y divide-line">{people(users, me).map(u => (
          <li key={u.id} className="flex items-center gap-1 py-2"><button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => set({ person: u.id })}><Avatar u={u} size={50} dot /><span className="min-w-0"><b className="block truncate font-semibold">{u.name}</b><span className={cx('text-sm', u.online ? 'font-medium text-leaf' : 'text-mute')}>{status(u, now)}</span></span></button>
            <IconBtn label={`${u.name}-কে কল দাও`} onClick={() => startCall(u.id, false)}><Phone size={20} /></IconBtn><IconBtn label={`${u.name}-কে মেসেজ দাও`} onClick={() => openChat(dmId(me, u.id))}><MessageCircle size={20} /></IconBtn></li>))}</ul>
          : <p className="text-mute">এখনো কেউ যোগ দেয়নি। বন্ধুদের অ্যাপ আর গ্রুপ কোড পাঠাও।</p>
      ) : <>
        <div className="flex gap-5">{(Object.keys(GAMES) as GameId[]).map(g => <button key={g} aria-pressed={g === board} onClick={() => setBoard(g)} className={cx('min-h-10 border-b-3 font-semibold', g === board ? 'border-gold' : 'border-transparent text-mute')}>{GAMES[g].name}</button>)}</div>
        {rank.length ? <ol className="divide-y divide-line">{rank.map((s, i) => (
          <li key={s.uid} className="flex items-center gap-3 py-2.5"><span className="w-6 text-center font-show text-lg font-bold text-mute">{i === 0 ? <Trophy size={20} className="mx-auto text-gold" /> : bn(i + 1)}</span><Avatar u={users[s.uid]} size={42} /><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{users[s.uid].name}</b><span className="text-sm text-mute">{bn(s.played)} ম্যাচ, পয়েন্ট {bn(Math.round(s.points * 10) / 10)}</span></span><span className="text-right font-show text-lg font-bold">{bn(s.won)} জয়</span></li>))}</ol>
          : <p className="text-mute">এখনো কোনো ম্যাচ শেষ হয়নি। কমপক্ষে দুই বন্ধু মিলে খেললে এখানে স্কোর উঠবে।</p>}
      </>}
    </div>
  );
}
export function Person({ id }: { id: string }) {
  const { users, me, stats, room, practice } = useStore(s => s), u = users[id], now = useNow(), [sure, setSure] = useState(false);
  if (!u) return null;
  const mine = stats.filter(s => s.uid === id), at = room && !practice && !room.seats.some(s => s.uid === id);
  return (
    <Sheet title="প্রোফাইল" onClose={() => set({ person: null })}>
      <div className="text-center"><Avatar u={u} size={104} dot /><h3 className="font-show text-2xl font-bold">{u.name}</h3><p className={u.online ? 'font-medium text-leaf' : 'text-mute'}>{status(u, now)}</p>{u.bio && <p className="mt-1">{u.bio}</p>}</div>
      <div className="mt-4 grid grid-cols-3 gap-2"><Btn kind="soft" className="flex-col gap-0.5 px-1 py-2 text-sm" onClick={() => openChat(dmId(me, id))}><MessageCircle size={21} />মেসেজ</Btn><Btn kind="soft" className="flex-col gap-0.5 px-1 py-2 text-sm" onClick={() => { startCall(id, false); set({ person: null }); }}><Phone size={21} />ভয়েস কল</Btn><Btn kind="soft" className="flex-col gap-0.5 px-1 py-2 text-sm" onClick={() => { startCall(id, true); set({ person: null }); }}><Video size={21} />ভিডিও কল</Btn></div>
      {at && <Btn className="mt-2 w-full" onClick={() => { if (say({ t: 'invite', uid: id })) toast(`${u.name}-কে ডাকা হয়েছে`); }}><Swords size={20} />আমার টেবিলে ডাকো</Btn>}
      <table className="mt-5 w-full"><tbody>{(Object.keys(GAMES) as GameId[]).map(g => { const s = mine.find(x => x.game === g); return <tr key={g} className="border-t border-line"><td className="py-2.5 font-medium">{GAMES[g].name}</td><td className="text-mute">{bn(s?.played ?? 0)} ম্যাচ</td><td className="text-right font-semibold">{bn(s?.won ?? 0)} জয়</td></tr>; })}</tbody></table>
      {users[me]?.admin && <button className="mt-3 min-h-11 w-full font-medium text-[#ff9aa1]" onClick={() => (sure ? (say({ t: 'removeUser', uid: id }), set({ person: null })) : setSure(true))}>{sure ? 'নিশ্চিত? আবার চাপলে বাদ যাবে' : 'গ্রুপ থেকে বাদ দাও'}</button>}
    </Sheet>
  );
}

// ---------- Inbox ----------
function Inbox() {
  const s = useStore(x => x), now = useNow();
  const convs = [GROUP, ...Object.keys(s.msgs).filter(c => c !== GROUP)].map(c => ({ c, u: s.users[c.split(':').find(x => x !== s.me) ?? ''], last: s.msgs[c]?.at(-1) })).filter(x => x.c === GROUP || (x.u && x.last))
    .sort((a, b) => (a.c === GROUP ? -1 : b.c === GROUP ? 1 : b.last!.at - a.last!.at));
  return (
    <div className="px-5 pt-5 pb-8"><h1 className="mb-2 font-show text-2xl font-bold">ইনবক্স</h1>
      <ul className="divide-y divide-line">{convs.map(({ c, u, last }) => { const n = unread(s, c); return (
        <li key={c}><button className="flex w-full items-center gap-3 py-3 text-left" onClick={() => openChat(c)}>
          {u ? <Avatar u={u} size={50} dot /> : <span className="bg-[#a5182b] grid size-12.5 shrink-0 place-items-center rounded-full text-white"><Users size={24} /></span>}
          <span className="min-w-0 flex-1"><b className="block font-semibold">{u?.name ?? 'সবার আড্ডা'}</b><span className={cx('block truncate text-sm', n ? 'font-semibold' : 'text-mute')}>{last ? `${last.from === s.me ? 'তুমি: ' : !u ? `${s.users[last.from]?.name ?? ''}: ` : ''}${preview(last)}` : 'প্রথম মেসেজটা তুমিই দাও'}</span></span>
          <span className="text-right text-sm text-mute">{last && (now - last.at < 86400_000 ? clock(last.at) : bn(new Date(last.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' })))}{n > 0 && <span className="mt-0.5 ml-auto block w-fit min-w-5.5 rounded-full bg-red px-1.5 text-center text-xs leading-5.5 font-semibold text-white">{bn(n)}</span>}</span></button></li>); })}</ul>
      {convs.length === 1 && <p className="mt-2 text-mute">কাউকে আলাদা মেসেজ দিতে "বন্ধুরা" থেকে তার নামে চাপো।</p>}
    </div>
  );
}
let typed = 0;
const drafts: Record<string, string> = {};
export function Chat({ conv }: { conv: string }) {
  const s = useStore(x => x), now = useNow(4000), u = s.users[conv.split(':').find(x => x !== s.me) ?? ''], msgs = s.msgs[conv] ?? [], [text, setText] = useState(drafts[conv] ?? '');
  const typing = s.typing[conv] && Date.now() - s.typing[conv].at < 4000 ? s.users[s.typing[conv].uid] : null;
  const seen = Math.max(0, ...Object.entries(s.reads[conv] ?? {}).filter(([k]) => k !== s.me).map(([, v]) => v));
  useEffect(() => { drafts[conv] = text; }, [text, conv]);
  useEffect(() => markRead(conv), [msgs.length, conv]);
  const send = () => { const t = text.trim(); if (t && sendText(conv, t)) setText(''); };
  return (
    <div className="fixed inset-0 z-30 mx-auto flex max-w-xl flex-col bg-paper">
      <header className="top border-b border-line bg-card"><div className="flex items-center gap-2 px-1 py-1.5"><IconBtn label="ফিরে যাও" onClick={() => set({ chat: null })}><ChevronLeft /></IconBtn>
        <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" disabled={!u} onClick={() => set({ person: u.id })}>{u ? <Avatar u={u} size={40} dot /> : <span className="bg-[#a5182b] grid size-10 place-items-center rounded-full text-white"><Users size={20} /></span>}<span className="min-w-0"><b className="block truncate font-semibold">{u?.name ?? 'সবার আড্ডা'}</b><span className={cx('block truncate text-sm', typing || u?.online ? 'text-leaf' : 'text-mute')}>{typing ? `${u ? '' : typing.name + ' '}লিখছে…` : u ? status(u, now) : `${bn(Object.keys(s.users).length)} জন সদস্য`}</span></span></button>
        {u && <><IconBtn label="ভয়েস কল" onClick={() => startCall(u.id, false)}><Phone size={21} /></IconBtn><IconBtn label="ভিডিও কল" onClick={() => startCall(u.id, true)}><Video size={22} /></IconBtn></>}</div></header>
      {/* column-reverse keeps the newest message in view while older ones load above */}
      <div className="noscroll flex flex-1 flex-col-reverse gap-1 overflow-y-auto px-3 py-3" onScroll={e => { const t = e.currentTarget; if (t.scrollHeight + t.scrollTop - t.clientHeight < 60 && msgs.length >= 40 && !s.ended[conv]) { const b = msgs[0].id; if (asked !== `${conv}${b}`) { asked = `${conv}${b}`; say({ t: 'history', conv, before: b }); } } }}>
        {msgs.toReversed().map((m, i, a) => <Bubble key={m.cid ?? m.id} m={m} mine={m.from === s.me} who={conv === GROUP && m.from !== s.me && a[i + 1]?.from !== m.from ? s.users[m.from]?.name : undefined} tick={m.from === s.me ? (m.id < 0 ? 0 : m.id <= seen ? 2 : 1) : null} />)}
        {!msgs.length && <p className="m-auto text-mute">এখনো কোনো মেসেজ নেই</p>}
      </div>
      <form className="bottom border-t border-line bg-card" onSubmit={e => { e.preventDefault(); send(); }}><div className="flex items-end gap-2 p-2">
        <textarea aria-label="মেসেজ" placeholder="মেসেজ লেখো" rows={1} maxLength={1000} value={text} onChange={e => { setText(e.target.value); if (Date.now() - typed > 2500 && s.link === 'on') { typed = Date.now(); say({ t: 'typing', conv }); } }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !isApp) { e.preventDefault(); send(); } }} className="field-sizing-content max-h-32 min-h-12 flex-1 resize-none rounded-xl bg-soft px-4 py-2.5 text-base outline-none" />
        <IconBtn label="পাঠাও" type="submit" disabled={!text.trim()} className="size-12 bg-gold text-brown disabled:opacity-40"><Send size={20} /></IconBtn></div></form>
    </div>
  );
}
let asked = '';
function Bubble({ m, mine, who, tick }: { m: Msg; mine: boolean; who?: string; tick: number | null }) {
  if (m.kind === 'call' || m.kind === 'missed') return <p className="mx-auto my-1 flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-sm text-mute">{m.kind === 'missed' ? <PhoneMissed size={15} className="text-[#ff9aa1]" /> : <Phone size={15} />}{m.kind === 'missed' ? 'কল ধরা হয়নি' : `কল, ${+m.text >= 60 ? `${bn(Math.floor(+m.text / 60))} মিনিট ` : ''}${bn(+m.text % 60)} সেকেন্ড`} <span>{clock(m.at)}</span></p>;
  return (
    <div className={cx('max-w-[80%]', mine ? 'self-end' : 'self-start')}>{who && <span className="ml-3 text-sm font-semibold text-leaf">{who}</span>}
      <div className={cx('rounded-2xl px-3.5 py-2', mine ? 'rounded-br-md bg-[#f0d48a] text-[#33230a]' : 'rounded-bl-md bg-card')}>
        {m.kind === 'invite' ? <div className="space-y-2"><p className="font-medium">{mine ? 'খেলতে ডেকেছ' : 'চলো তাস খেলি!'}</p>{!mine && <Btn kind="danger" className="min-h-11 w-full" onClick={() => openTarget(`join:${m.text}`)}>টেবিলে বসো</Btn>}</div> : <p className="pick break-words whitespace-pre-wrap">{m.text}</p>}
        <span className={cx('flex items-center justify-end gap-1 text-xs', mine ? 'text-[#7a5a1c]' : 'text-mute')}>{clock(m.at)}{tick !== null && (tick === 2 ? <CheckCheck size={15} aria-label="দেখেছে" className="text-[#0b7a43]" /> : tick === 1 ? <Check size={15} aria-label="পাঠানো হয়েছে" /> : '…')}</span>
      </div></div>
  );
}

// ---------- Me ----------
async function shrink(f: File): Promise<Blob> {
  const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), n = Math.min(b.width, b.height), c = document.createElement('canvas'); c.width = c.height = 320;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320); g.drawImage(b, (b.width - n) / 2, (b.height - n) / 2, n, n, 0, 0, 320, 320);
  return new Promise((ok, no) => c.toBlob(x => (x ? ok(x) : no(new Error())), 'image/jpeg', 0.85));
}
function Me() {
  const { users, me, prefs } = useStore(s => s), u = users[me], [name, setName] = useState(u?.name ?? ''), [bio, setBio] = useState(u?.bio ?? ''), [color, setColor] = useState(u?.color ?? 0), [busy, setBusy] = useState(false), [del, setDel] = useState(false);
  if (!u) return null;
  const dirty = name.trim() !== u.name || bio.trim() !== u.bio || color !== u.color;
  return (
    <div className="space-y-6 px-5 pt-5 pb-10">
      <div className="flex items-center gap-4"><label className="relative cursor-pointer"><Avatar u={{ ...u, color }} size={92} /><span className="absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-red text-white"><Camera size={18} /></span>
        <input type="file" accept="image/*" aria-label="প্রোফাইল ছবি বদলাও" className="sr-only" disabled={busy} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { await api('/api/avatar', await shrink(f), false); toast('ছবি বদলানো হয়েছে'); } catch (x) { toast((x as Error).message || 'ছবিটা নেওয়া গেল না, অন্য ছবি দাও'); } setBusy(false); }} /></label>
        <div><h1 className="font-show text-2xl font-bold">{u.name}</h1><p className="text-mute">{busy ? 'ছবি যাচ্ছে…' : 'ছবি বদলাতে ছবিতে চাপো'}</p></div></div>
      <div className="space-y-3">
        <label className="block"><span className="font-medium">নাম</span><input value={name} maxLength={24} onChange={e => setName(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-line bg-soft px-4" /></label>
        <label className="block"><span className="font-medium">নিজের সম্পর্কে</span><input value={bio} maxLength={80} placeholder="দু-এক কথায় লেখো" onChange={e => setBio(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-line bg-soft px-4" /></label>
        <div><span className="font-medium">ছবি না থাকলে রঙ</span><div className="mt-1 flex gap-3">{COLORS.map((c, i) => <button key={c} aria-label={`রঙ ${bn(i + 1)}`} aria-pressed={i === color} onClick={() => setColor(i)} className={cx('size-10 rounded-full', i === color && 'ring-3 ring-gold ring-offset-2 ring-offset-paper')} style={{ background: c }} />)}</div></div>
        {dirty && <Btn className="w-full" onClick={() => { if (say({ t: 'profile', name, bio, color })) toast('প্রোফাইল সেভ হয়েছে'); }}>সেভ করো</Btn>}
      </div>
      <div><h2 className="font-show text-lg font-bold">সেটিংস</h2>
        <p className="mt-2 mb-1 font-medium">টেবিলের কাপড়</p><Pick value={prefs.cloth} onChange={cloth => setPrefs({ cloth })} options={[['shobuj', 'সবুজ'], ['lal', 'লাল'], ['neel', 'নীল']]} />
        <div className="mt-2 divide-y divide-line"><Switch label="খেলার সাউন্ড" on={prefs.sound} onChange={sound => setPrefs({ sound })} /><Switch label="টিউটর মুখে বলবে" note="ফোনে বাংলা ভয়েস থাকলে কাজ করবে" on={prefs.speak} onChange={speak => setPrefs({ speak })} /></div></div>
      <div className="space-y-2"><Btn kind="line" className="w-full" onClick={() => signOut()}><LogOut size={19} />লগআউট</Btn><button className="min-h-11 w-full font-medium text-[#ff9aa1]" onClick={() => setDel(true)}>অ্যাকাউন্ট মুছে ফেলো</button></div>
      <p className="text-center text-sm text-mute">তাস আড্ডা {bn(__VERSION__)}<br />Made by Tawhid Ahmed</p>
      {del && <Sheet title="অ্যাকাউন্ট মুছে ফেলবে?" onClose={() => setDel(false)}><p>তোমার প্রোফাইল, মেসেজ আর স্কোর চিরদিনের জন্য মুছে যাবে।</p><Btn kind="danger" className="mt-4 w-full" onClick={() => signOut(true).catch(e => toast(e.message))}>হ্যাঁ, মুছে ফেলো</Btn></Sheet>}
    </div>
  );
}
