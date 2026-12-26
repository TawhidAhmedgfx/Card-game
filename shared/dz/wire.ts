import type { Pose, Tell } from './match';
/** What travels: places as numbers of 18 bytes each, everything else as a short list of words behind them. */
const S = 18; const enc = new TextEncoder(), dec = new TextDecoder();
export function pack(time: number, poses: Pose[], tells: Tell[]): ArrayBuffer {
  const j = tells.length ? enc.encode(JSON.stringify(tells)) : new Uint8Array(0), b = new ArrayBuffer(6 + poses.length * S + j.length), v = new DataView(b); v.setUint32(0, time >>> 0, true); v.setUint16(4, poses.length, true); let o = 6;
  for (const p of poses) { v.setUint16(o, p.id, true); v.setInt16(o + 2, c16(p.x * 60), true); v.setInt16(o + 4, c16(p.y * 60), true); v.setInt16(o + 6, c16(p.z * 60), true); v.setUint8(o + 8, Math.round(((p.yaw / 6.28318530718) % 1 + 1) % 1 * 256) & 255); v.setInt8(o + 9, c8(p.pitch * 80)); v.setInt8(o + 10, c8(p.vx * 8)); v.setInt8(o + 11, c8(p.vz * 8)); v.setUint16(o + 12, p.f & 65535, true); v.setUint8(o + 14, p.w & 255); v.setUint8(o + 15, Math.max(0, Math.min(255, Math.round(p.hp)))); /* 0: he does not say. 1 to 255: where the body looks */ v.setUint8(o + 16, p.b === undefined ? 0 : 1 + Math.round(((p.b / 6.28318530718) % 1 + 1) % 1 * 255) % 255); v.setUint8(o + 17, 0); o += S; }
  new Uint8Array(b, o).set(j); return b;
}
const c16 = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v))), c8 = (v: number) => Math.max(-127, Math.min(127, Math.round(v)));
export function unpack(b: ArrayBuffer): { time: number; poses: Pose[]; tells: Tell[] } | null {
  if (b.byteLength < 6) return null; const v = new DataView(b), n = v.getUint16(4, true); if (6 + n * S > b.byteLength || n > 400) return null; const poses: Pose[] = []; let o = 6; for (let i = 0; i < n; i++, o += S) poses.push({ id: v.getUint16(o, true), x: v.getInt16(o + 2, true) / 60, y: v.getInt16(o + 4, true) / 60, z: v.getInt16(o + 6, true) / 60, yaw: v.getUint8(o + 8) / 256 * 6.28318530718, pitch: v.getInt8(o + 9) / 80, vx: v.getInt8(o + 10) / 8, vz: v.getInt8(o + 11) / 8, f: v.getUint16(o + 12, true), w: v.getUint8(o + 14), hp: v.getUint8(o + 15), ...(v.getUint8(o + 16) && { b: (v.getUint8(o + 16) - 1) / 255 * 6.28318530718 }) });
  let tells: Tell[] = []; if (o < b.byteLength) try { const j = JSON.parse(dec.decode(new Uint8Array(b, o))) as unknown; if (Array.isArray(j)) tells = j.filter(Array.isArray) as Tell[]; } catch { return null; } return { time: v.getUint32(0, true), poses, tells };
}
/** What one phone gets: its own team always, near ones often, far ones now and then. */
export function pick(poses: Pose[], me: { x: number; y: number; z: number; slot: number }, mates: Set<number>, beat: number, high: boolean): Pose[] { return poses.filter(p => { if (p.id === me.slot) return false; if (mates.has(p.id)) return true; const d = Math.hypot(p.x - me.x, p.z - me.z); return high ? beat % 6 === 0 && d < 700 : d < 70 || (d < 220 && beat % 3 === p.id % 3) || (d < 480 && beat % 9 === p.id % 9); }); }
