// A phone made of numbers only: it joins a match of Dead Zone and says what a real one says. For the server test and the load test.
import { pack, unpack } from '../shared/dz/wire.ts';
export class Phone {
  /** @param {string} url */
  constructor(url) { this.url = url; this.tells = []; this.men = new Map(); this.box = []; this.in = 0; this.inBytes = 0; this.out = 0; this.outBytes = 0; this.gone = null; this.pos = { x: 0, y: 400, z: 0 }; this.v = [0, 0]; this.lead = new Map(); this.open(); }
  open() {
    this.first = new Promise(ok => {
      const w = this.w = new WebSocket(this.url); w.binaryType = 'arraybuffer'; w.onmessage = e => {
        if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.hello) { this.hellos = (this.hellos ?? 0) + 1; this.hello = m.hello; this.skew = m.time - Date.now(); this.slot = m.hello.slot; const [x, y, z] = m.hello.pos; this.pos = { x, y, z }; } else this.gone = m.gone; ok(this); return; }
        this.in++; this.inBytes += e.data.byteLength; const d = unpack(e.data); for (const p of d.poses) this.men.set(p.id, p); for (const t of d.tells) { if (t[0] === 'pong') { this.rtt = performance.now() - this.asked; continue; } if (t[0] === 'lead') for (let i = 0; i < t[1].length; i += 2) if (t[1][i + 1] === this.slot) this.lead.set(t[1][i], this.men.get(t[1][i]) ?? { id: t[1][i], x: 0, y: 1, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, f: 0, w: 0, hp: 100 }); else this.lead.delete(t[1][i]); this.tells.push(t); }
      }; w.onclose = () => { this.closed = true; };
    }); return this.first;
  }
  say(...t) { this.box.push(t); this.flush(); }
  flush(poses = []) { if (this.w.readyState !== 1) return; const b = pack(Date.now() + (this.skew ?? 0), poses, this.box); this.box = []; this.out++; this.outBytes += b.byteLength; this.w.send(b); }
  me() { return { id: this.slot, ...this.pos, yaw: Math.atan2(...this.v), pitch: 0, vx: this.v[0], vz: this.v[1], f: 0, w: 0, hp: 200 }; }
  ask() { this.asked = performance.now(); this.box.push(['ping?']); }
  async until(f, ms = 5000) { for (let t = Date.now(); Date.now() - t < ms;) { const m = this.tells.find(f); if (m) return m; await new Promise(r => setTimeout(r, 15)); } throw new Error('match: timed out waiting for ' + f); }
}
