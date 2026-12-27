import { useState } from 'react';
import { Check, Copy, Hash, SendHorizontal, Share2, UserPlus } from 'lucide-react';
import { dmId } from '../shared/protocol';
import { GAMES } from '../shared/table';
import type { RoomView } from '../shared/protocol';
import { get, joinRoom, people, say, toast, useStore } from './store';
import { getLang, num, pick, seatName, t } from './i18n';
import { isPc, shareShell } from './native';
import { sfx } from './sound';
import { Avatar, Btn, GroupPic, Sheet, cx } from './ui';

export async function copy(text: string) { try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { toast(text, { long: true }); } }
/** Opens the phone's own share window with every app that can send a text. */
async function send(text: string) {
  if (isPc) return copy(text);
  if (shareShell(text)) return;
  try { if (navigator.share) return void (await navigator.share({ text })); } catch (e) { if ((e as Error).name === 'AbortError') return; }
  await copy(text);
}
/** The page behind the link offers the Android app or the web version, whichever fits. */
const link = (code = '') => `${get().server}/get${code && `?t=${code}`}`;
export const shareApp = () => send(t('shareAppText', link()));

/** The code of a table: copy it, send it to as many inboxes as you like, or to another app. */
export const ShareSheet = ({ room, onClose }: { room: RoomView; onClose: () => void }) => <ShareRoom code={room.code} name={pick(GAMES[room.game].name)} sitting={room.seats.map(x => x.uid)} onSend={convs => say({ t: 'share', convs })} onClose={onClose} />;
export function ShareRoom({ code, name: game, sitting: here, onSend, onClose }: { code: string; name: string; sitting: (string | null)[]; onSend: (convs: string[]) => boolean; onClose: () => void }) {
  const s = useStore(x => x), sitting = new Set(here), pals = people(s).filter(u => !sitting.has(u.id)), groups = Object.values(s.groups), [on, setOn] = useState<string[]>([]), ids = [...pals.map(u => dmId(s.me, u.id)), ...groups.map(g => g.id)], all = on.length === ids.length;
  const flip = (id: string) => { sfx('tap', 0.7); setOn(on.includes(id) ? on.filter(x => x !== id) : [...on, id]); };
  const row = (id: string, name: string, pic: React.ReactNode) => <li key={id}><button role="checkbox" aria-checked={on.includes(id)} aria-label={name} onClick={() => flip(id)} className="flex min-h-15 w-full items-center gap-3 text-left">{pic}<span className="min-w-0 flex-1 truncate font-medium">{name}</span><span className={cx('grid size-7 shrink-0 place-items-center rounded-full', on.includes(id) ? 'bg-acc text-on' : 'ring-2 ring-line ring-inset')}>{on.includes(id) && <Check size={17} strokeWidth={3} />}</span></button></li>;
  return (
    <Sheet title={t('shareCode')} onClose={onClose}>
      <div className="r bg-s2 px-4 pt-3.5 pb-4 text-center"><p className="text-sm text-mute">{t('code')}</p><p className="title text-5xl tracking-[.16em]">{num(code)}</p><p className="mx-auto mt-1.5 max-w-72 text-sm leading-snug text-mute">{t('codeRule')}</p>
        <div className="mt-3.5 flex gap-2.5 [&_button]:min-h-11 [&_button]:flex-1 [&_button]:px-2"><Btn kind="white" onClick={() => void copy(code)}><Copy size={18} />{t('copy')}</Btn><Btn kind="white" onClick={() => void send(`${t('codeText', game, code)}\n${link(code)}`)}><Share2 size={18} />{t('otherApps')}</Btn></div></div>
      {ids.length ? <>
        <div className="mt-5 mb-1 flex items-center justify-between gap-3"><h3 className="title text-lg">{t('toInbox')}</h3><Btn kind="soft" className="min-h-10 px-4 text-[15px]" onClick={() => setOn(all ? [] : ids)}>{t(all ? 'pickNone' : 'pickAll')}</Btn></div>
        <ul className="divide-y divide-line">{pals.map(u => row(dmId(s.me, u.id), u.name, <Avatar u={u} size={42} dot />))}{groups.map(g => row(g.id, g.name, <GroupPic g={g} size={42} />))}</ul>
        <div className="foot -mx-5 bg-s1 px-5 pt-3"><Btn className="min-h-13 w-full text-lg" disabled={!on.length} onClick={() => { if (onSend(on)) onClose(); }}><SendHorizontal size={20} />{on.length ? t('sendN', num(on.length)) : t('toInbox')}</Btn></div>
      </> : <p className="mt-4 text-center text-mute">{t('noFriends')}</p>}
    </Sheet>
  );
}
/** Card tables have four digits, rooms of ঝড় five. */
export function CodeSheet({ onClose, first = '', long }: { onClose: () => void; first?: string; long?: boolean }) {
  const [code, setCode] = useState(first), clean = code.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(0, 5), on = useStore(s => s.link === 'on'), title = long ? getLang() === 'en' ? 'Room code' : 'রুম কোড' : t('code');
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); joinRoom(clean); onClose(); }} className="space-y-4">
        <input aria-label={title} value={num(clean)} onChange={e => setCode(e.target.value)} inputMode="numeric" autoFocus className="r title h-20 w-full bg-s2 text-center text-5xl tracking-[.25em] text-ink outline-none focus:ring-2 focus:ring-acc" />
        <Btn className="min-h-13 w-full text-lg" disabled={clean.length !== 5 && (long || clean.length !== 4) || !on}>{t('enter')}</Btn></form>
    </Sheet>
  );
}

/** Somebody who watches asks to play: in the place of a player, a bot, or on any free seat. */
export function WantSheet({ room, onClose, onCode }: { room: RoomView; onClose: () => void; onCode: () => void }) {
  const users = useStore(s => s.users), ask = (seat: number) => { if (say({ t: 'askPlay', seat })) { sfx('good', 0.6); onClose(); } }, free = room.status === 'lobby' || !!room.hold;
  const row = (i: number, who: React.ReactNode) => <li key={i}><button onClick={() => ask(i)} className="flex min-h-16 w-full items-center gap-3 text-left font-medium">{who}<span className="rk grid min-h-9 shrink-0 place-items-center bg-acc px-4 text-sm font-semibold text-on">{t('wantPlay')}</span></button></li>;
  return (
    <Sheet title={t(free ? 'wantPlay' : 'wantWho')} onClose={onClose}>{room.status === 'playing' && <p className="mb-2 leading-snug text-mute">{t('wantNote')}</p>}
      <ul className="divide-y divide-line">{free && row(-1, <><span className="grid size-11 shrink-0 place-items-center rounded-full bg-s2 text-acc"><UserPlus size={21} /></span><span className="min-w-0 flex-1">{t('wantAny')}</span></>)}
        {room.seats.map((p, i) => p.uid !== room.host && room.hold?.seat !== i && row(i, <><Avatar u={p.uid ? users[p.uid] : null} name={seatName(p)} bot={!p.uid} size={44} /><span className="min-w-0 flex-1 truncate">{p.uid ? users[p.uid]?.name ?? p.name : `${seatName(p)} (${t('bot')})`}</span></>))}</ul>
      <Btn kind="soft" className="mt-3 w-full" onClick={onCode}><Hash size={18} />{t('haveCodeSit')}</Btn></Sheet>
  );
}
/** The host chooses who makes room. */
export function SwapSheet({ room, uid, onClose }: { room: RoomView; uid: string; onClose: () => void }) {
  const users = useStore(s => s.users);
  return <Sheet title={t('swapWho', users[uid]?.name ?? '')} onClose={onClose}><ul className="divide-y divide-line">{room.seats.map((p, i) => p.uid !== room.host && <li key={i}><button onClick={() => { say({ t: 'letPlay', uid, ok: true, seat: i }); onClose(); }} className="flex min-h-16 w-full items-center gap-3 text-left font-medium"><Avatar u={p.uid ? users[p.uid] : null} name={seatName(p)} bot={!p.uid} size={44} /><span className="min-w-0 flex-1 truncate">{p.uid ? users[p.uid]?.name ?? p.name : `${seatName(p)} (${t('bot')})`}</span><span className="rk grid min-h-9 shrink-0 place-items-center bg-s2 px-4 text-sm font-semibold">{t('letIn')}</span></button></li>)}</ul></Sheet>;
}
