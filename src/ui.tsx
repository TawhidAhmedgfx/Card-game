import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { X } from 'lucide-react';
import { bn, cardBn, type Card } from '../shared/cards';
import type { User } from '../shared/protocol';
import { SERVER } from './store';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const COLORS = ['#0b7a53', '#cf2139', '#1f4f8f', '#b06a00', '#7a3b8f', '#0f7c86'];

const ART = import.meta.glob<string>('./cards/*.webp', { eager: true, query: '?url', import: 'default' });
const art = (c: Card | null) => ART[`./cards/${c === null ? 'back' : String(c).padStart(2, '0')}.webp`];
/** Loads every card once at the start, so none pops in late during a game. */
export const loadCards = () => Object.values(ART).forEach(src => { new Image().src = src; });
export const PlayingCard = ({ c, w, className, style }: { c: Card | null; w?: number; className?: string; style?: React.CSSProperties }) =>
  <img src={art(c)} alt={c === null ? 'ঢাকা তাস' : cardBn(c)} draggable={false} data-card={c ?? undefined} className={cx('pc', className)} style={{ ...style, ...(w && { '--w': `${w}px` }) } as React.CSSProperties} />;
/** A point chip, drawn like a real one. */
export const Chip = ({ size = 18, color = '#d23340' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0"><circle cx="20" cy="20" r="19" fill={color} stroke="#0006" /><circle cx="20" cy="20" r="16.5" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="8.6 8.68" /><circle cx="20" cy="20" r="12" fill={color} stroke="#fff" strokeWidth="1.6" /></svg>
);
export function Avatar({ u, name, size = 44, dot, className }: { u?: User | null; name?: string; size?: number; dot?: boolean; className?: string }) {
  const label = (u?.name ?? name ?? '?').trim();
  return (
    <span className={cx('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {u?.avatar ? <img src={`${SERVER}/api/avatar/${u.id}?v=${u.avatar}`} alt="" className="block size-full rounded-full object-cover" draggable={false} />
        : <span className="grid size-full place-items-center rounded-full font-show font-bold text-white" style={{ background: u ? COLORS[u.color % 6] : '#6b7f77', fontSize: size * 0.42 }}>{[...label][0]?.toUpperCase()}</span>}
      {dot && u?.online && <span className="absolute right-0 bottom-0 rounded-full border-2 border-paper bg-[#3ddc84]" style={{ width: size * 0.28, height: size * 0.28 }} />}
    </span>
  );
}
export function Btn({ kind = 'main', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'soft' | 'line' | 'danger' }) {
  return <button {...p} className={cx('key inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base disabled:opacity-50', { main: 'gold', soft: 'dark', line: 'plain', danger: 'redk' }[kind], className)} />;
}
export const IconBtn = ({ className, label, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button aria-label={label} title={label} {...p} className={cx('grid size-11 shrink-0 place-items-center rounded-full active:scale-95', className)} />;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className="sheet bottom max-h-[86dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border-t-2 border-gold bg-card text-ink sm:rounded-2xl sm:border-2" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between bg-card px-5 pt-4 pb-2"><h2 className="font-show text-xl font-bold">{title}</h2><IconBtn label="বন্ধ করো" onClick={onClose} className="-mr-2"><X size={22} /></IconBtn></div>
        <div className="px-5 pb-6">{children}</div>
      </div>
    </div>
  );
}
export function Pick<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="flex rounded-lg bg-soft p-1">{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)} className={cx('min-h-10 flex-1 rounded-md px-2 font-semibold', v === value ? 'bg-gold text-brown' : 'text-mute')}>{l}</button>)}</div>;
}
export const Switch = ({ on, onChange, label, note }: { on: boolean; onChange: (v: boolean) => void; label: string; note?: string }) => (
  <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
    <span><span className="block font-medium">{label}</span>{note && <span className="block text-sm text-mute">{note}</span>}</span>
    <span className={cx('flex h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors', on ? 'bg-[#2fa865]' : 'bg-soft')}><span className={cx('size-6 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} /></span>
  </button>
);
export function ago(t: number, now: number) {
  const m = Math.floor((now - t) / 60000);
  if (m < 1) return 'এইমাত্র ছিল'; if (m < 60) return `${bn(m)} মিনিট আগে ছিল`; if (m < 1440) return `${bn(Math.floor(m / 60))} ঘণ্টা আগে ছিল`;
  return `${bn(Math.floor(m / 1440))} দিন আগে ছিল`;
}
export const clock = (t: number) => bn(new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/ ?[ap]m/i, ''));
