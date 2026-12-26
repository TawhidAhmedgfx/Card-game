import { LIGHT, lightBy, ONE, ONE_LIGHT } from './lite'; import { BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial, MeshStandardMaterial, Sphere, Vector3, Vector4, type Material } from 'three';
import { open } from './pack';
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
  const old = mats[+Q.pbr]; if (old) return old; const m = Q.pbr ? new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 }) : new MeshLambertMaterial({ vertexColors: true });
  if (!Q.pbr) { m.onBeforeCompile = s => { s.uniforms.uLit = uLit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uLit; attribute vec4 surf; attribute float wear;').replace(LIGHT, `${ONE_LIGHT} { vec3 c = pow(vColor.rgb, vec3(2.2)); float kind = surf.z * 255. / 60.; vColor.rgb = kind < .5 ? mix(c, vec3(.42, .42, .43), wear * .4 * step(surf.y, .95)) : c * (1. + .15 * wear); /* bright metal mirrors the sky */ dzSky *= 1. + surf.y * .5; }`); }; m.customProgramCacheKey = () => 'gunl'; return mats[0] = m; }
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
export type Fit = { sight?: string; muzzle?: string; grip?: boolean; mag?: boolean };
/** One weapon in the world. Its points are stored as shares of 1.2 metres, so the group inside is scaled. */
export class Gun extends Group {
  parts: Record<string, Mesh> = {}; meta: GunMeta; box = new Group(); lod = 0;
  constructor(public kind: string, public fit: Fit = {}, lod = 0) {
    super(); const id = kind; this.meta = gunMeta(id); this.box.scale.setScalar(1.2); this.add(this.box); this.lod = lod;
    for (const p of Object.keys(head![id]!.parts)) { const m = new Mesh(part(id, p, lod), gunMaterial()); m.castShadow = Q.shadows > 0; m.receiveShadow = true; this.parts[p] = m; this.box.add(m); }
    const t = this.meta.top, put = (n: string, x: number, y: number, z: number) => { const m = new Mesh(part(n, 'body', lod), gunMaterial()); m.position.set(x / 1.2, y / 1.2, z / 1.2); m.castShadow = Q.shadows > 0; this.box.add(m); this.parts[n] = m; };
    if (fit.sight && t) put(fit.sight, t[0], t[1], t[2] + (fit.sight === 'reddot' ? 0.02 : 0.03)); if (fit.muzzle && this.meta.muzzle) put('silencer', ...this.meta.muzzle); if (fit.grip && this.meta.fore) put('foregrip', 0, this.meta.fore[1] - 0.012, this.meta.fore[2]); if (fit.mag && this.parts.mag) { this.parts.mag.scale.y = 1.22; }
  }
  /** the light where the weapon is: sky, sun, bounce, lamps */
  lit(v: Vector4) { lightBy(this, v); }
  detail(l: number) { if (l === this.lod) return; this.lod = l; for (const [p, m] of Object.entries(this.parts)) m.geometry = head![this.kind]!.parts[p] ? part(this.kind, p, l) : part(p, 'body', l); }
  /** height and place of the eye when looking through the sights */
  eye(o: Vector3) { const t = this.meta.top ?? [0, 0.1, 0], s = this.fit.sight; return s ? o.set(0, t[1] + (gunMeta(s).eye ?? 0.03), t[2]) : o.set(...(this.meta.sight ?? [0, 0.12, 0]) as P3); }
}
