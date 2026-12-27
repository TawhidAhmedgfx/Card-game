import { useEffect, useState } from 'react';
import { Ban, BatteryCharging, BellRing, BookOpen, Check, ChevronRight, Gamepad2, GraduationCap, Heart, Info, Languages, LogOut, MessageCircle, Mic, Music2, Phone, RefreshCw, Share2, ShieldCheck, Shuffle, Smartphone, Spade, Trash2, UserRoundCheck, Vibrate, Video, Volume2, ZoomIn, type LucideIcon } from 'lucide-react';
import type { Lang } from './i18n';
import { num, t } from './i18n';
import { ApiError, findServer, get, go, setAccount, setIdeas, setPrefs, signOut, toast, useStore, type Back, type TableArt, type Theme } from './store';
import { askBattery, batteryOk, buzz, isApp, isPc } from './native';
import { sfx, type Track } from './sound';
import { Avatar, Btn, PageView, Pick, Sheet, Switch, backSrc, cx, tableSrc } from './ui';
import { Rules } from './rules';
import { PLAYS, gameName } from './Games';
import { RelButton } from './Friends';
import { UpdateCard, newer } from './Update';
import { shareApp } from './Share';

const THEMES: [Theme, string, string, string][] = [['plaxo', '#100c16', '#292134', '#f5336b'], ['midnight', '#0d0e15', '#222535', '#6c55ff'], ['emerald', '#07130e', '#173026', '#1fc07c'], ['ruby', '#14090d', '#331b25', '#f13f5e'], ['ocean', '#06101b', '#162d45', '#2b97ff'], ['gold', '#0b0a08', '#26221a', '#e6b548'], ['light', '#f2f3f9', '#ffffff', '#5a46f0']];
const Dot = ({ i: I, c }: { i: LucideIcon; c: string }) => <span className="grid size-9 shrink-0 place-items-center rounded-[10px] text-white" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${c} 80%, #fff), ${c} 70%)` }}><I size={19} strokeWidth={2.2} /></span>;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section><h2 className="title mb-2.5 text-lg">{title}</h2><div className="box divide-y divide-line px-4">{children}</div></section>;
const Line = ({ icon, label, note, onClick, danger, right }: { icon: React.ReactNode; label: string; note?: string; onClick?: () => void; danger?: boolean; right?: React.ReactNode }) => <button disabled={!onClick} onClick={() => { sfx('tap', 0.7); onClick?.(); }} className="flex min-h-15 w-full items-center gap-3.5 py-2.5 text-left">{icon}<span className="min-w-0 flex-1"><span className={cx('block leading-tight font-medium', danger && 'text-bad')}>{label}</span>{note && <span className="mt-0.5 block text-[13px] leading-snug text-mute">{note}</span>}</span>{right}</button>;
const Slide = ({ label, value, onChange, onDone }: { label: string; value: number; onChange: (v: number) => void; onDone?: () => void }) => <div className="flex items-center gap-3 pb-3 pl-12.5"><Volume2 size={18} className="shrink-0 text-mute" /><input type="range" aria-label={label} min={0} max={1} step={0.05} value={value} onChange={e => onChange(+e.target.value)} onPointerUp={onDone} style={{ '--v': `${value * 100}%` } as React.CSSProperties} /></div>;

const tile = (on: boolean) => cx('tapp relative overflow-hidden rounded-2xl text-left', on ? 'outline-3 outline-acc' : 'outline-1 -outline-offset-1 outline-line');
const tick = <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-acc text-on"><Check size={15} strokeWidth={3} /></span>;

/** Settings for the whole app. The card games have their own page. */
export function Settings() {
  const { prefs: p, account: a, token, users, me, latest, rels, off } = useStore(s => s), admin = users[me]?.admin, blocked = Object.keys(rels).filter(u => rels[u] === 'blocked'), [sheet, setSheet] = useState<'blocked' | 'delete' | null>(null), [ok, setOk] = useState(batteryOk);
  useEffect(() => { const f = () => setOk(batteryOk()); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  return (
    <PageView title={t('appSettings')}>
      <div className="space-y-7">
        <UpdateCard always />
        {admin && <button onClick={() => { sfx('tap'); go({ k: 'admin' }); }} className="tapp r flex w-full items-center gap-3.5 p-4 text-left text-white" style={{ background: 'linear-gradient(120deg, #2a1c3b, #6b2bd9)' }}><ShieldCheck size={26} className="shrink-0" /><span className="min-w-0 flex-1"><b className="block leading-tight font-bold">{t('ownerT')}</b><span className="text-sm text-white/75">{t('ownerNote')}</span></span></button>}
        <Group title={t('friends')}><Line icon={<Dot i={Share2} c="#f0335f" />} label={t('shareApp')} note={t('shareAppNote')} onClick={() => void shareApp()} right={<ChevronRight size={20} className="shrink-0 text-mute" />} /></Group>
        <Group title={t('gamesHere')}><Line icon={<Dot i={Spade} c="#1ea97c" />} label={t('cards')} note={t('cardSettings')} onClick={() => go({ k: 'cardSettings' })} /></Group>
        <section><h2 className="title mb-2.5 text-lg">{t('theme')}</h2><div className="grid grid-cols-3 gap-2.5">{THEMES.map(([id, bg, s2, acc]) => <button key={id} aria-pressed={p.theme === id} onClick={() => { sfx('open', 0.6); setPrefs({ theme: id }); }} className={tile(p.theme === id)} style={{ background: bg }}><span className="block h-20 p-2.5"><span className="block h-7 rounded-lg" style={{ background: `linear-gradient(120deg, ${acc}, color-mix(in srgb, ${acc} 30%, ${bg}))` }} /><span className="mt-1.5 flex gap-1.5"><span className="h-4 flex-1 rounded-md" style={{ background: s2 }} /><span className="h-4 flex-1 rounded-md" style={{ background: s2 }} /></span><span className="mt-1.5 block h-2 w-1/2 rounded-full" style={{ background: acc }} /></span>{p.theme === id && tick}<span className="block truncate bg-s1 px-2.5 py-2 text-sm font-semibold">{t(`t_${id}`)}</span></button>)}</div></section>
        <section><div className="mb-2.5 flex items-center gap-2.5"><Languages size={20} className="text-mute" /><h2 className="title text-lg">{t('language')}</h2></div><Pick<Lang> label={t('language')} value={p.lang} options={[['bn', 'বাংলা'], ['en', 'English']]} onChange={lang => setPrefs({ lang })} /></section>
        <Group title={t('sound')}>
          <div><Switch icon={<Dot i={Volume2} c="#4c8dff" />} on={p.sfx} onChange={x => setPrefs({ sfx: x })} label={t('sfx')} />{p.sfx && <Slide label={t('sfx')} value={p.sfxVol} onChange={x => setPrefs({ sfxVol: x })} onDone={() => sfx('throw')} />}</div>
          <Switch icon={<Dot i={Vibrate} c="#8a63ff" />} on={p.vibrate} onChange={x => { setPrefs({ vibrate: x }); if (x) buzz(30); }} label={t('vibrate')} />
        </Group>
        {token && <><Group title={t('notif')}>
          <Switch icon={<Dot i={MessageCircle} c="#4c8dff" />} on={a.msgs} onChange={x => setAccount({ msgs: x })} label={t('nMsgs')} /><Switch icon={<Dot i={Phone} c="#1ea97c" />} on={a.calls} onChange={x => setAccount({ calls: x })} label={t('nCalls')} /><Switch icon={<Dot i={Gamepad2} c="#ff7a45" />} on={a.games} onChange={x => setAccount({ games: x })} label={t('nGames')} /><Switch icon={<Dot i={Heart} c="#f0335f" />} on={a.social} onChange={x => setAccount({ social: x })} label={t('nSocial')} />
          {isApp && !isPc && <Switch icon={<Dot i={BellRing} c="#e0409a" />} on={p.bg} onChange={x => setPrefs({ bg: x })} label={t('nBg')} note={t('nBgNote')} />}
          {isApp && p.bg && !ok && <Line icon={<Dot i={BatteryCharging} c="#e0a21e" />} label={t('battery')} note={t('batteryNote')} onClick={askBattery} />}
        </Group>
        <section><Group title={t('reachMe')}><Switch icon={<Dot i={Video} c="#8f5bff" />} on={a.video} onChange={x => setAccount({ video: x })} label={t('myVideo')} note={off.video || off.voice ? t('closedNow') : undefined} /><Switch icon={<Dot i={Phone} c="#1ea97c" />} on={a.voice} onChange={x => setAccount({ voice: x })} label={t('myVoice')} note={off.voice ? t('closedNow') : undefined} /><Switch icon={<Dot i={MessageCircle} c="#4c8dff" />} on={a.chat} onChange={x => setAccount({ chat: x })} label={t('myChat')} note={off.chat ? t('closedNow') : undefined} /></Group><p className="mt-2 px-1 text-sm text-mute">{t('myOffNote')}</p></section>
        <Group title={t('privacy')}><Switch icon={<Dot i={UserRoundCheck} c="#1ea97c" />} on={a.showOnline} onChange={x => setAccount({ showOnline: x })} label={t('showOnline')} /><Line icon={<Dot i={Ban} c="#6a7180" />} label={t('blockedL')} onClick={() => setSheet('blocked')} right={<span className="text-mute">{num(blocked.length)}</span>} /></Group></>}
        <Group title={t('about')}>
          <Line icon={<img src="/icon-192.png" alt="" className="size-9 rounded-[10px]" />} label="Plaxo" note={t('credits')} right={<span className="text-mute">{num(__VERSION__)}</span>} />
          {!newer(latest) && <Line icon={<Dot i={RefreshCw} c="#4c8dff" />} label={t('update')} onClick={async () => { await findServer(); if (!newer(get().latest)) toast(t('upToDate')); }} />}
        </Group>
        {token && <Group title={t('account')}><Line icon={<Dot i={LogOut} c="#6a7180" />} label={t('logout')} onClick={() => signOut()} /><Line icon={<Dot i={Trash2} c="#e0425b" />} label={t('delAcc')} danger onClick={() => setSheet('delete')} /></Group>}
        <p className="pt-1 text-center text-sm text-mute">Made by Tawhid Ahmed</p>
      </div>
      {sheet === 'blocked' && <Sheet title={t('blockedL')} onClose={() => setSheet(null)}>{blocked.length ? <ul className="divide-y divide-line">{blocked.map(u => <li key={u} className="flex min-h-16 items-center gap-3"><Avatar u={users[u]} size={42} /><span className="min-w-0 flex-1 truncate font-medium">{users[u]?.name}</span><RelButton id={u} /></li>)}</ul> : <p className="text-mute">{t('emptyL')}</p>}</Sheet>}
      {sheet === 'delete' && <Sheet title={t('delSure')} onClose={() => setSheet(null)}><p className="leading-snug text-mute">{t('delNote')}</p><div className="mt-5 flex gap-3"><Btn kind="soft" className="flex-1" onClick={() => setSheet(null)}>{t('cancel')}</Btn><Btn kind="bad" className="flex-1" onClick={() => signOut(true).catch(e => toast(e instanceof ApiError ? e.message : t('e_failed'), { bad: true }))}>{t('delYes')}</Btn></div></Sheet>}
    </PageView>
  );
}
/** Everything that only matters at the card table. */
export function CardSettings() {
  const p = useStore(s => s.prefs), [rules, setRules] = useState(false);
  return (
    <PageView title={t('cardSettings')}>
      <div className="space-y-7">
        <section><h2 className="title mb-2.5 text-lg">{t('tableStyle')}</h2><div className="noscroll -mx-5 flex gap-2.5 overflow-x-auto px-5">{(['emerald', 'royal', 'ruby', 'violet', 'carbon'] as TableArt[]).map(x => <button key={x} aria-label={`${t('tableStyle')}: ${x}`} aria-pressed={p.table === x} onClick={() => { sfx('tap'); setPrefs({ table: x }); }} className={cx(tile(p.table === x), 'grid h-24 w-40 shrink-0 place-items-center bg-s1 px-2')}><img src={tableSrc(x)} alt="" className="w-full" />{p.table === x && tick}</button>)}</div></section>
        <section><h2 className="title mb-2.5 text-lg">{t('cardBack')}</h2><div className="flex gap-2.5">{(['red', 'navy', 'green', 'black'] as Back[]).map(x => <button key={x} aria-label={`${t('cardBack')}: ${x}`} aria-pressed={p.back === x} onClick={() => { sfx('tap'); setPrefs({ back: x }); }} className={cx(tile(p.back === x), 'min-w-0 flex-1 bg-s1 p-2.5')}><img src={backSrc(x)} alt="" className="mx-auto w-full max-w-20 rounded-md" />{p.back === x && tick}</button>)}</div></section>
        <Group title={t('game')}>
          <div className="py-3"><div className="mb-3 flex items-center gap-3.5"><Dot i={Shuffle} c="#1ea97c" /><span className="font-medium">{t('shuffleAnim')}</span></div><Pick label={t('shuffleAnim')} value={p.shuffle} options={[['full', t('full')], ['quick', t('quick')], ['off', t('off')]]} onChange={shuffle => setPrefs({ shuffle })} /></div>
          <Switch icon={<Dot i={Smartphone} c="#4c8dff" />} on={p.tapPlay} onChange={x => setPrefs({ tapPlay: x })} label={t('tapPlay')} note={t('tapPlayNote')} />
          <Switch icon={<Dot i={ZoomIn} c="#e08a1e" />} on={p.bigCards} onChange={x => setPrefs({ bigCards: x })} label={t('bigCards')} />
          <div><Switch icon={<Dot i={Music2} c="#e0409a" />} on={p.music} onChange={x => setPrefs({ music: x })} label={t('music')} />{p.music && <><Slide label={t('music')} value={p.musicVol} onChange={x => setPrefs({ musicVol: x })} /><div className="pb-3.5"><Pick<Track> label={t('track')} value={p.track} options={[['lounge', t('lounge')], ['deshi', t('deshi')], ['lofi', t('lofi')]]} onChange={track => setPrefs({ track })} /></div></>}</div>
          <Line icon={<Dot i={BookOpen} c="#d94a5c" />} label={t('rules')} onClick={() => setRules(true)} />
        </Group>
        <Group title={t('tutor')}>
          <Switch icon={<Dot i={GraduationCap} c="#8a63ff" />} on={p.teach} onChange={x => setPrefs({ teach: x })} label={t('tutorTrain')} note={t('tutorTrainNote')} />
          <Switch icon={<Dot i={Gamepad2} c="#e0a21e" />} on={p.ideas} onChange={setIdeas} label={t('tutorReal')} note={t('tutorRealNote')} />
          <Switch icon={<Dot i={Mic} c="#1ea97c" />} on={p.speak} onChange={x => setPrefs({ speak: x })} label={t('speak')} note={t('speakNote')} />
        </Group>
      </div>
      {rules && <Sheet title={t('rules')} onClose={() => setRules(false)}><div className="space-y-6">{PLAYS.map(g => <div key={g}><h3 className="title mb-2 text-lg text-acc">{gameName(g)}</h3><Rules game={g} /></div>)}</div></Sheet>}
    </PageView>
  );
}
