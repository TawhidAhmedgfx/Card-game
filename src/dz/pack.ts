import { CompressedArrayTexture, CompressedTexture, LinearFilter, LinearMipmapLinearFilter, LoadingManager, RepeatWrapping, type Texture, type WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/** The files of Dead Zone. They are not part of the app: they are fetched when somebody opens the game for the first time, and kept in the browser's cache storage. */
export type Files = { v: string; total: number; files: { [name: string]: [size: number, hash: string] } };
const SHELF = 'deadzone';
let base = '', list: Files | null = null, ktx: KTX2Loader | null = null;
const ready = new Map<string, ArrayBuffer>();
export const setBase = (server: string) => { base = `${server}/dz`; };
const url = (n: string) => `${base}/${n}?${list!.files[n]![1]}`;
const shelf = async () => { try { return await caches.open(SHELF); } catch { return null; } };  // no cache storage: files then live only as long as the page

export async function plan(): Promise<{ total: number; have: number }> {
  const c = await shelf();
  try { const r = await fetch(`${base}/files.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); list = await r.json() as Files; await c?.put('list', new Response(JSON.stringify(list))); }
  catch (e) { const old = await c?.match('list'); if (!old) throw e; list = await old.json() as Files; }
  let have = 0; const keys = new Set((await c?.keys())?.map(k => k.url) ?? []);
  for (const [n, [size]] of Object.entries(list.files)) if (ready.has(n) || keys.has(new URL(url(n), location.href).href)) have += size;
  return { total: list.total, have };
}
/** Fetches what is missing, three files at a time. Whatever has arrived stays, so a broken download goes on where it stopped. */
export async function fetchAll(step: (done: number, total: number) => void, stop: AbortSignal) {
  const c = await shelf(), names = Object.keys(list!.files), keys = new Set((await c?.keys())?.map(k => k.url) ?? []); let done = 0; const todo: string[] = [];
  for (const n of names) if (ready.has(n) || keys.has(new URL(url(n), location.href).href)) done += list!.files[n]![0]; else todo.push(n);
  step(done, list!.total);
  const one = async () => {
    for (let n = todo.shift(); n; n = todo.shift()) {
      for (let k = 0; ; k++) {
        let got = 0;
        try {
          const r = await fetch(url(n), { signal: stop }); if (!r.ok || !r.body) throw new Error(`${n} ${r.status}`); const bits: Uint8Array[] = [], rd = r.body.getReader();
          for (;;) { const x = await rd.read(); if (x.done) break; bits.push(x.value); got += x.value.length; done += x.value.length; step(Math.min(done, list!.total), list!.total); }
          if (got !== list!.files[n]![0]) throw new Error(`${n}: ${got} bytes`);
          const b = new Blob(bits as BlobPart[]); if (c) await c.put(url(n), new Response(b)); else ready.set(n, await b.arrayBuffer()); break;
        } catch (e) { done -= got; if (stop.aborted || k >= 4) throw e; await new Promise(ok => setTimeout(ok, 700 * (k + 1))); }
      }
    }
  };
  await Promise.all([one(), one(), one()]);
  const good = new Set(names.map(n => new URL(url(n), location.href).href)); for (const k of await c?.keys() ?? []) if (!good.has(k.url) && !k.url.endsWith('/list')) await c!.delete(k);
}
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
/** skip = how many of the sharpest sizes to leave out, for phones with little memory */
export async function texture(n: string, skip = 0): Promise<Texture> {
  const b = await raw(n), t = await new Promise<CompressedTexture | CompressedArrayTexture>((ok, no) => ktx!.parse(b, x => ok(x as CompressedTexture), no));
  if (skip && t.mipmaps && t.mipmaps.length > skip + 3) { t.mipmaps = t.mipmaps.slice(skip); const m = t.mipmaps[0]!; t.image.width = m.width; t.image.height = m.height; }
  t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const urls = new Map<string, Promise<string>>();
/** a picture of the pack for an <img> or a background */
export const blobUrl = (n: string) => { let u = urls.get(n); if (!u) { u = raw(n).then(b => URL.createObjectURL(new Blob([b], { type: 'image/webp' }))); u.catch(() => urls.delete(n)); urls.set(n, u); } return u; };
