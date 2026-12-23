import { expect, test } from 'vitest';
import { makeCard, rankOf, suitOf, type Rng } from '../shared/cards';
import { cbLook, cbInit, cbLegal, cbScore, cbView, cbAct, cbAdvance, cbTotals, cbLegal as legal, cbExplain, cbTeach, trickWinner } from '../shared/callbridge';
import { tpAct, tpAdvance, tpInit, tpOptions, tpRank, tpView } from '../shared/teenpatti';
import { actor, applyAction, botSeat, dealMs, idea, newTable, runDue, startGame, teach, viewFor, type GameId, type Table } from '../shared/table';

const seeded = (a: number): Rng => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const S = (r: number) => makeCard(0, r), H = (r: number) => makeCard(1, r), C = (r: number) => makeCard(2, r), D = (r: number) => makeCard(3, r);
const tr = (...c: number[]) => c.map((card, seat) => ({ seat, card }));

test('call bridge: follow, beat, trump', () => {
  expect(legal([H(2), H(12), S(3)], tr(H(10)), true)).toEqual([H(12)]);
  expect(legal([H(2), H(12), S(3)], tr(H(10)), false)).toEqual([H(2), H(12)]);
  expect(legal([H(2), H(5)], tr(H(10)), true)).toEqual([H(2), H(5)]);
  expect(legal([H(2), H(12)], tr(H(10), S(2)), true)).toEqual([H(2), H(12)]); // already cut
  expect(legal([C(4), S(3), S(9)], tr(H(10)), true)).toEqual([S(3), S(9)]);
  expect(legal([C(4), S(3), S(9)], tr(H(10), S(5)), true)).toEqual([S(9)]);
  expect(legal([C(4), S(3)], tr(H(10), S(5)), true)).toEqual([C(4), S(3)]);
  expect(trickWinner(tr(H(14), S(2), H(3), C(14))).seat).toBe(1);
  expect(trickWinner(tr(H(4), C(14), H(9), D(14))).seat).toBe(2);
});
test('call bridge scoring', () => { expect(cbScore(3, 5)).toBeCloseTo(3.2); expect(cbScore(4, 3)).toBe(-4); expect(cbScore(2, 2)).toBe(2); });
test('teen patti order', () => {
  const o = [[S(2), H(2), C(2)], [S(14), S(13), S(12)], [S(14), S(2), S(3)], [S(13), S(12), S(11)], [S(14), H(13), S(12)], [S(14), S(9), S(4)], [S(14), H(14), C(2)], [S(2), H(2), C(14)], [S(14), H(13), C(11)], [S(5), H(3), C(2)]];
  for (let i = 1; i < o.length; i++) expect(tpRank(o[i - 1])).toBeGreaterThan(tpRank(o[i]));
});
test('teen patti: your cards stay hidden until you look, rivals always', () => {
  const s = tpInit(4, { rounds: 5, boot: 10, start: 1000 }, seeded(1)), me = s.turn;
  expect(tpAct(s, me, { t: 'bet', dbl: false })).toBe(false); // still dealing
  tpAdvance(s, seeded(1));
  expect(tpView(s, me).hands).toEqual([null, null, null, null]);
  tpAct(s, me, { t: 'see' });
  expect(tpView(s, me).hands.filter(Boolean).length).toBe(1);
  expect(tpView(s, (me + 1) % 4).hands.filter(Boolean).length).toBe(0);
  expect(tpAct(s, (me + 1) % 4, { t: 'bet', dbl: false })).toBe(false); // not their turn
  expect(tpOptions(s, me).cost).toBe(20);
});
test('call bridge view leaks no other hand', () => {
  const v: any = cbView(cbInit({ rounds: 1, mustBeat: true }, seeded(4)), 2);
  expect(v.hands).toBeUndefined(); expect(v.hand.length).toBe(13);
  const w: any = cbView(cbInit({ rounds: 1, mustBeat: true }, seeded(4)), -1); // somebody watching
  expect(w.hand).toEqual([]); expect(w.hands).toBeUndefined();
});
test('bad input is refused, not crashed on', () => {
  const t = table('callbridge', 4); startGame(t, seeded(3), 0); expect(t.due).toBe(dealMs(52)); runDue(t, seeded(3), 0);
  const i = actor(t.state!);
  for (const a of [null, 5, {}, { t: 'bid' }, { t: 'bid', n: 99 }, { t: 'bid', n: 1.5 }, { t: 'play', card: 3 }]) expect(applyAction(t, i, a as any, 0)).toBe(false);
});
function table(game: GameId, n: number): Table {
  const t = newTable('x', game, { rounds: game === 'callbridge' ? 3 : 10 }, '', ''); t.seats = [];
  while (t.seats.length < n) t.seats.push(botSeat(t));
  return t;
}
test('full bot games finish and keep the totals right', () => {
  for (let k = 0; k < 60; k++) {
    const rng = seeded(k * 77 + 5), n = 2 + (k % 9), t = table('teenpatti', n);
    startGame(t, rng, 0); let steps = 0;
    while (t.status === 'playing') {
      const s: any = t.state;
      expect(s.chips.reduce((a: number, b: number) => a + b, 0) + (['deal', 'bet', 'side'].includes(s.phase) ? s.pot : 0)).toBe(n * 1000);
      expect(Math.min(...s.chips)).toBeGreaterThanOrEqual(0);
      runDue(t, rng, 0); expect(++steps).toBeLessThan(20000);
    }
    expect(t.result!.rows.reduce((a, r) => a + r.score, 0)).toBe(0);
  }
  for (let k = 0; k < 8; k++) {
    const rng = seeded(k), t = table('callbridge', 4); startGame(t, rng, 0); let steps = 0;
    while (t.status === 'playing') { const s: any = t.state; if (s.phase === 'roundEnd') expect(s.won.reduce((a: number, b: number) => a + b)).toBe(13); runDue(t, rng, 0); expect(++steps).toBeLessThan(500); }
  }
}, 60000);
test('training teaches a legal move in both languages; the real-match tutor never names a card', () => {
  const names = /ফেলো|প্যাক করো|-এর [০-৯]|\bof (Spades|Hearts|Clubs|Diamonds)/;
  for (const g of ['callbridge', 'teenpatti'] as GameId[]) {
    const rng = seeded(11), t = table(g, g === 'callbridge' ? 4 : 5); t.opts.rounds = 1; startGame(t, rng, 0);
    while (t.status === 'playing') {
      const i = actor(t.state!);
      if (i < 0) { runDue(t, rng, 0); continue; }
      const v = viewFor(t, i)!, h = teach(v, rng)!, n = idea(v, rng)!;
      expect(h.title.bn && h.title.en).toBeTruthy(); expect(h.lines.length).toBeGreaterThan(0); expect(h.lines.every(l => l.bn && l.en && !/undefined|NaN/.test(l.bn + l.en))).toBe(true);
      expect(n.bn + n.en).not.toMatch(names); expect(n.bn).toBeTruthy();
      if (v.kind === 'callbridge' && v.phase === 'play') for (const l of h.looks!) expect(cbExplain(v, l.card, h.looks!).length).toBeGreaterThan(1);
      expect(applyAction(t, i, h.action, 0)).toBe(true);
    }
  }
}, 60000);
test('tutor beats a random player at call bridge', () => {
  const rng = seeded(99); let mine = 0, others = 0;
  for (let g = 0; g < 40; g++) {
    const s = cbInit({ rounds: 1, mustBeat: true }, rng);
    while (s.phase !== 'over') {
      if (s.phase === 'deal' || s.phase === 'trickEnd' || s.phase === 'roundEnd') { cbAdvance(s, rng); continue; }
      const v = cbView(s, s.turn);
      if (s.phase === 'bid') cbAct(s, s.turn, cbTeach(v, rng).action);
      else { const l = cbLegal(v.hand, v.trick, true); cbAct(s, s.turn, { t: 'play', card: s.turn === 0 ? cbLook(v, 40, rng)[0].card : l[Math.floor(rng() * l.length)] }); }
    }
    const t = cbTotals(s.scores); mine += t[0]; others += (t[1] + t[2] + t[3]) / 3;
  }
  console.log('avg tutor', mine / 40, 'avg random', others / 40);
  expect(mine).toBeGreaterThan(others + 20);
}, 60000);
