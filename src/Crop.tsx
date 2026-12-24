import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ApiError, api, toast } from './store';
import { t } from './i18n';
import { sfx } from './sound';
import { openPhoto } from './media';
import { Btn, Icon } from './ui';

const OUT = 512;
/** Opens the phone's picture chooser. */
export const choosePicture = (done: (f: File) => void) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files?.[0] && done(i.files[0]); i.click(); };

/** Drag, pinch or use the slider. What you see in the circle is exactly what gets saved. */
export function Crop({ file, onClose, to = '/api/avatar' }: { file: File; onClose: () => void; to?: string }) {
  const [img, setImg] = useState<HTMLCanvasElement | null>(null), [view, setView] = useState({ x: 0, y: 0, z: 1 }), [busy, setBusy] = useState(false), canvas = useRef<HTMLCanvasElement>(null), side = Math.min(innerWidth - 40, innerHeight - 330, 380);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => {
    let on = true;
    void (async () => {
      try {
        const b = await openPhoto(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); b.close();
        if (on) setImg(c);
      } catch (e) { console.error(e, file.size, file.type); if (on) { toast(t('picBad'), { bad: true }); onClose(); } }
    })();
    return () => { on = false; };
  }, [file]);
  // At zoom 1 the short side just fills the circle, and the picture can never leave a gap
  const fit = (v: typeof view, i = img) => { if (!i) return v; const z = Math.max(1, Math.min(5, v.z)), k = (side / Math.min(i.width, i.height)) * z, mx = (i.width * k - side) / 2, my = (i.height * k - side) / 2; return { z, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) }; };
  const paint = (c: HTMLCanvasElement, px: number) => { const g = c.getContext('2d')!, q = px / side, k = (side / Math.min(img!.width, img!.height)) * view.z * q; g.fillStyle = '#fff'; g.fillRect(0, 0, px, px); g.imageSmoothingQuality = 'high'; g.drawImage(img!, px / 2 + view.x * q - (img!.width * k) / 2, px / 2 + view.y * q - (img!.height * k) / 2, img!.width * k, img!.height * k); };
  useEffect(() => { if (img && canvas.current) paint(canvas.current, canvas.current.width); }, [img, view]);
  const zoom = (z: number) => setView(v => { const n = Math.max(1, Math.min(5, z)); return fit({ z: n, x: (v.x * n) / v.z, y: (v.y * n) / v.z }); });
  const move = (e: PointerEvent) => {
    const f = fingers.current, was = f.get(e.pointerId); if (!was) return;
    const now = { x: e.clientX, y: e.clientY }, mate = [...f].find(([id]) => id !== e.pointerId)?.[1]; f.set(e.pointerId, now);
    if (mate) { const d0 = Math.hypot(was.x - mate.x, was.y - mate.y), d1 = Math.hypot(now.x - mate.x, now.y - mate.y); if (d0 > 5) setView(v => fit({ z: v.z * (d1 / d0), x: v.x * (d1 / d0) + (now.x - was.x) / 2, y: v.y * (d1 / d0) + (now.y - was.y) / 2 })); }
    else setView(v => fit({ ...v, x: v.x + now.x - was.x, y: v.y + now.y - was.y }));
  };
  const drop = (e: PointerEvent) => fingers.current.delete(e.pointerId);
  const turn = () => { if (!img) return; const c = document.createElement('canvas'); c.width = img.height; c.height = img.width; const g = c.getContext('2d')!; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(img, 0, 0); setImg(c); setView(v => fit({ z: v.z, x: -v.y, y: v.x }, c)); };
  const save = async () => {
    setBusy(true);
    try {
      const c = document.createElement('canvas'); c.width = c.height = OUT; paint(c, OUT);
      const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.86)); if (!blob) throw new Error('no picture');
      await api(to, blob, false); sfx('good'); toast(t('picSaved')); onClose();
    } catch (e) { console.error(e); toast(e instanceof ApiError ? e.message : t('picBad'), { bad: true }); setBusy(false); }
  };
  return (
    <div role="dialog" aria-label={t('cropTitle')} className="fade fixed inset-0 z-[55] flex flex-col bg-[#08090d] text-white">
      <header className="top flex items-center gap-2 px-3 pb-2 [--pt:10px]"><Icon label={t('cancel')} onClick={onClose}><X size={24} /></Icon><h2 className="title flex-1 text-xl">{t('cropTitle')}</h2><Icon label={t('rotate')} onClick={turn} className="bg-white/12"><RotateCw size={21} /></Icon></header>
      <div className="grid flex-1 place-items-center"><div className="relative touch-none" style={{ width: side, height: side }} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onWheel={e => zoom(view.z * (e.deltaY < 0 ? 1.08 : 0.93))}>
        <canvas ref={canvas} width={Math.round(side * 2)} height={Math.round(side * 2)} className="size-full" />
        <span className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(8_9_13/.72)] ring-2 ring-white" style={{ clipPath: 'inset(0)' }} />
      </div></div>
      <div className="bottom mx-auto w-full max-w-md px-6 [--pb:22px]"><p className="mb-2 text-center text-white/70">{t('cropNote')}</p>
        <div className="flex items-center gap-3"><ZoomOut size={20} className="text-white/70" /><input type="range" aria-label={t('zoom')} min={1} max={5} step={0.01} value={view.z} onChange={e => zoom(+e.target.value)} style={{ '--v': `${((view.z - 1) / 4) * 100}%` } as React.CSSProperties} /><ZoomIn size={20} className="text-white/70" /></div>
        <Btn className="mt-4 min-h-13 w-full text-lg" disabled={!img || busy} onClick={save}>{busy ? t('wait') : t('usePic')}</Btn></div>
    </div>
  );
}
