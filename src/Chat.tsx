import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, Gamepad2, Phone, PhoneMissed, SendHorizontal, Users, Video } from 'lucide-react';
import { GROUP, dmId, type Msg } from '../shared/protocol';
import { joinRoom, markRead, people, preview, say, sendText, set, startCall, unread, useStore } from './store';
import { clock, day, num, t } from './i18n';
import { sfx } from './sound';
import { Avatar, Btn, Icon, Stack, cx } from './ui';
import { statusText } from './Friends';

const other = (conv: string, me: string) => conv.split(':').find(x => x !== me)!;
const when = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? clock(at) : day(at));
const GroupIcon = ({ size }: { size: number }) => <span className="grid shrink-0 place-items-center rounded-full bg-acc text-on" style={{ width: size, height: size }}><Users size={size * 0.46} /></span>;

export function Inbox() {
  const s = useStore(x => x), last = (c: string) => s.msgs[c]?.at(-1), all = people(s);
  const dms = Object.keys(s.msgs).filter(c => c !== GROUP && s.users[other(c, s.me)] && last(c)).sort((a, b) => last(b)!.at - last(a)!.at);
  const Row = ({ conv }: { conv: string }) => {
    const u = conv === GROUP ? null : s.users[other(conv, s.me)], m = last(conv), n = unread(s, conv), ty = s.typing[conv], typing = ty && Date.now() - ty.at < 4000;
    return (
      <li><button onClick={() => openIt(conv)} className="tapp flex w-full items-center gap-3.5 py-3 text-left">{u ? <Avatar u={u} size={54} dot /> : <GroupIcon size={54} />}
        <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><b className="truncate text-[17px] leading-tight font-semibold">{u?.name ?? t('everyoneChat')}</b>{m && <span className={cx('shrink-0 text-[13px]', n ? 'font-semibold text-acc' : 'text-mute')}>{when(m.at)}</span>}</span>
          <span className="mt-0.5 flex items-center gap-2"><span className={cx('min-w-0 flex-1 truncate text-[15px]', typing ? 'text-good' : n ? 'font-semibold' : 'text-mute')}>{typing ? t('typing') : m ? `${m.from === s.me ? t('youC') : !u ? `${s.users[m.from]?.name ?? ''}: ` : ''}${m.kind === 'invite' && m.from === s.me ? t('youInvited') : preview(m)}` : t('noMsgs')}</span>{n > 0 && <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-acc px-1.5 text-[13px] leading-none font-bold text-on">{num(n)}</span>}</span></span></button></li>
    );
  };
  const openIt = (conv: string) => { set({ chat: conv }); markRead(conv); };
  return (
    <div className="top mx-auto max-w-lg px-5 [--pt:18px]"><h1 className="title mb-4 text-3xl">{t('inbox')}</h1>
      {all.length > 0 && <div className="noscroll -mx-5 mb-3 flex gap-4 overflow-x-auto px-5 pb-1">{all.map(u => <button key={u.id} onClick={() => openIt(dmId(s.me, u.id))} className="tapp w-16 shrink-0 text-center"><Avatar u={u} size={58} dot className="mx-auto" /><span className="mt-1 block truncate text-[13px] text-mute">{u.name}</span></button>)}</div>}
      <ul className="divide-y divide-line"><Row conv={GROUP} />{dms.map(c => <Row key={c} conv={c} />)}</ul>
    </div>
  );
}

export function Chat({ conv }: { conv: string }) {
  const s = useStore(x => x), list = s.msgs[conv] ?? [], u = conv === GROUP ? null : s.users[other(conv, s.me)], [text, setText] = useState(''), box = useRef<HTMLDivElement>(null), far = useRef<number | null>(null), sentTyping = useRef(0), [, tick] = useState(0);
  const ty = s.typing[conv], typing = ty && Date.now() - ty.at < 4000 ? s.users[ty.uid] : null, all = Object.values(s.users);
  const seen = u ? s.reads[conv]?.[u.id] ?? 0 : 0, lastMine = list.findLast(m => m.from === s.me && m.id > 0 && m.kind === 'text')?.id;
  useEffect(() => { markRead(conv); }, [conv, list.length]);
  useEffect(() => { const i = setTimeout(() => tick(x => x + 1), 4100); return () => clearTimeout(i); }, [ty]);
  // New message: go to the end. Older ones loaded above: stay where you were reading.
  useLayoutEffect(() => { const b = box.current!; if (far.current !== null) { b.scrollTop = b.scrollHeight - far.current; far.current = null; } else b.scrollTop = b.scrollHeight; }, [list.length, !!typing]);
  const more = () => { const b = box.current!; if (b.scrollTop < 60 && far.current === null && !s.ended[conv] && list[0]?.id > 0 && list.length >= 30) { far.current = b.scrollHeight - b.scrollTop; if (!say({ t: 'history', conv, before: list[0].id })) far.current = null; } };
  const send = (e?: React.FormEvent) => { e?.preventDefault(); const x = text.trim(); if (!x) return; if (sendText(conv, x)) { setText(''); sfx('tap', 0.6, 1.3); } };
  return (
    <div className="page fixed inset-0 z-30 flex flex-col bg-bg">
      <header className="top flex items-center gap-2.5 border-b border-line bg-s1 px-2 pb-2.5 [--pt:10px]">
        <Icon label={t('back')} onClick={() => set({ chat: null })}><ArrowLeft size={23} /></Icon>
        <button disabled={!u} onClick={() => u && set({ person: u.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">{u ? <Avatar u={u} size={44} dot /> : <GroupIcon size={44} />}<span className="min-w-0"><b className="block truncate text-lg leading-tight font-semibold">{u?.name ?? t('everyoneChat')}</b><span className={cx('block truncate text-sm', (typing || u?.online) ? 'text-good' : 'text-mute')}>{typing ? (u ? t('typing') : t('xTyping', typing.name)) : u ? statusText(u) : t('membersN', num(all.length))}</span></span></button>
        {u ? <><Icon label={t('voiceCall')} onClick={() => startCall(u.id, false)} className="bg-s2"><Phone size={20} /></Icon><Icon label={t('videoCall')} onClick={() => startCall(u.id, true)} className="bg-s2"><Video size={21} /></Icon></> : <Stack users={all} size={28} max={3} />}
      </header>
      <div ref={box} onScroll={more} className="noscroll min-h-0 flex-1 overflow-y-auto"><div className="mx-auto flex min-h-full max-w-2xl flex-col justify-end px-3.5 py-4">
        {!list.length && <p className="m-auto text-mute">{t('noMsgs')}</p>}
        {list.map((m, i) => <Bubble key={m.cid ?? m.id} m={m} prev={list[i - 1]} next={list[i + 1]} mine={m.from === s.me} group={!u} state={m.id < 0 ? 'wait' : m.id === lastMine && u ? (seen >= m.id ? 'seen' : 'sent') : null} />)}
        {typing && <div className="mt-2 flex items-center gap-2"><Avatar u={typing} size={28} /><span className="flex gap-1 rounded-2xl bg-s2 px-3.5 py-3">{[0, 1, 2].map(i => <span key={i} className="live size-2 rounded-full bg-mute" style={{ animationDelay: `${i * 0.2}s` }} />)}</span></div>}
      </div></div>
      <form onSubmit={send} className="bottom border-t border-line bg-s1 px-3 pt-2.5 [--pb:10px]"><div className="mx-auto flex max-w-2xl items-end gap-2.5">
        <textarea aria-label={t('typeMsg')} rows={1} value={text} maxLength={2000} placeholder={t('typeMsg')} className="noscroll field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl bg-s2 px-4.5 py-3 leading-snug outline-none"
          onChange={e => { setText(e.target.value); if (Date.now() - sentTyping.current > 2500 && s.link === 'on') { sentTyping.current = Date.now(); say({ t: 'typing', conv }); } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(hover: hover)').matches) send(e); }} />
        <button aria-label={t('send')} disabled={!text.trim()} className="btn main size-12 min-h-0 shrink-0 rounded-full! p-0"><SendHorizontal size={21} /></button></div></form>
    </div>
  );
}
function Bubble({ m, prev, next, mine, group, state }: { m: Msg; prev?: Msg; next?: Msg; mine: boolean; group: boolean; state: 'wait' | 'sent' | 'seen' | null }) {
  const from = useStore(s => s.users[m.from]), newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString(), joined = !newDay && prev?.from === m.from && prev.kind === 'text' && m.at - prev.at < 3e5, end = !(next && next.from === m.from && next.kind === 'text' && next.at - m.at < 3e5);
  const secs = +m.text || 0;
  const body = m.kind === 'call' || m.kind === 'missed'
    ? <p className="mx-auto my-2 flex items-center gap-2 rounded-full bg-s1 px-4 py-1.5 text-sm text-mute">{m.kind === 'missed' ? <PhoneMissed size={16} className="text-bad" /> : <Phone size={16} />}{m.kind === 'missed' ? t('missed') : `${t('callDone')}, ${secs >= 60 ? t('mins', num(Math.floor(secs / 60))) : ''}${t('secs2', num(secs % 60))}`}</p>
    : <div className={cx('flex max-w-[82%] items-end gap-2', mine ? 'self-end' : 'self-start', joined ? 'mt-0.5' : 'mt-2.5')}>
      {group && !mine && <span className="w-7 shrink-0">{end && <Avatar u={from} size={28} />}</span>}
      <div className="min-w-0">{group && !mine && !joined && <p className="mb-0.5 ml-3 text-[13px] font-semibold text-mute">{from?.name}</p>}
        {m.kind === 'invite' ? <div className="r w-60 bg-s2 p-4"><p className="flex items-center gap-2.5 font-bold"><Gamepad2 size={22} className="text-acc" />{t('inviteCard')}</p><p className="mt-0.5 mb-3 text-sm text-mute">{t('code')} {num(m.text)}</p><Btn className="min-h-10 w-full" onClick={() => joinRoom(m.text)}>{t('takeSeat')}</Btn></div>
          : <p className={cx('w-fit px-4 py-2.5 leading-snug wrap-anywhere whitespace-pre-wrap', mine ? 'ml-auto bg-acc text-on' : 'bg-s2', 'rounded-[20px]', mine ? cx(joined && 'rounded-tr-md', !end && 'rounded-br-md') : cx(joined && 'rounded-tl-md', !end && 'rounded-bl-md'))}>{m.text}</p>}
        {(end || state) && <p className={cx('mt-1 flex items-center gap-1 text-xs text-mute', mine ? 'justify-end' : 'ml-3')}>{clock(m.at)}{state === 'seen' ? <CheckCheck size={15} className="text-acc" aria-label={t('seen')} /> : state === 'sent' ? <Check size={15} aria-label={t('sent')} /> : null}</p>}</div>
    </div>;
  return <>{newDay && <p className="mx-auto mt-3 mb-1 rounded-full bg-s1 px-3.5 py-1 text-[13px] font-medium text-mute">{day(m.at)}</p>}{body}</>;
}
