import { useState } from 'react';
import { makeCard } from '../shared/cards';
import { NO_SERVER, enter, startPractice } from './store';
import { Btn, PlayingCard, cx } from './ui';

export function Login() {
  const [isNew, setNew] = useState(true), [f, setF] = useState({ name: '', pin: '', code: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f, label: string, note: string, extra = {}) => (
    <label className="block"><span className="font-medium">{label}</span>
      <input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...extra} className="mt-1 h-12 w-full rounded-xl border border-line bg-card px-4 text-lg" />
      <span className="text-sm text-mute">{note}</span></label>
  );
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col">
      <div className="gamcha lal top relative overflow-hidden">
        <div className="flex h-52 items-end justify-center pb-2">
          {[makeCard(0, 14), makeCard(1, 13), makeCard(2, 12), makeCard(3, 11)].map((c, i) => <PlayingCard key={c} c={c} w={84} style={{ transform: `rotate(${(i - 1.5) * 11}deg) translateY(${Math.abs(i - 1.5) * 9}px)`, marginLeft: i ? -30 : 0 }} />)}
        </div>
      </div>
      <div className="par" />
      <form className="bottom flex-1 space-y-4 px-6 pt-6 [--pb:32px]" onSubmit={async e => { e.preventDefault(); setErr(''); setBusy(true); try { await enter(isNew ? 'signup' : 'login', f.name, f.pin, f.code); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
        <div><h1 className="font-show text-3xl font-bold">তাস আড্ডা</h1><p className="text-mute">বন্ধুদের সাথে তাস, গল্প আর কল, সব এক জায়গায়।</p></div>
        {NO_SERVER ? <p className="rounded-xl bg-soft p-4">এই কপিতে সার্ভার যুক্ত করা নেই। বটের সাথে প্র্যাকটিস করতে পারবে।</p> : <>
          <div className="flex gap-6 border-b border-line">{[true, false].map(x => <button type="button" key={String(x)} onClick={() => { setNew(x); setErr(''); }} className={cx('-mb-px min-h-11 border-b-3 font-semibold', x === isNew ? 'border-red' : 'border-transparent text-mute')}>{x ? 'নতুন অ্যাকাউন্ট' : 'আগের অ্যাকাউন্ট'}</button>)}</div>
          {field('name', 'তোমার নাম', 'বন্ধুরা এই নামেই তোমাকে দেখবে', { maxLength: 24, autoComplete: 'username', required: true })}
          {field('pin', 'গোপন পিন', isNew ? '৪ থেকে ৮ সংখ্যা। ফোন বদলালে এটা দিয়ে ঢুকবে' : 'অ্যাকাউন্ট খোলার সময় যেটা দিয়েছিলে', { type: 'password', inputMode: 'numeric', pattern: '[0-9]{4,8}', maxLength: 8, autoComplete: isNew ? 'new-password' : 'current-password', required: true })}
          {isNew && field('code', 'গ্রুপ কোড', 'যে তোমাকে অ্যাপ দিয়েছে তার কাছে পাবে', { autoCapitalize: 'none', autoComplete: 'off', required: true })}
          {err && <p role="alert" className="font-medium text-red">{err}</p>}
          <Btn className="w-full" disabled={busy}>{busy ? 'একটু দাঁড়াও…' : isNew ? 'আড্ডায় ঢোকো' : 'লগইন করো'}</Btn>
        </>}
        <div className="space-y-2"><p className="font-medium">অ্যাকাউন্ট ছাড়া বটের সাথে প্র্যাকটিস</p><div className="flex gap-2">
          <Btn type="button" kind="line" className="flex-1 px-2" onClick={() => startPractice('callbridge', { rounds: 1, mustBeat: true }, 3)}>কল ব্রিজ</Btn>
          <Btn type="button" kind="line" className="flex-1 px-2" onClick={() => startPractice('teenpatti', { rounds: 5 }, 4)}>তিন পাত্তি</Btn></div></div>
      </form>
    </div>
  );
}
