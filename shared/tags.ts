// Tagging somebody in a post or a comment. The words stay plain text ("@Rafi kothay?"), so every version of the app can read them; beside them stands who is meant.
export interface Tag { uid: string; /** as it stands in the text, without the @ */ name: string }
export const TAGS = 20, NAME = 24;
const WORD = /^[\p{L}\p{M}\p{N}_]/u, INSIDE = /[\p{L}\p{M}\p{N}_@.]$/u;
/** An @ that begins a tag, not one inside an address like me@home.com */
const begins = (s: string, i: number) => s[i] === '@' && !INSIDE.test(s.slice(Math.max(0, i - 2), i));

/** The text cut into words and tags. Of two names that fit, the longer one is meant. */
export function pieces(text: string, tags: readonly Tag[] = []): (string | Tag)[] {
  const out: (string | Tag)[] = [], long = [...tags].sort((a, b) => b.name.length - a.name.length); let from = 0;
  if (long.length) for (let i = text.indexOf('@'); i >= 0; i = text.indexOf('@', i + 1)) {
    const t = begins(text, i) && long.find(x => text.startsWith(x.name, i + 1)); if (!t) continue;
    if (i > from) out.push(text.slice(from, i)); out.push(t); from = i + 1 + t.name.length; i = from - 1;
  }
  if (from < text.length) out.push(text.slice(from)); return out;
}
/** What stands between an @ and the cursor, while somebody is being looked for. Null: nobody is. */
export function asking(text: string, at: number, tags: readonly Tag[] = []): { q: string; from: number } | null {
  if (at < 1) return null; const i = text.lastIndexOf('@', at - 1), q = text.slice(i + 1, at); if (i < 0 || !begins(text, i) || q.length > NAME || /[\n\r]|^\s|\s\s/.test(q)) return null;
  return tags.some(x => q.startsWith(x.name) && !WORD.test(q.slice(x.name.length))) ? null : { q, from: i }; // that one is chosen already
}
/** Who is meant in a text. picks = whom the writer chose from the list; a full name typed by hand counts as well. find: the person with the longest of these names. */
export function findTags(text: string, picks: readonly { id: string; name: string }[], find: (names: string[]) => { id: string; name: string } | null): Tag[] {
  const out: Tag[] = [], long = [...picks].sort((a, b) => b.name.length - a.name.length); let looks = 0;
  for (let i = text.indexOf('@'); i >= 0 && out.length < TAGS && looks < 40; i = text.indexOf('@', i + 1)) {
    if (!begins(text, i)) continue; const rest = text.slice(i + 1, i + 1 + NAME).toLowerCase(), names: string[] = [];
    let u = long.find(x => rest.startsWith(x.name.toLowerCase())) ?? null;
    if (!u) { looks++; for (let n = rest.length; n > 1; n--) if (!WORD.test(text.slice(i + 1 + n, i + 3 + n)) && WORD.test(rest.slice(0, 2)) && !/\s$/.test(rest.slice(0, n))) names.push(rest.slice(0, n)); u = names.length ? find(names) : null; }
    if (u) { const name = text.slice(i + 1, i + 1 + u.name.length); if (!out.some(x => x.uid === u.id && x.name === name)) out.push({ uid: u.id, name }); }
  }
  return out;
}
