import { useEffect, useState } from 'react';
import { BellRing, Download, X } from 'lucide-react';
import { findServer, get, set, toast, useStore } from './store';
import { num, t } from './i18n';
import { onlyDz, askBattery, batteryOk, isApp, onUpdate, restart, startUpdate } from './native';
import { sfx } from './sound';
import { Btn, Icon, WinkP } from './ui'; import { DzMark } from './dz/Mark';

const own = (s: string) => onlyDz ? s.replace('Plaxo', 'Dead Zone') : s;
export const newer = (a: string | null) => { if (!a) return false; const x = a.split('.').map(Number), y = __VERSION__.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** The new version is on the phone: a short finish, then it opens by itself. */
function open() { set({ update: 'open' }); sfx('good', 0.7); setTimeout(restart, 750); }
/** The phone tells us how it goes: a percentage, "ready", or when Android has to install: "install", "allow", "done". "fail" when it did not work. */
onUpdate(x => { const n = Number(x); if (x === 'ready') open(); else if (x === 'fail') { set({ update: null }); toast(t('upFail'), { bad: true }); } else if (x === 'apk') { set({ update: null }); toast(t('lan_apkN'), { bad: true, long: true }); } else if (x === 'done') set({ update: null }); else set({ update: Number.isFinite(n) ? n : (x as 'install' | 'allow') }); });
export function runUpdate() {
  const { server, latest } = get(); if (!latest || !server) return; set({ update: 0 });
  if (startUpdate(server)) return;
  // In a browser the new version is one reload away. Fetch it first, so nothing flashes.
  let n = 0; const got = fetch('/', { cache: 'reload' }).then(r => r.ok).catch(() => false), i = setInterval(() => { n = Math.min(94, n + 7); set({ update: n }); }, 70);
  void Promise.all([got, new Promise(r => setTimeout(r, 1000))]).then(([ok]) => { clearInterval(i); if (ok) open(); else { set({ update: null }); toast(t('upFail'), { bad: true }); } });
}

/** Shows on Home as soon as a newer version exists. Settings has the same button. */
export function UpdateCard({ always }: { always?: boolean }) {
  const { latest, update } = useStore(s => s), [gone, setGone] = useState(false);
  useEffect(() => { const i = setInterval(() => void findServer(), 30 * 60_000); return () => clearInterval(i); }, []);
  if (!newer(latest) || (gone && !always && update === null)) return null;
  return (
    <section role="status" className="r sheet mb-3 overflow-hidden p-4 text-white" style={{ background: 'linear-gradient(135deg, #ff5b97, #ee2458 55%, #8f2be0)' }}>
      <div className="flex items-center gap-3.5"><img src="/icon-192.png" alt="" className="size-13 shrink-0 rounded-[15px] ring-2 ring-white/50" /><span className="min-w-0 flex-1"><b className="title block text-lg">{t('upTitle', num(latest!))}</b><span className="block text-sm leading-tight text-white/85">{update === 'allow' ? t('upAllow') : t('upNote')}</span></span>{!always && update === null && <Icon label={t('later')} onClick={() => setGone(true)} className="-mt-3 -mr-2 self-start"><X size={20} /></Icon>}</div>
      <Btn kind="white" className="mt-3 w-full" disabled={update !== null && update !== 'allow'} onClick={runUpdate}><Download size={19} />{t('upNow')}</Btn>
    </section>
  );
}
/** Covers the screen while the update runs, so it is clear that something happens. */
export function UpdateScreen() {
  const { update, latest } = useStore(s => s); if (update === null || update === 'allow') return null;
  const done = typeof update !== 'number', p = done ? 100 : Math.max(3, update), r = 104, all = 2 * Math.PI * r;
  return (
    <div role="alertdialog" aria-label={t('upBusy')} className="fade fixed inset-0 z-[70] grid place-items-center text-white" style={{ background: onlyDz ? '#0c0f10' : 'radial-gradient(70% 50% at 50% 42%, #4a1238, #100c16 78%) #100c16' }}>
      <div className="px-8 text-center">
        <div className="relative mx-auto size-60"><svg viewBox="0 0 240 240" className="absolute inset-0 -rotate-90" aria-hidden><defs><linearGradient id="ug" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff7db4" /><stop offset="1" stopColor="#8f5bff" /></linearGradient></defs><circle cx="120" cy="120" r={r} fill="none" stroke="#ffffff1c" strokeWidth="11" /><circle cx="120" cy="120" r={r} fill="none" stroke="url(#ug)" strokeWidth="11" strokeLinecap="round" strokeDasharray={all} strokeDashoffset={all * (1 - p / 100)} style={{ transition: 'stroke-dashoffset .3s ease-out' }} /></svg>
          <span className="absolute inset-0 grid place-items-center">{onlyDz ? <DzMark size={42} /> : <span className="bob"><WinkP h={124} /></span>}</span></div>
        <h2 className="title mt-7 text-2xl">{own(t(update === 'open' ? 'upOpening' : update === 'install' ? 'upInstall' : 'upBusy'))}</h2>
        <p role="progressbar" aria-valuenow={Math.round(p)} className="mt-1.5 text-white/75">{done ? own(`Plaxo ${num(latest ?? '')}`) : `${t('upNew')}, ${num(Math.round(p))}%`}</p>
      </div>
    </div>
  );
}
/** After an update: say so once. */
export function greetNew() {
  try { const was = localStorage.getItem('ver'); localStorage.setItem('ver', __VERSION__); if (was && was !== __VERSION__) setTimeout(() => toast(own(t('upDoneT', num(__VERSION__)))), 2300); } catch { /* private mode */ }
}
/** Phones that save battery close our connection, and then every notice comes late. Asks once for the permission that prevents it. */
export function BatteryCard() {
  const read = () => { try { return !!localStorage.getItem('batAsk'); } catch { return true; } }, bg = useStore(s => s.prefs.bg), [gone, setGone] = useState(read), [ok, setOk] = useState(batteryOk);
  useEffect(() => { const f = () => setOk(batteryOk()); document.addEventListener('visibilitychange', f); addEventListener('focus', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); }; }, []);
  if (!isApp || !bg || ok || gone) return null;
  const close = () => { try { localStorage.setItem('batAsk', '1'); } catch { /* private mode */ } setGone(true); };
  return <section className="box mb-3 p-4"><div className="flex items-start gap-3.5"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-[#2a1c00]"><BellRing size={21} /></span><span className="min-w-0 flex-1"><b className="block leading-tight font-bold">{t('noticeT')}</b><span className="mt-1 block text-sm leading-snug text-mute">{t('noticeN')}</span></span><Icon label={t('later')} onClick={close} className="-mt-2.5 -mr-2.5"><X size={20} /></Icon></div><Btn className="mt-3 min-h-11 w-full" onClick={askBattery}>{t('noticeB')}</Btn></section>;
}
