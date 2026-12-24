// One match on this phone: the camera, your own fighter, everybody else, bullets, bombs, loot, and what the screen shows.
import * as THREE from 'three';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { F, FUSE, GUNS, HP, HZ, MATCH_MS, MOVE, ROCKET_SPEED, SMOKE_S, THROW_SPEED, TINTS, damageAt, dist, type GunId, type Loot, type LootKind, type Throw, type V3 } from '../../shared/jhor/data';
import { M, arena, type Arena } from '../../shared/jhor/maps';
import { wrap, type Kind, type Pose, type Row, type Setup, type St, type Start, type Told, type Way, type Who } from '../../shared/jhor/battle';
import { num } from '../i18n';
import { Loop, play } from '../sound';
import { buzz } from '../native';
import { Body, lootShape, skin, THINGS } from './body';
import { Bots, Nav } from './bots';
import { Fx } from './fx';
import { Input } from './input';
import { Local, Online, type Link } from './link';
import { Mover, Physics, STEP, loadPhysics, meets } from './physics';
import { buildWorld, type World } from './scene';

export interface Hud {
  hp: number; full: number; gun: GunId | null; other: GunId | null; mag: number; spare: number; reload: number; frag: number; smoke: number; mine: number; tokens: number; alive: number; total: number; ends: number; began: number; practice: boolean; level: number;
  st: St; back: number; safe: boolean; crouch: boolean; aim: boolean; scope: boolean; take: LootKind | null; watch: string | null; kills: number; score: number; line: boolean; mates: { slot: number; name: string; uid: string | null; st: St; hp: number; tint: number }[];
  feed: { k: number; by: string; whom: string; way: Way; head: boolean; mine: boolean }[]; chat: { k: number; name: string; text: string; team: boolean; tint: number }[]; note: { k: number; text: 'back' | 'revived' | 'out' | 'level' | 'kill' | 'tokens' | 'empty'; n?: number; name?: string } | null; end: { rows: Row[]; winners: number } | null; loading: number; fps: number; talkers: string[];
}
export interface Options { sens: number; fine: 'auto' | 'low' | 'high'; assist: boolean }
interface Unit { who: Who; body: Body; shade: THREE.Mesh; p: V3; v: V3; yaw: number; pitch: number; fl: number; gun: GunId | null; guns: (GunId | null)[]; hp: number; full: number; st: St; back: number; safe: number; robot: boolean; here: boolean; kills: number; dmg: number; score: number; buf: { t: number; q: Pose }[]; stride: number; reload: number; heard: number; seen: number; look: number; corpse: RigidBody | null; emoji: { e: string; at: number } | null; low: boolean; jetT: number }
interface Flying { slot: number; k: Kind; id: number; mesh: THREE.Mesh; at: number; body: RigidBody | null; p: THREE.Vector3; v: THREE.Vector3; mine: boolean; vy: number }
const UPV = new THREE.Vector3(0, 1, 0), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), mixA = (a: number, b: number, k: number) => a + wrap(b - a) * k, RAD = Math.PI / 180;

export class Game {
  hud: Hud = { hp: HP, full: HP, gun: 'pistol', other: null, mag: 14, spare: 70, reload: 0, frag: 1, smoke: 0, mine: 0, tokens: 0, alive: 1, total: 1, ends: 0, began: 0, practice: false, level: 1, st: 'live', back: 0, safe: true, crouch: false, aim: false, scope: false, take: null, watch: null, kills: 0, score: 0, line: true, mates: [], feed: [], chat: [], note: null, end: null, loading: 0, fps: 60, talkers: [] };
  input: Input; onHud: () => void = () => {}; me = 0; ready = false;
  private link!: Link; private map!: Arena; private world!: World; private ph!: Physics; private fx!: Fx; private bots: Bots | null = null; private nav: Nav | null = null; private mover!: Mover; private gl!: THREE.WebGLRenderer; private cam = new THREE.PerspectiveCamera(62, 2, 0.08, 260); private units = new Map<number, Unit>(); private ctx: CanvasRenderingContext2D; private mini: CanvasRenderingContext2D | null = null; private plan: HTMLCanvasElement | null = null;
  private raf = 0; private last = 0; private acc = 0; private stop = false; private yaw = 0; private pitch = 0; private kickP = 0; private kickY = 0; private shake = 0; private zoom = 1; private stick = 3.1; private camP = new THREE.Vector3(); private crouch = false; private bloom = 0; private cool = 0; private reloadAt = 0; private reloadTo = 0; private ammo: { mag: number; spare: number }[] = [{ mag: 14, spare: 70 }, { mag: 0, spare: 0 }]; private cur = 0; private nextId = 1; private fly: Flying[] = []; private mines = new Map<number, { slot: number; mesh: THREE.Mesh }>(); private loot = new Map<number, Loot>(); private lootMesh = new Map<LootKind, THREE.InstancedMesh>(); private discs!: THREE.InstancedMesh; private asked = new Map<number, number>();
  private nums: { p: THREE.Vector3; n: number; head: boolean; at: number; dx: number }[] = []; private marks = { hit: 0, head: 0, kill: 0 }; private hurts: { a: number; at: number }[] = []; private hudAt = 0; private dirty = true; private n = 0; private loops: { jet: Loop; far: Loop; air: Loop } | null = null; private times: number[] = []; private ratio = 1; private maxRatio = 1; private follow = -1; private deadAt = 0; private arc: THREE.Points; private holding: Throw | null = null; private tmp = new THREE.Object3D(); private w = 1; private h = 1; private camYaw = 0; private camPitch = 0; private prev: V3 = [0, 0, 0]; private smoothY = 0; private lastLevel = 1; private gone = false;

  constructor(private canvas: HTMLCanvasElement, over: HTMLCanvasElement, root: HTMLElement, public opts: Options, private say: { empty(): void; end(): void; lost(): void }) {
    this.ctx = over.getContext('2d')!; this.input = new Input(root); this.input.sens = opts.sens;
    this.arc = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(28 * 3), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 7, sizeAttenuation: false, transparent: true, opacity: 0.85, depthTest: false })); this.arc.visible = false; this.arc.frustumCulled = false; this.arc.renderOrder = 5;
  }
  setMini(c: HTMLCanvasElement | null) { this.mini = c?.getContext('2d') ?? null; }
  async open(how: { practice: Setup } | { url: string }) {
    await loadPhysics(); if (this.gone) return; this.set({ loading: 0.25 });
    const hooks = { start: (s: Start, slot: number) => void this.begin(s, slot), told: (m: Told) => this.told(m), poses: (at: number, l: Pose[]) => this.poses(at, l), line: (ok: boolean) => this.set({ line: ok }), gone: () => { if (!this.hud.end) this.say.lost(); } };
    if ('practice' in how) { this.hud.practice = true; this.link = new Local(how.practice, hooks); } else this.link = new Online(how.url, hooks);
  }
  private set(p: Partial<Hud>) { Object.assign(this.hud, p); this.dirty = true; }
  private queue: Told[] = []; private starting = false;

  // ---------- Start ----------
  private async begin(s: Start, slot: number) {
    if (this.ready) return this.again(s); if (this.starting) return; this.starting = true; this.me = slot;
    const strong = this.opts.fine === 'high' || (this.opts.fine === 'auto' && (navigator.hardwareConcurrency ?? 4) >= 8 && ((navigator as any).deviceMemory ?? 8) >= 6), low = this.opts.fine === 'low', dpr = window.devicePixelRatio || 1;
    const pause = () => new Promise(r => setTimeout(r, 0)); await pause(); if (this.gone) return;
    this.map = arena(s.map); this.world = buildWorld(this.map, strong); this.set({ loading: 0.55 }); await pause(); if (this.gone) return; this.ph = new Physics(this.map); this.set({ loading: 0.7 }); await pause(); if (this.gone) return;
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: strong && dpr < 2.5, powerPreference: 'high-performance', stencil: false })); this.maxRatio = low ? 0.75 : Math.min(dpr, strong ? 1.9 : 1.4); this.ratio = Math.min(this.maxRatio, low ? 0.75 : 1.4);
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = this.map.sky.inside ? 1.2 : 1.05; const sc = this.world.scene; sc.add(this.arc); this.fx = new Fx(sc, this.world.noise, !low); this.size();
    this.discs = new THREE.InstancedMesh(new THREE.RingGeometry(0.34, 0.5, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }), 140); this.discs.count = 0; this.discs.frustumCulled = false; sc.add(this.discs);
    s.players.forEach(p => this.unit(p)); this.fill(s); const u = this.units.get(slot)!; this.mover = new Mover(this.ph, u.p); this.yaw = Math.atan2(-u.p[0], -u.p[2]); this.input.yaw = this.yaw; this.input.pitch = 0; this.camP.set(u.p[0], u.p[1] + 2, u.p[2]); this.smoothY = u.p[1];
    if (this.link.battle) { this.set({ loading: 0.82 }); await pause(); this.nav = new Nav(this.map); if (this.gone) return; const b = this.link.battle; this.bots = new Bots(this.ph, this.nav, b, { seen: (a, c, l) => this.seen(a, c, l), shot: (sl, g, o, d) => this.shotBy(sl, g, o, d, b.at(sl)?.p ?? null), toss: (sl, k, o, v) => { const id = this.nextId++; b.tell(sl, ['g', k, id, o, v], this.link.now()); } }, this.link.now()); }
    await pause(); if (this.gone) return; gl.compile(sc, this.cam); this.loops = { jet: new Loop('jet'), far: new Loop('jet'), air: new Loop(s.map === 'bunker' ? 'hum' : s.map === 'ruins' ? 'jungle' : 'wind') }; this.loops.air.set(s.map === 'ruins' ? 0.5 : 0.35);
    this.ready = true; this.queue.splice(0).forEach(m => this.told(m)); this.set({ loading: 1 }); play('go', 0.8); this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  /** The line was down for a moment: take over how things stand now. */
  private again(s: Start) { for (const id of this.mines.keys()) this.unmine(id); this.loot.clear(); this.fill(s); }
  private fill(s: Start) {
    for (const f of s.fighters) { const u = this.units.get(f.slot); if (!u) continue; Object.assign(u, { hp: f.hp, full: f.full, st: f.st, back: f.back, safe: f.safe, kills: f.kills, dmg: f.dmg, score: f.score, guns: f.guns, here: f.here, robot: f.robot }); if (!this.ready || f.slot !== this.me) u.p = [...f.p]; u.body.root.visible = f.st === 'live'; }
    const m = s.fighters.find(f => f.slot === this.me); if (m) this.set({ tokens: Math.round(m.tokens), frag: m.frag, smoke: m.smoke, mine: m.mine, kills: m.kills, score: m.score, hp: m.hp, st: m.st, back: m.back }); this.set({ ends: s.ends, began: Number.isFinite(s.ends) ? s.ends - MATCH_MS[s.mode] : s.now, total: s.players.length });
    for (const l of s.loot) this.loot.set(l.id, l); this.drawLoot(); s.mines.forEach(x => this.mineAt(x.id, x.slot, x.p)); this.count();
  }
  private unit(who: Who, robot = false, hp = HP): Unit {
    const body = new Body(TINTS[who.tint % TINTS.length], robot), shade = new THREE.Mesh(SHADE.g, SHADE.m()); shade.renderOrder = 1; this.world.scene.add(body.root, shade);
    const u: Unit = { who, body, shade, p: [0, -50, 0], v: [0, 0, 0], yaw: 0, pitch: 0, fl: 0, gun: 'pistol', guns: ['pistol', null], hp, full: hp, st: 'live', back: 0, safe: 0, robot, here: true, kills: 0, dmg: 0, score: 0, buf: [], stride: 0, reload: 0, heard: 0, seen: 0, look: 0, corpse: null, emoji: null, low: false, jetT: 0 }; this.units.set(who.slot, u); return u;
  }
  private get my() { return this.units.get(this.me)!; }
  private name(slot: number) { return this.units.get(slot)?.who.name ?? ''; }
  private count() { const live = [...this.units.values()].filter(u => u.st !== 'out' && u.here), my = this.my; this.set({ alive: this.hud.practice ? live.filter(u => u.who.slot !== this.me).length : live.length, mates: my ? [...this.units.values()].filter(u => u !== my && u.who.team === my.who.team).map(u => ({ slot: u.who.slot, name: u.who.name, uid: u.who.uid, st: u.here ? u.st : 'out', hp: u.hp / u.full, tint: u.who.tint })) : [] }); }

  // ---------- What the referee says ----------
  private poses(at: number, list: Pose[]) { if (!this.ready) return; for (const q of list) { const u = this.units.get(q.slot); if (!u) continue; u.hp = q.hp; if (q.slot === this.me) { if (this.hud.hp !== q.hp) this.set({ hp: q.hp }); continue; } u.buf.push({ t: at, q }); if (u.buf.length > 12) u.buf.shift(); } }
  private told(m: Told) {
    if (!this.ready) { this.queue.push(m); return; } const now = this.link.now(), P = (v: V3) => new THREE.Vector3(...v);
    switch (m[0]) {
      case 'f': { const [, slot, g, o, d] = m; if (slot === this.me) return; if (!this.bots) this.shotBy(slot, g, P(o), P(d), null); return; }
      case 'g': { const [, slot, k, id, o, v] = m; if (slot === this.me) return; this.launch(slot, k, id, P(o), P(v), !!this.bots); return; }
      case 'b': return this.burst(m[1], m[2], m[3], P(m[4]));
      case 'hit': {
        const [, by, whom, dmg, head, way, push] = m, v = this.units.get(whom); if (!v) return; if (dmg) { v.hp = Math.max(0, v.hp - dmg); v.body.hurt(); }
        if (whom === this.me) { if (push) this.mover.push(push); if (dmg) { this.set({ hp: v.hp }); play('hurt', 0.75, 0, 0.95 + Math.random() * 0.1); buzz(dmg > 40 ? 45 : 18); this.shake = Math.min(1, this.shake + dmg / 90); const a = this.units.get(by); if (a && by !== this.me) this.hurts = [...this.hurts.slice(-5), { a: Math.atan2(a.p[0] - v.p[0], a.p[2] - v.p[2]), at: now }]; } }
        else { if (push && this.bots) this.bots.push(whom, push); if (dmg) this.fx.struck(P([v.p[0], v.p[1] + (head ? 1.6 : 1.1), v.p[2]]), v.robot); }
        if (by === this.me && whom !== this.me && dmg) { this.marks.hit = now; if (head) this.marks.head = now; play(head ? 'head' : 'hit', head ? 0.7 : 0.55); const last = this.nums.at(-1); if (last && now - last.at < 90 && last.p.distanceTo(P([v.p[0], v.p[1] + 1.9, v.p[2]])) < 1.5) { last.n += dmg; last.head ||= head; } else this.nums = [...this.nums.slice(-14), { p: P([v.p[0], v.p[1] + 1.9, v.p[2]]), n: dmg, head, at: now, dx: (Math.random() - 0.5) * 34 }]; if (way !== 'rocket') buzz(6); }
        return;
      }
      case 'kill': {
        const [, by, whom, way, head] = m; this.set({ feed: [...this.hud.feed.slice(-3), { k: ++this.n, by: by < 0 || by === whom ? '' : this.name(by), whom: this.name(whom), way, head, mine: by === this.me || whom === this.me }] }); const key = this.n; setTimeout(() => this.set({ feed: this.hud.feed.filter(f => f.k !== key) }), 5000);
        if (by === this.me && whom !== this.me) { this.marks.kill = now; play('kill', 0.8); this.note('kill', { name: this.name(whom) }); } return;
      }
      case 'st': {
        const [, slot, st, at, p, hp] = m, u = this.units.get(slot); if (!u) return; const was = u.st; u.st = st; if (st === 'live') u.safe = at; else u.back = at; const mine = slot === this.me;
        if (st !== 'live' && was === 'live') this.falls(u); if (st === 'live') { u.hp = hp; if (p) { u.p = [...p]; u.buf = []; } this.rises(u); if (was !== 'live' || !mine) this.fx.rise(P(u.p), u.body.tint); if (mine) { this.mover.put(u.p); this.smoothY = u.p[1]; this.input.yaw = this.yaw = Math.atan2(-u.p[0], -u.p[2]); this.input.pitch = 0; this.crouch = false; this.follow = -1; this.set({ hp, back: 0, watch: null }); play('revive', 0.8); if (was === 'out') this.note('revived'); } else if (was !== 'live') this.at3('revive', u.p, 0.45); }
        if (mine) { this.set({ st, back: at }); if (st !== 'live') { this.deadAt = now; this.input.down.clear(); this.holding = null; play('dead', 0.8); this.note(st === 'wait' ? 'back' : 'out'); } }
        if (st === 'out' && this.hud.practice && !mine) { this.bots?.lost(slot); this.link.battle?.remove(slot); setTimeout(() => this.forget(slot), 5000); } this.count(); return;
      }
      case 'loot': this.loot.set(m[1].id, m[1]); return this.drawLoot();
      case 'took': { const l = this.loot.get(m[1]); this.loot.delete(m[1]); this.asked.delete(m[1]); if (l && m[2] !== this.me) this.at3('ammo', l.p, 0.35); return this.drawLoot(); }
      case 'mine': return this.mineAt(m[1].id, m[1].slot, m[1].p);
      case 'tok': if (m[2] >= 100 && m[2] < 150) play('token', 0.8); return this.set({ tokens: m[1] });
      case 'give': {
        const [, k, n] = m; if (k in GUNS) { const g = k as GunId; this.my.guns = [...this.my.guns]; this.my.guns[n] = g; this.ammo[n] = { mag: GUNS[g].mag, spare: GUNS[g].spare }; this.cur = n; this.reloadTo = 0; this.cool = now + 260; play('loot', 0.7); play('swap', 0.6); }
        else if (k === 'ammo') { this.my.guns.forEach((g, i) => { if (g) this.ammo[i].spare = Math.min(GUNS[g].spare * 2, this.ammo[i].spare + Math.ceil(GUNS[g].spare * 0.5)); }); play('ammo', 0.7); } else { this.set({ [k]: n } as Partial<Hud>); play('loot', 0.55, 0, 1.12); } return;
      }
      case 'pack': this.my.guns = m[1]; this.ammo = m[1].map(g => (g ? { mag: GUNS[g].mag, spare: GUNS[g].spare } : { mag: 0, spare: 0 })); this.cur = 0; this.reloadTo = 0; return this.set({ frag: m[2], smoke: m[3], mine: m[4] });
      case 'e': { const u = this.units.get(m[1]); if (u) { u.emoji = { e: m[2], at: now }; play('beep', 0.25, 0, 1.3); } return; }
      case 'c': { const u = this.units.get(m[1]); if (!u) return; const k = ++this.n; this.set({ chat: [...this.hud.chat.slice(-5), { k, name: u.who.name, text: m[2], team: m[3], tint: u.who.tint }] }); setTimeout(() => this.set({ chat: this.hud.chat.filter(c => c.k !== k) }), 9000); return; }
      case 'score': { const u = this.units.get(m[1]); if (u) { u.kills = m[2]; u.dmg = m[3]; u.score = m[4]; if (m[1] === this.me) this.set({ kills: m[2], score: m[4] }); } return; }
      case 'gone': { const u = this.units.get(m[1]); if (u) { u.here = m[2]; if (!m[2]) { if (u.st === 'live') this.falls(u); u.st = 'out'; } this.count(); } return; }
      case 'join': { const u = this.unit(m[1], m[3], m[2]); u.guns = this.link.battle?.at(m[1].slot)?.guns ?? u.guns; return this.count(); }
      case 'end': { const win = m[1].some(r => r.slot === this.me && r.win); this.set({ end: { rows: m[1], winners: m[2] } }); this.input.calm(); if (document.pointerLockElement) document.exitPointerLock(); play(win && !this.hud.practice ? 'revive' : 'go', 0.7); this.say.end(); this.flush(true); }
    }
  }
  private note(text: NonNullable<Hud['note']>['text'], x: { n?: number; name?: string } = {}) { const k = ++this.n; this.set({ note: { k, text, ...x } }); setTimeout(() => this.hud.note?.k === k && this.set({ note: null }), text === 'kill' ? 1500 : 2800); }
  private falls(u: Unit) { u.body.root.visible = true; u.body.fall(); u.shade.visible = false; if (u.corpse) this.ph.drop(u.corpse); u.corpse = this.ph.fallen(u.p, [u.v[0] * 0.8, Math.max(2, u.v[1]), u.v[2] * 0.8]); if (u.who.slot !== this.me) this.at3('dead', u.p, 0.5); }
  private rises(u: Unit) { if (u.corpse) { this.ph.drop(u.corpse); u.corpse = null; } u.body.stand(); u.body.root.quaternion.identity(); u.body.root.visible = true; u.shade.visible = true; }
  private forget(slot: number) { const u = this.units.get(slot); if (!u || u.st !== 'out') return; if (u.corpse) this.ph.drop(u.corpse); u.body.free(); u.shade.removeFromParent(); this.units.delete(slot); this.count(); }

  // ---------- Sound in space ----------
  private at3(n: string, p: V3 | THREE.Vector3, vol: number, rate = 1) { const [x, y, z] = Array.isArray(p) ? p : [p.x, p.y, p.z], dx = x - this.camP.x, dz = z - this.camP.z, d = Math.hypot(dx, y - this.camP.y, dz), v = vol / (1 + (d / 9) ** 1.5); play(n, v, clamp((-(dx * Math.cos(this.camYaw) - dz * Math.sin(this.camYaw)) / (d + 3)) * 0.9, -0.9, 0.9), rate, Math.min(0.3, d / 700)); }

  // ---------- Shots, bombs, mines ----------
  private shotBy(slot: number, g: GunId, o: THREE.Vector3, d: THREE.Vector3, from: V3 | null) {
    const u = this.units.get(slot); if (!u) return; if (!from) u.gun = g; u.heard = this.link.now(); const q = u.body.root.visible && u.st === 'live' ? u.body.muzzle(new THREE.Vector3()) : o; if (q.distanceTo(o) > 2.5) q.copy(o); u.body.shot(GUNS[g].kick);
    this.fx.muzzle(q, d, g === 'shotgun' || g === 'sniper' ? 1.5 : 1); this.at3(g, q, 1, 0.96 + Math.random() * 0.08); const n = GUNS[g].pellets;
    for (let i = 0; i < Math.min(n, 5); i++) { const e = i ? d.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.055)).normalize() : d, h = this.ph.cast(o, e, 150), end = o.clone().addScaledVector(e, h?.t ?? 150); this.fx.tracer(q, end, g === 'sniper' ? 1.8 : 1); if (h && i < 3) this.fx.impact(end, h.n); if (!i && slot !== this.me) { const c = this.camP, t = clamp(c.clone().sub(o).dot(e), 0, h?.t ?? 150), near = o.clone().addScaledVector(e, t).distanceTo(c); if (near < 1.6 && t > 3) this.at3('throw', o.clone().addScaledVector(e, t), 0.35, 2.1); } }
  }
  private launch(slot: number, k: Kind, id: number, o: THREE.Vector3, v: THREE.Vector3, mine: boolean) {
    const mesh = new THREE.Mesh(k === 'rocket' ? THINGS.shell() : THINGS[k as Throw](), SKIN()); mesh.position.copy(o); this.world.scene.add(mesh); const body = k === 'rocket' ? null : this.ph.thing([o.x, o.y, o.z], [v.x, v.y, v.z], 0.11, 0.42);
    this.fly.push({ slot, k, id, mesh, at: this.link.now(), body, p: o.clone(), v: v.clone(), mine, vy: 0 }); this.at3(k === 'rocket' ? 'rocket' : 'throw', o, k === 'rocket' ? 1 : 0.6);
  }
  private burst(slot: number, k: Kind, id: number, p: THREE.Vector3) {
    const i = this.fly.findIndex(f => f.slot === slot && f.id === id && f.k === k); if (i >= 0) this.land(i); if (k === 'mine') this.unmine(id);
    if (k === 'smoke') { this.fx.veil(p, SMOKE_S); this.at3('smoke', p, 0.9); return; }
    this.fx.boom(p, k === 'rocket' ? 2.3 : 2.8); const d = p.distanceTo(this.camP); this.at3(d > 34 ? 'boomfar' : 'boom', p, 1.7, 0.94 + Math.random() * 0.12); this.shake = Math.min(1.4, this.shake + 1.5 / (1 + d / 7)); if (d < 14) buzz(35);
  }
  private land(i: number) { const f = this.fly[i]; if (f.body) this.ph.drop(f.body); f.mesh.removeFromParent(); this.fly.splice(i, 1); }
  private mineAt(id: number, slot: number, p: V3) { const mesh = new THREE.Mesh(THINGS.mine(), SKIN()); mesh.position.set(...p); const h = this.ph.cast([p[0], p[1] + 0.5, p[2]], [0, -1, 0], 1.2); if (h) mesh.quaternion.setFromUnitVectors(UPV, h.n); this.world.scene.add(mesh); this.mines.set(id, { slot, mesh }); this.at3('mine', p, 0.7); }
  private unmine(id: number) { this.mines.get(id)?.mesh.removeFromParent(); this.mines.delete(id); }
  private drawLoot() {
    const by = new Map<LootKind, Loot[]>(); for (const l of this.loot.values()) by.set(l.k, [...(by.get(l.k) ?? []), l]);
    for (const [k, m] of this.lootMesh) if (!by.has(k)) m.count = 0;
    for (const [k, l] of by) { let m = this.lootMesh.get(k); if (!m) { m = new THREE.InstancedMesh(lootShape(k), SKIN(), 60); m.frustumCulled = false; this.lootMesh.set(k, m); this.world.scene.add(m); } m.count = Math.min(60, l.length); m.userData.l = l; }
    let i = 0; const c = new THREE.Color(); for (const l of this.loot.values()) { if (i >= 140) break; this.tmp.position.set(l.p[0], l.p[1] + 0.04, l.p[2]); this.tmp.rotation.set(0, 0, 0); this.tmp.scale.setScalar(l.k in GUNS ? 1.25 : 0.9); this.tmp.updateMatrix(); this.discs.setMatrixAt(i, this.tmp.matrix); this.discs.setColorAt(i++, c.set(l.k === 'token' ? 0xffb21a : l.k === 'ammo' ? 0x58c46b : l.k === 'mine' || l.k === 'frag' ? 0xff5a46 : l.k === 'smoke' ? 0x7fb6ff : l.k === 'sniper' || l.k === 'rocket' ? 0xc76bff : 0x36c5ff)); } this.discs.count = i; this.discs.instanceMatrix.needsUpdate = true; if (this.discs.instanceColor) this.discs.instanceColor.needsUpdate = true; this.tmp.scale.setScalar(1);
  }
  /** Can somebody at a see somebody at b? Walls, smoke and bushes are in the way. */
  private seen(a: V3, b: V3, low: boolean) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A), d = D.length(); if (d < 0.5) return true; D.divideScalar(d); const h = this.ph.cast(A, D, d); if (h && h.t < d - 0.3) return false;
    const far = d > 5; for (let t = 1; t < d; t += 1.8) if (this.fx.inVeil(A.clone().addScaledVector(D, t))) return false;
    return !(far && this.map.deco.some(x => { if (x.k !== 'bush') return false; const c = new THREE.Vector3(x.p[0], x.p[1] + x.n * 0.5, x.p[2]), t = c.clone().sub(A).dot(D); return t > 0 && t < d + 1 && A.clone().addScaledVector(D, t).distanceTo(c) < x.n * (low ? 1 : 0.6); }));
  }

  // ---------- Every frame ----------
  private frame = (t: number) => {
    if (this.stop) return; this.raf = requestAnimationFrame(this.frame); const raw = t - this.last; this.last = t; const dt = clamp(raw / 1000, 0.001, 0.1); this.speed(raw);
    const now = this.link.now(), my = this.my; this.look(dt); if (!this.hud.end) { this.keys(now); this.link.frame(now); if (this.bots) { this.bots.think(now, dt); if (this.bots.level !== this.lastLevel) { this.lastLevel = this.bots.level; this.set({ level: this.bots.level }); this.note('level', { n: this.bots.level }); play('go', 0.5); } } }
    this.acc = Math.min(this.acc + dt, 0.12); while (this.acc >= STEP) { this.acc -= STEP; this.step(); }
    this.others(now, dt); this.own(now, dt, my); this.things(now, dt); this.fx.update(dt, this.gl.domElement.height * 0.83); this.world.wind.value += dt; this.camera(now, dt, my); this.gl.render(this.world.scene, this.cam); this.overlay(now); this.flush();
  };
  private speed(ms: number) {
    this.times.push(ms); if (this.times.length < 50) return; const a = [...this.times].sort((x, y) => x - y)[25]; this.times = []; this.hud.fps = Math.round(1000 / a); if (this.opts.fine === 'high') return;
    const r = a > 21 ? Math.max(0.55, this.ratio * (a > 32 ? 0.78 : 0.88)) : a < 17.2 && this.ratio < this.maxRatio ? Math.min(this.maxRatio, this.ratio * 1.08) : this.ratio; if (Math.abs(r - this.ratio) > 0.02) { this.ratio = r; this.size(); }
  }
  size() { const c = this.canvas, p = c.parentElement!; this.w = Math.max(1, p.clientWidth); this.h = Math.max(1, p.clientHeight); if (!this.gl) return; this.gl.setPixelRatio(this.ratio); this.gl.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); const o = this.ctx.canvas, d = Math.min(2, window.devicePixelRatio || 1); o.width = this.w * d; o.height = this.h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); }
  private get gun(): GunId | null { return this.my.guns[this.cur] ?? null; }
  /** Fingers are less exact than a mouse: near an enemy the view slows down and leans a little towards him. */
  private look(dt: number) {
    const I = this.input, live = this.hud.st === 'live'; I.slow = this.zoom > 3 ? 0.34 : this.hud.aim ? 0.66 : 1;
    if (live && this.opts.assist && I.touch && this.gun) {
      const o = this.camP, best = { a: 0.085, yaw: 0, pitch: 0 }; for (const u of this.units.values()) { if (u.who.team === this.my.who.team || u.st !== 'live' || !u.seen) continue; const dx = u.p[0] - o.x, dy = u.p[1] + (u.low ? 0.7 : 1.15) - o.y, dz = u.p[2] - o.z, d = Math.hypot(dx, dy, dz); if (d > 70) continue; const y = wrap(Math.atan2(dx, dz) - this.camYaw), p = Math.atan2(dy, Math.hypot(dx, dz)) - this.camPitch, a = Math.hypot(y, p); if (a < best.a) Object.assign(best, { a, yaw: y, pitch: p }); }
      if (best.a < 0.085) { I.slow *= 0.58; const k = (I.down.has('fire') ? 3.4 : 1.1) * dt * (1 - best.a / 0.1); I.yaw += best.yaw * k; I.pitch += best.pitch * k; }
    }
    this.yaw = I.yaw; this.pitch = I.pitch; this.kickP *= Math.exp(-dt * 7); this.kickY *= Math.exp(-dt * 7);
  }
  private keys(now: number) {
    const I = this.input, live = this.hud.st === 'live', hits = I.hits.splice(0), ups = I.ups.splice(0); if (!live) { if (this.hud.st === 'out') for (const k of hits) if (k === 'fire' || k === 'swap' || k === 'jump') this.next(1); this.arc.visible = false; return; }
    for (const k of hits) {
      if (k === 'crouch') this.crouch = !this.crouch; if (k === 'jump') this.crouch = false; if (k === 'reload') this.reload(now); if (k === 'swap' && this.my.guns[1 - this.cur]) { this.cur = 1 - this.cur; this.reloadTo = 0; this.cool = Math.max(this.cool, now + 300); this.hud.aim = false; play('swap', 0.6); this.dirty = true; }
      if (k === 'aim' && I.touch) { this.set({ aim: !this.hud.aim }); play('scope', 0.4); } if ((k === 'frag' || k === 'smoke') && this.hud[k] > 0) this.holding = k; if (k === 'mine' && this.hud.mine > 0 && this.mover.ground) { const p = this.mover.p, x = p[0] + Math.sin(this.yaw) * 0.9, z = p[2] + Math.cos(this.yaw) * 0.9, h = this.ph.cast([x, p[1] + 0.9, z], [0, -1, 0], 2); if (h) { this.link.send(['m', [x, p[1] + 0.9 - h.t, z]]); this.set({ mine: this.hud.mine - 1 }); } }
      if (k === 'take') { const l = this.close(); if (l) { this.asked.delete(l.id); this.ask(l, now); } }
    }
    if (!I.touch) this.hud.aim = I.down.has('aim'); if (this.holding && ups.includes(this.holding)) this.toss(this.holding);
    if (this.holding) this.preview(); else this.arc.visible = false;
    const g = this.gun, a = this.ammo[this.cur]; if (this.reloadTo && now >= this.reloadTo && g) { const n = Math.min(GUNS[g].mag - a.mag, a.spare); a.mag += n; a.spare -= n; this.reloadTo = 0; this.dirty = true; }
    if (!g) return; const press = hits.includes('fire'); if (!(I.down.has('fire') && GUNS[g].auto) && !press && !(I.down.has('fire') && I.touch && now - this.cool > 60)) return; if (now < this.cool || this.reloadTo) return;
    if (a.mag <= 0) { if (a.spare > 0) this.reload(now); else if (press) { play('dry', 0.7); this.note('empty'); } return; } this.fire(g, a, now);
  }
  private reload(now: number) { const g = this.gun, a = this.ammo[this.cur]; if (!g || this.reloadTo || a.spare <= 0 || a.mag >= GUNS[g].mag) return; this.reloadAt = now; this.reloadTo = now + GUNS[g].reload * 1000; play('reload', 0.65, 0, 1.1 / GUNS[g].reload + 0.28); this.dirty = true; }
  private aimRay(): { o: THREE.Vector3; d: THREE.Vector3; to: THREE.Vector3 } {
    // Where the middle of the screen points, then from the shoulder to there
    const d = this.cam.getWorldDirection(new THREE.Vector3()), p = this.mover.p, eye = new THREE.Vector3(p[0], p[1] + (this.mover.low ? MOVE.eyeLow : MOVE.eye) - 0.06, p[2]), skip = Math.max(0, eye.clone().sub(this.cam.position).dot(d)), o = this.cam.position.clone().addScaledVector(d, skip); let t = this.ph.cast(o, d, 220)?.t ?? 220;
    for (const u of this.units.values()) if (u.who.slot !== this.me && u.st === 'live') { const h = meets(o, d, u.p, u.low, u.robot ? 1.14 : 1); if (h && h.t < t) t = h.t; } const to = o.addScaledVector(d, Math.max(t, 1.5)); return { o: eye, d: to.clone().sub(eye).normalize(), to };
  }
  private fire(g: GunId, a: { mag: number; spare: number }, now: number) {
    const G = GUNS[g], { o, d } = this.aimRay(), my = this.my, sp = Math.hypot(this.mover.v[0], this.mover.v[2]) / MOVE.sprint, air = !this.mover.ground; a.mag--; this.cool = now + 60_000 / G.rpm; this.dirty = true; my.body.shot(G.kick); buzz(g === 'smg' ? 5 : 9);
    const deg = (this.hud.aim ? G.aim : G.spread * (0.65 + sp * 0.6)) * (g === 'smg' ? 1 : air ? 1.5 : 1) * (this.mover.low ? 0.75 : 1) + this.bloom * (g === 'rifle' ? 1.1 : 0.9), first = g === 'rifle' && this.bloom < 0.05 && this.hud.aim ? 0 : 1; this.bloom = Math.min(1.7, this.bloom + (G.auto ? 0.17 : 0.3));
    this.kickP += (G.kick * (this.hud.aim ? 0.75 : 1)) * RAD * 0.8; this.kickY += (Math.random() - 0.5) * G.kick * RAD * 0.7; this.input.pitch = Math.min(1.35, this.input.pitch + G.kick * RAD * 0.24); this.shake = Math.min(1, this.shake + G.kick * 0.035);
    const muzzle = my.body.muzzle(new THREE.Vector3()), spread = (x: number) => { const r = Math.sqrt(Math.random()) * x * RAD, q = Math.random() * 6.283, u = new THREE.Vector3().crossVectors(d, UPV).normalize(), w = new THREE.Vector3().crossVectors(u, d); return d.clone().addScaledVector(u, Math.cos(q) * Math.tan(r)).addScaledVector(w, Math.sin(q) * Math.tan(r)).normalize(); };
    this.fx.muzzle(muzzle, d, g === 'shotgun' || g === 'sniper' ? 1.6 : g === 'rocket' ? 2 : 1); if (g !== 'rocket') play(g, 0.62, 0, 0.97 + Math.random() * 0.06);
    if (g === 'rocket') { const e = spread(deg), id = this.nextId++, v = e.multiplyScalar(ROCKET_SPEED), q = o.clone().addScaledVector(d, 0.5); this.link.send(['g', 'rocket', id, [q.x, q.y, q.z], [v.x, v.y, v.z]]); this.launch(this.me, 'rocket', id, q, v, true); return; }
    const struck = new Map<number, { n: number; head: number }>(); let shown = d;
    for (let i = 0; i < G.pellets; i++) {
      const e = spread(deg * first); if (!i) shown = e; const wall = this.ph.cast(o, e, G.far * 1.2 + 20); let t = wall?.t ?? 160, hit: Unit | null = null, head = false; for (const u of this.units.values()) { if (u.who.slot === this.me || u.st !== 'live' || u.who.team === my.who.team) continue; const h = meets(o, e, u.p, u.low, u.robot ? 1.14 : 1); if (h && h.t < t) { t = h.t; hit = u; head = h.head; } }
      const end = o.clone().addScaledVector(e, t); if (i < 6) this.fx.tracer(muzzle, end, g === 'sniper' ? 1.8 : 1); if (hit) { const s = struck.get(hit.who.slot) ?? { n: 0, head: 0 }; s.n++; s.head += +head; struck.set(hit.who.slot, s); } else if (wall) this.fx.impact(end, wall.n);
    }
    this.pose(); this.link.send(['f', g, [muzzle.x, muzzle.y, muzzle.z], [shown.x, shown.y, shown.z].map(x => Math.round(x * 1000) / 1000) as V3]); my.heard = now; for (const [slot, s] of [...struck].sort((x, y) => y[1].n - x[1].n).slice(0, 2)) this.link.send(['h', g, slot, s.head * 2 > s.n, s.n]);
    if (a.mag === 0 && a.spare > 0) setTimeout(() => !this.stop && this.hud.st === 'live' && this.gun === g && this.reload(this.link.now()), 260);
  }
  private tossV() { const d = this.cam.getWorldDirection(new THREE.Vector3()), v = d.multiplyScalar(THROW_SPEED); v.y += 3.6; v.x += this.mover.v[0] * 0.5; v.z += this.mover.v[2] * 0.5; const p = this.mover.p; return { v, o: new THREE.Vector3(p[0] - Math.cos(this.yaw) * 0.25, p[1] + (this.mover.low ? 1 : 1.6), p[2] + Math.sin(this.yaw) * 0.25) }; }
  private toss(k: Throw) { this.holding = null; this.arc.visible = false; if (this.hud[k] < 1) return; const { v, o } = this.tossV(), id = this.nextId++; this.link.send(['g', k, id, [o.x, o.y, o.z], [v.x, v.y, v.z]]); this.set({ [k]: this.hud[k] - 1 } as Partial<Hud>); this.launch(this.me, k, id, o, v, true); }
  private preview() { const { v, o } = this.tossV(), a = this.arc.geometry.getAttribute('position') as THREE.BufferAttribute; let hit = false; for (let i = 0; i < 28; i++) { if (!hit) { const n = o.clone().addScaledVector(v, 0.055), h = this.ph.cast(o, v.clone().normalize(), n.distanceTo(o)); if (h) hit = true; else o.copy(n); v.y -= MOVE.gravity * 0.055; } a.setXYZ(i, o.x, o.y, o.z); } a.needsUpdate = true; this.arc.visible = true; }
  /** A gun lying close by that would replace one of yours. */
  private close(): Loot | null { const p = this.mover.p; let best: Loot | null = null, m = 2; for (const l of this.loot.values()) if (l.k in GUNS && !this.my.guns.includes(l.k as GunId)) { const d = dist(l.p, p); if (d < m) { m = d; best = l; } } return best; }
  private ask(l: Loot, now: number) { if (now - (this.asked.get(l.id) ?? 0) < 700) return; this.asked.set(l.id, now); this.pose(); this.link.send(['l', l.id]); }
  private pose() { const m = this.mover, p = m.p, r = (x: number) => Math.round(x * 100) / 100, my = this.my; my.p = p; this.link.send(['p', r(p[0]), r(p[1]), r(p[2]), Math.round(wrap(this.yaw) * 1000) / 1000, Math.round(this.pitch * 100) / 100, (m.low ? F.crouch : 0) | (m.jet ? F.jet : 0) | (m.ground ? 0 : F.air) | (this.hud.aim ? F.aim : 0) | (this.input.sprint ? F.sprint : 0) | (this.reloadTo ? F.reload : 0), this.cur]); }

  private step() {
    const live = this.hud.st === 'live' && !this.hud.end, I = this.input; this.prev = [...this.mover.p];
    if (live) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), g = this.gun; this.mover.step(STEP, { x: -I.mx * c + I.mz * s, z: I.mx * s + I.mz * c, jump: I.down.has('jump'), crouch: this.crouch, sprint: I.sprint && !this.hud.aim && !this.crouch, aim: this.hud.aim, speed: g ? GUNS[g].speed : 1.1 }); if (this.mover.p[1] < -8) this.link.send(['x']); }
    if (!this.hud.end) this.bots?.step(STEP); this.ph.world.step(); const now = this.link.now();
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i], age = now - f.at; if (f.k === 'rocket') {
        const d = f.v.clone().normalize(), L = f.v.length() * STEP, h = this.ph.cast(f.p, d, L + 0.1); let t = h?.t ?? Infinity; for (const u of this.units.values()) if (u.who.slot !== f.slot && u.st === 'live' && u.who.team !== this.units.get(f.slot)?.who.team) { const q = meets(f.p, d, u.p, u.low, 1.1); if (q && q.t < L + 0.3) t = Math.min(t, q.t); }
        if (t <= L + 0.3) { f.p.addScaledVector(d, Math.max(0, t - 0.12)); if (f.mine) this.blow(f); else if (age > 1200) this.land(i); else f.v.setScalar(0.0001); continue; } f.p.addScaledVector(d, L); f.v.y -= 1.2 * STEP; if (age > 5000 || Math.abs(f.p.x) > 80 || Math.abs(f.p.z) > 80) { if (f.mine) this.blow(f); else this.land(i); }
      } else { const y = f.body!.linvel().y; if (f.vy < -2 && y > f.vy + 2.2) this.at3('bounce', f.p, 0.6, 0.9 + Math.random() * 0.2); f.vy = y; const p = f.body!.translation(); f.p.set(p.x, p.y, p.z); if (f.mine && age > (f.k === 'smoke' ? 1500 : FUSE * 1000)) this.blow(f); else if (age > 6000) this.land(i); }
    }
  }
  private blow(f: Flying) { if (f.k === 'mine') return; f.mine = false; const m = ['b', f.id, [f.p.x, f.p.y, f.p.z] as V3] as ['b', number, V3]; if (this.link.battle) this.link.battle.tell(f.slot, m, this.link.now()); else this.link.send(m); }

  private others(now: number, dt: number) {
    const show = now - 1000 / HZ - 75;
    for (const u of this.units.values()) {
      if (u.who.slot === this.me) continue; const before: V3 = [...u.p];
      if (this.bots) { const f = this.link.battle!.at(u.who.slot); if (f && u.st === 'live') { u.p = [...f.p]; u.yaw = f.yaw; u.pitch = f.pitch; u.fl = f.fl; u.gun = f.guns[f.cur]; u.hp = f.hp; } }
      else if (u.buf.length) { const b = u.buf; while (b.length > 2 && b[1].t <= show) b.shift(); const [a, c] = b; if (c && a.t <= show) { const k = clamp((show - a.t) / Math.max(1, c.t - a.t), 0, 1.25), far = dist(a.q.p, c.q.p) > 5; u.p = far ? [...c.q.p] : [0, 1, 2].map(i => a.q.p[i] + (c.q.p[i] - a.q.p[i]) * k) as V3; u.yaw = mixA(a.q.yaw, c.q.yaw, Math.min(1, k)); u.pitch = a.q.pitch + (c.q.pitch - a.q.pitch) * Math.min(1, k); u.fl = (k > 0.5 ? c : a).q.fl; } else { u.p = [...a.q.p]; u.yaw = a.q.yaw; u.pitch = a.q.pitch; u.fl = a.q.fl; } }
      const i = 1 - Math.exp(-dt * 11); for (const k of [0, 1, 2] as const) { const v = (u.p[k] - before[k]) / dt; u.v[k] += ((Math.abs(v) > 40 ? 0 : v) - u.v[k]) * i; } this.dress(u, now, dt, u.gun);
      if (now > u.look) { u.look = now + 150 + Math.random() * 60; const e: V3 = [this.camP.x, this.camP.y, this.camP.z]; u.seen = u.st === 'live' && (u.who.team === this.my.who.team || this.seen(e, [u.p[0], u.p[1] + (u.low ? 0.9 : 1.5), u.p[2]], u.low)) ? now : 0; }
    }
  }
  /** Moves the body of a fighter, with steps, jet flames and shadow. */
  private dress(u: Unit, now: number, dt: number, gun: GunId | null) {
    if (u.corpse) { const p = u.corpse.translation(), r = u.corpse.rotation(); u.body.root.position.set(p.x, p.y, p.z); u.body.root.quaternion.set(r.x, r.y, r.z, r.w); u.body.update(dt, { vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, crouch: false, jet: false, air: true, aim: false, reload: 0, gun: null }); return; }
    if (u.st !== 'live') { u.body.root.visible = u.shade.visible = false; return; }
    u.low = !!(u.fl & F.crouch); const air = !!(u.fl & F.air), jet = !!(u.fl & F.jet), sp = Math.hypot(u.v[0], u.v[2]); u.reload = u.fl & F.reload ? Math.min(0.99, u.reload + dt / 1.8) : 0; u.body.root.position.set(...u.p); u.body.mat.userData.ghost.value = u.safe > now ? 0.6 + Math.sin(now / 90) * 0.4 : 0;
    u.body.update(dt, { vx: u.v[0], vz: u.v[2], vy: u.v[1], yaw: u.yaw, pitch: u.pitch, crouch: u.low, jet, air, aim: !!(u.fl & F.aim), reload: u.reload, gun });
    const h = this.ph.cast([u.p[0], u.p[1] + 0.4, u.p[2]], [0, -1, 0], 14); u.shade.visible = !!h; if (h) { const d = h.t - 0.4; u.shade.position.set(u.p[0], u.p[1] - d + 0.025, u.p[2]); u.shade.quaternion.setFromUnitVectors(UPV, h.n); u.shade.scale.setScalar(1 + d * 0.13); (u.shade.material as THREE.MeshBasicMaterial).opacity = 0.5 / (1 + d * 0.55); }
    if (jet) { u.jetT += dt; if (u.jetT > 0.022) { u.jetT = 0; const v = new THREE.Vector3(...u.v), p = new THREE.Vector3(); for (const s of [-1, 1]) this.fx.jet(u.body.nozzle(s, p), v); } }
    if (!air && sp > 1.4) { u.stride += sp * dt; if (u.stride > (u.robot ? 1.9 : sp > 6 ? 2.35 : 1.75)) { u.stride = 0; const own = u.who.slot === this.me; this.at3(u.robot ? 'robot' : `step${1 + Math.floor(Math.random() * 4)}`, u.p, (own ? 0.35 : 0.8) * (u.low ? 0.25 : 1), 0.94 + Math.random() * 0.12); } }
  }
  private own(now: number, dt: number, u: Unit) {
    const m = this.mover, k = this.acc / STEP; if (u.st === 'live') { const p: V3 = [0, 1, 2].map(i => this.prev[i] + (m.p[i] - this.prev[i]) * k) as V3; if (Math.abs(p[1] - this.smoothY) > 1.5 || !m.ground) this.smoothY = p[1]; else this.smoothY += (p[1] - this.smoothY) * (1 - Math.exp(-dt * 20)); u.p = [p[0], this.smoothY, p[2]]; u.v = [...m.v]; } else u.p = m.p;
    u.yaw = this.yaw; u.pitch = this.pitch + this.kickP * 0.5; u.fl = (m.low ? F.crouch : 0) | (m.jet ? F.jet : 0) | (m.ground ? 0 : F.air) | (this.hud.aim ? F.aim : 0) | (this.reloadTo ? F.reload : 0); this.dress(u, now, dt, this.gun); u.p = m.p; if (u.st === 'live') u.body.root.visible = this.zoom < 3 && this.stick > 0.7; this.bloom = Math.max(0, this.bloom - dt * 2.6);
    if (m.landed) { this.shake = Math.min(1, this.shake + m.landed / 60); play('land', Math.min(0.8, m.landed / 16)); if (m.landed > 9) this.fx.puff(new THREE.Vector3(...m.p)); m.landed = 0; }
    this.loops?.jet.set(u.st === 'live' && m.jet ? 0.5 : 0, 0, 0.95 + m.v[1] * 0.02); let near: Unit | null = null, nd = 32; for (const o of this.units.values()) if (o !== u && o.st === 'live' && o.fl & F.jet) { const d = dist(o.p, u.p); if (d < nd) { nd = d; near = o; } } this.loops?.far.set(near ? 0.5 / (1 + (nd / 8) ** 1.6) : 0, 0, 1.08);
    if (u.st !== 'live' || this.hud.end) return; this.pose(); let take: LootKind | null = null; const c = this.close();
    for (const l of this.loot.values()) { if (dist(l.p, m.p) > 1.7) continue; const g = l.k in GUNS; if (!g ? !(l.k !== 'ammo' && l.k !== 'token' && this.hud[l.k as 'frag'] >= 4) : u.guns.includes(l.k as GunId) || u.guns.includes(null)) this.ask(l, now); } if (c && !u.guns.includes(null)) take = c.k; if (take !== this.hud.take) this.set({ take });
  }
  private things(now: number, dt: number) {
    for (const f of this.fly) { f.mesh.position.copy(f.p); if (f.body) { const r = f.body.rotation(); f.mesh.quaternion.set(r.x, r.y, r.z, r.w); if (f.k === 'smoke' && now - f.at > 900) this.fx.trail(f.p); } else if (f.v.lengthSq() > 1) { f.mesh.lookAt(f.p.clone().add(f.v)); this.fx.trail(f.p.clone().addScaledVector(f.v.clone().normalize(), -0.3)); } }
    const t = now / 1000, o = this.tmp; for (const [k, m] of this.lootMesh) { if (!m.count) continue; const l = m.userData.l as Loot[], g = k in GUNS; for (let i = 0; i < m.count; i++) { o.position.set(l[i].p[0], l[i].p[1] + (g ? 0.62 : 0.3) + Math.sin(t * 2 + l[i].id) * 0.06, l[i].p[2]); o.rotation.set(g ? -0.25 : 0, t * 1.3 + l[i].id, 0); o.scale.setScalar(g ? 1.05 : 1.15); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; } o.scale.setScalar(1); void dt;
  }
  /** Whom to watch after the end: teammates first, then the best of the others. */
  private targets() { const my = this.my; return [...this.units.values()].filter(u => u !== my && u.st === 'live' && u.here).sort((a, b) => +(b.who.team === my.who.team) - +(a.who.team === my.who.team) || a.who.slot - b.who.slot); }
  next(n: number) { const l = this.targets(); if (!l.length) return; const i = l.findIndex(u => u.who.slot === this.follow); this.follow = l[(i + n + l.length) % l.length].who.slot; }
  private camera(now: number, dt: number, my: Unit) {
    const c = this.cam; let p: V3 = this.my.p, yaw = this.yaw, pitch = this.pitch, low = this.mover.low, out = 3.1, side = 0.62, up = 1.72, zoom = 1; const g = this.gun, live = my.st === 'live';
    if (live) { p = [my.body.root.position.x, my.body.root.position.y, my.body.root.position.z]; if (this.hud.aim && g) { zoom = GUNS[g].zoom; out = zoom > 3 ? 0.02 : 1.75; side = zoom > 3 ? 0 : 0.52; up = zoom > 3 ? 1.58 : 1.64; } yaw += this.kickY; pitch += this.kickP; }
    else if (my.st === 'wait' || now - this.deadAt < 2200) { const b = my.corpse?.translation(); if (b) p = [b.x, b.y - 0.6, b.z]; out = 4.6; side = 0; up = 1.3; pitch = Math.min(pitch, -0.2) - 0.1; low = false; }
    else { let u = this.units.get(this.follow); if (!u || u.st !== 'live') { this.next(1); u = this.units.get(this.follow); } if (u && u.st === 'live') { p = u.p; low = u.low; this.input.yaw = yaw = mixA(this.input.yaw, u.yaw, 1 - Math.exp(-dt * 7)); this.input.pitch = pitch = this.input.pitch + (u.pitch * 0.8 - 0.08 - this.input.pitch) * (1 - Math.exp(-dt * 7)); out = 3.6; if (this.hud.watch !== u.who.name) this.set({ watch: u.who.name }); } else if (this.hud.watch) this.set({ watch: null }); }
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-dt * 16)); this.stick += (out - this.stick) * (1 - Math.exp(-dt * 14)); this.hud.scope = live && this.hud.aim && !!g && GUNS[g].zoom > 3 && this.zoom > 3.2;
    this.camYaw = yaw; this.camPitch = pitch; const cp = Math.cos(pitch), d = new THREE.Vector3(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp), r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), h = low ? up - 0.56 : up, base = new THREE.Vector3(p[0], p[1] + h, p[2]), s = this.ph.room(base, r, side + 0.05), at = base.addScaledVector(r, Math.max(0, Math.min(side, s))), room = this.ph.room(at, d.clone().negate(), this.stick);
    at.addScaledVector(d, -room); if (!live) this.camP.lerp(at, 1 - Math.exp(-dt * 12)); else this.camP.copy(at); if (this.camP.distanceTo(at) > 14) this.camP.copy(at); const q = this.shake * this.shake * 0.05; this.shake = Math.max(0, this.shake - dt * 2.2); c.position.copy(this.camP); c.position.x += (Math.random() - 0.5) * q; c.position.y += (Math.random() - 0.5) * q; c.lookAt(c.position.clone().add(d));
    const fov = 2 * Math.atan(Math.tan(31 * RAD) / this.zoom) / RAD + (live && this.input.sprint && !this.hud.aim ? 3 : 0); if (Math.abs(c.fov - fov) > 0.05) { c.fov += (fov - c.fov) * Math.min(1, dt * 18); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }

  // ---------- Drawn over the picture: names, health, numbers, crosshair ----------
  private overlay(now: number) {
    const x = this.ctx, W = this.w, H = this.h, v = new THREE.Vector3(), my = this.my; x.clearRect(0, 0, W, H); if (this.hud.end) return; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const u of this.units.values()) {
      if (u.st !== 'live' || (u === my && !u.emoji)) continue; const pal = u.who.team === my.who.team; if (!pal && !u.seen && u !== my) continue; const d = Math.hypot(u.p[0] - this.camP.x, u.p[1] - this.camP.y, u.p[2] - this.camP.z); if (d > (pal ? 200 : 60)) continue;
      v.set(u.p[0], u.p[1] + (u.low ? 1.45 : 2.02) * (u.robot ? 1.12 : 1), u.p[2]).project(this.cam); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue; const sx = (v.x * 0.5 + 0.5) * W, sy = (0.5 - v.y * 0.5) * H - 8, k = clamp(1.15 - d / 70, 0.62, 1), w = 58 * k;
      if (u !== my) { const near = Math.hypot(sx - W / 2, sy - H / 2) < 190 || pal || d < 16; if (near) { x.font = `600 ${Math.round(13 * k)}px "Anek Bangla Variable", sans-serif`; x.lineWidth = 3; x.strokeStyle = 'rgba(8,6,14,.7)'; x.strokeText(u.who.name, sx, sy - 11 * k); x.fillStyle = pal ? '#8fe3ff' : '#fff'; x.fillText(u.who.name, sx, sy - 11 * k); } x.fillStyle = 'rgba(8,6,14,.66)'; round(x, sx - w / 2 - 1.5, sy - 1.5, w + 3, 7 * k + 3, 4); const hp = clamp(u.hp / u.full, 0, 1); if (hp > 0) { x.fillStyle = pal ? '#36c5ff' : hp > 0.5 ? '#4ade80' : hp > 0.25 ? '#ffb021' : '#ff4a4a'; round(x, sx - w / 2, sy, w * hp, 7 * k, 3); } }
      if (u.emoji) { const a = (now - u.emoji.at) / 2600; if (a >= 1) u.emoji = null; else { x.globalAlpha = a > 0.8 ? (1 - a) * 5 : 1; x.font = `${Math.round((34 + Math.sin(Math.min(1, a * 9) * Math.PI) * 9) * Math.max(0.7, k))}px sans-serif`; x.fillText(u.emoji.e, sx, sy - 36 * k - a * 12); x.globalAlpha = 1; } }
    }
    for (const n of this.nums) { const a = (now - n.at) / 850; if (a > 1) continue; v.copy(n.p).project(this.cam); if (v.z > 1) continue; x.globalAlpha = a > 0.6 ? (1 - a) * 2.5 : 1; const s = (n.head ? 25 : 19) * (1 + Math.max(0, 0.16 - a) * 2.6); x.font = `800 ${s}px "Anek Bangla Variable", sans-serif`; x.lineWidth = 4; x.strokeStyle = 'rgba(10,6,14,.8)'; const X = (v.x * 0.5 + 0.5) * W + n.dx, Y = (0.5 - v.y * 0.5) * H - 22 - Math.sqrt(a) * 34; x.strokeText(num(n.n), X, Y); x.fillStyle = n.head ? '#ffcf3a' : '#fff'; x.fillText(num(n.n), X, Y); } x.globalAlpha = 1;
    const cx = W / 2, cy = H / 2, live = this.hud.st === 'live';
    if (live && !this.hud.scope) {
      const g = this.gun, sp = Math.hypot(this.mover.v[0], this.mover.v[2]) / MOVE.sprint, deg = g ? (this.hud.aim ? GUNS[g].aim : GUNS[g].spread * (0.65 + sp * 0.6)) * (this.mover.low ? 0.75 : 1) + this.bloom : 1, r = clamp((Math.tan(deg * RAD) / Math.tan((this.cam.fov / 2) * RAD)) * H * 0.5, 4, 90); x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 4; x.lineCap = 'round';
      for (const c of ['rgba(8,6,14,.5)', '#fff']) { x.strokeStyle = c; x.lineWidth = c === '#fff' ? 2 : 4.4; x.beginPath(); if (g === 'shotgun') x.arc(cx, cy, r, 0, 6.3); else for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(cx + a * r, cy + b * r); x.lineTo(cx + a * (r + 8), cy + b * (r + 8)); } x.stroke(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 1.6, 0, 6.3); x.fill();
      if (this.reloadTo) { x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, 25, 0, 6.3); x.stroke(); x.strokeStyle = '#ffcf3a'; x.beginPath(); x.arc(cx, cy, 25, -1.571, -1.571 + 6.283 * clamp((now - this.reloadAt) / (this.reloadTo - this.reloadAt), 0, 1)); x.stroke(); }
    }
    const mk = now - this.marks.kill < 420, mh = now - this.marks.hit < 170; if (mk || mh) { x.strokeStyle = mk ? '#ff3b5c' : now - this.marks.head < 170 ? '#ffcf3a' : '#fff'; x.lineWidth = mk ? 4 : 3; const a = mk ? 9 + (now - this.marks.kill) / 60 : 7, b = a + (mk ? 12 : 8); x.beginPath(); for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.moveTo(cx + p * a, cy + q * a); x.lineTo(cx + p * b, cy + q * b); } x.stroke(); }
    for (const h of this.hurts) { const a = (now - h.at) / 1100; if (a > 1) continue; const t = -wrap(h.a - this.camYaw) - Math.PI / 2, R = Math.min(W, H) * 0.31; x.strokeStyle = `rgba(255,50,70,${0.85 * (1 - a)})`; x.lineWidth = 9; x.lineCap = 'butt'; x.beginPath(); x.arc(cx, cy, R, t - 0.3, t + 0.3); x.stroke(); }
    if (this.mini && ((this.n2 = (this.n2 + 1) % 4) === 0)) this.minimap(now);
  }
  private n2 = 0;
  private minimap(now: number) {
    const x = this.mini!, S = x.canvas.width, [hx, hz] = this.map.half, big = Math.max(hx, hz) + 2, Q = 340; if (!this.plan) { const c = (this.plan = document.createElement('canvas')); c.width = c.height = Q; const q = c.getContext('2d')!, k = Q / (2 * big); q.translate(Q / 2, Q / 2); for (const s of [...this.map.solids].filter(s => s.p[1] + s.d[1] / 2 > 0.4 && s.p[1] - s.d[1] / 2 < 12 && s.m !== M.glow).sort((a, b) => a.p[1] - b.p[1])) { if (this.map.sky.inside && s.p[1] > 9) continue; q.save(); q.translate(-s.p[0] * k, -s.p[2] * k); const l = clamp(0.25 + (s.p[1] + s.d[1] / 2) / 16, 0.25, 0.85); q.fillStyle = `rgba(${190 * l + 40},${200 * l + 40},${225 * l + 30},.92)`; if (s.s === 'b') { q.rotate(-(s.y ?? 0)); q.fillRect((-s.d[0] / 2) * k, (-s.d[2] / 2) * k, Math.max(1, s.d[0] * k), Math.max(1, s.d[2] * k)); } else { q.beginPath(); q.arc(0, 0, s.d[0] * k, 0, 7); q.fill(); } q.restore(); } }
    const me = this.follow >= 0 && this.hud.st === 'out' ? this.units.get(this.follow) ?? this.my : this.my, R = 30, k = S / (2 * R), y = this.camYaw; x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.clip(); x.fillStyle = 'rgba(16,14,24,.72)'; x.fillRect(0, 0, S, S); x.translate(S / 2, S / 2); x.rotate(y); x.translate(me.p[0] * k, me.p[2] * k); x.drawImage(this.plan!, -big * k, -big * k, 2 * big * k, 2 * big * k);
    const dot = (p: V3, c: string, r: number) => { x.fillStyle = c; x.beginPath(); x.arc(-p[0] * k, -p[2] * k, r, 0, 7); x.fill(); }; for (const l of this.loot.values()) if (l.k in GUNS) dot(l.p, 'rgba(255,207,58,.8)', S * 0.014); for (const m of this.mines.values()) if (this.units.get(m.slot)?.who.team === this.my.who.team) dot([m.mesh.position.x, 0, m.mesh.position.z], '#ff7a2f', S * 0.018);
    for (const u of this.units.values()) { if (u.st !== 'live' || u === me) continue; const pal = u.who.team === this.my.who.team; if (pal) dot(u.p, '#36c5ff', S * 0.034); else if (now - u.heard < 1800 || (this.hud.practice && u.seen)) dot(u.p, '#ff3b5c', S * 0.036); } x.restore(); x.save(); x.translate(S / 2, S / 2); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -S * 0.052); x.lineTo(S * 0.036, S * 0.04); x.lineTo(0, S * 0.02); x.lineTo(-S * 0.036, S * 0.04); x.fill(); x.restore();
  }
  private flush(force = false) {
    const t = performance.now(), h = this.hud, a = this.ammo[this.cur], g = this.ready ? this.gun : null; if (this.ready) { const now = this.link.now(), r = this.reloadTo ? 1 : 0; Object.assign(h, { gun: g, other: this.my.guns[1 - this.cur] ?? null, mag: a?.mag ?? 0, spare: a?.spare ?? 0, crouch: this.crouch, safe: this.my.safe > now }); if (h.reload !== r) { h.reload = r; this.dirty = true; } }
    this.fuel = this.mover?.fuel ?? 1; if (force || (this.dirty && t - this.hudAt > 90) || t - this.hudAt > 500) { this.hudAt = t; this.dirty = false; this.hud = { ...h }; this.onHud(); }
  }
  fuel = 1;
  // ---------- For the buttons ----------
  revive(slot: number, cost: 400 | 600) { this.link.send(['r', slot, cost]); }
  emoji(e: string) { this.link.send(['e', e]); }
  chat(text: string, team: boolean) { this.link.send(['c', text, team]); }
  tune(o: Options) { const f = o.fine !== this.opts.fine; this.opts = o; this.input.sens = o.sens; if (f && this.gl) { const dpr = window.devicePixelRatio || 1; this.maxRatio = o.fine === 'low' ? 0.75 : Math.min(dpr, 1.9); this.ratio = o.fine === 'low' ? 0.75 : this.maxRatio; this.size(); } }
  get slots() { return this.units; }
  /** For tests. */
  get inside() { return { mover: this.mover, bots: this.bots, link: this.link, loot: this.loot, gl: this.gl, fly: this.fly, ammo: this.ammo, cam: this.cam, damageAt }; }
  free() { this.gone = this.stop = true; cancelAnimationFrame(this.raf); this.input.free(); this.link?.close(); if (this.loops) for (const l of Object.values(this.loops)) l.stop(); this.bots?.free(); if (this.world) this.world.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints) { m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); } }); this.gl?.dispose(); this.gl?.forceContextLoss(); try { this.ph?.free(); } catch { /* already */ } }
}
let skinOnce: THREE.Material | null = null; const SKIN = () => (skinOnce ??= skin());
const SHADE = { g: new THREE.CircleGeometry(0.46, 20).rotateX(-Math.PI / 2), m: () => new THREE.MeshBasicMaterial({ color: 0x05040a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }) };
function round(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) { x.beginPath(); x.roundRect(a, b, w, h, Math.min(r, w / 2, h / 2)); x.fill(); }
