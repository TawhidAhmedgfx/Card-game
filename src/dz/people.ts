import { BufferAttribute, BufferGeometry, Color, DataTexture, DetachedBindMode, DoubleSide, FloatType, FrontSide, Group, InterleavedBufferAttribute, Matrix4, MeshLambertMaterial, MeshStandardMaterial, RGBAFormat, ShaderChunk, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, Vector4, type IUniform, type Material, type Object3D, type Texture } from 'three';
import { open, texture } from './pack';
import { B, Body, N, Pose, REST } from './motion';
import { Q } from './quality';
import { wear } from './wear';

/** Real people: clothes, heads, hair and gear share one skeleton per sex, so everything can be combined. */
type Lod = { i: number; g: [start: number, count: number][] };
type Part = { n: string; sex: 0 | 1; k: 'body' | 'head' | 'hair' | 'gear'; t: string; v: number; p: number; nr: number; u: number; j: number; w: number; lod: Lod[] };
type Look = { sex: 0 | 1; face: string; hair: number; skin: number; top: string; topColor: number; bottom: string; bottomColor: number; gear?: string[]; own?: string[]; zombie?: number };
export type { Look };
let parts: Map<string, Part> | null = null, tones = new Map<string, number[]>(), data: { at: number; buf: ArrayBuffer }; const geos = new Map<string, BufferGeometry>(), pics = new Map<string, Promise<Texture | null>>();
export const PEOPLE = () => parts!;
export async function loadPeople() {
  if (parts) return; const { head, at, buf } = await open<{ parts: Part[]; tex: { n: string; tone: number[] }[] }>('people.bin.gz'); data = { at, buf }; parts = new Map(head.parts.map(p => [`${p.k}:${p.n}`, p])); tones = new Map(head.tex.map(t => [t.n, t.tone])); tones.set('b-fshirt', [0.55, 0.29, 0.18]);  // measured with some of the pink cloth in it
}
/** The points of a part belong to all its uses; only the list of triangles differs. */
function geometry(p: Part, lod: number, from = 0, to = 9) {
  const key = `${p.k}:${p.n}:${lod}:${from}:${to}`, old = geos.get(key); if (old) return old; const g = new BufferGeometry(), { at, buf } = data, first = geos.get(`${p.k}:${p.n}`);
  if (first) for (const [k, a] of Object.entries(first.attributes)) g.setAttribute(k, a as BufferAttribute | InterleavedBufferAttribute);
  else {
    const pos = new Int16Array(buf.slice(at + p.p, at + p.p + p.v * 8)); p.lod[0]!.g.forEach(([s, c], k) => { const ix = new Uint16Array(buf, at + p.lod[0]!.i + s * 2, c); for (const i of ix) pos[i * 4 + 3] = k * 8000; });  // which piece of clothing, for the colours
    g.setAttribute('position', new BufferAttribute(pos, 4, true)); g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, at + p.nr, p.v * 4), 4, true)); g.setAttribute('uv', new BufferAttribute(new Uint16Array(buf, at + p.u, p.v * 2), 2, true)); g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(buf, at + p.j, p.v * 4), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(buf, at + p.w, p.v * 4), 4, true));
    geos.set(`${p.k}:${p.n}`, g.clone());
  }
  const L = p.lod[Math.min(lod, p.lod.length - 1)]!, part = L.g.slice(from, to + 1), s = part[0]?.[0] ?? 0, c = part.reduce((n, x) => n + x[1], 0); g.setIndex(new BufferAttribute(new Uint16Array(buf, at + L.i + s * 2, c), 1)); g.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.5); geos.set(key, g); return g;
}
const picture = (n: string) => { let t = pics.get(n); if (!t) { t = texture(`people/${n}.ktx2`, Q.texSkip).catch(e => { console.error(e); return null; }); pics.set(n, t); } return t; };

/** fetches the pictures of these people before they are shown */
export const preload = (l: Look[]) => { const t = new Set<string>(); for (const k of l) for (const n of [`body:${k.top}`, `body:${k.bottom}`, `head:${k.face}`, `hair:${k.face}`, ...(k.gear ?? []).map(g => `gear:${g}`)]) { const p = parts!.get(n); if (p) { t.add(`${p.t}.c`); if (Q.normals && p.k !== 'hair') t.add(`${p.t}.n`); } } return Promise.all([...t].map(picture)); };
/** how bright the cloth of a picture is (top, trousers); with it any cloth can be dyed in any colour */
const CLOTH: Record<string, [number, number]> = { tee: [0.016, 0.113], panjabi: [0.594, 0.464], camo: [0.042, 0.04], tactical: [0.008, 0.006], vest: [0.026, 0.024], shirt: [0.276, 0.094], sando: [0.024, 0.46], uniform: [0.096, 0.052], heavy: [0.013, 0.012], jacket: [0.042, 0.035], office: [0.295, 0.021], fkameez: [0.12, 0.076], ftank: [0.244, 0.01], fcamo: [0.079, 0.066], ftee: [0.215, 0.053], fjacket: [0.017, 0.039], fhoodie: [0.011, 0.029], fcoat: [0.106, 0.007], fshirt: [0.019, 0.061] };
export const SKINS = [0xe0ac86, 0xc98f66, 0xb07850, 0x96603d, 0x7a4a2e, 0x5a3521], HAIRS = [0x0f0c0a, 0x2a1a12, 0x4a2c1a, 0x6b6660, 0x7a2b18];
const SEG: [number, number, number, number, number][] = [ // body places that can be hurt and bandaged: bone, bone below, from, to, how thick
  [B.head, B.head, 0, 0, 0.13], [B.spine1, B.spine2, -0.6, 1.2, 0.2], [B.armL, B.foreL, 0.38, 0.78, 0.1], [B.armR, B.foreR, 0.38, 0.78, 0.1], [B.foreL, B.handL, 0.2, 0.72, 0.09], [B.foreR, B.handR, 0.2, 0.72, 0.09], [B.thighL, B.calfL, 0.3, 0.66, 0.14], [B.thighR, B.calfR, 0.3, 0.66, 0.14], [B.calfL, B.footL, 0.2, 0.62, 0.12], [B.calfR, B.footR, 0.2, 0.62, 0.12]];
export const HURT_PARTS = SEG.length;
const segs = [0, 1].map(() => ({ a: [] as Vector4[], b: [] as Vector4[] }));
function segments(sex: 0 | 1) {
  const s = segs[sex]!; if (s.a.length) return s; const r = REST[sex]!, P = (i: number) => new Vector3(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]);
  for (const [i, j, f, t, d] of SEG) { const a = P(i), b = i === j ? a.clone().add(new Vector3(0, 0.2, 0)) : P(j), x = i === j ? a.clone().add(new Vector3(0, 0.125, 0.0)) : a.clone().lerp(b, f), y = i === j ? a.clone().add(new Vector3(0, 0.165, 0)) : a.clone().lerp(b, t); s.a.push(new Vector4(x.x, x.y, x.z, d)); s.b.push(new Vector4(y.x, y.y, y.z, 0)); }
  return s;
}
type Uni = { uSkin: IUniform<Color>; uTone: IUniform<Color>; uTop: IUniform<Color>; uLow: IUniform<Color>; uHair: IUniform<Color>; uZed: IUniform<number>; uWet: IUniform<number>; uHurt: IUniform<number[]>; uA: IUniform<Vector4[]>; uB: IUniform<Vector4[]>; uFade: IUniform<number>; uLit: IUniform<Vector4>; uMed: IUniform<Vector4> };
/** Clothes and skin take any colour; wounds, bandages, dirt and the dead skin of zombies are painted in the shader, so no extra pictures are needed. */
function dress(m: MeshStandardMaterial | MeshLambertMaterial, kind: Part['k'], u: Uni, hurt: boolean) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRest;').replace('#include <begin_vertex>', `vec3 transformed = position; vRest = vec4(position * 2.2, 0.);\n#ifdef PIECE\nvRest.w = floor(piece * 32767. / 8000. + .5);\n#endif`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal);').replace('#include <common>', '#include <common>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vRest; uniform vec3 uSkin, uTone, uTop, uLow, uHair; uniform vec4 uMed; uniform float uZed, uWet, uFade; uniform vec4 uLit; uniform float uHurt[${SEG.length}]; uniform vec4 uA[${SEG.length}], uB[${SEG.length}];
float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gRough = .9;`)
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); vec3 C = tx.rgb; float skin = 0.;
${kind === 'hair' ? 'if (tx.a < .42) discard; C = mix(C * uHair * 9., C, .25); gRough = .62;' : ''}
${kind === 'head' ? `skin = tx.a; float lum = dot(C, vec3(.3, .59, .11)); C = mix(mix(C, uHair * (lum * 5. + .25), .7 * (1. - smoothstep(.02, .10, lum))), C / uTone * uSkin, skin); gRough = mix(.75, .52, skin);` : ''}
${kind === 'body' ? `skin = tx.a; bool lo = vRest.w > 1.5 && vRest.w < 2.5; vec3 cl = C; if (lo || vRest.w < .5) { float md = lo ? uMed.y : uMed.x; vec3 g = mix(vec3(dot(C, vec3(.3, .59, .11))), C, uMed.z) / md; cl = (lo ? uLow : uTop) * min(mix(vec3(1.), g, clamp(md * 22., .3, 1.)), vec3(2.2)) * uMed.w; } C = mix(cl, C / uTone * uSkin, skin); gRough = mix(.92, .55, skin);` : ''}
${kind === 'gear' ? 'gRough = .8; C *= uTop;' : ''}
#ifdef ZED
{ float a = n3(vRest.xyz * 9.), b = n3(vRest.xyz * 27.); float g = dot(C, vec3(.3, .59, .11)); C = mix(C, vec3(.50, .56, .44) * g * (1. - .5 * smoothstep(.5, .8, a)), max(skin * .85, .25)); C = mix(C, vec3(.10, .012, .01), smoothstep(.56, .7, a * .7 + b * .3 + (vRest.y > 1. && vRest.z > 0. ? .06 : 0.)) * .85); C *= .65 + .5 * b; }
#endif
#ifdef HURT
for (int i = 0; i < ${SEG.length}; i++) if (uHurt[i] > .5) { vec3 a = uA[i].xyz, ab = uB[i].xyz - a, p = vRest.xyz - a; float t = clamp(dot(p, ab) / dot(ab, ab), 0., 1.), d = length(p - ab * t), L = dot(p, ab) / length(ab), l = length(ab);
  if (d < uA[i].w && L > -.01 && L < l + .01) { if (uHurt[i] > 1.5) { float r = fract(L * 26. + atan(p.x, p.z) * .32), n = n3(vRest.xyz * 60.); C = mix(vec3(.80, .77, .70), vec3(.62, .58, .50), smoothstep(.82, 1., r) + n * .22); float w = smoothstep(.05, .0, length(p - ab * .5 - vec3(0., 0., uA[i].w * .55)) - .02); C = mix(C, vec3(.45, .05, .04), w * .6); skin = 0.; gRough = .95; }
    else { float n = n3(vRest.xyz * 32.); C = mix(C, vec3(.22, .012, .01), smoothstep(.42, .62, n) * .9); gRough = mix(gRough, .3, smoothstep(.5, .7, n)); } } }
#endif
C *= 1. - uWet * .35; gRough = mix(gRough, .35, uWet * .6); if (uFade < .99) { vec2 q = mod(gl_FragCoord.xy, 4.); if (fract(dot(floor(gl_FragCoord.xy), vec2(.7548776, .5698402))) > uFade) discard; }
diffuseColor.rgb *= C;`)
      .replace('float roughnessFactor = roughness;', 'float roughnessFactor = gRough;');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', 'dzSky = uLit.x; dzSpec = uLit.x; dzSunB = uLit.y; dzAdd = vec3(1., .9, .78) * uLit.z + vec3(1., .66, .34) * uLit.w;\n#include <lights_fragment_begin>').replace('#include <normal_fragment_maps>', ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'dzn(texture2D(normalMap, vNormalMapUv))')).replace('void main() {', 'vec3 dzn(vec4 t){ vec2 p = t.ra * 2. - 1.; return vec3(p, sqrt(max(.05, 1. - dot(p, p)))); }\nvoid main() {');
    if (kind === 'body') s.vertexShader = s.vertexShader.replace('varying vec4 vRest;', '#define PIECE\nattribute float piece;\nvarying vec4 vRest;');
  };
  m.defines = { ...(m.defines ?? {}), ...(u.uZed.value ? { ZED: 1 } : {}), ...(hurt ? { HURT: 1 } : {}) }; m.customProgramCacheKey = () => `p${kind}${u.uZed.value ? 'z' : ''}${hurt ? 'h' : ''}`;
}
class Rig extends Skeleton {
  constructor(public body: Body) { super([], []); const n = 16; this.boneMatrices = new Float32Array(n * n * 4) as Float32Array<ArrayBuffer>; this.boneTexture = new DataTexture(this.boneMatrices, n, n, RGBAFormat, FloatType); this.boneTexture.needsUpdate = true; this.reset(); }
  reset() { for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) this.boneMatrices![i * 16 + k * 5] = k < 3 ? 2.2 : 1; }
  override update() { /* filled by Person.show */ }
}
const ONE = new Matrix4();
export class Person extends Group {
  body: Body; pose = new Pose(); rig: Rig; look: Look; lod = 0; u: Uni; private meshes: { m: SkinnedMesh; p: Part; from: number; to: number }[] = []; private cloth: SkinnedMesh[] = []; private hurtOn = false; dead = false;
  constructor(look: Look) {
    super(); this.look = look; this.body = new Body(look.sex); this.rig = new Rig(this.body); const c = (n: number) => new Color(n), s = segments(look.sex);
    this.u = { uSkin: { value: c(SKINS[look.skin] ?? SKINS[2]!) }, uTone: { value: c(0xffffff) }, uTop: { value: c(look.topColor) }, uLow: { value: c(look.bottomColor) }, uHair: { value: c(HAIRS[look.hair] ?? HAIRS[0]!) }, uZed: { value: look.zombie ? 1 : 0 }, uWet: { value: 0 }, uHurt: { value: Array<number>(SEG.length).fill(0) }, uA: { value: s.a }, uB: { value: s.b }, uFade: { value: 1 }, uLit: { value: new Vector4(1, 1, 0.05, 0) }, uMed: { value: new Vector4(0.3, 0.3, 0.2, 0.6) } };
    const add = (key: string, from = 0, to = 9) => this.add1(key, from, to); if (look.top === look.bottom) add(`body:${look.top}`); else { add(`body:${look.top}`, 0, 1); add(`body:${look.bottom}`, 2, 3); }
    add(`head:${look.face}`); if (parts!.has(`hair:${look.face}`)) add(`hair:${look.face}`); for (const g of look.gear ?? []) add(`gear:${g}`);
    for (const id of look.own ?? []) { const { g, m } = wear(id, look.sex, look.bottomColor, ['panjabi', 'fkameez', 'fcoat'].includes(look.top), this.u), x = new SkinnedMesh(g, m); x.bindMode = DetachedBindMode; x.bind(this.rig, ONE); x.castShadow = Q.shadows > 0; x.receiveShadow = true; x.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6); x.matrixAutoUpdate = false; this.cloth.push(x); this.add(x); }
  }
  private add1(key: string, from: number, to: number) {
    const p = parts!.get(key); if (!p) { console.error('no part', key); return null; }
    const tone = tones.get(p.t), u: Uni = { ...this.u, uTone: { value: new Color().fromArray(tone && tone[0]! > 0.02 ? tone : [0.6, 0.4, 0.3]) } }; if (p.k === 'body') u.uMed = { value: new Vector4(...(CLOTH[p.n] ?? [0.3, 0.3]), ...(p.n.endsWith('camo') ? [1, 0.3] : [0.2, 0.62]) as [number, number]) }; if (p.k === 'gear') u.uTop = { value: new Color(0xffffff) };
    const mat = Q.pbr ? new MeshStandardMaterial({ roughness: 0.9, metalness: 0, normalScale: new Vector2(0.9, 0.9) }) : new MeshLambertMaterial(); mat.side = p.k === 'hair' || p.k === 'gear' ? DoubleSide : FrontSide; mat.visible = false; dress(mat, p.k, u, false); mat.userData = { u, kind: p.k };
    void Promise.all([picture(`${p.t}.c`), Q.normals && p.k !== 'hair' ? picture(`${p.t}.n`) : null]).then(([c, n]) => { mat.map = c; mat.normalMap = n; mat.visible = true; mat.needsUpdate = true; });
    const g = geometry(p, 0, from, to); if (p.k === 'body' && !g.getAttribute('piece')) piece(g);
    const m = new SkinnedMesh(g, mat as Material); m.bindMode = DetachedBindMode; m.bind(this.rig, ONE); m.castShadow = Q.shadows > 0; m.receiveShadow = true; m.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6); m.matrixAutoUpdate = false; this.meshes.push({ m, p, from, to }); this.add(m); return m;
  }
  /** what somebody wears on top can change during a match */
  gear(list: string[]) {
    const now = this.look.gear ?? []; if (now.join() === list.join()) return;
    for (const x of this.meshes.filter(x => x.p.k === 'gear' && !list.includes(x.p.n))) { this.remove(x.m); (x.m.material as Material).dispose(); this.meshes.splice(this.meshes.indexOf(x), 1); }
    for (const g of list) if (!now.includes(g)) this.add1(`gear:${g}`, 0, 9); this.look = { ...this.look, gear: list }; this.detail(this.lod, true);
    const helm = list.some(g => g.includes('helmet')); for (const x of this.meshes) if (x.p.k === 'hair') x.m.visible = !helm && this.lod < 2;
  }
  hurt(list: ArrayLike<number>) {
    let any = false; for (let i = 0; i < SEG.length; i++) { this.u.uHurt.value[i] = list[i] ?? 0; any ||= !!list[i]; }
    if (any !== this.hurtOn) { this.hurtOn = any; for (const x of this.meshes) if (x.p.k !== 'gear' && x.p.k !== 'hair') { const m = x.m.material as MeshStandardMaterial; dress(m, x.p.k, m.userData.u as Uni, any); m.needsUpdate = true; } }
  }
  detail(l: number, force = false) {
    if (l === this.lod && !force) return; this.lod = l; const helm = this.look.gear?.some(g => g.includes('helmet'));
    for (const x of this.meshes) { x.m.visible = !(x.p.k === 'hair' && (l > 1 || helm)); const g = geometry(x.p, l, x.from, x.to); if (x.p.k === 'body' && !g.getAttribute('piece')) piece(g); x.m.geometry = g; x.m.castShadow = Q.shadows > 0 && l < 2; }
  }
  /** writes the pose into the picture of the bones; call after the pose has been solved */
  show() { this.body.fill(this.rig.boneMatrices!); this.rig.boneTexture!.needsUpdate = true; }
  bone(i: number, out: Vector3) { return out.set(this.body.wp[i * 3]!, this.body.wp[i * 3 + 1]!, this.body.wp[i * 3 + 2]!); }
  free() { for (const x of this.meshes) (x.m.material as Material).dispose(); for (const x of this.cloth) (x.material as Material).dispose(); this.rig.boneTexture?.dispose(); this.removeFromParent(); }
}
function piece(g: BufferGeometry) {
  const p = g.getAttribute('position') as BufferAttribute; let a = (p.array as { piece?: BufferAttribute } & ArrayLike<number>).piece;
  if (!a) { const n = p.count, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = p.array[i * 4 + 3]! / 32767; a = new BufferAttribute(v, 1); (p.array as { piece?: BufferAttribute }).piece = a; } g.setAttribute('piece', a);
}
export const isPerson = (o: Object3D): o is Person => o instanceof Person;
