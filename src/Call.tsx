import { useEffect, useState } from 'react';
import { ChevronDown, Ear, Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2 } from 'lucide-react';
import { acceptCall, hangUp, useStore } from './store';
import { num, t } from './i18n';
import { voice } from './rtc';
import { isApp } from './native';
import { Avatar, COLORS, Icon, cx } from './ui';
import { Cam } from './Play';

export function CallScreen() {
  const { call, me, sid, users, members, mic, cam, speaker, speaking, voiceCh } = useStore(s => s), [sec, setSec] = useState(0), [small, setSmall] = useState(false);
  useEffect(() => { setSec(0); if (!call?.live) { setSmall(false); return; } const i = setInterval(() => setSec(x => x + 1), 1000); return () => clearInterval(i); }, [call?.id, call?.live]);
  if (!call) return null;
  const other = users[call.from === me ? call.to : call.from], incoming = call.to === me && !call.live, peer = members.find(m => m.sid !== sid && voiceCh === `call:${call.id}`), time = `${num(Math.floor(sec / 60))}:${num(String(sec % 60).padStart(2, '0'))}`;
  if (small) return <button onClick={() => setSmall(false)} className="top fixed inset-x-0 top-0 z-50 bg-good px-4 pb-2 text-center font-bold text-[#04130c] [--pt:8px]">{t('onCall', other?.name ?? '')}, {time}</button>;
  const round = 'size-16 text-white';
  return (
    <div role="dialog" aria-label={t('voiceCall')} className="fade fixed inset-0 z-50 flex flex-col text-white" style={{ background: `radial-gradient(90% 60% at 50% 25%, ${COLORS[(other?.color ?? 0) % 8]}, #0a0b12 85%)` }}>
      {peer?.cam && <Cam sid={peer.sid} className="absolute inset-0 size-full" />}
      {cam && <Cam sid={sid} className="absolute top-24 right-4 z-10 h-44 w-32 rounded-3xl shadow-2xl" />}
      {call.live && <div className="top absolute top-0 left-0 z-10 p-3 [--pt:12px]"><Icon label={t('shrink')} onClick={() => setSmall(true)} className="bg-black/35"><ChevronDown size={24} /></Icon></div>}
      <div className={cx('relative flex flex-1 flex-col items-center gap-3', peer?.cam ? 'top [--pt:24px]' : 'justify-center')}>
        {!peer?.cam && <span className={cx('rounded-full', (!call.live || (peer && speaking[peer.sid])) && 'ringing')}><Avatar u={other} size={140} /></span>}
        <h2 className="title text-3xl drop-shadow-lg">{other?.name}</h2>
        <p className="text-lg font-medium text-white/85 drop-shadow-lg">{incoming ? (call.video ? t('vCalling') : t('calling')) : !call.live ? (other?.online ? t('ringing') : t('notInApp')) : peer ? time : t('connecting')}</p>
      </div>
      <div className="bottom relative flex justify-center gap-5 pt-4 [--pb:44px]">
        {incoming ? <><Icon label={t('decline')} onClick={hangUp} className={cx(round, 'mr-10 bg-bad')}><PhoneOff size={28} /></Icon><Icon label={t('accept')} onClick={acceptCall} className={cx(round, 'ringing bg-[#16a56c]')}><Phone size={28} /></Icon></> : <>
          {call.live && <><Icon label={t(mic ? 'micOff' : 'micOn')} onClick={() => voice.setMic(!mic)} className={cx(round, mic ? 'bg-white/18' : 'bg-white text-[#14151f]!')}>{mic ? <Mic size={26} /> : <MicOff size={26} />}</Icon>
            {isApp && <Icon label={t('speaker')} aria-pressed={speaker} onClick={() => voice.setSpeaker(!speaker)} className={cx(round, speaker ? 'bg-white text-[#14151f]!' : 'bg-white/18')}>{speaker ? <Volume2 size={26} /> : <Ear size={26} />}</Icon>}
            <Icon label={t(cam ? 'camOff' : 'camOn')} onClick={() => voice.setCam(!cam)} className={cx(round, cam ? 'bg-white text-[#14151f]!' : 'bg-white/18')}>{cam ? <Video size={26} /> : <VideoOff size={26} />}</Icon></>}
          <Icon label={t('endCall')} onClick={hangUp} className={cx(round, 'bg-bad')}><PhoneOff size={28} /></Icon></>}
      </div>
    </div>
  );
}
