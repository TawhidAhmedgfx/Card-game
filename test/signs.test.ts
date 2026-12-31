// Every signboard and poster of the real town: upright, not mirrored, letters not pressed flat.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { Matrix4, Vector3, type InstancedMesh, type Mesh } from 'three'; import { expect, it, vi } from 'vitest';
vi.mock('../src/dz/pack', () => ({ of: (_: string, n: string) => n, onGround: () => '', texture: async () => null, usable: (_: unknown, t: unknown) => t, open: async (n: string) => { const b = gunzipSync(readFileSync(new URL(`../dzpack/${n}`, import.meta.url))), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, l = new DataView(buf).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, l))), at: 4 + l, buf }; } }));
import { LAY, Town } from '../src/dz/town';
it('hangs all 24 signboards and 16 posters the right way round', async () => {
  const t = new Town(); await t.load(); { const p = t as unknown as { chunks: { live: boolean }[]; wake(c: unknown): void }; for (const c of p.chunks) p.wake(c); } const names = ['sign0', 'sign1', 'sign2', 'post'], seen = new Set<string>(), bad: string[] = [], up = new Vector3(0, 1, 0);
  for (const m of t.still as (Mesh | InstancedMesh)[]) {
    const s = (m as unknown as { s?: number }).s, M = s ? new Matrix4().makeScale(s, s, s) : m.matrixWorld, P = m.geometry.attributes.position!.array, U = m.geometry.attributes.uv!.array, I = m.geometry.index!.array;
    for (let i = 0; i < I.length; i += 3) {
      const name = names.find(k => LAY[k] === P[I[i]! * 4 + 3]); if (!name) continue; const q = [I[i]!, I[i + 1]!, I[i + 2]!], p = q.map(a => new Vector3(P[a * 4], P[a * 4 + 1], P[a * 4 + 2]).applyMatrix4(M)), u = q.map(a => [U[a * 2]! / 512, U[a * 2 + 1]! / 512] as const);
      const a = p[1]!.clone().sub(p[0]!), b = p[2]!.clone().sub(p[0]!), face = a.clone().cross(b).normalize(), [x1, y1, x2, y2] = [u[1]![0] - u[0]![0], u[1]![1] - u[0]![1], u[2]![0] - u[0]![0], u[2]![1] - u[0]![1]], D = x1 * y2 - y1 * x2;
      const du = a.clone().multiplyScalar(y2).sub(b.clone().multiplyScalar(y1)).divideScalar(D), dv = b.clone().multiplyScalar(x1).sub(a.clone().multiplyScalar(x2)).divideScalar(D), post = name === 'post', mid = (k: number) => (u[0]![k]! + u[1]![k]! + u[2]![k]!) / 3; seen.add(`${name} ${Math.floor(mid(0) * (post ? 4 : 2))} ${Math.floor(mid(1) * 4)}`);
      if (dv.y > -0.9 * dv.length()) bad.push(`${name} upside down or lying at ${p[0]!.toArray()}`); if (du.dot(up.clone().cross(face)) < 0.9 * du.length()) bad.push(`${name} mirrored at ${p[0]!.toArray()}`); if (!post && (du.length() / dv.length() > 1.35 || du.length() / dv.length() < 0.74)) bad.push(`${name} pressed ${(du.length() / dv.length()).toFixed(2)}`);
    }
  }
  expect([...new Set(bad)]).toEqual([]); expect(seen.size).toBe(40);
});
