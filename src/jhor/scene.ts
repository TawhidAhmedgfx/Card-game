// Draws an arena: one shader for every surface, a sky, plants, and light that is worked out once at the start.
import * as THREE from 'three';
import { seeded } from '../../shared/jhor/data';
import { M, axes, type Arena, type Deco } from '../../shared/jhor/maps';

/** A small tile of soft noise; every surface takes its stains and grain from it. */
function noiseTile(n = 128) {
  const d = new Uint8Array(n * n * 4), rnd = seeded(9), layer = (f: number) => { const g = Array.from({ length: f * f }, rnd); return (x: number, y: number) => { const u = (x / n) * f, v = (y / n) * f, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), q = (p: number, r: number) => g[(p % f) + (r % f) * f]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
  const a = [layer(4), layer(8), layer(16), layer(32)], b = [layer(16), layer(32), layer(64)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (x + y * n) * 4; d[i] = (a[0](x, y) * 0.5 + a[1](x, y) * 0.27 + a[2](x, y) * 0.15 + a[3](x, y) * 0.08) * 255; d[i + 1] = (b[0](x, y) * 0.4 + b[1](x, y) * 0.35 + b[2](x, y) * 0.25) * 255; d[i + 2] = rnd() * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const VERT = `attribute vec4 face; attribute float mat; attribute vec3 lamp; varying vec4 vFace; varying float vMat; varying vec3 vLamp; varying vec3 vWp; varying vec3 vWn;`;
const FRAG = `uniform sampler2D uNoise; varying vec4 vFace; varying float vMat; varying vec3 vLamp; varying vec3 vWp; varying vec3 vWn;
float seam(float x, float every, float w){ float a = fwidth(x) * .7; float d = abs(fract(x / every + .5) - .5) * every; return 1. - smoothstep(w, w + a + .004, d); }`;
const PATTERN = `
{ int k = int(vMat + .5); vec3 an = abs(vWn); vec2 w = an.y > .6 ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy; vec2 q = vFace.xy + vFace.zw;
  float n = texture2D(uNoise, w * .045).r, g = texture2D(uNoise, w * .31).g, d = length(vViewPosition), near = 1. - smoothstep(14., 46., d), s = 1.;
  if (k == ${M.concrete}) { s = .82 + n * .3 + (g - .5) * .16; s *= 1. - .16 * near * max(seam(q.x, 2.4, .012), seam(q.y, 2.0, .012)); }
  else if (k == ${M.metal}) { s = .88 + n * .2 + (g - .5) * .07; s *= 1. - .2 * smoothstep(.62, .8, n) * g; }
  else if (k == ${M.ridge}) { float r = sin(q.x * 27.); s = mix(1., .8 + .26 * r, 1. - smoothstep(20., 60., d)) * (.84 + n * .28); s *= 1. - .3 * smoothstep(.6, .85, n + (g - .5) * .3); }
  else if (k == ${M.plank}) { float b = floor(q.y / .24), t = fract(sin(b * 12.9) * 43.7); s = (.8 + t * .24) * (.9 + .22 * texture2D(uNoise, vec2(q.x * .09 + t, q.y * 1.6)).g); s *= 1. - .42 * near * seam(q.y, .24, .012); }
  else if (k == ${M.stone}) { vec2 c = vec2(q.x / 1.15, q.y / .62); float row = floor(c.y); c.x += mod(row, 2.) * .5; float t = fract(sin(dot(vec2(floor(c.x), row), vec2(12.98, 78.2))) * 43758.5); if (vFace.z < 900.) { s = .78 + t * .26 + (g - .5) * .3; vec2 f = abs(fract(c) - .5) * vec2(1.15, .62), h = vec2(.575, .31) - f; s *= 1. - .42 * (1. - smoothstep(34., 70., d)) * (1. - smoothstep(.0, .05, min(h.x, h.y))); } else s = .72 + n * .46 + (g - .5) * .26;
    float moss = smoothstep(.5, .72, n + .22 * vWn.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .32, .09), moss * .62); }
  else if (k == ${M.grass}) { float a = texture2D(uNoise, vWp.xz * .012).r; s = .62 + a * .5 + (g - .5) * .42 * (1. - smoothstep(20., 70., d)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .35, .17), smoothstep(.56, .74, n) * .7); }
  else if (k == ${M.sand}) { float a = texture2D(uNoise, vWp.xz * .012).r; s = .76 + a * .3 + (g - .5) * .2 + .05 * sin((vWp.x + n * 5.) * 5.) * near; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .37, .19), smoothstep(.62, .78, a) * .4); }
  else if (k == ${M.panel}) { vec2 c = q / vec2(1.6, 1.6); float t = fract(sin(dot(floor(c), vec2(41.3, 17.7))) * 4375.5); s = .86 + t * .12 + (n - .5) * .24; float e = max(seam(q.x, 1.6, .02), seam(q.y, 1.6, .02)); s *= 1. - .5 * e * (1. - smoothstep(24., 60., d)); vec2 r = (abs(fract(c) - .5) - vec2(.42)) * 1.6; s += .22 * near * (1. - smoothstep(.02, .035, length(r))); }
  else if (k == ${M.hazard}) { float t = fract((q.x + q.y + vWp.y) * .9); s = t < .5 ? 1. : .13; }
  else if (k == ${M.bark}) { s = .72 + .5 * texture2D(uNoise, vec2(w.x * .7, w.y * .06)).g + (n - .5) * .2; }
  else if (k == ${M.bag}) { vec2 c = vec2(q.x / .56, q.y / .27); c.x += mod(floor(c.y), 2.) * .5; vec2 f = abs(fract(c) - .5); s = (1.06 - 1.5 * f.y * f.y - 1.1 * f.x * f.x * f.x) * (.88 + g * .2); }
  else if (k == ${M.grate}) { s = .9 + (n - .5) * .2; float e = max(seam(q.x, .2, .035), seam(q.y, .2, .035)); s *= mix(.72, mix(.46, 1.1, e), 1. - smoothstep(8., 26., d)); }
  if (vFace.z < 900. && k != ${M.glow}) { float e = min(vFace.z - abs(vFace.x), vFace.w - abs(vFace.y)), a = fwidth(e); s *= 1. + (.34 * (1. - smoothstep(.022, .034 + a, e)) - .13 * smoothstep(.03, .06, e) * (1. - smoothstep(.06, .3, e))) * (1. - smoothstep(26., 60., d)); }
  diffuseColor.rgb *= s; }`;
export function surface(noise: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = { value: noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = face; vMat = mat; vLamp = lamp; vWp = position; vWn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`).replace('#include <color_fragment>', `#include <color_fragment>\n${PATTERN}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += vLamp * diffuseColor.rgb; if (vMat > ${M.glow - 0.5} && vMat < ${M.glow + 0.5}) totalEmissiveRadiance += vColor.rgb * 1.25;`);
  };
  return m;
}

interface Part { pos: number[]; nor: number[]; col: number[]; face: number[]; mat: number[]; lamp: number[]; idx: number[] }
const part = (): Part => ({ pos: [], nor: [], col: [], face: [], mat: [], lamp: [], idx: [] });
/** Turns the list of solids into a few big meshes, cut by area so that what is behind you is not drawn. */
export function buildArena(a: Arena, mat: THREE.Material): THREE.Group {
  const cells = new Map<string, Part>(), CELL = 24, col = new THREE.Color(), lamp = new THREE.Color(), group = new THREE.Group(), lamps = a.lamps.map(l => ({ ...l, k: new THREE.Color(l.c) }));
  const vertex = (P: Part, x: number, y: number, z: number, nx: number, ny: number, nz: number, f: number[], m: number, low: number, high: number) => {
    // Corners near the floor and the undersides are a little darker, as if light could not get in
    const t = Math.min(1, Math.max(0, (y - low) / Math.max(0.6, Math.min(2.4, high - low)))), ao = m === M.glow ? 1 : (ny < -0.5 ? 0.58 : ny > 0.5 ? 1 : 0.72 + 0.28 * t); lamp.setRGB(0, 0, 0);
    for (const l of lamps) { const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z, d = Math.hypot(dx, dy, dz); if (d > l.r) continue; const s = (1 - d / l.r) ** 2 * Math.max(0, (dx * nx + dy * ny + dz * nz) / (d + 0.01) * 0.85 + 0.15) * 2.6; lamp.r += l.k.r * s; lamp.g += l.k.g * s; lamp.b += l.k.b * s; }
    P.pos.push(x, y, z); P.nor.push(nx, ny, nz); P.col.push(col.r * ao, col.g * ao, col.b * ao); P.face.push(...f); P.mat.push(m); P.lamp.push(lamp.r, lamp.g, lamp.b);
  };
  for (const s of a.solids) {
    const key = `${Math.floor(s.p[0] / CELL)},${Math.floor(s.p[2] / CELL)}${s.quiet ? 'q' : ''}`, P = cells.get(key) ?? part(); cells.set(key, P); col.set(s.c);
    const R = axes(s.y, s.x, s.z), [w, h, d] = s.d, put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, f: number[]) => vertex(P, s.p[0] + R[0] * x + R[3] * y + R[6] * z, s.p[1] + R[1] * x + R[4] * y + R[7] * z, s.p[2] + R[2] * x + R[5] * y + R[8] * z, R[0] * nx + R[3] * ny + R[6] * nz, R[1] * nx + R[4] * ny + R[7] * nz, R[2] * nx + R[5] * ny + R[8] * nz, f, s.m, s.p[1] - h / 2, s.p[1] + h / 2);
    if (s.s === 'b') {
      const faces: [number[], number[], number[], number, number, number][] = [[[1, 0, 0], [0, 0, -1], [0, 1, 0], d, h, w], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], d, h, w], [[0, 1, 0], [1, 0, 0], [0, 0, -1], w, d, h], [[0, -1, 0], [1, 0, 0], [0, 0, 1], w, d, h], [[0, 0, 1], [1, 0, 0], [0, 1, 0], w, h, d], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], w, h, d]];
      for (const [n, u, v, fu, fv, depth] of faces) {
        if (n[1] < 0 && !s.x && s.p[1] - h / 2 < 0.02) continue; // nobody sees the underside of what stands on the ground
        const nu = Math.max(1, Math.min(30, Math.round(fu / 3))), nv = Math.max(1, Math.min(30, Math.round(fv / 3))), o = P.pos.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = (i / nu - 0.5) * fu, y = (j / nv - 0.5) * fv; put(n[0] * depth / 2 + u[0] * x + v[0] * y, n[1] * depth / 2 + u[1] * x + v[1] * y, n[2] * depth / 2 + u[2] * x + v[2] * y, n[0], n[1], n[2], [x, y, fu / 2, fv / 2]); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = o + i + j * (nu + 1); P.idx.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1); }
      }
    } else if (s.s === 'c') {
      const r = w, N = r > 2 ? 28 : r > 0.6 ? 16 : 10, nh = Math.max(1, Math.round(h / 3)); let o = P.pos.length / 3;
      for (let j = 0; j <= nh; j++) for (let i = 0; i <= N; i++) { const t = (i / N) * 2 * Math.PI, y = (j / nh - 0.5) * h; put(Math.sin(t) * r, y, Math.cos(t) * r, Math.sin(t), 0, Math.cos(t), [(t - Math.PI) * r, y, 1e3, h / 2]); }
      for (let j = 0; j < nh; j++) for (let i = 0; i < N; i++) { const p = o + i + j * (N + 1); P.idx.push(p, p + 1, p + N + 2, p, p + N + 2, p + N + 1); }
      for (const q of [1, -1]) { o = P.pos.length / 3; put(0, (q * h) / 2, 0, 0, q, 0, [0, 0, 1e3, 1e3]); for (let i = 0; i <= N; i++) { const t = (i / N) * 2 * Math.PI; put(Math.sin(t) * r, (q * h) / 2, Math.cos(t) * r, 0, q, 0, [Math.sin(t) * r, Math.cos(t) * r, 1e3, 1e3]); } for (let i = 1; i <= N; i++) q > 0 ? P.idx.push(o, o + i, o + i + 1) : P.idx.push(o, o + i + 1, o + i); }
    } else { const g = rockShape(s.d, s.p), o = P.pos.length / 3; for (let i = 0; i < g.pos.length; i += 3) put(g.pos[i], g.pos[i + 1], g.pos[i + 2], g.nor[i], g.nor[i + 1], g.nor[i + 2], [0, 0, 1e3, 1e3]); for (let i = 0; i < g.pos.length / 3; i++) P.idx.push(o + i); }
  }
  for (const [key, P] of cells) {
    const g = new THREE.BufferGeometry(), f = (n: string, d: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, k)); f('position', P.pos, 3); f('normal', P.nor, 3); f('color', P.col, 3); f('face', P.face, 4); f('mat', P.mat, 1); f('lamp', P.lamp, 3); g.setIndex(P.idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = !key.endsWith('q'); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  return group;
}
/** The points of a rock: a ball pushed in and out, always the same for the same place. */
export function rockShape(d: readonly number[], p: readonly number[]) {
  const g = new THREE.IcosahedronGeometry(1, 2), pos = [...(g.getAttribute('position').array as Float32Array)], rnd = seeded(Math.round(p[0] * 31 + p[2] * 17)), dirs = Array.from({ length: 9 }, () => { const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize(); return { v, k: 0.62 + rnd() * 0.3 }; }), t = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) { t.set(pos[i], pos[i + 1], pos[i + 2]); for (const { v, k } of dirs) { const q = t.dot(v); if (q > k) t.addScaledVector(v, k - q); } pos[i] = t.x * d[0]; pos[i + 1] = t.y * d[1]; pos[i + 2] = t.z * d[2]; }
  g.dispose(); const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.computeVertexNormals(); return { pos, nor: [...(f.getAttribute('normal').array as Float32Array)] };
}

// ---------- Plants ----------
export function buildPlants(list: Deco[], wind: { value: number }): THREE.Mesh | null {
  if (!list.length) return null;
  const pos: number[] = [], col: number[] = [], bend: number[] = [], rnd = seeded(77), c = new THREE.Color(), v = new THREE.Vector3(), ball = new THREE.IcosahedronGeometry(1, 1).getAttribute('position').array as Float32Array;
  const tri = (a: number[], b: number[], d: number[], hue: number, sat: number, l: number, sway: number) => { for (const q of [a, b, d]) { pos.push(...q); c.setHSL(hue, sat, l * (0.86 + rnd() * 0.05)); col.push(c.r, c.g, c.b); bend.push(sway); } };
  const lump = (x: number, y: number, z: number, r: number, flat: number, hue: number, l: number, low: number, sway: number) => { const j = Array.from({ length: 42 }, () => 0.8 + rnd() * 0.36), key = (i: number) => Math.abs(Math.round(ball[i] * 97 + ball[i + 1] * 57 + ball[i + 2] * 31)) % 42; for (let i = 0; i < ball.length; i += 9) { const p = [0, 3, 6].map(k => { const q = j[key(i + k)] * r; return [x + ball[i + k] * q, Math.max(low, y + ball[i + k + 1] * q * flat), z + ball[i + k + 2] * q]; }), up = (p[0][1] + p[1][1] + p[2][1]) / 3 - y; tri(p[0], p[1], p[2], hue + (rnd() - 0.5) * 0.025, 0.46, l * (0.82 + 0.5 * Math.max(-0.5, up / r)), sway); } };
  const leaf = (o: THREE.Vector3, a: number, len: number, wide: number, up: number, drop: number, hue: number, l: number) => { const n = 4, side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); let p0: number[][] | null = null; for (let i = 0; i <= n; i++) { const t = i / n, w = wide * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - t * 0.35), y = up * t * len - drop * t * t * len; v.set(o.x + Math.sin(a) * len * t, o.y + y, o.z + Math.cos(a) * len * t); const q = [[v.x + side.x * w, v.y - w * 0.35, v.z + side.z * w], [v.x, v.y, v.z], [v.x - side.x * w, v.y - w * 0.35, v.z - side.z * w]]; if (p0) for (const k of [0, 1]) { tri(p0[k], q[k], q[k + 1], hue, 0.5, l * (k ? 0.86 : 1.06), 0.06 + t * 0.2); tri(p0[k], q[k + 1], p0[k + 1], hue, 0.5, l * (k ? 0.86 : 1.06), 0.06 + t * 0.2); } p0 = q; } };
  for (const { k, p: [x, y, z], n } of list) {
    if (k === 'bush') for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(), r = i ? n * 0.6 : 0; lump(x + Math.sin(a) * r, y + n * (i ? 0.42 : 0.72), z + Math.cos(a) * r, n * (i ? 0.62 : 0.78), 0.95, 0.27, 0.27, y, 0.05); }
    else if (k === 'crown') for (let i = 0; i < 6; i++) { const a = i * 1.26 + rnd(), r = i ? n * 0.55 : 0; lump(x + Math.sin(a) * r, y + (i ? -n * 0.08 : n * 0.24), z + Math.cos(a) * r, n * (i ? 0.5 : 0.62), 0.66, 0.28, 0.25, -9, 0.16); }
    else if (k === 'palm') { v.set(x, y, z); const o = v.clone(); for (let i = 0; i < 9; i++) leaf(o, (i / 9) * 6.28 + rnd() * 0.3, n, 0.42, 0.5 + rnd() * 0.3, 0.95 + rnd() * 0.3, 0.26, 0.3); }
    else if (k === 'fern') { const o = new THREE.Vector3(x, y, z); for (let i = 0; i < 6; i++) leaf(o, (i / 6) * 6.28 + rnd(), n * 1.3, 0.11, 0.9, 0.8, 0.25, 0.27); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1)); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  m.onBeforeCompile = s => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bend; uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += bend * vec2(sin(uT * 1.3 + position.x * .5 + position.y * .4), cos(uT * 1.1 + position.z * .6));');
    // Leaves right in front of the camera melt away, so a bush never covers the whole screen
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat far = 1. / gl_FragCoord.w; if (far < 4.4 && fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584)))) > smoothstep(2.6, 4.4, far)) discard;'); };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
}

export function buildSky(a: Arena, noise: THREE.Texture): THREE.Mesh | null {
  if (a.sky.inside) return null;
  const c = (x: number) => ({ value: new THREE.Color(x) });
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { up: c(a.sky.up), mid: c(a.sky.mid), low: c(a.sky.low), sunC: c(a.sky.sunC), sun: { value: new THREE.Vector3(...a.sky.sun).normalize() }, uNoise: { value: noise } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: 'uniform vec3 up, mid, low, sunC, sun; uniform sampler2D uNoise; varying vec3 d; void main(){ vec3 n = normalize(d); float h = max(n.y, 0.); vec3 c = mix(low, mid, smoothstep(0., .2, h)); c = mix(c, up, smoothstep(.12, .75, h)); float s = max(dot(n, sun), 0.); c += sunC * (pow(s, 500.) * 1.6 + pow(s, 16.) * .2); vec2 q = n.xz / (n.y + .22); float k = texture2D(uNoise, q * .11).r * .62 + texture2D(uNoise, q * .29 + .3).r * .38; c = mix(c, vec3(1.) * (.94 + .1 * s), smoothstep(.52, .74, k) * smoothstep(.03, .28, n.y) * .82); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}' });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), m); s.frustumCulled = false; s.renderOrder = -1; return s;
}
export interface World { scene: THREE.Scene; sun: THREE.DirectionalLight; wind: { value: number }; noise: THREE.Texture }
export function buildWorld(a: Arena, fine: boolean): World {
  const scene = new THREE.Scene(), noise = noiseTile(), wind = { value: 0 }, k = a.sky; scene.background = new THREE.Color(k.fog); scene.fog = new THREE.Fog(k.fog, k.inside ? 14 : 34, k.far);
  scene.add(buildArena(a, surface(noise))); const plants = buildPlants(a.deco, wind); if (plants) scene.add(plants); const sky = buildSky(a, noise); if (sky) scene.add(sky);
  scene.add(new THREE.HemisphereLight(k.hemiUp, k.hemiLow, k.hemiI)); const sun = new THREE.DirectionalLight(k.sunC, k.sunI), r = Math.hypot(...a.half) * 1.02, dir = new THREE.Vector3(...k.sun).normalize(); sun.position.copy(dir).multiplyScalar(90); scene.add(sun, sun.target);
  sun.castShadow = true; const s = sun.shadow; s.mapSize.setScalar(fine ? 4096 : 2048); Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 190 }); s.camera.updateProjectionMatrix(); s.bias = -0.0006; s.normalBias = fine ? 0.05 : 0.09; s.radius = 2; s.autoUpdate = false; s.needsUpdate = true; // nothing in the arena moves, so its shadows are drawn once
  return { scene, sun, wind, noise };
}
