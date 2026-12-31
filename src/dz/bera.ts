// The ground of Call Off Bera: streets and houses with photographed surfaces and relief, light of sky and bounce baked in Blender, a real sun with one sharp shadow picture. Its own shaders, nothing of Dead Zone's painted look. Made by tools/bera.
import { BufferAttribute, BufferGeometry, Color, DepthTexture, DoubleSide, FrontSide, GLSL3, Group, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, NoBlending, OrthographicCamera, PerspectiveCamera, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, BackSide, Texture, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget, Matrix4, type WebGLRenderer } from 'three';
import { blobUrl, open, texture, usable } from './pack'; import { Q } from './quality';
type Span = [at: number, n: number]; type Part = { k: 'wall' | 'sign' | 'grill' | 'prop'; n: number; p: Span; nn: Span; u: Span; lu: Span; t: Span; l: Span; i: Span; lo: number[]; hi: number[] };
type Head = { lo: number[]; span: number; ls: number; ts: number; layers: string[]; sun: number[]; mesh: Part[] };
/** film: strong light rolls off, colours stay full; shared by the ground, the sky and the weapon */
export const FILM = `uniform float uExp; vec3 film(vec3 c){ c *= uExp; vec3 x = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); x = clamp(x, 0., 1.); float l = dot(x, vec3(.2126, .7152, .0722)); x = mix(vec3(l), x, 1.12); x = mix(x, x * x * (3. - 2. * x), .06); return pow(max(x, 0.), vec3(1. / 2.2)); }`;
export const BERA_SUN = new Vector3(0.5274, 0.7478, 0.4032).normalize(), MEN = 8;
export const BU = { uExp: { value: 0.86 }, uSun: { value: BERA_SUN }, uSunC: { value: new Vector3(5.6, 4.75, 3.55) }, uSoft: { value: 1.0 }, uFogC: { value: new Vector3(0.62, 0.74, 0.88) }, tSky: { value: null as Texture | null }, tShade: { value: null as Texture | null }, uShade: { value: new Matrix4() }, uMen: { value: Array.from({ length: MEN }, () => new Vector4(0, -99, 0, 0)) }, uDot: { value: 1 / 2048 } };
const SKYF = `uniform sampler2D tSky; vec3 sky(vec3 d, float lod){ vec3 q = textureLod(tSky, vec2(atan(d.z, d.x) * .1591549 + .5, clamp((1. - asin(clamp(d.y, -1., 1.)) * .6366198) * .5 / .51953, 0., .999)), lod).rgb; return q * q * 4.; }`;
const VERT = `precision highp float; in vec4 pos; in vec4 nrm; in vec2 uvs; in vec2 uvl; in vec4 tint; in vec4 lum; uniform vec3 uLo; uniform float uSpan; uniform mat4 uShade; out vec3 vP; out vec3 vN; out vec2 vU; out vec2 vL; out vec3 vT; out vec4 vI; flat out float vK; out vec3 vS;
void main(){ vec3 p = pos.xyz * uSpan / 65535. + uLo; vP = p; vN = nrm.xyz; vU = uvs * vec2(1. / 2048., -1. / 2048.); vL = vec2(uvl.x, 1. - uvl.y); vT = tint.rgb * tint.rgb * 4.; vI = vec4(lum.rgb * lum.rgb * 4., step(.5, nrm.w)); vK = pos.w; vec4 s = uShade * vec4(p + nrm.xyz * .035, 1.); vS = s.xyz * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAG = `precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec2 vU; in vec2 vL; in vec3 vT; in vec4 vI; flat in float vK; in vec3 vS; out vec4 o;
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
  vec4 c = texture(tCol, vec3(vU, vK));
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
  if (vK > 11.5 && vK < 13.5) alb *= vec3(.60, .575, .54);
#endif
  vec3 g = texture(tLight, vL).rgb; vec3 amb = mix(vI.rgb, g * g * 4., vI.w); amb = amb * 1.45 + vec3(.085, .1, .125); amb *= .82 + .18 * n.y + .25 * max(0., dot(n - N, vec3(0., 1., 0.)));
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
  if (vK > 18.5) { vec3 R = reflect(-V, N); col = vec3(.012, .016, .02) + sky(vec3(R.x, abs(R.y) + .08, R.z), 2.) * ((.04 + .96 * pow(1. - max(dot(n, V), 0.), 5.)) * .9 + .10) * min(vec3(1.), amb * 1.6); }
#endif
  float fog = 1. - exp(-max(0., dist - 18.) * .0042); col = mix(col, uFogC * .9, fog * .75); o = vec4(film(col), 1.); }`;
const SHADE = 'precision highp float; in vec4 pos; in vec2 uvs; uniform vec3 uLo; uniform float uSpan; out vec2 vU; void main(){ vU = uvs * vec2(1. / 2048., -1. / 2048.); gl_Position = projectionMatrix * viewMatrix * vec4(pos.xyz * uSpan / 65535. + uLo, 1.); }';
export class BeraGround {
  root = new Group(); sky!: Mesh; private junk: { dispose(): void }[] = []; private target: WebGLRenderTarget | null = null; head!: Head; meshes: Mesh[] = [];
  async load(gl: WebGLRenderer, step?: (k: number) => void) {
    const { head, at, buf } = await open<Head>('bera/map.bin.gz'); this.head = head; step?.(0.2);
    const T = async (n: string) => { const t = usable(gl, await texture(n)); return t; }, pic = async (n: string, mips: boolean, turn = false) => { const i = new Image(); i.src = await blobUrl(n); await i.decode(); const t = new Texture(i); t.flipY = false; t.colorSpace = LinearSRGBColorSpace; t.generateMipmaps = mips; t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter; if (turn) t.wrapS = RepeatWrapping; t.needsUpdate = true; this.junk.push(t); return t; };
    const [walls, relief, sign, grill, props, propsN, light, sky] = await Promise.all([T('bera/walls.ktx2'), T('bera/relief.ktx2'), T('bera/sign.ktx2'), T('bera/grill.ktx2'), T('bera/props.ktx2'), T('bera/props_n.ktx2'), pic('bera/light.webp', false), pic('bera/sky.webp', true, true)]); BU.tSky.value = sky; step?.(0.7); for (const t of [walls, relief, props, propsN]) { t.anisotropy = Q.dots > 2 ? Math.max(4, Q.aniso) : Q.fps > 30 ? 2 : 1; t.needsUpdate = true; }
    const base = { uLo: { value: new Vector3(...head.lo) }, uSpan: { value: head.span }, tLight: { value: light }, ...BU }, make = (k: Part['k'], col: Texture, rel: Texture | null) => { const m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...base, tCol: { value: col }, tRel: { value: rel } }, side: k === 'grill' ? DoubleSide : FrontSide, defines: { ...(k === 'wall' && { WALL: 1 }), ...(k === 'grill' && { GRILL: 1 }), ...(rel && Q.fps > 30 && { RELIEF: 1 }), ...(Q.aa > 0 && { SOFT: Q.dots > 2 ? 2 : 1 }), MENS: Q.dots > 2 ? MEN : Q.fps > 30 ? 5 : 3 } }); m.toneMapped = false; m.fog = false; this.junk.push(m); return m; };
    const mats = { wall: make('wall', walls, relief), sign: make('sign', sign, null), grill: make('grill', grill, null), prop: make('prop', props, propsN) }; BU.uSoft.value = Q.dots > 2 ? 40 : 15;
    for (const p of head.mesh) {
      const g = new BufferGeometry(), A = (n: string, C: Uint16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor, s: Span, w: number, norm: boolean) => { const a = new C(buf.slice(at + s[0], at + s[0] + s[1] * C.BYTES_PER_ELEMENT)); g.setAttribute(n, new BufferAttribute(a, w, norm)); };
      A('pos', Uint16Array, p.p, 4, false); A('nrm', Int8Array, p.nn, 4, true); A('uvs', Uint16Array, p.u, 2, false); A('uvl', Uint16Array, p.lu, 2, true); A('tint', Uint8Array, p.t, 4, true); A('lum', Uint8Array, p.l, 4, true); const wide = p.n >= 65536; g.setIndex(new BufferAttribute(wide ? new Uint32Array(buf.slice(at + p.i[0], at + p.i[0] + p.i[1] * 4)) : new Uint16Array(buf.slice(at + p.i[0], at + p.i[0] + p.i[1] * 2)), 1));
      g.boundingSphere = null; const c = new Vector3((p.lo[0]! + p.hi[0]!) / 2, (p.lo[1]! + p.hi[1]!) / 2, (p.lo[2]! + p.hi[2]!) / 2), r = c.distanceTo(new Vector3(...p.lo)); g.computeBoundingSphere = () => {}; g.boundingSphere = { center: c, radius: r } as never; const { Sphere } = await import('three'); g.boundingSphere = new Sphere(c, r); const m = new Mesh(g, mats[p.k]); m.matrixAutoUpdate = false; m.name = p.k; m.renderOrder = p.k === 'wall' ? 1 : p.k === 'prop' ? 0 : 2; this.root.add(m); this.meshes.push(m); this.junk.push(g);
    }
    this.shade(gl, base, grill); step?.(0.9);
    this.sky = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({ glslVersion: GLSL3, side: BackSide, depthWrite: false, toneMapped: false, uniforms: { ...BU }, vertexShader: 'out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 50., 1.); gl_Position = p.xyww; }', fragmentShader: `precision highp float; in vec3 vD; out vec4 o; uniform vec3 uFogC; ${FILM} ${SKYF} void main(){ vec3 d = normalize(vD); vec3 c = sky(d, 0.); /* clear and strong, as after rain */ float l = dot(c, vec3(.3, .5, .2)); c = mix(vec3(l), c, 1.35) * vec3(1.32, 1.46, 1.72); c = mix(uFogC, c, smoothstep(-.02, .22, d.y)); o = vec4(film(c), 1.); }` })); this.sky.frustumCulled = false; this.sky.renderOrder = 90; this.root.add(this.sky);
  }
  /** once, before the match: how far the sun reaches */
  private shade(gl: WebGLRenderer, base: Record<string, { value: unknown }>, grill: Texture) {
    const S = Q.dots > 2 ? 4096 : Q.fps > 30 ? 3072 : 2048, d = new DepthTexture(S, S, UnsignedIntType); d.compareFunction = LessEqualCompare; d.minFilter = d.magFilter = LinearFilter; const rt = this.target = new WebGLRenderTarget(S, S, { depthTexture: d, depthBuffer: true }), cam = new OrthographicCamera(-50, 50, 36, -36, 1, 190); cam.position.copy(BERA_SUN).multiplyScalar(95); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); BU.uDot.value = 1.1 / S;
    BU.uShade.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const solid = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SHADE, fragmentShader: 'precision highp float; out vec4 o; void main(){ o = vec4(1.); }', uniforms: base, side: DoubleSide, blending: NoBlending, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 }), cut = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SHADE, fragmentShader: 'precision highp float; in vec2 vU; uniform sampler2D tCol; out vec4 o; void main(){ if (texture(tCol, vU).a < .4) discard; o = vec4(1.); }', uniforms: { ...base, tCol: { value: grill } }, side: DoubleSide, blending: NoBlending });
    const sc = new Scene(); for (const m of this.meshes) { const q = new Mesh(m.geometry, m.name === 'grill' ? cut : solid); q.frustumCulled = false; sc.add(q); } const old = gl.getRenderTarget(), auto = gl.shadowMap.enabled; gl.shadowMap.enabled = false; gl.setRenderTarget(rt); gl.clear(); gl.render(sc, cam); gl.setRenderTarget(old); gl.shadowMap.enabled = auto; solid.dispose(); cut.dispose(); BU.tShade.value = d;
  }
  /** those whose shadow falls on the street: the nearest ones */
  men(l: { x: number; y: number; z: number; h: number }[], cam: PerspectiveCamera) { const c = cam.position, s = l.map(m => ({ m, d: (m.x - c.x) ** 2 + (m.z - c.z) ** 2 })).sort((a, b) => a.d - b.d); BU.uMen.value.forEach((v, i) => { const q = s[i]?.m; if (q) v.set(q.x, q.y, q.z, q.h); else v.set(0, -99, 0, 0); }); }
  free() { for (const j of this.junk) j.dispose(); this.target?.dispose(); BU.tShade.value = BU.tSky.value = null; }
}
export const SKYC = new Color(0.62, 0.74, 0.88);
