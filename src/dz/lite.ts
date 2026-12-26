import { MeshLambertMaterial, MeshStandardMaterial, ShaderLib, type MeshStandardMaterialParameters, Mesh, Vector4, type Material, type Object3D } from 'three'; import { Q } from './quality';
/** The light way, for Smooth and Standard (since 3.8): all light is worked out in the corners of a shape and only spread between them. Baked light is in the shapes already, so a point of the picture costs one look into a texture and a few multiplications: no relief, no gloss, no shadow pictures. It takes the place of the engine's Lambert material; the marks (#include <…>) stay where our own materials put their parts. */
export const LITE = { dzSunC: { value: new Float32Array(3) }, dzSunD: { value: new Float32Array([0, 1, 0]) }, /** strength of the sky, times pi */ dzEnv: { value: new Float32Array([4]) } };
const SH = `uniform vec3 dzSH[9], dzTone[2], dzSunD; varying vec4 vDz; varying vec2 vDzF;
#ifdef DOUBLE_SIDED
varying vec3 vDzO;
#endif`;
const VERT = `#define LAMBERT
#define DZLITE
varying vec3 vViewPosition;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <skinning_pars_vertex>
#ifdef USE_FOG
uniform float fogDensity;
#endif
uniform float dzEnv[1]; varying vec3 vDzP; float dzSky = 1., dzSunB = 1.; vec3 dzAdd = vec3( 0. );
${SH}
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <beginnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	vViewPosition = - mvPosition.xyz; vec3 dzV = normalize( transformedNormal ), dzN = ( vec4( dzV, 0. ) * viewMatrix ).xyz; vDzP = ( vec4( mvPosition.xyz - viewMatrix[ 3 ].xyz, 0. ) * viewMatrix ).xyz;
	vec3 odd = dzSH[1] * dzN.y + dzSH[2] * dzN.z + dzSH[3] * dzN.x, even = dzSH[0] + dzSH[4] * ( dzN.x * dzN.y ) + dzSH[5] * ( dzN.y * dzN.z ) + dzSH[6] * ( 3. * dzN.z * dzN.z - 1. ) + dzSH[7] * ( dzN.x * dzN.z ) + dzSH[8] * ( dzN.x * dzN.x - dzN.y * dzN.y );
	vDzF.y = 1. + 3. * pow( 1. - abs( dot( dzV, normalize( vViewPosition ) ) ), 2. );
	/*light*/
	#ifdef DOUBLE_SIDED
	vDz.rgb = even * dzEnv[0] * dzSky + dzAdd; vDzO = odd * dzEnv[0] * dzSky;
	#else
	vDz.rgb = max( even + odd, 0. ) * dzEnv[0] * dzSky + dzAdd;
	#endif
	vDz.a = dot( dzN, dzSunD ) * dzSunB;
	#ifdef USE_FOG
	{ float q = fogDensity * vViewPosition.z; vDzF.x = 1. - exp( - q * q ); }
	#endif
}`;
const FRAG = `#define LAMBERT
#define DZLITE
uniform vec3 diffuse, emissive, dzSunC, dzTone[2]; uniform float opacity; uniform vec4 dzT[12];
varying vec3 vViewPosition, vDzP; varying vec4 vDz; varying vec2 vDzF;
#ifdef DOUBLE_SIDED
varying vec3 vDzO;
#endif
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#ifdef USE_FOG
uniform vec3 fogColor;
#endif
float dzSky = 1., dzSpec = 1., dzSunB = 1.; vec3 dzAdd = vec3( 0. );
#define DZRIM vDzF.y
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity ); vec3 totalEmissiveRadiance = emissive;
	#include <map_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <emissivemap_fragment>
	#include <lights_fragment_begin>
	#ifdef DOUBLE_SIDED
	float dzF = gl_FrontFacing ? 1. : - 1.; vec3 dzL = max( vDz.rgb + vDzO * dzF, 0. ) * dzSky + dzAdd;
	#else
	const float dzF = 1.; vec3 dzL = vDz.rgb * dzSky + dzAdd;
	#endif
	#ifdef DZLEAF
	dzL += dzSunC * ( ( max( vDz.a, 0. ) * .8 + .2 ) * dzSunB );
	#else
	dzL += dzSunC * ( max( vDz.a * dzF, 0. ) * dzSunB );
	#endif
	if ( dzT[0].w > 0. ) { vec3 l = dzT[0].xyz - vDzP; float d = length( l ); if ( d < dzT[0].w ) { l /= d; float k = smoothstep( dzT[1].w, dzT[1].w + ( 1. - dzT[1].w ) * .55, dot( - l, dzT[1].xyz ) ); if ( k > 0. ) dzL += dzT[2].rgb * k * ( .25 + .75 * abs( dot( normalize( cross( dFdx( vDzP ), dFdy( vDzP ) ) ), l ) ) ) * ( 1. - d / dzT[0].w ) / ( 1. + d * d * .03 ); } }
	vec3 outgoingLight = diffuseColor.rgb * dzL * RECIPROCAL_PI + totalEmissiveRadiance;
	#include <opaque_fragment>
	#ifdef TONE_MAPPING
	{ vec3 x = gl_FragColor.rgb * toneMappingExposure; x = ( x * ( 2.51 * x + .03 ) ) / ( x * ( 2.43 * x + .59 ) + .14 ); x = max( mix( vec3( dot( x, vec3( .2126, .7152, .0722 ) ) ), x, 1.12 ), 0. ); x = sqrt( min( x, 1. ) ); gl_FragColor.rgb = x * ( 1.1 - .1 * x ); }
	#else
	#include <colorspace_fragment>
	#endif
	#ifdef USE_FOG
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, vDzF.x );
	#endif
}`;
/** in the corners: here a material says what reaches it: dzSky, dzSunB, dzAdd */ export const LIGHT = '/*light*/';
export function installLite(shared: Record<string, unknown>) { const L = ShaderLib.lambert as unknown as { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }; L.vertexShader = VERT; L.fragmentShader = FRAG; Object.assign(L.uniforms, shared, LITE); }
/** a plain material, in the way of the chosen quality */
export const solid = (p: MeshStandardMaterialParameters): MeshStandardMaterial | MeshLambertMaterial => { if (Q.pbr) return new MeshStandardMaterial(p); const { roughness: _r, metalness: _m, ...q } = p; return new MeshLambertMaterial(q as object); };
/** people, their clothes and weapons, vehicles, loot: one light for the whole thing (sky, sun, bounce, lamp), measured where it is */
export const ONE_LIGHT = '{ dzSky = uLit.x; dzSunB = uLit.y; dzAdd = dzTone[0] * uLit.z + vec3(1., .66, .34) * uLit.w + dzTone[1] * vDzF.y; }';
/** the light of the thing that is just being drawn; many things share one material */
export const ONE = { value: new Vector4(1, 1, 0.05, 0) }; const DAY_ = new Vector4(1, 1, 0.05, 0);
/** gives everything under o its own light; the vector may change later */
export const lightBy = (o: Object3D, v: Vector4 = DAY_) => { o.traverse(x => { if (x instanceof Mesh) x.onBeforeRender = (_r, _s, _c, _g, m) => { ONE.value.copy(v); (m as Material & { uniformsNeedUpdate: boolean }).uniformsNeedUpdate = true; }; }); return o; };
/** a plain material that listens to that light */
export const solidLit = (p: MeshStandardMaterialParameters) => { const m = solid(p); if (!Q.pbr) { m.onBeforeCompile = s => { s.uniforms.uLit = ONE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uLit;').replace(LIGHT, ONE_LIGHT); }; m.customProgramCacheKey = () => 'lit1'; } return m; };
