// The physics of a match (Rapier): solid arena, people who walk, jump and fly, things that bounce, and rays for bullets.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { MOVE, type V3 } from '../../shared/jhor/data';
import type { Arena } from '../../shared/jhor/maps';
import { rockShape } from './scene';

let started: Promise<void> | null = null;
export const loadPhysics = () => (started ??= RAPIER.init());
const G_WORLD = 0x0001_ffff, G_BODY = 0x0002_0001; // people and loose things meet the arena, not each other
export const STEP = 1 / 60;
export interface Wish { x: number; z: number; /* where to, length 0..1 */ jump: boolean; crouch: boolean; sprint: boolean; aim: boolean; speed: number }

export class Physics {
  world = new RAPIER.World({ x: 0, y: -MOVE.gravity, z: 0 });
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }); private ball = new RAPIER.Ball(0.17);
  constructor(readonly map: Arena) {
    this.world.timestep = STEP;
    for (const s of map.solids) {
      const [w, h, d] = s.d, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.x ?? 0, s.y ?? 0, s.z ?? 0, 'YXZ'));
      const c = s.s === 'b' ? RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2) : s.s === 'c' ? RAPIER.ColliderDesc.cylinder(h / 2, w) : RAPIER.ColliderDesc.convexHull(new Float32Array(rockShape(s.d, s.p).pos)); if (!c) continue;
      this.world.createCollider(c.setTranslation(...s.p).setRotation(q).setFriction(0.8).setRestitution(0.2).setCollisionGroups(G_WORLD));
    }
    this.world.step(); // makes the arena known to rays
  }
  /** How far until something solid. */
  cast(o: V3 | THREE.Vector3, d: V3 | THREE.Vector3, max: number): { t: number; n: THREE.Vector3 } | null {
    const [ox, oy, oz] = Array.isArray(o) ? o : [o.x, o.y, o.z], [dx, dy, dz] = Array.isArray(d) ? d : [d.x, d.y, d.z]; Object.assign(this.ray.origin, { x: ox, y: oy, z: oz }); Object.assign(this.ray.dir, { x: dx, y: dy, z: dz });
    const h = this.world.castRayAndGetNormal(this.ray, max, true, undefined, G_BODY); return h ? { t: h.timeOfImpact, n: new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z) } : null;
  }
  /** The camera is a small ball on a stick: how long may the stick be? */
  room(o: THREE.Vector3, d: THREE.Vector3, max: number) { const h = this.world.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, this.ball, 0, max, true, undefined, G_BODY); return h ? Math.max(0, h.time_of_impact - 0.02) : max; }
  thing(p: V3, v: V3, r: number, bounce: number): RAPIER.RigidBody {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...p).setLinvel(...v).setAngvel({ x: v[2] * 0.6, y: 2, z: -v[0] * 0.6 }).setCcdEnabled(true).setLinearDamping(0.12).setAngularDamping(1.4));
    this.world.createCollider(RAPIER.ColliderDesc.ball(r).setRestitution(bounce).setFriction(0.7).setDensity(2).setCollisionGroups(G_BODY), b); return b;
  }
  /** Somebody who was hit for the last time tumbles like a loose capsule. */
  fallen(p: V3, v: V3): RAPIER.RigidBody {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p[0], p[1] + 0.9, p[2]).setLinvel(...v).setAngvel({ x: v[2] * 0.7 + (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 5, z: -v[0] * 0.7 + (Math.random() - 0.5) * 4 }).setCcdEnabled(true).setLinearDamping(0.25).setAngularDamping(1.1));
    this.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.28).setRestitution(0.15).setFriction(0.9).setCollisionGroups(G_BODY), b); return b;
  }
  drop(b: RAPIER.RigidBody) { this.world.removeRigidBody(b); }
  free() { this.world.free(); }
}

/** A person: a capsule that walks, climbs steps and slopes, jumps and flies. p is the point between the feet. */
export class Mover {
  p: V3; v: V3 = [0, 0, 0]; ground = true; low = false; fuel = 1; jet = false; landed = 0 /* speed of the last landing, once */; stepUp = 0; tall: number;
  private body: RAPIER.RigidBody; private col: RAPIER.Collider; private ctl: RAPIER.KinematicCharacterController; private rest = 0; private air = 0; private held = false; private jumped = false;
  constructor(private ph: Physics, at: V3, private scale = 1) {
    this.p = [...at]; this.tall = MOVE.tall * scale; this.body = ph.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at[0], at[1] + this.tall / 2, at[2]));
    this.col = ph.world.createCollider(RAPIER.ColliderDesc.capsule(this.tall / 2 - MOVE.radius, MOVE.radius).setCollisionGroups(G_BODY), this.body);
    const c = (this.ctl = ph.world.createCharacterController(0.02)); c.setSlideEnabled(true); c.setMaxSlopeClimbAngle((50 * Math.PI) / 180); c.setMinSlopeSlideAngle((55 * Math.PI) / 180); c.enableAutostep(MOVE.step, 0.18, false); c.enableSnapToGround(0.34); c.setApplyImpulsesToDynamicBodies(false);
  }
  put(p: V3) { this.p = [...p]; this.v = [0, 0, 0]; this.ground = false; this.fuel = 1; this.jet = false; this.size(false); this.body.setTranslation({ x: p[0], y: p[1] + this.tall / 2, z: p[2] }, true); this.col.setTranslation({ x: p[0], y: p[1] + this.tall / 2, z: p[2] }); }
  push(v: V3) { this.v = [this.v[0] + v[0], Math.max(this.v[1], 0) * 0.4 + v[1], this.v[2] + v[2]]; if (v[1] > 1) { this.ground = false; this.air = 0.2; } }
  private size(low: boolean) { this.low = low; this.tall = (low ? MOVE.low : MOVE.tall) * this.scale; this.col.setHalfHeight(this.tall / 2 - MOVE.radius); }
  step(dt: number, w: Wish) {
    if (w.crouch !== this.low) { if (w.crouch) this.size(true); else if (!this.ph.cast([this.p[0], this.p[1] + 0.6, this.p[2]], [0, 1, 0], MOVE.tall * this.scale - 0.55)) this.size(false); } // stands up only where there is room
    const v = this.v, top = (this.low && this.ground ? MOVE.crouch : w.aim ? MOVE.ads : w.sprint ? MOVE.sprint : MOVE.walk) * w.speed, tx = w.x * top, tz = w.z * top;
    // Along the ground: strong grip. In the air: gentle steering, and the air slows you down
    const grip = (this.ground ? MOVE.ground : MOVE.air) * dt, dx = tx - v[0], dz = tz - v[2], d = Math.hypot(dx, dz);
    if (this.ground || w.x || w.z) { const fast = Math.hypot(v[0], v[2]) > top + 0.5 && !this.ground, k = d > 1e-4 ? Math.min(1, (fast ? grip * 0.35 : grip) / d) : 0; v[0] += dx * k; v[2] += dz * k; }
    if (!this.ground) { const k = Math.exp(-MOVE.drag * dt); v[0] *= k; v[2] *= k; v[1] *= Math.exp(-0.1 * dt); }
    // First press jumps, holding it on burns the jetpack
    const press = w.jump && !this.held; this.held = w.jump; this.jumped = false; this.air = this.ground ? 0 : this.air + dt;
    if (press && (this.ground || this.air < 0.1) && !this.low) { v[1] = MOVE.jump; this.ground = false; this.air = 0.11; this.jumped = true; }
    this.jet = w.jump && !this.jumped && this.fuel > 0 && (this.air > 0.24 || (press && this.air > 0.1)) ? true : this.jet && w.jump && this.fuel > 0;
    if (this.jet) { this.fuel = Math.max(0, this.fuel - dt / MOVE.fuel); this.rest = MOVE.wait; this.ground = false; if (v[1] < MOVE.lift) v[1] = Math.min(MOVE.lift, v[1] + MOVE.thrust * dt * (v[1] < 0 ? 1.35 : 1)); if (this.fuel === 0) this.jet = false; }
    else { this.rest -= dt; if (this.rest <= 0) this.fuel = Math.min(1, this.fuel + dt * (this.ground ? MOVE.refill : MOVE.refillAir)); }
    if (!this.ground) v[1] = Math.max(-26, v[1] - MOVE.gravity * dt);
    if (this.p[1] > this.ph.map.top - 2) v[1] = Math.min(v[1], (this.ph.map.top - this.p[1]) * 3);
    const climbing = v[1] > 0.1 && !this.ground; climbing ? this.ctl.disableSnapToGround() : this.ctl.enableSnapToGround(0.34);
    this.ctl.computeColliderMovement(this.col, { x: v[0] * dt, y: (this.ground ? -0.5 : v[1]) * dt, z: v[2] * dt }, undefined, G_BODY);
    const m = this.ctl.computedMovement(), on = this.ctl.computedGrounded() && !climbing, wasY = v[1];
    // What the walls took away is gone from the speed too
    for (let i = 0; i < this.ctl.numComputedCollisions(); i++) { const n = this.ctl.computedCollision(i)?.normal1; if (!n) continue; if (n.y < -0.4 && v[1] > 0) v[1] = 0; if (Math.abs(n.y) < 0.5) { const q = v[0] * n.x + v[2] * n.z; if (q < 0) { v[0] -= q * n.x; v[2] -= q * n.z; } } }
    const [hx, hz] = this.ph.map.half, before = this.p[1]; this.p = [Math.max(-hx, Math.min(hx, this.p[0] + m.x)), this.p[1] + m.y, Math.max(-hz, Math.min(hz, this.p[2] + m.z))];
    if (on) { if (!this.ground && wasY < -5) this.landed = -wasY; if (this.ground && Math.abs(m.y) > 0.05) this.stepUp += before - this.p[1]; v[1] = 0; }
    this.ground = on; this.body.setNextKinematicTranslation({ x: this.p[0], y: this.p[1] + this.tall / 2, z: this.p[2] }); this.col.setTranslation({ x: this.p[0], y: this.p[1] + this.tall / 2, z: this.p[2] });
  }
  free() { this.ph.world.removeCharacterController(this.ctl); this.ph.world.removeRigidBody(this.body); }
}

/** Does a line meet a person standing at p? Returns the distance and whether it was the head. */
export function meets(o: THREE.Vector3, d: THREE.Vector3, p: V3, low: boolean, scale = 1): { t: number; head: boolean } | null {
  const h = (low ? MOVE.low : MOVE.tall) * scale, ball = (y: number, r: number) => { const x = p[0] - o.x, yy = p[1] + y - o.y, z = p[2] - o.z, b = x * d.x + yy * d.y + z * d.z, c = x * x + yy * yy + z * z - r * r, q = b * b - c; return q < 0 || b < 0 ? Infinity : b - Math.sqrt(q); };
  const head = ball(h - 0.16 * scale, 0.27 * scale), r = 0.4 * scale;
  // The trunk: an upright cylinder
  const x = o.x - p[0], z = o.z - p[2], A = d.x * d.x + d.z * d.z, B = x * d.x + z * d.z, C = x * x + z * z - r * r, D = B * B - A * C; let body = Infinity;
  if (A > 1e-6 && D >= 0) { const t = (-B - Math.sqrt(D)) / A, y = o.y + d.y * t - p[1]; if (t > 0 && y > 0 && y < h - 0.36 * scale) body = t; }
  const t = Math.min(head, body); return t === Infinity ? null : { t, head: head <= body + 0.12 };
}
