import { useEffect, useState } from 'react';
import { ArrowLeft, BatteryCharging, BellRing, BookOpen, Check, Download, Gamepad2, GraduationCap, Hash, Info, Languages, LogOut, MessageCircle, Mic, Music2, Phone, RefreshCw, Shuffle, Smartphone, Trash2, UserRoundCheck, Vibrate, Volume2, ZoomIn, type LucideIcon } from 'lucide-react';
import type { Lang } from './i18n';
import { num, t } from './i18n';
import { ApiError, findServer, say, set, setAccount, setIdeas, setPrefs, signOut, toast, useStore, type Back, type TableArt, type Theme } from './store';
import { appVersion, askBattery, batteryOk, buzz, isApp } from './native';
import { sfx, type Track } from './sound';
import { Btn, Icon, Pick, Sheet, Switch, backSrc, cx, tableSrc } from './ui';
import { Rules } from './rules';
import { GAMES, type GameId } from '../shared/table';
import { pick } from './i18n';
import { newer } from './Home';

const THEMES: [Theme, string, string, string][] = [['midnight', '#0d0e15', '#222535', '#6c55ff'], ['emerald', '#07130e', '#173026', '#1fc07c'], ['ruby', '#14090d', '#331b25', '#f13f5e'], ['ocean', '#06101b', '#162d45', '#2b97ff'], ['gold', '#0b0a08', '#26221a', '#e6b548'], ['light', '#f2f3f9', '#ffffff', '#5a46f0']];
const Dot = ({ i: I, c }: { i: LucideIcon; c: string }) => <span className="grid size-9 shrink-0 place-items-center rounded-[10px] text-white" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${c} 80%, #fff), ${c} 70%)` }}><I size={19} strokeWidth={2.2} /></span>;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section><h2 className="title mb-2.5 text-lg">{title}</h2><div className="box divide-y divide-line px-4">{children}</div></section>;
const Line = ({ icon, label, note, onClick, danger, right }: { icon: React.ReactNode; label: string; note?: string; onClick?: () => void; danger?: boolean; right?: React.ReactNode }) => <button disabled={!onClick} onClick={() => { sfx('tap', 0.7); onClick?.(); }} className="flex min-h-15 w-full items-center gap-3.5 py-2.5 text-left">{icon}<span className="min-w-0 flex-1"><span className={cx('block leading-tight font-medium', danger && 'text-bad')}>{label}</span>{note && <span className="mt-0.5 block text-[13px] leading-snug text-mute">{note}</span>}</span>{right}</button>;
const Slide = ({ label, value, onChange, onDone }: { label: string; value: number; onChange: (v: number) => void; onDone?: () => void }) => <div className="flex items-center gap-3 pb-3 pl-12.5"><Volume2 size={18} className="shrink-0 text-mute" /><input type="range" aria-label={label} min={0} max={1} step={0.05} value={value} onChange={e => onChange(+e.target.value)} onPointerUp={onDone} style={{ '--v': `${value * 100}%` } as React.CSSProperties} /></div>;

export function Settings() {
  const { prefs: p, account: a, token, users, me, code, latest, server } = useStore(s => s), admin = users[me]?.admin, [sheet, setSheet] = useState<'rules' | 'code' | 'delete' | null>(null), [ok, setOk] = useState(batteryOk);
  useEffect(() => { const f = () => setOk(batteryOk()); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  const tile = (on: boolean) => cx('tapp relative overflow-hidden rounded-2xl text-left ring-inset', on ? 'ring-3 ring-acc' : 'ring-1 ring-line'), tick = <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-acc text-on"><Check size={15} strokeWidth={3} /></span>;
  return (
    <div className="page noscroll fixed inset-0 z-40 overflow-y-auto bg-bg">
      <header className="top glass sticky top-0 z-10 flex items-center gap-2 px-2 pb-2 [--pt:10px]"><Icon label={t('back')} onClick={() => set({ settings: false })}><ArrowLeft size={23} /></Icon><h1 className="title text-2xl">{t('settings')}</h1></header>
      <div className="bottom mx-auto max-w-lg space-y-7 px-5 pt-5 [--pb:32px]">
        <section><h2 className="title mb-2.5 text-lg">{t('theme')}</h2><div className="grid grid-cols-3 gap-2.5">{THEMES.map(([id, bg, s2, acc]) => <button key={id} aria-pressed={p.theme === id} onClick={() => { sfx('open', 0.6); setPrefs({ theme: id }); }} className={tile(p.theme === id)} style={{ background: bg }}><span className="block h-24 p-2.5"><span className="block h-9 rounded-lg" style={{ background: `linear-gradient(120deg, ${acc}, color-mix(in srgb, ${acc} 30%, ${bg}))` }} /><span className="mt-1.5 flex gap-1.5"><span className="h-5 flex-1 rounded-md" style={{ background: s2 }} /><span className="h-5 flex-1 rounded-md" style={{ background: s2 }} /></span><span className="mt-1.5 block h-2 w-1/2 rounded-full" style={{ background: acc }} /></span>{p.theme === id && tick}<span className="block bg-s1 px-2.5 py-2 text-sm font-semibold">{t(`t_${id}`)}</span></button>)}</div></section>
        <section><h2 className="title mb-2.5 text-lg">{t('tableStyle')}</h2><div className="noscroll -mx-5 flex gap-2.5 overflow-x-auto px-5">{(['emerald', 'royal', 'ruby', 'violet', 'carbon'] as TableArt[]).map(x => <button key={x} aria-label={`${t('tableStyle')}: ${x}`} aria-pressed={p.table === x} onClick={() => { sfx('tap'); setPrefs({ table: x }); }} className={cx(tile(p.table === x), 'grid h-24 w-40 shrink-0 place-items-center bg-s1 px-2')}><img src={tableSrc(x)} alt="" className="w-full" />{p.table === x && tick}</button>)}</div></section>
        <section><h2 className="title mb-2.5 text-lg">{t('cardBack')}</h2><div className="grid grid-cols-4 gap-2.5">{(['red', 'navy', 'green', 'black'] as Back[]).map(x => <button key={x} aria-label={`${t('cardBack')}: ${x}`} aria-pressed={p.back === x} onClick={() => { sfx('deal'); setPrefs({ back: x }); }} className={cx(tile(p.back === x), 'grid place-items-center bg-s1 py-3')}><img src={backSrc(x)} alt="" className="w-14 rounded-[5px]" />{p.back === x && tick}</button>)}</div></section>
        <Group title={t('language')}><div className="flex items-center gap-3.5 py-3"><Dot i={Languages} c="#4c8dff" /><div className="flex-1"><Pick<Lang> label={t('language')} value={p.lang} options={[['bn', 'বাংলা'], ['en', 'English']]} onChange={lang => setPrefs({ lang })} /></div></div></Group>
        <Group title={t('sound')}>
          <div><Switch icon={<Dot i={Volume2} c="#ff7a45" />} on={p.sfx} onChange={x => setPrefs({ sfx: x })} label={t('sfx')} />{p.sfx && <Slide label={t('sfx')} value={p.sfxVol} onChange={x => setPrefs({ sfxVol: x })} onDone={() => sfx('throw')} />}</div>
          <div><Switch icon={<Dot i={Music2} c="#e0409a" />} on={p.music} onChange={x => setPrefs({ music: x })} label={t('music')} />{p.music && <><Slide label={t('music')} value={p.musicVol} onChange={x => setPrefs({ musicVol: x })} /><div className="pb-3.5"><Pick<Track> label={t('track')} value={p.track} options={[['lounge', t('lounge')], ['deshi', t('deshi')], ['lofi', t('lofi')]]} onChange={track => setPrefs({ track })} /></div></>}</div>
          <Switch icon={<Dot i={Vibrate} c="#8a63ff" />} on={p.vibrate} onChange={x => { setPrefs({ vibrate: x }); if (x) buzz(30); }} label={t('vibrate')} />
        </Group>
        <Group title={t('game')}>
          <div className="py-3"><div className="mb-3 flex items-center gap-3.5"><Dot i={Shuffle} c="#1ea97c" /><span className="font-medium">{t('shuffleAnim')}</span></div><Pick label={t('shuffleAnim')} value={p.shuffle} options={[['full', t('full')], ['quick', t('quick')], ['off', t('off')]]} onChange={shuffle => setPrefs({ shuffle })} /></div>
          <Switch icon={<Dot i={Smartphone} c="#4c8dff" />} on={p.tapPlay} onChange={x => setPrefs({ tapPlay: x })} label={t('tapPlay')} note={t('tapPlayNote')} />
          <Switch icon={<Dot i={ZoomIn} c="#e08a1e" />} on={p.bigCards} onChange={x => setPrefs({ bigCards: x })} label={t('bigCards')} />
          <Line icon={<Dot i={BookOpen} c="#d94a5c" />} label={t('rules')} onClick={() => setSheet('rules')} />
        </Group>
        <Group title={t('tutor')}>
          <Switch icon={<Dot i={GraduationCap} c="#8a63ff" />} on={p.teach} onChange={x => setPrefs({ teach: x })} label={t('tutorTrain')} note={t('tutorTrainNote')} />
          <Switch icon={<Dot i={Gamepad2} c="#e0a21e" />} on={p.ideas} onChange={setIdeas} label={t('tutorReal')} note={t('tutorRealNote')} />
          <Switch icon={<Dot i={Mic} c="#1ea97c" />} on={p.speak} onChange={x => setPrefs({ speak: x })} label={t('speak')} note={t('speakNote')} />
        </Group>
        {token && <><Group title={t('notif')}>
          <Switch icon={<Dot i={MessageCircle} c="#4c8dff" />} on={a.msgs} onChange={x => setAccount({ msgs: x })} label={t('nMsgs')} /><Switch icon={<Dot i={Phone} c="#1ea97c" />} on={a.calls} onChange={x => setAccount({ calls: x })} label={t('nCalls')} /><Switch icon={<Dot i={Gamepad2} c="#ff7a45" />} on={a.games} onChange={x => setAccount({ games: x })} label={t('nGames')} />
          {isApp && <Switch icon={<Dot i={BellRing} c="#e0409a" />} on={p.bg} onChange={x => setPrefs({ bg: x })} label={t('nBg')} note={t('nBgNote')} />}
          {isApp && p.bg && !ok && <Line icon={<Dot i={BatteryCharging} c="#e0a21e" />} label={t('battery')} note={t('batteryNote')} onClick={askBattery} />}
        </Group>
        <Group title={t('privacy')}><Switch icon={<Dot i={UserRoundCheck} c="#1ea97c" />} on={a.showOnline} onChange={x => setAccount({ showOnline: x })} label={t('showOnline')} />{admin && <Line icon={<Dot i={Hash} c="#8a63ff" />} label={t('groupCode')} note={t('groupNote')} onClick={() => setSheet('code')} right={<b className="text-acc">{code}</b>} />}</Group></>}
        <Group title={t('about')}>
          <Line icon={<Dot i={Info} c="#6a7180" />} label={t('version')} note={t('credits')} right={<span className="text-mute">{num(appVersion())}</span>} />
          {isApp && (newer(latest) ? <Line icon={<Dot i={Download} c="#1ea97c" />} label={t('updateReady', num(latest!))} note={t('updateNote')} onClick={() => { location.href = `${server}/app`; }} /> : <Line icon={<Dot i={RefreshCw} c="#4c8dff" />} label={t('update')} onClick={async () => { await findServer(); toast(t(newer(latest) ? 'updateReady' : 'ok', num(latest ?? ''))); }} />)}
        </Group>
        {token && <Group title={t('account')}><Line icon={<Dot i={LogOut} c="#6a7180" />} label={t('logout')} onClick={() => signOut()} /><Line icon={<Dot i={Trash2} c="#e0425b" />} label={t('delAcc')} danger onClick={() => setSheet('delete')} /></Group>}
        <p className="pt-1 text-center text-sm text-mute">Made by Tawhid Ahmed</p>
      </div>
      {sheet === 'rules' && <Sheet title={t('rules')} onClose={() => setSheet(null)}><div className="space-y-6">{(Object.keys(GAMES) as GameId[]).map(g => <div key={g}><h3 className="title mb-2 text-lg text-acc">{pick(GAMES[g].name)}</h3><Rules game={g} /></div>)}</div></Sheet>}
      {sheet === 'code' && <CodeForm now={code ?? ''} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <Sheet title={t('delSure')} onClose={() => setSheet(null)}><p className="leading-snug text-mute">{t('delNote')}</p><div className="mt-5 flex gap-3"><Btn kind="soft" className="flex-1" onClick={() => setSheet(null)}>{t('cancel')}</Btn><Btn kind="bad" className="flex-1" onClick={() => signOut(true).catch(e => toast(e instanceof ApiError ? e.message : t('e_failed'), { bad: true }))}>{t('delYes')}</Btn></div></Sheet>}
    </div>
  );
}
function CodeForm({ now, onClose }: { now: string; onClose: () => void }) {
  const [code, setCode] = useState(now);
  return <Sheet title={t('groupCode')} onClose={onClose}><form onSubmit={e => { e.preventDefault(); if (code.trim() !== now) say({ t: 'groupCode', code: code.trim() }); onClose(); }} className="space-y-4"><p className="text-mute">{t('groupNote')}</p><input aria-label={t('groupCode')} value={code} onChange={e => setCode(e.target.value)} maxLength={24} autoCapitalize="none" className="rk h-13 w-full bg-s2 px-4.5 text-lg outline-none focus:ring-2 focus:ring-acc" /><Btn className="w-full" disabled={code.trim().length < 4}>{t('save')}</Btn></form></Sheet>;
}
