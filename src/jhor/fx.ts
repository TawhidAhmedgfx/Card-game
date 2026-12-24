// Fire, smoke, sparks, tracers, bullet marks. Particles are moved by the graphics chip itself, so thousands cost almost nothing.
import * as THREE from 'three';

const VS = `attribute vec3 vel; attribute vec4 life; attribute vec4 look; attribute vec3 tone; uniform float now, size; varying vec3 vC; varying float vA; varying float vK;
void main(){ float t = now - life.x, k = t / life.y; if (t < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
 float dr = max(life.z, .001); vec3 p = position + vel * (1. - exp(-dr * t)) / dr; p.y += .5 * life.w * t * t; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
 gl_PointSize = min(size * mix(look.x, look.y, 1. - (1. - k) * (1. - k)) / max(.3, -m.z), 700.); vC = tone; vA = look.z * smoothstep(0., .08, k) * (1. - k) * (1. - k * .4) * smoothstep(.3, 1.2, -m.z); vK = look.w + k * .001; }`;
const FS = (add: boolean) => `varying vec3 vC; varying float vA; varying float vK; uniform sampler2D uNoise;
void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (r > 1.) discard; ${add ? 'float a = pow(1. - r, 1.7); gl_FragColor = vec4(vC * (1. + a), a * vA);' : 'float n = texture2D(uNoise, q * .3 + vK * 17.3).r; float a = smoothstep(1., .35, r + (n - .5) * .7); gl_FragColor = vec4(vC * (.72 + n * .5 - q.y * .35), a * vA);'}
#include <colorspace_fragment>
}`;
class Cloud {
  points: THREE.Points; private i = 0; private g = new THREE.BufferGeometry(); private a: Record<string, THREE.BufferAttribute> = {}; private lo = 1e9; private hi = -1; mat: THREE.ShaderMaterial;
  constructor(readonly n: number, add: boolean, noise: THREE.Texture) {
    for (const [k, s] of [['position', 3], ['vel', 3], ['life', 4], ['look', 4], ['tone', 3]] as const) { const b = new THREE.BufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); this.a[k] = b; this.g.setAttribute(k, b); }
    (this.a.life.array as Float32Array).fill(-99); this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS(add), transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { now: { value: 0 }, size: { value: 500 }, uNoise: { value: noise } } });
    this.points = new THREE.Points(this.g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = add ? 3 : 2;
  }
  put(x: number, y: number, z: number, vx: number, vy: number, vz: number, born: number, life: number, drag: number, fall: number, s0: number, s1: number, alpha: number, c: THREE.Color) {
    const i = this.i; this.i = (i + 1) % this.n; this.a.position.setXYZ(i, x, y, z); this.a.vel.setXYZ(i, vx, vy, vz); this.a.life.setXYZW(i, born, life, drag, fall); this.a.look.setXYZW(i, s0, s1, alpha, Math.random()); this.a.tone.setXYZ(i, c.r, c.g, c.b); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush() { if (this.hi < 0) return; for (const k in this.a) { const b = this.a[k]; b.clearUpdateRanges(); b.addUpdateRange(this.lo * b.itemSize, (this.hi - this.lo + 1) * b.itemSize); b.needsUpdate = true; } this.lo = 1e9; this.hi = -1; }
}
const R = (a: number, b = -a) => a + Math.random() * (b - a), hot = new THREE.Color(1, 0.72, 0.3), fire = new THREE.Color(1, 0.36, 0.08), white = new THREE.Color(1, 0.95, 0.85), grey = new THREE.Color(0.2, 0.19, 0.19), dust = new THREE.Color(0.55, 0.49, 0.4), mist = new THREE.Color(0.78, 0.82, 0.87), blue = new THREE.Color(0.35, 0.8, 1), red = new THREE.Color(1, 0.18, 0.25);
export class Fx {
  now = 0; glow: Cloud; smoke: Cloud; private trails: { m: THREE.Mesh; until: number; from: THREE.Vector3; to: THREE.Vector3; born: number }[] = []; private marks: THREE.InstancedMesh; private mi = 0; private rings: { m: THREE.Mesh; born: number; r: number }[] = [];
  flash = new THREE.PointLight(0xffb050, 0, 14, 1.6); private flashK = 0; private clouds: { p: THREE.Vector3; until: number; next: number }[] = []; private tmp = new THREE.Object3D(); private fine: number;
  constructor(private scene: THREE.Scene, noise: THREE.Texture, fine: boolean) {
    this.fine = fine ? 1 : 0.6; this.glow = new Cloud(1100, true, noise); this.smoke = new Cloud(700, false, noise); scene.add(this.smoke.points, this.glow.points, this.flash);
    const line = new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, 0.5); for (let i = 0; i < 44; i++) { const m = new THREE.Mesh(line, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); this.trails.push({ m, until: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), born: 0 }); }
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.055, 8), new THREE.MeshBasicMaterial({ color: 0x15120f, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 70); this.marks.frustumCulled = false; this.tmp.scale.setScalar(0); this.tmp.updateMatrix(); for (let i = 0; i < 70; i++) this.marks.setMatrixAt(i, this.tmp.matrix); this.tmp.scale.setScalar(1); scene.add(this.marks);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float a; varying vec3 n, v; void main(){ gl_FragColor = vec4(1., .74, .42, pow(1. - abs(dot(normalize(n), normalize(v))), 3.) * a); }' })); m.visible = false; scene.add(m); this.rings.push({ m, born: -9, r: 1 }); }
  }
  muzzle(p: THREE.Vector3, d: THREE.Vector3, big: number) { for (let i = 0; i < 3; i++) this.glow.put(p.x, p.y, p.z, d.x * (4 + i * 5), d.y * (4 + i * 5), d.z * (4 + i * 5), this.now, 0.06 + i * 0.012, 6, 0, 0.32 * big, 0.12 * big, 0.95, i ? hot : white); if (Math.random() < 0.6) this.smoke.put(p.x, p.y, p.z, d.x * 1.4 + R(0.3), 0.5, d.z * 1.4 + R(0.3), this.now, 0.5, 2, 0.4, 0.08, 0.5 * big, 0.16, mist); this.light(p, 0xffb050, 9 * big, 9); }
  light(p: THREE.Vector3, c: number, power: number, reach: number) { if (power < this.flash.intensity) return; this.flash.position.copy(p); this.flash.color.set(c); this.flash.intensity = power; this.flash.distance = reach; this.flashK = 16; }
  tracer(from: THREE.Vector3, to: THREE.Vector3, thick = 1) { const t = this.trails.reduce((a, b) => (a.until < b.until ? a : b)); t.from.copy(from); t.to.copy(to); t.born = this.now; t.until = this.now + 0.11 * thick; t.m.scale.set(thick, thick, 1); t.m.visible = true; }
  impact(p: THREE.Vector3, n: THREE.Vector3, mark = true) {
    for (let i = 0; i < 5 * this.fine; i++) this.glow.put(p.x, p.y, p.z, n.x * R(1, 5) + R(2.4), n.y * R(1, 5) + R(2.4), n.z * R(1, 5) + R(2.4), this.now, R(0.12, 0.3), 1, -12, 0.06, 0.02, 1, hot); this.smoke.put(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05, n.x * 1.1, n.y * 1.1 + 0.3, n.z * 1.1, this.now, 0.55, 2.4, 0, 0.1, 0.55, 0.42, dust);
    if (mark) { const o = this.tmp; o.position.copy(p).addScaledVector(n, 0.012); o.lookAt(o.position.x + n.x, o.position.y + n.y, o.position.z + n.z); o.updateMatrix(); this.marks.setMatrixAt(this.mi, o.matrix); this.mi = (this.mi + 1) % 70; this.marks.instanceMatrix.needsUpdate = true; }
  }
  struck(p: THREE.Vector3, robot: boolean) { for (let i = 0; i < 7; i++) this.glow.put(p.x, p.y, p.z, R(3), R(-1, 3.4), R(3), this.now, R(0.16, 0.36), 1.5, -10, 0.09, 0.02, 1, robot ? hot : red); }
  puff(p: THREE.Vector3) { for (let i = 0; i < 6; i++) { const a = i * 1.05; this.smoke.put(p.x + Math.sin(a) * 0.2, p.y + 0.08, p.z + Math.cos(a) * 0.2, Math.sin(a) * 2, 0.35, Math.cos(a) * 2, this.now, 0.5, 3.6, 0, 0.16, 0.62, 0.36, dust); } }
  jet(p: THREE.Vector3, v: THREE.Vector3) { this.glow.put(p.x, p.y, p.z, v.x * 0.55 + R(0.35), v.y * 0.4 - 5.6, v.z * 0.55 + R(0.35), this.now, 0.17, 2.2, 0, 0.27, 0.05, 0.9, blue); this.glow.put(p.x, p.y, p.z, v.x * 0.5 + R(0.6), v.y * 0.4 - 4.2, v.z * 0.5 + R(0.6), this.now, 0.24, 2.2, 0, 0.2, 0.08, 0.75, fire); if (Math.random() < 0.4) this.smoke.put(p.x, p.y - 0.5, p.z, v.x * 0.3 + R(0.5), -2, v.z * 0.3 + R(0.5), this.now, 0.9, 1.9, 0.6, 0.16, 0.9, 0.17, mist); }
  boom(p: THREE.Vector3, r: number) {
    const f = this.fine; this.glow.put(p.x, p.y + 0.3, p.z, 0, 0, 0, this.now, 0.16, 1, 0, r * 0.7, r * 1.25, 1, white);
    for (let i = 0; i < 30 * f; i++) { const a = R(0, 6.28), u = R(-0.1, 1), k = Math.sqrt(1 - u * u), s = R(3, 14); this.glow.put(p.x, p.y + 0.3, p.z, Math.sin(a) * k * s, u * s, Math.cos(a) * k * s, this.now, R(0.32, 0.75), 3.4, 0, r * 0.46, r * 0.16, 0.5, Math.random() < 0.25 ? hot : fire); }
    for (let i = 0; i < 26 * f; i++) { const a = R(0, 6.28), s = R(6, 20); this.glow.put(p.x, p.y + 0.3, p.z, Math.sin(a) * s, R(4, 15), Math.cos(a) * s, this.now, R(0.5, 1.1), 0.7, -20, 0.13, 0.03, 1, hot); }
    for (let i = 0; i < 16 * f; i++) { const a = R(0, 6.28), s = R(1, 6); this.smoke.put(p.x + Math.sin(a) * 0.4, p.y + 0.4, p.z + Math.cos(a) * 0.4, Math.sin(a) * s, R(1, 6), Math.cos(a) * s, this.now + R(0.02, 0.1), R(1, 2.2), 2.3, 0.7, r * 0.22, r * 0.62, 0.62, Math.random() < 0.6 ? grey : dust); }
    const q = this.rings.reduce((a, b) => (a.born < b.born ? a : b)); q.born = this.now; q.r = r; q.m.position.copy(p); q.m.visible = true; this.light(new THREE.Vector3(p.x, p.y + 1, p.z), 0xff9a40, 70, r * 4);
  }
  /** A smoke bomb: a cloud that stands for a while. */
  veil(p: THREE.Vector3, secs: number) { this.clouds.push({ p: p.clone(), until: this.now + secs - 3, next: 0 }); }
  inVeil(p: THREE.Vector3) { return this.clouds.some(c => c.until + 2 > this.now && c.p.distanceTo(p) < 3.2); }
  trail(p: THREE.Vector3) { this.glow.put(p.x, p.y, p.z, R(0.6), R(0.6), R(0.6), this.now, 0.2, 1, 0, 0.42, 0.08, 1, hot); this.smoke.put(p.x, p.y, p.z, R(0.4), R(0.4), R(0.4), this.now, 1.1, 1, 0.2, 0.2, 0.95, 0.42, mist); }
  rise(p: THREE.Vector3, c: THREE.Color) { for (let i = 0; i < 34; i++) { const a = (i / 34) * 12.57; this.glow.put(p.x + Math.sin(a) * 0.65, p.y + i * 0.02, p.z + Math.cos(a) * 0.65, 0, R(1.2, 4), 0, this.now + i * 0.006, 0.9, 1.4, 0, 0.2, 0.03, 0.95, c); } }
  update(dt: number, h: number) {
    this.now += dt; for (const c of [this.glow, this.smoke]) { c.mat.uniforms.now.value = this.now; c.mat.uniforms.size.value = h; c.flush(); }
    this.flash.intensity *= Math.exp(-this.flashK * dt); if (this.flash.intensity < 0.02) this.flash.intensity = 0;
    for (const t of this.trails) { if (!t.m.visible) continue; const k = (this.now - t.born) / (t.until - t.born); if (k >= 1) { t.m.visible = false; continue; } const L = t.from.distanceTo(t.to), a = Math.max(0, k * 1.25 - 0.3) * L, b = Math.min(L, (k * 1.6 + 0.18) * L); t.m.position.lerpVectors(t.from, t.to, L ? a / L : 0); t.m.lookAt(t.to); t.m.scale.z = Math.max(0.05, b - a); (t.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k * 0.6); }
    for (const q of this.rings) { if (!q.m.visible) continue; const k = (this.now - q.born) / 0.28; if (k >= 1) { q.m.visible = false; continue; } q.m.scale.setScalar(q.r * (0.25 + 0.85 * Math.sqrt(k))); (q.m.material as THREE.ShaderMaterial).uniforms.a.value = 0.8 * (1 - k); }
    for (const c of this.clouds) if (this.now < c.until && this.now >= c.next) { c.next = this.now + 0.11 / this.fine; const a = R(0, 6.28), s = R(0.4, 3); this.smoke.put(c.p.x + Math.sin(a) * 0.3, c.p.y + 0.3, c.p.z + Math.cos(a) * 0.3, Math.sin(a) * s, R(0.4, 2), Math.cos(a) * s, this.now, R(3, 4.6), 1.1, 0.02, 1, 5.2, 0.86, mist); }
    this.clouds = this.clouds.filter(c => c.until + 4 > this.now);
  }
}
