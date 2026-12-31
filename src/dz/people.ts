import { hyp } from './num'; import { LIGHT, ONE_LIGHT } from './lite'; import { BackSide, BufferAttribute, BufferGeometry, Color, DataTexture, DetachedBindMode, DoubleSide, FloatType, FrontSide, Group, InterleavedBufferAttribute, Matrix4, MeshLambertMaterial, MeshStandardMaterial, RGBAFormat, ShaderChunk, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, Vector4, type IUniform, type Material, type Object3D, type Texture } from 'three';
import { open, texture, onGround } from './pack';
import { B, Body, N, Pose, REST } from './motion';
import { AO, AO_PARS } from './ao'; import { fine, FINER, LEATHER, WEAVE } from './town'; import { Q } from './quality';
import { wear } from './wear';

/** Real people: clothes, heads, hair and gear share one skeleton per sex, so everything can be combined. */
type Lod = { i: number; g: [start: number, count: number][] };
type Part = { n: string; sex: 0 | 1; k: 'body' | 'head' | 'hair' | 'gear'; t: string; v: number; p: number; nr: number; u: number; j: number; w: number; lod: Lod[]; /** the shape of a top */ r?: number; /** how bright the cloth is: top, trousers */ m?: [number, number] };
type Look = { sex: 0 | 1; face: string; hair: number; skin: number; top: string; topColor: number; bottom: string; bottomColor: number; gear?: string[]; own?: string[]; zombie?: number };
export type { Look };
let parts: Map<string, Part> | null = null, tones = new Map<string, number[]>(), data: { at: number; buf: ArrayBuffer }; const geos = new Map<string, BufferGeometry>(), pics = new Map<string, Promise<Texture | null>>();
export const PEOPLE = () => parts!;
export async function loadPeople() {
  if (parts) return; const { head, at, buf } = await open<{ parts: Part[]; tex: { n: string; tone: number[] }[] }>('people.bin.gz'); data = { at, buf }; parts = new Map(head.parts.map(p => [`${p.k}:${p.n}`, p])); tones = new Map(head.tex.map(t => [t.n, t.tone])); tones.set('b-fshirt', [0.55, 0.29, 0.18]);  // measured with some of the pink cloth in it
}
/** The points of a part belong to all its uses; only the list of triangles differs. */
function geometry(p: Part, lod: number, from = 0, to = 9, under = ''): BufferGeometry {
  const key = `${p.k}:${p.n}:${lod}:${from}:${to}:${under}`, old = geos.get(key); if (old) return old; const g = new BufferGeometry(), { at, buf } = data, first = geos.get(`${p.k}:${p.n}`);
  if (first) for (const [k, a] of Object.entries(first.attributes)) g.setAttribute(k, a as BufferAttribute | InterleavedBufferAttribute);
  else {
    const pos = new Int16Array(buf.slice(at + p.p, at + p.p + p.v * 8)); p.lod[0]!.g.forEach(([s, c], k) => { const ix = new Uint16Array(buf, at + p.lod[0]!.i + s * 2, c); for (const i of ix) pos[i * 4 + 3] = k * 8000; });  // which piece of clothing, for the colours
    g.setAttribute('position', new BufferAttribute(pos, 4, true)); g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, at + p.nr, p.v * 4), 4, true)); g.setAttribute('uv', new BufferAttribute(new Uint16Array(buf, at + p.u, p.v * 2), 2, true)); g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(buf, at + p.j, p.v * 4), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(buf, at + p.w, p.v * 4), 4, true));
    geos.set(`${p.k}:${p.n}`, g.clone());
  }
  const L = p.lod[Math.min(lod, p.lod.length - 1)]!, part = L.g.slice(from, to + 1), s = part[0]?.[0] ?? 0, c = part.reduce((n, x) => n + x[1], 0); let ix = new Uint16Array(buf, at + L.i + s * 2, c); if (under) { const t = tuck(p, under), l: number[] = []; g.setAttribute('position', t.pos); g.setAttribute('skinIndex', t.ji); g.setAttribute('skinWeight', t.wt); for (let i = 0; i < c; i += 3) if (!(t.gone[ix[i]!] && t.gone[ix[i + 1]!] && t.gone[ix[i + 2]!])) l.push(ix[i]!, ix[i + 1]!, ix[i + 2]!); ix = new Uint16Array(l); } g.setIndex(new BufferAttribute(ix, 1)); g.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.5); geos.set(key, g); return g;
}
/** The shape of a top, measured around the middle of the body: with it trousers stay inside of it, and a vest, a bag or a lungi lies on it, whatever somebody wears. */
const RY = 0.34, RS = 0.03, RN = 43, RA = 32, MID = [0.012, -0.02]; export type Shape = { r: Float32Array; /** height of the hem in every direction */ hem: Float32Array; roof: Uint8Array; cz: number }; const shapes = new Map<string, Shape>();
export function shapeOf(top: string): Shape {
  const old = shapes.get(top); if (old) return old; const p = parts!.get(`body:${top}`)!, b = new Uint8Array(data.buf, data.at + p.r!, RN * RA + 357), r = new Float32Array(RN * RA), hem = new Float32Array(RA);
  for (let i = 0; i < RN; i++) { let n = 0; for (let a = 0; a < RA; a++) if (b[i * RA + a]) n++; for (let a = 0; a < RA; a++) { let v = b[i * RA + a]!; if (!v && n > RA * 0.55) for (let k = 1; k < 9 && !v; k++) v = Math.max(b[i * RA + (a + k) % RA]!, b[i * RA + (a + RA - k) % RA]!); r[i * RA + a] = v * 0.0015; } }
  for (let a = 0; a < RA; a++) { let i = 0; while (i < RN - 1 && !r[i * RA + a]) i++; hem[a] = RY + i * RS; } const s = { r, hem, roof: b.slice(RN * RA), cz: MID[p.sex]! }; shapes.set(top, s); return s;
}
/** how far the cloth of a top is from the middle in this direction at this height; 0 below its hem */
export function around(s: Shape, y: number, angle: number): number { const f = Math.max(0, Math.min(RN - 1.001, (y - RY) / RS)), i = Math.floor(f), g = ((angle / (Math.PI * 2) * RA) % RA + RA) % RA, a = Math.floor(g), at = (i: number) => { const x = s.r[i * RA + a]!, y = s.r[i * RA + (a + 1) % RA]!; return x && y ? x + (y - x) * (g - a) : Math.max(x, y); }, lo = at(i), hi = at(i + 1); return lo && hi ? lo + (hi - lo) * (f - i) : f - i > 0.5 ? hi : lo; }
/** the size of a head with its hair or cap: for helmets */
export function headOf(face: string) { const p = parts!.get(`head:${face}`)!, sex = p.sex, bone = REST[sex]!, hy = bone[B.head * 3 + 1]!, a = new Int16Array(data.buf.slice(data.at + p.p, data.at + p.p + p.v * 8)), K = 2.2 / 32767; let top = 0, rx = 0, back = 9; for (let i = 0; i < p.v; i++) { const x = a[i * 4]! * K, y = a[i * 4 + 1]! * K, z = a[i * 4 + 2]! * K; if (y < hy + 0.09) continue; top = Math.max(top, y); if (z < bone[B.head * 3 + 2]! + 0.09) { rx = Math.max(rx, Math.abs(x)); back = Math.min(back, z); } } back = Math.max(back, bone[B.head * 3 + 2]! - 0.115);  /* a ponytail is not the back of the head */ const brow = hy + (sex ? 0.108 : 0.112); let front = 0; for (let i = 0; i < p.v; i++) { const y = a[i * 4 + 1]! * K; if (Math.abs(a[i * 4]! * K) < 0.03 && y > brow + 0.01 && y < brow + 0.05) front = Math.max(front, a[i * 4 + 2]! * K); } const rz = Math.max(rx * 1.16, Math.min(rx * 1.36, (front - back) / 2)); return { top, rx, rz, z: back + rz, brow }; }
/** Trousers under a top that was not made for them: the upper part goes inside of it and moves with it, and what nobody can see is left out. */
type Tuck = { pos: BufferAttribute; ji: BufferAttribute; wt: BufferAttribute; gone: Uint8Array }; const tucks = new Map<string, Tuck>();
function tuck(low: Part, top: string): Tuck {
  const key = `${low.n}|${top}`, old = tucks.get(key); if (old) return old; geometry(low, 0); geometry(parts!.get(`body:${top}`)!, 0); const s = shapeOf(top), T = parts!.get(`body:${top}`)!, A = geos.get(`body:${low.n}`)!, C = geos.get(`body:${top}`)!, K = 2.2 / 32767, arr = (g: BufferGeometry, n: string) => g.getAttribute(n).array;
  const pos = new Int16Array(arr(A, 'position') as Int16Array), ji = new Uint8Array(arr(A, 'skinIndex') as Uint8Array), wt = new Uint8Array(arr(A, 'skinWeight') as Uint8Array), gone = new Uint8Array(low.v), tp = arr(C, 'position'), tj = arr(C, 'skinIndex'), tw = arr(C, 'skinWeight'), g0 = T.lod[0]!.g[0]!, ids = [...new Set(new Uint16Array(data.buf, data.at + T.lod[0]!.i + g0[0] * 2, g0[1]))].filter(i => { let arm = 0; for (let k = 0; k < 4; k++) { const b = tj[i * 4 + k]!; if (b >= B.clavL && b < B.thighL || b >= B.clavR && b < B.thighR) arm += tw[i * 4 + k]!; } return arm < 100; });
  for (let i = 0; i < low.v; i++) {
    const piece = pos[i * 4 + 3]! / 8000; if (piece < 2) continue; const x = pos[i * 4]! * K, y = pos[i * 4 + 1]! * K, z = pos[i * 4 + 2]! * K; if (y < 0.3) continue; const an = Math.atan2(x, z - s.cz), h = s.hem[((Math.round(an / (Math.PI * 2) * RA) % RA) + RA) % RA]!, t0 = Math.max(0, Math.min(1, (y - h + 0.1) / 0.085)), t = t0 * t0 * (3 - 2 * t0); if (!t) continue;
    const r = hyp(x, z - s.cz), m = around(s, Math.max(y, h + 0.01), an) - 0.02; if (r > m) { const f = (r + (m - r) * t) / r; pos[i * 4] = x * f / K; pos[i * 4 + 2] = (s.cz + (z - s.cz) * f) / K; }
    if (y > Math.max(h + 0.07, 0.93)) gone[i] = 1; let best = -1, d = 0.02; for (const q of ids) { const e = (tp[q * 4]! * K - x) ** 2 + (tp[q * 4 + 1]! * K - y) ** 2 * 1.6 + (tp[q * 4 + 2]! * K - z) ** 2; if (e < d) { d = e; best = q; } } if (best < 0) continue;
    const w = new Map<number, number>(); for (let k = 0; k < 4; k++) { w.set(ji[i * 4 + k]!, (w.get(ji[i * 4 + k]!) ?? 0) + wt[i * 4 + k]! * (1 - t)); w.set(tj[best * 4 + k]!, (w.get(tj[best * 4 + k]!) ?? 0) + tw[best * 4 + k]! * t); } const l = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = l.reduce((a, b) => a + b[1], 0) || 1; for (let k = 0; k < 4; k++) { ji[i * 4 + k] = l[k]?.[0] ?? 0; wt[i * 4 + k] = Math.round((l[k]?.[1] ?? 0) / sum * 255); }
  }
  const o = { pos: new BufferAttribute(pos, 4, true), ji: new BufferAttribute(ji, 4), wt: new BufferAttribute(wt, 4, true), gone }; tucks.set(key, o); return o;
}
const picture = (q: string) => { const n = `${onGround() ? 'photo' : 'people9'}/${q}`; let t = pics.get(n); if (!t) { t = texture(`${n}.ktx2`).catch(e => { console.error(e); return null; }); pics.set(n, t); } return t; };

/** fetches the pictures of these people before they are shown */
export const preload = (l: Look[]) => { const t = new Set<string>(); for (const k of l) for (const n of [`body:${k.top}`, `body:${k.bottom}`, `head:${k.face}`, `hair:${k.face}`, ...(k.gear ?? []).map(g => `gear:${g}`)]) { const p = parts!.get(n); if (p) { t.add(`${p.t}.c`); if (Q.normals && p.k !== 'hair') t.add(`${p.t}.n`); } } return Promise.all([...t].map(picture)); };
export const SKINS = [0xe0ac86, 0xc98f66, 0xb07850, 0x96603d, 0x7a4a2e, 0x5a3521], HAIRS = [0x0f0c0a, 0x2a1a12, 0x4a2c1a, 0x6b6660, 0x7a2b18, /* old people of the town */ 0xb9b2a8];
const SEG: [number, number, number, number, number][] = [ // body places that can be hurt and bandaged: bone, bone below, from, to, how thick
  [B.head, B.head, 0, 0, 0.13], [B.spine1, B.spine2, -0.6, 1.2, 0.2], [B.armL, B.foreL, 0.38, 0.78, 0.1], [B.armR, B.foreR, 0.38, 0.78, 0.1], [B.foreL, B.handL, 0.2, 0.72, 0.09], [B.foreR, B.handR, 0.2, 0.72, 0.09], [B.thighL, B.calfL, 0.3, 0.66, 0.14], [B.thighR, B.calfR, 0.3, 0.66, 0.14], [B.calfL, B.footL, 0.2, 0.62, 0.12], [B.calfR, B.footR, 0.2, 0.62, 0.12]];
export const HURT_PARTS = SEG.length;
const segs = [0, 1].map(() => ({ a: [] as Vector4[], b: [] as Vector4[] }));
function segments(sex: 0 | 1) {
  const s = segs[sex]!; if (s.a.length) return s; const r = REST[sex]!, P = (i: number) => new Vector3(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]);
  for (const [i, j, f, t, d] of SEG) { const a = P(i), b = i === j ? a.clone().add(new Vector3(0, 0.2, 0)) : P(j), x = i === j ? a.clone().add(new Vector3(0, 0.125, 0.0)) : a.clone().lerp(b, f), y = i === j ? a.clone().add(new Vector3(0, 0.165, 0)) : a.clone().lerp(b, t); s.a.push(new Vector4(x.x, x.y, x.z, d)); s.b.push(new Vector4(y.x, y.y, y.z, 0)); }
  return s;
}
type Uni = { uSkin: IUniform<Color>; uTone: IUniform<Color>; uTop: IUniform<Color>; uLow: IUniform<Color>; uHair: IUniform<Color>; uZed: IUniform<number>; uWet: IUniform<number>; uHurt: IUniform<number[]>; uA: IUniform<Vector4[]>; uB: IUniform<Vector4[]>; uFade: IUniform<number>; uLit: IUniform<Vector4>; uMed: IUniform<Vector4>; uRim: IUniform<Vector3>; uNeck: IUniform<number>; /** how far below the neck the inside of the top can be seen: a kameez flies open, of the others only collar and sleeves. Elsewhere the corner of a front would show through the back */ uIn: IUniform<number>; /** a cap under a helmet is left out: above this height, and in front of this; and a scarf below this, when a vest is worn over it */ uCap: IUniform<Vector3> };
/** Clothes and skin take any colour; wounds, bandages, dirt and the dead skin of zombies are painted in the shader, so no extra pictures are needed. */
function dress(m: MeshStandardMaterial | MeshLambertMaterial, kind: Part['k'], u: Uni, hurt: boolean) {
  const near = Q.pbr && kind !== 'hair' ? fine() || 0 : 0; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, near ? FINER : {}, near > 1 ? AO : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRest;').replace('#include <begin_vertex>', `vec3 transformed = position; vRest = vec4(position * 2.2, 0.);\n#ifdef PIECE\nvRest.w = floor(piece * 32767. / 8000. + .5);\n#endif`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal);').replace('#include <common>', '#include <common>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vRest; uniform vec3 uSkin, uTone, uTop, uLow, uHair; uniform vec4 uMed; uniform float uNeck, uIn; uniform vec3 uRim; uniform vec3 uCap; uniform float uZed, uWet, uFade; uniform vec4 uLit; uniform float uHurt[${SEG.length}]; uniform vec4 uA[${SEG.length}], uB[${SEG.length}];
float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gRough = .9;${near ? ' precision highp sampler2DArray; uniform sampler2DArray tFine;' : ''}${near > 1 ? AO_PARS : ''}`)
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); vec3 C = tx.rgb; float skin = 0.;
${kind === 'hair' ? 'if (tx.a < .42) discard; C = mix(min(C * uHair * 9., vec3(uHair.r > .3 ? .3 : .05)), min(C, vec3(.12)), .1); gRough = .88;' : ''}
${kind === 'head' ? `if (vRest.y > uCap.x || (vRest.z > uCap.y && vRest.y > uCap.x - .045) || vRest.y < uCap.z) discard; skin = tx.a; float lum = dot(C, vec3(.3, .59, .11)); C = mix(mix(C, uHair * (lum * 5. + .25), .7 * (1. - smoothstep(.02, .10, lum))), mix(C / uTone, vec3(1.), .8 * smoothstep(.05, .16, lum) * (1. - smoothstep(uNeck - .01, uNeck + .06, vRest.y))) * uSkin, skin); gRough = mix(.75, .52, skin);` : ''}
${kind === 'body' ? `skin = tx.a; bool lo = vRest.w > 1.5 && vRest.w < 2.5; vec3 cl = C; if (lo || vRest.w < .5) { float md = lo ? uMed.y : uMed.x; vec3 g = mix(vec3(dot(C, vec3(.3, .59, .11))), C, uMed.z) / md; cl = (lo ? uLow : uTop) * min(mix(vec3(1.), g, clamp(md * 22., .3, 1.)), vec3(2.2)) * uMed.w; } C = mix(cl, mix(C / uTone, vec3(1.), .8 * smoothstep(uNeck - .12, uNeck - .03, vRest.y)) * uSkin, skin); gRough = mix(.92, .55, skin); if (!gl_FrontFacing) { if (lo || (vRest.y < uNeck - uIn && abs(vRest.x) < .19) || (uIn > 1. && vRest.y > 1.2 && abs(vRest.x) > .12)) discard; C *= .5; }` : ''}
${kind === 'gear' ? 'gRough = .8; C *= uTop;' : ''}
#ifdef ZED
{ float a = n3(vRest.xyz * 9.), b = n3(vRest.xyz * 27.); float g = dot(C, vec3(.3, .59, .11)); C = mix(C, vec3(.50, .56, .44) * g * (1. - .5 * smoothstep(.5, .8, a)), max(skin * .85, .25)); C = mix(C, vec3(.10, .012, .01), smoothstep(.56, .7, a * .7 + b * .3 + (vRest.y > 1. && vRest.z > 0. ? .06 : 0.)) * .85); C *= .65 + .5 * b; }
#endif
#ifdef HURT
for (int i = 0; i < ${SEG.length}; i++) if (uHurt[i] > .5) { vec3 a = uA[i].xyz, ab = uB[i].xyz - a, p = vRest.xyz - a; float t = clamp(dot(p, ab) / dot(ab, ab), 0., 1.), d = length(p - ab * t), L = dot(p, ab) / length(ab), l = length(ab);
  if (d < uA[i].w && L > -.01 && L < l + .01) { if (uHurt[i] > 1.5) { float r = fract(L * 26. + atan(p.x, p.z) * .32), n = n3(vRest.xyz * 60.); C = mix(vec3(.80, .77, .70), vec3(.62, .58, .50), smoothstep(.82, 1., r) + n * .22); float w = smoothstep(.05, .0, length(p - ab * .5 - vec3(0., 0., uA[i].w * .55)) - .02); C = mix(C, vec3(.45, .05, .04), w * .6); skin = 0.; gRough = .95; }
    else { float n = n3(vRest.xyz * 32.); C = mix(C, vec3(.22, .012, .01), smoothstep(.42, .62, n) * .9); gRough = mix(gRough, .3, smoothstep(.5, .7, n)); } } }
#endif
${near ? `{ vec3 p = vRest.xyz, w = abs(cross(dFdx(p), dFdy(p))); vec2 q = w.x > w.y && w.x > w.z ? p.zy : w.z > w.y ? p.xy : p.xz; float shoe = ${kind === 'body' ? 'step(2.5, vRest.w)' : '0.'}, k = 1. - skin; vec4 F = texture(tFine, vec3(q * mix(${kind === 'gear' ? '5.' : '6.3'}, 5., shoe), mix(${WEAVE}., ${LEATHER}., shoe))) * 2. - 1.; C *= 1. + F.b * ${near > 1 ? '.62' : '.45'} * k; gRough = clamp(gRough + F.a * .35 * k, .1, 1.); if (skin > .02) { float a = n3(p * 46.), b = n3(p * 170.), c2 = n3(p * 15.); C = mix(C, C * vec3(1.03 + .1 * c2, .93 + .1 * a, .9 + .12 * b) * (.9 + .16 * a * b + .06 * b), skin * ${near > 1 ? '1.' : '.7'}); gRough = mix(gRough, .4 + .22 * b, skin); } }` : ''}
C *= 1. - uWet * .35; gRough = mix(gRough, .35, uWet * .6); if (uFade < .99) { vec2 q = mod(gl_FragCoord.xy, 4.); if (fract(dot(floor(gl_FragCoord.xy), vec2(.7548776, .5698402))) > uFade) discard; }
diffuseColor.rgb *= C;`)
      .replace('float roughnessFactor = roughness;', 'float roughnessFactor = gRough;');
    if (onGround() === 'bera') { s.vertexShader = s.vertexShader.replace('varying vec4 vRest;', 'varying vec4 vRest; varying vec3 vRimN;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvRimN = transformedNormal;'); s.fragmentShader = s.fragmentShader.replace('varying vec4 vRest;', 'varying vec4 vRest; varying vec3 vRimN;').replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1. - clamp(abs(dot(normalize(vRimN), normalize(vViewPosition))), 0., 1.), 4.5);\n#include <opaque_fragment>'); }  // friend or enemy, seen at the edge
    if (!Q.pbr && !near) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uLit;').replace(LIGHT, ONE_LIGHT); if (kind === 'body') s.vertexShader = s.vertexShader.replace('varying vec4 vRest;', '#define PIECE\nattribute float piece;\nvarying vec4 vRest;'); return; }
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', `dzSky = uLit.x; dzSpec = uLit.x${kind === 'hair' ? ' * .08' : ''}; dzSunB = uLit.y; dzAdd = dzTone[0] * uLit.z + vec3(1., .66, .34) * uLit.w + dzTone[1] * DZRIM;${near > 1 ? ' { float o = dzOpen(); dzSky *= o; dzAdd *= o; dzSpec *= o; }' : ''}\n#include <lights_fragment_begin>`).replace('#include <normal_fragment_maps>', ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'dzn(texture2D(normalMap, vNormalMapUv))')).replace('void main() {', 'vec3 dzn(vec4 t){ vec2 p = t.ra * 2. - 1.; return vec3(p, sqrt(max(.05, 1. - dot(p, p)))); }\nvoid main() {');
    if (kind === 'body') s.vertexShader = s.vertexShader.replace('varying vec4 vRest;', '#define PIECE\nattribute float piece;\nvarying vec4 vRest;');
  };
  m.defines = { ...(m.defines ?? {}), ...(u.uZed.value ? { ZED: 1 } : {}), ...(hurt ? { HURT: 1 } : {}) }; m.customProgramCacheKey = () => `p${kind}${u.uZed.value ? 'z' : ''}${hurt ? 'h' : ''}${near}${Q.pbr}${onGround() === 'bera'}`;
}
/** Places of a body that can touch the ground, well spread: under both shoes, and over the trunk and the legs. x y z, 4 bones, 4 weights */
const touches = new Map<string, Float32Array>();
function touching(look: Look): Float32Array {
  const key = `${look.top}|${look.bottom}`, old = touches.get(key); if (old) return old; const o: number[] = [], K = 32767;
  const pick = (name: string, ok: (x: number, y: number, z: number, piece: number) => boolean, n: number) => { const p = parts!.get(`body:${name}`)!, g = geometry(p, 0), a = g.getAttribute('position').array, j = g.getAttribute('skinIndex').array, w = g.getAttribute('skinWeight').array, l: number[] = []; for (let i = 0; i < p.v; i++) { let arm = 0; for (let k = 0; k < 4; k++) { const b = j[i * 4 + k]!; if (b >= B.armL && b < B.thighL || b >= B.armR && b < B.thighR) arm += w[i * 4 + k]!; } if (arm < 20 && ok(a[i * 4]! / K * 2.2, a[i * 4 + 1]! / K * 2.2, a[i * 4 + 2]! / K * 2.2, a[i * 4 + 3]! / 8000)) l.push(i); } const d = new Float32Array(l.length).fill(9); let at = 0; for (let c = 0; c < n && l.length; c++) { const i = l[at]!; for (let k = 0; k < 3; k++) o.push(a[i * 4 + k]! / K); for (let k = 0; k < 4; k++) o.push(j[i * 4 + k]!); for (let k = 0; k < 4; k++) o.push(w[i * 4 + k]! / 255); let best = 0; l.forEach((q, m) => { d[m] = Math.min(d[m]!, (a[q * 4]! / K - a[i * 4]! / K) ** 2 + (a[q * 4 + 1]! / K - a[i * 4 + 1]! / K) ** 2 + (a[q * 4 + 2]! / K - a[i * 4 + 2]! / K) ** 2); if (d[m]! > best) { best = d[m]!; at = m; } }); } };
  pick(look.bottom, (_x, y, _z, k) => k > 2.5 && y < 0.03, 20); pick(look.bottom, (_x, y, z, k) => k > 1.5 && k < 2.5 && y > 0.1 && z > 0, 14); pick(look.top, (_x, y, z, k) => k < 0.5 && y > 0.9 && y < 1.45 && z > 0.04, 10); const f = new Float32Array(o); touches.set(key, f); return f;
}
class Rig extends Skeleton {
  constructor(public body: Body) { super([], []); const n = 16; this.boneMatrices = new Float32Array(n * n * 4) as Float32Array<ArrayBuffer>; this.boneTexture = new DataTexture(this.boneMatrices, n, n, RGBAFormat, FloatType); this.boneTexture.needsUpdate = true; this.reset(); }
  reset() { for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) this.boneMatrices![i * 16 + k * 5] = k < 3 ? 2.2 : 1; }
  override update() { /* filled by Person.show */ }
}
const ONE = new Matrix4();
export class Person extends Group {
  body: Body; pose = new Pose(); rig: Rig; look: Look; lod = 0; u: Uni; private meshes: { m: SkinnedMesh; p: Part; from: number; to: number; under: string }[] = []; private cloth: SkinnedMesh[] = []; private hurtOn = false; dead = false;
  constructor(look: Look) {
    super(); this.look = look; this.body = new Body(look.sex); this.rig = new Rig(this.body); const c = (n: number) => new Color(n), s = segments(look.sex), dye = (n: number) => { const o = c(n); if (!onGround()) return o; const g = o.r * 0.3 + o.g * 0.59 + o.b * 0.11; return o.lerp(new Color(g, g, g), 0.3).multiplyScalar(0.88); }; /* beside photographs cloth looks washed, not painted */
    this.u = { uSkin: { value: c(SKINS[look.skin] ?? SKINS[2]!) }, uTone: { value: c(0xffffff) }, uTop: { value: dye(look.topColor) }, uLow: { value: dye(look.bottomColor) }, uHair: { value: c(HAIRS[look.hair] ?? HAIRS[0]!) }, uZed: { value: look.zombie ? 1 : 0 }, uWet: { value: 0 }, uHurt: { value: Array<number>(SEG.length).fill(0) }, uA: { value: s.a }, uB: { value: s.b }, uFade: { value: 1 }, uNeck: { value: REST[look.sex]![B.neck * 3 + 1]! }, uIn: { value: look.top === 'fkameez' ? 2 : 0.2 }, uLit: { value: new Vector4(1, 1, 0.05, 0) }, uMed: { value: new Vector4(0.3, 0.3, 0.2, 0.6) }, uCap: { value: new Vector3(9, 9, 0) }, uRim: { value: new Vector3() } };
    const add = (key: string, from = 0, to = 9) => this.add1(key, from, to); const skirt = look.own?.some(o => o === '#lungi' || o === '#saree'); if (look.top === look.bottom && !skirt) add(`body:${look.top}`); else { add(`body:${look.top}`, 0, 1); add(`body:${look.bottom}`, skirt ? 3 : 2, 3); }
    add(`head:${look.face}`); if (parts!.has(`hair:${look.face}`)) add(`hair:${look.face}`); for (const g of [...look.own ?? [], ...look.gear ?? []]) this.put(g); this.hair();
    // nobody is seen half dressed: everything appears in the same moment
    const all = this.wait; void Promise.all(all).then(() => { this.ready = true; });
  }
  ready = false; private wait: Promise<unknown>[] = [];
  /** things of our own that are cut to fit this body: lungi, saree, vest, helmet */
  private put(id: string) {
    { const look = this.look, { g, m } = wear(id, look.sex, look.bottomColor, look.top, look.face, this.u), x = new SkinnedMesh(g, m); x.userData.id = id; x.bindMode = DetachedBindMode; x.bind(this.rig, ONE); x.castShadow = Q.shadows > 0; x.receiveShadow = true; x.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6); x.matrixAutoUpdate = false; this.cloth.push(x); this.add(x); }
  }
  private hair() { const helm = this.look.gear?.some(g => g.startsWith('#helm')); const h = headOf(this.look.face), low = this.look.face === 'ayesha' && this.look.gear?.some(g => g.startsWith('#vest')) ? 1.37 : 0; if (helm) this.u.uCap.value.set(h.brow + 0.035, h.z + h.rz + 0.004, low); else this.u.uCap.value.set(9, 9, low); for (const x of this.meshes) if (x.p.k === 'hair') x.m.visible = !helm && this.lod < 2; }
  private add1(key: string, from: number, to: number) {
    const p = parts!.get(key); if (!p) { console.error('no part', key); return null; }
    const tone = tones.get(p.t), u: Uni = { ...this.u, uTone: { value: new Color().fromArray(tone && tone[0]! > 0.02 ? tone : [0.6, 0.4, 0.3]) } }; if (p.k === 'body') u.uMed = { value: new Vector4(...(p.m ?? [0.3, 0.3]), ...(p.n.endsWith('camo') ? [1, 0.3] : [0.2, 0.62]) as [number, number]) }; if (p.k === 'gear') u.uTop = { value: new Color(0xffffff) };
    const mat = Q.pbr ? new MeshStandardMaterial({ roughness: 0.9, metalness: 0, normalScale: new Vector2(0.9, 0.9) }) : new MeshLambertMaterial(); mat.side = p.k === 'head' ? FrontSide : DoubleSide; if (p.k === 'body') mat.shadowSide = BackSide;  /* one can look into a sleeve and a collar */ mat.visible = false; dress(mat, p.k, u, false); mat.userData = { u, kind: p.k };
    this.wait.push(Promise.all([picture(`${p.t}.c`), Q.normals && p.k !== 'hair' ? picture(`${p.t}.n`) : null]).then(([c, n]) => { mat.map = c; mat.normalMap = n; mat.visible = true; mat.needsUpdate = true; }));
    const under = p.k === 'body' && to > 1 ? this.look.top : '', g = geometry(p, 0, from, to, under); if (p.k === 'body' && !g.getAttribute('piece')) piece(g);
    const m = new SkinnedMesh(g, mat as Material); m.bindMode = DetachedBindMode; m.bind(this.rig, ONE); m.castShadow = Q.shadows > 0; m.receiveShadow = true; m.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6); m.matrixAutoUpdate = false; this.meshes.push({ m, p, from, to, under }); this.add(m); return m;
  }
  /** what somebody wears on top can change during a match */
  gear(list: string[]) {
    const now = this.look.gear ?? []; if (now.join() === list.join()) return;
    for (const x of this.cloth.filter(x => now.includes(x.userData.id as string) && !list.includes(x.userData.id as string))) { this.remove(x); (x.material as Material).dispose(); this.cloth.splice(this.cloth.indexOf(x), 1); }
    for (const g of list) if (!now.includes(g)) this.put(g); this.look = { ...this.look, gear: list }; this.detail(this.lod, true);
  }
  hurt(list: ArrayLike<number>) {
    let any = false; for (let i = 0; i < SEG.length; i++) { this.u.uHurt.value[i] = list[i] ?? 0; any ||= !!list[i]; }
    if (any !== this.hurtOn) { this.hurtOn = any; for (const x of this.meshes) if (x.p.k !== 'gear' && x.p.k !== 'hair') { const m = x.m.material as MeshStandardMaterial; dress(m, x.p.k, m.userData.u as Uni, any); m.needsUpdate = true; } }
  }
  detail(l: number, force = false) {
    if (l === this.lod && !force) return; this.lod = l; this.hair(); for (const x of this.cloth) { x.visible = l < 3 || !x.userData.small; x.castShadow = Q.shadows > 0 && l < 2; }
    for (const x of this.meshes) { const g = geometry(x.p, l, x.from, x.to, x.under); if (x.p.k === 'body' && !g.getAttribute('piece')) piece(g); x.m.geometry = g; x.m.castShadow = Q.shadows > 0 && l < 2; }
  }
  /** How low the lowest part of this body is in the pose just solved (soles, knees, belly; not the arms). With it nobody floats and nobody sinks in. */
  lowest(): number { const M = this.rig.boneMatrices!, s = this.touch ??= touching(this.look); this.body.fill(M); let low = 9; for (let i = 0; i < s.length; i += 11) { let y = 0; for (let k = 0; k < 4; k++) { const w = s[i + 7 + k]!; if (!w) continue; const b = s[i + 3 + k]! * 16; y += w * (M[b + 1]! * s[i]! + M[b + 5]! * s[i + 1]! + M[b + 9]! * s[i + 2]! + M[b + 13]!); } if (y < low) low = y; } return low; } private touch: Float32Array | null = null;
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
