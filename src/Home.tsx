import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronRight, Crown as CrownIcon, House, ImagePlus, MessageCircle, Play, Search, Settings as Gear, Spade, Swords, User as UserIcon, Users, WifiOff } from 'lucide-react';
import type { Match } from '../shared/protocol';
import { fight as tell, get, go, loadFeed, set, unread, useStore, type State } from './store';
import { day, num, seatName, signed, t } from './i18n';
import { sfx } from './sound';
import { Avatar, Icon, Logo, Pick, Stack, cx } from './ui';
import { GameArt, PLAYS, gameName } from './Games';
import { FeedList } from './Feed';
import { cover, DzMark, dzName } from './dz/Mark'; import { cobCover, CobMark, cobName } from './dz/CobMark'; import { bonCover } from './bon/mark'; import { bonName } from './bon/words';
import { Friends } from './Friends';
import { Inbox } from './Chat';
import { Me } from './Me';
import { BatteryCard, UpdateCard } from './Update';

const total = (s: State) => Object.keys(s.msgs).reduce((n, c) => n + unread(s, c), 0), asks = (s: State) => Object.values(s.rels).filter(r => r === 'in').length;
const Dot = ({ n, className }: { n: number; className?: string }) => (n > 0 ? <span className={cx('absolute grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-xs leading-none font-bold text-white', className)}>{num(Math.min(n, 99))}</span> : null);

/** The five main places. A bar at the bottom, or a rail at the left when the phone lies on its side. */
export function Main() {
  const { tab, link, room, tableOpen, fight, arena, stack } = useStore(s => s), s2 = stack.at(-1)?.k, waiting = useStore(total), requests = useStore(asks), scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [tab]);
  const Tab = ({ id, icon: I, label, badge = 0 }: { id: State['tab']; icon: typeof House; label: string; badge?: number }) => (
    <button aria-label={label} aria-current={tab === id ? 'page' : undefined} onClick={() => { sfx('tap', 0.7); if (tab === id) { scroller.current?.scrollTo({ top: 0, behavior: 'smooth' }); if (id === 'home') for (const f of ['all', 'friends']) loadFeed(f, true); } else set({ tab: id }); }} className={cx('tapp relative flex h-15 min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors', tab === id ? 'text-ink' : 'text-mute')}>
      <I size={23} strokeWidth={tab === id ? 2.5 : 2} fill={tab === id ? 'color-mix(in srgb, var(--acc) 55%, transparent)' : 'none'} /><span className="max-w-full truncate text-xs leading-none font-semibold">{label}</span><Dot n={badge} className="top-1.5 left-1/2 ml-1.5" />
    </button>
  );
  return (
    <div className="shell sides relative h-full">
      <div ref={scroller} className="body noscroll h-full overflow-y-auto pb-32">{tab === 'home' ? <HomeTab /> : tab === 'friends' ? <Friends /> : tab === 'inbox' ? <Inbox /> : <Me />}</div>
      {link !== 'on' && <p role="status" className="top fixed inset-x-0 top-0 z-30 flex items-center justify-center gap-2 bg-s2 pb-1.5 text-sm font-semibold [--pt:6px]"><WifiOff size={16} />{t('offline')}</p>}
      <div className="dock bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 [--pb:12px]">
        <div className="pointer-events-auto mx-auto max-w-md">
          {fight && !arena && s2 !== 'dz' && <button aria-label={isCob(fight.rules) ? cobName() : dzName()} onClick={() => go({ k: 'dz', ...(isCob(fight.rules) && { cob: true }) })} className="rk mb-2 flex min-h-13 w-full items-center gap-3 bg-acc px-5 font-bold text-on"><Swords size={20} /><span className="flex-1 text-left">{t(isCob(fight.rules) ? 'roomC' : 'roomN', num(fight.code))}</span><ChevronRight size={20} /></button>}
          {room && !tableOpen && <button aria-label={t('backToTable')} onClick={() => set({ tableOpen: true })} className="rk mb-2 flex min-h-13 w-full items-center gap-3 bg-good px-5 font-bold text-[#04130c]"><Play size={20} fill="currentColor" /><span className="flex-1 text-left">{t('backToTable')}</span><ChevronRight size={20} /></button>}
          <nav className="glass flex items-center rounded-[28px] px-1.5 py-1">
            <Tab id="home" icon={House} label={t('home')} /><Tab id="friends" icon={Users} label={t('friends')} badge={requests} />
            <button aria-label={t('cards')} onClick={() => { sfx('open', 0.7); go({ k: 'cards' }); }} className="btn main mx-1 size-14 min-h-0 shrink-0 rounded-full! p-0"><Spade size={27} fill="currentColor" /></button>
            <Tab id="inbox" icon={MessageCircle} label={t('inbox')} badge={waiting} /><Tab id="me" icon={UserIcon} label={t('profile')} />
          </nav>
        </div>
      </div>
    </div>
  );
}

/** Dead Zone or Call Off Bera: who still sits in a room of the other game leaves it, unless a match runs there */
const isCob = (r?: { mode: string; place: string }) => r?.place === 'bera' && (r.mode === 'rounds' || r.mode === 'fight');
const openZone = (cob: boolean) => { sfx('open', 0.7); const f = get().fight; if (f && f.status !== 'playing' && isCob(f.rules) !== cob) tell({ do: 'leave' }); go({ k: 'dz', ...(cob && { cob }) }); };
function HomeTab() {
  const s = useStore(x => x), me = s.users[s.me], [scope, setScope] = useState<'all' | 'friends'>('all'), fresh = s.notes.filter(n => !n.seen).length, first = me?.name.split(' ')[0] ?? '';
  const quick = 'tapp flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 text-[15px] font-semibold';
  return (
    <div className="home mx-auto max-w-lg px-4">
      <header className="top flex items-center gap-2 pb-3 [--pt:12px]"><Logo h={42} className="min-w-0 flex-1" /><Icon label={t('find')} onClick={() => go({ k: 'find' })} className="bg-s1"><Search size={21} /></Icon><Icon label={t('notes')} onClick={() => go({ k: 'notes' })} className="relative bg-s1"><Bell size={21} /><Dot n={fresh} className="-top-1 -right-1" /></Icon><Icon label={t('settings')} onClick={() => go({ k: 'settings' })} className="bg-s1"><Gear size={21} /></Icon></header>
      <div className="side"><UpdateCard /><BatteryCard />
      <section aria-label={t('gamesHere')} className="grid grid-cols-2 gap-3">
        <button aria-label={t('cards')} onClick={() => { sfx('open', 0.7); go({ k: 'cards' }); }} className="tapp r relative overflow-hidden text-left text-white"><GameArt id="callbridge" up className="h-46 w-full" /><span className="absolute inset-x-0 bottom-0 block px-3.5 pt-10 pb-3" style={{ background: 'linear-gradient(transparent, rgb(3 24 16 / .9) 75%)' }}><span className="title block text-[1.4rem]">{t('cards')}</span><span className="block text-[13px] leading-tight text-white/80">{t('cardsNote', num(PLAYS.length))}</span></span>{s.rooms.length > 0 && <span className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[13px] leading-none font-semibold"><span className="live size-2 rounded-full bg-bad" />{t('live')} {num(s.rooms.length)}</span>}</button>
        <button aria-label={dzName()} onClick={() => openZone(false)} className="tapp r relative overflow-hidden text-left text-white"><img src={cover} alt="" draggable={false} className="h-46 w-full object-cover object-[80%_30%]" /><span className="absolute inset-x-0 bottom-0 block px-3.5 pt-12 pb-3" style={{ background: 'linear-gradient(transparent, rgb(20 25 26 / .92) 75%)' }}><DzMark size={25} /><span className="mt-1 block text-[13px] leading-tight text-white/85">{t('dzNote')}</span></span>{s.fights.length > 0 && <span className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[13px] leading-none font-semibold"><span className="live size-2 rounded-full bg-bad" />{t('live')} {num(s.fights.length)}</span>}</button>
        <button aria-label={bonName()} onClick={() => { sfx('open', 0.7); go({ k: 'bon' }); }} className="tapp r relative col-span-2 overflow-hidden text-left text-white"><img src={bonCover} alt="" draggable={false} className="h-46 w-full object-cover object-[86%_60%]" /><span className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgb(8 15 11 / .86), rgb(8 15 11 / .4) 44%, transparent 64%)' }} /><span className="absolute inset-y-0 left-0 flex w-[62%] flex-col justify-center pl-4"><span className="title shade block text-[1.75rem] leading-[1.15]">{bonName()}</span><span className="mt-1.5 block text-[14px] leading-tight font-medium text-white/90">{t('bonNote')}</span></span></button>
        <button aria-label={cobName()} onClick={() => openZone(true)} className="tapp r relative col-span-2 overflow-hidden text-left text-white"><img src={cobCover} alt="" draggable={false} className="h-44 w-full object-cover object-[50%_38%]" /><span className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgb(14 12 10 / .82), rgb(14 12 10 / .3) 46%, transparent 62%)' }} /><span className="absolute inset-y-0 left-0 flex flex-col justify-center pl-4"><CobMark h={74} /><span className="mt-2.5 block text-[14px] leading-tight font-medium text-white/90">{t('cobNote')}</span></span></button>
      </section>
      <section className="box mt-3 px-3.5 pt-3">
        <div className="flex items-center gap-3"><button aria-label={t('profile')} onClick={() => set({ tab: 'me' })}><Avatar u={me} size={44} /></button><button onClick={() => go({ k: 'compose', kind: 'text' })} className="min-h-11 min-w-0 flex-1 truncate rounded-full bg-s2 px-4.5 text-left text-mute">{t('write', first)}</button></div>
        <div className="mt-2 flex border-t border-line"><button className={quick} onClick={() => go({ k: 'compose', kind: 'text' })}><ImagePlus size={19} className="shrink-0 text-good" />{t('photo')}</button><button className={quick} onClick={() => go({ k: 'compose', kind: 'win' })}><CrownIcon size={19} className="shrink-0 text-gold" />{t('winPost')}</button><button className={quick} onClick={() => go({ k: 'compose', kind: 'challenge' })}><Swords size={19} className="shrink-0 text-acc" />{t('challenge')}</button></div>
      </section></div>
      <div><div className="mt-5 mb-3 flex items-center justify-between gap-3"><h2 className="title text-xl">{t('feed')}</h2><div className="w-50"><Pick value={scope} label={t('feed')} options={[['all', t('fAll')], ['friends', t('fFriends')]]} onChange={setScope} /></div></div>
      <FeedList key={scope} scope={scope} /></div>
    </div>
  );
}
export function MatchList({ list, focus }: { list: Match[]; focus?: string }) {
  const users = useStore(s => s.users), me = useStore(s => s.me), who = focus ?? me;
  return <ul className="box divide-y divide-line px-4">{list.map(m => {
    const i = m.rows.findIndex(r => r.uid === who), won = i >= 0 && i < m.winners, top = m.rows.slice(0, m.winners);
    return <li key={m.id} className="flex items-center gap-3 py-3"><Stack users={top.map(r => (r.uid ? users[r.uid] ?? ({ id: '', name: r.name, color: 7, avatar: 0 } as any) : null))} size={34} max={2} />
      <span className="min-w-0 flex-1"><span className="block truncate leading-tight font-semibold">{t('xWon', top.map(r => (r.uid ? users[r.uid]?.name ?? r.name : seatName({ uid: null, name: r.name }))).join(t('and')))}</span><span className="text-sm text-mute">{gameName(m.game)}, {day(m.at)}{m.lan && <span className="ml-1.5 rounded-md bg-good/16 px-1.5 py-0.5 text-[12.500px] font-semibold text-good">{t('lan_tag')}</span>}</span></span>
      {i >= 0 && <span className={cx('font-bold', won ? 'text-good' : 'text-mute')}>{signed(m.rows[i].score)}</span>}</li>;
  })}</ul>;
}
