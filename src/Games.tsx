import { useState, type CSSProperties } from 'react';
import { Bot, Eye, Hash, KeyRound, Play, Settings as Gear, Timer, User, Users } from 'lucide-react';
import { L } from '../shared/cards';
import { cover } from './dz/Mark';
import { GAMES, TURNS, cleanOpts, type GameId, type Opts } from '../shared/table';
import type { PlayId, RoomInfo } from '../shared/protocol';
import { createRoom, go, joinRoom, set, startPractice, toast, useStore, watchRoom } from './store';
import { num, pick, t } from './i18n';
import { sfx } from './sound';
import { Btn, Chip, Head, Icon, PageView, Pick, Sheet, Stack, Switch, backSrc, cardSrc, cx } from './ui';
import { Rules } from './rules';
import { CodeSheet } from './Share';
import { LanButton } from './Lan';

export const PLAYS: CardId[] = ['callbridge', 'twentynine', 'marriage', 'rummy', 'teenpatti', 'bridge', 'solitaire'];
export const gameName = (id: PlayId) => pick(id === 'jhor' ? L('ডেড জোন', 'Dead Zone') : id === 'solitaire' ? L('সলিটেয়ার', 'Solitaire') : GAMES[id].name);
type CardId = Exclude<PlayId, 'jhor'>;
const about = (id: CardId) => (id === 'solitaire' ? t('soloAbout') : pick(GAMES[id].about));
const headcount = (id: CardId) => (id === 'solitaire' ? t('solo') : t('players', num(GAMES[id].min === GAMES[id].max ? GAMES[id].min : `${GAMES[id].min}-${GAMES[id].max}`)));

// One picture per game, made from our own cards: [card, x, y, turn], in parts of the box. -1 = face down
const ART: Record<CardId, { a: string; b: string; w: number; cards: [number, number, number, number][] }> = {
  callbridge: { a: '#18a06a', b: '#053c2b', w: 29, cards: [[9, -26, 8, -24], [10, -9, 0, -8], [11, 9, 0, 8], [12, 26, 8, 24]] },
  twentynine: { a: '#e8475f', b: '#5b0a20', w: 32, cards: [[-1, -25, 4, -16], [22, 0, -1, 0], [20, 25, 5, 15]] },
  marriage: { a: '#c84bd6', b: '#46105a', w: 33, cards: [[24, -20, 4, -13], [23, 4, 0, 3], [25, 27, 7, 19]] },
  rummy: { a: '#3f8bff', b: '#0c2a6b', w: 28, cards: [[43, -30, 10, -22], [44, -11, 1, -9], [45, 9, 0, 6], [46, 28, 8, 20]] },
  teenpatti: { a: '#ffae3b', b: '#8a3a05', w: 34, cards: [[12, -23, 6, -18], [25, 0, 0, 0], [38, 23, 6, 18]] },
  bridge: { a: '#1db6bd', b: '#07434f', w: 28, cards: [[38, -27, -2, -12], [37, -13, 7, -4], [12, 13, -3, 5], [11, 28, 7, 13]] },
  solitaire: { a: '#7d74ff', b: '#241b66', w: 17, cards: [[-1, -36, -6, 0], [11, -36, 8, 0], [-1, -12, -10, 0], [24, -12, 2, 0], [36, -12, 14, 0], [-1, 12, -6, 0], [51, 12, 6, 0], [-1, 36, -10, 0], [10, 36, 0, 0], [48, 36, 11, 0]] },
};
/** up = leave room for a name at the bottom */
export function GameArt({ id, className, up }: { id: PlayId; className?: string; up?: boolean }) { return id === 'jhor' ? <span aria-hidden className={cx('relative block overflow-hidden', className)}><img src={cover} alt="" draggable={false} className="size-full object-cover object-[50%_30%]" /></span> : <CardArt id={id} className={className} up={up} />; }
function CardArt({ id, className, up }: { id: CardId; className?: string; up?: boolean }) {
  const back = useStore(s => s.prefs.back), { a, b, w, cards } = ART[id], u = `min(100cqw, ${id === 'solitaire' ? 175 : 125}cqh)`;
  return (
    <span aria-hidden className={cx('relative block overflow-hidden', className)} style={{ containerType: 'size', background: `radial-gradient(95% 90% at 50% 18%, ${a}, ${b} 92%)` }}>
      <span className="absolute inset-x-[-14%] top-[8%] block rounded-[50%] border border-white/18" style={{ height: '150%' }} />
      {cards.map(([c, x, y, r], i) => <img key={i} src={c < 0 ? backSrc(back) : cardSrc(c)} alt="" draggable={false} className="absolute left-1/2 max-w-none" style={{ top: up ? (id === 'solitaire' ? '42%' : '36%') : '50%', width: `calc(${u} * ${w / 100})`, borderRadius: '6%', transform: `translate(-50%, -50%) translate(calc(${u} * ${x / 100}), calc(${u} * ${y / 100})) rotate(${r}deg)`, filter: 'drop-shadow(0 5px 7px rgb(0 0 0 / .38))' } as CSSProperties} />)}
      {id === 'teenpatti' && !up && <span className="absolute bottom-[10%] left-1/2 flex -translate-x-1/2">{['#d23348', '#2b7fe0', '#1ea97c'].map((c, i) => <span key={c} style={{ marginLeft: i ? -7 : 0 }}><Chip size={24} color={c} /></span>)}</span>}
    </span>
  );
}
const shade = { background: 'linear-gradient(transparent, rgb(8 5 14 / .86) 78%)' };

/** Every card game in one place, each as a box with its picture and name. */
export function CardRoom() {
  const rooms = useStore(s => s.rooms), token = useStore(s => s.token), [all, setAll] = useState(false), [code, setCode] = useState(false), [make, setMake] = useState<GameId | 'pick' | null>(null), list = all ? rooms : rooms.slice(0, 2);
  return (
    <PageView title={t('cards')} right={<Icon label={t('cardSettings')} onClick={() => go({ k: 'cardSettings' })} className="bg-s2"><Gear size={21} /></Icon>}>
      <div className="space-y-6">
        {token && <div className="grid grid-cols-2 gap-3">{([[KeyRound, 'makeCode', 'makeShort', 'makeNote', () => setMake('pick')], [Hash, 'haveCode', 'haveShort', 'haveNote', () => setCode(true)]] as const).map(([I, k, short, note, run]) => <button key={k} aria-label={t(k)} onClick={() => { sfx('tap'); run(); }} className="tapp r flex min-h-17 min-w-0 items-center gap-2.5 bg-s1 px-3 text-left ring-1 ring-line ring-inset"><span className={cx('grid size-9.5 shrink-0 place-items-center rounded-full', k === 'makeCode' ? 'bg-acc text-on' : 'bg-s2')}><I size={20} /></span><span className="min-w-0 flex-1 leading-tight"><b className="block text-[15px] font-bold whitespace-nowrap">{t(short)}</b><span className="text-[13px] text-mute">{t(note)}</span></span></button>)}</div>}
        <LanButton game="cards" />
        {token && rooms.length > 0 && <section><Head more={rooms.length > 2 && !all ? t('seeAll') : undefined} onMore={() => setAll(true)}>{t('liveNow')}</Head><div className="space-y-3">{list.map(r => <LiveCard key={r.id} r={r} />)}</div></section>}
        <section><h2 className="title mb-3 text-lg">{t('pickGame')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{PLAYS.map(g => (
            <button key={g} aria-label={gameName(g)} onClick={() => { sfx('fan', 0.35, 1.3); go({ k: 'game', id: g }); }} className={cx('tapp r relative overflow-hidden text-left text-white', g === 'solitaire' && 'max-sm:col-span-2')}>
              <GameArt id={g} up className={cx('w-full', g === 'solitaire' ? 'h-40 sm:h-44' : 'h-44')} />
              <span className="absolute inset-x-0 bottom-0 block px-3.5 pt-9 pb-3" style={shade}><span className="title block text-xl">{gameName(g)}</span><span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-white/75">{g === 'solitaire' ? <User size={14} /> : <Users size={14} />}{headcount(g)}</span></span>
            </button>))}</div></section>
      </div>
      {code && <CodeSheet onClose={() => setCode(false)} />}
      {make === 'pick' && <Sheet title={t('makeCode')} onClose={() => setMake(null)}><p className="mb-3 text-mute">{t('chooseGame')}</p><div className="grid grid-cols-3 gap-2.5">{PLAYS.filter(x => x !== 'solitaire').map(x => <button key={x} onClick={() => { sfx('tap'); setMake(x as GameId); }} className="tapp overflow-hidden rounded-2xl bg-s2"><GameArt id={x} className="h-22 w-full" /><span className="block truncate px-1.5 py-2 text-[15px] leading-tight font-semibold">{gameName(x)}</span></button>)}</div></Sheet>}
      {make && make !== 'pick' && <NewTableSheet game={make} onClose={() => setMake(null)} />}
    </PageView>
  );
}
export function GamePage({ id }: { id: CardId }) {
  const rooms = useStore(s => s.rooms), token = useStore(s => s.token), here = rooms.filter(r => r.game === id), [sheet, setSheet] = useState<'play' | 'practice' | null>(null), g = id === 'solitaire' ? null : GAMES[id];
  return (
    <PageView title={gameName(id)}>
      <GameArt id={id} className="r h-60 w-full" />
      <p className="mt-4 text-center text-[17px] leading-snug">{about(id)}</p>
      <p className="mt-2.5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[15px] font-medium text-mute"><span className="flex items-center gap-1.5"><Users size={17} />{headcount(id)}</span>{g && <span className="flex items-center gap-1.5"><Timer size={17} />{num(g.rounds.join(' / '))} {t('rounds').split(' ').at(-1)}</span>}{g?.team && <span>{t('inTeams')}</span>}</p>
      <div className="mt-5 grid gap-3">{id === 'solitaire' ? <Btn className="min-h-14 w-full text-lg" onClick={() => go({ k: 'solo' })}><Play size={20} fill="currentColor" />{t('startSolo')}</Btn>
        : <>{token && <Btn className="min-h-14 w-full text-lg" onClick={() => setSheet('play')}><KeyRound size={20} />{t('makeCode')}</Btn>}<Btn kind="soft" className="min-h-14 w-full text-lg" onClick={() => setSheet('practice')}><Bot size={21} />{t('practiceNoAcc')}</Btn></>}</div>
      {here.length > 0 && token && <section className="mt-7"><Head>{t('liveNow')}</Head><div className="space-y-3">{here.map(r => <LiveCard key={r.id} r={r} />)}</div></section>}
      <section className="box mt-7 p-4.5"><h2 className="title mb-3 text-lg">{t('rules')}</h2><Rules game={id} /></section>
      {sheet === 'play' && g && <NewTableSheet game={id as GameId} onClose={() => setSheet(null)} />}{sheet === 'practice' && g && <PracticeSheet game={id as GameId} onClose={() => setSheet(null)} />}
    </PageView>
  );
}
export function LiveCard({ r }: { r: RoomInfo }) {
  const users = useStore(s => s.users), mine = useStore(s => s.room?.id === r.id), [code, setCode] = useState(false), known = r.code !== r.id, playing = r.status === 'playing', free = playing ? r.uids.some(u => !u) : r.uids.length < r.max || r.uids.some(u => !u);
  return (
    <div className="box p-3.5">
      <div className="flex items-center gap-3">
        <GameArt id={r.game} className="size-14 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1"><p className="truncate leading-tight font-bold">{pick(GAMES[r.game].name)}</p><p className="truncate text-sm text-mute">{t('hostTable', users[r.host]?.name ?? '')}</p></div>
        <span className={cx('flex shrink-0 items-center gap-1.5 text-sm font-semibold', playing ? 'text-bad' : 'text-mute')}>{playing ? <><span className="live size-2 rounded-full bg-bad" />{t('live')}</> : t('waiting')}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <span className="flex min-w-fit flex-1 items-center gap-3 text-sm whitespace-nowrap text-mute"><Stack users={r.uids.map(u => (u ? users[u] : null))} size={28} max={3} />{playing ? <span>{t('roundOf', num(r.round), num(r.rounds))}</span> : <span className="flex items-center gap-1.5"><Users size={16} />{num(r.uids.length)}/{num(r.max)}</span>}{r.watchers > 0 && <span className="flex items-center gap-1.5"><Eye size={16} />{num(r.watchers)}</span>}</span>
        <span className="ml-auto flex gap-2">{mine ? <Btn className="min-h-10 px-5" onClick={() => set({ tableOpen: true })}>{t('enter')}</Btn> : <>
          {free && <Btn kind="soft" className="min-h-10 px-4.5" onClick={() => (known ? joinRoom(r.code) : setCode(true))}>{known ? t('sit') : <><Hash size={17} />{t('codeShort')}</>}</Btn>}
          {r.canWatch && <Btn className="min-h-10 px-4.5" onClick={() => watchRoom(r.id)}><Eye size={18} />{t('watch')}</Btn>}</>}</span>
      </div>
      {code && <CodeSheet onClose={() => setCode(false)} />}
    </div>
  );
}

// ---------- Setting up a table ----------
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div><p className="mb-1.5 text-[15px] font-semibold">{label}</p>{children}</div>;
/** The table rules. Used when opening a table and later by its host. */
export function OptsForm({ game, opts, onChange, live }: { game: GameId; opts: Opts; onChange: (o: Partial<Opts>) => void; live?: boolean }) {
  const lan = useStore(s => !!s.lan);
  return (
    <div className="space-y-4">
      {!live && <><Row label={t('rounds')}><Pick value={opts.rounds} options={GAMES[game].rounds.map(r => [r, num(r)])} onChange={rounds => onChange({ rounds })} label={t('rounds')} /></Row>
        <Row label={t('turnTime')}><Pick value={opts.turn} options={TURNS.map(x => [x, t('secs', num(x))])} onChange={turn => onChange({ turn })} label={t('turnTime')} /></Row></>}
      <div className="divide-y divide-line">
        {!lan && <Switch on={opts.open} onChange={open => onChange({ open })} label={t('openAll')} note={t('openAllNote')} />}
        {!live && game === 'callbridge' && <Switch on={opts.mustBeat} onChange={mustBeat => onChange({ mustBeat })} label={t('mustBeat')} note={t('mustBeatNote')} />}
        <Switch on={opts.watch} onChange={watch => onChange({ watch })} label={t('allowWatch')} note={t(lan ? 'lan_watchN' : 'allowWatchNote')} />
        {!live && opts.watch && <Switch on={opts.showHands} onChange={showHands => onChange({ showHands })} label={t('showHands')} note={t('showHandsNote')} />}
      </div>
    </div>
  );
}
function NewTableSheet({ onClose, game }: { onClose: () => void; game: GameId }) {
  const [opts, setOpts] = useState(() => cleanOpts(game, {})), shut = useStore(s => s.off.games);
  return <Sheet title={`${pick(GAMES[game].name)}: ${t('newTable')}`} onClose={onClose}><div className="space-y-4"><OptsForm game={game} opts={opts} onChange={o => setOpts({ ...opts, ...o })} /><Btn className="min-h-13 w-full text-lg" onClick={() => { if (shut) return toast(t('e_off_games'), { bad: true }); createRoom(game, opts); onClose(); }}><KeyRound size={20} />{t('makeCode')}</Btn></div></Sheet>;
}
function PracticeSheet({ onClose, game }: { onClose: () => void; game: GameId }) {
  const g = GAMES[game], seats = [...new Set([g.min - 1, 2, 3, 4, 5, 6, 9])].filter(n => n >= Math.max(1, g.min - 1) && n < g.max).sort((a, b) => a - b), [rounds, setRounds] = useState(g.rounds[0]), [bots, setBots] = useState(Math.min(g.max - 1, 3));
  return (
    <Sheet title={`${pick(g.name)}: ${t('practice')}`} onClose={onClose}>
      <div className="space-y-4"><p className="leading-snug text-mute">{t('practiceNote')}</p>
        <Row label={t('rounds')}><Pick value={rounds} options={g.rounds.map(r => [r, num(r)])} onChange={setRounds} label={t('rounds')} /></Row>
        {g.min !== g.max && <Row label={t('botsN')}><Pick value={bots} options={seats.map(n => [n, num(n)])} onChange={setBots} label={t('botsN')} /></Row>}
        <Btn className="min-h-13 w-full text-lg" onClick={() => { onClose(); startPractice(game, { rounds }, g.min === g.max ? g.max - 1 : bots); }}><Play size={19} fill="currentColor" />{t('startPractice')}</Btn></div>
    </Sheet>
  );
}
