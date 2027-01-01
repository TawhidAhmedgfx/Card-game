import { useEffect, useState } from 'react';
import { ChevronDown, Ear, Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2 } from 'lucide-react';
import { acceptCall, hangUp, useStore } from './store';
import { num, t } from './i18n';
import { voice } from './rtc';
import { isApp } from './native';
import { Avatar, COLORS, Icon, cx } from './ui';
import { Cam } from './Play';

export function CallScreen() {
  const { call, me, sid, users, members, mic, cam, speaker, speaking, voiceCh, arena, stack } = useStore(s => s), [sec, setSec] = useState(0), [pick, setPick] = useState<boolean | null>(null), game = !!arena || ['dz', 'bon'].includes(stack.at(-1)?.k ?? ''), small = pick ?? game;
  useEffect(() => { setSec(0); setPick(null); if (!call?.live) return; const i = setInterval(() => setSec(x => x + 1), 1000); return () => clearInterval(i); }, [call?.id, call?.live]);
  if (!call) return null;
  const other = users[call.from === me ? call.to : call.from], incoming = call.to === me && !call.live, peer = members.find(m => m.sid !== sid && voiceCh === `call:${call.id}`), time = `${num(Math.floor(sec / 60))}:${num(String(sec % 60).padStart(2, '0'))}`;
  // In Dead Zone a call must not cover the match: it waits in a small bar at the top
  if (small && game) return (
    <div role="dialog" aria-label={t('voiceCall')} className="fade top pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center text-white [--pt:6px]"><div className="pointer-events-auto flex h-13 items-center gap-2 rounded-full bg-[#12151a]/95 px-1.5 shadow-2xl">
      <button aria-label={t('voiceCall')} disabled={!call.live} onClick={() => setPick(false)} className="flex items-center gap-2.5 pr-2 text-left"><Avatar u={other} size={40} /><span className="block max-w-40 leading-tight"><b className="block truncate text-[15px]">{other?.name}</b><span className="text-[13px] text-white/75">{call.live ? (peer ? time : t('connecting')) : incoming ? (call.video ? t('vCalling') : t('calling')) : t('ringing')}</span></span></button>
      {call.live && <Icon label={t(mic ? 'micOff' : 'micOn')} onClick={() => voice.setMic(!mic)} className={mic ? 'bg-white/18' : 'bg-white text-[#14151f]!'}>{mic ? <Mic size={20} /> : <MicOff size={20} />}</Icon>}
      <Icon label={t(incoming ? 'decline' : 'endCall')} onClick={hangUp} className="bg-bad text-white"><PhoneOff size={20} /></Icon>
      {incoming && <Icon label={t('accept')} onClick={acceptCall} className="ml-1.5 bg-[#16a56c] text-white"><Phone size={20} /></Icon>}
    </div></div>
  );
  if (small) return <button onClick={() => setPick(false)} className="top fixed inset-x-0 top-0 z-50 bg-good px-4 pb-2 text-center font-bold text-[#04130c] [--pt:8px]">{t('onCall', other?.name ?? '')}, {time}</button>;
  const round = 'size-16 text-white';
  return (
    <div role="dialog" aria-label={t('voiceCall')} className="fade fixed inset-0 z-50 flex flex-col text-white" style={{ background: `radial-gradient(90% 60% at 50% 25%, ${COLORS[(other?.color ?? 0) % 8]}, #0a0b12 85%)` }}>
      {peer?.cam && <Cam sid={peer.sid} className="absolute inset-0 size-full" />}
      {cam && <Cam sid={sid} className="absolute top-24 right-4 z-10 h-44 w-32 rounded-3xl shadow-2xl" />}
      {call.live && <div className="top absolute top-0 left-0 z-10 p-3 [--pt:12px]"><Icon label={t('shrink')} onClick={() => setPick(true)} className="bg-black/35"><ChevronDown size={24} /></Icon></div>}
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
