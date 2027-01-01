import { isPc } from '../native'; import { Camera, CompressedArrayTexture, CompressedTexture, GLSL3, LinearFilter, LinearMipmapLinearFilter, LoadingManager, Mesh, PlaneGeometry, RawShaderMaterial, RepeatWrapping, WebGLArrayRenderTarget, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'; import { Q } from './quality'; import { worldFile, type GroundId } from '../../shared/dz/config';

/** The files of Dead Zone. They are not part of the app: they are fetched when somebody opens the game for the first time, and kept in the browser's cache storage. */
type Names = { [name: string]: [size: number, hash: string] }; export type Files = { v: string; total: number; files: Names; /** only for High and Ultra */ extra?: { total: number; files: Names }; /** music, fetched after everything else */ songs?: { total: number; files: Names }; /** the game Call Off Bera, fetched by who opens it */ bera?: { total: number; files: Names }; /** the jungle, fetched by who goes there */ bon?: { total: number; files: Names } };
const SHELF = 'deadzone';
/** the small ground that is being played, '' in the town: walls, lanes, houses and soil then come from its own folder */
let ground: GroundId | '' = ''; export const setGround = (g: GroundId | '') => { ground = g; }; export const onGround = () => ground; export const of = (own: string, town: string) => ground ? worldFile(ground, own) : town;
let base = '', list: Files | null = null, ktx: KTX2Loader | null = null;
const ready = new Map<string, ArrayBuffer>();
export const setBase = (server: string) => { base = `${server}/dz`; };
/** By hotspot what is missing comes from the phone of the host. Only what this very version of the app knows is taken: the list has to have the right sum, and every file the one in the list. */
let near: ((n: string) => string) | null = null; export const setSource = (f: ((n: string) => string) | null) => { near = f; };
const sum = async (b: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
/** a file of mine, for somebody in the same hotspot */
export async function mine(n: string, server: string): Promise<ArrayBuffer | null> { if (!base) setBase(server); const c = await shelf(), l = await c?.match(LIST); if (n === 'list9.json') return l ? l.arrayBuffer() : null; if (!list) { if (!l) return null; list = await l.json() as Files; } if (!where(n)) return null; return ready.get(n)?.slice(0) ?? (await c?.match(url(n)))?.arrayBuffer() ?? null; }
/** the list itself is kept beside the files; our window on a PC has an address of its own kind, which the browser does not keep things under */ const LIST = isPc ? 'https://dead-zone.local/list' : 'list';
const where = (n: string) => list!.files[n] ?? list!.extra?.files[n] ?? list!.songs?.files[n] ?? list!.bera?.files[n] ?? list!.bon?.files[n], url = (n: string) => `${base}/${n}?${where(n)![1]}`;
const shelf = async () => { try { return await caches.open(SHELF); } catch { return null; } };  // no cache storage: files then live only as long as the page

export async function plan(): Promise<{ total: number; have: number }> {
  const c = await shelf();
  try { const r = await fetch(`${base}/list9.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); list = await r.json() as Files; await c?.put(LIST, new Response(JSON.stringify(list))); }
  catch (e) {
    const old = await (await c?.match(LIST))?.arrayBuffer(); let own = old && await sum(old) === __DZLIST__ ? old : null; if (!own && near) try { const b = await (await fetch(near('list9.json'))).arrayBuffer(); if (await sum(b) === __DZLIST__) { own = b; await c?.put(LIST, new Response(b.slice(0))); } } catch (x) { console.error('the list of the host', x); }
    const b = own ?? old; if (!b) throw e; list = JSON.parse(new TextDecoder().decode(b)) as Files;
  }
  let have = 0; const keys = new Set((await c?.keys())?.map(k => k.url) ?? []), got = (n: string) => ready.has(n) || keys.has(new URL(url(n), location.href).href);
  for (const [n, [size]] of Object.entries(list.files)) if (got(n)) have += size;
  const more = Object.keys(list.extra?.files ?? {}); extra.total = list.extra?.total ?? 0; extra.have = more.length > 0 && more.every(got);
  return { total: list.total, have };
}
/** Fetches what is missing, three files at a time. Whatever has arrived stays, so a broken download goes on where it stopped. */
export async function fetchAll(step: (done: number, total: number) => void, stop: AbortSignal, what: { total: number; files: Names } = list!) {
  const c = await shelf(), names = Object.keys(what.files), keys = new Set((await c?.keys())?.map(k => k.url) ?? []); let done = 0; const todo: string[] = [];
  for (const n of names) if (ready.has(n) || keys.has(new URL(url(n), location.href).href)) done += what.files[n]![0]; else todo.push(n);
  step(done, what.total);
  const one = async () => {
    for (let n = todo.shift(); n; n = todo.shift()) {
      for (let k = 0; ; k++) {
        let got = 0;
        try {
          const r = await fetch(near ? near(n) : url(n), { signal: stop }); if (!r.ok || !r.body) throw new Error(`${n} ${r.status}`); const bits: Uint8Array[] = [], rd = r.body.getReader();
          for (;;) { const x = await rd.read(); if (x.done) break; bits.push(x.value); got += x.value.length; done += x.value.length; step(Math.min(done, what.total), what.total); }
          if (got !== what.files[n]![0]) throw new Error(`${n}: ${got} bytes`);
          const b = new Blob(bits as BlobPart[]); if (near && !(await sum(await b.arrayBuffer())).startsWith(what.files[n]![1])) throw new Error(`${n}: not the right file`); if (c) await c.put(url(n), new Response(b)); else ready.set(n, await b.arrayBuffer()); break;
        } catch (e) { done -= got; if (stop.aborted || k >= 4) throw e; await new Promise(ok => setTimeout(ok, 700 * (k + 1))); }
      }
    }
  };
  await Promise.all([one(), one(), one()]);
  const good = new Set([...Object.keys(list!.files), ...Object.keys(list!.extra?.files ?? {}), ...Object.keys(list!.songs?.files ?? {}), ...Object.keys(list!.bera?.files ?? {}), ...Object.keys(list!.bon?.files ?? {})].map(n => new URL(url(n), location.href).href)); for (const k of await c?.keys() ?? []) if (!good.has(k.url) && !k.url.endsWith('/list')) await c!.delete(k);
}
/** The pictures for close up. They come by themselves as soon as somebody chooses High or Ultra, and the game goes on meanwhile. */
/** Call Off Bera needs the files of Dead Zone (people, movements, sounds) and its own */
export async function planBera() { const c = await shelf(), l = list?.bera; if (!l) throw new Error('no files for bera'); const keys = new Set((await c?.keys())?.map(k => k.url) ?? []); let have = 0; for (const [n, [size]] of Object.entries(l.files)) if (ready.has(n) || keys.has(new URL(url(n), location.href).href)) have += size; return { total: l.total, have }; }
/** The jungle has files of its own and takes the weapons of Call Off Bera; nothing of Dead Zone is needed */
const jungle = () => { const b = list?.bon, f: Names = { ...b?.files }; if (!b) throw new Error('no files for the jungle'); for (const [n, x] of Object.entries(list!.bera?.files ?? {})) if (/^bera\/(gun\/|guns\.webp)/.test(n)) f[n] = x; return { files: f, total: Object.values(f).reduce((a, x) => a + x[0], 0) }; };
export async function planBon() { await plan(); const c = await shelf(), l = jungle(), keys = new Set((await c?.keys())?.map(k => k.url) ?? []); let have = 0; for (const [n, [size]] of Object.entries(l.files)) if (ready.has(n) || keys.has(new URL(url(n), location.href).href)) have += size; return { total: l.total, have }; }
export const fetchBon = (step: (done: number) => void, stop: AbortSignal) => fetchAll(step, stop, jungle());
export const fetchBera = (step: (done: number) => void, stop: AbortSignal) => fetchAll(step, stop, list!.bera!);
export const extra = { have: false, run: false, bad: false, done: 0, total: 0 }; const wait = new Set<() => void>(); export const onExtra = (f: () => void) => { wait.add(f); return () => { wait.delete(f); }; };
export async function getExtra() {
  if (extra.have || extra.run || !list?.extra) return; const tell = () => { for (const f of [...wait]) f(); }; let last = 0; extra.run = true; extra.bad = false; tell();
  try { await fetchAll(d => { extra.done = d; const t = performance.now(); if (t - last > 250) { last = t; tell(); } }, new AbortController().signal, list.extra); extra.have = true; } catch (e) { console.error(e); extra.bad = true; }
  extra.run = false; tell();
}
/** Which of these files are on the phone, also before the list has been read and without the internet. */
const byName = (l: readonly Request[], n: string) => l.find(k => new URL(k.url).pathname.endsWith(`/dz/${n}`));
export async function shelved(names: string[]): Promise<string[]> { const l = await (await shelf())?.keys() ?? []; return names.filter(n => ready.has(n) || byName(l, n)); }
/** such a file; null: it has not arrived yet */
export async function atHand(n: string): Promise<ArrayBuffer | null> { const c = await shelf(), k = byName(await c?.keys() ?? [], n); return ready.get(n)?.slice(0) ?? (k ? await (await c!.match(k))?.arrayBuffer() ?? null : null); }
export async function raw(n: string): Promise<ArrayBuffer> {
  const r = ready.get(n); if (r) return r.slice(0);
  const m = await (await shelf())?.match(url(n)) ?? await fetch(url(n)); if (!m.ok) throw new Error(`${n} ${m.status}`); return m.arrayBuffer();
}
/** header length, header, numbers. Names ending in .gz are packed. */
export async function open<T>(n: string): Promise<{ head: T; at: number; buf: ArrayBuffer }> {
  let b = await raw(n); if (n.endsWith('.gz')) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const k = new DataView(b).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, k))) as T, at: 4 + k, buf: b };
}
/** The decoder of the pictures comes from the shelf like everything else, so practice works without the internet. */
export async function useRenderer(gl: WebGLRenderer) { const [js, wasm] = await Promise.all([blobUrl('basis/basis_transcoder.js'), blobUrl('basis/basis_transcoder.wasm')]), m = new LoadingManager(); m.setURLModifier(u => u.endsWith('basis_transcoder.js') ? js : u.endsWith('basis_transcoder.wasm') ? wasm : u); ktx?.dispose(); ktx = new KTX2Loader(m).setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(gl); }
const sharpness = (n: string) => /^(town|fine)/.test(n) ? Q.aniso : Math.min(4, Q.aniso), shown = new Map<string, { t: CompressedTexture; skip: number }>();
/** skip = how many of the sharpest sizes to leave out, for phones with little memory */
export async function texture(n: string, skip = 0): Promise<Texture> {
  const b = await raw(n), t = await new Promise<CompressedTexture | CompressedArrayTexture>((ok, no) => ktx!.parse(b, x => ok(x as CompressedTexture), no));
  if (skip && t.mipmaps && t.mipmaps.length > skip + 3) { t.mipmaps = t.mipmaps.slice(skip); const m = t.mipmaps[0]!; t.image.width = m.width; t.image.height = m.height; }
  t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = sharpness(n); t.needsUpdate = true; if (!shown.has(n)) shown.set(n, { t, skip }); return t;
}
/** Another quality was chosen: every picture in use gets the size and the sharpness of that level, in its old place. */
export async function retexture(go: () => boolean) {
  for (const [n, s] of shown) { const skip = n.startsWith('fine') ? 0 : Q.texSkip, an = sharpness(n); if (s.skip === skip && s.t.anisotropy === an) continue; if (s.skip !== skip) { const keep = shown.get(n)!, x = await texture(n, skip) as CompressedTexture; if (!go()) return; keep.t.dispose(); keep.t.mipmaps = x.mipmaps; keep.t.image = x.image; keep.skip = skip; } s.t.anisotropy = an; s.t.needsUpdate = true; }
}

/** Some graphics drivers take a stack of packed pictures and then show it black, though single packed pictures work. So the game looks at the stack before a match. When nothing can be seen, the graphics chip unpacks one picture after the other into a plain stack, at most 512 pixels wide. A plain stack belongs to one renderer. */
export const stack = { plain: false };
export function usable(gl: WebGLRenderer, t: Texture): Texture {
  const from = t as CompressedArrayTexture, was = gl.getRenderTarget(), N = from.image.depth, cam = new Camera(), geo = new PlaneGeometry(2, 2);
  const draw = (code: string, value: Texture, to: WebGLRenderTarget, layer?: number) => { const m = new RawShaderMaterial({ glslVersion: GLSL3, depthTest: false, depthWrite: false, uniforms: { t: { value } }, vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; precision highp sampler2DArray; out vec4 o; ${code}` }), q = new Mesh(geo, m); q.frustumCulled = false; gl.setRenderTarget(to, layer); gl.render(q, cam); m.dispose(); };
  const look = (x: Texture) => { const r = new WebGLRenderTarget(4, 1, { depthBuffer: false }), p = new Uint8Array(16); draw(`uniform sampler2DArray t; void main(){ o = textureLod(t, vec3(.37, .61, floor(gl_FragCoord.x) * 11.), 2.); }`, x, r); gl.readRenderTargetPixels(r, 0, 0, 4, 1, p); r.dispose(); return [0, 4, 8, 12].filter(i => p[i]! + p[i + 1]! + p[i + 2]! > 24).length > 1; };
  let out = t; stack.plain = !look(t) || localStorage.getItem('dz-plain') === '1';
  if (stack.plain) {
    const most = Q.pbr ? 512 : 256, ms = from.mipmaps.filter(m => m.width <= most), { width: w, height: h } = ms[0]!, to = new WebGLArrayRenderTarget(w, h, N, { depthBuffer: false, generateMipmaps: false }); out = to.texture; out.colorSpace = t.colorSpace; out.wrapS = out.wrapT = RepeatWrapping; out.minFilter = LinearMipmapLinearFilter; out.magFilter = LinearFilter; out.anisotropy = t.anisotropy;
    for (let i = 0; i < N; i++) { const one = new CompressedTexture(ms.map(m => { const l = m.data.length / N; return { data: m.data.subarray(i * l, (i + 1) * l), width: m.width, height: m.height }; }) as CompressedTexture['mipmaps'], w, h, from.format, from.type); one.colorSpace = t.colorSpace; one.minFilter = one.magFilter = LinearFilter; one.needsUpdate = true; out.generateMipmaps = i === N - 1; draw(`uniform highp sampler2D t; void main(){ o = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }`, one, to, i); one.dispose(); }
    t.dispose(); console.info('Dead Zone: plain pictures', w, look(out) ? 'ok' : 'also black');
  }
  geo.dispose(); gl.setRenderTarget(was); return out;
}

/** A song as an address for a media element, which reads it bit by bit: unpacked a song would take 59 MB. Fetched when it is first wanted, one after the other, and kept. */
let line: Promise<unknown> = Promise.resolve(); const tunes = new Map<string, Promise<string>>();
export const songUrl = (n: string) => { let u = tunes.get(n); if (!u) { const f = list?.songs?.files[n]; u = !f ? Promise.reject(new Error(`no song ${n}`)) : (line = line.catch(() => {}).then(() => fetchAll(() => {}, new AbortController().signal, { total: f[0], files: { [n]: f } }))).then(() => raw(n)).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))); u.catch(() => setTimeout(() => tunes.delete(n), 8000)); tunes.set(n, u); } return u; };
/** all of them, so that they are there without the internet too */
export const getSongs = () => { for (const n of Object.keys(list?.songs?.files ?? {})) void songUrl(n).catch(e => console.warn('song', n, String(e))); };
const urls = new Map<string, Promise<string>>();
/** a picture of the pack for an <img> or a background */
export const blobUrl = (n: string) => { let u = urls.get(n); if (!u) { u = raw(n).then(b => URL.createObjectURL(new Blob([b], { type: 'image/webp' }))); u.catch(() => urls.delete(n)); urls.set(n, u); } return u; };
