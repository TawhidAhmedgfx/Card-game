// Somebody calls me into his Dead Zone room: a card at the top, wherever I am. In a match it is one small line.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { askLater, get, joinRoom, newTeam, set, useStore, waitThere } from './store'; import { getLang, num, t } from './i18n'; import { Avatar, cx } from './ui'; import { sfx } from './sound';
import type { Ask } from '../shared/dz/lobby';
const CUT = 'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)', OLD = 10 * 60_000;
const yes = 'min-h-12 flex-1 bg-[#ffc531] px-4 font-extrabold text-[#221700] active:brightness-90', no = 'min-h-12 flex-1 bg-white/14 px-4 font-bold text-white active:bg-white/25';
/** leaves a running match only at the second tap */
function Go({ label, inMatch, onGo, className }: { label: string; inMatch: boolean; onGo: () => void; className: string }) {
  const [sure, setSure] = useState(false); useEffect(() => { if (!sure) return; const i = setTimeout(() => setSure(false), 3000); return () => clearTimeout(i); }, [sure]);
  return <button onClick={() => { sfx('tap'); if (inMatch && !sure) setSure(true); else onGo(); }} className={className}>{sure ? t('askQuit') : label}</button>;
}
function Card({ a, small, inMatch }: { a: Ask; small: boolean; inMatch: boolean }) {
  const u = useStore(s => s.users[a.by]), away = useStore(s => s.away), left = Math.max(0, a.most - a.n), people = t('askIn', num(a.n), num(a.most));
  // it goes by itself; while nobody looks at the phone it waits
  useEffect(() => { if (away) return; if (Date.now() + get().skew - a.at > OLD) return askLater(a, false); const i = setTimeout(() => askLater(a, false), small ? 14_000 : 40_000); return () => clearTimeout(i); }, [a, away, small]);
  if (small) return <div role="alert" className="pointer-events-auto flex h-12 max-w-full items-center gap-2 bg-[#171d1e]/92 pr-1 pl-2.5 text-[14px] text-white" style={{ clipPath: CUT }}><Avatar u={u} size={28} /><span className="min-w-0 truncate"><b>{u?.name}</b> {t('askShort')}, {people}</span><Go label={t('askGo')} inMatch={inMatch} onGo={() => joinRoom(a.code)} className="ml-1 min-h-9 shrink-0 bg-[#ffc531] px-3 font-extrabold text-[#221700]" /><button aria-label={t('askNo')} onClick={() => askLater(a)} className="grid size-10 shrink-0 place-items-center"><X size={18} /></button></div>;
  return <div role="alert" className="pointer-events-auto w-full max-w-[430px] bg-[#1b2223] p-4 text-white" style={{ clipPath: CUT }}>
    <div className="flex items-center gap-3.5"><Avatar u={u} size={56} /><div className="min-w-0 flex-1 leading-snug"><b className="block truncate text-[19px] leading-tight">{u?.name}</b><p className="font-semibold">{t('askYou')}</p><p className="truncate text-[14px] text-white/75">{a.what[getLang()]}</p><p className="text-[14px] text-white/75">{people}, {left ? t('askRoom', num(left)) : t('askLast')}</p></div></div>
    <div className="mt-3.5 flex gap-2"><button onClick={() => { sfx('tap'); askLater(a); }} className={no}>{t('askNo')}</button><Go label={t('askGo')} inMatch={inMatch} onGo={() => joinRoom(a.code)} className={yes} /></div></div>;
}
function Closed() {
  const x = useStore(s => s.noRoom)!, u = useStore(s => s.users[x.from]), inMatch = useStore(s => !!s.arena && 'url' in s.arena && !s.arenaDone), off = () => set({ noRoom: null });
  return <div role="alert" className="pointer-events-auto w-full max-w-[430px] bg-[#1b2223] p-4 text-white" style={{ clipPath: CUT }}>
    <div className="flex items-center gap-3.5"><Avatar u={u} size={48} /><div className="min-w-0 flex-1 leading-snug"><b className="block text-[18px] leading-tight">{t(`noRoom_${x.why}`)}</b><p className="mt-0.5 text-[15px] text-white/80">{t('noRoomNote', u?.name ?? '')}</p></div><button aria-label={t('close2')} onClick={off} className="-mt-3 -mr-2 grid size-11 shrink-0 place-items-center self-start"><X size={20} /></button></div>
    <div className="mt-3.5 flex gap-2">{x.why === 'busy' ? <Go label={t('waitThere')} inMatch={inMatch} onGo={() => waitThere(x.code)} className={no} /> : <button onClick={off} className={no}>{t('close2')}</button>}<Go label={t('newTeam')} inMatch={inMatch} onGo={() => newTeam(x.from)} className={yes} /></div></div>;
}
export function Asks() {
  const asks = useStore(s => s.asks), none = useStore(s => s.noRoom), busy = useStore(s => !!s.arena && !s.arenaDone), inMatch = useStore(s => !!s.arena && 'url' in s.arena && !s.arenaDone), lan = useStore(s => !!s.lan);
  if (lan || (!asks.length && !none)) return null;
  return <div data-asks className={cx('pointer-events-none fixed inset-x-0 top-0 z-[59] flex flex-col items-center gap-2 px-3', busy ? 'pt-[calc(max(6px,env(safe-area-inset-top))+46px)]' : 'pt-[calc(max(env(safe-area-inset-top,0px),var(--sat,0px))+10px)]')}>{none && <Closed />}{asks.slice(0, busy ? 1 : 2).map(a => <Card key={`${a.by}${a.at}`} a={a} small={busy} inMatch={inMatch} />)}</div>;
}
