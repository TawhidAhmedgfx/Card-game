import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'; import { unpack, type Shape } from './unpack';
const to = self as unknown as { onmessage: ((e: MessageEvent<[number, Shape, Uint8Array, Uint8Array[]]>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };
to.onmessage = async e => { await MeshoptDecoder.ready; const [k, c, v, x] = e.data, o = unpack(c, v, x); to.postMessage([k, o], Object.values(o).map(a => a.buffer as ArrayBuffer)); };
