/** Unpacks one shape of the town. No engine in here: it also runs in the worker, so that walking into a new street never stops the picture. */
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import layers from '../../shared/dz/layers.json';
export type Shape = { n: number; i: number; j: number; k: number }; export type Bare = { p: Int16Array; nn: Int8Array; u: Int16Array; t: Uint8Array; l: Uint8Array; I: Uint16Array | Uint32Array };
const SIGN = layers.findIndex(l => l.n === 'sign0'), POST = layers.findIndex(l => l.n === 'post');
/** v: the points, x: the three lists of triangles */
export function unpack(c: Shape, v: Uint8Array, x: Uint8Array[]): Bare {

  const n = c.n, V = new Uint8Array(n * 24); MeshoptDecoder.decodeVertexBuffer(V, n, 24, v); const V4 = new Uint32Array(V.buffer), p = new Int16Array(n * 4), u = new Int16Array(n * 2), nn = new Int8Array(n * 4), t = new Uint8Array(n * 4), l = new Uint8Array(n * 4), [p4, u4, n4, t4, l4] = [p, u, nn, t, l].map(a => new Uint32Array(a.buffer)) as [Uint32Array, Uint32Array, Uint32Array, Uint32Array, Uint32Array];
  for (let i = 0, a = 0; i < n; i++, a += 6) { p4[i * 2] = V4[a]!; p4[i * 2 + 1] = V4[a + 1]!; n4[i] = V4[a + 2]!; u4[i] = V4[a + 3]!; t4[i] = V4[a + 4]!; l4[i] = V4[a + 5]!; } // four bytes at a time
  const w = n > 65535 ? 4 : 2, tot = c.i + c.j + c.k, I = w === 4 ? new Uint32Array(tot) : new Uint16Array(tot); let o = 0; [c.i, c.j, c.k].forEach((m, q) => { if (m) { MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer, o * w, m * w), m, w, x[q]!); o += m; } });
  // Signboards are painted twice as wide as high, but most hang as long boards: there the empty edge above and below stays outside, so that no letter is pressed flat. And the posters on the electric poles were packed standing on their heads.
  const from = u.slice(), done = new Set<number>(); for (let i = 0; i < tot; i += 3) {
    const lay = p[I[i]! * 4 + 3]!; if (lay < SIGN || lay > POST) continue; const q = [I[i]!, I[i + 1]!, I[i + 2]!], x = q.map(k => p[k * 4]!), y = q.map(k => p[k * 4 + 1]!), z = q.map(k => p[k * 4 + 2]!), v = q.map(k => from[k * 2 + 1]!), span = (l: number[]) => Math.max(...l) - Math.min(...l), show = lay === POST ? 1 : Math.max(0.6, Math.min(1, 2 * span(y) / Math.hypot(span(x), span(z)))), my = (y[0]! + y[1]! + y[2]!) / 3, mv = (v[0]! + v[1]! + v[2]!) / 3, mid = (Math.floor(mv / 128) + 0.5) * 128, turn = y.reduce((k, a, n) => k + (a - my) * (v[n]! - mv), 0) > 0 ? -1 : 1;
    q.forEach((k, n) => { if (!done.has(k)) { done.add(k); u[k * 2 + 1] = Math.round(mid + (v[n]! - mid) * show * turn); } });
  }
  return { p, nn, u, t, l, I };
}
