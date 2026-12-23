import { useEffect, useRef, useState } from 'react';
import { Bot, ChevronRight, Download, Eye, Hash, House, MessageCircle, Play, Plus, Radio, Timer, User as UserIcon, UserPlus, Users, WifiOff } from 'lucide-react';
import type { Match, RoomInfo } from '../shared/protocol';
import { GAMES, type GameId } from '../shared/table';
import { joinRoom, people, set, unread, useStore, watchRoom, type State } from './store';
import { day, num, pick, seatName, signed, t } from './i18n';
import { isApp } from './native';
import { sfx } from './sound';
import { Avatar, Btn, Empty, Head, Stack, cx } from './ui';
import { Hero } from './Hero';
import { CodeSheet, NewTableSheet, PracticeSheet } from './Setup';
import { Friends, invite } from './Friends';
import { Inbox } from './Chat';
import { Me } from './Me';

export const newer = (a: string | null) => { if (!a) return false; const x = a.split('.').map(Number), y = __VERSION__.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] || 0) > (y[i] || 0); return false; };
const total = (s: State) => Object.keys(s.msgs).reduce((n, c) => n + unread(s, c), 0);

export function Main() {
  const { tab, link, room, tableOpen } = useStore(s => s), waiting = useStore(total), [open, setOpen] = useState(false), scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [tab]);
  const Tab = ({ id, icon: I, label, badge }: { id: State['tab']; icon: typeof House; label: string; badge?: number }) => (
    <button aria-label={label} aria-current={tab === id ? 'page' : undefined} onClick={() => { sfx('tap', 0.7); set({ tab: id }); }} className={cx('tapp relative flex h-15 flex-1 flex-col items-center justify-center gap-1 transition-colors', tab === id ? 'text-ink' : 'text-mute')}>
      <I size={23} strokeWidth={tab === id ? 2.5 : 2} fill={tab === id ? 'color-mix(in srgb, var(--acc) 55%, transparent)' : 'none'} /><span className="text-xs leading-none font-semibold">{label}</span>
      {!!badge && <span className="absolute top-1.5 left-1/2 ml-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-xs leading-none font-bold text-white">{num(Math.min(badge, 99))}</span>}
    </button>
  );
  return (
    <div className="relative h-full">
      <div ref={scroller} className="noscroll h-full overflow-y-auto pb-32">
        {tab === 'home' ? <HomeTab onNew={() => setOpen(true)} /> : tab === 'friends' ? <Friends /> : tab === 'inbox' ? <Inbox /> : <Me />}
      </div>
      {link !== 'on' && <p role="status" className="top fixed inset-x-0 top-0 z-30 flex items-center justify-center gap-2 bg-s2 pb-1.5 text-sm font-semibold [--pt:6px]"><WifiOff size={16} />{t('offline')}</p>}
      <div className="bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 [--pb:12px]" style={{ background: 'linear-gradient(transparent, var(--bg) 70%)' }}>
        <div className="pointer-events-auto mx-auto max-w-md">
          {room && !tableOpen && <button onClick={() => set({ tableOpen: true })} className="rk mb-2 flex h-13 w-full items-center gap-3 bg-good px-5 font-bold text-[#04130c]"><Play size={20} fill="currentColor" /><span className="flex-1 text-left">{t('backToTable')}</span><ChevronRight size={20} /></button>}
          <nav className="glass flex items-center rounded-[28px] px-2 py-1">
            <Tab id="home" icon={House} label={t('home')} /><Tab id="friends" icon={Users} label={t('friends')} />
            <button aria-label={t('newTable')} onClick={() => { sfx('open', 0.7); setOpen(true); }} className="btn main mx-1.5 size-14 min-h-0 rounded-full! p-0"><Plus size={28} strokeWidth={2.6} /></button>
            <Tab id="inbox" icon={MessageCircle} label={t('inbox')} badge={waiting} /><Tab id="me" icon={UserIcon} label={t('profile')} />
          </nav>
        </div>
      </div>
      {open && <NewTableSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

function HomeTab({ onNew }: { onNew: () => void }) {
  const s = useStore(x => x), { rooms, latest, server } = s, [game, setGame] = useState<GameId>('callbridge'), [sheet, setSheet] = useState<'play' | 'practice' | 'code' | null>(null);
  const all = people(s), on = all.filter(u => u.online), g = GAMES[game];
  return (
    <>
      <section className="relative">
        <Hero game={game} className="relative h-[62vh] max-h-140 min-h-105" />
        <div className="absolute inset-x-0 bottom-0"><div className="mx-auto max-w-lg px-5 text-center">
          <div className="glass mx-auto mb-4 flex w-fit rounded-full p-1">{(Object.keys(GAMES) as GameId[]).map(x => <button key={x} aria-pressed={x === game} onClick={() => { sfx('fan', 0.35, 1.3); setGame(x); }} className={cx('h-9 rounded-full px-4 text-[15px] font-semibold transition-colors', x === game ? 'bg-ink text-bg' : 'text-ink/80')}>{pick(GAMES[x].name)}</button>)}</div>
          <h1 className="title text-[2.6rem]">{pick(g.name)}</h1><p className="mt-1.5 text-[17px] text-mute">{pick(g.about)}</p>
          <p className="mt-3 flex justify-center gap-5 text-[15px] font-medium"><span className="flex items-center gap-1.5"><Users size={17} className="text-mute" />{t('players', num(g.min === g.max ? g.min : `${g.min}-${g.max}`))}</span><span className="flex items-center gap-1.5"><Timer size={17} className="text-mute" />{num(g.rounds.join(' / '))} {t('rounds').split(' ').at(-1)}</span></p>
          <div className="mt-5 flex gap-3"><Btn kind="white" className="min-h-14 flex-[1.6] text-[17px]" onClick={() => setSheet('play')}><Play size={19} fill="currentColor" />{t('playFriends')}</Btn><Btn kind="soft" className="glass min-h-14 flex-1 bg-transparent" onClick={() => setSheet('practice')}><Bot size={19} />{t('practice')}</Btn></div>
        </div></div>
      </section>
      <div className="mx-auto max-w-lg space-y-7 px-5 pt-7">
        {newer(latest) && isApp && <a href={`${server}/app`} className="r flex items-center gap-3.5 bg-acc p-4 text-on"><Download size={24} /><span className="flex-1"><b className="block font-bold">{t('updateReady', num(latest!))}</b><span className="text-sm opacity-85">{t('updateNote')}</span></span><ChevronRight size={20} /></a>}
        <section>
          <Head more={t('haveCode')} onMore={() => setSheet('code')}>{t('liveNow')}</Head>
          {rooms.length ? <div className="space-y-3">{rooms.map(r => <LiveCard key={r.code} r={r} />)}</div>
            : <button onClick={onNew} className="w-full text-left"><Empty icon={<Radio size={21} />}>{t('noLive')}</Empty></button>}
        </section>
        <section>
          <Head more={t('seeAll')} onMore={() => set({ tab: 'friends' })}>{on.length ? t('onlineN', num(on.length)) : t('friends')}</Head>
          {all.length ? <div className="noscroll -mx-5 flex gap-4 overflow-x-auto px-5">
            {all.slice(0, 14).map(u => <button key={u.id} onClick={() => set({ person: u.id })} className="tapp w-17 shrink-0 text-center"><Avatar u={u} size={64} dot className="mx-auto" /><span className={cx('mt-1.5 block truncate text-sm font-medium', !u.online && 'text-mute')}>{u.name}</span></button>)}
          </div> : <div className="space-y-3"><Empty icon={<Users size={21} />}>{t('noFriends')}</Empty><Btn className="w-full" onClick={invite}><UserPlus size={19} />{t('invite')}</Btn></div>}
        </section>
        {s.matches.length > 0 && <section><Head>{t('recent')}</Head><MatchList list={s.matches.slice(0, 4)} /></section>}
      </div>
      {sheet === 'play' && <NewTableSheet start={game} onClose={() => setSheet(null)} />}{sheet === 'practice' && <PracticeSheet start={game} onClose={() => setSheet(null)} />}{sheet === 'code' && <CodeSheet onClose={() => setSheet(null)} />}
    </>
  );
}
function LiveCard({ r }: { r: RoomInfo }) {
  const users = useStore(s => s.users), mine = useStore(s => s.room?.code === r.code), playing = r.status === 'playing', free = playing ? r.uids.some(u => !u) : r.uids.length < r.max || r.uids.some(u => !u);
  return (
    <div className="box p-4">
      <div className="flex items-center gap-3">
        <Stack users={r.uids.map(u => (u ? users[u] : null))} size={38} />
        <div className="min-w-0 flex-1"><p className="truncate leading-tight font-bold">{pick(GAMES[r.game].name)}</p><p className="truncate text-sm text-mute">{t('hostTable', users[r.host]?.name ?? '')}</p></div>
        <span className={cx('flex items-center gap-1.5 text-sm font-semibold', playing ? 'text-bad' : 'text-mute')}>{playing ? <><span className="live size-2 rounded-full bg-bad" />{t('live')}</> : t('waiting')}</span>
      </div>
      <div className="mt-3.5 flex items-center gap-2.5">
        <span className="flex flex-1 items-center gap-3.5 text-sm text-mute">{playing ? <span>{t('roundOf', num(r.round), num(r.rounds))}</span> : <span className="flex items-center gap-1.5"><Users size={16} />{num(r.uids.length)}/{num(r.max)}</span>}{r.watchers > 0 && <span className="flex items-center gap-1.5"><Eye size={16} />{num(r.watchers)}</span>}</span>
        {mine ? <Btn className="min-h-10 px-5" onClick={() => set({ tableOpen: true })}>{t('enter')}</Btn> : <>
          {free && <Btn kind={playing ? 'soft' : 'main'} className="min-h-10 px-5" onClick={() => joinRoom(r.code)}>{t('sit')}</Btn>}
          {r.canWatch && <Btn kind={playing ? 'main' : 'soft'} className="min-h-10 px-5" onClick={() => watchRoom(r.code)}><Eye size={18} />{t('watch')}</Btn>}</>}
      </div>
    </div>
  );
}
export function MatchList({ list, focus }: { list: Match[]; focus?: string }) {
  const users = useStore(s => s.users), me = useStore(s => s.me), who = focus ?? me;
  return <ul className="box divide-y divide-line px-4">{list.map(m => {
    const i = m.rows.findIndex(r => r.uid === who), won = i >= 0 && i < m.winners, top = m.rows.slice(0, m.winners);
    return <li key={m.id} className="flex items-center gap-3 py-3"><Stack users={top.map(r => (r.uid ? users[r.uid] ?? ({ id: '', name: r.name, color: 7, avatar: 0 } as any) : null))} size={34} max={2} />
      <span className="min-w-0 flex-1"><span className="block truncate leading-tight font-semibold">{t('xWon', top.map(r => (r.uid ? users[r.uid]?.name ?? r.name : pickBot(r.name))).join(t('and')))}</span><span className="text-sm text-mute">{pick(GAMES[m.game].name)}, {day(m.at)}</span></span>
      {i >= 0 && <span className={cx('font-bold', won ? 'text-good' : 'text-mute')}>{signed(m.rows[i].score)}</span>}</li>;
  })}</ul>;
}
const pickBot = (name: string) => seatName({ uid: null, name });
