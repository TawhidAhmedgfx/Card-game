import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { ArrowLeft, Bot, Camera, ChevronRight, Users, X } from 'lucide-react';
import { cardName, type Card } from '../shared/cards';
import type { Group, User } from '../shared/protocol';
import { pick, t } from './i18n';
import { sfx } from './sound';
import { back, get, useStore, type Back, type TableArt } from './store';
import { LAXO } from './laxo';

export const cx = (...a: (string | false | null | undefined | 0)[]) => a.filter(Boolean).join(' ');
export const COLORS = ['#6c55ff', '#e0425b', '#1b9e6b', '#e08a1e', '#2b7fe0', '#b0439f', '#0f8f98', '#6a7180'];
const BOT = ['#4f6f8f', '#8a5a7c', '#5f7f5a', '#9a6b43', '#5b5f96', '#4d8080'];
const CARDS = import.meta.glob<string>('./cards/*.webp', { eager: true, query: '?url', import: 'default' }), ART = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });
export const cardSrc = (c: Card) => CARDS[`./cards/${String(c % 52).padStart(2, "0")}.webp`];
export const backSrc = (b: Back = get().prefs.back) => ART[`./art/back-${b}.webp`];
export const tableSrc = (a: TableArt) => ART[`./art/table-${a}.webp`];
/** Loads every card once at the start, so none pops in late during a game. */
export const loadArt = () => [...Object.values(CARDS), backSrc(), tableSrc(get().prefs.table)].forEach(src => { new Image().src = src; });

export function PlayingCard({ c, w, className, style }: { c: Card | null; w?: number; className?: string; style?: CSSProperties }) {
  const back = useStore(s => s.prefs.back);
  return <img src={c === null ? backSrc(back) : cardSrc(c)} alt={c === null ? '' : pick(cardName(c))} draggable={false} className={cx('pc', className)} style={{ ...style, ...(w && { '--w': `${w}px` }) } as CSSProperties} />;
}
export const Chip = ({ size = 18, color = '#e0425b' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0"><circle cx="20" cy="20" r="19" fill={color} stroke="#0005" /><circle cx="20" cy="20" r="16.5" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="8.6 8.68" /><circle cx="20" cy="20" r="12" fill={color} stroke="#fff" strokeWidth="1.6" /></svg>
);
export const Crown = ({ size = 40 }: { size?: number }) => (
  <svg width={size} height={size * 0.8} viewBox="0 0 60 48" aria-hidden><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffe79a" /><stop offset="1" stopColor="#f2a51f" /></linearGradient></defs><path d="M6 40 2 13l14 10L30 3l14 20 14-10-4 27Z" fill="url(#cg)" stroke="#a8660a" strokeWidth="2" strokeLinejoin="round" /><rect x="6" y="39" width="48" height="7" rx="2.5" fill="#e59a16" stroke="#a8660a" strokeWidth="1.6" /><circle cx="30" cy="31" r="3.6" fill="#e0425b" /><circle cx="17" cy="33" r="2.6" fill="#2b7fe0" /><circle cx="43" cy="33" r="2.6" fill="#2b7fe0" /></svg>
);
export function Avatar({ u, name, bot, size = 44, dot, className }: { u?: User | null; name?: string; bot?: boolean; size?: number; dot?: boolean; className?: string }) {
  const server = useStore(s => s.server), label = (u?.name ?? name ?? '?').trim(), tone = u ? COLORS[u.color % 8] : BOT[[...label].reduce((a, c) => a + c.charCodeAt(0), 0) % BOT.length];
  return (
    <span className={cx('relative block shrink-0', className)} style={{ width: size, height: size }}>
      {u?.pic || u?.avatar ? <img src={u.pic || `${server}/api/avatar/${u.id}?v=${u.avatar}`} alt="" className="block size-full rounded-full bg-s2 object-cover" draggable={false} />
        : bot ? <span className="grid size-full place-items-center rounded-full bg-[#3b4056] text-white"><Bot size={size * 0.52} strokeWidth={1.8} /></span>
        : <span className="grid size-full place-items-center rounded-full font-bold text-white" style={{ background: `linear-gradient(150deg, color-mix(in srgb, ${tone} 78%, #fff), ${tone} 60%)`, fontSize: size * 0.42, lineHeight: 1 }}>{[...label][0]?.toUpperCase()}</span>}
      {dot && u?.online && <span className="absolute right-0 bottom-0 rounded-full border-[2.5px] border-bg bg-good" style={{ width: size * 0.28, height: size * 0.28 }} />}
    </span>
  );
}
export const GroupPic = ({ g, size = 44 }: { g?: Group | null; size?: number }) => {
  const server = useStore(s => s.server);
  return g?.photo ? <img src={`${server}/api/avatar/${g.id}?v=${g.photo}`} alt="" draggable={false} className="block shrink-0 rounded-full bg-s2 object-cover" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: `linear-gradient(150deg, var(--acc), var(--hot))` }}><Users size={size * 0.46} /></span>;
};
/** Our character, winking every now and then. The drawing and its movement are shared with the opening in index.html. */
export const WinkP = ({ h = 150, className }: { h?: number; className?: string }) => (
  <span aria-hidden className={cx('wp wink', className)} style={{ width: h * 0.76, height: h }}><img src="/p-wink.webp" alt="" draggable={false} /><svg className="eo" viewBox="-55 -72 110 144"><ellipse rx="55" ry="72" fill="#2a0c1e" /><ellipse cx="-16" cy="-27" rx="22" ry="26" fill="#fff" /><circle cx="20" cy="26" r="11" fill="#fff" opacity=".85" /></svg><svg className="ec" viewBox="-55 -72 110 144"><path d="M-50 16Q0-46 50 16" fill="none" stroke="#2a0c1e" strokeWidth="21" strokeLinecap="round" /></svg><svg className="st" viewBox="0 0 40 40"><path d="M20 1c2 11 7 16 18 19-11 3-16 8-18 19-2-11-7-16-18-19C13 17 18 12 20 1Z" fill="#ffd35c" /></svg></span>
);
/** The name: our mascot is the P. */
export const Logo = ({ h = 34, className }: { h?: number; className?: string }) => (
  <span role="img" aria-label="Plaxo" className={cx('inline-flex items-start', className)} style={{ height: h }}><img src="/p.png" alt="" draggable={false} style={{ height: h }} /><svg viewBox="0 -730 1946 750" style={{ height: h * 0.79, marginLeft: h * 0.09 }} aria-hidden><path d={LAXO} fill="currentColor" /></svg></span>
);
/** A screen that opens on top of the tabs. */
export function PageView({ title, onBack, right, children, className }: { title: ReactNode; onBack?: () => void; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className="page sides noscroll fixed inset-0 z-30 overflow-y-auto bg-bg">
      <header className="top sticky top-0 z-20 bg-bg/94 pb-2 backdrop-blur-lg [--pt:8px]"><div className="mx-auto flex max-w-2xl items-center gap-1.5 px-2"><Icon label={t('back')} onClick={onBack ?? back}><ArrowLeft size={23} /></Icon><h1 className="title min-w-0 flex-1 truncate text-[1.35rem]">{title}</h1>{right}</div></header>
      <div className={cx('bottom mx-auto max-w-lg px-5 pt-4 [--pb:32px]', className)}>{children}</div>
    </div>
  );
}
export const PicButton = ({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) => <button type="button" aria-label={label} onClick={onClick} className="tapp relative block rounded-full">{children}<span className="absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-acc text-on ring-4 ring-bg"><Camera size={18} /></span></button>;
export function Stack({ users, size = 26, max = 4 }: { users: (User | null | undefined)[]; size?: number; max?: number }) {
  return <span className="flex">{users.slice(0, max).map((u, i) => <span key={i} className="rounded-full bg-bg p-[2px]" style={{ marginLeft: i ? -size * 0.36 : 0 }}><Avatar u={u} bot={!u} size={size} /></span>)}{users.length > max && <span className="ml-1 self-center text-xs font-semibold text-mute">+{users.length - max}</span>}</span>;
}
type BtnP = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'soft' | 'bad' | 'white' };
export const Btn = ({ kind = 'main', className, onClick, ...p }: BtnP) => <button {...p} onClick={e => { sfx('tap', 0.8); onClick?.(e); }} className={cx('btn', kind, className)} />;
export const Icon = ({ className, label, onClick, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button aria-label={label} title={label} {...p} onClick={e => { sfx('tap', 0.8); onClick?.(e); }} className={cx('tapp grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-40', className)} />;

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fade fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className={cx('sheet bottom noscroll max-h-[88dvh] w-full overflow-y-auto rounded-t-[28px] bg-s1 text-ink [--pb:20px] sm:rounded-[28px]', wide ? 'max-w-2xl' : 'max-w-md')} onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-s1 px-5 pt-2.5 pb-2"><div className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-line sm:hidden" /><div className="flex items-center justify-between"><h2 className="title text-xl">{title}</h2><Icon label={t('close')} onClick={onClose} className="-mr-2 size-10 text-mute"><X size={22} /></Icon></div></div>
        <div className="px-5 pt-1">{children}</div>
      </div>
    </div>
  );
}
export function Pick<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label?: string }) {
  return <div role="group" aria-label={label} className="flex gap-1 rounded-[calc(var(--rk)*1)] bg-s2 p-1">{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => { sfx('tap', 0.8); onChange(v); }} className={cx('rk min-h-10 min-w-0 flex-1 px-1.5 text-[15px] leading-tight font-semibold wrap-anywhere transition-colors', v === value ? 'bg-acc text-on' : 'text-mute')}>{l}</button>)}</div>;
}
export const Switch = ({ on, onChange, label, note, icon }: { on: boolean; onChange: (v: boolean) => void; label: string; note?: string; icon?: ReactNode }) => (
  <button role="switch" aria-checked={on} onClick={() => { sfx(on ? 'off' : 'on', 0.6); onChange(!on); }} className="flex min-h-14 w-full items-center gap-3.5 py-2.5 text-left">
    {icon}<span className="min-w-0 flex-1"><span className="block leading-tight font-medium">{label}</span>{note && <span className="mt-0.5 block text-[13px] leading-snug text-mute">{note}</span>}</span>
    <span className={cx('flex h-7 w-12 shrink-0 rounded-full p-[3px] transition-colors', on ? 'bg-acc' : 'bg-line')}><span className={cx('size-[22px] rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} /></span>
  </button>
);
export const Head = ({ children, more, onMore }: { children: ReactNode; more?: string; onMore?: () => void }) => <div className="mb-2.5 flex min-h-10 items-center justify-between gap-3"><h2 className="title min-w-0 text-lg">{children}</h2>{more && <Pill onClick={onMore}>{more}</Pill>}</div>;
/** A small button that looks like one: filled, with an icon. */
export const Pill = ({ icon, children, onClick, on, className }: { icon?: ReactNode; children: ReactNode; onClick?: () => void; on?: boolean; className?: string }) => <button type="button" onClick={() => { sfx('tap', 0.8); onClick?.(); }} className={cx('tapp rk flex min-h-10 shrink-0 items-center gap-1.5 px-3.5 text-[15px] leading-tight font-semibold', on ? 'bg-acc text-on' : 'bg-s2 text-ink', className)}>{icon}{children}{!icon && <ChevronRight size={17} className="-mr-1 text-mute" />}</button>;
export const Empty = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => <div className="box flex items-center gap-3.5 p-4 text-mute"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-s2">{icon}</span><p className="leading-snug">{children}</p></div>;

export function Field({ icon, label, note, value, onChange, ...p }: { icon: React.ReactNode; label: string; note?: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">{label}</span>
      <span className="rk flex h-13 items-center gap-3 bg-s2 px-4.5 text-mute ring-1 ring-line focus-within:ring-2 focus-within:ring-acc">{icon}<input {...p} value={value} onChange={e => onChange(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-lg text-ink outline-none" /></span>
      {note && <span className="mt-1 block text-[13px] leading-snug text-mute">{note}</span>}</label>
  );
}
