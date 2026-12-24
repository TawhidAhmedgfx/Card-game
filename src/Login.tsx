import { useEffect, useState } from 'react';
import { Bot, Download, Hash, KeyRound, User } from 'lucide-react';
import { ApiError, enter, findServer, go as openPage, setPrefs, useStore } from './store';
import { t } from './i18n';
import { isAndroid, isApp } from './native';
import { Btn, Logo, Pick, Sheet } from './ui';
import { GameArt } from './Games';

const latin = (x: string) => x.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
function Field({ icon, label, note, value, onChange, ...p }: { icon: React.ReactNode; label: string; note?: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">{label}</span>
      <span className="rk flex h-13 items-center gap-3 bg-s2 px-4.5 text-mute ring-1 ring-line focus-within:ring-2 focus-within:ring-acc">{icon}<input {...p} value={value} onChange={e => onChange(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-lg text-ink outline-none" /></span>
      {note && <span className="mt-1 block text-[13px] leading-snug text-mute">{note}</span>}</label>
  );
}
export function Login() {
  const { server, prefs } = useStore(s => s), [kind, setKind] = useState<'signup' | 'login'>('signup'), [locked, setLocked] = useState(false), [form, setForm] = useState(false);
  const [name, setName] = useState(''), [pin, setPin] = useState(''), [code, setCode] = useState(() => new URLSearchParams(location.search).get('g') ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (!server) return; let on = true; fetch(`${server}/api/health`).then(r => r.json()).then(j => on && setLocked(!j.fresh && j.open === false)).catch(() => {}); return () => { on = false; }; }, [server]);
  // Without an address yet, keep looking for the server
  useEffect(() => { if (server) return; const i = setInterval(() => void findServer(), 15_000); return () => clearInterval(i); }, [server]);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setErr('');
    try { await enter(kind, name.trim(), latin(pin), code.trim()); } catch (x) { setErr(x instanceof ApiError ? x.message : t('e_failed')); setBusy(false); }
  };
  const isNew = kind === 'signup';
  const open = (k: typeof kind) => { setKind(k); setErr(''); setForm(true); };
  return (
    <div className="relative h-full overflow-hidden">
      <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(110% 60% at 50% 0, color-mix(in srgb, var(--acc) 58%, transparent), transparent), radial-gradient(70% 40% at 100% 62%, color-mix(in srgb, var(--hot) 32%, transparent), transparent)' }} />
      <div className="top absolute top-0 right-0 z-10 p-3 [--pt:12px]"><div className="w-42"><Pick label={t('language')} value={prefs.lang} options={[['bn', 'বাংলা'], ['en', 'English']]} onChange={lang => setPrefs({ lang })} /></div></div>
      <div className="noscroll sides relative h-full overflow-y-auto"><div className="bottom mx-auto flex min-h-full max-w-md flex-col justify-end px-5 pt-20 [--pb:22px]">
        <div className="relative mx-auto mb-7 h-[min(34vh,250px)] min-h-32 w-full max-w-80"><span className="absolute bottom-0 left-0 h-[74%] w-[54%] -rotate-6"><GameArt id="twentynine" className="size-full rounded-[26px] shadow-2xl" /></span><span className="absolute right-0 bottom-0 h-[74%] w-[54%] rotate-6"><GameArt id="callbridge" className="size-full rounded-[26px] shadow-2xl" /></span><img src="/mascot.png" alt="" draggable={false} className="absolute top-0 left-1/2 h-[78%] -translate-x-1/2 drop-shadow-2xl" /></div>
        <h1 className="flex justify-center"><Logo h={70} /></h1><p className="mt-1 mb-7 text-center text-lg text-mute">{t('tagline')}</p>
        {server ? <><Btn kind="white" className="min-h-14 w-full text-lg" onClick={() => open('signup')}>{t('newAcc')}</Btn><Btn kind="soft" className="mt-3 min-h-14 w-full text-lg" onClick={() => open('login')}>{t('oldAcc')}</Btn></>
          : <p className="box p-4 text-center leading-snug text-mute">{t('noServer')}</p>}
        <button onClick={() => openPage({ k: 'cards' })} className="mt-2 flex min-h-13 items-center justify-center gap-2 font-semibold text-mute"><Bot size={20} />{t('practiceNoAcc')}</button>
        {!isApp && isAndroid && server && <a href={`${server}/app`} className="flex items-center justify-center gap-2 py-2 font-semibold"><Download size={19} />{t('getApp')}</a>}
        <p className="mt-2 text-center text-[13px] text-mute">Made by Tawhid Ahmed</p>
      </div></div>
      {form && server && <Sheet title={t(isNew ? 'newAcc' : 'oldAcc')} onClose={() => setForm(false)}><form onSubmit={go} className="space-y-4">
        <Field icon={<User size={20} />} label={t('name')} note={isNew ? t('nameNote') : undefined} value={name} onChange={setName} maxLength={24} autoComplete="username" required />
        <Field icon={<KeyRound size={20} />} label={t('pin')} note={isNew ? t('pinNote') : undefined} value={pin} onChange={setPin} type="password" inputMode="numeric" maxLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} required />
        {isNew && locked && <Field icon={<Hash size={20} />} label={t('groupCode')} note={t('codeNote')} value={code} onChange={setCode} maxLength={24} autoCapitalize="none" autoComplete="off" required />}
        {err && <p role="alert" className="font-semibold text-bad">{err}</p>}
        <Btn className="min-h-14 w-full text-lg" disabled={busy}>{busy ? t('wait') : t(isNew ? 'join' : 'login')}</Btn>
      </form></Sheet>}
    </div>
  );
}
