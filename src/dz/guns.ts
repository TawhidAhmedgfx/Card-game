import { LIGHT, lightBy, ONE, ONE_LIGHT } from './lite'; import { BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial, MeshStandardMaterial, Sphere, Vector3, Vector4, type Material } from 'three';
import { open, onGround } from './pack';
import { Q } from './quality';

/** Weapons and fittings. Gun space: grip at the origin, +Z along the barrel. Parts that move (mag, bolt, pin) are meshes of their own. */
type P3 = [number, number, number];
export type GunMeta = { muzzle?: P3; port?: P3; fore?: P3; mag?: P3; sight?: P3; top?: P3; stock?: number; big?: number; melee?: number; bomb?: number; fit?: number; eye?: number; bolt?: number };
type Raw = { meta: GunMeta; parts: Record<string, { v: number; p: number; n: number; c: number; s: number; i: [number, number]; c0: [number, number] }> };
let head: Record<string, Raw> | null = null, src: { at: number; buf: ArrayBuffer }; const geo = new Map<string, BufferGeometry>(); const mats: (Material | undefined)[] = [];
export async function loadGuns() { if (head) return; const o = await open<Record<string, Raw>>('guns.bin.gz'); head = o.head; src = o; }
export const gunMeta = (n: string) => head![n]!.meta;
/** Bare metal shows at the edges; wood gets a grain, plastic a fine roughness. All without pictures. */
const uLit = ONE;
export function gunMaterial() {
  const old = mats[Q.pbr ? 1 : onGround() ? 2 : 0]; if (old) return old; const m = Q.pbr ? new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 }) : new MeshLambertMaterial({ vertexColors: true });
  if (!Q.pbr) { const real = !!onGround(); m.onBeforeCompile = s => { s.uniforms.uLit = uLit; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec4 uLit; attribute vec4 surf; attribute float wear;${real ? ' uniform vec3 dzSunC; varying vec3 vGun, vShine; varying vec2 vKind;' : ''}`)
      .replace(LIGHT, `${ONE_LIGHT} { vec3 c = pow(vColor.rgb, vec3(2.2)); float kind = surf.z * 255. / 60.; ${real ? `c *= kind < .5 ? .15 : kind < 1.5 ? .5 : .4; ` : ''}vColor.rgb = kind < .5 ? mix(c, vec3(${real ? '.16, .16, .165' : '.42, .42, .43'}), wear * .4 * step(surf.y, .95)) : c * (1. + .15 * wear); /* bright metal mirrors the sky */ dzSky *= 1. + surf.y * .5;
      ${real ? '/* gunmetal: the sun and the sky glide over it when it moves */ vGun = position * 1.2; vKind = vec2(kind, surf.x); vec3 e = normalize(vViewPosition), sun = normalize((viewMatrix * vec4(dzSunD, 0.)).xyz); float g = 1. - surf.x, f = pow(1. - max(dot(dzV, e), 0.), 4.), r = max(dot(reflect(-e, dzV), sun), 0.); vShine = dzSunC * uLit.y * pow(r, 10. + 50. * g) * (.10 + .5 * g) * (kind < .5 ? 1. : .3) + vec3(.55, .62, .72) * uLit.x * (.02 + .26 * f + .06 * smoothstep(.1, .9, reflect(-e, dzV).y)) * (kind < .5 ? .75 : .22);' : ''} }`);
      if (real) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGun, vShine; varying vec2 vKind; float h1(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n1(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n{ float near = 1. - smoothstep(1.2, 3., vViewPosition.z); if (near > 0.) { float a = n1(vGun * 60.), k; if (vKind.x > .5 && vKind.x < 1.5) k = .55 + .9 * n1(vec3(vGun.x * 190., vGun.y * 300., vGun.z * 14.)) * (.7 + .6 * a); else k = .80 + .28 * a + .14 * n1(vGun * 520.); diffuseColor.rgb *= mix(1., k, near); } totalEmissiveRadiance += vShine * RECIPROCAL_PI; }`); };
    m.customProgramCacheKey = () => real ? 'gunr' : 'gunl'; return mats[real ? 2 : 0] = m; }
  m.onBeforeCompile = s => { s.uniforms.uLit = uLit;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; attribute float wear; varying vec4 vS; varying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = vec4(surf.xyz, wear); vG = position * 1.2;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vS; varying vec3 vG; uniform vec4 uLit; float h1(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n1(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gR, gM;`).replace('#include <color_fragment>', `vec3 C = pow(vColor.rgb, vec3(2.2)); float kind = vS.z * 255. / 60.; gR = vS.x; gM = vS.y; float a = n1(vG * 42.), b = n1(vG * 420.);
if (kind > .5 && kind < 1.5) { float g = n1(vec3(vG.x * 160., vG.y * 260., vG.z * 16.)); C *= .62 + .75 * g; C *= .85 + .3 * a; gR = mix(gR, .75, g * .5); }
else if (kind > 1.5 && kind < 2.5) { C *= .85 + .3 * b; gR = clamp(gR + (b - .5) * .2, 0., 1.); }
else { C *= .82 + .36 * a; gR = clamp(gR + (a - .5) * .3, .12, 1.); }
float w = vS.w * smoothstep(.38, .62, a * .55 + b * .45) * step(gM, .95); if (kind < .5) { C = mix(C, vec3(.42, .42, .43), w * .75); gR = mix(gR, .3, w); } else C = mix(C, C * 1.5 + .02, w * .5);
diffuseColor.rgb *= C;`).replace('float roughnessFactor = roughness;', 'float roughnessFactor = gR;').replace('float metalnessFactor = metalness;', 'float metalnessFactor = gM;').replace('#include <lights_fragment_begin>', 'dzSky = uLit.x; dzSpec = .15 + .85 * uLit.x; dzSunB = uLit.y; dzAdd = dzTone[0] * uLit.z + vec3(1., .66, .34) * uLit.w + dzTone[1] * DZRIM;\n#include <lights_fragment_begin>');
  };
  return mats[1] = m;
}
export function part(n: string, p: string, lod = 0) {
  const k = `${n}:${p}:${lod}`, old = geo.get(k); if (old) return old; const r = head![n]!.parts[p]!, g = new BufferGeometry(), base = geo.get(`${n}:${p}:0`), { at, buf } = src;
  if (base) for (const [x, a] of Object.entries(base.attributes)) g.setAttribute(x, a);
  else {
    const c = new Uint8Array(buf, at + r.c, r.v * 4), rgb = new Uint8Array(r.v * 4), w = new Uint8Array(r.v); for (let i = 0; i < r.v; i++) { rgb[i * 4] = c[i * 4]!; rgb[i * 4 + 1] = c[i * 4 + 1]!; rgb[i * 4 + 2] = c[i * 4 + 2]!; rgb[i * 4 + 3] = 255; w[i] = c[i * 4 + 3]!; }
    g.setAttribute('position', new BufferAttribute(new Int16Array(buf, at + r.p, r.v * 4), 4, true)); g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, at + r.n, r.v * 4), 4, true)); g.setAttribute('color', new BufferAttribute(rgb, 4, true)); g.setAttribute('wear', new BufferAttribute(w, 1, true)); g.setAttribute('surf', new BufferAttribute(new Uint8Array(buf, at + r.s, r.v * 4), 4, true));
  }
  g.setIndex(new BufferAttribute(new Uint16Array(buf, at + r.i[lod]!, r.c0[lod]), 1)); g.boundingSphere = new Sphere(new Vector3(0, 0, 0.12), 0.6); geo.set(k, g); return g;
}
/** the simple shape of a weapon with all that is on it, as one piece: for the ground, for people far away, and for weak phones */
function whole(list: { g: BufferGeometry; at: [number, number, number]; sy: number }[]) {
  const n = list.reduce((a, x) => a + x.g.index!.count, 0), ix = new Uint16Array(n), P: number[] = [], N: number[] = [], C: number[] = [], S: number[] = [], w: number[] = []; let at = 0, v = 0; const cl = (x: number) => Math.max(-32767, Math.min(32767, Math.round(x)));
  for (const { g, at: o, sy } of list) { const A = (k: string) => (g.getAttribute(k) as BufferAttribute).array, p = A('position'), q = A('normal'), c = A('color'), s = A('surf'), e = A('wear'), I = g.index!.array, to = new Map<number, number>(); for (let i = 0; i < I.length; i++) { const k = I[i]!; let j = to.get(k); if (j === undefined) { to.set(k, j = v++); P.push(cl(p[k * 4]! + o[0] * 32767), cl(p[k * 4 + 1]! * sy + o[1] * 32767), cl(p[k * 4 + 2]! + o[2] * 32767), 0); for (let d = 0; d < 4; d++) { N.push(q[k * 4 + d]!); C.push(c[k * 4 + d]!); S.push(s[k * 4 + d]!); } w.push(e[k]!); } ix[at++] = j; } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Int16Array(P), 4, true)); g.setAttribute('normal', new BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('color', new BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('surf', new BufferAttribute(new Uint8Array(S), 4, true)); g.setAttribute('wear', new BufferAttribute(new Uint8Array(w), 1, true)); g.setIndex(new BufferAttribute(ix, 1)); g.boundingSphere = new Sphere(new Vector3(0, 0, 0.12), 0.6); return g;
}
export type Fit = { sight?: string; muzzle?: string; grip?: boolean; mag?: boolean };
/** One weapon in the world. Its points are stored as shares of 1.2 metres, so the group inside is scaled. */
export class Gun extends Group {
  parts: Record<string, Mesh> = {}; meta: GunMeta; box = new Group(); lod = 0;
  constructor(public kind: string, public fit: Fit = {}, lod = 0) {
    super(); const id = kind; this.meta = gunMeta(id); this.box.scale.setScalar(1.2); this.add(this.box); this.lod = lod; if (lod > 1) { this.simple(); return; } this.build(); }
  private one: Mesh | null = null; /** everything as one piece */ private simple() { const id = this.kind, f = this.fit, k = `${id}:one:${f.sight ?? ''}${f.muzzle ? 'm' : ''}${f.grip ? 'g' : ''}${f.mag ? 'l' : ''}`; let g = geo.get(k); if (!g) { const l: { g: BufferGeometry; at: [number, number, number]; sy: number }[] = Object.keys(head![id]!.parts).map(p => ({ g: part(id, p, 1), at: [0, 0, 0], sy: p === 'mag' && f.mag ? 1.22 : 1 })), t = this.meta.top, put = (n: string, x: number, y: number, z: number) => { l.push({ g: part(n, 'body', 1), at: [x / 1.2, y / 1.2, z / 1.2], sy: 1 }); }; if (f.sight && t) put(f.sight, t[0], t[1], t[2] + (f.sight === 'reddot' ? 0.02 : 0.03)); if (f.muzzle && this.meta.muzzle) put('silencer', ...this.meta.muzzle); if (f.grip && this.meta.fore) put('foregrip', 0, this.meta.fore[1] - 0.012, this.meta.fore[2]); geo.set(k, g = whole(l)); } const m = this.one ??= new Mesh(g, gunMaterial()); m.castShadow = Q.shadows > 0; m.receiveShadow = true; if (!m.parent) this.box.add(m); }
  private build() { const id = this.kind, fit = this.fit, lod = Math.min(1, this.lod);
    for (const p of Object.keys(head![id]!.parts)) { const m = new Mesh(part(id, p, lod), gunMaterial()); m.castShadow = Q.shadows > 0; m.receiveShadow = true; this.parts[p] = m; this.box.add(m); }
    const t = this.meta.top, put = (n: string, x: number, y: number, z: number) => { const m = new Mesh(part(n, 'body', lod), gunMaterial()); m.position.set(x / 1.2, y / 1.2, z / 1.2); m.castShadow = Q.shadows > 0; this.box.add(m); this.parts[n] = m; };
    if (fit.sight && t) put(fit.sight, t[0], t[1], t[2] + (fit.sight === 'reddot' ? 0.02 : 0.03)); if (fit.muzzle && this.meta.muzzle) put('silencer', ...this.meta.muzzle); if (fit.grip && this.meta.fore) put('foregrip', 0, this.meta.fore[1] - 0.012, this.meta.fore[2]); if (fit.mag && this.parts.mag) { this.parts.mag.scale.y = 1.22; }
  }
  /** the light where the weapon is: sky, sun, bounce, lamps */
  lit(v: Vector4) { this.light = v; lightBy(this, v); } private light: Vector4 | null = null;
/** 0: all parts, full; 1: all parts, simple; 2: one piece */ detail(l: number) { if (l === this.lod) return; this.lod = l; if (l > 1) this.simple(); else if (!Object.keys(this.parts).length) this.build(); else for (const [p, m] of Object.entries(this.parts)) m.geometry = head![this.kind]!.parts[p] ? part(this.kind, p, l) : part(p, 'body', l); if (this.one) this.one.visible = l > 1; for (const m of Object.values(this.parts)) m.visible = l < 2; if (this.light) lightBy(this, this.light); }
  /** height and place of the eye when looking through the sights */
  eye(o: Vector3) { const t = this.meta.top ?? [0, 0.1, 0], s = this.fit.sight; return s ? o.set(0, t[1] + (gunMeta(s).eye ?? 0.03), t[2]) : o.set(...(this.meta.sight ?? [0, 0.12, 0]) as P3); }
}
