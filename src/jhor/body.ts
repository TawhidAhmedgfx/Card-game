// The fighters and their guns. All shapes are made here from simple forms, so there are no model files to load.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GunId, LootKind } from '../../shared/jhor/data';

type G = THREE.BufferGeometry;
const C = new THREE.Color();
/** Gives a form one colour and puts it in place. own = this part takes the colour of its player. */
function paint(g: G, c: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, own = 0, glow = 0): G {
  const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const n = q.getAttribute('position').count, col = new Float32Array(n * 3), tag = new Float32Array(n * 2); C.set(c); for (let i = 0; i < n; i++) { col.set([C.r, C.g, C.b], i * 3); tag[i * 2] = own; tag[i * 2 + 1] = glow; }
  q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('tag', new THREE.BufferAttribute(tag, 2)); return q;
}
const rb = (w: number, h: number, d: number, r = 0.05, s = 1) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cy = (r1: number, r2: number, h: number, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
const sp = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
/** One material for every fighter and gun: colour of the player, glowing parts, and a soft light around the edge. */
export function skin(tint: THREE.ColorRepresentation = 0xffffff) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), u = { tint: { value: new THREE.Color(tint) }, flash: { value: 0 }, ghost: { value: 0 } }; m.userData = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tag; varying vec2 vTag;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTag = tag;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tint; uniform float flash, ghost; varying vec2 vTag;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, tint * diffuseColor.rgb * 1.15, vTag.x);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat rim = pow(1. - max(dot(normalize(vViewPosition), normal), 0.), 3.); totalEmissiveRadiance += rim * (.16 * diffuseColor.rgb + .05) + vTag.y * diffuseColor.rgb * 1.6 + flash * vec3(1., .25, .2) * .55 + ghost * (rim * 1.4 + .12) * vec3(.35, .85, 1.);');
  };
  return m;
}

// ---------- Guns: they point along +z, the right hand holds them at the origin ----------
const K = { dark: 0x23272f, mid: 0x3b424e, lite: 0x8d97a5, wood: 0x9a6638, red: 0xe23a4e, gold: 0xf2b632, cyan: 0x59d8ff, green: 0x5b7050, sand: 0xc4a877 };
export const HANDS: Record<GunId, { left: [number, number, number]; tip: number; up: number }> = { pistol: { left: [0.05, -0.03, 0.02], tip: 0.3, up: 0.07 }, smg: { left: [0, 0, 0.26], tip: 0.5, up: 0.06 }, rifle: { left: [0, 0.03, 0.36], tip: 0.82, up: 0.08 }, shotgun: { left: [0, 0.02, 0.4], tip: 0.86, up: 0.08 }, sniper: { left: [0, 0.03, 0.36], tip: 1.16, up: 0.08 }, rocket: { left: [0.02, 0.02, 0.3], tip: 0.74, up: 0.16 } };
const grip = () => paint(rb(0.06, 0.17, 0.08, 0.02), K.dark, 0, -0.03, -0.02, 0.28);
const GUNS: Record<GunId, () => G[]> = {
  pistol: () => [grip(), paint(rb(0.058, 0.075, 0.32, 0.015), K.lite, 0, 0.075, 0.12), paint(rb(0.05, 0.04, 0.24, 0.01), K.dark, 0, 0.03, 0.1), paint(cy(0.016, 0.016, 0.06), K.dark, 0, 0.08, 0.29, Math.PI / 2), paint(rb(0.062, 0.02, 0.1, 0.005), K.red, 0, 0.115, 0.03)],
  smg: () => [grip(), paint(rb(0.08, 0.12, 0.4, 0.025), K.gold, 0, 0.07, 0.12), paint(rb(0.086, 0.05, 0.42, 0.015), K.dark, 0, 0.115, 0.12), paint(rb(0.055, 0.25, 0.075, 0.015), K.dark, 0, -0.08, 0.17, -0.12), paint(cy(0.026, 0.026, 0.16), K.dark, 0, 0.08, 0.4, Math.PI / 2), paint(rb(0.05, 0.09, 0.06, 0.02), K.dark, 0, 0.0, 0.3), paint(rb(0.05, 0.09, 0.16, 0.02), K.dark, 0, 0.06, -0.16)],
  rifle: () => [grip(), paint(rb(0.075, 0.12, 0.44, 0.02), K.green, 0, 0.07, 0.12), paint(rb(0.07, 0.09, 0.3, 0.02), K.sand, 0, 0.075, 0.44), paint(rb(0.055, 0.21, 0.09, 0.02), K.dark, 0, -0.08, 0.2, 0.22), paint(cy(0.02, 0.02, 0.3), K.dark, 0, 0.085, 0.68, Math.PI / 2), paint(cy(0.03, 0.03, 0.08), K.mid, 0, 0.085, 0.8, Math.PI / 2), paint(rb(0.055, 0.12, 0.24, 0.025), K.green, 0, 0.045, -0.22), paint(rb(0.04, 0.05, 0.16, 0.012), K.dark, 0, 0.155, 0.12), paint(rb(0.044, 0.03, 0.01, 0.004), K.cyan, 0, 0.16, 0.205, 0, 0, 0, 0, 0.7)],
  shotgun: () => [grip(), paint(rb(0.08, 0.12, 0.3, 0.02), K.mid, 0, 0.065, 0.1), paint(cy(0.031, 0.031, 0.62), K.dark, 0, 0.1, 0.54, Math.PI / 2), paint(cy(0.027, 0.027, 0.5), K.mid, 0, 0.042, 0.46, Math.PI / 2), paint(rb(0.085, 0.08, 0.2, 0.03), K.wood, 0, 0.045, 0.42), paint(rb(0.06, 0.13, 0.32, 0.035), K.wood, 0, 0.02, -0.22, -0.12), ...[0, 1, 2].map(i => paint(cy(0.018, 0.018, 0.06, 8), K.red, 0.05, 0.075, 0.03 + i * 0.05))],
  sniper: () => [grip(), paint(rb(0.07, 0.11, 0.5, 0.02), 0x4b5a6e, 0, 0.065, 0.12), paint(cy(0.019, 0.022, 0.66), K.dark, 0, 0.085, 0.72, Math.PI / 2), paint(rb(0.06, 0.05, 0.1, 0.01), K.dark, 0, 0.085, 1.08), paint(cy(0.036, 0.036, 0.28), K.dark, 0, 0.185, 0.1, Math.PI / 2), paint(cy(0.046, 0.036, 0.06), K.dark, 0, 0.185, 0.26, Math.PI / 2), paint(cy(0.04, 0.04, 0.006), K.cyan, 0, 0.185, 0.292, Math.PI / 2, 0, 0, 0, 0.6), paint(rb(0.05, 0.14, 0.07, 0.015), K.dark, 0, -0.04, 0.2), paint(rb(0.055, 0.13, 0.3, 0.03), 0x4b5a6e, 0, 0.03, -0.24), paint(rb(0.06, 0.03, 0.14, 0.01), K.dark, 0, 0.11, -0.2)],
  rocket: () => [grip(), paint(cy(0.085, 0.085, 0.98, 16), K.green, 0, 0.16, 0.16, Math.PI / 2), paint(cy(0.11, 0.085, 0.14, 16), K.dark, 0, 0.16, 0.68, Math.PI / 2), paint(cy(0.085, 0.12, 0.16, 16), K.dark, 0, 0.16, -0.38, Math.PI / 2), paint(cy(0.089, 0.089, 0.07, 16), K.gold, 0, 0.16, 0.44, Math.PI / 2), paint(cy(0.089, 0.089, 0.07, 16), K.gold, 0, 0.16, -0.14, Math.PI / 2), paint(rb(0.05, 0.1, 0.12, 0.02), K.dark, 0.1, 0.2, 0.16), paint(rb(0.05, 0.13, 0.06, 0.02), K.dark, 0, 0.02, 0.3), paint(new THREE.ConeGeometry(0.075, 0.2, 14), K.red, 0, 0.16, 0.8, Math.PI / 2)],
};
const cache = new Map<string, G>();
const once = (k: string, f: () => G[]) => { let g = cache.get(k); if (!g) { g = mergeGeometries(f().map(x => (x.index ? x.toNonIndexed() : x)))!; cache.set(k, g); } return g; };
export const gunShape = (id: GunId) => once(id, GUNS[id]);
export const THINGS = {
  frag: () => once('frag', () => [paint(sp(0.105, 12, 9), 0x4f6644), ...[0, 1, 2].map(i => paint(new THREE.TorusGeometry(0.104, 0.007, 5, 14), 0x35462d, 0, (i - 1) * 0.05, 0, Math.PI / 2)), paint(cy(0.035, 0.045, 0.06, 10), K.lite, 0, 0.12), paint(rb(0.025, 0.12, 0.03, 0.008), K.lite, 0.05, 0.09, 0, 0, 0, -0.25), paint(new THREE.TorusGeometry(0.03, 0.007, 6, 12), K.gold, -0.05, 0.13)]),
  smoke: () => once('smoke', () => [paint(cy(0.07, 0.07, 0.22, 14), 0x8d97a5), paint(cy(0.072, 0.072, 0.05, 14), 0x2f9bff, 0, 0.02), paint(cy(0.04, 0.05, 0.05, 10), K.dark, 0, 0.13), paint(rb(0.025, 0.12, 0.03, 0.008), K.lite, 0.05, 0.1, 0, 0, 0, -0.25)]),
  mine: () => once('mine', () => [paint(cy(0.24, 0.28, 0.08, 20), 0x4d5a46, 0, 0.04), paint(cy(0.13, 0.15, 0.05, 16), 0x343d30, 0, 0.1), paint(cy(0.035, 0.035, 0.03, 10), K.red, 0, 0.135, 0, 0, 0, 0, 0, 1), ...[0, 1, 2, 3].map(i => paint(rb(0.05, 0.03, 0.1, 0.01), K.gold, Math.sin(i * 1.571) * 0.21, 0.09, Math.cos(i * 1.571) * 0.21, 0, i * 1.571))]),
  ammo: () => once('ammo', () => [paint(rb(0.42, 0.24, 0.26, 0.02), 0x5a6b4c, 0, 0.12), paint(rb(0.44, 0.05, 0.28, 0.015), 0x46543b, 0, 0.25), paint(rb(0.2, 0.09, 0.01, 0.004), K.gold, 0, 0.12, 0.133), ...[-1, 0, 1].map(i => paint(cy(0.028, 0.028, 0.16, 8), K.gold, i * 0.09, 0.33)), ...[-1, 0, 1].map(i => paint(new THREE.ConeGeometry(0.028, 0.07, 8), 0xb8743a, i * 0.09, 0.445))]),
  token: () => once('token', () => [paint(cy(0.2, 0.2, 0.06, 26), K.gold, 0, 0.22, 0, Math.PI / 2), paint(cy(0.155, 0.155, 0.075, 26), 0xffd76a, 0, 0.22, 0, Math.PI / 2), ...[1, -1].map(s => paint(rb(0.045, 0.19, 0.02, 0.008), 0xc0790f, -0.035, 0.215, s * 0.036)), ...[1, -1].map(s => paint(new THREE.TorusGeometry(0.05, 0.02, 6, 16), 0xc0790f, 0.012, 0.255, s * 0.036))]),
  shell: () => once('shell', () => [paint(cy(0.06, 0.06, 0.36, 12), K.green, 0, 0, 0, Math.PI / 2), paint(new THREE.ConeGeometry(0.06, 0.16, 12), K.red, 0, 0, 0.26, Math.PI / 2), ...[0, 1, 2, 3].map(i => paint(rb(0.012, 0.13, 0.12, 0.004), K.dark, Math.sin(i * 1.571) * 0.07, Math.cos(i * 1.571) * 0.07, -0.16, 0, 0, -i * 1.571))]),
};
export const lootShape = (k: LootKind): G => (k in GUNS ? gunShape(k as GunId) : THINGS[k as keyof typeof THINGS]());

// ---------- The body ----------
const REST: [number, [number, number, number]][] = [[-1, [0, 0.86, 0]], [0, [0, 0.14, 0]], [1, [0, 0.43, 0.01]], [1, [-0.27, 0.33, 0]], [3, [0, -0.25, 0]], [1, [0.27, 0.33, 0]], [5, [0, -0.25, 0]], [0, [-0.12, -0.03, 0]], [7, [0, -0.38, 0]], [0, [0.12, -0.03, 0]], [9, [0, -0.38, 0]]];
const [HIPS, CHEST, HEAD, ARM_R, FORE_R, ARM_L, FORE_L, LEG_R, SHIN_R, LEG_L, SHIN_L] = REST.map((_, i) => i);
const UP = 0.25, LOW = 0.27;
function parts(robot: boolean): [number, G][] {
  const suit = robot ? 0x59636f : 0x353b49, dark = robot ? 0x2a3038 : 0x20242d, own = 0xffffff, L: [number, G][] = [], add = (b: number, ...g: G[]) => g.forEach(x => L.push([b, x]));
  if (robot) {
    add(HEAD, paint(rb(0.36, 0.3, 0.34, 0.06), suit, 0, 0.17), paint(rb(0.38, 0.09, 0.2, 0.03), dark, 0, 0.18, 0.1), paint(rb(0.29, 0.035, 0.02, 0.008), 0xff4a3d, 0, 0.18, 0.2, 0, 0, 0, 0, 1), paint(cy(0.012, 0.012, 0.2, 6), dark, 0.14, 0.4, -0.05), paint(sp(0.03, 8, 6), 0xff4a3d, 0.14, 0.51, -0.05, 0, 0, 0, 0, 1), paint(cy(0.09, 0.1, 0.08, 12), dark, 0, 0));
    add(CHEST, paint(rb(0.56, 0.42, 0.36, 0.06), suit, 0, 0.2), paint(rb(0.36, 0.22, 0.05, 0.02), K.gold, 0, 0.23, 0.18), ...[0, 1, 2].map(i => paint(rb(0.3, 0.025, 0.02, 0.005), dark, 0, 0.16 + i * 0.07, 0.21)), paint(rb(0.3, 0.14, 0.28, 0.04), dark, 0, -0.05));
    for (const [b, f, s] of [[ARM_R, FORE_R, -1], [ARM_L, FORE_L, 1]] as const) { add(b, paint(rb(0.2, 0.2, 0.22, 0.05), K.gold, s * 0.03, 0.02), paint(cy(0.055, 0.055, 0.22), dark, 0, -0.13)); add(f, paint(sp(0.07, 10, 8), dark), paint(rb(0.15, 0.22, 0.15, 0.03), suit, 0, -0.14), paint(rb(0.11, 0.09, 0.11, 0.02), dark, 0, -0.27)); }
    for (const [b, f] of [[LEG_R, SHIN_R], [LEG_L, SHIN_L]] as const) { add(b, paint(cy(0.09, 0.075, 0.36), dark, 0, -0.18)); add(f, paint(sp(0.09, 10, 8), K.gold), paint(rb(0.19, 0.32, 0.2, 0.04), suit, 0, -0.2), paint(rb(0.2, 0.1, 0.34, 0.03), dark, 0, -0.4, 0.05)); }
    add(HIPS, paint(rb(0.38, 0.18, 0.28, 0.05), suit, 0, 0.02));
  } else {
    // Helmet in the player's colour, a black visor with two friendly eyes like our P, and a gamcha around the neck
    add(HEAD, paint(sp(0.222, 22, 16), own, 0, 0.2, -0.01, 0, 0, 0, 1), paint(rb(0.35, 0.215, 0.2, 0.09, 3), 0x11151f, 0, 0.175, 0.125), paint(new THREE.TorusGeometry(0.205, 0.024, 8, 26), dark, 0, 0.2, -0.01, 0, Math.PI / 2), paint(rb(0.09, 0.05, 0.28, 0.02), dark, 0, 0.41, -0.02), ...[-1, 1].map(s => paint(cy(0.062, 0.062, 0.05, 14), dark, s * 0.215, 0.18, -0.01, 0, 0, Math.PI / 2)));
    for (const s of [-1, 1]) { const e = sp(0.05, 12, 10); e.scale(0.8, 1.2, 0.45); add(HEAD, paint(e, 0xf4fbff, s * 0.078, 0.185, 0.212, 0, 0, 0, 0, 0.55)); const p = sp(0.022, 8, 6); p.scale(1, 1.25, 0.5); add(HEAD, paint(p, 0x1b2030, s * 0.07, 0.178, 0.233)); }
    add(CHEST, paint(rb(0.44, 0.4, 0.28, 0.09, 3), suit, 0, 0.19), paint(rb(0.38, 0.25, 0.09, 0.04), own, 0, 0.23, 0.125, 0, 0, 0, 1), paint(rb(0.4, 0.07, 0.3, 0.03), dark, 0, 0.02), ...[-1, 0, 1].map(i => paint(rb(0.095, 0.1, 0.06, 0.02), dark, i * 0.115, 0.075, 0.155)));
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, t = rb(0.1, 0.1, 0.095, 0.04, 1); add(CHEST, paint(t, i % 2 ? 0xe23a4e : 0xf7f1e6, Math.sin(a) * 0.145, 0.4 + Math.cos(a) * -0.018, Math.cos(a) * 0.13, 0, a)); }
    for (let i = 0; i < 3; i++) add(CHEST, paint(rb(0.085, 0.085, 0.035, 0.015, 1), i % 2 ? 0xf7f1e6 : 0xe23a4e, 0.09, 0.33 - i * 0.08, 0.185, -0.1));
    for (const [b, f, s] of [[ARM_R, FORE_R, -1], [ARM_L, FORE_L, 1]] as const) { const q = sp(0.105, 14, 10); q.scale(1, 0.95, 1.05); add(b, paint(q, own, s * 0.02, 0.015, 0, 0, 0, 0, 1), paint(cy(0.062, 0.055, 0.24, 12), suit, 0, -0.12)); add(f, paint(sp(0.06, 10, 8), suit), paint(cy(0.056, 0.048, 0.2, 12), suit, 0, -0.1), paint(rb(0.1, 0.075, 0.1, 0.03), own, 0, -0.17, 0, 0, 0, 0, 1), paint(rb(0.09, 0.11, 0.09, 0.035), dark, 0, -0.265)); }
    for (const [b, f] of [[LEG_R, SHIN_R], [LEG_L, SHIN_L]] as const) { add(b, paint(cy(0.092, 0.072, 0.4, 14), suit, 0, -0.18)); add(f, paint(sp(0.076, 12, 9), suit), paint(rb(0.115, 0.1, 0.06, 0.03), own, 0, 0.0, 0.065, 0, 0, 0, 1), paint(cy(0.07, 0.06, 0.32, 12), suit, 0, -0.16), paint(rb(0.15, 0.17, 0.18, 0.05), dark, 0, -0.31), paint(rb(0.155, 0.1, 0.29, 0.045), dark, 0, -0.4, 0.05)); }
    add(HIPS, paint(rb(0.35, 0.18, 0.25, 0.07), suit, 0, 0.02), paint(rb(0.37, 0.05, 0.27, 0.02), dark, 0, 0.09), paint(rb(0.07, 0.06, 0.03, 0.01), K.gold, 0, 0.09, 0.135));
  }
  // Jetpack
  add(CHEST, paint(rb(0.3, 0.3, 0.1, 0.03), dark, 0, 0.22, -0.18)); for (const s of [-1, 1]) add(CHEST, paint(cy(0.075, 0.075, 0.32, 14), robot ? 0x6b7682 : 0xd7dde4, s * 0.105, 0.23, -0.26), paint(sp(0.075, 14, 8), own, s * 0.105, 0.39, -0.26, 0, 0, 0, robot ? 0 : 1), paint(cy(0.045, 0.078, 0.1, 14), dark, s * 0.105, 0.03, -0.26), paint(cy(0.077, 0.077, 0.04, 14), own, s * 0.105, 0.25, -0.26, 0, 0, 0, robot ? 0 : 1));
  return L;
}
function bodyShape(robot: boolean): G {
  return once(robot ? 'robot' : 'body', () => {
    const at: THREE.Vector3[] = []; REST.forEach(([p, o], i) => { at[i] = new THREE.Vector3(...o); if (p >= 0) at[i].add(at[p]); });
    return parts(robot).map(([b, g]) => { const n = g.getAttribute('position').count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = b; sw[i * 4] = 1; } g.translate(at[b].x, at[b].y, at[b].z); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; });
  });
}

export interface Look { vx: number; vz: number; vy: number; yaw: number; pitch: number; crouch: boolean; jet: boolean; air: boolean; aim: boolean; reload: number /* 0..1, 0 = no */; gun: GunId | null }
const v = Array.from({ length: 8 }, () => new THREE.Vector3()), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export class Body {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; hold = new THREE.Group(); gun: THREE.Mesh; mat: THREE.MeshLambertMaterial;
  private walk = Math.random() * 6; private low = 0; private fly = 0; private legYaw = 0; private kick = 0; private hop = 0; private mode = 0; private shown: GunId | null = null; private fallT = 0; private limbs: number[] = [];
  constructor(tint: string, readonly robot = false) {
    this.mat = skin(tint); this.bones = REST.map(([, o]) => { const b = new THREE.Bone(); b.position.set(...o); return b; }); REST.forEach(([p], i) => p >= 0 && this.bones[p].add(this.bones[i]));
    this.mesh = new THREE.SkinnedMesh(bodyShape(robot), this.mat); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.frustumCulled = false; this.root.add(this.mesh, this.hold); if (robot) this.root.scale.setScalar(1.14);
    this.gun = new THREE.Mesh(gunShape('pistol'), this.mat); this.hold.add(this.gun);
  }
  get tint() { return this.mat.userData.tint.value as THREE.Color; }
  shot(k: number) { this.kick = Math.min(1.3, this.kick + 0.35 + k * 0.12); }
  hurt() { this.mat.userData.flash.value = 1; }
  /** Falls down for good. The caller moves the root with the physics. */
  fall() { this.mode = 1; this.fallT = 0; this.limbs = Array.from({ length: 12 }, () => (Math.random() - 0.5) * 2); this.gun.visible = false; }
  stand() { this.mode = 0; this.mesh.position.set(0, 0, 0); }
  muzzle(out: THREE.Vector3) { const h = HANDS[this.shown ?? 'pistol']; out.set(0, h.up, h.tip); return this.gun.localToWorld(out); }
  nozzle(side: number, out: THREE.Vector3) { return this.bones[CHEST].localToWorld(out.set(side * 0.105, -0.03, -0.26)); }
  headAt(out: THREE.Vector3) { return this.bones[HEAD].localToWorld(out.set(0, 0.55, 0)); }
  update(dt: number, s: Look) {
    const B = this.bones, u = this.mat.userData; u.flash.value = Math.max(0, u.flash.value - dt * 6);
    if (this.mode) { this.fallT = Math.min(1, this.fallT + dt * 5); const L = this.limbs, k = this.fallT; this.mesh.position.y = -0.86; [ARM_R, FORE_R, ARM_L, FORE_L, LEG_R, SHIN_R, LEG_L, SHIN_L].forEach((b, i) => B[b].quaternion.slerp(qa.setFromEuler(new THREE.Euler((i % 2 ? (b > FORE_L ? 0.5 : -0.5) : 0) + L[i], 0, i % 2 ? 0 : L[i + 2] * 0.7)), k * 0.2)); B[HEAD].rotation.x = damp(B[HEAD].rotation.x, L[10] * 0.5, 6, dt); B[CHEST].rotation.set(L[11] * 0.2, 0, 0); return; }
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), fwd = s.vx * sin + s.vz * cos, side = s.vx * cos - s.vz * sin, sp = Math.hypot(fwd, side), back = fwd < -0.4;
    this.root.rotation.y = s.yaw; this.low = damp(this.low, s.crouch ? 1 : 0, 14, dt); this.fly = damp(this.fly, s.air ? 1 : 0, s.air ? 12 : 16, dt); this.kick = damp(this.kick, 0, 16, dt); this.hop += dt;
    const want = sp > 0.4 ? Math.atan2(back ? -side : side, Math.abs(fwd) + 0.001) : 0; this.legYaw = damp(this.legYaw, Math.max(-1.1, Math.min(1.1, want)), 12, dt);
    this.walk += dt * (back ? -1 : 1) * (2.6 + sp * 1.55) * (sp > 0.3 ? 1 : 0); const run = Math.min(1, sp / 5) * (1 - this.fly), a = Math.sin(this.walk), amp = (0.34 + 0.42 * Math.min(1, sp / 8)) * run, low = this.low, fly = this.fly, idle = Math.sin(this.hop * 2.1) * 0.008 * (1 - run);
    B[HIPS].position.y = 0.86 - low * 0.4 - run * 0.035 + Math.abs(Math.cos(this.walk)) * 0.055 * run + idle; B[HIPS].rotation.set(fly * Math.max(-0.35, Math.min(0.45, fwd * 0.05)) + run * 0.07 * (back ? -1 : 1), this.legYaw * (1 - fly * 0.6), fly * Math.max(-0.35, Math.min(0.35, -side * 0.045)));
    for (const [hip, knee, q] of [[LEG_R, SHIN_R, 1], [LEG_L, SHIN_L, -1]] as const) { const sw = a * q, lift = Math.max(0, Math.cos(this.walk) * q); B[hip].rotation.x = -sw * amp - low * 1.32 + fly * (0.18 + 0.12 * q); B[hip].rotation.z = q * -0.03; B[knee].rotation.x = Math.max(0, (lift * 1.05 + 0.12) * run + low * 1.95 + fly * (0.5 + 0.18 * q + Math.sin(this.hop * 9 + q) * 0.04)); }
    // The upper body always looks where the gun points
    const lean = -s.pitch * 0.5, turn = s.gun ? (s.gun === 'pistol' ? 0.22 : 0.42) : 0; B[CHEST].rotation.set(lean - B[HIPS].rotation.x * 0.8 + low * 0.22, -B[HIPS].rotation.y - turn, -B[HIPS].rotation.z * 0.7); B[HEAD].rotation.set(-s.pitch * 0.42 - low * 0.2, turn, 0);
    if (s.gun !== this.shown) { this.shown = s.gun; this.gun.visible = !!s.gun; if (s.gun) this.gun.geometry = gunShape(s.gun); }
    const sh = 1.33 - low * 0.42 + (B[HIPS].position.y - 0.86 + low * 0.4), big = s.gun === 'rocket', small = s.gun === 'pistol', out = small ? 0.42 : big ? 0.06 : 0.17, rl = s.reload > 0 ? Math.sin(Math.min(1, s.reload) * Math.PI) : 0, carry = s.aim ? 0 : 1;
    this.hold.position.set(small ? -0.2 : big ? -0.27 : -0.25, sh - (big ? -0.02 : 0.05) - carry * 0.03, 0); this.hold.rotation.set(-s.pitch + rl * 0.5, carry * (small ? 0 : 0.05), rl * 0.35); this.gun.position.set(0, big ? -0.02 : 0, out - this.kick * 0.085); this.gun.rotation.set(-this.kick * 0.1, 0, 0);
    this.root.updateMatrixWorld(true);
    const h = HANDS[s.gun ?? 'pistol'];
    if (s.gun) { this.arm(ARM_R, FORE_R, v[0].set(0, -0.05, -0.03), -1); v[1].set(...h.left); if (rl > 0.05) v[1].lerp(v[2].set(0.1, -0.3, 0.12), rl); this.arm(ARM_L, FORE_L, v[1], 1); }
    else for (const [arm, fore, q] of [[ARM_R, FORE_R, 1], [ARM_L, FORE_L, -1]] as const) { B[arm].rotation.set(a * q * amp * 1.2 - 0.15 + fly * 0.3, 0, q * -0.18 - fly * q * 0.5); B[fore].rotation.set(-0.5 - run * 0.5, 0, 0); }
  }
  /** Bends an arm so that the hand reaches a point on the gun. */
  private arm(up: number, low: number, at: THREE.Vector3, side: number) {
    const chest = this.bones[CHEST], S = v[3].copy(this.bones[up].position), T = chest.worldToLocal(this.gun.localToWorld(v[4].copy(at))), D = T.sub(S); let d = D.length(); const m = UP + LOW - 0.004; if (d > m) { D.multiplyScalar(m / d); d = m; } D.normalize();
    const ca = (UP * UP + d * d - LOW * LOW) / (2 * UP * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), P = v[5].set(side * 0.75, -1, -0.25); P.addScaledVector(D, -P.dot(D)).normalize();
    const E = v[6].copy(D).multiplyScalar(ca).addScaledVector(P, sa).normalize(); this.bones[up].quaternion.copy(qa.setFromUnitVectors(DOWN, E)); const F = v[7].copy(D).multiplyScalar(d).addScaledVector(E, -UP).normalize(); this.bones[low].quaternion.copy(qa.invert()).multiply(qb.setFromUnitVectors(DOWN, F));
  }
  free() { this.mat.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
