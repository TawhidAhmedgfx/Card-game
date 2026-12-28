import { expect, test } from 'vitest';
import { asking, findTags, pieces } from '../shared/tags';
const people = ['Rafi', 'Rafi Ahmed', 'রাফি', 'Md. Rakib', 'Mim_7'].map(n => ({ id: n, name: n })), find = (names: string[]) => people.filter(p => names.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
const who = (s: string, picks: typeof people = []) => findTags(s, picks, find).map(t => t.uid);
test('the list opens after an @ and closes again', () => {
  const ask = (s: string, tags = [] as { uid: string; name: string }[]) => asking(s, s.length, tags)?.q ?? null;
  expect(ask('@')).toBe(''); expect(ask('kire @ra')).toBe('ra'); expect(ask('ক @রাফি')).toBe('রাফি'); expect(ask('(@Rafi Ah')).toBe('Rafi Ah');
  expect(ask('me@home')).toBe(null); expect(ask('hi')).toBe(null); expect(ask('@ ')).toBe(null); expect(ask('@ra\nx')).toBe(null); expect(ask('')).toBe(null); expect(ask('@' + 'x'.repeat(25))).toBe(null);
  const t = [{ uid: '1', name: 'Rafi' }]; expect(ask('@Rafi ', t)).toBe(null); expect(ask('@Rafi koi', t)).toBe(null); expect(ask('@Rafi @m', t)).toBe('m');
  expect(asking('@ra koi', 3)).toEqual({ q: 'ra', from: 0 }); expect(asking('@ra', 0)).toBe(null);
});
test('names typed by hand are found, the longest first', () => {
  expect(who('@Rafi koi?')).toEqual(['Rafi']); expect(who('@rafi ahmed koi')).toEqual(['Rafi Ahmed']); expect(who('@Rafi, @রাফি! @Mim_7')).toEqual(['Rafi', 'রাফি', 'Mim_7']); expect(who('@Md. Rakib')).toEqual(['Md. Rakib']);
  expect(who('@Rafique')).toEqual([]); expect(who('@রাফিকে')).toEqual([]); expect(who('a@Rafi')).toEqual([]); expect(who('@@Rafi')).toEqual([]); expect(who('@')).toEqual([]);
});
test('a chosen name may have letters after it', () => { expect(who('@রাফিকে dak', [people[2]])).toEqual(['রাফি']); expect(who('nothing', [people[2]])).toEqual([]); });
test('the same person twice is one tag, and there is an end to it', () => { expect(who('@Rafi @Rafi @rafi')).toEqual(['Rafi', 'Rafi']); let asked = 0; findTags('@xx '.repeat(400), [], () => (asked++, null)); expect(asked).toBeLessThanOrEqual(40); });
test('a text is cut into words and tags, and nothing gets lost', () => {
  const a = { uid: '1', name: 'Rafi' }, b = { uid: '2', name: 'Rafi Ahmed' };
  expect(pieces('ei @Rafi Ahmed ar @Rafi, a@Rafi', [a, b])).toEqual(['ei ', b, ' ar ', a, ', a@Rafi']); expect(pieces('@Rafi', [a])).toEqual([a]); expect(pieces('plain')).toEqual(['plain']); expect(pieces('')).toEqual([]);
  expect(pieces('@Rafi@Rafi', [a])).toEqual([a, '@Rafi']);
});
