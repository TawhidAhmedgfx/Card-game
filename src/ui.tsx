import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { X } from 'lucide-react';
import { bn, rankOf, rankText, suitOf, type Card } from '../shared/cards';
import type { User } from '../shared/protocol';
import { SERVER } from './store';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const COLORS = ['#0b7a53', '#cf2139', '#1f4f8f', '#b06a00', '#7a3b8f', '#0f7c86'];

const PATHS = [
  'M50 4C40 24 8 40 8 64c0 14 10 23 22 23 7 0 12-3 15-8-1 8-4 13-10 17h30c-6-4-9-9-10-17 3 5 8 8 15 8 12 0 22-9 22-23C92 40 60 24 50 4Z',
  'M50 93C24 70 6 55 6 33 6 18 17 8 30 8c9 0 16 5 20 13C54 13 61 8 70 8c13 0 24 10 24 25 0 22-18 37-44 60Z',
  'M50 5a21 21 0 0 0-17 33 21 21 0 1 0 12 36c-1 10-4 16-10 21h30c-6-5-9-11-10-21a21 21 0 1 0 12-36A21 21 0 0 0 50 5Z',
  'M50 4 86 50 50 96 14 50Z',
];
export const Suit = ({ s, className }: { s: number; className?: string }) => <svg viewBox="0 0 100 100" fill="currentColor" className={className} aria-hidden><path d={PATHS[s]} /></svg>;
const FACE: Record<number, string> = { 11: 'গোলাম', 12: 'রানি', 13: 'রাজা' };

export function PlayingCard({ c, w, className, style }: { c: Card | null; w?: number; className?: string; style?: React.CSSProperties }) {
  const st = { ...style, ...(w && { '--w': `${w}px` }) } as React.CSSProperties;
  if (c === null) return <div className={cx('pc back', className)} style={st} aria-label="ঢাকা তাস" />;
  const s = suitOf(c), r = rankOf(c);
  return (
    <div className={cx('pc', s % 2 === 1 && 'r', className)} style={st} data-card={c}>
      <div className="ix"><span>{rankText(c)}</span><Suit s={s} /></div>
      {FACE[r] ? <div className="face"><Suit s={s} />{FACE[r]}</div> : <div className="mid"><Suit s={s} /></div>}
    </div>
  );
}
export function Avatar({ u, name, size = 44, dot, className }: { u?: User | null; name?: string; size?: number; dot?: boolean; className?: string }) {
  const label = (u?.name ?? name ?? '?').trim();
  return (
    <span className={cx('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {u?.avatar ? <img src={`${SERVER}/api/avatar/${u.id}?v=${u.avatar}`} alt="" className="block size-full rounded-full object-cover" draggable={false} />
        : <span className="grid size-full place-items-center rounded-full font-show font-bold text-white" style={{ background: u ? COLORS[u.color % 6] : '#6b7f77', fontSize: size * 0.42 }}>{[...label][0]?.toUpperCase()}</span>}
      {dot && u?.online && <span className="absolute right-0 bottom-0 rounded-full border-2 border-paper bg-[#1fbf75]" style={{ width: size * 0.28, height: size * 0.28 }} />}
    </span>
  );
}
export function Btn({ kind = 'main', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'soft' | 'line' | 'danger' }) {
  return <button {...p} className={cx('inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold active:scale-[.98] disabled:opacity-50',
    kind === 'main' && 'bg-leaf text-white dark:text-[#08251b]', kind === 'soft' && 'bg-soft text-ink', kind === 'line' && 'border border-line bg-card text-ink', kind === 'danger' && 'bg-red text-white', className)} />;
}
export const IconBtn = ({ className, label, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button aria-label={label} title={label} {...p} className={cx('grid size-11 shrink-0 place-items-center rounded-full active:scale-95', className)} />;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className="sheet bottom max-h-[86dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card text-ink sm:rounded-3xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between bg-card px-5 pt-4 pb-2"><h2 className="font-show text-xl font-bold">{title}</h2><IconBtn label="বন্ধ করো" onClick={onClose} className="-mr-2"><X size={22} /></IconBtn></div>
        <div className="px-5 pb-6">{children}</div>
      </div>
    </div>
  );
}
export function Pick<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="flex rounded-xl bg-soft p-1">{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)} className={cx('min-h-10 flex-1 rounded-lg px-2 font-medium', v === value ? 'bg-card shadow-sm' : 'text-mute')}>{l}</button>)}</div>;
}
export const Switch = ({ on, onChange, label, note }: { on: boolean; onChange: (v: boolean) => void; label: string; note?: string }) => (
  <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
    <span><span className="block font-medium">{label}</span>{note && <span className="block text-sm text-mute">{note}</span>}</span>
    <span className={cx('flex h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors', on ? 'bg-leaf' : 'bg-line')}><span className={cx('size-6 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} /></span>
  </button>
);
export function ago(t: number, now: number) {
  const m = Math.floor((now - t) / 60000);
  if (m < 1) return 'এইমাত্র ছিল'; if (m < 60) return `${bn(m)} মিনিট আগে ছিল`; if (m < 1440) return `${bn(Math.floor(m / 60))} ঘণ্টা আগে ছিল`;
  return `${bn(Math.floor(m / 1440))} দিন আগে ছিল`;
}
export const clock = (t: number) => bn(new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/ ?[ap]m/i, ''));
