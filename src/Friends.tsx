import { useState } from 'react';
import { Gamepad2, MessageCircle, Phone, Search, Trophy, UserMinus, UserPlus, Users, Video } from 'lucide-react';
import { dmId, type Match, type Stat, type User } from '../shared/protocol';
import { GAMES } from '../shared/table';
import { get, openChat, people, say, set, startCall, toast, useStore } from './store';
import { ago, monthYear, num, pick, t } from './i18n';
import { Avatar, Btn, Crown, Empty, Icon, Pick, Sheet, cx } from './ui';
import { StatGrid, statOf } from './Me';

export async function invite() {
  const { server, code } = get(), text = t('inviteText', `${server}/app`, code ?? '…');
  try { if (navigator.share) return void (await navigator.share({ text })); } catch (e) { if ((e as Error).name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { toast(text); }
}
export const statusText = (u: User) => (u.playing ? t('playingX', pick(GAMES[u.playing].name)) : u.online ? t('onlineNow') : ago(u.lastSeen, Date.now() + get().skew));

/** Wins decide the order. In a tie, fewer matches played comes first. */
export function ranking(users: Record<string, User>, stats: Stat[], matches: Match[], week: boolean) {
  const at = Date.now() - 7 * 864e5, row = new Map<string, { uid: string; won: number; played: number }>();
  const add = (uid: string, won: number, played: number) => { const r = row.get(uid) ?? { uid, won: 0, played: 0 }; r.won += won; r.played += played; row.set(uid, r); };
  if (week) for (const m of matches) { if (m.at > at) m.rows.forEach((r, i) => r.uid && add(r.uid, +(i < m.winners), 1)); }
  else for (const s of stats) add(s.uid, s.won, s.played);
  return [...row.values()].filter(r => users[r.uid] && r.played).sort((a, b) => b.won - a.won || a.played - b.played);
}
export function Friends() {
  const s = useStore(x => x), [view, setView] = useState<'all' | 'board'>('all'), [week, setWeek] = useState<'week' | 'all'>('week'), [q, setQ] = useState('');
  const all = people(s), list = all.filter(u => u.name.toLowerCase().includes(q.trim().toLowerCase())), board = ranking(s.users, s.stats, s.matches, week === 'week');
  return (
    <div className="top mx-auto max-w-lg px-5 [--pt:18px]">
      <div className="mb-4 flex items-center justify-between"><h1 className="title text-3xl">{t(view === 'all' ? 'friends' : 'board')}</h1><Icon label={t('invite')} onClick={invite} className="bg-s1"><UserPlus size={21} /></Icon></div>
      <Pick value={view} options={[['all', t('everyone')], ['board', t('board')]]} onChange={setView} />
      {view === 'all' ? <>
        {all.length > 5 && <label className="rk mt-4 flex h-12 items-center gap-3 bg-s1 px-4.5 text-mute"><Search size={20} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} className="h-full flex-1 bg-transparent text-ink outline-none" /></label>}
        <div className="mt-4">{all.length ? <ul className="box divide-y divide-line px-4">{list.map(u => (
          <li key={u.id} className="flex items-center gap-3 py-2.5"><button onClick={() => set({ person: u.id })} className="flex min-w-0 flex-1 items-center gap-3.5 text-left"><Avatar u={u} size={50} dot /><span className="min-w-0"><span className="block truncate text-[17px] leading-tight font-semibold">{u.name}</span><span className={cx('block truncate text-sm', u.online ? 'text-good' : 'text-mute')}>{statusText(u)}</span></span></button>
            <Icon label={t('message')} onClick={() => openChat(dmId(s.me, u.id))} className="bg-s2"><MessageCircle size={20} /></Icon><Icon label={t('voiceCall')} onClick={() => startCall(u.id, false)} className="bg-s2"><Phone size={19} /></Icon></li>))}</ul>
          : <Empty icon={<Users size={21} />}>{t('noFriends')}</Empty>}</div>
        <Btn className="mt-4 w-full" onClick={invite}><UserPlus size={19} />{t('invite')}</Btn>
      </> : <div className="mt-4">
        <div className="mx-auto mb-5 w-64"><Pick value={week} options={[['week', t('week')], ['all', t('allTime')]]} onChange={setWeek} /></div>
        {board.length ? <><Podium rows={board.slice(0, 3)} /><ol className="box relative divide-y divide-line px-4">{board.map((r, i) => (
          <li key={r.uid} className={cx(i < 3 && 'hidden')}><button onClick={() => r.uid !== s.me && set({ person: r.uid })} className="flex w-full items-center gap-3.5 py-2.5 text-left"><b className="w-6 text-center text-mute">{num(i + 1)}</b><Avatar u={s.users[r.uid]} size={42} /><span className={cx('min-w-0 flex-1 truncate font-semibold', r.uid === s.me && 'text-acc')}>{s.users[r.uid].name}</span><span className="text-right leading-tight"><b className="block">{t('winsN', num(r.won))}</b><span className="text-[13px] text-mute">{t('matchesN', num(r.played))}</span></span></button></li>))}
        </ol></> : <Empty icon={<Trophy size={21} />}>{t('noBoard')}</Empty>}
      </div>}
    </div>
  );
}
function Podium({ rows }: { rows: { uid: string; won: number; played: number }[] }) {
  const users = useStore(s => s.users), H = [132, 98, 74], order = [1, 0, 2];
  return <div className="r mb-4 overflow-hidden px-4 pt-9" style={{ background: 'linear-gradient(165deg, color-mix(in srgb, var(--acc) 82%, #fff), var(--acc) 40%, color-mix(in srgb, var(--acc) 60%, #000))' }}><div className="flex items-end justify-center gap-2.5">{order.map(i => {
    const r = rows[i]; if (!r) return <span key={i} className="flex-1" />;
    return <button key={i} onClick={() => r.uid !== get().me && set({ person: r.uid })} className="tapp relative min-w-0 flex-1 text-center text-on">{i === 0 && <span className="absolute -top-6 left-1/2 z-10 -translate-x-1/2"><Crown size={34} /></span>}<Avatar u={users[r.uid]} size={i ? 56 : 72} className="mx-auto ring-3 ring-white/85 rounded-full" /><b className="mt-1.5 block truncate leading-tight">{users[r.uid].name}</b><span className="block text-sm opacity-90">{t('winsN', num(r.won))}</span>
      <span className="title mt-2 grid place-items-start justify-center pt-3 text-5xl" style={{ height: H[i], background: 'linear-gradient(rgb(255 255 255 / .34), rgb(255 255 255 / .06))', borderRadius: '10px 10px 0 0', boxShadow: 'inset 0 2px 0 rgb(255 255 255 / .5)' }}>{num(i + 1)}</span></button>;
  })}</div></div>;
}
export function Person({ id }: { id: string }) {
  const s = useStore(x => x), u = s.users[id], me = s.users[s.me], [sure, setSure] = useState(false), close = () => set({ person: null });
  if (!u) return null;
  return (
    <Sheet title={t('profile')} onClose={close}>
      <div className="text-center"><Avatar u={u} size={104} dot className="mx-auto" /><h3 className="title mt-3 text-2xl">{u.name}</h3><p className={cx('mt-0.5', u.online ? 'text-good' : 'text-mute')}>{statusText(u)}</p>{u.bio && <p className="mt-2 leading-snug">{u.bio}</p>}<p className="mt-1 text-sm text-mute">{t('since', monthYear(u.joined))}</p></div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">{([[MessageCircle, t('message'), () => openChat(dmId(s.me, id))], [Phone, t('voiceCall'), () => startCall(id, false)], [Video, t('videoCall'), () => startCall(id, true)]] as const).map(([I, label, go]) => <button key={label} onClick={go} className="tapp r flex h-20 flex-col items-center justify-center gap-1.5 bg-s2 text-sm font-semibold"><I size={23} className="text-acc" />{label}</button>)}</div>
      {s.room && !s.practice && !s.room.seats.some(x => x.uid === id) && <Btn className="mt-3 w-full" onClick={() => { if (say({ t: 'invite', uid: id })) { toast(t('invited', u.name)); close(); } }}><Gamepad2 size={20} />{t('toMyTable')}</Btn>}
      <div className="mt-4"><StatGrid s={statOf(s.stats, id)} dim /></div>
      {me?.admin && <Btn kind={sure ? 'bad' : 'soft'} className={cx('mt-4 w-full', !sure && 'text-bad!')} onClick={() => { if (!sure) return setSure(true); say({ t: 'removeUser', uid: id }); close(); }}><UserMinus size={19} />{t(sure ? 'sureRemove' : 'removeUser')}</Btn>}
    </Sheet>
  );
}
