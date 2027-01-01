import { hyp } from './num'; import { Vector3 } from 'three'; import { GUNS, HELP, type GunId } from '../../shared/dz/config'; import { P } from '../../shared/dz/match'; import { B } from './motion'; import { S } from './settings'; import type { Game, Man } from './game';
/** Help for the finger, never for the bullet: it turns the view a little, and the shot goes where the crosshair points.
 *  It pulls towards the chest, not the head. Who drags upwards while shooting switches the pull downwards off and slows down at the head by himself. */
const DEG = Math.PI / 180, ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), chest = new Vector3(), head = new Vector3();
/** chest and head of somebody, where they are drawn */
export function bodyOf(m: Man, c: Vector3, h: Vector3) { const st = m.f & 7; if (m.fig?.root.visible && m.fig.p.ready && !m.fig.rag) { m.fig.joint(B.spine2, c); m.fig.joint(B.head, h); h.y += 0.09; return; } if (st >= P.prone && st < P.swim) { const x = Math.sin(m.yaw), z = Math.cos(m.yaw); c.set(m.x + x * 0.2, m.y + 0.22, m.z + z * 0.2); h.set(m.x + x * 0.65, m.y + 0.3, m.z + z * 0.65); return; } const k = st === P.crouch ? 0.72 : 1; c.set(m.x, m.y + 1.3 * k, m.z); h.set(m.x, m.y + 1.66 * k, m.z); }
export class Help {
  target: Man | null = null; /** he drags upwards: no pull down any more, until he lets go of the trigger */ lift = false; private glide = 0; private calm = 0; private catch_ = 0; private shot = false; private ads = false; private yaw0 = 0; private pit0 = 0; private vx = 0; private vy = 0; private fresh = true; private soak = 0;
  constructor(private g: Game) {}
  /** shooting: the trigger is held. scope: he looks through the sight. can: he has a gun in his hands and may use it */
  tick(dt: number, shooting: boolean, scope: boolean, can: boolean) {
    const g = this.g, I = g.input, gun = g.hud.me.guns[g.me.cur]?.k as GunId | undefined, def = gun ? GUNS[gun] : null, tx = I.turnX, ty = I.turnY; I.turnX = I.turnY = 0; I.slow = 1; const pressed = shooting && !this.shot, opened = scope && !this.ads; this.shot = shooting; this.ads = scope; if (!shooting) { this.lift = false; this.soak = HELP.catch * DEG; }
    const cone = def ? HELP.cone[def.k] : 0; if (!can || !I.touch || !cone || g.bera /* Call Off Bera: nobody pulls my view */ || !S.assist || S.help === 'off' || (S.help === 'hip' && scope)) { this.target = null; this.glide = 0; return; }
    const k0 = Math.min(1.25, S.assist / 60), step = Math.max(dt, 0.004), mix = 1 - Math.exp(-28 * dt); this.vx += (tx / step - this.vx) * mix; this.vy += (ty / step - this.vy) * mix; this.calm = Math.max(0, this.calm - dt); this.catch_ = Math.max(0, this.catch_ - dt);
    const near = scope && def!.k !== 'sniper' ? Math.max(1, Math.min(HELP.zoom, g.zoom)) : 1; /* through a sight he is as near as he looks */ const o = g.cam.position, yaw = I.yaw, pit = I.pitch + g.kickNow; let best: Man | null = null, bs = 9, bd = 0;
    for (const m of g.enemies()) { const x = m.x - o.x, z = m.z - o.z, d = hyp(x, z); if (d / near > HELP.none + 8 || d < 0.8) continue; if (Math.abs(ang(Math.atan2(x, z) - yaw)) > 0.3 + 0.5 / d) continue; bodyOf(m, chest, head); const a = this.off(o, yaw, pit, d, m), c = (cone * (scope ? HELP.scopeCone : 1)) * DEG + 0.12 / d; if (a > c) continue; const s = a / c + d / 140 + ((m.f & 7) === P.knock ? 1.5 : 0) - (m === this.target ? HELP.keep : 0); if (s < bs && this.seen(o)) { bs = s; best = m; bd = d; } }
    if (best !== this.target) { if (best && shooting && !this.target && !this.calm) this.glide = HELP.glide * 1.4; this.target = best; this.fresh = true; } if (!best) { this.glide = 0; return; }
    bodyOf(best, chest, head); const cy = Math.atan2(chest.x - o.x, chest.z - o.z), cp = Math.atan2(chest.y - (near > 1 ? 0.1 : 0) - o.y, bd), hy = Math.atan2(head.x - o.x, head.z - o.z), hp = Math.atan2(head.y - o.y, bd), wide = Math.atan(0.24 / bd), hr = Math.atan(0.13 / bd), ex = ang(cy - yaw), fall = clamp((HELP.none - bd / near) / (HELP.none - HELP.full), 0, 1) * k0;
    // a normal swipe breaks free at once
    const side = Math.abs(this.vx) > HELP.swipe && Math.abs(this.vx) > Math.abs(this.vy) * 1.1 && (Math.sign(this.vx) !== Math.sign(ex) || Math.abs(ex) < wide), down = this.vy < -HELP.swipe, up = this.vy > HELP.swipe * 1.5 && !shooting; if (side || down || up) { this.calm = HELP.free; this.glide = 0; this.lift = false; }
    if (this.calm > 0) { this.fresh = true; return; }
    if (shooting && this.vy > HELP.lift) { this.lift = true; this.glide = Math.min(this.glide, 0.05); }
    // a drag that reaches the head is held there, as long as the finger does not go on too far
    if (this.lift && ty > 0 && this.soak > 0 && pit > hp && pit - ty < hp + hr) { const over = Math.min(pit - hp, this.soak); I.pitch -= over; this.soak -= over; }
    const onHead = hyp(ang(hy - yaw), hp - pit) < hr;
    if (pressed && !scope && !onHead) this.glide = HELP.glide; if (opened) { this.glide = onHead ? 0 : HELP.glide * 1.3; this.catch_ = 0.35; }
    if (this.glide > 0) { const f = Math.min(1, dt / this.glide) * Math.min(1, fall); I.yaw += ang((this.lift ? hy : cy) - I.yaw) * f; if (!this.lift) I.pitch += (cp - I.pitch - g.kickNow) * f; this.glide -= dt; }
    else if (!this.fresh && (shooting || scope)) { I.yaw += ang(cy - this.yaw0) * HELP.follow * Math.min(1, fall); if (!this.lift) I.pitch += (cp - this.pit0) * HELP.follow * Math.min(1, fall); const p = I.pitch + g.kickNow, e = ang((this.lift ? hy : cy) - I.yaw); if (shooting && !scope && Math.abs(e) < wide * 2.5) { I.yaw += e * Math.min(1, dt * (this.lift ? HELP.holdHead : HELP.hold)) * fall; const to = this.lift ? hp - hr * 0.45 /* the kick of the gun lifts it by that much */ : cp; if (p > to && (!this.lift || p < hp + hr * 2.5)) I.pitch += (to - p) * Math.min(1, dt * HELP.steady) * Math.min(1, fall); } }
    this.yaw0 = cy; this.pit0 = cp; this.fresh = false;
    // over an enemy the finger turns the view slower, most of all where a drag reaches the head
    const p = I.pitch + g.kickNow, over = Math.abs(ang(cy - I.yaw)) < wide * 1.5 && p < hp + hr * 1.6 && p > cp - Math.atan(0.85 / bd), atHead = hyp(ang(hy - I.yaw) * 0.7, hp - p) < hr * 1.5; I.slow = this.lift ? atHead ? HELP.headSlow : 0.9 : over ? 1 - Math.min(0.6, (this.catch_ > 0 ? 0.5 : scope ? HELP.scopeSlow : HELP.slow) * Math.min(1, fall)) : 1;
  }
  /** how far the crosshair is beside a body, in radians: 0 on it */
  private off(o: Vector3, yaw: number, pit: number, d: number, m: Man) { const w = Math.atan(0.24 / d), ex = Math.max(0, Math.abs(ang(Math.atan2(chest.x - o.x, chest.z - o.z) - yaw)) - w), hi = Math.atan2(head.y + 0.1 - o.y, d), lo = Math.atan2(Math.min(m.y + 0.3, chest.y - 0.1) - o.y, d); return hyp(ex, pit > hi ? pit - hi : pit < lo ? lo - pit : 0); }
  /** chest or head can be seen, and not through smoke */
  private seen(o: Vector3) { const w = this.g.w; return [chest, head].some(q => w.clear(o.x, o.y, o.z, q.x, q.y, q.z) && !this.g.fx.blocked(o.x, o.y, o.z, q.x, q.y, q.z)); }
}
