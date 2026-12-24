import { useEffect, useState } from 'react';
import { Ban, Check, Clock, Gamepad2, MessageCircle, MessageCircleOff, Phone, PhoneOff, Search, ShieldBan, Trophy, UserMinus, UserPlus, Users, Video, VideoOff, X } from 'lucide-react';
import { dmId, type User, type Way } from '../shared/protocol';
import { get, go, openChat, people, say, set, startCall, toast, useStore, type State } from './store';
import { shareApp } from './Share';
import { ago, monthYear, num, t } from './i18n';
import { sfx } from './sound';
import { Avatar, Btn, Crown, Empty, Head, Icon, PageView, Pick, Pill, Sheet, cx } from './ui';
import { StatGrid, statOf } from './Me';
import { MatchList } from './Home';
import { gameName } from './Games';
import { FeedList } from './Feed';

/** Why this way to reach somebody is closed right now, or null. */
export function closed(s: State, u: User | undefined, way: Way): string | null {
  if (s.off[way] || (way === 'video' && s.off.voice)) return t(`e_off_${way}`);
  if (u?.no?.includes(way) || (way === 'video' && u?.no?.includes('voice'))) return t(`e_no_${way}`, u.name);
  return null;
}
export const CallIcon = ({ u, video, className }: { u: User; video?: boolean; className?: string }) => {
  const s = useStore(x => x), why = closed(s, u, video ? 'video' : 'voice'), I = video ? (why ? VideoOff : Video) : why ? PhoneOff : Phone;
  return <Icon label={why ?? t(video ? 'videoCall' : 'voiceCall')} aria-disabled={!!why} onClick={() => (why ? toast(why, { bad: true }) : startCall(u.id, !!video))} className={cx(className, why && 'opacity-40')}><I size={20} /></Icon>;
};
export const statusText = (u: User) => (u.playing ? t('playingX', gameName(u.playing)) : u.online ? t('onlineNow') : ago(u.lastSeen, Date.now() + get().skew));

/** The one button that fits how you two stand: add, requested, accept, or message. */
export function RelButton({ id, big }: { id: string; big?: boolean }) {
  const rel = useStore(s => s.rels[id]), size = big ? 'min-h-12 w-full' : 'min-h-10 shrink-0 px-3.5', ask = (d: 'add' | 'accept' | 'cancel' | 'decline' | 'unblock') => say({ t: 'friend', uid: id, do: d });
  if (rel === 'friend') return big ? null : <Icon label={t('message')} onClick={() => openChat(dmId(get().me, id))} className="bg-s2"><MessageCircle size={20} /></Icon>;
  if (rel === 'in') return <span className={cx('flex gap-2', big && 'w-full')}><Btn className={cx(size, big && 'flex-1')} onClick={() => ask('accept')}><Check size={18} />{t('acceptF')}</Btn><Btn kind="soft" aria-label={t('declineF')} className={cx(big ? 'min-h-12 flex-1' : 'min-h-10 px-3')} onClick={() => ask('decline')}><X size={18} />{big && t('declineF')}</Btn></span>;
  if (rel === 'out') return <Btn kind="soft" className={size} onClick={() => ask('cancel')}><Clock size={17} />{t(big ? 'cancelReq' : 'reqSent')}</Btn>;
  if (rel === 'blocked') return <Btn kind="soft" className={size} onClick={() => ask('unblock')}>{t('unblock')}</Btn>;
  return <Btn className={size} onClick={() => ask('add')}><UserPlus size={18} />{t('addFriend')}</Btn>;
}
const PersonRow = ({ u, note, children }: { u: User; note?: string; children?: React.ReactNode }) => (
  <li className="flex items-center gap-3 py-2.5"><button onClick={() => set({ person: u.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Avatar u={u} size={48} dot /><span className="min-w-0"><span className="block truncate text-[17px] leading-tight font-semibold">{u.name}</span><span className={cx('block truncate text-sm', u.online ? 'text-good' : 'text-mute')}>{note ?? statusText(u)}</span></span></button>{children}</li>
);
export function Friends() {
  const s = useStore(x => x), [view, setView] = useState<'all' | 'board'>('all'), [week, setWeek] = useState<'week' | 'all'>('week'), all = people(s), asks = Object.keys(s.rels).filter(u => s.rels[u] === 'in' && s.users[u]);
  useEffect(() => { if (view === 'board' && s.link === 'on') say({ t: 'board', week: week === 'week' }); }, [view, week, s.link]);
  const board = s.board?.week === (week === 'week') ? s.board.rows : null;
  return (
    <div className="top mx-auto max-w-lg px-4 [--pt:16px]">
      <div className="mb-4 flex items-center gap-2"><h1 className="title min-w-0 flex-1 text-3xl">{t(view === 'all' ? 'friends' : 'board')}</h1><Pill icon={<Search size={18} />} onClick={() => go({ k: 'find' })} on>{t('find')}</Pill></div>
      <Pick value={view} options={[['all', t('friends')], ['board', t('board')]]} onChange={setView} />
      {view === 'all' ? <div className="mt-5 space-y-6">
        {asks.length > 0 && <section><Head>{t('requests')} ({num(asks.length)})</Head><ul className="box divide-y divide-line px-3.5">{asks.map(u => <PersonRow key={u} u={s.users[u]}><RelButton id={u} /></PersonRow>)}</ul></section>}
        <section>{all.length ? <ul className="box divide-y divide-line px-3.5">{all.map(u => <PersonRow key={u.id} u={u}><Icon label={t('message')} onClick={() => openChat(dmId(s.me, u.id))} className="bg-s2"><MessageCircle size={20} /></Icon><CallIcon u={u} className="bg-s2" /></PersonRow>)}</ul>
          : <Empty icon={<Users size={21} />}>{t('noFriends')}</Empty>}
          <Btn kind="soft" className="mt-3 w-full" onClick={shareApp}><UserPlus size={19} />{t('invite')}</Btn></section>
      </div> : <div className="mt-4">
        <div className="mx-auto mb-5 max-w-64"><Pick value={week} options={[['week', t('week')], ['all', t('allTime')]]} onChange={setWeek} /></div>
        {board?.length ? <><Podium rows={board.slice(0, 3)} />{board.length > 3 && <ol className="box relative divide-y divide-line px-4">{board.slice(3).map((r, i) => (
          <li key={r.uid}><button onClick={() => r.uid !== s.me && set({ person: r.uid })} className="flex w-full items-center gap-3.5 py-2.5 text-left"><b className="w-6 text-center text-mute">{num(i + 4)}</b><Avatar u={s.users[r.uid]} size={42} /><span className={cx('min-w-0 flex-1 truncate font-semibold', r.uid === s.me && 'text-acc')}>{s.users[r.uid]?.name}</span><span className="shrink-0 text-right leading-tight"><b className="block">{t('winsN', num(r.won))}</b><span className="text-[13px] text-mute">{t('matchesN', num(r.played))}</span></span></button></li>))}
        </ol>}</> : board && <Empty icon={<Trophy size={21} />}>{t('noBoard')}</Empty>}
      </div>}
    </div>
  );
}
function Podium({ rows }: { rows: { uid: string; won: number; played: number }[] }) {
  const users = useStore(s => s.users), H = [132, 98, 74], order = [1, 0, 2];
  return <div className="r mb-4 overflow-hidden px-4 pt-9" style={{ background: 'linear-gradient(165deg, color-mix(in srgb, var(--acc) 82%, #fff), var(--acc) 40%, color-mix(in srgb, var(--acc) 60%, #000))' }}><div className="flex items-end justify-center gap-2.5">{order.map(i => {
    const r = rows[i]; if (!r) return <span key={i} className="flex-1" />;
    return <button key={i} onClick={() => r.uid !== get().me && set({ person: r.uid })} className="tapp relative min-w-0 flex-1 text-center text-on">{i === 0 && <span className="absolute -top-6 left-1/2 z-10 -translate-x-1/2"><Crown size={34} /></span>}<Avatar u={users[r.uid]} size={i ? 56 : 72} className="mx-auto rounded-full ring-3 ring-white/85" /><b className="mt-1.5 block truncate leading-tight">{users[r.uid]?.name}</b><span className="block text-sm opacity-90">{t('winsN', num(r.won))}</span>
      <span className="title mt-2 grid place-items-start justify-center pt-3 text-5xl" style={{ height: H[i], background: 'linear-gradient(rgb(255 255 255 / .34), rgb(255 255 255 / .06))', borderRadius: '10px 10px 0 0', boxShadow: 'inset 0 2px 0 rgb(255 255 255 / .5)' }}>{num(i + 1)}</span></button>;
  })}</div></div>;
}

/** Everybody who uses Plaxo, with a search box. */
export function Find() {
  const s = useStore(x => x), [q, setQ] = useState(''), key = q.trim(), list = s.found && s.found.q === key ? s.found : null;
  useEffect(() => { if (s.link !== 'on') return; const i = setTimeout(() => say({ t: 'find', q: key, from: 0 }), key ? 260 : 0); return () => clearTimeout(i); }, [key, s.link]);
  return (
    <PageView title={t('find')}>
      <label className="flex h-13 items-center gap-3 rounded-full bg-s1 px-4.5 text-mute ring-1 ring-line ring-inset focus-within:ring-2 focus-within:ring-acc"><Search size={20} className="shrink-0" /><input autoFocus={matchMedia('(hover: hover)').matches} value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} maxLength={40} autoComplete="off" className="h-full min-w-0 flex-1 bg-transparent text-lg text-ink outline-none" />{q && <button aria-label={t('cancel')} onClick={() => setQ('')}><X size={20} /></button>}</label>
      <h2 className="title mt-5 mb-2.5 text-lg">{key ? `"${key}"` : t('everybodyL')}</h2>
      {list ? list.ids.length ? <><ul className="box divide-y divide-line px-3.5">{list.ids.map(u => s.users[u] && <PersonRow key={u} u={s.users[u]}><RelButton id={u} /></PersonRow>)}</ul>{!list.end && <Btn kind="soft" className="mt-3 w-full" onClick={() => say({ t: 'find', q: key, from: list.ids.length })}>{t('more')}</Btn>}</> : <Empty icon={<Search size={21} />}>{t('nobodyFound')}</Empty> : <div className="box h-40 animate-pulse" />}
      <Btn kind="soft" className="mt-4 w-full" onClick={shareApp}><UserPlus size={19} />{t('invite')}</Btn>
    </PageView>
  );
}

export function Person({ id }: { id: string }) {
  const s = useStore(x => x), u = s.users[id], me = s.users[s.me], info = s.who[id], rel = s.rels[id], [sure, setSure] = useState(''), close = () => set({ person: null }), friend = rel === 'friend';
  useEffect(() => { if (s.link === 'on') say({ t: 'who', uid: id }); }, [id, s.link]);
  if (!u) return null;
  const twice = (k: string, f: () => void) => { sfx('tap'); if (sure !== k) return setSure(k); f(); setSure(''); }, line = (k: string, on = 'text-bad') => cx('flex min-h-13 w-full items-center gap-3.5 rounded-2xl px-3 text-left font-semibold', sure === k ? 'bg-bad text-white' : on);
  return (
    <Sheet title={t('profile')} onClose={close}>
      <div className="text-center"><Avatar u={u} size={104} dot className="mx-auto" /><h3 className="title mt-3 text-2xl wrap-anywhere">{u.name}</h3><p className={cx('mt-0.5', u.online ? 'text-good' : 'text-mute')}>{statusText(u)}</p>{u.bio && <p className="mt-2 leading-snug wrap-anywhere">{u.bio}</p>}<p className="mt-1 text-sm text-mute">{info && `${t('friendsN', num(info.friends))}, `}{t('since', monthYear(u.joined))}</p></div>
      <div className="mt-4 empty:hidden"><RelButton id={id} big /></div>
      {friend && <div className="mt-5 grid grid-cols-3 gap-2.5">{([[MessageCircle, MessageCircleOff, 'chat', t('message'), () => openChat(dmId(s.me, id))], [Phone, PhoneOff, 'voice', t('voiceCall'), () => startCall(id, false)], [Video, VideoOff, 'video', t('videoCall'), () => startCall(id, true)]] as const).map(([I, Shut, way, label, run]) => { const why = closed(s, u, way), J = why ? Shut : I; return <button key={way} aria-label={label} aria-disabled={!!why} onClick={() => (why && way !== 'chat' ? toast(why, { bad: true }) : run())} className="tapp r flex h-22 min-w-0 flex-col items-center justify-center gap-1 bg-s2 px-1 text-center text-sm leading-tight font-semibold"><J size={23} className={why ? 'text-mute' : 'text-acc'} />{label}{why && <span className="text-[11px] leading-tight font-medium text-mute">{t('closedNow')}</span>}</button>; })}</div>}
      {s.room && !s.practice && (friend || me?.admin) && !s.room.seats.some(x => x.uid === id) && <Btn className="mt-3 w-full" onClick={() => { if (say({ t: 'invite', uid: id })) { toast(t('invited', u.name)); close(); } }}><Gamepad2 size={20} />{t('toMyTable')}</Btn>}
      {info && <><div className="mt-4"><StatGrid s={statOf(info.stats, id)} dim /></div>{info.matches.length > 0 && <div className="mt-4 [&_ul]:bg-s2"><MatchList list={info.matches.slice(0, 4)} focus={id} /></div>}</>}
      <div className="mt-5 -mr-5 -ml-5 bg-bg px-4 pt-4 empty:hidden"><FeedList scope={id} /></div>
      <div className="mt-4">
        {friend && <button onClick={() => twice('un', () => { say({ t: 'friend', uid: id, do: 'remove' }); })} className={line('un', 'text-ink')}><UserMinus size={20} />{t('unfriend')}</button>}
        {rel !== 'blocked' && <button onClick={() => twice('block', () => { say({ t: 'friend', uid: id, do: 'block' }); })} className={line('block')}><Ban size={20} /><span>{t('block')}{sure === 'block' && <span className="block text-[13px] leading-tight font-medium">{t('blockNote')}</span>}</span></button>}
        {me?.admin && <><button onClick={() => twice('ban', () => { say({ t: 'ban', uid: id, on: true }); close(); })} className={line('ban')}><ShieldBan size={20} />{t('aBan')}</button><button onClick={() => twice('rm', () => { say({ t: 'removeUser', uid: id }); close(); })} className={line('rm')}><UserMinus size={20} />{t(sure === 'rm' ? 'sureRemove' : 'removeUser')}</button></>}
      </div>
    </Sheet>
  );
}
