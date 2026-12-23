import { useEffect, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { bn } from '../shared/cards';
import { acceptCall, hangUp, useStore } from './store';
import { voice } from './rtc';
import { Avatar, IconBtn, cx } from './ui';
import { Cam } from './Table';

export function CallScreen() {
  const { call, me, sid, users, members, mic, cam, speaking, voiceCh } = useStore(s => s), [sec, setSec] = useState(0), [small, setSmall] = useState(false);
  useEffect(() => { setSec(0); if (!call?.live) { setSmall(false); return; } const t = setInterval(() => setSec(x => x + 1), 1000); return () => clearInterval(t); }, [call?.id, call?.live]);
  if (!call) return null;
  const other = users[call.from === me ? call.to : call.from], incoming = call.to === me && !call.live, peer = members.find(m => m.sid !== sid && voiceCh === `call:${call.id}`);
  const time = `${bn(Math.floor(sec / 60))}:${bn(String(sec % 60).padStart(2, '0'))}`;
  if (small) return <button onClick={() => setSmall(false)} className="top fixed inset-x-0 top-0 z-50 bg-leaf px-4 pb-2 [--pt:8px] text-center font-semibold text-white dark:text-[#08251b]">{other?.name}-এর সাথে কল চলছে {time}</button>;
  const round = 'size-16 text-white';
  return (
    <div className="gamcha neel fixed inset-0 z-50 flex flex-col text-white">
      {peer?.cam && <Cam sid={peer.sid} className="absolute inset-0 size-full" />}
      {cam && <Cam sid={sid} className="absolute top-28 right-4 z-10 h-44 w-32 rounded-2xl shadow-xl" />}
      <div className={cx('relative flex flex-1 flex-col items-center gap-3', peer?.cam ? 'top [--pt:24px]' : 'justify-center')}>
        {!peer?.cam && <span className={cx('rounded-full', (!call.live || (peer && speaking[peer.sid])) && 'ringing')}><Avatar u={other} size={128} /></span>}
        <h2 className="font-show text-3xl font-bold drop-shadow-md">{other?.name}</h2>
        <p className="text-lg font-medium drop-shadow-md">{incoming ? (call.video ? 'ভিডিও কল দিচ্ছে' : 'কল দিচ্ছে') : !call.live ? (other?.online ? 'রিং হচ্ছে…' : 'অ্যাপে নেই, নোটিফিকেশন যাচ্ছে…') : peer ? time : 'যুক্ত হচ্ছে…'}</p>
      </div>
      <div className="bottom relative flex justify-center gap-6 pt-4 [--pb:40px]">
        {incoming ? <><IconBtn label="কেটে দাও" onClick={hangUp} className={cx(round, 'bg-red')}><PhoneOff size={28} /></IconBtn><IconBtn label="কল ধরো" onClick={acceptCall} className={cx(round, 'ringing bg-[#0f9d68]')}><Phone size={28} /></IconBtn></> : <>
          {call.live && <><IconBtn label={mic ? 'মাইক বন্ধ করো' : 'মাইক চালু করো'} onClick={() => voice.setMic(!mic)} className={cx(round, mic ? 'bg-black/40' : 'bg-red')}>{mic ? <Mic size={26} /> : <MicOff size={26} />}</IconBtn><IconBtn label={cam ? 'ক্যামেরা বন্ধ করো' : 'ক্যামেরা চালু করো'} onClick={() => voice.setCam(!cam)} className={cx(round, 'bg-black/40')}>{cam ? <Video size={26} /> : <VideoOff size={26} />}</IconBtn></>}
          <IconBtn label="কল শেষ করো" onClick={hangUp} className={cx(round, 'bg-red')}><PhoneOff size={28} /></IconBtn></>}
      </div>
      {call.live && <button className="top absolute top-0 left-0 z-10 min-h-12 px-5 [--pt:12px] font-semibold drop-shadow-md" onClick={() => setSmall(true)}>ছোট করো</button>}
    </div>
  );
}
