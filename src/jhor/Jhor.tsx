// The way into ঝড়: its cover, rooms with friends, practice, and the weapons.
import { useState, type ReactNode } from 'react';
import { ChevronRight, Crown, Hash, LogOut, Mic, MicOff, Play, Plus, Share2, Target, UserMinus, Users } from 'lucide-react';
import { GUNS, GUN_IDS, MAPS, MAX_PLAYERS, MODES, TEAM, TINTS, type MapId, type Mode } from '../../shared/jhor/data';
import type { FightInfo } from '../../shared/jhor/lobby';
import { fight, get, practiceFight, set, toast, useStore } from '../store';
import { num, pick, t } from '../i18n';
import { sfx } from '../sound';
import { voice } from '../rtc';
import { Avatar, Btn, Head, Icon, PageView, Pick, Sheet, Stack, Switch, cx } from '../ui';
import { CodeSheet, ShareRoom } from '../Share';
import { art, w } from './words';

const MAP_IDS = Object.keys(MAPS) as MapId[], MODE_IDS = Object.keys(MODES) as Mode[];
export const jhorName = () => pick({ bn: 'ঝড়', en: 'Jhor' });
/** The name as a mark: slanted like rain in a storm. */
export const JhorMark = ({ size = 56, className }: { size?: number; className?: string }) => <span className={cx('title inline-block -skew-x-8 leading-none text-white', className)} style={{ fontSize: size, fontWeight: 800, textShadow: '0 .045em 0 #a1123c, 0 .1em .22em rgb(10 4 14 / .55)' }}>{jhorName()}</span>;
const best = (): { level: number; kills: number } | null => { try { return JSON.parse(localStorage.getItem('jhorBest') ?? 'null'); } catch { return null; } };

function MapPick({ value, onChange }: { value: MapId; onChange?: (m: MapId) => void }) {
  return <div role="radiogroup" aria-label={w('map')} className="grid grid-cols-3 gap-2.5">{MAP_IDS.map(m => <button key={m} role="radio" aria-checked={m === value} disabled={!onChange} onClick={() => { sfx('tap'); onChange?.(m); }} className={cx('tapp relative overflow-hidden rounded-2xl text-left text-white', m === value ? 'ring-3 ring-acc' : onChange ? 'opacity-75' : 'opacity-40')}><img src={art(m)} alt="" draggable={false} className="h-24 w-full object-cover" /><span className="absolute inset-x-0 bottom-0 px-2.5 pt-6 pb-1.5 text-sm leading-tight font-bold" style={{ background: 'linear-gradient(transparent, rgb(8 5 14 / .88))' }}>{pick(MAPS[m].name)}</span></button>)}</div>;
}
const Field = ({ label, children }: { label: string; children: ReactNode }) => <div><p className="mb-1.5 text-[15px] font-semibold">{label}</p>{children}</div>;

export function JhorPage() {
  const room = useStore(s => s.fight); return room ? <Room /> : <Door />;
}
function Door() {
  const s = useStore(x => x), [sheet, setSheet] = useState<'make' | 'practice' | 'code' | null>(null), [mode, setMode] = useState<Mode>('solo'), [map, setMap] = useState<MapId>('outpost'), [open, setOpen] = useState(false), b = best();
  return (
    <PageView title={jhorName()} className="pt-0!">
      <div className="-mx-5 mb-5 overflow-hidden sm:mx-0 sm:rounded-3xl"><div className="relative h-[min(76vw,400px,62vh)]"><img src={art('hero')} alt="" draggable={false} className="size-full object-cover object-[50%_12%]" /><div className="absolute inset-0" style={{ background: 'linear-gradient(transparent 46%, var(--bg) 98%)' }} />
        <div className="absolute inset-x-5 bottom-1"><JhorMark size={74} /><p className="mt-1 text-[17px] font-semibold">{w('tag')}, {w('upTo')}</p></div></div></div>
      <div className="space-y-7">
        <div className="grid gap-2.5"><Btn className="min-h-14 w-full text-lg" onClick={() => (s.token ? setSheet('make') : toast(t('e_net'), { bad: true }))}><Users size={21} />{w('play')}</Btn>
          <div className="grid grid-cols-2 gap-2.5"><Btn kind="soft" onClick={() => setSheet('practice')}><Target size={19} />{w('practice')}</Btn><Btn kind="soft" onClick={() => setSheet('code')}><Hash size={19} />{w('haveCode')}</Btn></div></div>
        {s.fights.length > 0 && <section><Head>{w('live')}</Head><div className="space-y-3">{s.fights.map(f => <RoomCard key={f.id} f={f} onCode={() => setSheet('code')} />)}</div></section>}
        <section><Head>{w('how')}</Head><ul className="box space-y-3 p-4 leading-snug">{(['how1', 'how2', 'how3', 'how4', 'how5'] as const).map(k => <li key={k} className="flex gap-3"><span className="mt-[.55em] size-1.5 shrink-0 rounded-full bg-acc" />{w(k)}</li>)}</ul></section>
        <section><Head>{w('guns')}</Head><ul className="grid gap-2.5 sm:grid-cols-2">{GUN_IDS.map(id => { const g = GUNS[id], bars = [[w('dmg'), Math.min(1, (g.dmg * g.pellets) / 150)], [w('rate'), Math.min(1, Math.sqrt(g.rpm / 860))], [w('range'), Math.min(1, Math.sqrt(g.far / 240))]] as const; return <li key={id} className="box flex items-center gap-3 p-3"><img src={art(id)} alt="" draggable={false} className="w-28 shrink-0" /><div className="min-w-0 flex-1"><p className="leading-tight"><b className="title text-lg">{pick(g.name)}</b> <span className="text-sm text-mute">{pick(g.kind)}</span></p><p className="mb-1.5 text-[13px] leading-snug text-mute">{pick(g.note)}</p>{bars.map(([l, v]) => <span key={l} className="flex items-center gap-2 text-xs leading-5 text-mute"><span className="w-12 shrink-0">{l}</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-s2"><span className="block h-full rounded-full bg-acc" style={{ width: `${v * 100}%` }} /></span></span>)}</div></li>; })}</ul></section>
      </div>
      {sheet === 'make' && <Sheet title={w('newRoom')} onClose={() => setSheet(null)}><div className="space-y-4"><Field label={w('mode')}><Pick value={mode} label={w('mode')} options={MODE_IDS.map(m => [m, pick(MODES[m].name)])} onChange={setMode} /><p className="mt-1.5 text-sm text-mute">{pick(MODES[mode].note)}</p></Field><Field label={w('map')}><MapPick value={map} onChange={setMap} /></Field><Switch on={open} onChange={setOpen} label={w('openAll')} note={w('openNote')} /><Btn className="min-h-13 w-full text-lg" onClick={() => { if (get().off.games) return toast(t('e_off_games'), { bad: true }); if (fight({ do: 'make', mode, map, open })) setSheet(null); }}>{w('makeRoom')}</Btn></div></Sheet>}
      {sheet === 'practice' && <Sheet title={w('practice')} onClose={() => setSheet(null)}><div className="space-y-4"><p className="leading-snug text-mute">{w('practiceNote')}</p>{b && <p className="rounded-2xl bg-s2 px-4 py-3 font-semibold"><Crown size={17} className="mr-2 inline text-gold" />{w('best')}: {w('level', num(b.level))}, {num(b.kills)} {w('kills')}</p>}<Field label={w('map')}><MapPick value={map} onChange={setMap} /></Field><Btn className="min-h-13 w-full text-lg" onClick={() => { setSheet(null); startPractice(map); }}><Play size={19} fill="currentColor" />{t('startPractice')}</Btn></div></Sheet>}
      {sheet === 'code' && <CodeSheet long onClose={() => setSheet(null)} />}
    </PageView>
  );
}
export const startPractice = (map: MapId) => { const s = get(); practiceFight({ id: `p${Date.now()}`, mode: 'solo', map, seed: (Math.random() * 2 ** 31) | 0, players: [{ slot: 0, uid: s.me || 'me', name: s.users[s.me]?.name ?? w('you'), team: 0, tint: 0 }] }); };

function RoomCard({ f, onCode }: { f: FightInfo; onCode: () => void }) {
  const users = useStore(s => s.users);
  return <button onClick={() => { sfx('tap'); if (f.code) fight({ do: 'join', code: f.code }); else onCode(); }} className="tapp r relative flex w-full items-center gap-3 overflow-hidden bg-s1 p-3 text-left"><img src={art(f.map)} alt="" draggable={false} className="h-16 w-24 shrink-0 rounded-xl object-cover" /><span className="min-w-0 flex-1"><b className="block truncate leading-tight font-bold">{users[f.host]?.name}</b><span className="mb-1.5 block truncate text-sm text-mute">{pick(MODES[f.mode].name)}, {pick(MAPS[f.map].name)}</span><Stack users={f.uids.map(u => users[u])} size={24} max={6} /></span><span className={cx('shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold', f.status === 'playing' ? 'bg-s2 text-mute' : 'bg-good text-[#04130c]')}>{num(f.uids.length)}/{num(MAX_PLAYERS)}</span></button>;
}

/** Friends gather here, choose teams, and the host starts. */
function Room() {
  const s = useStore(x => x), r = s.fight!, host = r.host === s.me, n = TEAM[r.mode], [share, setShare] = useState(false), ch = `jhor:${r.id}:all`, talking = s.voiceCh === ch, on = r.status === 'playing', mine = r.players.find(p => p.uid === s.me)?.team ?? 0;
  const sides = new Set(r.players.map(p => p.team)).size, teams = n === 1 ? [] : Array.from({ length: Math.min(MAX_PLAYERS / n, Math.max(2, ...r.players.map(p => p.team + 1)) + (r.players.length >= n ? 1 : 0)) }, (_, i) => i);
  const person = (uid: string, tint: number) => { const u = s.users[uid], speak = s.members.some(m => m.uid === uid && s.speaking[m.sid]); return <li key={uid} className="flex min-h-14 items-center gap-3"><span className={cx('rounded-full p-[3px]', speak && 'live')} style={{ background: TINTS[tint % TINTS.length] }}><Avatar u={u} size={38} /></span><span className="min-w-0 flex-1 truncate font-semibold">{uid === s.me ? w('you') : u?.name}</span>{uid === r.host && <Crown size={18} className="text-gold" aria-label={t('host')} />}{host && uid !== s.me && <Icon label={t('removeP')} onClick={() => fight({ do: 'kick', uid })} className="size-10 text-mute"><UserMinus size={18} /></Icon>}</li>; };
  return (
    <PageView title={<JhorMark size={30} />} right={<><Icon label={w('voice')} aria-pressed={talking} onClick={() => (talking ? voice.leave() : s.off.voice ? toast(t('e_off_voice'), { bad: true }) : void voice.join(ch))} className={talking ? 'bg-good text-[#04130c]' : 'bg-s2'}>{talking ? <Mic size={20} /> : <MicOff size={20} />}</Icon><Icon label={w('leave')} onClick={() => fight({ do: 'leave' })} className="bg-s2"><LogOut size={20} /></Icon></>}>
      <div className="space-y-5">
        <div className="r relative overflow-hidden text-white"><img src={art(r.map)} alt="" draggable={false} className="absolute inset-0 size-full object-cover" /><div className="absolute inset-0 bg-[#0b0714]/55" /><div className="relative px-5 py-5 text-center"><p className="text-sm font-semibold text-white/80">{w('code')}</p><p data-code className="title text-5xl tracking-[.14em]">{num(r.code)}</p><Btn kind="white" className="mt-3" onClick={() => setShare(true)}><Share2 size={18} />{w('invite')}</Btn></div></div>
        {on ? <div className="box flex items-center gap-3 p-4"><span className="live size-2.5 shrink-0 rounded-full bg-bad" /><p className="flex-1 leading-snug font-medium">{r.arena ? pick(MAPS[r.map].name) : w('running')}</p>{r.arena && <Btn onClick={() => set({ arena: { url: `${s.server!.replace(/^http/, 'ws')}${r.arena}` }, arenaDone: false })}>{w('back')}<ChevronRight size={18} /></Btn>}</div>
          : host ? <><Btn className="min-h-14 w-full text-lg" disabled={sides < 2} onClick={() => fight({ do: 'start' })}><Play size={20} fill="currentColor" />{w('start')}</Btn>{sides < 2 && <p className="-mt-2.5 text-center text-sm text-mute">{w('needTwo')}</p>}</> : <p className="box p-4 text-center font-semibold">{w('waitHost', s.users[r.host]?.name ?? '')}</p>}
        <section><Head>{w('ofN', num(r.players.length))}</Head>
          {n === 1 ? <ul className="box divide-y divide-line px-4">{r.players.map((p, i) => person(p.uid, i))}{r.players.length < MAX_PLAYERS && <li><button onClick={() => { sfx('tap'); setShare(true); }} className="flex min-h-14 w-full items-center gap-3 text-left font-medium text-mute"><span className="grid size-11 place-items-center rounded-full border-2 border-dashed border-line"><Plus size={20} /></span>{w('invite')}</button></li>}</ul>
            : <div className="grid gap-3 sm:grid-cols-2">{teams.map(k => { const l = r.players.filter(p => p.team === k); return <div key={k} className="box px-4 pt-3 pb-2"><p className="flex items-center gap-2 font-bold"><span className="size-3 rounded-full" style={{ background: TINTS[k % TINTS.length] }} />{w('team', num(k + 1))}<span className="ml-auto text-sm font-medium text-mute">{num(l.length)}/{num(n)}</span></p><ul>{l.map(p => person(p.uid, k))}</ul>{k !== mine && l.length < n && !on && <Btn kind="soft" className="my-1.5 min-h-10 w-full" onClick={() => fight({ do: 'team', team: k })}>{w('joinTeam')}</Btn>}</div>; })}</div>}</section>
        <section className="space-y-4"><Field label={w('mode')}>{host && !on ? <Pick value={r.mode} label={w('mode')} options={MODE_IDS.map(m => [m, pick(MODES[m].name)])} onChange={mode => fight({ do: 'set', mode })} /> : <p className="font-semibold">{pick(MODES[r.mode].name)}, <span className="text-mute">{pick(MODES[r.mode].note)}</span></p>}</Field><Field label={w('map')}><MapPick value={r.map} onChange={host && !on ? map => fight({ do: 'set', map }) : undefined} /></Field>{host && <Switch on={r.open} onChange={open => fight({ do: 'set', open })} label={w('openAll')} note={w('openNote')} />}</section>
      </div>
      {share && <ShareRoom code={r.code} name={jhorName()} sitting={r.players.map(p => p.uid)} onSend={convs => fight({ do: 'share', convs })} onClose={() => setShare(false)} />}
    </PageView>
  );
}
