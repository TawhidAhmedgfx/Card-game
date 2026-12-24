import { describe, expect, it } from 'vitest';
import { GUNS, HP, MAPS, MATCH_MS, type MapId, type V3 } from '../shared/jhor/data';
import { arena, cast, floorAt, sees } from '../shared/jhor/maps';
import { Battle, packAll, unpackAll, type Told, type Who } from '../shared/jhor/battle';

const who = (n: number, team = (i: number) => i): Who[] => Array.from({ length: n }, (_, i) => ({ slot: i, uid: `u${i}`, name: `P${i}`, team: team(i), tint: i }));
function game(n = 2, mode: 'solo' | 'duo' | 'squad' = 'solo', team?: (i: number) => number, seed = 5) { const log: [Told, number?][] = []; const b = new Battle({ id: 'x', mode, map: 'outpost', seed, players: who(n, team) }, 1000, (m, s) => log.push([m, s])); return { b, log, of: (k: string) => log.filter(([m]) => m[0] === k).map(([m]) => m as any[]) }; }
/** Two fighters face each other in the open. */
const face = (b: Battle, a = 0, c = 1, d = 6) => { b.at(a)!.p = [0, 0.07, 17.5]; b.at(c)!.p = [0, 0.07, 17.5 + d]; b.at(a)!.safe = b.at(c)!.safe = 0; };
const shoot = (b: Battle, a: number, c: number, t: number, head = false) => b.tell(a, ['h', 'pistol', c, head, 1], t);
const slay = (b: Battle, a: number, c: number, t: number) => { for (let i = 0; i < 40 && b.at(c)!.st === 'live'; i++) shoot(b, a, c, (t += 400)); return t; };

describe('arenas', () => {
  for (const id of Object.keys(MAPS) as MapId[]) it(`${id}: people and loot stand on free, solid ground`, () => {
    const a = arena(id);
    expect(a.spawns.length).toBeGreaterThanOrEqual(20); expect(a.loot.length).toBeGreaterThanOrEqual(48);
    const inside = (p: V3) => [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].some(d => cast(a, p, d as V3, 0.4) < 0.36) || cast(a, p, [0, 1, 0], 1) < 0.75;
    const bad: string[] = [];
    a.spawns.forEach(p => { const f = floorAt(a, [p[0], p[1] + 0.6, p[2]], 1.2); if (f === null || Math.abs(f - p[1]) > 0.3) bad.push(`spawn floor ${p} ${f}`); else if (inside([p[0], f + 0.95, p[2]])) bad.push(`spawn blocked ${p}`); });
    a.loot.forEach(p => { const f = floorAt(a, [p[0], p[1] + 0.6, p[2]], 1.2); if (f === null || Math.abs(f - p[1]) > 0.45) bad.push(`loot floor ${p} ${f}`); else if (cast(a, [p[0], f + 0.5, p[2]], [0, 1, 0], 1.6) < 1.1) bad.push(`loot blocked ${p}`); });
    expect(bad).toEqual([]);
  });
  it('walls stop sight', () => { const a = arena('outpost'); expect(sees(a, [0, 1, 17], [0, 1, 25])).toBe(true); expect(sees(a, [0, 1.5, -20], [0, 1.5, 20])).toBe(false); });
});
describe('a match', () => {
  it('hides other things in other places every time', () => { const k = (s: number) => [...game(2, 'solo', undefined, s).b.loot.values()].map(l => `${l.k}@${l.p}`); expect(k(1)).toEqual(k(1)); expect(k(1)).not.toEqual(k(2)); for (const g of Object.keys(GUNS).filter(x => x !== 'pistol')) expect(k(3).some(x => x.startsWith(g))).toBe(true); });
  it('starts everybody with 200 health and twenty people apart from each other', () => { const { b } = game(20); expect(b.all.every(f => f.hp === 200)).toBe(true); const near = b.all.flatMap((f, i) => b.all.slice(i + 1).map(g => Math.hypot(f.p[0] - g.p[0], f.p[2] - g.p[2]))); expect(Math.min(...near)).toBeGreaterThan(0.8); });
  it('takes damage, more in the head, none from behind a wall, none in the first seconds', () => {
    const { b } = game(); face(b); shoot(b, 0, 1, 2000); expect(b.at(1)!.hp).toBe(HP - 27); shoot(b, 0, 1, 3000, true); expect(b.at(1)!.hp).toBe(HP - 27 - 49);
    b.at(1)!.p = [0, 0, -30]; shoot(b, 0, 1, 4000); expect(b.at(1)!.hp).toBe(124); face(b); b.at(1)!.safe = 9000; shoot(b, 0, 1, 5000); expect(b.at(1)!.hp).toBe(124);
  });
  it('does not let anybody fire faster than the gun', () => { const { b } = game(); face(b); for (let i = 0; i < 50; i++) shoot(b, 0, 1, 2000 + i); expect(HP - b.at(1)!.hp).toBeLessThanOrEqual(27 * 5); });
  it('revives once, then the second death is the end in solo', () => {
    const { b, of } = game(3); face(b); let t = slay(b, 0, 1, 2000); expect(b.at(1)!.st).toBe('wait'); expect(b.over).toBeNull();
    b.tick(t + 1000); expect(b.at(1)!.st).toBe('wait'); b.tick((t += 4000)); expect(b.at(1)!.st).toBe('live'); expect(b.at(1)!.hp).toBe(HP);
    face(b); t = slay(b, 0, 1, t); expect(b.at(1)!.st).toBe('out'); b.tick(t + 60_000); expect(b.at(1)!.st).toBe('out'); expect(b.over).toBeNull();
    for (let i = 0; i < 2; i++) { b.tick((t += 5000)); face(b, 0, 2); t = slay(b, 0, 2, t); } expect(b.over!.map(r => r.slot)).toEqual([0, 2, 1]); expect(b.over![0].win).toBe(true); expect(b.over![0].kills).toBe(4); expect(of('end')).toHaveLength(1);
  });
  it('brings a teammate back for 400 without a gun, for 600 with one', () => {
    const { b } = game(4, 'duo', i => i >> 1); let t = 2000; const kill = (c: number) => { b.at(0)!.p = [0, 0.07, 17.5]; b.at(0)!.safe = 0; for (let i = 0; i < 2; i++) { face(b, 2, c); t = slay(b, 2, c, t); b.tick((t += 5000)); } };
    kill(1); expect(b.at(1)!.st).toBe('out'); expect(b.over).toBeNull(); b.tell(0, ['r', 1, 400], t); expect(b.at(1)!.st).toBe('out');
    b.at(0)!.tokens = 1000; b.tell(2, ['r', 1, 400], t); expect(b.at(1)!.st).toBe('out'); b.tell(0, ['r', 1, 400], t); expect(b.at(1)!.st).toBe('live'); expect(b.at(1)!.guns).toEqual([null, null]); expect(b.at(0)!.tokens).toBe(600);
    face(b, 2, 1); t = slay(b, 2, 1, t); expect(b.at(1)!.st).toBe('out'); b.tell(0, ['r', 1, 600], t); expect(b.at(1)!.guns).toEqual(['rifle', null]); expect(b.at(0)!.tokens).toBe(0);
  });
  it('does not hurt teammates and pays for kills and damage', () => { const { b } = game(4, 'duo', i => i >> 1); face(b, 0, 1); shoot(b, 0, 1, 2000); expect(b.at(1)!.hp).toBe(HP); face(b, 0, 2); slay(b, 0, 2, 2000); expect(b.at(0)!.tokens).toBe(250); expect(b.at(0)!.score).toBe(300); });
  it('blows up in a circle: near hurts more, walls protect, people fly', () => {
    const { b, of } = game(4); b.all.forEach(f => (f.safe = 0)); b.at(1)!.p = [1, 0.07, 18]; b.at(2)!.p = [5, 0.07, 18]; b.at(3)!.p = [0, 0.3, 5.5]; b.at(0)!.p = [0, 0.07, 30];
    b.tell(0, ['g', 'frag', 1, [0, 1.5, 29], [0, 4, -12]], 2000); b.tell(0, ['b', 1, [0, 0.1, 18]], 4000); const [h1, h2, h3] = [1, 2, 3].map(i => HP - b.at(i)!.hp); expect(h1).toBeGreaterThan(h2); expect(h2).toBeGreaterThan(0); expect(h3).toBe(0);
    expect(of('hit').find(m => m[2] === 1)![6][1]).toBeGreaterThan(3); b.tell(0, ['b', 1, [0, 0.1, 18]], 4100); expect(HP - b.at(1)!.hp).toBe(h1); b.tell(0, ['g', 'frag', 2, [0, 1, 29], [0, 1, 1]], 4200); expect(of('g')).toHaveLength(1);
  });
  it('mines wait for an enemy', () => { const { b, of } = game(4, 'duo', i => i >> 1); b.at(0)!.mine = 1; b.at(0)!.p = [0, 0.07, 18]; b.tell(0, ['m', [0, 0.07, 18.5]], 2000); b.tick(5000); expect(of('b')).toHaveLength(0); b.at(1)!.p = [0, 0.07, 18.5]; b.tick(5100); expect(of('b')).toHaveLength(0); b.at(2)!.p = [1, 0.07, 19]; b.at(2)!.safe = 0; b.tick(5200); expect(of('b')).toHaveLength(1); expect(b.at(2)!.hp).toBeLessThan(HP); expect(b.at(1)!.hp).toBe(HP); });
  it('gives loot to one person only and swaps guns', () => {
    const { b, of } = game(); const l = [...b.loot.values()].find(x => x.k === 'rifle')!, s = [...b.loot.values()].find(x => x.k === 'sniper')!, m = [...b.loot.values()].find(x => x.k === 'smg')!;
    b.tell(0, ['l', l.id], 2000); expect(b.loot.has(l.id)).toBe(b.at(0)!.guns[1] !== 'rifle'); b.at(0)!.p = b.at(1)!.p = l.p; b.tell(0, ['l', l.id], 2000); b.tell(1, ['l', l.id], 2000); expect(b.at(0)!.guns).toEqual(['pistol', 'rifle']); expect(b.at(1)!.guns).toEqual(['pistol', null]);
    b.at(0)!.p = s.p; b.tell(0, ['l', s.id], 2100); expect(b.at(0)!.guns).toEqual(['sniper', 'rifle']); b.at(0)!.p = m.p; b.tell(0, ['l', m.id], 2200); expect(b.at(0)!.guns).toEqual(['smg', 'rifle']); expect(of('loot').at(-1)![1].k).toBe('sniper');
    const n = b.loot.size; b.tick(60_000); expect(b.loot.size).toBe(n + 3);
  });
  it('ends when the time is up, and when the others leave', () => { const a = game(3); a.b.at(2)!.score = 50; a.b.tick(1000 + MATCH_MS.solo); expect(a.b.over![0].slot).toBe(2); const c = game(3); c.b.leave(0, 2000); expect(c.b.over).toBeNull(); c.b.leave(1, 2000); expect(c.b.over![0].slot).toBe(2); });
  it('shrugs off nonsense', () => { const { b } = game(); for (const m of [['p', NaN, 0, 0, 0, 0, 0, 0], ['h', 'nuke', 1, 1, 1], ['h', 'rifle', 1, true, 99], ['g', 'mine', 1, [0, 0, 0], [0, 0, 0]], ['b', 77, [0, 0, 0]], ['l', 9999], ['r', 1, 1], ['f', 'rifle', 'x', 'y'], ['zzz'], ['m', [0, 0, 0]], ['c', null, 1]] as any[]) b.tell(0, m, 2000); expect(b.at(1)!.hp).toBe(HP); expect(b.at(0)!.p.every(Number.isFinite)).toBe(true); });
  it('packs positions small and exact', () => { const { b } = game(20); b.all.forEach((f, i) => { f.yaw = i - 9; f.pitch = i / 20 - 0.4; f.fl = i; f.cur = i % 2; }); const x = packAll(b.all, 123456), u = unpackAll(x); expect(x.byteLength).toBe(266); expect(u.at).toBe(123456); u.list.forEach((q, i) => { const f = b.all[i]; expect(q.slot).toBe(f.slot); expect(Math.hypot(q.p[0] - f.p[0], q.p[1] - f.p[1], q.p[2] - f.p[2])).toBeLessThan(0.02); expect(Math.cos(q.yaw - f.yaw)).toBeGreaterThan(0.9999); expect(q.cur).toBe(f.cur); expect(q.fl).toBe(f.fl); }); });
});
import { Nav } from '../src/jhor/bots';
import { Mover, Physics, STEP, loadPhysics, type Wish } from '../src/jhor/physics';
import { MOVE } from '../shared/jhor/data';
describe('ways through the arenas', () => { for (const id of Object.keys(MAPS) as MapId[]) it(id, () => {
  const t0 = performance.now(), n = new Nav(arena(id)), ms = performance.now() - t0, a = arena(id), from = n.near(a.spawns[0]); console.log(id, 'places', n.p.length, 'ms', Math.round(ms));
  const lost = [...a.spawns, ...a.loot].filter(p => !n.path(from, n.near(p)) && n.near(p) !== from); expect(lost).toEqual([]);
}, 20_000); });
const still: Wish = { x: 0, z: 0, jump: false, crouch: false, sprint: false, aim: false, speed: 1 };
describe('movement', () => {
  const run = (m: Mover, s: number, w: Partial<Wish>) => { for (let i = 0; i < s * 60; i++) m.step(STEP, { ...still, ...w }); };
  it('walks, sprints, jumps, flies on fuel and lands', async () => {
    await loadPhysics(); const ph = new Physics(arena('outpost')), m = new Mover(ph, [0, 0.3, 18]); run(m, 1, {}); expect(m.ground).toBe(true); expect(Math.abs(m.p[1] - 0.09)).toBeLessThan(0.06);
    const x = m.p[0]; run(m, 1, { x: 1, sprint: true }); expect(m.p[0] - x).toBeGreaterThan(6.4); expect(m.p[0] - x).toBeLessThan(7.8); run(m, 0.5, {}); expect(Math.hypot(m.v[0], m.v[2])).toBeLessThan(0.1);
    let top = 0; for (let i = 0; i < 70; i++) { m.step(STEP, { ...still, jump: i < 4 }); top = Math.max(top, m.p[1]); } expect(top).toBeGreaterThan(1); expect(top).toBeLessThan(1.6); expect(m.ground).toBe(true);
    top = 0; for (let i = 0; i < 60 * 6; i++) { m.step(STEP, { ...still, jump: true }); top = Math.max(top, m.p[1]); } expect(top).toBeGreaterThan(14); expect(top).toBeLessThan(27); expect(m.fuel).toBeLessThan(0.4); run(m, 4, {}); expect(m.ground).toBe(true); expect(m.fuel).toBeGreaterThan(0.9); ph.free();
  });
  it('is stopped by walls and roofs, never falls through, climbs ramps', async () => {
    await loadPhysics(); const ph = new Physics(arena('outpost')), m = new Mover(ph, [0, 0.1, 11]); run(m, 3, { z: -1, sprint: true }); expect(m.p[2]).toBeGreaterThan(7.5); // the front wall of the building
    const r = new Mover(ph, [1.1, 0.1, 6.2]); run(r, 2.6, { z: -1 }); expect(r.p[1]).toBeGreaterThan(4.1); run(r, 1, { jump: true }); expect(r.p[1]).toBeLessThan(20);
    const u = new Mover(ph, [-6, 0.1, 3]); run(u, 3, { jump: true }); expect(u.p[1] + MOVE.tall).toBeLessThan(4.05); // the ceiling
    for (const s of arena('outpost').spawns) { const q = new Mover(ph, s); for (let i = 0; i < 40; i++) { const a = i * 2.4; run(q, 0.4, { x: Math.sin(a), z: Math.cos(a), jump: i % 3 === 0, sprint: true, crouch: i % 7 === 0 }); expect(q.p[1]).toBeGreaterThan(-0.2); expect(q.p.every(Number.isFinite)).toBe(true); } q.free(); } ph.free();
  }, 60_000);
  it('bombs bounce and come to rest', async () => { await loadPhysics(); const ph = new Physics(arena('outpost')), b = ph.thing([0, 1.6, 30], [0, 5, -11], 0.11, 0.45); let hops = 0, last = 0; for (let i = 0; i < 240; i++) { ph.world.step(); const v = b.linvel().y; if (last < -1 && v > 0.4) hops++; last = v; } expect(hops).toBeGreaterThanOrEqual(2); expect(b.translation().y).toBeGreaterThan(0.05); expect(b.translation().y).toBeLessThan(0.4); ph.free(); });
});
