import { useEffect, useState } from 'react';
import { AtSign, Bell, Gamepad2, Heart, Megaphone, MessageCircle, Reply, Swords, ThumbsUp, UserPlus, Users } from 'lucide-react';
import { noteOpen, noteText, openTarget, say, set, useStore } from './store';
import { age, t } from './i18n';
import { Avatar, Empty, PageView, cx } from './ui';
import { RelButton } from './Friends';

const ICON = { like: [Heart, '#f0335f'], comment: [MessageCircle, '#2b97ff'], reply: [Reply, '#2b97ff'], clike: [ThumbsUp, '#f0335f'], tag: [AtSign, '#8f5bff'], ctag: [AtSign, '#8f5bff'], request: [UserPlus, '#8f5bff'], friend: [Users, '#27c587'], take: [Swords, '#ff8a3d'], invite: [Gamepad2, '#1ea97c'], group: [Users, '#2b97ff'], news: [Megaphone, '#e0a21e'] } as const;
export function Notes() {
  const { notes, users, skew, link, rels } = useStore(s => s), [now] = useState(() => new Set(notes.filter(n => !n.seen).map(n => n.id)));
  useEffect(() => { if (link === 'on' && notes.some(n => !n.seen) && say({ t: 'seen' })) set({ notes: notes.map(n => ({ ...n, seen: true })) }); }, [notes, link]);
  return (
    <PageView title={t('notes')}>{notes.length ? <ul className="box divide-y divide-line overflow-hidden">{notes.map(n => {
      const [I, c] = ICON[n.kind], u = n.from ? users[n.from] : null;
      return <li key={n.id} className={cx('flex items-center gap-2 px-3.5 py-3', now.has(n.id) && 'bg-acc/10')}><button onClick={() => n.kind !== 'news' && openTarget(noteOpen(n))} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="relative shrink-0"><Avatar u={u} size={48} /><span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full text-white ring-2 ring-s1" style={{ background: c }}><I size={13} strokeWidth={2.6} /></span></span>
        <span className="min-w-0"><span className={cx('leading-snug', n.kind === 'news' ? 'whitespace-pre-wrap' : 'line-clamp-3')}><b className="font-bold">{u?.name ?? 'Plaxo'}</b> {noteText(n)}</span><span className="mt-0.5 block text-[13px] text-mute">{age(n.at, Date.now() + skew)}</span></span></button>{n.kind === 'request' && n.from && rels[n.from] === 'in' && <RelButton id={n.from} />}</li>;
    })}</ul> : <Empty icon={<Bell size={21} />}>{t('noNotes')}</Empty>}</PageView>
  );
}
