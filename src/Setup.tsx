import { useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import { GAMES, TURNS, cleanOpts, type GameId, type Opts } from '../shared/table';
import { createRoom, joinRoom, startPractice, useStore } from './store';
import { num, pick, t } from './i18n';
import { sfx } from './sound';
import { Btn, Pick, PlayingCard, Sheet, Switch, cx } from './ui';
import { Rules } from './rules';

const FACE: Record<GameId, number[]> = { callbridge: [12, 11, 10], teenpatti: [12, 25, 38] };
export function GamePick({ game, onChange }: { game: GameId; onChange: (g: GameId) => void }) {
  return (
    <div role="group" aria-label={t('chooseGame')} className="grid grid-cols-2 gap-3">{(Object.keys(GAMES) as GameId[]).map(g => (
      <button key={g} type="button" aria-pressed={g === game} onClick={() => { sfx('tap', 0.8); onChange(g); }} className={cx('tapp r relative flex h-34 flex-col justify-end overflow-hidden bg-s2 p-3.5 text-left ring-inset', g === game ? 'ring-[2.5px] ring-acc' : 'ring-1 ring-line')}>
        <span aria-hidden className="absolute -top-4 right-2 flex">{FACE[g].map((c, i) => <PlayingCard key={c} c={c} w={50} style={{ marginLeft: i ? -27 : 0, transform: `rotate(${(i - 1) * 11}deg) translateY(${Math.abs(i - 1) * 4}px)` }} />)}</span>
        <span className="title text-lg">{pick(GAMES[g].name)}</span><span className="text-[13px] text-mute">{t('players', num(GAMES[g].min === GAMES[g].max ? GAMES[g].min : `${GAMES[g].min}-${GAMES[g].max}`))}</span>
      </button>))}</div>
  );
}
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div><p className="mb-1.5 text-[15px] font-semibold">{label}</p>{children}</div>;
/** The table rules. Used when opening a table and later by its host. */
export function OptsForm({ game, opts, onChange, live }: { game: GameId; opts: Opts; onChange: (o: Partial<Opts>) => void; live?: boolean }) {
  return (
    <div className="space-y-4">
      {!live && <><Row label={t('rounds')}><Pick value={opts.rounds} options={GAMES[game].rounds.map(r => [r, num(r)])} onChange={rounds => onChange({ rounds })} label={t('rounds')} /></Row>
        <Row label={t('turnTime')}><Pick value={opts.turn} options={TURNS.map(x => [x, t('secs', num(x))])} onChange={turn => onChange({ turn })} label={t('turnTime')} /></Row></>}
      <div className="divide-y divide-line">
        {!live && game === 'callbridge' && <Switch on={opts.mustBeat} onChange={mustBeat => onChange({ mustBeat })} label={t('mustBeat')} note={t('mustBeatNote')} />}
        <Switch on={opts.watch} onChange={watch => onChange({ watch })} label={t('allowWatch')} note={t('allowWatchNote')} />
        {!live && opts.watch && <Switch on={opts.showHands} onChange={showHands => onChange({ showHands })} label={t('showHands')} note={t('showHandsNote')} />}
      </div>
    </div>
  );
}
function RulesFold({ game }: { game: GameId }) {
  const [open, setOpen] = useState(false);
  return <div className="r bg-s2 px-4"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-13 w-full items-center gap-3 font-semibold"><BookOpen size={20} className="text-mute" /><span className="flex-1 text-left">{t('rules')}</span><ChevronDown size={20} className={cx('text-mute transition-transform', open && 'rotate-180')} /></button>{open && <div className="pb-4"><Rules game={game} /></div>}</div>;
}
export function NewTableSheet({ onClose, start = 'callbridge' }: { onClose: () => void; start?: GameId }) {
  const [game, setGame] = useState<GameId>(start), [opts, setOpts] = useState(() => cleanOpts(start, {}));
  return (
    <Sheet title={t('newTable')} onClose={onClose}>
      <div className="space-y-4"><GamePick game={game} onChange={g => { setGame(g); setOpts(o => cleanOpts(g, { ...o, rounds: undefined })); }} />
        <OptsForm game={game} opts={opts} onChange={o => setOpts({ ...opts, ...o })} /><RulesFold game={game} />
        <Btn className="min-h-13 w-full text-lg" onClick={() => { createRoom(game, opts); onClose(); }}>{t('openTable')}</Btn></div>
    </Sheet>
  );
}
export function PracticeSheet({ onClose, start = 'callbridge' }: { onClose: () => void; start?: GameId }) {
  const [game, setGame] = useState<GameId>(start), [rounds, setRounds] = useState(GAMES[start].rounds[0]), [bots, setBots] = useState(4);
  return (
    <Sheet title={t('practice')} onClose={onClose}>
      <div className="space-y-4"><GamePick game={game} onChange={g => { setGame(g); setRounds(GAMES[g].rounds[0]); }} />
        <p className="leading-snug text-mute">{t('practiceNote')}</p>
        <Row label={t('rounds')}><Pick value={rounds} options={GAMES[game].rounds.map(r => [r, num(r)])} onChange={setRounds} label={t('rounds')} /></Row>
        {game === 'teenpatti' && <Row label={t('botsN')}><Pick value={bots} options={[2, 4, 6, 9].map(n => [n, num(n)])} onChange={setBots} label={t('botsN')} /></Row>}
        <RulesFold game={game} />
        <Btn className="min-h-13 w-full text-lg" onClick={() => { onClose(); startPractice(game, { rounds }, game === 'callbridge' ? 3 : bots); }}>{t('startPractice')}</Btn></div>
    </Sheet>
  );
}
export function CodeSheet({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState(''), clean = code.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(0, 4), on = useStore(s => s.link === 'on');
  return (
    <Sheet title={t('code')} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); joinRoom(clean); onClose(); }} className="space-y-4">
        <input aria-label={t('code')} value={num(clean)} onChange={e => setCode(e.target.value)} inputMode="numeric" autoFocus className="r title h-20 w-full bg-s2 text-center text-5xl tracking-[.25em] outline-none focus:ring-2 focus:ring-acc" />
        <Btn className="min-h-13 w-full text-lg" disabled={clean.length !== 4 || !on}>{t('enter')}</Btn></form>
    </Sheet>
  );
}
