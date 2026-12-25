import { BackSide, BoxGeometry, Color, DirectionalLight, Mesh, OrthographicCamera, PMREMGenerator, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type WebGLRenderer, FogExp2 } from 'three';
import { Q } from './quality';

/** Light and air of a match. Baked light (how much sky, sun, bounce and lamp reaches a point) meets the real sun, whose shadows are only drawn near the player. */
export type Weather = 'day' | 'evening' | 'rain';
type W = { dir: Vector3; sun: [number, number, number]; zen: [number, number, number]; hor: [number, number, number]; glow: [number, number, number]; fog: [number, number, number]; dens: number; lamp: number; wet: number; sw: [number, number]; env: number; cloud: [number, number]; bounce: [number, number, number]; /** soft light in a room far from every window: enough to see somebody there */ room: [number, number, number]; exp: number };
export const WEATHER: Record<Weather, W> = {
  day: { dir: new Vector3(0.55, 0.78, 0.42).normalize(), sun: [4.5, 4.08, 3.42], zen: [0.13, 0.29, 0.62], hor: [0.62, 0.74, 0.86], glow: [1, 0.86, 0.62], fog: [0.63, 0.71, 0.78], dens: 0.0021, lamp: 0.4, wet: 0, sw: [1, 0], env: 1.3, cloud: [0.52, 1], bounce: [1, 0.92, 0.8], room: [0.72, 0.685, 0.63], exp: 0.92 },
  evening: { dir: new Vector3(-0.86, 0.30, 0.34).normalize(), sun: [4.9, 2.55, 1.05], zen: [0.12, 0.17, 0.36], hor: [0.62, 0.44, 0.38], glow: [1.5, 0.62, 0.2], fog: [0.62, 0.46, 0.38], dens: 0.0031, lamp: 1.5, wet: 0, sw: [0, 1], env: 2, cloud: [0.5, 0.9], bounce: [0.7, 0.42, 0.25], room: [0.3, 0.265, 0.23], exp: 1.18 },
  rain: { dir: new Vector3(0.3, 0.9, 0.2).normalize(), sun: [0.001, 0.001, 0.001], zen: [0.26, 0.3, 0.34], hor: [0.44, 0.48, 0.51], glow: [0, 0, 0], fog: [0.41, 0.45, 0.48], dens: 0.0052, lamp: 1.1, wet: 1, sw: [0, 0], env: 2, cloud: [0.2, 0.25], bounce: [0.12, 0.13, 0.14], room: [0.27, 0.28, 0.29], exp: 1.2 },
};
/** shared by all our materials */
export const U = { uTime: { value: 0 }, uSunW: { value: new Vector2(1, 0) }, uLamp: { value: 0.25 }, uWet: { value: 0 }, uBounce: { value: new Color() }, uRoom: { value: new Color() }, /** where most of the soft light comes from: above, and a little from one side */ uAmbD: { value: new Vector3(0.42, 0.78, 0.46) }, uWind: { value: 1 }, uZone: { value: [0, 0, 1e6, 0] as number[] } };
export const PARS = `uniform vec2 uSunW; uniform float uLamp, uWet, uTime; uniform vec3 uBounce, uRoom, uAmbD;`;
let done = false;
/** our three light values join the light sums of every material of the engine */
export function patchEngine() {
  if (done) return; done = true; const C = ShaderChunk as unknown as Record<string, string>, rep = (k: string, a: string, b: string) => { if (!C[k]!.includes(a)) throw new Error('engine changed: ' + k); C[k] = C[k]!.replace(a, b); };
  rep('lights_pars_begin', 'uniform bool receiveShadow;', 'uniform bool receiveShadow;\nfloat dzSky = 1., dzSpec = 1., dzSunB = 1.; vec3 dzAdd = vec3(0.);');
  rep('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', 'irradiance += getIBLIrradiance( geometryNormal ) * dzSky + dzAdd;'); rep('lights_fragment_maps', 'radiance += iblRadiance;', 'radiance += iblRadiance * dzSpec;');
  // what nobody would see is not worked out: the mirror of the sky on rough walls, and, below High, soft rims of shadows (the chip mixes four points by itself)
  rep('lights_fragment_maps', 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance = vec3( 0. ); if ( dzSpec > .004 ) iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );');
  rep('shadowmap_pars_fragment', 'vec2 radius = shadowRadius * texelSize;', 'if ( shadowRadius < .05 ) return mix( 1.0, texture( shadowMap, shadowCoord.xyz ), shadowIntensity );\n\t\t\t\tvec2 radius = shadowRadius * texelSize;');
  // directional light 0: the standing town, drawn now and then. Light 1: moving things, drawn every frame. Both darken the same sun.
  const L = C.lights_fragment_begin!, i = L.indexOf('DirectionalLight directionalLight;'), a = L.slice(0, i); let b = L.slice(i); const e = b.indexOf('#pragma unroll_loop_end'); let d = b.slice(0, e); b = b.slice(e);
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', sh = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/; if (!d.includes(call) || !sh.test(d)) throw new Error('engine changed: sun');
  d = d.replace(sh, (_m, g: string) => `{ float s = $S; float w = 1.; if (UNROLLED_LOOP_INDEX == 0) { vec3 q = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w; w = 1. - smoothstep(.43, .49, max(abs(q.x - .5), abs(q.y - .5))); } if (w > 0. && dzSun > .01 && dot(geometryNormal, directionalLight.direction) > 0.) s = ${g}; dzSun *= UNROLLED_LOOP_INDEX == 0 ? mix(dzSunB, s, w) : s; }`.replace('$S', '1.')).replace(call, '').replace('#pragma unroll_loop_start', 'float dzSun = 1.;\n\t#if NUM_DIR_LIGHT_SHADOWS == 0\n\tdzSun = dzSunB;\n\t#endif\n\t#pragma unroll_loop_start');
  b = b.replace('#pragma unroll_loop_end', `#pragma unroll_loop_end\n\tdirectionalLight = directionalLights[ 0 ]; getDirectionalLightInfo( directionalLight, directLight ); 
	#ifndef DZLEAF
	dzSun *= smoothstep(.015, .13, dot(nonPerturbedNormal, directLight.direction)); /* light that only just grazes a wall: there the shadow picture is too coarse and would draw stripes */
	#endif
	directLight.color *= dzSun; ${call}`); C.lights_fragment_begin = a + d + b;
  // film: soft shoulder, slightly cool shadows, warm lights, a little more colour in the middle
  rep('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 x = color * toneMappingExposure; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); x = clamp(x, 0., 1.); float l = dot(x, vec3(.2126, .7152, .0722));
  x = mix(vec3(l), x, 1.1); x *= mix(vec3(.955, 1., 1.055), vec3(1.03, 1., .955), smoothstep(.05, .75, l)); x = mix(x, x * x * (3. - 2. * x), .12); return clamp(x, 0., 1.); }`);
}
const NOISE = `float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); } float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.07 + 11.3; a *= .5; } return s; }`;
export class Look {
  sun = new DirectionalLight(); near = new DirectionalLight(); sky: Mesh<SphereGeometry, ShaderMaterial>; w: W = WEATHER.day; name: Weather = 'day'; fog = new FogExp2(0xffffff, 0.002); private pm: PMREMGenerator; private env: WebGLRenderTarget | null = null; private still = new Scene(); private none = new OrthographicCamera(-1, 1, 1, -1, 0.1, 0.2); private tiny = new WebGLRenderTarget(1, 1); private at = new Vector3(1e9, 0, 0); half = 58;
  constructor(public gl: WebGLRenderer, public scene: Scene) {
    this.pm = new PMREMGenerator(gl); this.sky = new Mesh(new SphereGeometry(1, 40, 24), new ShaderMaterial({ side: BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { ...U, uDir: { value: new Vector3() }, uZen: { value: new Color() }, uHor: { value: new Color() }, uGlow: { value: new Color() }, uCloud: { value: new Vector2() }, uFog: { value: new Color() }, uAlt: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 50., 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uDir, uZen, uHor, uGlow, uFog; uniform vec2 uCloud; uniform float uTime, uAlt; ${NOISE}
void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.); vec3 c = mix(uHor, uZen, pow(h, .52)); float s = max(dot(d, uDir), 0.); c += uGlow * (pow(s, 6.) * .22 + pow(s, 90.) * .7) * (.35 + .65 * exp(-h * 2.)); 
if (d.y > .015) { vec2 p = d.xz / (d.y + .16) * 1.15 + uTime * .0022; float n = fb(p * 1.3), m = fb(p * 1.3 + uDir.xz * .16 + .02); float a = smoothstep(uCloud.x, uCloud.x + .3, n) * smoothstep(.0, .22, d.y); float lit = clamp(.62 + (n - m) * 3.2, 0., 1.4); vec3 k = mix(uHor * .62 + uZen * .25, vec3(.98, .97, .95) * (.55 + dot(uGlow, vec3(.3)) * .5) + uGlow * .18, lit); c = mix(c, k, a * uCloud.y * .92); }
c += uGlow * smoothstep(.99955, .99985, s) * 14.; c = mix(uFog, c, smoothstep(-.02, .10 + .0, d.y)); if (d.y < 0.) c = mix(uFog, uFog * .72, min(1., -d.y * 3.) * uAlt); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); this.sky.frustumCulled = false; this.sky.renderOrder = 90; /* last: behind houses nobody sees it, so nobody pays for it */ scene.add(this.sky); scene.fog = this.fog; scene.add(this.sun, this.sun.target, this.near, this.near.target); this.near.intensity = 1; this.sun.name = 'still'; this.none.position.set(0, 9000, 0); this.none.updateMatrixWorld();
  }
  set(n: Weather) {
    const w = this.w = WEATHER[n], gl = this.gl, u = this.sky.material.uniforms; this.name = n; const c = (k: string, v: number[]) => (u[k]!.value as Color).setRGB(v[0]!, v[1]!, v[2]!); u.uDir!.value.copy(w.dir); c('uZen', w.zen); c('uHor', w.hor); c('uGlow', w.glow); c('uFog', w.fog); u.uCloud!.value.set(...w.cloud); this.sun.color.setRGB(...w.sun); this.near.color.setRGB(0, 0, 0); this.fog.color.setRGB(...w.fog); this.fog.density = w.dens;
    U.uSunW.value.set(...w.sw); U.uLamp.value = w.lamp; U.uWet.value = w.wet; U.uBounce.value.setRGB(...w.bounce); U.uRoom.value.setRGB(...w.room); gl.toneMappingExposure = w.exp;
    // the sky as the source of all soft light, with a ground below it
    const s = new Scene(), dome = new Mesh(this.sky.geometry, this.sky.material), g = new Mesh(new BoxGeometry(80, 1, 80), new ShaderMaterial({ uniforms: { c: { value: new Color(w.fog[0] * 0.34 + w.bounce[0] * 0.1, w.fog[1] * 0.31 + w.bounce[1] * 0.09, w.fog[2] * 0.24 + w.bounce[2] * 0.05) } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }' })); g.position.y = -4; dome.frustumCulled = false; s.add(dome, g); const tm = gl.toneMapping; gl.toneMapping = 0; const e = this.pm.fromScene(s, 0.02, 0.1, 100); gl.toneMapping = tm; this.env?.dispose(); this.env = e; this.scene.environment = e.texture; this.scene.environmentIntensity = w.env; g.geometry.dispose(); g.material.dispose();
    this.shadows();
  }
  private wants() { return `${Q.shadows}${Q.reach}${Q.fine}${this.name}`; } private built = '';
  /** size and reach of the two shadow pictures, as the quality wants them */
  shadows() {
    this.built = this.wants(); const on = Q.shadows > 0 && this.name !== 'rain'; this.half = (Q.shadows >= 2048 ? 66 : Q.shadows >= 1536 ? 56 : 42) * Q.reach; for (const [l, h, k] of [[this.sun, this.half, Q.shadows >= 1536 ? 2048 : 1024], [this.near, 20, Q.fine > 1 ? 2048 : 1024]] as const) { l.castShadow = on; l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.mapSize.set(k, k); Object.assign(l.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 320 }); l.shadow.camera.updateProjectionMatrix(); l.shadow.bias = h > 30 ? -0.0004 : -0.00011; l.shadow.normalBias = h > 30 ? 0.06 : 0.02; l.shadow.radius = !Q.fine ? 0 : h > 30 ? 1.4 : 2; } this.near.visible = on; this.sun.shadow.autoUpdate = false; this.at.set(1e9, 0, 0);
  }
  private blank = false;
  private aim(l: DirectionalLight, p: Vector3, half: number) { const t = 2 * half / l.shadow.mapSize.x, d = this.w.dir, r = new Vector3(0, 1, 0).cross(d).normalize(), u = d.clone().cross(r), a = Math.round(p.dot(r) / t) * t, b = Math.round(p.dot(u) / t) * t, c = p.dot(d); const q = r.multiplyScalar(a).add(u.multiplyScalar(b)).add(d.clone().multiplyScalar(c)); l.target.position.copy(q); l.position.copy(q).addScaledVector(d, 160); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
  /** p: the player. still: everything that stands. prepare is called around the drawing of the still shadow. */
  frame(dt: number, p: Vector3, still: Object3D[], prepare: (on: boolean) => void) {
    U.uTime.value += dt; if (this.built !== this.wants()) this.shadows(); if (!this.sun.castShadow) { this.aim(this.sun, p, 50); return; }
    if (Q.live) { this.near.shadow.autoUpdate = true; this.blank = false; this.aim(this.near, p, 20); } else if (!this.blank) { this.blank = true; this.near.shadow.autoUpdate = false; this.near.shadow.needsUpdate = true; this.aim(this.near, new Vector3(p.x, p.y - 9000, p.z), 20); }  // one empty shadow, then none: no new shaders in the middle of a match
    if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > this.half * 0.24 || Math.abs(p.y - this.at.y) > 12) { this.at.copy(p); this.aim(this.sun, p, this.half); prepare(true); const s = this.still; s.children = [this.sun, this.sun.target, ...still]; s.matrixWorldAutoUpdate = false; this.sun.shadow.needsUpdate = true; const gl = this.gl, t = gl.getRenderTarget(); gl.setRenderTarget(this.tiny); gl.render(s, this.none); gl.setRenderTarget(t); s.children = []; prepare(false); }
  }
  redraw() { this.at.set(1e9, 0, 0); }
  free() { this.env?.dispose(); this.pm.dispose(); this.tiny.dispose(); this.sun.shadow.map?.dispose(); this.near.shadow.map?.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose(); }
}
export const farOf = (c: PerspectiveCamera) => { c.far = Q.view * 3.2; c.updateProjectionMatrix(); };
export { NOISE };
