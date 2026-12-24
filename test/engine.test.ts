import { expect, test } from 'vitest';
import { makeCard, rankOf, suitOf, type Rng } from '../shared/cards';
import { cbLook, cbInit, cbLegal, cbScore, cbView, cbAct, cbAdvance, cbTotals, cbLegal as legal, cbTeach, trickWinner } from '../shared/callbridge';
import { tpAct, tpAdvance, tpInit, tpOptions, tpRank, tpView } from '../shared/teenpatti';
import { ABSENT_MS, GAMES, HOLD_MS, actor, applyAction, botSeat, comeBack, dealMs, explain, idea, newTable, runDue, startGame, teach, viewFor, type GameId, type Table } from '../shared/table';
import { brMay, brScore } from '../shared/bridge';
import { arrange } from '../shared/melds';
import { handCost, isWild, maalOf, rmAct, rmInit } from '../shared/rummy';
import { slDeal, slDo, slHint, slWhy, slWon } from '../shared/solitaire';
import { tnInit, tnView } from '../shared/twentynine';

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
  const t = table('callbridge', 4); startGame(t, seeded(3), 0); expect(t.due).toBe(dealMs(t.state!)); runDue(t, seeded(3), 0);
  const i = actor(t.state!);
  for (const a of [null, 5, {}, { t: 'bid' }, { t: 'bid', n: 99 }, { t: 'bid', n: 1.5 }, { t: 'play', card: 3 }]) expect(applyAction(t, i, a as any, 0, seeded(3))).toBe(false);
});
function table(game: GameId, n: number): Table {
  const t = newTable('x', game, { rounds: GAMES[game].rounds[1] }, '', ''); t.seats = [];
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
  for (const g of Object.keys(GAMES) as GameId[]) {
    const rng = seeded(11), t = table(g, GAMES[g].max > 4 ? 4 : GAMES[g].max); t.opts.rounds = 1; startGame(t, rng, 0);
    while (t.status === 'playing') {
      const i = actor(t.state!);
      if (i < 0) { runDue(t, rng, 0); continue; }
      const v = viewFor(t, i)!, h = teach(v, rng)!, n = idea(v, rng)!;
      expect(h.title.bn && h.title.en).toBeTruthy(); expect(h.lines.length).toBeGreaterThan(0); expect(h.lines.every(l => l.bn && l.en && !/undefined|NaN/.test(l.bn + l.en))).toBe(true);
      expect(n.bn + n.en).not.toMatch(names); expect(n.bn).toBeTruthy();
      for (const l of h.looks ?? []) { const x = explain(v, l.card, h.looks!); expect(x.length).toBeGreaterThan(1); expect(x.every(y => y.bn && y.en && !/undefined|NaN/.test(y.bn + y.en))).toBe(true); }
      expect(applyAction(t, i, h.action, 0, rng)).toBe(true);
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

test('29, Bridge, Rummy, Marriage: bots play full matches by the rules, no card is lost', () => {
  for (const g of ['twentynine', 'bridge', 'rummy', 'marriage'] as GameId[]) for (let k = 0; k < 10; k++) {
    const rng = seeded(k * 31 + 7), n = GAMES[g].min + (k % (GAMES[g].max - GAMES[g].min + 1)), t = table(g, n), all = g === 'rummy' ? 104 : g === 'marriage' ? 156 : 0; startGame(t, rng, 0); let steps = 0;
    while (t.status === 'playing') {
      const s: any = t.state;
      if (all) expect(new Set([...s.hands.flat(), ...s.stock, ...s.pile, ...s.laid.flat(2), s.joker]).size).toBe(all);
      if (g === 'twentynine' && s.phase === 'roundEnd') expect(s.pts[0] + s.pts[1]).toBe(29);
      if (g === 'bridge' && s.phase === 'roundEnd' && s.contract) expect(s.won.reduce((a: number, b: number) => a + b)).toBe(13);
      runDue(t, rng, 0); expect(++steps).toBeLessThan(6000);
    }
    expect(t.result!.rows).toHaveLength(n); if (GAMES[g].team) expect(t.result!.winners % 2).toBe(0);
    if (g === 'twentynine') expect(t.result!.winners).toBe(2); // odd number of rounds, so never a tie
    if (all) expect(t.result!.rows.reduce((a, r) => a + r.score, 0)).toBe(0);
  }
}, 120000);
test('random rubbish never breaks a game or gets through', () => {
  const rng = seeded(5), junk = () => [null, {}, { t: 'bid', n: 99 }, { t: 'trump', suit: 9 }, { t: 'open' }, { t: 'call', call: { level: 9, strain: 1 } }, { t: 'call', call: null }, { t: 'call', call: 'xx' }, { t: 'play', card: Math.floor(rng() * 160) }, { t: 'play' }, { t: 'discard', card: -1 }, { t: 'show', card: Math.floor(rng() * 160) }, { t: 'see' }, { t: 'draw', from: 'x' }, { t: 'suit' }];
  for (const g of Object.keys(GAMES) as GameId[]) {
    const t = table(g, GAMES[g].min); t.opts.rounds = 1; startGame(t, rng, 0);
    while (t.status === 'playing') { const i = actor(t.state!), before = JSON.stringify(t.state); for (const a of junk()) if (applyAction(t, (i + 1) % t.seats.length, a as any, 0, rng) && g !== 'teenpatti') throw new Error(`${g} let the wrong player move: ${JSON.stringify(a)}`); if (g !== 'teenpatti') expect(JSON.stringify(t.state)).toBe(before); if (i >= 0) for (const a of junk()) if (actor(t.state!) === i) applyAction(t, i, a as any, 0, rng); if (t.status === 'playing') runDue(t, rng, 0); }
  }
}, 60000);
test('secrets stay secret: trump in 29, the joker in Marriage, every other hand', () => {
  const s = tnInit(3, seeded(2)); s.phase = 'play'; s.trump = 2; s.high = { seat: 1, n: 18 };
  expect(tnView(s, 1).trump).toBe(2); expect(tnView(s, 0).trump).toBeNull(); expect(tnView(s, -1).trump).toBeNull(); expect((tnView(s, 0) as any).rest).toBeUndefined();
  for (const g of ['twentynine', 'bridge', 'rummy', 'marriage'] as GameId[]) { const t = table(g, 4); startGame(t, seeded(8), 0); runDue(t, seeded(8), 0); const v: any = viewFor(t, 0), w: any = viewFor(t, -1); expect(v.hands).toBeUndefined(); expect(v.stock).toBeUndefined(); expect(w.hand).toEqual([]); if (g === 'marriage') { expect(v.joker).toBeNull(); expect(w.joker).toBeNull(); } if (g === 'rummy') expect(v.joker).not.toBeNull(); }
});
test('bridge: calls and scores', () => {
  expect(brScore({ level: 4, strain: 3, by: 0, dbl: 0 }, 10)).toBe(420); expect(brScore({ level: 3, strain: 4, by: 0, dbl: 0 }, 9)).toBe(400); expect(brScore({ level: 6, strain: 4, by: 0, dbl: 0 }, 12)).toBe(990); expect(brScore({ level: 2, strain: 2, by: 0, dbl: 1 }, 8)).toBe(470); expect(brScore({ level: 4, strain: 3, by: 0, dbl: 1 }, 8)).toBe(-300);
  const s: any = { calls: [{ seat: 0, call: { level: 1, strain: 3 } }] }; expect(brMay(s, 1, { level: 1, strain: 2 })).toBe(false); expect(brMay(s, 1, { level: 1, strain: 4 })).toBe(true); expect(brMay(s, 1, 'x')).toBe(true); expect(brMay(s, 2, 'x')).toBe(false); expect(brMay(s, 1, 'xx')).toBe(false);
});
test('rummy: grouping, cost of a hand, and nobody can show too early', () => {
  const j = D(5), w = isWild('rummy', j), h = [S(2), S(3), S(4), H(9), H(10), C(5), H(12), S(13), H(13), C(13), D(7), D(8), D(9)];
  expect(arrange(h, w).ok).toBe(true); expect(arrange([S(14), ...h.slice(0, 2), ...h.slice(3)], w).ok).toBe(true); expect(arrange([H(2), H(3), H(4), S(2), D(2), C(2), S(9), C(9), D(9), H(9), S(11), C(11), D(11)], w).ok).toBe(false); // only one sequence
  expect(handCost([S(2), S(3), S(4), H(2), C(9), D(11)], j)).toBe(21); expect(handCost([H(2), C(9), D(11)], j)).toBe(21);
  expect(maalOf([H(14), H(2), H(13)], H(14))).toBe(10); expect(maalOf([D(14)], H(14))).toBe(5); expect(maalOf([S(14)], H(14))).toBe(0);
  const s = rmInit('rummy', 2, 1, seeded(4)); s.phase = 'draw'; rmAct(s, s.turn, { t: 'draw', from: 'stock' }, seeded(4)); for (const c of s.hands[s.turn]) expect(rmAct(s, s.turn, { t: 'show', card: c }, seeded(4))).toBe(false);
});
test('somebody leaves: the match waits, and a new player goes on from the same cards', () => {
  const rng = seeded(21), t = table('callbridge', 4); startGame(t, rng, 0); for (let i = 0; i < 9; i++) runDue(t, rng, 0);
  const seat = actor(t.state!) < 0 ? 2 : actor(t.state!), was = JSON.stringify(t.state); t.hold = { seat, name: 'x' };
  expect(applyAction(t, seat, { t: 'play', card: (t.state as any).hands[seat][0] }, 0, rng)).toBe(false); expect(JSON.stringify(t.state)).toBe(was);
  runDue(t, rng, 5); expect(t.hold).toBeNull(); expect(JSON.stringify(t.state)).toBe(was); expect(HOLD_MS).toBeGreaterThan(30000);
});
test('time runs out: one move is made for you, then your next turn is yours again with the full time', () => {
  for (const g of Object.keys(GAMES) as GameId[]) {
    const rng = seeded(31), t = table(g, GAMES[g].min); t.seats[0].uid = 'u0'; startGame(t, rng, 0); let now = 0, missed = 0, played = 0;
    for (let k = 0; k < 3000 && t.status === 'playing' && played < 5; k++) {
      const mine = actor(t.state!) === 0; if (mine) expect(t.due, `${g}: full time`).toBe(now + t.opts.turn * 1000);
      if (mine && missed) { now += 500; const v = viewFor(t, 0)!; expect(applyAction(t, 0, teach(v, rng)!.action, now, rng), `${g}: in control again`).toBe(true); played++; continue; }
      now = t.due; runDue(t, rng, now); if (mine) { missed++; expect(t.seats[0].away).toBe(false); expect(t.seats[0].auto).toBe(1); }
    }
    expect(missed, g).toBe(1); expect(played, g).toBe(5);
  }
});
test('the app is closed: short turns, and the full time again on coming back', () => {
  const rng = seeded(32), t = table('callbridge', 4); t.seats[1].uid = 'u1'; startGame(t, rng, 0); let now = 0, turns = 0;
  while (turns < 2 || actor(t.state!) !== 1) { if (actor(t.state!) === 1) { expect(t.due).toBe(now + (turns ? ABSENT_MS : t.opts.turn * 1000)); turns++; } now = t.due; runDue(t, rng, now, () => false); }
  expect(t.seats[1].away).toBe(true); expect(comeBack(t, 'u1', now + 10)).toBe(true); expect(t.seats[1].away).toBe(false); expect(t.due).toBe(now + 10 + t.opts.turn * 1000); expect(comeBack(t, 'u1', now + 20)).toBe(false);
});
test('solitaire: every deal can be won, and the hints lead there', () => {
  for (let k = 0; k < 6; k++) { const s = slDeal(seeded(k + 50)); let n = 0; while (!slWon(s) && n++ < 400) { const h = slHint(s)!; const w = slWhy(s, h); expect(w.title.bn && w.line.en && !/undefined/.test(w.title.en)).toBeTruthy(); expect(slDo(s, h)).toBe(true); expect(s.stock.length + s.waste.length + s.done.reduce((a, b) => a + b) + s.piles.reduce((a, p) => a + p.up.length + p.down.length, 0)).toBe(52); } expect(slWon(s)).toBe(true); }
}, 60000);
