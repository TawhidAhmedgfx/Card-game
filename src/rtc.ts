// Voice and video go straight between phones (WebRTC). When two phones cannot reach each other,
// which is common on mobile data, their voice travels through our server instead.
import type { VoiceMember } from '../shared/protocol';
import { t } from './i18n';
import { callAudio } from './native';
import { audio, keepSound, voiceHush } from './sound';
import { get, say, sendBytes, set, toast } from './store';

interface Peer { pc: RTCPeerConnection; stream: MediaStream; el: HTMLAudioElement; first: boolean; wait: RTCIceCandidateInit[]; meter?: AnalyserNode; relay: boolean; late?: ReturnType<typeof setTimeout>; next: number; heard: number }
const DIRECT_MS = 9000;

class Voice {
  peers = new Map<string, Peer>();
  mic: MediaStreamTrack | null = null; cam: MediaStreamTrack | null = null; local = new MediaStream(); forceRelay = false;
  private meterTimer?: ReturnType<typeof setInterval>;
  private tap: { ctx: AudioContext; node: ScriptProcessorNode } | null = null;

  async join(ch: string, video = false) {
    if (get().voiceCh === ch) return;
    this.leave();
    set({ voiceCh: ch, mic: true, cam: false, speaker: !ch.startsWith('call:') || video }); voiceHush(true); callAudio(true, get().speaker);
    try { this.mic = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })).getAudioTracks()[0]; }
    catch { toast(t('noMic')); set({ mic: false }); }
    if (get().voiceCh !== ch) { this.mic?.stop(); this.mic = null; return; } // left while the permission box was open
    if (this.mic) this.route(ch); // now that the microphone is allowed, it may also run in the background
    if (video) await this.openCam();
    this.tell(); this.meterTimer = setInterval(() => this.measure(), 200);
  }
  /** The browser changes the way of the sound itself when the microphone opens, sometimes to the small earpiece. We ask for ours again after it, and when headphones come or go. */
  private route(ch: string) { for (const ms of [0, 700, 2500]) setTimeout(() => { if (get().voiceCh !== ch) return; callAudio(true, get().speaker); keepSound(); }, ms); }
  devices = () => { const ch = get().voiceCh; if (ch) this.route(ch); else keepSound(); };
  private tell() { const s = get(); say({ t: 'voice', ch: s.voiceCh, mic: s.mic, cam: s.cam }); }
  /** After a dropped connection: same channel, new introductions. */
  rejoin() { for (const id of [...this.peers.keys()]) this.drop(id); this.tell(); }
  leave() {
    const was = get().voiceCh; if (!was) return;
    clearInterval(this.meterTimer);
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.stopTap(); this.mic?.stop(); this.cam?.stop(); this.mic = this.cam = null; this.local = new MediaStream();
    set({ voiceCh: null, cam: false, speaking: {}, members: was.startsWith('call:') ? [] : get().members }); voiceHush(false); callAudio(false);
    if (get().link === 'on') say({ t: 'voice', ch: null, mic: false, cam: false });
  }
  setMic(on: boolean) { if (on && !this.mic) return toast(t('micSettings')); if (this.mic) this.mic.enabled = on; set({ mic: on }); this.tell(); }
  setSpeaker(on: boolean) { set({ speaker: on }); callAudio(true, on); }
  private async openCam() {
    try {
      this.cam = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 18, max: 24 } } })).getVideoTracks()[0];
      this.local = new MediaStream([this.cam]); set({ cam: true, streams: get().streams + 1 });
    } catch { toast(t('noCam')); }
  }
  async setCam(on: boolean) {
    if (on) await this.openCam(); else { this.cam?.stop(); this.cam = null; this.local = new MediaStream(); set({ cam: false }); }
    for (const p of this.peers.values()) await this.senders(p).video?.replaceTrack(this.cam);
    this.tell();
  }
  private senders(p: Peer) { const x = p.pc.getTransceivers(); return { audio: x[0]?.sender, video: x[1]?.sender }; }

  sync(members: VoiceMember[]) {
    const me = get().sid, ids = new Set(members.map(m => m.sid));
    if (!ids.has(me)) { if (!members.length && this.peers.size) for (const id of [...this.peers.keys()]) this.drop(id); return; }
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.drop(id);
    for (const id of ids) if (id !== me && !this.peers.has(id)) this.open(id, me < id);
  }
  private open(id: string, first: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: get().ice, ...(this.forceRelay && { iceTransportPolicy: 'relay' as const }) }), stream = new MediaStream(), el = new Audio();
    el.autoplay = true; el.srcObject = stream; el.muted = this.isDeaf(id); el.volume = this.volume;
    const p: Peer = { pc, stream, el, first, wait: [], relay: false, next: 0, heard: 0 };
    this.peers.set(id, p);
    p.late = setTimeout(() => { if (pc.connectionState !== 'connected') this.useRelay(id, p, true); }, DIRECT_MS);
    pc.onicecandidate = e => e.candidate && say({ t: 'rtc', to: id, data: { ice: e.candidate } });
    pc.ontrack = e => {
      stream.addTrack(e.track); set({ streams: get().streams + 1 });
      if (e.track.kind === 'audio') { el.play().catch(() => {}); try { const a = audio(); p.meter = a.createAnalyser(); p.meter.fftSize = 256; a.createMediaStreamSource(new MediaStream([e.track])).connect(p.meter); } catch { /* the meter is optional */ } }
    };
    let tries = 0;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { tries = 0; if (p.relay) { p.relay = false; say({ t: 'rtc', to: id, data: { relay: false } }); this.checkTap(); } }
      if (pc.connectionState !== 'failed') return;
      this.useRelay(id, p, true);
      if (first && tries++ < 3) { pc.restartIce(); void this.offer(id, p); }
    };
    if (first) {
      pc.addTransceiver(this.mic ?? 'audio', { direction: 'sendrecv' });
      pc.addTransceiver(this.cam ?? 'video', { direction: 'sendrecv', sendEncodings: [{ maxBitrate: 350_000 }] });
      void this.offer(id, p);
    }
    return p;
  }
  /** people I do not want to hear, and how loud the others are */
  private deaf = new Set<string>(); private volume = 1; private isDeaf(sid: string) { const u = get().members.find(m => m.sid === sid)?.uid; return !!u && this.deaf.has(u); }
  hears(uid: string) { return !this.deaf.has(uid); }
  hear(uid: string, on: boolean) { if (on) this.deaf.delete(uid); else this.deaf.add(uid); for (const [id, p] of this.peers) p.el.muted = this.isDeaf(id); }
  loud(v: number) { this.volume = Math.max(0, Math.min(1, v)); for (const p of this.peers.values()) p.el.volume = this.volume; }
  private async offer(id: string, p: Peer) { try { await p.pc.setLocalDescription(); say({ t: 'rtc', to: id, data: { sdp: p.pc.localDescription } }); } catch (e) { if (this.peers.get(id) === p) console.error(e); } }
  async signal(id: string, d: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; relay?: boolean }) {
    if (!get().voiceCh) return;
    const p = this.peers.get(id) ?? this.open(id, false);
    try {
      if (d.relay !== undefined) { if (d.relay) this.useRelay(id, p, false); else { p.relay = false; this.checkTap(); } }
      else if (d.sdp) {
        await p.pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          for (const x of p.pc.getTransceivers()) x.direction = 'sendrecv';
          const s = this.senders(p); await s.audio?.replaceTrack(this.mic); await s.video?.replaceTrack(this.cam);
          await p.pc.setLocalDescription(); say({ t: 'rtc', to: id, data: { sdp: p.pc.localDescription } });
        }
        for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c);
      } else if (d.ice) p.pc.remoteDescription ? await p.pc.addIceCandidate(d.ice) : p.wait.push(d.ice);
    } catch (e) { if (this.peers.get(id) === p) console.error('rtc', e); /* he may have hung up in between: nothing to report then */ }
  }
  private drop(id: string) { const p = this.peers.get(id); if (!p) return; clearTimeout(p.late); this.peers.delete(id); p.pc.close(); p.el.srcObject = null; this.checkTap(); }

  // ---------- Voice through the server: 16 kHz, 4-bit ADPCM, silence is not sent ----------
  private useRelay(id: string, p: Peer, tell: boolean) {
    if (p.relay || this.peers.get(id) !== p) return;
    p.relay = true; this.checkTap();
    if (tell) { say({ t: 'rtc', to: id, data: { relay: true } }); console.info('voice relay', id); }
  }
  private relayIds() { return [...this.peers].filter(([, p]) => p.relay).map(([id]) => id); }
  private checkTap() { const need = this.relayIds().length > 0 && !!this.mic; if (need && !this.tap) this.startTap(); if (!need) this.stopTap(); }
  private startTap() {
    const ctx = new AudioContext(), src = ctx.createMediaStreamSource(new MediaStream([this.mic!])), node = ctx.createScriptProcessor(4096, 1, 1), step = ctx.sampleRate / 16000;
    let hold = 0, last = 0, low = 0;
    node.onaudioprocess = e => {
      if (!get().mic) return;
      const x = e.inputBuffer.getChannelData(0), out = new Int16Array(Math.floor(x.length / step)); let sum = 0;
      for (let i = 0; i < out.length; i++) { const a = i * step, k = Math.floor(a); last = (x[k] + (x[k + 1] ?? x[k])) / 2; low += 0.7 * (last - low); sum += low * low; out[i] = Math.max(-1, Math.min(1, low)) * 32767; }
      if (Math.sqrt(sum / out.length) > 0.006) hold = 5; // about half a second after the last word
      if (hold-- <= 0) return;
      const ids = this.relayIds().slice(0, 20), body = encode(out), msg = new Uint8Array(1 + ids.length * 8 + body.length);
      msg[0] = ids.length; ids.forEach((id, i) => msg.set(new TextEncoder().encode(id), 1 + i * 8)); msg.set(body, 1 + ids.length * 8);
      sendBytes(msg);
    };
    src.connect(node); node.connect(ctx.destination); this.tap = { ctx, node };
  }
  private stopTap() { if (!this.tap) return; this.tap.node.disconnect(); void this.tap.ctx.close(); this.tap = null; }
  /** Sound that arrived through the server: [8-char sender id][packet]. */
  bytes(b: Uint8Array) {
    const p = this.peers.get(new TextDecoder().decode(b.subarray(0, 8)));
    if (!p?.relay || p.el.muted) return;
    const a = audio(), pcm = decode(b.subarray(8)), buf = a.createBuffer(1, pcm.length, 16000), out = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    const s = a.createBufferSource(); s.buffer = buf; const g = a.createGain(); g.gain.value = this.volume; s.connect(g).connect(a.destination);
    if (p.next < a.currentTime + 0.02 || p.next > a.currentTime + 0.9) p.next = a.currentTime + 0.16; // small cushion against jitter
    s.start(p.next); p.next += buf.duration; p.heard = Date.now();
  }
  private measure() {
    const speaking: Record<string, boolean> = {}, buf = new Uint8Array(128);
    for (const [id, p] of this.peers) {
      if (p.relay) { speaking[id] = Date.now() - p.heard < 400; continue; }
      if (p.meter) { p.meter.getByteFrequencyData(buf); speaking[id] = buf.reduce((a, b) => a + b, 0) / buf.length > 14; }
    }
    if (JSON.stringify(speaking) !== JSON.stringify(get().speaking)) set({ speaking });
  }
}

// IMA ADPCM. Each packet carries its own starting state, so a lost one does not harm the next.
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
function step(st: { p: number; i: number }, n: number) {
  const s = STEP[st.i]; let d = s >> 3;
  if (n & 1) d += s >> 2; if (n & 2) d += s >> 1; if (n & 4) d += s;
  st.p = Math.max(-32768, Math.min(32767, st.p + (n & 8 ? -d : d))); st.i = Math.max(0, Math.min(88, st.i + MOVE[n & 7])); return st.p;
}
let enc = { p: 0, i: 0 };
export function encode(x: Int16Array): Uint8Array {
  const n = x.length & ~1, out = new Uint8Array(4 + n / 2);
  new DataView(out.buffer).setInt16(0, enc.p); out[2] = enc.i;
  for (let k = 0; k < n; k++) {
    let d = x[k] - enc.p, c = 0, s = STEP[enc.i]; if (d < 0) { c = 8; d = -d; }
    if (d >= s) { c |= 4; d -= s; } s >>= 1; if (d >= s) { c |= 2; d -= s; } s >>= 1; if (d >= s) c |= 1;
    step(enc, c); out[4 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return out;
}
export function decode(b: Uint8Array): Int16Array {
  const st = { p: new DataView(b.buffer, b.byteOffset).getInt16(0), i: Math.min(88, b[2]) }, out = new Int16Array((b.length - 4) * 2);
  for (let k = 0; k < out.length; k++) out[k] = step(st, k & 1 ? b[4 + (k >> 1)] >> 4 : b[4 + (k >> 1)] & 15);
  return out;
}
export const voice = new Voice();
navigator.mediaDevices?.addEventListener?.('devicechange', voice.devices);
if (location.hostname === 'localhost' && location.port) (globalThis as any).__voice = voice; // for tests
