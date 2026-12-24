import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { findServer, get, set, toast, useStore } from './store';
import { num, t } from './i18n';
import { isApp, onUpdate, startUpdate } from './native';
import { Btn, Icon } from './ui';

export const newer = (a: string | null) => { if (!a) return false; const x = a.split('.').map(Number), y = __VERSION__.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** Android tells us how it goes: a percentage, "install", "allow", "done" or "fail". */
onUpdate(x => { const n = Number(x); if (x === 'fail') { set({ update: null }); toast(t('upFail'), { bad: true }); } else if (x === 'done') set({ update: null }); else set({ update: Number.isFinite(n) ? n : (x as 'install' | 'allow') }); });
export function runUpdate() { const { server, latest } = get(); if (!latest) return; set({ update: 0 }); if (!startUpdate(`${server}/app`, latest)) { set({ update: null }); location.href = `${server}/app`; } }

/** Shows on Home as soon as a newer version exists. Settings has the same button. */
export function UpdateCard({ always }: { always?: boolean }) {
  const { latest, update } = useStore(s => s), [gone, setGone] = useState(false);
  useEffect(() => { const i = setInterval(() => void findServer(), 30 * 60_000); return () => clearInterval(i); }, []);
  if (!isApp || !newer(latest) || (gone && !always && update === null)) return null;
  return (
    <section role="status" className="r mb-3 overflow-hidden p-4 text-white" style={{ background: 'linear-gradient(135deg, #ff5b97, #ee2458 55%, #8f2be0)' }}>
      <div className="flex items-center gap-3.5"><img src="/icon-192.png" alt="" className="size-13 shrink-0 rounded-[15px] ring-2 ring-white/50" /><span className="min-w-0 flex-1"><b className="title block text-lg">{t('upTitle', num(latest!))}</b><span className="block text-sm leading-tight text-white/85">{update === 'allow' ? t('upAllow') : t('upNote')}</span></span>{!always && update === null && <Icon label={t('later')} onClick={() => setGone(true)} className="-mt-3 -mr-2 self-start"><X size={20} /></Icon>}</div>
      {typeof update === 'number' && <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/25"><div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.max(4, update)}%` }} /></div>}
      <Btn kind="white" className="mt-3 w-full" disabled={update !== null && update !== 'allow'} onClick={runUpdate}><Download size={19} />{typeof update === 'number' ? t('upLoad', num(update)) : update === 'install' ? t('upInstall') : t('upNow')}</Btn>
    </section>
  );
}
