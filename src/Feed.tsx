import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Crown as CrownIcon, Flag, Globe, ImagePlus, MessageCircle, MoreHorizontal, SendHorizontal, Swords, ThumbsUp, Trash2, Users, X } from 'lucide-react';
import { LIKES, type Match, type PlayId, type Post } from '../shared/protocol';
import { back, get, go, loadFeed, say, set, toast, upload, useStore, ApiError } from './store';
import { age, num, seatName, signed, t } from './i18n';
import { fileUrl, mmss, shrink } from './media';
import { buzz } from './native';
import { sfx } from './sound';
import { Avatar, Btn, Crown, Icon, PageView, Pick, Sheet, cx } from './ui';
import { GameArt, PLAYS, gameName } from './Games';
import { choosePicture } from './Crop';

/** A list of posts that loads more when you get near its end. */
export function FeedList({ scope }: { scope: string }) {
  const f = useStore(s => s.feeds[scope]), on = useStore(s => s.link === 'on'), end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!f && on) loadFeed(scope); }, [scope, on, !f]);
  useEffect(() => { const o = new IntersectionObserver(e => { if (e[0].isIntersecting && f?.ids.length) loadFeed(scope); }, { rootMargin: '600px' }); o.observe(end.current!); return () => o.disconnect(); }, [scope, f?.ids.length, f?.busy]);
  return (
    <div className="space-y-3">{f?.ids.map(id => <PostCard key={id} id={id} />)}
      {f && !f.busy && !f.ids.length && <p className="box px-6 py-9 text-center text-mute">{t('noPosts')}</p>}
      <div ref={end} />{(!f || f.busy) && <div className="box h-40 animate-pulse" />}</div>
  );
}
export function PostCard({ id, open }: { id: number; open?: boolean }) {
  const p = useStore(s => s.posts[id]), users = useStore(s => s.users), me = useStore(s => s.me), skew = useStore(s => s.skew), [tray, setTray] = useState(false), [menu, setMenu] = useState(false), [full, setFull] = useState(false), hold = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false);
  if (!p) return null;
  const u = users[p.uid], n = Object.values(p.likes).reduce((a, b) => a + b, 0), kinds = Object.entries(p.likes).sort((a, b) => b[1] - a[1]).slice(0, 3), like = (e: string | null) => { setTray(false); sfx(e ? 'pop' : 'tap', 0.7); buzz(); if (say({ t: 'like', id, e })) set({ posts: { ...get().posts, [id]: { ...p, mine: e, likes: shift(p, e) } } }); }, boss = users[me]?.admin;
  const act = 'tapp flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 text-[15px] font-semibold text-mute';
  return (
    <article className="box relative overflow-hidden">
      <header className="flex items-center gap-3 px-4 pt-3.5"><button aria-label={u?.name} onClick={() => p.uid !== me && set({ person: p.uid })} className="shrink-0"><Avatar u={u} size={44} dot /></button>
        <button onClick={() => (p.uid !== me ? set({ person: p.uid }) : set({ stack: [], tab: 'me' }))} className="min-w-0 flex-1 text-left"><b className="block truncate leading-tight font-bold">{u?.name}</b><span className="flex items-center gap-1.5 text-[13px] text-mute">{age(p.at, Date.now() + skew)}{p.pub ? <Globe size={13} aria-label={t('pubAll')} /> : <Users size={13} aria-label={t('pubFriends')} />}</span></button>
        <Icon label={t('more')} onClick={() => setMenu(true)} className="-mr-2 text-mute"><MoreHorizontal size={21} /></Icon></header>
      {p.text && <p className={cx('px-4 pt-2.5 leading-snug wrap-anywhere whitespace-pre-wrap select-text', !p.image && p.kind === 'text' && p.text.length < 90 && 'text-[1.25rem]', !open && 'line-clamp-[12]')}>{p.text}</p>}
      {p.image && <button aria-label={t('savePic')} onClick={() => setFull(true)} className="mt-3 block w-full bg-s2"><img src={fileUrl(p.image.id)} alt="" loading="lazy" draggable={false} className="mx-auto block max-h-[520px] w-full object-cover" style={{ aspectRatio: `${p.image.w} / ${p.image.h}` }} /></button>}
      {p.kind === 'win' && <WinCard p={p} />}{p.kind === 'challenge' && p.game && <ChallengeCard p={p} />}
      {(n > 0 || p.comments > 0) && <div className="flex items-center justify-between gap-3 px-4 pt-3 text-sm text-mute"><span className="flex items-center gap-1.5">{n > 0 && <><span className="flex text-base">{kinds.map(([e]) => <span key={e} className="-ml-1 first:ml-0">{e}</span>)}</span>{num(n)}</>}</span>{p.comments > 0 && <button onClick={() => !open && go({ k: 'post', id })}>{t('commentsN', num(p.comments))}</button>}</div>}
      <div className="relative mt-2 flex border-t border-line px-2">
        <button aria-pressed={!!p.mine} className={cx(act, p.mine && 'text-acc')} onContextMenu={e => e.preventDefault()} onPointerDown={() => { held.current = false; hold.current = setTimeout(() => { held.current = true; buzz(20); setTray(true); }, 330); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)} onClick={() => { if (!held.current) like(p.mine ? null : LIKES[0]); }}>{p.mine ? <span className="text-xl leading-none">{p.mine}</span> : <ThumbsUp size={19} />}{t('like')}</button>
        <button className={act} onClick={() => { sfx('tap', 0.7); if (!open) go({ k: 'post', id }); else document.getElementById('cm')?.focus(); }}><MessageCircle size={19} />{t('comment')}</button>
        {tray && <><button aria-label={t('close')} className="fixed inset-0 z-10 cursor-default" onClick={() => setTray(false)} /><div className="sheet glass absolute bottom-[calc(100%-4px)] left-2 z-20 flex rounded-full px-1.5 py-1 shadow-xl">{LIKES.map(e => <button key={e} aria-label={e} onClick={() => like(e)} className={cx('tapp size-11 rounded-full text-2xl', p.mine === e && 'bg-acc/30')}>{e}</button>)}</div></>}
      </div>
      {menu && <Sheet title={t('post')} onClose={() => setMenu(false)}><div className="divide-y divide-line">
        {(p.uid === me || boss) && <button onClick={() => { say({ t: 'unpost', id }); setMenu(false); }} className="flex min-h-14 w-full items-center gap-3.5 font-semibold text-bad"><Trash2 size={20} />{t('delPost')}</button>}
        {p.uid !== me && <button onClick={() => { say({ t: 'report', id }); setMenu(false); }} className="flex min-h-14 w-full items-center gap-3.5 font-semibold"><Flag size={20} />{t('report')}</button>}</div></Sheet>}
      {full && p.image && <Viewer src={fileUrl(p.image.id)} onClose={() => setFull(false)} />}
    </article>
  );
}
const shift = (p: Post, e: string | null) => { const l = { ...p.likes }; if (p.mine) { l[p.mine]--; if (!l[p.mine]) delete l[p.mine]; } if (e) l[e] = (l[e] ?? 0) + 1; return l; };
export const Viewer = ({ src, onClose }: { src: string; onClose: () => void }) => <div role="dialog" aria-label={t('photo')} onClick={onClose} className="fade fixed inset-0 z-[56] grid place-items-center bg-black/94"><img src={src} alt="" className="max-h-full max-w-full object-contain" /><div className="top absolute top-0 right-0 p-3 [--pt:10px]"><Icon label={t('close')} onClick={onClose} className="bg-white/16 text-white"><X size={23} /></Icon></div></div>;

function WinCard({ p }: { p: Post }) {
  const users = useStore(s => s.users), w = p.win; if (!w || !p.game) return null;
  const face = (r: Match['rows'][0]) => (r.uid ? users[r.uid] ?? null : null), label = (r: Match['rows'][0]) => (r.uid ? face(r)?.name ?? r.name : seatName(r));
  return (
    <div className="relative mt-3 overflow-hidden text-white" style={{ background: 'linear-gradient(160deg, #ffb52e, #f0336b 58%, #7a1f8f)' }}>
      <div className="rays pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 opacity-70" />
      <div className="relative px-5 py-5 text-center"><p className="flex items-center justify-center gap-2 text-[15px] font-semibold"><CrownIcon size={17} />{t('wonAt', gameName(p.game))}</p>
        {'rows' in w ? <><div className="mt-7 flex justify-center gap-6">{w.rows.slice(0, w.winners).map((r, i) => <div key={i} className="relative min-w-0"><span className="absolute -top-6 left-1/2 z-10 -translate-x-1/2"><Crown size={34} /></span><Avatar u={face(r)} name={label(r)} size={w.winners > 1 ? 62 : 78} className="mx-auto rounded-full ring-3 ring-white/90" /><b className="title mt-2 block max-w-32 truncate text-lg">{label(r)}</b><span className="title text-xl">{signed(r.score)}</span></div>)}</div>
          <ol className="mx-auto mt-3 max-w-72 space-y-1">{w.rows.slice(w.winners, w.winners + 4).map((r, i) => <li key={i} className="flex items-center gap-2.5 rounded-full bg-black/22 py-1 pr-3.5 pl-1.5 text-sm"><Avatar u={face(r)} name={label(r)} size={24} /><span className="min-w-0 flex-1 truncate text-left font-medium">{label(r)}</span><b>{signed(r.score)}</b></li>)}</ol></>
          : <p className="title mt-3 text-2xl">{t('solvedIn', num(w.moves), num(mmss(w.secs)))}</p>}
      </div>
    </div>
  );
}
function ChallengeCard({ p }: { p: Post }) {
  const me = useStore(s => s.me), g = p.game!;
  return <div className="relative mt-3 text-white"><GameArt id={g} up className="h-48 w-full" /><div className="absolute inset-x-0 bottom-0 flex items-end gap-3 px-4 pt-14 pb-3.5" style={{ background: 'linear-gradient(transparent, rgb(8 5 14 / .88) 75%)' }}><span className="min-w-0 flex-1"><b className="title block text-xl">{gameName(g)}</b><span className="block text-sm leading-tight text-white/80">{t('chText', gameName(g))}</span></span>{p.uid === me ? <span className="max-w-32 text-right text-[13px] leading-tight text-white/75">{t('chMine')}</span> : <Btn className="min-h-11 shrink-0 px-4" onClick={() => say({ t: 'take', id: p.id })}><Swords size={18} />{t('takeIt')}</Btn>}</div></div>;
}

/** One post with its comments. */
export function PostPage({ id }: { id: number }) {
  const list = useStore(s => s.comments[id]), post = useStore(s => s.posts[id]), users = useStore(s => s.users), me = useStore(s => s.me), skew = useStore(s => s.skew), on = useStore(s => s.link === 'on'), [text, setText] = useState(''), end = useRef<HTMLDivElement>(null), many = useRef(0);
  useEffect(() => { if (on) say({ t: 'comments', id }); }, [id, on]);
  useEffect(() => { if (list && many.current && list.length > many.current) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); many.current = list?.length ?? 0; }, [list?.length]);
  const send = (e: FormEvent) => { e.preventDefault(); const x = text.trim(); if (x && say({ t: 'comment', id, text: x })) { setText(''); sfx('tap', 0.6, 1.3); } }, boss = users[me]?.admin;
  return (
    <div className="page sides fixed inset-0 z-30 flex flex-col bg-bg">
      <header className="top bg-s1 pb-2 [--pt:8px]"><div className="mx-auto flex max-w-2xl items-center gap-1.5 px-2"><Icon label={t('back')} onClick={back}><X size={23} /></Icon><h1 className="title text-[1.35rem]">{t('post')}</h1></div></header>
      <div className="noscroll min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-lg px-3 py-3">
        <PostCard id={id} open />
        <ul className="mt-3 space-y-3 px-1">{list?.map(c => <li key={c.id} className="flex gap-2.5"><button aria-label={users[c.uid]?.name} onClick={() => c.uid !== me && set({ person: c.uid })} className="self-start"><Avatar u={users[c.uid]} size={36} /></button><div className="min-w-0"><div className="w-fit rounded-[20px] rounded-tl-md bg-s1 px-3.5 py-2"><b className="block truncate text-sm leading-tight font-bold">{users[c.uid]?.name}</b><p className="leading-snug wrap-anywhere whitespace-pre-wrap">{c.text}</p></div><p className="mt-0.5 ml-3 flex gap-4 text-[13px] text-mute">{age(c.at, Date.now() + skew)}{(c.uid === me || post?.uid === me || boss) && <button className="font-semibold" onClick={() => say({ t: 'uncomment', id: c.id })}>{t('delComment')}</button>}</p></div></li>)}</ul>
        <div ref={end} className="h-1" /></div></div>
      <form onSubmit={send} className="bottom bg-s1 px-3 pt-2.5 [--pb:10px]"><div className="mx-auto flex max-w-2xl items-center gap-2.5"><input id="cm" value={text} onChange={e => setText(e.target.value)} maxLength={500} autoComplete="off" aria-label={t('writeComment')} placeholder={t('writeComment')} className="h-12 min-w-0 flex-1 rounded-full bg-s2 px-4.5 outline-none" /><button aria-label={t('send')} disabled={!text.trim()} onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} className="btn main size-12 min-h-0 shrink-0 rounded-full! p-0"><SendHorizontal size={21} /></button></div></form>
    </div>
  );
}

/** Writing a post: words, a picture, a win you had, or a challenge. */
export function Compose({ kind: first, game: g0, match: m0, solo }: { kind: Post['kind']; game?: PlayId; match?: number; solo?: { moves: number; secs: number } }) {
  const s = useStore(x => x), me = s.users[s.me], [kind, setKind] = useState(first), [text, setText] = useState(''), [pub, setPub] = useState<'all' | 'friends'>('all'), [img, setImg] = useState<{ blob: Blob; url: string; w: number; h: number } | null>(null), [busy, setBusy] = useState(false);
  const wins = s.matches.filter(m => m.rows.slice(0, m.winners).some(r => r.uid === s.me)).slice(0, 12), [match, setMatch] = useState(m0 ?? wins[0]?.id), [game, setGame] = useState<PlayId>(g0 ?? 'callbridge'), one = wins.find(m => m.id === match);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.url); }, [img]);
  const addPic = (f: File) => shrink(f).then(x => setImg({ ...x, url: URL.createObjectURL(x.blob) })).catch(e => { console.error(e); toast(t('picBad'), { bad: true }); });
  const ready = kind === 'text' ? !!text.trim() || !!img : kind === 'win' ? !!solo || !!one : true;
  const send = async () => {
    if (busy) return; setBusy(true);
    try { const image = img ? `${await upload(img.blob)}|${img.w}|${img.h}` : null; if (say({ t: 'post', text: text.trim(), image, pub: pub === 'all', kind, ...(kind === 'win' ? (solo ? { game: 'solitaire' as const, solo } : { game: one!.game, match: one!.id }) : kind === 'challenge' ? { game } : {}) })) { sfx('good', 0.7); back(); } }
    catch (e) { toast(e instanceof ApiError ? e.message : t('e_failed'), { bad: true }); }
    setBusy(false);
  };
  const tool = (on: boolean) => cx('tapp flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-2 text-[15px] leading-tight font-semibold', on ? 'bg-acc text-on' : 'bg-s1');
  const sample: Post | null = kind === 'win' && (solo || one) ? { id: 0, uid: s.me, at: 0, text: '', pub: true, image: null, kind, game: solo ? 'solitaire' : one!.game, win: solo ?? { rows: one!.rows, winners: one!.winners }, likes: {}, mine: null, comments: 0 } : null;
  return (
    <PageView title={t('newPost')} right={<Btn className="mr-1 min-h-10 px-5" disabled={!ready || busy} onClick={send}>{t(busy ? 'posting' : 'publish')}</Btn>}>
      <div className="flex items-center gap-3"><Avatar u={me} size={52} /><div className="min-w-0 flex-1"><b className="mb-1 block truncate leading-tight font-bold">{me?.name}</b><div className="max-w-52 [&_button]:min-h-8 [&_button]:text-sm"><Pick value={pub} label={t('pubAll')} options={[['all', t('fAll')], ['friends', t('fFriends')]]} onChange={setPub} /></div></div></div>
      <textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} aria-label={t('write', '')} placeholder={t('write', me?.name.split(' ')[0] ?? '')} className="noscroll mt-4 field-sizing-content min-h-28 w-full resize-none bg-transparent text-xl leading-snug outline-none placeholder:text-mute" />
      {img && <div className="r relative mt-2 overflow-hidden"><img src={img.url} alt="" className="block max-h-96 w-full object-cover" /><Icon label={t('removePic')} onClick={() => setImg(null)} className="absolute top-2 right-2 bg-black/60 text-white"><X size={21} /></Icon></div>}
      <div className="mt-3 flex gap-2.5"><button className={tool(!!img)} onClick={() => choosePicture(addPic)}><ImagePlus size={20} className="shrink-0" />{t('photo')}</button><button aria-pressed={kind === 'win'} className={tool(kind === 'win')} onClick={() => setKind(kind === 'win' ? 'text' : 'win')}><CrownIcon size={20} className="shrink-0" />{t('winPost')}</button><button aria-pressed={kind === 'challenge'} className={tool(kind === 'challenge')} onClick={() => setKind(kind === 'challenge' ? 'text' : 'challenge')}><Swords size={20} className="shrink-0" />{t('challenge')}</button></div>
      {kind === 'win' && !solo && (wins.length ? <section className="mt-5"><h2 className="title mb-2.5 text-lg">{t('whichWin')}</h2><div className="noscroll -mx-5 flex gap-2.5 overflow-x-auto px-5">{wins.map(m => <button key={m.id} aria-pressed={m.id === match} onClick={() => setMatch(m.id)} className={cx('tapp w-34 shrink-0 overflow-hidden rounded-2xl bg-s1 text-left ring-inset', m.id === match && 'outline-3 outline-acc')}><GameArt id={m.game} className="h-18 w-full" /><span className="block truncate px-3 pt-2 leading-tight font-semibold">{gameName(m.game)}</span><span className="block px-3 pb-2.5 text-[13px] text-mute">{signed(m.rows.find(r => r.uid === s.me)!.score)}</span></button>)}</div></section> : <p className="box mt-5 p-4 text-mute">{t('noWins')}</p>)}
      {sample && <div className="r mt-4 overflow-hidden [&>div]:mt-0!"><WinCard p={sample} /></div>}
      {kind === 'challenge' && <section className="mt-5"><h2 className="title mb-2.5 text-lg">{t('whichGame')}</h2><div className="grid grid-cols-3 gap-2.5">{PLAYS.filter(x => x !== 'solitaire').map(x => <button key={x} aria-pressed={x === game} onClick={() => { sfx('tap'); setGame(x); }} className={cx('tapp overflow-hidden rounded-2xl bg-s1', x === game && 'outline-3 outline-acc')}><GameArt id={x} className="h-22 w-full" /><span className="block truncate px-1.5 py-2 text-[15px] leading-tight font-semibold">{gameName(x)}</span></button>)}</div></section>}
    </PageView>
  );
}
