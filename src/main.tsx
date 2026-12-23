import { Component, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { connect, endPractice, get, openTarget, set, useStore } from './store';
import { onBack, tableMode } from './native';
import { Avatar, Btn, loadCards } from './ui';
import { Login } from './Login';
import { Chat, Home, Person } from './Home';
import { TableScreen } from './Table';
import { CallScreen } from './Call';

function App() {
  const { token, demo, ready, room, tableOpen, chat, person, toast, users, link } = useStore(s => s);
  useEffect(() => { loadCards(); connect(); }, []);
  useEffect(() => { tableMode(!!room && tableOpen); }, [!!room && tableOpen]);
  return (
    <>
      {!token && !demo ? <Login /> : ready ? <Home /> : <div className="felt grid h-full place-items-center p-8 text-center"><div><p className="font-show text-3xl font-bold">তাস আড্ডা</p><p className="mt-1 text-mute">{link === 'off' ? 'সার্ভারে পৌঁছানো যাচ্ছে না, আবার চেষ্টা চলছে…' : 'আড্ডায় ঢুকছি…'}</p></div></div>}
      {chat && <Chat key={chat} conv={chat} />}
      {room && tableOpen && <TableScreen room={room} />}
      {person && <Person id={person} />}
      <CallScreen />
      {toast?.text && <div role="status" key={toast.k} className="top pointer-events-none fixed inset-x-0 top-0 [--pt:8px] z-[60] flex justify-center px-4"><button onClick={() => { const o = toast.open; set({ toast: null }); if (o) openTarget(o); }} className="sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-gold/60 bg-[#1c130e] px-4 py-2.5 text-left font-medium text-ink shadow-xl">{toast.from && <Avatar u={users[toast.from]} size={36} />}<span className="min-w-0">{toast.from && <b className="block font-semibold">{users[toast.from]?.name}</b>}<span className="line-clamp-2">{toast.text}</span></span></button></div>}
    </>
  );
}
onBack(() => {
  const s = get();
  if (s.person) set({ person: null }); else if (s.tableOpen) s.practice ? endPractice() : set({ tableOpen: false }); else if (s.chat) set({ chat: null }); else if ((s.token || s.demo) && s.tab !== 'games') set({ tab: 'games' }); else return false;
  return true;
});
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.broken ? <div className="felt grid h-full place-items-center p-8 text-center"><div className="space-y-4"><p className="font-medium">একটা সমস্যা হয়েছে। আবার খুললে ঠিক হয়ে যাবে।</p><Btn onClick={() => location.reload()}>আবার খোলো</Btn></div></div> : this.props.children; }
}
createRoot(document.getElementById('root')!).render(<Safe><App /></Safe>);
