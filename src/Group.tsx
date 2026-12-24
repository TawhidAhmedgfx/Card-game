import { useState } from 'react';
import { Ban, Check, LogOut, MessageCircle, PencilLine, Plus, ShieldCheck, ShieldMinus, UserMinus } from 'lucide-react';
import { nameIn, people, say, set, useStore } from './store';
import { num, t } from './i18n';
import { sfx } from './sound';
import { Avatar, Btn, GroupPic, Head, PageView, PicButton, Pill, Sheet, cx } from './ui';
import { Crop, choosePicture } from './Crop';

const input = 'rk h-13 w-full bg-s2 px-4.5 text-lg outline-none focus:ring-2 focus:ring-acc';
function Choose({ ids, chosen, onChange }: { ids: string[]; chosen: string[]; onChange: (x: string[]) => void }) {
  const users = useStore(s => s.users);
  return <ul className="box divide-y divide-line px-3.5">{ids.map(u => { const on = chosen.includes(u); return <li key={u}><button type="button" role="checkbox" aria-checked={on} aria-label={users[u]?.name} onClick={() => { sfx('tap', 0.7); onChange(on ? chosen.filter(x => x !== u) : [...chosen, u]); }} className="flex min-h-16 w-full items-center gap-3 text-left"><Avatar u={users[u]} size={44} dot /><span className="min-w-0 flex-1 truncate font-semibold">{users[u]?.name}</span><span className={cx('grid size-7 shrink-0 place-items-center rounded-full', on ? 'bg-acc text-on' : 'ring-2 ring-line ring-inset')}>{on && <Check size={17} strokeWidth={3} />}</span></button></li>; })}</ul>;
}
export function NewGroup() {
  const s = useStore(x => x), all = people(s).map(u => u.id), [name, setName] = useState(''), [who, setWho] = useState<string[]>([]);
  return (
    <PageView title={t('newGroup')}><form className="space-y-5" onSubmit={e => { e.preventDefault(); say({ t: 'newGroup', name: name.trim(), uids: who }); }}>
      <label className="block"><span className="mb-1.5 block font-semibold">{t('groupName')}</span><input value={name} onChange={e => setName(e.target.value)} maxLength={40} required minLength={2} className={cx(input, 'bg-s1!')} /></label>
      <section><h2 className="mb-2 font-semibold">{t('chooseMembers')} {who.length > 0 && `(${num(who.length)})`}</h2>{all.length ? <Choose ids={all} chosen={who} onChange={setWho} /> : <p className="box p-4 text-mute">{t('noFriends')}</p>}</section>
      <Btn className="min-h-13 w-full text-lg" disabled={name.trim().length < 2 || !who.length}>{t('makeGroup')}</Btn></form></PageView>
  );
}
export function NickSheet({ conv, people: ids, onClose }: { conv: string; people: string[]; onClose: () => void }) {
  const s = useStore(x => x), [uid, setUid] = useState(ids[0]), [name, setName] = useState(s.nicks[`${conv}|${ids[0]}`] ?? '');
  return <Sheet title={t('nickname')} onClose={onClose}><form className="space-y-4" onSubmit={e => { e.preventDefault(); say({ t: 'nick', conv, uid, name: name.trim() }); onClose(); }}>
    {ids.length > 1 && <div className="flex gap-2.5">{ids.map(u => <button key={u} type="button" aria-pressed={u === uid} onClick={() => { setUid(u); setName(s.nicks[`${conv}|${u}`] ?? ''); }} className={cx('flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-s2 p-2.5 text-left font-semibold', u === uid && 'outline-3 outline-acc')}><Avatar u={s.users[u]} size={34} /><span className="truncate">{u === s.me ? t('you') : s.users[u]?.name}</span></button>)}</div>}
    <input value={name} onChange={e => setName(e.target.value)} maxLength={24} aria-label={t('nickname')} placeholder={s.users[uid]?.name} className={input} /><p className="text-sm leading-snug text-mute">{t('nickNote')}</p><Btn className="min-h-13 w-full">{t('save')}</Btn></form></Sheet>;
}
/** Everything about a group: picture, name, members and what its admins may do. */
export function GroupPage({ id }: { id: string }) {
  const s = useStore(x => x), g = s.groups[id], [name, setName] = useState<string | null>(null), [file, setFile] = useState<File | null>(null), [who, setWho] = useState<string | null>(null), [nick, setNick] = useState<string | null>(null), [adding, setAdding] = useState<string[] | null>(null), [leave, setLeave] = useState(false);
  if (!g) return null;
  const boss = !!g.members.find(m => m.uid === s.me)?.admin, owner = g.owner === s.me, target = g.members.find(m => m.uid === who), free = people(s).map(u => u.id).filter(u => !g.members.some(m => m.uid === u) && !g.banned.includes(u)), row = 'flex min-h-14 w-full items-center gap-3.5 text-left font-semibold';
  return (
    <PageView title={t('groupInfo')}>
      <div className="flex flex-col items-center text-center">{boss ? <PicButton label={t('groupPhoto')} onClick={() => choosePicture(setFile)}><GroupPic g={g} size={112} /></PicButton> : <GroupPic g={g} size={112} />}
        <h2 className="title mt-3 text-2xl wrap-anywhere">{g.name}</h2><p className="text-mute">{t('membersN', num(g.members.length))}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">{boss && <Pill icon={<PencilLine size={17} />} onClick={() => setName(g.name)}>{t('groupName')}</Pill>}<Pill icon={<Plus size={18} />} onClick={() => setAdding([])} on>{t('addMembers')}</Pill></div></div>
      <section className="mt-7"><Head>{t('members')}</Head><ul className="box divide-y divide-line px-3.5">{g.members.map(m => { const u = s.users[m.uid]; return <li key={m.uid}><button aria-label={u?.name} onClick={() => { sfx('tap', 0.7); setWho(m.uid); }} className="flex min-h-16 w-full items-center gap-3 text-left"><Avatar u={u} size={44} dot /><span className="min-w-0 flex-1"><span className="block truncate leading-tight font-semibold">{nameIn(s, id, m.uid)}{m.uid === s.me && ` (${t('you')})`}</span>{s.nicks[`${id}|${m.uid}`] && <span className="block truncate text-sm text-mute">{u?.name}</span>}</span>{m.admin && <span className="shrink-0 rounded-full bg-acc/20 px-2.5 py-1 text-[13px] leading-none font-semibold text-acc">{t('adminT')}</span>}</button></li>; })}</ul></section>
      {boss && g.banned.length > 0 && <section className="mt-6"><Head>{t('bannedL')}</Head><ul className="box divide-y divide-line px-3.5">{g.banned.map(u => <li key={u} className="flex min-h-15 items-center gap-3"><Avatar u={s.users[u]} size={40} /><span className="min-w-0 flex-1 truncate font-medium">{s.users[u]?.name}</span><Btn kind="soft" className="min-h-10 px-3.5" onClick={() => say({ t: 'groupUnban', id, uid: u })}>{t('unbanG')}</Btn></li>)}</ul></section>}
      <Btn kind="soft" className="mt-7 w-full text-bad!" onClick={() => setLeave(true)}><LogOut size={19} />{t('leaveG')}</Btn>
      {name !== null && <Sheet title={t('groupName')} onClose={() => setName(null)}><form className="space-y-4" onSubmit={e => { e.preventDefault(); say({ t: 'groupName', id, name: name.trim() }); setName(null); }}><input value={name} onChange={e => setName(e.target.value)} maxLength={40} aria-label={t('groupName')} className={input} /><Btn className="min-h-13 w-full" disabled={name.trim().length < 2}>{t('save')}</Btn></form></Sheet>}
      {adding && <Sheet title={t('addMembers')} onClose={() => setAdding(null)}>{free.length ? <div className="space-y-4"><Choose ids={free} chosen={adding} onChange={setAdding} /><Btn className="min-h-13 w-full" disabled={!adding.length} onClick={() => { say({ t: 'groupAdd', id, uids: adding }); setAdding(null); }}>{t('add')}</Btn></div> : <p className="text-mute">{t('nobodyLeft')}</p>}</Sheet>}
      {leave && <Sheet title={t('leaveGQ')} onClose={() => setLeave(false)}><div className="flex gap-3"><Btn kind="soft" className="flex-1" onClick={() => setLeave(false)}>{t('stay')}</Btn><Btn kind="bad" className="flex-1" onClick={() => { say({ t: 'groupLeave', id }); setLeave(false); }}>{t('leaveG')}</Btn></div></Sheet>}
      {target && <Sheet title={nameIn(s, id, target.uid)} onClose={() => setWho(null)}><div className="divide-y divide-line">
        {target.uid !== s.me && <button className={row} onClick={() => { setWho(null); set({ person: target.uid }); }}><MessageCircle size={20} />{t('profile')}</button>}
        <button className={row} onClick={() => { setNick(target.uid); setWho(null); }}><PencilLine size={20} />{t('nickname')}</button>
        {owner && target.uid !== s.me && <button className={row} onClick={() => { say({ t: 'groupAdmin', id, uid: target.uid, on: !target.admin }); setWho(null); }}>{target.admin ? <ShieldMinus size={20} /> : <ShieldCheck size={20} />}{t(target.admin ? 'unAdmin' : 'makeAdmin')}</button>}
        {boss && target.uid !== s.me && target.uid !== g.owner && <><button className={cx(row, 'text-bad')} onClick={() => { say({ t: 'groupKick', id, uid: target.uid, ban: false }); setWho(null); }}><UserMinus size={20} />{t('kickG')}</button><button className={cx(row, 'text-bad')} onClick={() => { say({ t: 'groupKick', id, uid: target.uid, ban: true }); setWho(null); }}><Ban size={20} />{t('banG')}</button></>}</div></Sheet>}
      {nick && <NickSheet conv={id} people={[nick]} onClose={() => setNick(null)} />}{file && <Crop file={file} to={`/api/group-photo?id=${encodeURIComponent(id)}`} onClose={() => setFile(null)} />}
    </PageView>
  );
}
