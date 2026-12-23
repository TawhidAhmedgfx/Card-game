import { useState } from 'react';
import { makeCard } from '../shared/cards';
import { NO_SERVER, enter, startDemo, startPractice } from './store';
import { Btn, PlayingCard, cx } from './ui';

export function Login() {
  const [isNew, setNew] = useState(true), [f, setF] = useState({ name: '', pin: '', code: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f, label: string, note: string, extra = {}) => (
    <label className="block"><span className="font-medium">{label}</span>
      <input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...extra} className="mt-1 h-12 w-full rounded-xl border border-line bg-soft px-4 text-lg" />
      <span className="text-sm text-mute">{note}</span></label>
  );
  return (
    <div className="felt min-h-full"><div className="mx-auto flex min-h-screen max-w-md flex-col">
      <div className="top flex h-56 shrink-0 items-end justify-center pb-3">
        {[makeCard(0, 14), makeCard(1, 13), makeCard(2, 12), makeCard(3, 11)].map((c, i) => <PlayingCard key={c} c={c} w={104} style={{ transform: `rotate(${(i - 1.5) * 13}deg) translateY(${Math.abs(i - 1.5) ** 2 * 9}px)`, marginLeft: i ? -46 : 0 }} />)}
      </div>
      <form className="bottom flex-1 space-y-4 px-6 pt-6 [--pb:32px]" onSubmit={async e => { e.preventDefault(); setErr(''); setBusy(true); try { await enter(isNew ? 'signup' : 'login', f.name, f.pin, f.code); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
        <div className="text-center"><h1 className="font-show text-4xl leading-tight font-bold text-gold">তাস আড্ডা</h1><p className="text-mute">বন্ধুদের তাসের টেবিল</p></div>
        {NO_SERVER ? <div className="space-y-3 rounded-xl border border-line bg-soft p-4"><p>এটা টেস্ট ভার্সন, সার্ভার এখনো যুক্ত হয়নি। বটের সাথে খেলা যাবে, আর ডেমোতে পুরো অ্যাপ ঘুরে দেখা যাবে।</p><Btn type="button" className="w-full" onClick={startDemo}>পুরো অ্যাপ ঘুরে দেখো</Btn></div> : <>
          <div className="flex gap-6 border-b border-line">{[true, false].map(x => <button type="button" key={String(x)} onClick={() => { setNew(x); setErr(''); }} className={cx('-mb-px min-h-11 border-b-3 font-semibold', x === isNew ? 'border-gold' : 'border-transparent text-mute')}>{x ? 'নতুন অ্যাকাউন্ট' : 'আগের অ্যাকাউন্ট'}</button>)}</div>
          {field('name', 'তোমার নাম', 'বন্ধুরা এই নামেই তোমাকে দেখবে', { maxLength: 24, autoComplete: 'username', required: true })}
          {field('pin', 'গোপন পিন', isNew ? '৪ থেকে ৮ সংখ্যা। ফোন বদলালে এটা দিয়ে ঢুকবে' : 'অ্যাকাউন্ট খোলার সময় যেটা দিয়েছিলে', { type: 'password', inputMode: 'numeric', pattern: '[0-9]{4,8}', maxLength: 8, autoComplete: isNew ? 'new-password' : 'current-password', required: true })}
          {isNew && field('code', 'গ্রুপ কোড', 'যে তোমাকে অ্যাপ দিয়েছে তার কাছে পাবে', { autoCapitalize: 'none', autoComplete: 'off', required: true })}
          {err && <p role="alert" className="font-medium text-[#ff9aa1]">{err}</p>}
          <Btn className="w-full" disabled={busy}>{busy ? 'একটু দাঁড়াও…' : isNew ? 'আড্ডায় ঢোকো' : 'লগইন করো'}</Btn>
        </>}
        <div className="space-y-2"><p className="font-medium">বটের সাথে খেলো</p><div className="flex gap-2">
          <Btn type="button" kind="line" className="flex-1 px-2" onClick={() => startPractice('callbridge', { rounds: 1, mustBeat: true }, 3)}>কল ব্রিজ</Btn>
          <Btn type="button" kind="line" className="flex-1 px-2" onClick={() => startPractice('teenpatti', { rounds: 5 }, 4)}>তিন পাত্তি</Btn></div></div>
      </form>
    </div></div>
  );
}
