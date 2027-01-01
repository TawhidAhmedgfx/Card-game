// The sounds of the jungle. One file, unpacked when the hunt begins.
import { audio, keepSound } from '../sound'; import { raw } from '../dz/pack';
type Say = { x?: number; y?: number; z?: number; vol?: number; rate?: number; range?: number; delay?: number };
const bufs = new Map<string, AudioBuffer>(), many = new Map<string, string[]>(), me = { x: 0, y: 0, z: 0 }; let out: GainNode | null = null, echo: GainNode | null = null, home: BaseAudioContext | null = null, volume = 0.9, ready: Promise<void> | null = null; const loops = new Map<string, { s: AudioBufferSourceNode; g: GainNode }>();
export const loadSounds = () => ready ??= (async () => {
  const d = await raw('bon/bon.sfx'), n = new DataView(d).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, n))) as Record<string, [number, number]>;
  await Promise.all(Object.entries(head).map(async ([k, [a, l]]) => { try { bufs.set(k, await audio().decodeAudioData(d.slice(4 + n + a, 4 + n + a + l))); } catch (e) { console.warn('sound', k, String(e)); } }));
  for (const k of bufs.keys()) { const b = k.replace(/\d+$/, ''); many.set(b, [...(many.get(b) ?? []), k]); }
})().catch(e => { ready = null; throw e; });
function desk() {
  const c = audio(); if (out && home === c) return c; home = c; loops.clear(); out = c.createGain(); out.gain.value = volume; const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.18; out.connect(lim).connect(c.destination);
  // the answer of the forest to a shot
  const room = c.createConvolver(), L = Math.floor(c.sampleRate * 1.6), b = c.createBuffer(2, L, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < L; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.22; d[i] = lp * Math.exp(-i / c.sampleRate * 3.4) * Math.min(1, i / c.sampleRate * 14); } } room.buffer = b; echo = c.createGain(); echo.gain.value = 0.5; echo.connect(room).connect(out); return c;
}
export const setVolume = (v: number) => { volume = v; if (out) out.gain.setTargetAtTime(v, audio().currentTime, 0.05); };
export function listen(x: number, y: number, z: number, fx: number, fy: number, fz: number) { if (!Number.isFinite(x + y + z + fx + fy + fz)) return; const l = desk().listener, t = audio().currentTime; me.x = x; me.y = y; me.z = z; if (l.positionX) { l.positionX.setTargetAtTime(x, t, 0.02); l.positionY.setTargetAtTime(y, t, 0.02); l.positionZ.setTargetAtTime(z, t, 0.02); l.forwardX.setTargetAtTime(fx, t, 0.02); l.forwardY.setTargetAtTime(fy, t, 0.02); l.forwardZ.setTargetAtTime(fz, t, 0.02); } else { l.setPosition(x, y, z); l.setOrientation(fx, fy, fz, 0, 1, 0); } }
let live = 0;
/** n: a sound, or the name of several takes without their number. shot: the forest echoes */
export function play(n: string, o: Say = {}, shot = false) {
  const l = many.get(n), b = bufs.get(l ? l[Math.floor(Math.random() * l.length)]! : n); if (!b || volume <= 0) return; const has = o.x !== undefined, d = has ? Math.hypot(o.x! - me.x, (o.y ?? 0) - me.y, o.z! - me.z) : 0, R = o.range ?? 60; if (d > R || (has && live > 26)) return; const c = desk(); if (c.state !== 'running') { keepSound(); return; }
  const v = (o.vol ?? 1) * (has ? (1 - d / R) ** 1.6 : 1), s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06); g.gain.value = v; let e: AudioNode = s.connect(g); if (has && d > R * 0.25) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 9000 * (1 - d / R)); e = e.connect(f); } if (has && d > 0.7) { const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.positionX.value = o.x!; p.positionY.value = o.y ?? 0; p.positionZ.value = o.z!; e = e.connect(p); } e.connect(out!); if (shot || has) e.connect(echo!); live++; s.onended = () => { live--; }; s.start(c.currentTime + (o.delay ?? 0) + (has ? d / 340 : 0));
}
/** what sounds all the time: birds, river, the own heart */
export function loop(n: string, v: number, rate = 1) { const b = bufs.get(n); if (!b) return; const c = desk(); let l = loops.get(n); if (!l) { if (v < 0.01) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(out!); s.start(); l = { s, g }; loops.set(n, l); } l.g.gain.setTargetAtTime(v, c.currentTime, 0.25); l.s.playbackRate.setTargetAtTime(rate, c.currentTime, 0.2); }
export function hush() { for (const l of loops.values()) try { l.s.stop(); } catch { /* it had ended */ } loops.clear(); if (out) { out.disconnect(); out = null; } live = 0; }
