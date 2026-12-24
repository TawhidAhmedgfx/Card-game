import { isFightCode } from '../shared/jhor/lobby';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, Copy, Gamepad2, Image as ImageIcon, Info, Keyboard, Mic, Pause, PencilLine, Phone, PhoneMissed, Play, SendHorizontal, Smile, Trash2, Users } from 'lucide-react';
import { dmId, isGroup, type Msg } from '../shared/protocol';
import { back, go, infoText, joinRoom, markRead, mayWrite, nameIn, openChat, people, preview, say, sendFile, sendText, set, setAccount, toast, unread, useStore } from './store';
import { clock, day, num, t } from './i18n';
import { fileUrl, mmss, record, shrink, type Recording } from './media';
import { buzz } from './native';
import { sfx } from './sound';
import { Avatar, Btn, GroupPic, Icon, Pill, Sheet, cx } from './ui';
import { CallIcon, RelButton, closed, statusText } from './Friends';
import { NickSheet } from './Group';
import { choosePicture } from './Crop';
import { Viewer } from './Feed';

const other = (conv: string, me: string) => conv.split(':').find(x => x !== me)!;
const when = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? clock(at) : day(at));

export function Inbox() {
  const s = useStore(x => x), last = (c: string) => s.msgs[c]?.at(-1), all = people(s), made = (c: string) => last(c)?.at ?? 0;
  const convs = [...Object.keys(s.groups), ...Object.keys(s.msgs).filter(c => !isGroup(c) && s.users[other(c, s.me)] && last(c))].sort((a, b) => made(b) - made(a));
  return (
    <div className="top mx-auto max-w-lg px-4 [--pt:16px]"><div className="mb-4 flex items-center gap-2"><h1 className="title min-w-0 flex-1 text-3xl">{t('inbox')}</h1><Pill on icon={<Users size={18} />} onClick={() => go({ k: 'newGroup' })}>{t('newGroup')}</Pill></div>
      {all.length > 0 && <div className="noscroll -mx-4 mb-2 flex gap-3.5 overflow-x-auto px-4 pb-1">{all.map(u => <button key={u.id} onClick={() => openChat(dmId(s.me, u.id))} className="tapp w-16 shrink-0 text-center"><Avatar u={u} size={58} dot className="mx-auto" /><span className="mt-1 block truncate text-[13px] text-mute">{u.name}</span></button>)}</div>}
      <ul className="divide-y divide-line">{convs.map(conv => {
        const g = isGroup(conv) ? s.groups[conv] : null, u = g ? null : s.users[other(conv, s.me)], m = last(conv), n = unread(s, conv), ty = s.typing[conv], typing = ty && Date.now() - ty.at < 4000;
        return <li key={conv}><button onClick={() => openChat(conv)} className="tapp flex w-full items-center gap-3.5 py-3 text-left">{u ? <Avatar u={u} size={54} dot /> : <GroupPic g={g} size={54} />}
          <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><b className="truncate text-[17px] leading-tight font-semibold">{g ? g.name : nameIn(s, conv, u!.id)}</b>{m && <span className={cx('shrink-0 text-[13px]', n ? 'font-semibold text-acc' : 'text-mute')}>{when(m.at)}</span>}</span>
            <span className="mt-0.5 flex items-center gap-2"><span className={cx('min-w-0 flex-1 truncate text-[15px]', typing ? 'text-good' : n ? 'font-semibold' : 'text-mute')}>{typing ? t('typing') : m ? `${m.kind === 'info' ? '' : m.from === s.me ? t('youC') : g ? `${nameIn(s, conv, m.from)}: ` : ''}${m.kind === 'invite' && m.from === s.me ? t('youInvited') : preview(m, s)}` : t('noMsgs')}</span>{n > 0 && <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-acc px-1.5 text-[13px] leading-none font-bold text-on">{num(n)}</span>}</span></span></button></li>;
      })}</ul>
      {!convs.length && <p className="box p-6 text-center text-mute">{t('noFriends')}</p>}
    </div>
  );
}

export function Chat({ conv }: { conv: string }) {
  const s = useStore(x => x), list = s.msgs[conv] ?? [], g = isGroup(conv) ? s.groups[conv] : null, u = g || isGroup(conv) ? null : s.users[other(conv, s.me)], ok = mayWrite(s, conv), mineOff = !s.off.chat && !s.account.chat, shut = s.off.chat ? t('chatClosed') : mineOff ? t('myChatOff') : u && closed(s, u, 'chat'), [menu, setMenu] = useState<Msg | null>(null), [nick, setNick] = useState(false);
  const box = useRef<HTMLDivElement>(null), far = useRef<number | null>(null), [, tick] = useState(0), ty = s.typing[conv], typing = ty && Date.now() - ty.at < 4000 ? s.users[ty.uid] : null;
  const seen = u ? s.reads[conv]?.[u.id] ?? 0 : 0, lastMine = list.findLast(m => m.from === s.me && m.id > 0 && ['text', 'image', 'voice'].includes(m.kind))?.id;
  useEffect(() => { markRead(conv); }, [conv, list.length]);
  useEffect(() => { const i = setTimeout(() => tick(x => x + 1), 4100); return () => clearTimeout(i); }, [ty]);
  // New message: go to the end. Older ones loaded above: stay where you were reading.
  useLayoutEffect(() => { const b = box.current!; if (far.current !== null) { b.scrollTop = b.scrollHeight - far.current; far.current = null; } else b.scrollTop = b.scrollHeight; }, [list.length, !!typing]);
  // The keyboard makes the list shorter: keep the newest message in view
  useEffect(() => { const b = box.current!; let h = b.clientHeight; const o = new ResizeObserver(() => { const d = h - b.clientHeight; h = b.clientHeight; if (d) b.scrollTop += d; }); o.observe(b); return () => o.disconnect(); }, []);
  const more = () => { const b = box.current!; if (b.scrollTop < 60 && far.current === null && !s.ended[conv] && list[0]?.id > 0 && list.length >= 30) { far.current = b.scrollHeight - b.scrollTop; if (!say({ t: 'history', conv, before: list[0].id })) far.current = null; } };
  const title = g ? g.name : u ? nameIn(s, conv, u.id) : '';
  return (
    <div className="page sides fixed inset-0 z-30 flex flex-col bg-bg">
      <header className="top border-b border-line bg-s1 pb-2 [--pt:8px]"><div className="mx-auto flex max-w-2xl items-center gap-1.5 px-1.5">
        <Icon label={t('back')} onClick={back}><ArrowLeft size={23} /></Icon>
        <button onClick={() => (g ? go({ k: 'group', id: g.id }) : u && set({ person: u.id }))} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">{u ? <Avatar u={u} size={42} dot /> : <GroupPic g={g} size={42} />}<span className="min-w-0"><b className="block truncate text-lg leading-tight font-semibold">{title}</b><span className={cx('block truncate text-sm', typing || u?.online ? 'text-good' : 'text-mute')}>{typing ? (u ? t('typing') : t('xTyping', nameIn(s, conv, typing.id))) : u ? statusText(u) : t('membersN', num(g?.members.length ?? 0))}</span></span></button>
        {u ? <>{ok && <><CallIcon u={u} /><CallIcon u={u} video /></>}<Icon label={t('nickname')} onClick={() => setNick(true)}><PencilLine size={19} /></Icon></> : g && <Icon label={t('groupInfo')} onClick={() => go({ k: 'group', id: g.id })}><Info size={22} /></Icon>}
      </div></header>
      <div ref={box} onScroll={more} className="noscroll min-h-0 flex-1 overflow-y-auto"><div className="mx-auto flex min-h-full max-w-2xl flex-col justify-end px-3.5 py-4">
        {!list.length && <p className="m-auto text-mute">{t('noMsgs')}</p>}
        {list.map((m, i) => <Bubble key={m.cid ?? m.id} m={m} prev={list[i - 1]} next={list[i + 1]} mine={m.from === s.me} group={!u} state={m.id < 0 ? 'wait' : m.id === lastMine && u ? (seen >= m.id ? 'seen' : 'sent') : null} onMenu={() => { buzz(20); setMenu(m); }} />)}
        {typing && <div className="mt-2 flex items-center gap-2"><Avatar u={typing} size={28} /><span className="flex gap-1 rounded-2xl bg-s2 px-3.5 py-3">{[0, 1, 2].map(i => <span key={i} className="live size-2 rounded-full bg-mute" style={{ animationDelay: `${i * 0.2}s` }} />)}</span></div>}
      </div></div>
      {ok && shut ? <div role="status" className="bottom flex flex-wrap items-center justify-center gap-3 border-t border-line bg-s1 px-4 pt-3 text-center text-mute [--pb:14px]">{shut}{mineOff && <Btn className="min-h-10 px-4" onClick={() => setAccount({ chat: true })}>{t('turnOn')}</Btn>}</div> : ok ? <Writer conv={conv} /> : <div className="bottom border-t border-line bg-s1 px-4 pt-3 [--pb:12px]"><div className="mx-auto max-w-md space-y-2.5 text-center"><p className="text-mute">{u && s.rels[u.id] === 'blocked' ? t('youBlocked') : t('notFriends')}</p>{u && <RelButton id={u.id} big />}</div></div>}
      {menu && <Sheet title={t('message')} onClose={() => setMenu(null)}><div className="divide-y divide-line">
        {menu.kind === 'text' && <button onClick={() => { void navigator.clipboard?.writeText(menu.text).then(() => toast(t('copied'))).catch(() => {}); setMenu(null); }} className="flex min-h-14 w-full items-center gap-3.5 font-semibold"><Copy size={20} />{t('copy')}</button>}
        {menu.from === s.me && <button onClick={() => { say({ t: 'unsend', id: menu.id }); setMenu(null); }} className="flex min-h-14 w-full items-center gap-3.5 font-semibold text-bad"><Trash2 size={20} />{t('unsend')}</button>}</div></Sheet>}
      {nick && u && <NickSheet conv={conv} people={[u.id, s.me]} onClose={() => setNick(false)} />}
    </div>
  );
}

const EMOJI = '😀 😁 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤪 😎 🤩 🥳 😏 😒 😔 😢 😭 😤 😡 🤬 😱 😨 😳 🥺 😴 🤔 🤫 🤭 🙄 😬 🤐 🤢 🤮 🤧 🥵 🥶 🤯 😷 🤕 🤑 😈 👻 💀 🤡 👽 🤖 💩 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💯 🔥 ✨ ⭐ 🎉 🎊 🏆 🥇 👑 💎 💰 🎁 🎂 🌹 👍 👎 👏 🙌 🙏 💪 🤝 👋 ✌️ 🤞 🤟 🤘 👌 🤏 👉 👈 👆 👇 ✋ 🫡 🫶 👀 🧠 🃏 🎴 ♠️ ♥️ ♦️ ♣️ 🎲 🎮 🎯 ⚽ 🏏 🏸 🎵 🎤 ☕ 🍵 🍚 🍛 🍗 🍕 🍔 🍟 🍦 🥭 🍉 🐓 🐐 🐯 🐟 🌙 ☀️ 🌧️ ⚡ 🌈 🇧🇩 🏠 🚗 🏍️ ✈️ 📱 💻 📸 ⏰ ✅ ❌ ❓ ❗'.split(' ');
/** Where you write. Sending never closes the keyboard. */
function Writer({ conv }: { conv: string }) {
  const [text, setText] = useState(''), [emo, setEmo] = useState(false), [rec, setRec] = useState<Recording | null>(null), [secs, setSecs] = useState(0), [level, setLevel] = useState(0), ta = useRef<HTMLTextAreaElement>(null), typed = useRef(0), on = useStore(s => s.link === 'on'), live = useRef<Recording | null>(null);
  useEffect(() => { live.current = rec; if (!rec) return; const from = Date.now(), i = setInterval(() => { const x = (Date.now() - from) / 1000; setSecs(x); setLevel(rec.level()); if (x >= 120) void finish(rec); }, 90); return () => clearInterval(i); }, [rec]);
  useEffect(() => () => live.current?.cancel(), []);
  // The buttons must not take the focus from the text field, or the phone would hide the keyboard
  const keep = { onPointerDown: (e: React.PointerEvent) => e.preventDefault(), onMouseDown: (e: React.MouseEvent) => e.preventDefault() };
  const send = (e?: React.FormEvent) => { e?.preventDefault(); const x = text.trim(); if (!x) return; if (sendText(conv, x)) { setText(''); sfx('tap', 0.6, 1.3); if (!emo) ta.current?.focus({ preventScroll: true }); } };
  const put = (x: string) => { const el = ta.current!, a = el.selectionStart ?? text.length, b = el.selectionEnd ?? a; setText(text.slice(0, a) + x + text.slice(b)); requestAnimationFrame(() => el.setSelectionRange(a + x.length, a + x.length)); };
  const finish = async (r: Recording) => { setRec(null); const x = await r.stop(); if (!x) return toast(t('tooShort'), { bad: true }); sfx('tap', 0.6, 1.3); void sendFile(conv, 'voice', x.blob, String(x.secs)); };
  const start = async () => { setSecs(0); setEmo(false); ta.current?.blur(); const r = await record(); if (r) { buzz(25); setRec(r); } };
  const round = 'btn main size-12 min-h-0 shrink-0 rounded-full! p-0';
  if (rec) return (
    <div className="bottom border-t border-line bg-s1 px-3 pt-2.5 [--pb:10px]"><div className="mx-auto flex max-w-2xl items-center gap-2.5"><Icon label={t('cancel')} onClick={() => { rec.cancel(); setRec(null); }} className="size-12 bg-s2 text-bad"><Trash2 size={21} /></Icon>
      <span role="status" aria-label={t('recording')} className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-s2 px-4.5"><span className="live size-3 shrink-0 rounded-full bg-bad" /><b className="w-11 shrink-0 font-bold tabular-nums">{num(mmss(secs))}</b><span className="flex h-7 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">{Array.from({ length: 28 }, (_, i) => <span key={i} className="w-[3px] shrink-0 rounded-full bg-acc transition-[height]" style={{ height: `${Math.max(12, level * 100 * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + secs * 5))))}%` }} />)}</span></span>
      <button aria-label={t('send')} onClick={() => void finish(rec)} className={round}><SendHorizontal size={21} /></button></div></div>
  );
  return (
    <form onSubmit={send} className="bottom border-t border-line bg-s1 px-2 pt-2.5 [--pb:10px]"><div className="mx-auto flex max-w-2xl items-end gap-1">
      <button type="button" {...keep} aria-label={t('sendPhoto')} onClick={() => choosePicture(f => shrink(f).then(x => sendFile(conv, 'image', x.blob, `${x.w}|${x.h}`)).catch(e => { console.error(e); toast(t('picBad'), { bad: true }); }))} className="tapp grid size-12 shrink-0 place-items-center rounded-full text-acc"><ImageIcon size={24} /></button>
      <div className="flex min-w-0 flex-1 items-end rounded-3xl bg-s2"><textarea ref={ta} aria-label={t('typeMsg')} rows={1} value={text} maxLength={2000} placeholder={t('typeMsg')} className="noscroll field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none bg-transparent py-3 pl-4.5 leading-snug outline-none"
        onFocus={() => setEmo(false)} onChange={e => { setText(e.target.value); if (Date.now() - typed.current > 2500 && on) { typed.current = Date.now(); say({ t: 'typing', conv }); } }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(hover: hover)').matches) send(e); }} />
        <button type="button" aria-label={t('emoji')} aria-expanded={emo} onClick={() => { if (emo) ta.current?.focus(); else { ta.current?.blur(); setEmo(true); } }} className="tapp grid size-12 shrink-0 place-items-center rounded-full text-mute">{emo ? <Keyboard size={22} /> : <Smile size={23} />}</button></div>
      <span className="ml-1.5">{text.trim() ? <button {...keep} aria-label={t('send')} className={round}><SendHorizontal size={21} /></button> : <button type="button" aria-label={t('record')} onClick={() => void start()} className={round}><Mic size={21} /></button>}</span></div>
      {emo && <div role="group" aria-label={t('emoji')} className="noscroll mx-auto mt-2 grid h-56 max-w-2xl grid-cols-[repeat(auto-fill,minmax(42px,1fr))] overflow-y-auto">{EMOJI.map(e => <button key={e} type="button" {...keep} onClick={() => put(e)} className="tapp grid h-11 place-items-center text-[26px] leading-none">{e}</button>)}</div>}
    </form>
  );
}

let playing: HTMLAudioElement | null = null;
function Voice({ src, secs, mine }: { src: string; secs: number; mine: boolean }) {
  const [on, setOn] = useState(false), [at, setAt] = useState(0), a = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { a.current?.pause(); }, []);
  const toggle = () => {
    if (!a.current) { const x = (a.current = new Audio(src)); x.ontimeupdate = () => setAt(x.currentTime); x.onplay = () => setOn(true); x.onpause = () => setOn(false); x.onended = () => { setAt(0); x.currentTime = 0; }; x.onerror = () => toast(t('e_failed'), { bad: true }); }
    if (a.current.paused) { if (playing && playing !== a.current) playing.pause(); playing = a.current; void a.current.play().catch(() => setOn(false)); } else a.current.pause();
  };
  return <div className={cx('flex items-center gap-2.5 rounded-[22px] py-2 pr-4 pl-2', mine ? 'bg-acc text-on' : 'bg-s2')}><button aria-label={t(on ? 'pause' : 'play')} onClick={toggle} className={cx('tapp grid size-10 shrink-0 place-items-center rounded-full', mine ? 'bg-white/25' : 'bg-acc text-on')}>{on ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}</button>
    <span className="flex h-7 items-center gap-[2.5px]">{Array.from({ length: 22 }, (_, i) => <span key={i} className="w-[3px] rounded-full bg-current" style={{ height: `${28 + 68 * Math.abs(Math.sin(i * 2.4 + secs) * Math.cos(i * 0.9 + secs * 0.3))}%`, opacity: i / 22 < at / secs ? 1 : 0.4 }} />)}</span><span className="w-9 text-right text-sm font-semibold tabular-nums">{num(mmss(on || at ? at : secs))}</span></div>;
}
function Bubble({ m, prev, next, mine, group, state, onMenu }: { m: Msg; prev?: Msg; next?: Msg; mine: boolean; group: boolean; state: 'wait' | 'sent' | 'seen' | null; onMenu: () => void }) {
  const s = useStore(x => x), from = s.users[m.from], plain = (x?: Msg) => !!x && ['text', 'image', 'voice'].includes(x.kind), newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString(), joined = !newDay && prev?.from === m.from && plain(prev) && m.at - prev.at < 3e5, end = !(next && next.from === m.from && plain(next) && next.at - m.at < 3e5);
  const secs = +m.text || 0, hold = useRef<ReturnType<typeof setTimeout>>(undefined), [full, setFull] = useState(false), [file, a, b] = m.kind === 'image' || m.kind === 'voice' ? m.text.split('|') : [];
  const press = m.id > 0 && plain(m) && (mine || m.kind === 'text') ? { onPointerDown: () => { hold.current = setTimeout(onMenu, 480); }, onPointerUp: () => clearTimeout(hold.current), onPointerMove: (e: React.PointerEvent) => { if (Math.abs(e.movementY) + Math.abs(e.movementX) > 4) clearTimeout(hold.current); }, onPointerCancel: () => clearTimeout(hold.current), onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); clearTimeout(hold.current); onMenu(); } } : {};
  const w = Math.min(230, (+a || 230)), body = m.kind === 'info' ? <p className="mx-auto my-1.5 max-w-[88%] text-center text-[13px] leading-snug text-mute">{infoText(m, s)}</p>
    : m.kind === 'call' || m.kind === 'missed'
    ? <p className="mx-auto my-2 flex items-center gap-2 rounded-full bg-s1 px-4 py-1.5 text-sm text-mute">{m.kind === 'missed' ? <PhoneMissed size={16} className="text-bad" /> : <Phone size={16} />}{m.kind === 'missed' ? t('missed') : `${t('callDone')}, ${secs >= 60 ? t('mins', num(Math.floor(secs / 60))) : ''}${t('secs2', num(secs % 60))}`}</p>
    : <div className={cx('flex max-w-[82%] items-end gap-2', mine ? 'self-end' : 'self-start', joined ? 'mt-0.5' : 'mt-2.5')}>
      {group && !mine && <span className="w-7 shrink-0">{end && <Avatar u={from} size={28} />}</span>}
      <div className="min-w-0" {...press}>{group && !mine && !joined && <p className="mb-0.5 ml-3 truncate text-[13px] font-semibold text-mute">{nameIn(s, m.conv, m.from)}</p>}
        {m.kind === 'invite' ? <div className="r w-56 max-w-full bg-s2 p-4"><p className="flex items-center gap-2.5 leading-tight font-bold"><Gamepad2 size={22} className="shrink-0 text-acc" />{t('inviteCard')}</p><p className="mt-0.5 mb-3 text-sm text-mute">{isFightCode(m.text) ? t('roomN', num(m.text)) : `${t('code')} ${num(m.text)}`}</p><Btn className="min-h-10 w-full" onClick={() => joinRoom(m.text)}>{t(isFightCode(m.text) ? 'comeIn' : 'takeSeat')}</Btn></div>
          : m.kind === 'image' ? <button aria-label={t('savePic')} onClick={() => setFull(true)} className={cx('block overflow-hidden rounded-[20px] bg-s2', mine && 'ml-auto', state === 'wait' && 'opacity-60')}><img src={fileUrl(file!)} alt="" draggable={false} className="block object-cover" style={{ width: w, height: Math.max(90, Math.min(320, (w * +b) / +a || 230)) }} /></button>
          : m.kind === 'voice' ? <div className={cx('w-fit', mine && 'ml-auto', state === 'wait' && 'opacity-60')}><Voice src={fileUrl(file!)} secs={+a || 1} mine={mine} /></div>
          : <p className={cx('w-fit px-4 py-2.5 leading-snug wrap-anywhere whitespace-pre-wrap', mine ? 'ml-auto bg-acc text-on' : 'bg-s2', 'rounded-[20px]', mine ? cx(joined && 'rounded-tr-md', !end && 'rounded-br-md') : cx(joined && 'rounded-tl-md', !end && 'rounded-bl-md'))}>{m.text}</p>}
        {(end || state) && <p className={cx('mt-1 flex items-center gap-1 text-xs text-mute', mine ? 'justify-end' : 'ml-3')}>{clock(m.at)}{state === 'seen' ? <CheckCheck size={15} className="text-acc" aria-label={t('seen')} /> : state === 'sent' ? <Check size={15} aria-label={t('sent')} /> : null}</p>}</div>
    </div>;
  return <>{newDay && <p className="mx-auto mt-3 mb-1 rounded-full bg-s1 px-3.5 py-1 text-[13px] font-medium text-mute">{day(m.at)}</p>}{body}{full && <Viewer src={fileUrl(file!)} onClose={() => setFull(false)} />}</>;
}
