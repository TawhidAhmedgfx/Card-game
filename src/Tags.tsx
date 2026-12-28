// Tagging people with @: the list that opens while a name is typed, and the names in a finished text.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { asking, pieces, type Tag } from '../shared/tags';
import type { User } from '../shared/protocol';
import { get, say, set, useStore } from './store';
import { t } from './i18n';
import { sfx } from './sound';
import { Avatar, cx } from './ui';

/** A text with its tags. A tap on a name opens that person. */
export function Tagged({ text, tags }: { text: string; tags?: Tag[] }) {
  const users = useStore(s => s.users), me = useStore(s => s.me); if (!tags?.length) return text;
  const open = (uid: string) => (uid === me ? set({ stack: [], tab: 'me' }) : set({ person: uid }));
  return pieces(text, tags).map((p, i) => typeof p === 'string' ? p : !users[p.uid] ? p.name : <span key={i} role="link" tabIndex={0} onClick={() => open(p.uid)} onKeyDown={e => { if (e.key === 'Enter') open(p.uid); }} className="cursor-pointer font-semibold text-acc">{users[p.uid].name}</span>);
}

type Box = HTMLInputElement | HTMLTextAreaElement;
/** What a text field needs to tag people. post: only those who can see this post. */
export function useTags(box: RefObject<Box | null>, text: string, setText: (x: string) => void, post?: number) {
  const on = useStore(s => s.link === 'on'), found = useStore(s => s.tagFound), rels = useStore(s => s.rels), [at, setAt] = useState(0), [picks, setPicks] = useState<Tag[]>([]), [sel, setSel] = useState(0), [shut, setShut] = useState(-1), caret = useRef(-1);
  const now = asking(text, at, picks), q = now && now.from !== shut ? now.q : null, list = q === null ? [] : found.filter(u => u.name.toLowerCase().includes(q.trim().toLowerCase())), meant = picks.filter(p => text.includes(`@${p.name}`));
  useEffect(() => { setSel(0); if (q === null || !on) return; const i = setTimeout(() => say({ t: 'tagFind', q, ...(post && { post }) }), q ? 140 : 0); return () => clearTimeout(i); }, [q, on, post]);
  useEffect(() => () => set({ tagFound: [] }), []);
  useLayoutEffect(() => { if (caret.current < 0) return; box.current?.setSelectionRange(caret.current, caret.current); caret.current = -1; }, [text]);
  const pick = (u: User) => {
    const b = box.current; if (!now || !b) return; const rest = text.slice(at), x = `${text.slice(0, now.from)}@${u.name}${/^\s/.test(rest) ? '' : ' '}`; if ((x + rest).length > b.maxLength) return;
    sfx('pop', 0.6); caret.current = x.length; setPicks([...picks.filter(p => p.uid !== u.id), { uid: u.id, name: u.name }]); setText(x + rest); setAt(x.length); b.focus();
  };
  const look = () => { const b = box.current; if (b) setAt(b.selectionStart === b.selectionEnd ? b.selectionEnd ?? 0 : 0); };
  return {
    /** for the message to the server */ ids: () => (meant.length ? { tags: meant.map(p => p.uid) } : {}), meant, clear: () => { setPicks([]); setShut(-1); },
    field: {
      onChange: (e: { target: Box }) => { setText(e.target.value); setAt(e.target.selectionEnd ?? 0); if (!e.target.value.includes('@')) setShut(-1); }, onSelect: look,
      onKeyDown: (e: KeyboardEvent) => { if (!list.length || e.nativeEvent.isComposing) return; const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d) setSel((sel + d + list.length) % list.length); else if (e.key === 'Enter' || e.key === 'Tab') pick(list[Math.min(sel, list.length - 1)]); else if (e.key === 'Escape') setShut(now!.from); else return; e.preventDefault(); e.stopPropagation(); },
    },
    list: list.length > 0 && <ul role="listbox" aria-label={t('tagWho')} className="noscroll max-h-[min(15rem,38dvh)] overflow-y-auto overscroll-contain rounded-2xl bg-s2 p-1.5">{list.map((u, i) => <li key={u.id} role="option" aria-selected={i === sel} ref={x => { if (i === sel && sel) x?.scrollIntoView({ block: 'nearest' }); }} onPointerDown={e => { if (e.pointerType === 'mouse') e.preventDefault(); }} onMouseDown={e => e.preventDefault()} onClick={() => pick(u)} className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5', i === sel ? 'bg-acc/18' : 'hover:bg-line/60')}><Avatar u={get().users[u.id] ?? u} size={36} dot /><b className="min-w-0 flex-1 truncate font-semibold">{u.name}</b>{rels[u.id] === 'friend' && <span className="shrink-0 text-[13px] text-mute">{t('friend1')}</span>}</li>)}</ul>,
  };
}
/** The chosen names light up behind the words of a text field with the same shape. */
export const TagLight = ({ text, tags, className }: { text: string; tags: Tag[]; className: string }) => <div aria-hidden className={cx(className, 'pointer-events-none absolute inset-0 wrap-anywhere whitespace-pre-wrap text-transparent')}>{pieces(text, tags).map((p, i) => typeof p === 'string' ? p : <span key={i} style={{ background: 'linear-gradient(color-mix(in srgb, var(--acc) 34%, transparent) 0 0) 0 58% / 100% 1.25em no-repeat' }}>@{p.name}</span>)}</div>;
