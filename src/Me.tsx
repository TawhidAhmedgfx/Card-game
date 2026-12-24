import { useState } from 'react';
import { Camera, Crown as CrownIcon, Flame, Gamepad2, Medal, PencilLine, Settings as Gear, Spade, Star, Target, Trash2, Trophy, Users } from 'lucide-react';
import type { Match, Stat } from '../shared/protocol';
import { ApiError, api, go, say, toast, useStore } from './store';
import { DAYS, getLang, monthYear, num, t } from './i18n';
import { Avatar, Btn, COLORS, Head, Icon, Sheet, cx } from './ui';
import { Crop, choosePicture } from './Crop';
import { MatchList } from './Home';
import { FeedList } from './Feed';

export const statOf = (all: Stat[], uid: string) => { const x = all.filter(s => s.uid === uid), played = x.reduce((a, s) => a + s.played, 0), won = x.reduce((a, s) => a + s.won, 0); return { played, won, rate: played ? Math.round((won / played) * 100) : 0, best: Math.max(0, ...x.map(s => s.best)), games: x.filter(s => s.won).length }; };
export function StatGrid({ s, dim }: { s: ReturnType<typeof statOf>; dim?: boolean }) {
  const items = [[Gamepad2, '#4c8dff', t('sMatches'), num(s.played)], [Trophy, '#ffb02e', t('sWins'), num(s.won)], [Target, '#27c587', t('sRate'), `${num(s.rate)}%`], [Flame, '#ff6b4a', t('sStreak'), num(s.best)]] as const;
  return <div className="grid grid-cols-2 gap-2.5">{items.map(([I, c, label, v]) => <div key={label} className={cx('r flex items-center gap-3 p-3.5', dim ? 'bg-s2' : 'bg-s1')}><I size={26} color={c} strokeWidth={2.2} /><span className="min-w-0"><b className="title block text-xl">{v}</b><span className="block truncate text-[13px] leading-tight text-mute">{label}</span></span></div>)}</div>;
}
/** Matches on each of the last seven days. The part you won is brighter. */
function Week({ list, me }: { list: Match[]; me: string }) {
  const mid = new Date(); mid.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => { const a = new Date(mid); a.setDate(a.getDate() - 6 + i); const from = a.getTime(), to = from + 864e5, m = list.filter(x => x.at >= from && x.at < to); return { d: a.getDay(), n: m.length, won: m.filter(x => x.rows.findIndex(r => r.uid === me) < x.winners).length }; });
  const max = Math.max(4, ...days.map(d => d.n));
  return <div className="box p-4"><div className="flex h-32 items-end gap-2">{days.map((d, i) => <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1"><span className="text-[13px] leading-none font-semibold text-mute">{d.n ? num(d.n) : ''}</span><span className="relative w-full max-w-9 overflow-hidden rounded-lg bg-s2" style={{ height: `${Math.max(5, (d.n / max) * 82)}%` }}>{d.n > 0 && <span className="absolute inset-0 bg-acc/35" />}<span className="absolute inset-x-0 bottom-0 bg-acc" style={{ height: `${d.n ? (d.won / d.n) * 100 : 0}%` }} /></span></div>)}</div><div className="mt-2 flex gap-2">{days.map((d, i) => <span key={i} className={cx('flex-1 text-center text-[13px]', i === 6 ? 'font-bold' : 'text-mute')}>{DAYS[getLang()][d.d]}</span>)}</div></div>;
}
export function Me() {
  const s = useStore(x => x), me = s.users[s.me], [edit, setEdit] = useState(false), [file, setFile] = useState<File | null>(null);
  if (!me) return null;
  const st = statOf(s.stats, s.me), mine = s.matches.filter(m => m.rows.some(r => r.uid === s.me)), friends = Object.values(s.rels).filter(x => x === 'friend').length;
  const badges = [[Star, '#ffc145', t('b1'), st.won >= 1], [Medal, '#4c8dff', t('b2'), st.won >= 10], [CrownIcon, '#b45cff', t('b3'), st.won >= 50], [Flame, '#ff6b4a', t('b4'), st.best >= 3], [Users, '#27c587', t('b5'), st.played >= 25], [Spade, '#35dccb', t('b6'), st.games >= 3]] as const;
  return (
    <>
      <section className="relative">
        <div aria-hidden className="absolute inset-x-0 top-0 h-72 overflow-hidden">{me.avatar ? <img src={`${s.server}/api/avatar/${me.id}?v=${me.avatar}`} alt="" className="size-full scale-125 object-cover blur-2xl saturate-150" /> : <div className="size-full" style={{ background: `radial-gradient(80% 90% at 50% 0, ${COLORS[me.color % 8]}, transparent)` }} />}<div className="absolute inset-0" style={{ background: 'linear-gradient(color-mix(in srgb, var(--bg) 25%, transparent), var(--bg))' }} /></div>
        <div className="top relative mx-auto max-w-lg px-5 text-center [--pt:18px]">
          <div className="flex justify-end"><Icon label={t('settings')} onClick={() => go({ k: 'settings' })} className="glass"><Gear size={22} /></Icon></div>
          <button aria-label={t('changePic')} onClick={() => choosePicture(setFile)} className="tapp relative mx-auto -mt-2 block rounded-full"><Avatar u={me} size={116} className="rounded-full ring-4 ring-bg" /><span className="absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-acc text-on ring-4 ring-bg"><Camera size={18} /></span></button>
          <h1 className="title mt-3 text-3xl wrap-anywhere">{me.name}</h1>{me.bio && <p className="mt-1 leading-snug">{me.bio}</p>}<p className="mt-1 text-[15px] text-mute">{t('friendsN', num(friends))}, {t('since', monthYear(me.joined))}</p>
          <Btn kind="soft" className="mt-4 min-h-11" onClick={() => setEdit(true)}><PencilLine size={18} />{t('editProfile')}</Btn>
        </div>
      </section>
      <div className="mx-auto max-w-lg space-y-7 px-5 pt-7">
        <section><Head>{t('stats')}</Head><StatGrid s={st} /></section>
        <section><Head>{t('days')}</Head><Week list={mine} me={s.me} /></section>
        <section><Head>{t('badges')}</Head><div className="grid grid-cols-3 gap-2.5">{badges.map(([I, c, label, got]) => <div key={label} className={cx('box flex flex-col items-center gap-2 px-2 py-4 text-center', !got && 'opacity-45')}><span className="grid size-14 place-items-center" style={{ background: got ? `linear-gradient(160deg, color-mix(in srgb, ${c} 70%, #fff), ${c} 70%)` : 'var(--s2)', clipPath: 'polygon(50% 0, 94% 25%, 94% 75%, 50% 100%, 6% 75%, 6% 25%)' }}><I size={25} color={got ? '#fff' : 'var(--mute)'} strokeWidth={2.3} /></span><span className="text-[13px] leading-tight font-medium">{label}</span></div>)}</div></section>
        {mine.length > 0 && <section><Head>{t('recent')}</Head><MatchList list={mine.slice(0, 5)} focus={s.me} /></section>}
        <section><Head>{t('aPosts')}</Head><FeedList scope={s.me} /></section>
      </div>
      {edit && <EditProfile onClose={() => setEdit(false)} onPicture={setFile} />}{file && <Crop file={file} onClose={() => setFile(null)} />}
    </>
  );
}
function EditProfile({ onClose, onPicture }: { onClose: () => void; onPicture: (f: File) => void }) {
  const me = useStore(s => s.users[s.me]), [name, setName] = useState(me.name), [bio, setBio] = useState(me.bio), [color, setColor] = useState(me.color);
  const input = 'rk h-13 w-full bg-s2 px-4.5 text-lg outline-none focus:ring-2 focus:ring-acc';
  return (
    <Sheet title={t('editProfile')} onClose={onClose}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (say({ t: 'profile', name: name.trim(), bio: bio.trim(), color })) { if (name.trim().length > 1) toast(t('profSaved')); onClose(); } }}>
        <div className="flex items-center gap-4"><Avatar u={{ ...me, color }} size={76} /><div className="flex flex-1 flex-col gap-2"><Btn kind="soft" type="button" className="min-h-11" onClick={() => choosePicture(f => { onClose(); onPicture(f); })}><Camera size={18} />{t('changePic')}</Btn>{me.avatar > 0 && <button type="button" onClick={() => api('/api/avatar/remove', '{}').catch(e => toast((e as ApiError).message, { bad: true }))} className="flex min-h-9 items-center justify-center gap-2 text-[15px] font-semibold text-bad"><Trash2 size={17} />{t('removePic')}</button>}</div></div>
        <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">{t('name')}</span><input value={name} onChange={e => setName(e.target.value)} maxLength={24} required className={input} /></label>
        <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">{t('bio')}</span><input value={bio} onChange={e => setBio(e.target.value)} maxLength={80} placeholder={t('bioHint')} className={input} /></label>
        <div><p className="mb-2 text-[15px] font-semibold">{t('colour')}</p><div className="flex justify-between">{COLORS.map((c, i) => <button key={c} type="button" aria-label={num(i + 1)} aria-pressed={i === color} onClick={() => setColor(i)} className={cx('size-9 rounded-full', i === color && 'ring-3 ring-ink ring-offset-3 ring-offset-s1')} style={{ background: c }} />)}</div></div>
        <Btn className="min-h-13 w-full text-lg">{t('save')}</Btn>
      </form>
    </Sheet>
  );
}
