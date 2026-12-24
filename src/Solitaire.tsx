import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, ChevronsUp, GraduationCap, Lightbulb, Menu, RotateCcw, RotateCw, Share2, Shuffle } from 'lucide-react';
import { cardName, secureRng, suitOf, type Card } from '../shared/cards';
import { slCan, slCards, slDeal, slDo, slHint, slWhy, slWon, type SLMove, type SLState, type Spot } from '../shared/solitaire';
import { back, go, toast, useStore } from './store';
import { num, pick, t } from './i18n';
import { mmss } from './media';
import { buzz, rotate, tableMode } from './native';
import { sfx } from './sound';
import { Btn, Icon, PlayingCard, Sheet, backSrc, cx } from './ui';
import { SuitMark } from './Bids';
import { Confetti } from './Win';
import { Rules } from './rules';

interface Game { s: SLState; past: SLState[]; secs: number }
const KEY = 'solo', ROOM = { emerald: '#0f4c39', royal: '#173a78', ruby: '#5a1a29', violet: '#38207a', carbon: '#2b303b' };
const saved = (): Game | null => { try { const g = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Game | null; return g?.s?.piles?.length === 7 && !slWon(g.s) ? g : null; } catch { return null; } };
const start = (): Game => ({ s: slDeal(secureRng), past: [], secs: 0 });
interface At { x: number; y: number; z: number; up: boolean; from: Spot | null }

/** Klondike for one. Everything happens on this phone, and a game in progress is kept. */
export function Solitaire() {
  const [g, setG] = useState<Game>(() => saved() ?? start()), [box, setBox] = useState<{ w: number; h: number } | null>(null), [hint, setHint] = useState<SLMove | null>(null), [menu, setMenu] = useState(false), [auto, setAuto] = useState(false), felt = useStore(s => s.prefs.table), backArt = useStore(s => s.prefs.back), token = useStore(s => s.token);
  const area = useRef<HTMLDivElement>(null), els = useRef(new Map<Card, HTMLButtonElement>()), grab = useRef<{ x: number; y: number; cards: Card[]; from: Spot; moved: boolean } | null>(null), { s } = g, won = slWon(s);
  useEffect(() => { tableMode(true); return () => tableMode(false); }, []);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(area.current!); return () => o.disconnect(); }, []);
  useEffect(() => { if (won) return; const i = setInterval(() => { if (!document.hidden) setG(x => ({ ...x, secs: x.secs + 1 })); }, 1000); return () => clearInterval(i); }, [won]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ ...g, past: g.past.slice(-60) })); } catch { /* private mode */ } }, [g]);
  const best = useMemo(() => { try { const b = Number(localStorage.getItem('soloBest')) || 0; if (won && (!b || g.secs < b)) { localStorage.setItem('soloBest', String(g.secs)); return g.secs; } return b; } catch { return 0; } }, [won]);
  useEffect(() => { if (won) sfx('win', 0.9); }, [won]);

  // Where everything lies. On its side: deck at the left, homes at the right.
  const wide = !!box && box.w > box.h * 1.15, w = !box ? 40 : wide ? Math.min(box.w / 11.3, box.h * 0.235) : Math.min((box.w - 16 - 6 * 5) / 7, 92), h = w * 1.5, gap = !box ? 5 : wide ? Math.min(14, (box.w - 10 * w) / 13) : (box.w - 16 - 7 * w) / 6, x0 = !box || !wide ? 8 : (box.w - 10 * w - 12 * gap) / 2;
  const left = wide ? x0 + w + gap * 2.5 : x0, colX = (i: number) => left + i * (w + gap), pileY = wide ? 4 : h + 22, homeX = (k: number) => (wide ? colX(7) + gap * 1.5 + (k % 2) * (w + gap) : colX(3 + k)), homeY = (k: number) => (wide ? 4 + (k >> 1) * (h + 10) : 4), stock = wide ? { x: x0, y: 4 } : { x: colX(0), y: 4 }, waste = wide ? { x: x0, y: h + 16 } : { x: colX(1), y: 4 };
  const where = useMemo(() => {
    const m = new Map<Card, At>(); if (!box) return m;
    s.stock.forEach((c, i) => m.set(c, { ...stock, z: i, up: false, from: null }));
    s.waste.forEach((c, i) => { const d = Math.max(0, i - Math.max(0, s.waste.length - 3)); m.set(c, { x: waste.x + (wide ? 0 : d * w * 0.2), y: waste.y + (wide ? d * w * 0.24 : 0), z: 100 + i, up: true, from: i === s.waste.length - 1 ? { at: 'waste' } : null }); });
    s.done.forEach((n, suit) => { for (let k = 0; k < n; k++) m.set(suit * 13 + (k === 0 ? 12 : k - 1), { x: homeX(suit), y: homeY(suit), z: 200 + k, up: true, from: k === n - 1 ? { at: 'done', suit } : null }); });
    s.piles.forEach((p, i) => {
      const room = box.h - pileY - h - 6, a = w * 0.17, b = w * 0.4, want = p.down.length * a + Math.max(0, p.up.length - 1) * b, k = Math.min(1, room / Math.max(1, want)); let y = pileY;
      p.down.forEach((c, j) => { m.set(c, { x: colX(i), y, z: 300 + j, up: false, from: null }); y += a * k; });
      p.up.forEach((c, j) => { m.set(c, { x: colX(i), y, z: 340 + j, up: true, from: { at: 'pile', i, n: p.up.length - j } }); y += b * k; });
    });
    return m;
  }, [s, box]);

  const move = (m: SLMove) => { const n = structuredClone(s); if (!slDo(n, m)) return false; sfx(m.t === 'draw' ? 'deal' : m.to.at === 'done' ? 'chip' : 'throw', 0.7); if (m.t === 'move') buzz(); setHint(null); setG(x => ({ ...x, s: n, past: [...x.past, s] })); return true; };
  const tap = (from: Spot, card: Card) => {
    if (move({ t: 'move', from, to: { at: 'done' } })) return;
    // The best column: one with cards first, an empty one last
    const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => +!s.piles[a].up.length - +!s.piles[b].up.length);
    for (const i of order) { const m: SLMove = { t: 'move', from, to: { at: 'pile', i } }; if (slCan(s, m) && !(from.at === 'pile' && !s.piles[i].up.length && from.n === s.piles[from.i].up.length && !s.piles[from.i].down.length)) { move(m); return; } }
    const el = els.current.get(card); el?.classList.add('shake'); setTimeout(() => el?.classList.remove('shake'), 320); sfx('bad', 0.35);
  };
  const down = (e: PointerEvent, from: Spot | null) => { if (!from || e.button > 0 || auto) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, cards: slCards(s, from), from, moved: false }; };
  const drag = (e: PointerEvent) => { const d = grab.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 8) return; if (!d.moved) { d.moved = true; sfx('lift', 0.5); } d.cards.forEach((c, i) => { const el = els.current.get(c); if (el) { el.style.transition = 'none'; el.style.transform = `translate(${dx}px, ${dy}px) scale(1.05)`; el.style.zIndex = String(900 + i); } }); };
  const up = (e: PointerEvent, cancel = false) => {
    const d = grab.current; grab.current = null; if (!d) return;
    d.cards.forEach(c => { const el = els.current.get(c); if (el) { el.style.transition = ''; el.style.transform = ''; el.style.zIndex = String(where.get(c)!.z); } });
    if (cancel) return; if (!d.moved) return tap(d.from, d.cards[0]);
    const a = where.get(d.cards[0])!, x = a.x + e.clientX - d.x + w / 2, y = a.y + e.clientY - d.y + h / 2;
    const homes = [0, 1, 2, 3].some(k => x > homeX(k) - 8 && x < homeX(k) + w + 8 && y > homeY(k) - 20 && y < homeY(k) + h + 20);
    if (homes && move({ t: 'move', from: d.from, to: { at: 'done' } })) return;
    const cols = [0, 1, 2, 3, 4, 5, 6].map(i => ({ i, d: Math.abs(colX(i) + w / 2 - x) })).sort((p, q) => p.d - q.d); // the nearest column that allows it
    for (const c of cols) if (c.d < w * 0.95 && move({ t: 'move', from: d.from, to: { at: 'pile', i: c.i } })) return;
    sfx('bad', 0.35);
  };
  const undo = () => { const p = g.past.at(-1); if (p) { sfx('fan', 0.4); setHint(null); setG(x => ({ ...x, s: p, past: x.past.slice(0, -1) })); } };
  const fresh = () => { setMenu(false); setHint(null); setAuto(false); sfx('riffle', 0.7, 1.35); setG(start()); };
  const ask = () => { const m = slHint(s); setHint(m); sfx('tap'); if (!m) toast(t('noHint'), { bad: true }); };
  const easy = !won && !s.stock.length && !s.waste.length && s.piles.every(p => !p.down.length);
  useEffect(() => { if (!auto) return; const i = setTimeout(() => { const from = s.piles.map((p, k) => ({ at: 'pile' as const, i: k, n: 1, on: p.up.length })).find(f => f.on && slCan(s, { t: 'move', from: f, to: { at: 'done' } })); if (from) move({ t: 'move', from, to: { at: 'done' } }); else setAuto(false); }, 95); return () => clearTimeout(i); }, [auto, s]);
  const lit = new Set<Card>(hint?.t === 'move' ? slCards(s, hint.from) : []), goal = hint?.t === 'move' && hint.to.at === 'pile' ? s.piles[hint.to.i].up.at(-1) ?? null : null, why = hint ? slWhy(s, hint) : null, tool = 'size-11 bg-black/40 text-white';
  const tools = <><Icon label={t('undo')} disabled={!g.past.length || won} onClick={undo} className={tool}><RotateCcw size={21} /></Icon><Icon label={t('hint')} disabled={won} onClick={ask} className={tool}><Lightbulb size={21} /></Icon></>;
  return (
    <div className="sides fixed inset-0 z-30 flex flex-col text-white" style={{ background: `radial-gradient(90% 80% at 50% 25%, ${ROOM[felt]}, #0a0b10)` }}>
      <header className="top flex items-center gap-2 px-2.5 pb-2 [--pt:8px]"><Icon label={t('back')} onClick={back} className={tool}><ArrowLeft size={22} /></Icon><p className="min-w-0 flex-1 leading-tight"><b className="block truncate font-bold">{t('soloName')}</b><span className="block truncate text-[13px] text-white/70">{t('moves')} {num(s.moves)}, {t('time')} {num(mmss(g.secs))}</span></p>{tools}<Icon label={t('menu')} onClick={() => setMenu(true)} className={tool}><Menu size={21} /></Icon></header>
      <div className="bottom min-h-0 flex-1 [--pb:6px]"><div ref={area} className="relative size-full touch-none overflow-hidden">{box && <>
        <button aria-label={`${t('stock')} ${num(s.stock.length)}`} onClick={() => move({ t: 'draw' })} className={cx('absolute grid place-items-center rounded-lg border-2 border-dashed border-white/35', hint?.t === 'draw' && 'outline-3 outline-gold')} style={{ left: stock.x, top: stock.y, width: w, height: h, zIndex: 99 }}>{!s.stock.length && s.waste.length > 0 && <RotateCw size={w * 0.4} className="text-white/60" />}</button>
        {[0, 1, 2, 3].map(k => <span key={k} className={cx('absolute grid place-items-center rounded-lg border-2 border-white/25 bg-black/15', hint?.t === 'move' && hint.to.at === 'done' && suitOf(slCards(s, hint.from)[0]) === k && 'outline-3 outline-gold')} style={{ left: homeX(k), top: homeY(k), width: w, height: h }}><span className="opacity-40"><SuitMark s={k} size={w * 0.44} /></span></span>)}
        {s.piles.map((p, i) => <span key={i} className={cx('absolute rounded-lg border-2 border-white/14', hint?.t === 'move' && hint.to.at === 'pile' && hint.to.i === i && !p.up.length && 'outline-3 outline-gold')} style={{ left: colX(i), top: pileY, width: w, height: h }} />)}
        {[...where].sort((a, b) => a[0] - b[0]).map(([c, a]) => (
          <button key={c} ref={el => { if (el) els.current.set(c, el); else els.current.delete(c); }} aria-label={a.up ? pick(cardName(c)) : ''} aria-hidden={!a.up} tabIndex={a.from ? 0 : -1} data-from={a.from ? JSON.stringify(a.from) : undefined}
            className={cx('sol absolute block rounded-lg', !a.up && a.z < 100 && 'pointer-events-none', !a.up && a.z < s.stock.length - 1 && 'flat', (lit.has(c) || goal === c) && 'outline-3 outline-gold')} style={{ left: a.x, top: a.y, zIndex: a.z, width: w }}
            onPointerDown={e => down(e, a.from)} onPointerMove={drag} onPointerUp={e => up(e)} onPointerCancel={e => up(e, true)} onKeyDown={e => { if (e.key === 'Enter' && a.from) tap(a.from, c); }}>
            <span className={cx('flip block', a.up && 'open')}><PlayingCard c={c} w={w} className="front" /><img src={backSrc(backArt)} alt="" draggable={false} className="pc rear absolute inset-0" style={{ '--w': `${w}px` } as React.CSSProperties} /></span></button>))}
        {why && <div role="status" className="sheet pointer-events-none absolute inset-x-2 bottom-1 z-[950] mx-auto flex max-w-md items-start gap-2.5 rounded-2xl bg-[#12131c]/94 px-3.5 py-2.5 text-sm leading-snug shadow-xl"><GraduationCap size={19} className="mt-0.5 shrink-0 text-gold" /><span><b className="block font-bold">{pick(why.title)}</b>{pick(why.line)}</span></div>}
        {easy && !auto && <Btn className="absolute bottom-4 left-1/2 z-[940] -translate-x-1/2 px-7 shadow-xl" onClick={() => setAuto(true)}><ChevronsUp size={20} />{t('autoUp')}</Btn>}
      </>}</div></div>
      {won && <div role="dialog" aria-label={t('solved')} className="fade absolute inset-0 z-[960] grid place-items-center overflow-y-auto bg-black/72 p-5"><Confetti /><div className="sheet relative z-30 w-full max-w-sm rounded-[28px] bg-s1 p-6 text-center text-ink"><img src="/mascot.png" alt="" className="mx-auto size-24" /><h2 className="title mt-2 text-3xl">{t('solved')}</h2><p className="mt-1.5 text-lg text-mute">{t('solvedIn', num(s.moves), num(mmss(g.secs)))}</p>{best > 0 && <p className="text-gold">{t('bestTime', num(mmss(best)))}</p>}<div className="mt-5 grid gap-2.5"><Btn className="w-full" onClick={fresh}><Shuffle size={19} />{t('newDeal')}</Btn>{token && <Btn kind="soft" className="w-full" onClick={() => { const solo = { moves: s.moves, secs: g.secs }; setG(start()); go({ k: 'compose', kind: 'win', solo }); }}><Share2 size={18} />{t('shareWin')}</Btn>}</div></div></div>}
      {menu && <Sheet title={t('menu')} onClose={() => setMenu(false)}><div className="grid gap-2.5"><Btn className="w-full" onClick={fresh}><Shuffle size={19} />{t('newDeal')}</Btn><Btn kind="soft" className="w-full" onClick={() => { setMenu(false); void rotate(); }}><RotateCw size={19} />{t('turnPhone')}</Btn></div><h3 className="title mt-5 mb-3 text-lg">{t('rules')}</h3><Rules game="solitaire" /></Sheet>}
    </div>
  );
}
