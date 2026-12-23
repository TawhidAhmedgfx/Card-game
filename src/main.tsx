import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { applyTheme, connect, endPractice, get, openTarget, set, useStore } from './store';
import { onBack } from './native';
import { Avatar } from './ui';
import { Login } from './Login';
import { Chat, Home, Person } from './Home';
import { TableScreen } from './Table';
import { CallScreen } from './Call';

function App() {
  const { token, ready, room, tableOpen, chat, person, toast, users, link } = useStore(s => s);
  useEffect(() => { applyTheme(); connect(); }, []);
  return (
    <>
      {!token ? <Login /> : ready ? <Home /> : <div className="grid h-full place-items-center p-8 text-center"><div><p className="font-show text-3xl font-bold">তাস আড্ডা</p><p className="mt-1 text-mute">{link === 'off' ? 'সার্ভারে পৌঁছানো যাচ্ছে না, আবার চেষ্টা চলছে…' : 'আড্ডায় ঢুকছি…'}</p></div></div>}
      {chat && <Chat key={chat} conv={chat} />}
      {room && tableOpen && <TableScreen room={room} />}
      {person && <Person id={person} />}
      <CallScreen />
      {toast?.text && <div role="status" key={toast.k} className="top pointer-events-none fixed inset-x-0 top-0 [--pt:8px] z-[60] flex justify-center px-4"><button onClick={() => { const o = toast.open; set({ toast: null }); if (o) openTarget(o); }} className="sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-left font-medium text-paper shadow-xl">{toast.from && <Avatar u={users[toast.from]} size={36} />}<span className="min-w-0">{toast.from && <b className="block font-semibold">{users[toast.from]?.name}</b>}<span className="line-clamp-2">{toast.text}</span></span></button></div>}
    </>
  );
}
onBack(() => {
  const s = get();
  if (s.person) set({ person: null }); else if (s.tableOpen) s.practice ? endPractice() : set({ tableOpen: false }); else if (s.chat) set({ chat: null }); else if (s.token && s.tab !== 'games') set({ tab: 'games' }); else return false;
  return true;
});
createRoot(document.getElementById('root')!).render(<App />);
