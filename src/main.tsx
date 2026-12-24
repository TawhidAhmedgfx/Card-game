import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { applyPrefs, back, connect, endPractice, findServer, get, leaveArena, openTarget, set, useStore, watch, type Page } from './store';
import { onBack, saidReady, tableMode } from './native';
import { endSplash, hurrySplash } from './splash';
import { UpdateScreen, greetNew } from './Update';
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
import { Solitaire } from './Solitaire';
import { CardSettings, Settings } from './Settings';
import { TableScreen } from './Table';
import { CallScreen } from './Call';
import { JhorPage } from './jhor/Jhor';

/** The 3D game is a file of its own, fetched only when somebody plays it. */
const Match = lazy(() => import('./jhor/Match'));

/** A shared link may carry a table code: /?t=4821 */
let linkCode = /^\d{4,5}$/.exec(new URLSearchParams(location.search).get('t') ?? '')?.[0] ?? '';
if (linkCode) history.replaceState(null, '', '/');
function Screen({ p }: { p: Page }) {
  switch (p.k) {
    case 'cards': return <CardRoom />; case 'jhor': return <JhorPage />; case 'game': return <GamePage id={p.id} />; case 'solo': return <Solitaire />;
    case 'chat': return <Chat conv={p.id} />; case 'group': return <GroupPage id={p.id} />; case 'newGroup': return <NewGroup />;
    case 'settings': return <Settings />; case 'cardSettings': return <CardSettings />; case 'notes': return <Notes />; case 'find': return <Find />;
    case 'post': return <PostPage id={p.id} />; case 'compose': return <Compose {...p} />; case 'admin': return <Admin />;
  }
}
function App() {
  const { token, ready, room, tableOpen, stack, person, link, server, arena } = useStore(s => s), table = (!!room && tableOpen) || !!arena;
  const calls = useStore(s => !!s.call), [code, setCode] = useState(linkCode);
  useEffect(() => { loadArt(); saidReady(); endSplash(); greetNew(); }, []);
  useEffect(() => { if (calls) hurrySplash(); }, [calls]);
  useEffect(() => { tableMode(table); }, [table]);
  return (
    <>
      <div inert={table || stack.length > 0} className={cx('h-full', (table || stack.length > 1) && 'invisible')}>{!token || !server ? <Login /> : ready ? <Main /> : <div className="grid h-full place-items-center p-8 text-center"><div><img src="/icon-192.png" alt="" className="mx-auto mb-5 size-24 rounded-[26px]" /><Logo h={52} /><p className="mt-1 text-mute">{link === 'off' ? t('e_net') : t('connecting')}</p></div></div>}</div>
      {stack.map((p, i) => <div key={JSON.stringify(p)} inert={table || i < stack.length - 1} className={cx((table || i < stack.length - 2) && 'invisible')}><Screen p={p} /></div>)}
      {arena ? <Suspense fallback={<div className="fixed inset-0 z-40 bg-[#0b0912]" />}><Match key={'url' in arena ? arena.url : arena.practice.id} how={arena} /></Suspense> : table && <TableScreen room={room!} />}
      {person && <Person id={person} />}
      {code && ready && !table && <CodeSheet first={code} onClose={() => { linkCode = ''; setCode(''); }} />}
      <CallScreen /><UpdateScreen /><Toast />
    </>
  );
}
function Toast() {
  const { toast, users } = useStore(s => s); if (!toast) return null;
  return <div role="status" key={toast.k} className="top pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 [--pt:10px]"><button onClick={() => { const o = toast.open; set({ toast: null }); if (o) openTarget(o); }} className={cx('sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-[22px] px-4.5 py-3 text-left font-semibold shadow-2xl', toast.bad ? 'bg-bad text-white' : 'bg-ink text-bg')}>{toast.from && <Avatar u={users[toast.from]} size={36} />}<span className="min-w-0">{toast.from && <b className="block leading-tight font-bold">{users[toast.from]?.name}</b>}<span className="line-clamp-2 leading-snug">{toast.text}</span></span></button></div>;
}
onBack(() => {
  const s = get();
  if (s.person) set({ person: null }); else if (s.arena) s.arenaDone ? leaveArena() : set({ leaving: !s.leaving }); else if (s.tableOpen) s.practice ? endPractice() : set({ tableOpen: false }); else if (s.stack.length) back(); else if (s.token && s.tab !== 'home') set({ tab: 'home' }); else return false;
  return true;
});
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.broken ? <div className="grid h-full place-items-center p-8 text-center"><div className="space-y-4"><p className="font-medium">{t('crashed')}</p><Btn onClick={() => location.reload()}>{t('reopen')}</Btn></div></div> : this.props.children; }
}
const Root = () => <App key={useStore(s => s.prefs.lang)} />;
document.documentElement.dataset.v = __VERSION__; applyPrefs(); wakeSound();
if (CSS.supports('color', 'color-mix(in srgb, red, blue)')) { // otherwise index.html explains
  void findServer(); connect();
  // Drawing the first page takes a moment in which nothing else moves. It waits until the opening has nearly ended, unless somebody is calling.
  let shown = false; const show = () => { if (!shown) { shown = true; stop(); createRoot(document.getElementById('root')!).render(<Safe><Root /></Safe>); } };
  const stop = watch(s => { if (s.call) show(); }); setTimeout(show, Math.max(0, ((window as any).splashAt ?? 0) + 1480 - performance.now()));
}
