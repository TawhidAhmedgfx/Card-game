import { Component, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { applyPrefs, connect, endPractice, findServer, get, openTarget, set, useStore } from './store';
import { onBack, tableMode } from './native';
import { wakeSound } from './sound';
import { t } from './i18n';
import { Avatar, Btn, cx, loadArt } from './ui';
import { Login } from './Login';
import { Main } from './Home';
import { Person } from './Friends';
import { Chat } from './Chat';
import { Settings } from './Settings';
import { TableScreen } from './Table';
import { CallScreen } from './Call';

function App() {
  const { token, ready, room, tableOpen, chat, person, settings, link, server } = useStore(s => s), table = !!room && tableOpen;
  useEffect(() => { loadArt(); void findServer(); connect(); }, []);
  useEffect(() => { tableMode(table); }, [table]);
  return (
    <>
      <div className={cx('h-full', table && 'invisible')}>{!token || !server ? <Login /> : ready ? <Main /> : <div className="grid h-full place-items-center p-8 text-center"><div><img src="/icon-192.png" alt="" className="mx-auto size-24 rounded-[26px]" /><p className="title mt-4 text-3xl">{t('app')}</p><p className="mt-1 text-mute">{link === 'off' ? t('e_net') : t('connecting')}</p></div></div>}</div>
      {settings && <Settings />}
      {chat && <Chat key={chat} conv={chat} />}
      {table && <TableScreen room={room} />}
      {person && <Person id={person} />}
      <CallScreen /><Toast />
    </>
  );
}
function Toast() {
  const { toast, users } = useStore(s => s); if (!toast) return null;
  return <div role="status" key={toast.k} className="top pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 [--pt:10px]"><button onClick={() => { const o = toast.open; set({ toast: null }); if (o) openTarget(o); }} className={cx('sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-[22px] px-4.5 py-3 text-left font-semibold shadow-2xl', toast.bad ? 'bg-bad text-white' : 'bg-ink text-bg')}>{toast.from && <Avatar u={users[toast.from]} size={36} />}<span className="min-w-0">{toast.from && <b className="block leading-tight font-bold">{users[toast.from]?.name}</b>}<span className="line-clamp-2 leading-snug">{toast.text}</span></span></button></div>;
}
onBack(() => {
  const s = get();
  if (s.person) set({ person: null }); else if (s.chat) set({ chat: null }); else if (s.tableOpen) s.practice ? endPractice() : set({ tableOpen: false }); else if (s.settings) set({ settings: false }); else if (s.token && s.tab !== 'home') set({ tab: 'home' }); else return false;
  return true;
});
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.broken ? <div className="grid h-full place-items-center p-8 text-center"><div className="space-y-4"><p className="font-medium">{t('crashed')}</p><Btn onClick={() => location.reload()}>{t('reopen')}</Btn></div></div> : this.props.children; }
}
const Root = () => <App key={useStore(s => s.prefs.lang)} />;
applyPrefs(); wakeSound();
if (CSS.supports('color', 'color-mix(in srgb, red, blue)')) createRoot(document.getElementById('root')!).render(<Safe><Root /></Safe>); // otherwise index.html explains
