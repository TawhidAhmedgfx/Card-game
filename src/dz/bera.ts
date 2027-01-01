// The ground of Call Off Bera: streets and houses with photographed surfaces and relief, light of sky and bounce baked in Blender, a real sun with one sharp shadow picture. Its own shaders, nothing of Dead Zone's painted look. Made by tools/bera.
import { BufferAttribute, BufferGeometry, Color, DepthTexture, DoubleSide, FrontSide, GLSL3, Group, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, NoBlending, OrthographicCamera, PerspectiveCamera, RepeatWrapping, Scene, ShaderMaterial, Sphere, SphereGeometry, BackSide, Texture, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget, Matrix4, type WebGLRenderer } from 'three';
import { blobUrl, open, texture, usable } from './pack'; import { Q } from './quality'; import { hyp } from './num'; import { cobOf, COBS } from '../../shared/dz/config';
type Span = [at: number, n: number]; type Part = { k: 'wall' | 'sign' | 'grill' | 'prop'; n: number; p: Span; nn: Span; u: Span; lu: Span; t: Span; l: Span; i: Span; lo: number[]; hi: number[] };
type Head = { lo: number[]; span: number; ls: number; ts: number; layers: string[]; sun: number[]; mesh: Part[] };
/** film: strong light rolls off, colours stay full; shared by the ground, the sky and the weapon */
export const FILM = `uniform float uExp; vec3 film(vec3 c){ c *= uExp; vec3 x = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); x = clamp(x, 0., 1.); float l = dot(x, vec3(.2126, .7152, .0722)); x = mix(vec3(l), x, 1.12); x = mix(x, x * x * (3. - 2. * x), .06); return pow(max(x, 0.), vec3(1. / 2.2)); }`;
export const BERA_SUN = new Vector3(0.5274, 0.7478, 0.4032).normalize(), MEN = 8;
export const BU = { uExp: { value: 0.86 }, uSun: { value: BERA_SUN }, uSunC: { value: new Vector3(5.6, 4.75, 3.55) }, uSoft: { value: 1.0 }, uFogC: { value: new Vector3(0.62, 0.74, 0.88) }, tSky: { value: null as Texture | null }, tShade: { value: null as Texture | null }, uShade: { value: new Matrix4() }, uMen: { value: Array.from({ length: MEN }, () => new Vector4(0, -99, 0, 0)) }, uDot: { value: 1 / 2048 } };
const SKYF = `uniform sampler2D tSky; vec3 sky(vec3 d, float lod){ vec3 q = textureLod(tSky, vec2(atan(d.z, d.x) * .1591549 + .5, clamp((1. - asin(clamp(d.y, -1., 1.)) * .6366198) * .5 / .51953, 0., .999)), lod).rgb; return q * q * 4.; }`;
const VERT = `precision highp float; in vec4 pos; in vec4 nrm; in vec2 uvs; in vec2 uvl; in vec4 tint; in vec4 lum; uniform vec3 uLo; uniform float uSpan; uniform mat4 uShade; out vec3 vP; out vec3 vN; out vec2 vU; out vec2 vL; out vec3 vT; out vec4 vI; flat out float vK; out vec3 vS; out float vG;
void main(){ vec3 p = pos.xyz * uSpan / 65535. + uLo; vP = p; vN = nrm.xyz; vU = uvs * vec2(1. / 2048., -1. / 2048.); vL = vec2(uvl.x, 1. - uvl.y); vT = tint.rgb * tint.rgb * 4.; vI = vec4(lum.rgb * lum.rgb * 4., step(.5, nrm.w)); vK = pos.w; vG = 1. - tint.a; vec4 s = uShade * vec4(p + nrm.xyz * .035, 1.); vS = s.xyz * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAG = `precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec2 vU; in vec2 vL; in vec3 vT; in vec4 vI; flat in float vK; in vec3 vS; in float vG; out vec4 o;
#ifdef WALL
uniform sampler2DArray tCol, tRel;
#else
uniform sampler2D tCol, tRel;
#endif
uniform sampler2D tLight; uniform sampler2DShadow tShade; uniform vec3 uSun, uSunC, uFogC; uniform float uSoft, uDot; uniform vec4 uMen[${MEN}]; ${FILM} ${SKYF}
/** what stands between a place and the sun, seen as an upright capsule */
float body(vec3 p, vec4 m){ vec3 b = p - vec3(m.x, m.y + .25, m.z); float h = m.w - .5, y = uSun.y, k = 1. - y * y, by = b.y, bs = dot(b, uSun), t = clamp((y * by - bs) / max(k, .001), 0., 9.); float a = clamp(by + t * y, 0., h); t = max(0., a * y - bs); vec3 q = b + uSun * t - vec3(0., a, 0.); return smoothstep(.13, .34, length(q)); }
void main(){
#ifdef WALL
  vec4 c = texture(tCol, vec3(vU, vK)); float grass = 0.; if (vG > .01) { vec3 q = texture(tCol, vec3(vU * .9, 20.)).rgb; grass = smoothstep(.35, .65, vG * 1.5 - .3 + (q.g - q.r) * 1.6 - (c.r - .16) * 1.2); c.rgb = mix(c.rgb, q, grass); }
#else
  vec4 c = texture(tCol, vU);
#endif
#ifdef GRILL
  if (c.a < .45) discard;
#endif
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vP); float dist = distance(cameraPosition, vP), rough = .8; vec3 n = N;
#ifdef RELIEF
  if (dist < uSoft) {
#ifdef WALL
    vec3 r = texture(tRel, vec3(vU, vK)).xyz;
#else
    vec3 r = texture(tRel, vU).xyz;
#endif
    rough = r.z; vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU); vec3 T = dx * uy.y - dy * ux.y, B = dy * ux.x - dx * uy.x; float inv = 1. / max(1e-9, sqrt(max(dot(T, T), dot(B, B)))) * sign(ux.x * uy.y - ux.y * uy.x); vec2 q = (r.xy * 2. - 1.) * 1.15 * (1. - smoothstep(uSoft * .6, uSoft, dist)); n = normalize(N + T * inv * q.x - B * inv * q.y);
  }
#endif
  vec3 alb = c.rgb * vT;
#ifdef WALL
  if (vK > 11.5 && vK < 13.5) alb *= mix(vec3(.60, .575, .54), vec3(.68, .62, .66), grass); else if (vK > 20.5 && vK < 21.5) alb *= mix(vec3(.70, .68, .66), vec3(.68, .62, .66), grass);
#endif
  vec3 g = texture(tLight, vL).rgb; vec3 amb = mix(vI.rgb, g * g * 4., vI.w); amb = amb * 1.45 + vec3(.085, .1, .125); amb *= .82 + .18 * n.y + .25 * max(0., dot(n - N, vec3(0., 1., 0.)));
#ifdef GRILL
  // leaves (the lower half of their picture): light comes through them, and they do not darken each other leaf by leaf
  if (vU.y > -.5) { float l = dot(alb, vec3(.3, .6, .1)); alb = mix(vec3(l), alb, .8) * vec3(1., .88, .95); float s = texture(tShade, vec3(vS.xy, vS.z - .005)); vec3 col = alb * (amb * 1.25 + uSunC * (.13 + .2 * abs(dot(N, uSun))) * mix(.35, 1., s)); float fog = 1. - exp(-max(0., dist - 18.) * .0042); o = vec4(film(mix(col, uFogC * .9, fog * .75)), 1.); return; }
#endif
  float nl = max(dot(n, uSun), 0.), sh = 0.; if (nl > 0. && dot(N, uSun) > .02) { sh = texture(tShade, vec3(vS.xy, vS.z)); 
#ifdef SOFT
#if SOFT == 1
    sh = (sh + texture(tShade, vS + vec3(uDot, uDot * .5, 0.)) + texture(tShade, vS + vec3(-uDot, -uDot * .5, 0.))) / 3.;
#else
    sh = (sh * 2. + texture(tShade, vS + vec3(uDot, uDot * .4, 0.)) + texture(tShade, vS + vec3(-uDot, -uDot * .4, 0.)) + texture(tShade, vS + vec3(uDot * .4, -uDot, 0.)) + texture(tShade, vS + vec3(-uDot * .4, uDot, 0.))) / 6.;
#endif
#endif
  }
  if (vP.y < 3.) for (int i = 0; i < MENS; i++) { vec4 m = uMen[i]; if (m.w <= 0.) break; vec2 d = vP.xz - m.xz; float l = dot(d, d); if (l > 16.) continue; if (sh > 0.) sh *= body(vP, m); amb *= 1. - .55 * exp(-l * 4.) * smoothstep(.9, 0., abs(vP.y - m.y)); }
  vec3 col = alb * (amb + uSunC * nl * sh);
#ifdef RELIEF
  /* gloss: the sun, and the sky in glass, metal and wet looking floors */ float f = .04 + .96 * pow(1. - max(dot(n, V), 0.), 5.); vec3 H = normalize(V + uSun); float a = rough * rough, d_ = max(dot(n, H), 0.), z = d_ * d_ * (a * a - 1.) + 1.; col += uSunC * nl * sh * min(4., a * a / (3.14159 * z * z) * .25) * .04 * 3.;
#endif
#ifdef WALL
  if (vK > 18.5 && vK < 19.5) { vec3 R = reflect(-V, N); col = vec3(.012, .016, .02) + sky(vec3(R.x, abs(R.y) + .08, R.z), 2.) * ((.04 + .96 * pow(1. - max(dot(n, V), 0.), 5.)) * .9 + .10) * min(vec3(1.), amb * 1.6); }
#endif
  float fog = 1. - exp(-max(0., dist - 18.) * .0042); col = mix(col, uFogC * .9, fog * .75); o = vec4(film(col), 1.); }`;
const SHADE = 'precision highp float; in vec4 pos; in vec2 uvs; uniform vec3 uLo; uniform float uSpan; out vec2 vU; void main(){ vU = uvs * vec2(1. / 2048., -1. / 2048.); gl_Position = projectionMatrix * viewMatrix * vec4(pos.xyz * uSpan / 65535. + uLo, 1.); }';
const SKY_V = 'out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 50., 1.); gl_Position = p.xyww; }',
  SKY_F = `precision highp float; in vec3 vD; out vec4 o; uniform vec3 uFogC; ${FILM} ${SKYF} void main(){ vec3 d = normalize(vD); vec3 c = sky(d, 0.); /* clear and strong, as after rain */ float l = dot(c, vec3(.3, .5, .2)); c = mix(vec3(l), c, 1.35) * vec3(1.32, 1.46, 1.72); c = mix(uFogC, c, smoothstep(-.02, .22, d.y)); o = vec4(film(c), 1.); }`;
/** one of the four grounds: its houses, its baked light and its sun shadow */
type Arena = { id: string; root: Group; meshes: Mesh[]; o: readonly [number, number]; lo: Vector3; span: number; light: Texture; mats: ShaderMaterial[]; target: WebGLRenderTarget | null; view: Matrix4; junk: { dispose(): void }[] };
export class BeraGround {
  root = new Group(); sky!: Mesh; private junk: { dispose(): void }[] = []; private col!: Record<Part['k'], Texture>; private rel!: Partial<Record<Part['k'], Texture>>; private all = new Map<string, Promise<Arena>>(); private have = new Map<string, Arena>(); private now = ''; private gone = false;
  private async pic(n: string, mips: boolean, turn = false) { const i = new Image(); i.src = await blobUrl(n); await i.decode(); const t = new Texture(i); t.flipY = false; t.colorSpace = LinearSRGBColorSpace; t.generateMipmaps = mips; t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter; if (turn) t.wrapS = RepeatWrapping; t.needsUpdate = true; return t; }
  /** what all grounds share, and the first of them */
  async load(gl: WebGLRenderer, step?: (k: number) => void) {
    const T = async (n: string) => usable(gl, await texture(n));
    const [walls, relief, sign, grill, props, propsN, sky] = await Promise.all([T('bera/walls.ktx2'), T('bera/relief.ktx2'), T('bera/sign.ktx2'), T('bera/grill.ktx2'), T('bera/props.ktx2'), T('bera/props_n.ktx2'), this.pic('bera/sky.webp', true, true)]); this.junk.push(sky); BU.tSky.value = sky; step?.(0.6); for (const t of [walls, relief, props, propsN]) { t.anisotropy = Q.dots > 2 ? Math.max(4, Q.aniso) : Q.fps > 30 ? 2 : 1; t.needsUpdate = true; }
    this.col = { wall: walls, sign, grill, prop: props }; this.rel = { wall: relief, prop: propsN }; BU.uSoft.value = Q.dots > 2 ? 40 : 15;
    this.sky = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({ glslVersion: GLSL3, side: BackSide, depthWrite: false, toneMapped: false, uniforms: { ...BU }, vertexShader: SKY_V, fragmentShader: SKY_F })); this.sky.frustumCulled = false; this.sky.renderOrder = 90; this.root.add(this.sky); this.ready(gl, await this.make(COBS[0]!.id)); this.at(gl, 0, 0); step?.(0.95);
  }
  /** fetches a ground and puts its houses together, not yet shown */
  private make(id: string) {
    let p = this.all.get(id); if (!p) { p = this.build(id).then(a => { if (this.gone) this.drop(a); else this.have.set(id, a); return a; }); p.catch(() => this.all.delete(id)); this.all.set(id, p); } return p;
  }
  private async build(id: string): Promise<Arena> {
    const [{ head, at, buf }, light] = await Promise.all([open<Head>(`bera/${id}/map.bin.gz`), this.pic(`bera/${id}/light.webp`, false)]), o = COBS.find(c => c.id === id)!.o, lo = new Vector3(head.lo[0]! + o[0], head.lo[1], head.lo[2]! + o[1]), junk: Arena['junk'] = [light], base = { uLo: { value: lo }, uSpan: { value: head.span }, tLight: { value: light }, ...BU }, mats: ShaderMaterial[] = [], root = new Group(), meshes: Mesh[] = [];
    const make = (k: Part['k']) => { const rel = this.rel[k] ?? null, m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...base, tCol: { value: this.col[k] }, tRel: { value: rel } }, side: k === 'grill' ? DoubleSide : FrontSide, defines: { ...(k === 'wall' && { WALL: 1 }), ...(k === 'grill' && { GRILL: 1 }), ...(rel && Q.fps > 30 && { RELIEF: 1 }), ...(Q.aa > 0 && { SOFT: Q.dots > 2 ? 2 : 1 }), MENS: Q.dots > 2 ? MEN : Q.fps > 30 ? 5 : 3 } }); m.toneMapped = false; m.fog = false; mats.push(m); return m; }, mat = { wall: make('wall'), sign: make('sign'), grill: make('grill'), prop: make('prop') };
    for (const p of head.mesh) {
      const g = new BufferGeometry(), A = (n: string, C: Uint16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor, s: Span, w: number, norm: boolean) => { const a = new C(buf.slice(at + s[0], at + s[0] + s[1] * C.BYTES_PER_ELEMENT)); g.setAttribute(n, new BufferAttribute(a, w, norm)); };
      A('pos', Uint16Array, p.p, 4, false); A('nrm', Int8Array, p.nn, 4, true); A('uvs', Uint16Array, p.u, 2, false); A('uvl', Uint16Array, p.lu, 2, true); A('tint', Uint8Array, p.t, 4, true); A('lum', Uint8Array, p.l, 4, true); g.setIndex(new BufferAttribute(p.n >= 65536 ? new Uint32Array(buf.slice(at + p.i[0], at + p.i[0] + p.i[1] * 4)) : new Uint16Array(buf.slice(at + p.i[0], at + p.i[0] + p.i[1] * 2)), 1));
      const a = new Vector3(...p.lo), b = new Vector3(...p.hi), c = a.clone().add(b).multiplyScalar(0.5); g.computeBoundingSphere = () => {}; g.boundingSphere = new Sphere(c.clone().setX(c.x + o[0]).setZ(c.z + o[1]), c.distanceTo(a)); const m = new Mesh(g, mat[p.k]); m.matrixAutoUpdate = false; m.name = p.k; m.renderOrder = p.k === 'wall' ? 1 : p.k === 'prop' ? 0 : 2; root.add(m); meshes.push(m); junk.push(g); await new Promise(r => setTimeout(r, 0)); /* never a long stop in the middle of a fight */
    }
    root.visible = false; this.root.add(root); return { id, root, meshes, o, lo, span: head.span, light, mats, target: null, view: new Matrix4(), junk };
  }
  /** once for each ground: how far the sun reaches. It also brings the houses to the graphics chip */
  private ready(gl: WebGLRenderer, a: Arena) {
    if (a.target) return; gl.initTexture(a.light); const S = Q.dots > 2 ? 4096 : Q.fps > 30 ? 3072 : 2048, d = new DepthTexture(S, S, UnsignedIntType); d.compareFunction = LessEqualCompare; d.minFilter = d.magFilter = LinearFilter; const rt = a.target = new WebGLRenderTarget(S, S, { depthTexture: d, depthBuffer: true }), cam = new OrthographicCamera(-50, 50, 36, -36, 1, 190), mid = new Vector3(a.o[0], 0, a.o[1]); cam.position.copy(BERA_SUN).multiplyScalar(95).add(mid); cam.lookAt(mid); cam.updateMatrixWorld(); BU.uDot.value = 1.1 / S;
    a.view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const base = { uLo: { value: a.lo }, uSpan: { value: a.span } }, solid = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SHADE, fragmentShader: 'precision highp float; out vec4 o; void main(){ o = vec4(1.); }', uniforms: base, side: DoubleSide, blending: NoBlending, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 }), cut = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SHADE, fragmentShader: 'precision highp float; in vec2 vU; uniform sampler2D tCol; out vec4 o; void main(){ if (texture(tCol, vU).a < .4) discard; o = vec4(1.); }', uniforms: { ...base, tCol: { value: this.col.grill } }, side: DoubleSide, blending: NoBlending });
    const sc = new Scene(); for (const m of a.meshes) { const q = new Mesh(m.geometry, m.name === 'grill' ? cut : solid); q.frustumCulled = false; sc.add(q); } const old = gl.getRenderTarget(), auto = gl.shadowMap.enabled; gl.shadowMap.enabled = false; gl.setRenderTarget(rt); gl.clear(); gl.render(sc, cam); gl.setRenderTarget(old); gl.shadowMap.enabled = auto; solid.dispose(); cut.dispose();
  }
  /** round n comes next. While they still fight (-n) the ground is only fetched and built; in the pause it goes to the graphics chip, so that the change itself costs nothing. Grounds that are far away in time are let go */
  ahead(gl: WebGLRenderer, n: number) { const id = cobOf(Math.abs(n)).id; for (const [k, a] of this.have) if (k !== id && k !== this.now) { this.have.delete(k); this.all.delete(k); this.drop(a); } void this.make(id).then(a => { if (n > 0 && !this.gone) this.ready(gl, a); }).catch(e => console.error('ground', e)); }
  /** shows the ground the eye is in. true: it is there */
  at(gl: WebGLRenderer, x: number, z: number): boolean {
    const c = COBS.reduce((a, b) => hyp(b.o[0] - x, b.o[1] - z) < hyp(a.o[0] - x, a.o[1] - z) ? b : a), a = this.have.get(c.id); if (!a) { for (const q of this.have.values()) q.root.visible = false; this.now = ''; void this.make(c.id).catch(() => {}); return false; } if (this.now === c.id) return true;
    this.ready(gl, a); this.now = c.id; BU.tShade.value = a.target!.depthTexture; BU.uShade.value.copy(a.view); for (const q of this.have.values()) q.root.visible = q === a; return true;
  }
  private drop(a: Arena) { a.root.removeFromParent(); for (const j of [...a.junk, ...a.mats]) j.dispose(); a.target?.dispose(); }
  /** those whose shadow falls on the street: the nearest ones */
  men(l: { x: number; y: number; z: number; h: number }[], cam: PerspectiveCamera) { const c = cam.position, s = l.map(m => ({ m, d: (m.x - c.x) ** 2 + (m.z - c.z) ** 2 })).sort((a, b) => a.d - b.d); BU.uMen.value.forEach((v, i) => { const q = s[i]?.m; if (q) v.set(q.x, q.y, q.z, q.h); else v.set(0, -99, 0, 0); }); }
  free() { this.gone = true; for (const a of this.have.values()) this.drop(a); this.have.clear(); for (const j of this.junk) j.dispose(); BU.tShade.value = BU.tSky.value = null; }
}
export const SKYC = new Color(0.62, 0.74, 0.88);
