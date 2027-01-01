import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { applyPrefs, back, connect, endPractice, findServer, get, hook, leaveArena, openTarget, set, useStore, watch, type Page } from './store';
import { isPc, onlyDz, onBack, saidReady, tableMode } from './native';
import { endSplash, hurrySplash } from './splash';
import { UpdateScreen, greetNew, newer, runUpdate } from './Update';
import { CodeSheet } from './Share';
import { wakeSound } from './sound';
import { t } from './i18n';
import { Avatar, Btn, Logo, cx, loadArt } from './ui';
import { Login } from './Login';
import { Main } from './Home';
import { Find, Person } from './Friends';
import { Chat } from './Chat';
import { GroupPage, NewGroup } from './Group';
import { CardRoom, GamePage } from './Games';
import { Compose, PostPage } from './Feed';
import { Notes } from './Notes';
import { Admin } from './Admin';
import { Asks } from './Asks';
import { Solitaire } from './Solitaire';
import { CardSettings, Settings } from './Settings';
import { TableScreen } from './Table';
import { CallScreen } from './Call';
import { LanButton, LanOld, LanPage, LanWait } from './Lan';

/** The 3D game is a file of its own, fetched only when somebody plays it. */
const DeadZone = lazy(() => import('./dz/Dz')), Jungle = lazy(() => import('./bon/Bon'));

/** A shared link may carry a table code: /?t=4821 */
let linkCode = /^\d{4,5}$/.exec(new URLSearchParams(location.search).get('t') ?? '')?.[0] ?? '';
if (linkCode) history.replaceState(null, '', '/');
function Screen({ p }: { p: Page }) {
  switch (p.k) {
    case 'cards': return <CardRoom />; case 'dz': case 'bon': return null; case 'game': return <GamePage id={p.id} />; case 'solo': return <Solitaire />;
    case 'chat': return <Chat conv={p.id} />; case 'group': return <GroupPage id={p.id} />; case 'newGroup': return <NewGroup />;
    case 'settings': return <Settings />; case 'cardSettings': return <CardSettings />; case 'notes': return <Notes />; case 'find': return <Find />;
    case 'post': return <PostPage id={p.id} />; case 'compose': return <Compose {...p} />; case 'admin': return <Admin />; case 'lan': return <LanPage game={p.game} />;
  }
}
let tried = false; const isBera = (r?: { mode: string; place: string } | null) => r?.place === 'bera' && (r.mode === 'rounds' || r.mode === 'fight');  // as in shared/dz/config.ts, which is not loaded here
function App() {
  const { token, ready, room, tableOpen, stack, person, link, server, arena } = useStore(s => s), bon = !arena && stack.at(-1)?.k === 'bon', dz = !bon && (!!arena || stack.at(-1)?.k === 'dz' || (onlyDz && !!token)), table = (!!room && tableOpen) || dz || bon, fightNow = useStore(s => s.fight?.rules), top = stack.at(-1), cob = isBera(arena && 'practice' in arena ? arena.practice.rules : fightNow) || (!arena && !fightNow && top?.k === 'dz' && !!top.cob);
  const calls = useStore(s => !!s.call), [code, setCode] = useState(linkCode);
  useEffect(() => { loadArt(); saidReady(); endSplash(); greetNew(); }, []);
  useEffect(() => { if (calls) hurrySplash(); }, [calls]);
  useEffect(() => { tableMode(table); }, [table]);
  // Dead Zone alone has no Home with a button for it: it brings itself up to date, once each start, never in a match or a room
  const fresh = useStore(s => onlyDz && newer(s.latest) && !s.arena && !s.fight && s.update === null); useEffect(() => { if (fresh && !tried) { tried = true; runUpdate(); } }, [fresh]);
  return (
    <>
      <div inert={table || stack.length > 0} className={cx('h-full', (table || stack.length > 1) && 'invisible')}>{!token || !server ? <Login /> : onlyDz ? null : ready ? <Main /> : <NoLine />}</div>
      {stack.map((p, i) => <div key={JSON.stringify(p)} inert={table || i < stack.length - 1} className={cx((table || i < stack.length - 2) && 'invisible')}><Screen p={p} /></div>)}
      {bon ? <Suspense fallback={<div className="fixed inset-0 z-40 bg-[#0d1510]" />}><Jungle mode={top?.k === 'bon' ? top.mode : undefined} /></Suspense> : dz ? <Suspense fallback={<div className="fixed inset-0 z-40 bg-[#14191a]" />}><DeadZone key={cob ? 'bera' : 'dz'} cob={cob} /></Suspense> : table && <TableScreen room={room!} />}
      {person && <Person id={person} />}
      {code && ready && !table && <CodeSheet first={code} onClose={() => { linkCode = ''; setCode(''); }} />}
      <Asks /><LanWait /><LanOld /><CallScreen /><UpdateScreen /><Toast />
    </>
  );
}
function Toast() {
  const { toast, users } = useStore(s => s); if (!toast) return null;
  return <div role="status" key={toast.k} className="top pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 [--pt:10px]"><button onClick={() => { const o = toast.open; set({ toast: null }); if (o) openTarget(o); }} className={cx('sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-[22px] px-4.5 py-3 text-left font-semibold shadow-2xl', toast.bad ? 'bg-bad text-white' : 'bg-ink text-bg')}>{toast.from && <Avatar u={users[toast.from]} size={36} />}<span className="min-w-0">{toast.from && <b className="block leading-tight font-bold">{users[toast.from]?.name}</b>}<span className="line-clamp-2 leading-snug">{toast.text}</span></span></button></div>;
}
onBack(() => {
  const s = get();
  if (s.person) set({ person: null }); else if (hook.back?.()) return true; else if (s.arena) s.arenaDone ? leaveArena() : set({ leaving: !s.leaving }); else if (s.tableOpen) s.practice ? endPractice() : set({ tableOpen: false }); else if (s.stack.length) back(); else if (s.token && s.tab !== 'home') set({ tab: 'home' }); else return false;
  return true;
});
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.broken ? <div className="grid h-full place-items-center p-8 text-center"><div className="space-y-4"><p className="font-medium">{t('crashed')}</p><Btn onClick={() => location.reload()}>{t('reopen')}</Btn></div></div> : this.props.children; }
}
/** signed in, but the server has not answered yet. As soon as it is clear that there is no internet, the hotspot is offered, and stays while it goes on trying */
function NoLine() {
  const link = useStore(s => s.link), [late, setLate] = useState(false); useEffect(() => { const k = setTimeout(() => setLate(true), link === 'off' ? 700 : 2500); return () => clearTimeout(k); }, [link]);
  return <div className="grid h-full place-items-center p-8 text-center"><div className="w-full max-w-md"><img src="/icon-192.png" alt="" className="mx-auto mb-5 size-24 rounded-[26px]" /><Logo h={52} /><p className="mt-1 text-mute">{late ? t('e_net') : t('connecting')}</p>{late && <LanButton className="mt-8 text-ink" />}</div></div>;
}
const Root = () => <App key={useStore(s => s.prefs.lang)} />;
document.documentElement.dataset.v = __VERSION__; if (isPc && !onlyDz) document.documentElement.classList.add('wide'); applyPrefs(); wakeSound();
if (CSS.supports('color', 'color-mix(in srgb, red, blue)')) { // otherwise index.html explains
  void findServer(); connect();
  // Drawing the first page takes a moment in which nothing else moves. It waits until the opening has nearly ended, unless somebody is calling.
  let shown = false; const show = () => { if (!shown) { shown = true; stop(); createRoot(document.getElementById('root')!).render(<Safe><Root /></Safe>); } };
  const stop = watch(s => { if (s.call) show(); }); setTimeout(show, onlyDz ? 0 : Math.max(0, ((window as any).splashAt ?? 0) + 1480 - performance.now()));
}
