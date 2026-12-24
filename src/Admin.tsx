import { useEffect, useState } from 'react';
import { Eye, HardDrive, Megaphone, MessageSquareText, Search, ShieldBan, Trash2, Users, Wifi } from 'lucide-react';
import { get, go, say, set, toast, useStore, watchRoom } from './store';
import { num, t } from './i18n';
import { Avatar, Btn, Head, PageView, Pill, Stack, Switch } from './ui';
import { GameArt, gameName } from './Games';
import { PostCard } from './Feed';

/** Only for the owner of the app. The server checks every one of these again. */
export function Admin() {
  const { admin: a, link, users } = useStore(s => s), [code, setCode] = useState(''), [news, setNews] = useState(''), field = 'min-h-12 w-full rounded-2xl bg-s2 px-4 py-3 leading-snug outline-none focus:ring-2 focus:ring-acc';
  useEffect(() => { if (link === 'on') say({ t: 'admin' }); }, [link]);
  useEffect(() => { if (a) { setCode(a.code); set({ posts: { ...get().posts, ...Object.fromEntries(a.reports.map(r => [r.post.id, r.post])) } }); } }, [a]);
  if (!a) return <PageView title={t('ownerT')}><div className="box h-60 animate-pulse" /></PageView>;
  const tiles = [[Users, '#8f5bff', t('aPeople'), num(a.people)], [Wifi, '#27c587', t('onlineNow'), num(a.online)], [MessageSquareText, '#2b97ff', t('aPosts'), num(a.posts)], [HardDrive, '#ff8a3d', t('aSize'), `${num((a.size / 1048576).toFixed(1))} MB`]] as const;
  return (
    <PageView title={t('ownerT')}>
      <div className="space-y-7"><p className="text-mute">{t('ownerNote')}</p>
        <div className="grid grid-cols-2 gap-2.5">{tiles.map(([I, c, label, v]) => <div key={label} className="box flex min-w-0 items-center gap-3 p-3.5"><I size={25} color={c} className="shrink-0" /><span className="min-w-0"><b className="title block truncate text-xl">{v}</b><span className="block truncate text-[13px] text-mute">{label}</span></span></div>)}</div>
        <section><Head>{t('aTables')}</Head>{a.rooms.length ? <ul className="box divide-y divide-line px-3.5">{a.rooms.map(r => <li key={r.code} className="flex flex-wrap items-center gap-3 py-3"><GameArt id={r.game} className="size-12 shrink-0 rounded-xl" /><span className="min-w-28 flex-1 leading-tight"><b className="block font-bold">{gameName(r.game)}, {num(r.code)}</b><Stack users={r.uids.map(u => (u ? users[u] : null))} size={24} max={5} /></span><span className="flex gap-2"><Btn kind="soft" className="min-h-10 px-3.5" onClick={() => watchRoom(r.code)}><Eye size={18} />{t('watch')}</Btn><Btn kind="bad" className="min-h-10 px-3.5" onClick={() => { say({ t: 'closeTable', code: r.code }); setTimeout(() => say({ t: 'admin' }), 300); }}>{t('aClose')}</Btn></span></li>)}</ul> : <p className="box p-4 text-mute">{t('noLive')}</p>}</section>
        <section><Head>{t('aReports')}</Head>{a.reports.length ? <div className="space-y-4">{a.reports.map(r => <div key={r.post.id}><PostCard id={r.post.id} /><div className="mt-2 flex items-center gap-2.5"><span className="flex-1 text-sm text-bad">{t('reportsN', num(r.n))}</span><Btn kind="soft" className="min-h-10 px-3.5" onClick={() => say({ t: 'clearReport', id: r.post.id })}>{t('aClear')}</Btn><Btn kind="bad" className="min-h-10 px-3.5" onClick={() => { say({ t: 'unpost', id: r.post.id }); setTimeout(() => say({ t: 'admin' }), 300); }}><Trash2 size={17} />{t('delPost')}</Btn></div></div>)}</div> : <p className="box p-4 text-mute">{t('emptyL')}</p>}</section>
        <section><Head>{t('aBan')}</Head><Pill icon={<Search size={18} />} onClick={() => go({ k: 'find' })} on>{t('find')}</Pill>{a.banned.length > 0 && <ul className="box mt-3 divide-y divide-line px-3.5">{a.banned.map(u => <li key={u.id} className="flex min-h-15 items-center gap-3"><Avatar u={u} size={40} /><span className="min-w-0 flex-1 truncate font-medium">{u.name}</span><Btn kind="soft" className="min-h-10 px-3.5" onClick={() => say({ t: 'ban', uid: u.id, on: false })}><ShieldBan size={17} />{t('aUnban')}</Btn></li>)}</ul>}</section>
        <section className="box px-4 pt-1 pb-4"><Switch on={a.open} onChange={open => { if (!open && code.trim().length < 4) return toast(t('e_code_short'), { bad: true }); say({ t: 'signup', open, code: code.trim() }); }} label={t('aOpen')} note={t('aOpenNote')} /><label className="mt-1 block"><span className="mb-1.5 block text-[15px] font-semibold">{t('aCode')}</span><span className="flex gap-2.5"><input value={code} onChange={e => setCode(e.target.value)} maxLength={24} autoCapitalize="none" className={field} /><Btn className="shrink-0" disabled={code.trim().length < 4 || code.trim() === a.code} onClick={() => say({ t: 'signup', open: a.open, code: code.trim() })}>{t('save')}</Btn></span></label></section>
        <section className="box p-4"><p className="flex items-center gap-2.5 font-semibold"><Megaphone size={20} className="text-gold" />{t('aNews')}</p><p className="mt-0.5 mb-3 text-sm text-mute">{t('aNewsNote')}</p><textarea value={news} onChange={e => setNews(e.target.value)} maxLength={300} rows={3} aria-label={t('aNews')} className={field} /><Btn className="mt-2.5 w-full" disabled={!news.trim()} onClick={() => { if (say({ t: 'news', text: news.trim() })) { setNews(''); toast(t('sent')); } }}>{t('aSend')}</Btn></section>
      </div>
    </PageView>
  );
}
