// Light and air of the jungle, shared by everything that is drawn: sun through the leaves, haze that glows towards the sun, wind.
import { Color, DataTexture, ShaderChunk, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, FloatType, NearestFilter, RedFormat, Vector2, Vector3, type Material, type Texture } from 'three';
import { HALF, N, SIZE, hash, type Land } from './land';
export const SUN = new Vector3(0.5274, 0.62, 0.4032).normalize();
const val = <T,>(value: T) => ({ value });
/** one set of values for all shaders */
export const U = { uTime: val(0), uSun: val(SUN), uEye: val(new Vector3()), uMask: val<Texture | null>(null), uHigh: val<Texture | null>(null), uNoise: val<Texture | null>(null), uHaze: val(new Color(0.33, 0.43, 0.37)), uGlow: val(new Color(1.0, 0.80, 0.48)), uThick: val(0.0125), uSunC: val(new Color(1, 0.9, 0.72)), uWind: val(new Vector2(0.8, 0.6)), uDark: val(0) };
export function setLand(l: Land) {
  const h = new DataTexture(l.height as unknown as Float32Array<ArrayBuffer>, N, N, RedFormat, FloatType); h.minFilter = h.magFilter = NearestFilter; h.needsUpdate = true; U.uHigh.value = h;
  const m = new DataTexture(l.mask as Uint8Array<ArrayBuffer>, N, N, RGBAFormat); m.minFilter = LinearMipmapLinearFilter; m.magFilter = LinearFilter; m.generateMipmaps = true; m.needsUpdate = true; U.uMask.value = m;
  // soft noise that closes at its edges: red, green two kinds, blue, alpha the slope of the waves
  const S = 256, d = new Uint8Array(S * S * 4), f = new Float32Array(S * S), g = new Float32Array(S * S); const per = (x: number, y: number, p: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), w = (q: number) => ((q % p) + p) % p, H = (p1: number, q1: number) => hash(w(p1), w(q1), s); return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { let a = 0, b = 0, k = 0.5; for (let o = 0, p = 6; o < 5; o++, p *= 2, k *= 0.5) { a += k * per(i / S * p, j / S * p, p, o + 3); b += k * (1 - Math.abs(per(i / S * p * 1, j / S * p, p, o + 31) * 2 - 1)); } f[j * S + i] = a; g[j * S + i] = b; }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = (j * S + i) * 4, q = (x: number, y: number) => g[((y + S) % S) * S + (x + S) % S]!; d[o] = f[j * S + i]! * 255; d[o + 1] = g[j * S + i]! * 255; d[o + 2] = 128 + (q(i + 1, j) - q(i - 1, j)) * 900; d[o + 3] = 128 + (q(i, j + 1) - q(i, j - 1)) * 900; }
  const n = new DataTexture(d, S, S, RGBAFormat); n.wrapS = n.wrapT = RepeatWrapping; n.minFilter = LinearMipmapLinearFilter; n.magFilter = LinearFilter; n.generateMipmaps = true; n.colorSpace = NoColorSpace; n.needsUpdate = true; U.uNoise.value = n;
  return () => { h.dispose(); m.dispose(); n.dispose(); };
}
export const HEAD = /* glsl */`
uniform float uTime; uniform vec3 uSun; uniform vec3 uEye; uniform sampler2D uMask; uniform sampler2D uNoise; uniform vec3 uHaze; uniform vec3 uGlow; uniform float uThick; uniform vec2 uWind;
vec4 maskAt(vec2 p){ return texture2D(uMask, (p + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / N).toFixed(6)}); }
/* how much sun arrives here: under the trees only spots that move with the wind */
float sunAt(vec3 p){
  vec2 q = p.xz + uSun.xz / uSun.y * (7.0 - p.y); float shade = maskAt(q).g * smoothstep(13., 6., p.y);
  float spots = texture2D(uNoise, q * .037 + uWind * sin(uTime * .35) * .004).g * .6 + texture2D(uNoise, q * .11 - uWind * sin(uTime * .6 + q.x * .1) * .006).r * .55;
  return mix(1., smoothstep(.52, .74, spots) * 1.05 + .04, clamp(shade * 1.35, 0., 1.)); }
vec3 airy(vec3 c, vec3 p){ vec3 v = p - uEye; float d = length(v); v /= max(d, .001); float low = exp(-max(p.y, 0.) * .05); float f = 1. - exp(-pow(d * uThick * mix(.55, 1.15, low), 1.35)); float s = pow(max(dot(v, uSun), 0.), 5.); return mix(c, uHaze * (.82 + .25 * v.y) + uGlow * s * .55, f); }`;
export const HIGH = /* glsl */`
uniform highp sampler2D uHigh;
float highAt(vec2 p){ vec2 q = clamp((p + ${HALF.toFixed(1)}) / ${(SIZE / (N - 1)).toFixed(6)}, 0., ${(N - 1.01).toFixed(2)}); ivec2 i = ivec2(q); vec2 f = q - vec2(i); float a = texelFetch(uHigh, i, 0).r, b = texelFetch(uHigh, i + ivec2(1, 0), 0).r, c = texelFetch(uHigh, i + ivec2(0, 1), 0).r, d = texelFetch(uHigh, i + ivec2(1, 1), 0).r; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`;
export interface How { /** leaves let light through and move in the wind */ leaf?: number; /** extra code, see below */ vHead?: string; vBegin?: string; vNormal?: string; fHead?: string; fMap?: string; fRough?: string; fNormal?: string; fEnd?: string; uniforms?: Record<string, { value: unknown }>; key: string }
/** Puts our light and air into one of the usual materials */
export function wild<M extends Material>(m: M, h: How): M {
  m.onBeforeCompile = p => {
    Object.assign(p.uniforms, U, h.uniforms);
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uTime; uniform vec2 uWind;\n${h.vHead ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${h.vNormal ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${h.vBegin ?? ''}`)
      .replace('#include <project_vertex>', `vec4 atW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n atW = instanceMatrix * atW;\n#endif\n atW = modelMatrix * atW;\n${h.leaf ? `float sway = ${h.leaf.toFixed(2)} * (sin(uTime * 1.3 + atW.x * .35 + atW.z * .3) + .5 * sin(uTime * 2.9 + atW.x * 1.7 + atW.y * 2.1)); atW.xz += uWind * sway; ` : ''}vAt = atW.xyz; vec4 mvPosition = viewMatrix * atW; gl_Position = projectionMatrix * mvPosition;`);
    let f = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${HEAD}\n${h.fHead ?? ''}`).replace('#include <map_fragment>', `${h.leaf ? 'if (distance(vAt, uEye) < .35 + .55 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;' : ''}\n${h.fMap ?? '#include <map_fragment>'}`).replace('#include <roughnessmap_fragment>', h.fRough ?? '#include <roughnessmap_fragment>').replace('#include <normal_fragment_maps>', h.fNormal ?? '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', LIT).replace('#include <fog_fragment>', `gl_FragColor.rgb = airy(gl_FragColor.rgb, vAt);`).replace('#include <opaque_fragment>', `${h.leaf ? 'outgoingLight += diffuseColor.rgb * uGlow * sunM * pow(max(dot(normalize(vAt - uEye), uSun), 0.), 2.) * .55;' : ''}${h.fEnd ?? ''}\n#include <opaque_fragment>`);
    // the haze belongs before the picture is made ready for the screen
    f = f.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace(/gl_FragColor\.rgb = airy\(gl_FragColor\.rgb, vAt\);/, 'gl_FragColor.rgb = airy(gl_FragColor.rgb, vAt);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>'); p.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `bon-${h.key}`; return m;
}
const LIT = `float sunM = sunAt(vAt);\n${ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunM;')}`;
