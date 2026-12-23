// Voice and video go straight between phones (WebRTC). The server only introduces them to each other.
import type { VoiceMember } from '../shared/protocol';
import { audio } from './native';
import { get, say, set, toast } from './store';

interface Peer { pc: RTCPeerConnection; stream: MediaStream; el: HTMLAudioElement; first: boolean; wait: RTCIceCandidateInit[]; meter?: AnalyserNode }
class Voice {
  peers = new Map<string, Peer>();
  mic: MediaStreamTrack | null = null; cam: MediaStreamTrack | null = null; local = new MediaStream();
  private meterTimer?: ReturnType<typeof setInterval>;

  async join(ch: string, video = false) {
    if (get().voiceCh === ch) return;
    this.leave();
    set({ voiceCh: ch, mic: true, cam: false });
    try { this.mic = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })).getAudioTracks()[0]; }
    catch { toast('মাইকের অনুমতি নেই, শুধু শুনতে পারবে'); set({ mic: false }); }
    if (get().voiceCh !== ch) { this.mic?.stop(); this.mic = null; return; } // left while the permission box was open
    if (video) await this.openCam();
    this.tell(); this.meterTimer = setInterval(() => this.measure(), 220);
  }
  private tell() { const s = get(); say({ t: 'voice', ch: s.voiceCh, mic: s.mic, cam: s.cam }); }
  /** After a dropped connection: same channel, new introductions. */
  rejoin() { for (const id of [...this.peers.keys()]) this.drop(id); this.tell(); }
  leave() {
    const was = get().voiceCh; if (!was) return;
    clearInterval(this.meterTimer);
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.mic?.stop(); this.cam?.stop(); this.mic = this.cam = null; this.local = new MediaStream();
    set({ voiceCh: null, cam: false, speaking: {}, members: was.startsWith('call:') ? [] : get().members });
    if (get().link === 'on') say({ t: 'voice', ch: null, mic: false, cam: false });
  }
  setMic(on: boolean) { if (on && !this.mic) return toast('ফোনের সেটিংস থেকে মাইকের অনুমতি দাও'); if (this.mic) this.mic.enabled = on; set({ mic: on }); this.tell(); }
  private async openCam() {
    try {
      this.cam = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 18, max: 24 } } })).getVideoTracks()[0];
      this.local = new MediaStream([this.cam]); set({ cam: true, streams: get().streams + 1 });
    } catch { toast('ক্যামেরা চালু হলো না'); }
  }
  async setCam(on: boolean) {
    if (on) await this.openCam(); else { this.cam?.stop(); this.cam = null; this.local = new MediaStream(); set({ cam: false }); }
    for (const p of this.peers.values()) await this.senders(p).video?.replaceTrack(this.cam);
    this.tell();
  }
  private senders(p: Peer) { const t = p.pc.getTransceivers(); return { audio: t[0]?.sender, video: t[1]?.sender }; }

  sync(members: VoiceMember[]) {
    const me = get().sid, ids = new Set(members.map(m => m.sid));
    if (!ids.has(me)) return;
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.drop(id);
    for (const id of ids) if (id !== me && !this.peers.has(id)) this.open(id, me < id);
  }
  private open(id: string, first: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: get().ice }), stream = new MediaStream(), el = new Audio();
    el.autoplay = true; el.srcObject = stream;
    const p: Peer = { pc, stream, el, first, wait: [] };
    this.peers.set(id, p);
    pc.onicecandidate = e => e.candidate && say({ t: 'rtc', to: id, data: { ice: e.candidate } });
    pc.ontrack = e => {
      stream.addTrack(e.track); set({ streams: get().streams + 1 });
      if (e.track.kind === 'audio') { el.play().catch(() => {}); try { const a = audio(); p.meter = a.createAnalyser(); p.meter.fftSize = 256; a.createMediaStreamSource(new MediaStream([e.track])).connect(p.meter); } catch { /* meter is optional */ } }
    };
    let tries = 0;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') tries = 0;
      if (pc.connectionState !== 'failed') return;
      if (first && tries++ < 3) { pc.restartIce(); void this.offer(id, p); }
      else if (tries >= 3) toast('একজনের সাথে ভয়েস যুক্ত হলো না। দুজনের একজন Wi-Fi ব্যবহার করে দেখো');
    };
    if (first) {
      pc.addTransceiver(this.mic ?? 'audio', { direction: 'sendrecv' });
      pc.addTransceiver(this.cam ?? 'video', { direction: 'sendrecv', sendEncodings: [{ maxBitrate: 350_000 }] });
      void this.offer(id, p);
    }
    return p;
  }
  private async offer(id: string, p: Peer) { try { await p.pc.setLocalDescription(); say({ t: 'rtc', to: id, data: { sdp: p.pc.localDescription } }); } catch (e) { console.error(e); } }
  async signal(id: string, d: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit }) {
    if (!get().voiceCh) return;
    const p = this.peers.get(id) ?? this.open(id, false);
    try {
      if (d.sdp) {
        await p.pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          for (const t of p.pc.getTransceivers()) t.direction = 'sendrecv';
          const s = this.senders(p); await s.audio?.replaceTrack(this.mic); await s.video?.replaceTrack(this.cam);
          await p.pc.setLocalDescription(); say({ t: 'rtc', to: id, data: { sdp: p.pc.localDescription } });
        }
        for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c);
      } else if (d.ice) p.pc.remoteDescription ? await p.pc.addIceCandidate(d.ice) : p.wait.push(d.ice);
    } catch (e) { console.error('rtc', e); }
  }
  private drop(id: string) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); p.pc.close(); p.el.srcObject = null; }
  private measure() {
    const speaking: Record<string, boolean> = {}, buf = new Uint8Array(128);
    for (const [id, p] of this.peers) { if (!p.meter) continue; p.meter.getByteFrequencyData(buf); speaking[id] = buf.reduce((a, b) => a + b, 0) / buf.length > 14; }
    if (JSON.stringify(speaking) !== JSON.stringify(get().speaking)) set({ speaking });
  }
}
export const voice = new Voice();
if (location.hostname === 'localhost' && location.port) (globalThis as any).__voice = voice; // for tests
