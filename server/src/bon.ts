// A room of সুন্দর বন জঙ্গল: two or four people who hunt together. It only knows who is there and passes messages on; the animals think on the phone of whoever has been there longest. Lives in the same kind of object as a match of Dead Zone (arena.ts), under the name "bon" and the code.
import type { ModeId, Room, Size } from './bontypes';
interface In { slot: number; uid: string; name: string; since: number; n: number; t: number }
type Who = (token: string) => Promise<{ uid: string; name: string } | null>;
export class BonRoom {
  private lines = new Map<WebSocket, In | null>(); private size: Size = 4; private mode: ModeId = 'match'; private run = 0; private made = false; private empty: ReturnType<typeof setTimeout> | null = null;
  constructor(private code: string, private who: Who, private off: () => Promise<boolean>) {}
  private get l() { return [...this.lines.values()].filter(x => !!x); }
  private room(slot: number): Room { const l = this.l.sort((a, b) => a.since - b.since); return { code: this.code, slot, lead: l[0]?.slot ?? 0, size: this.size, mode: this.mode, run: this.run, list: l.map(({ slot, uid, name }) => ({ slot, uid, name })).sort((a, b) => a.slot - b.slot) }; }
  private tell() { for (const [w, x] of this.lines) if (x) this.to(w, { t: 'room', room: this.room(x.slot) }); }
  private to(w: WebSocket, m: unknown) { try { w.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { this.bye(w); } }
  private no(w: WebSocket, why: string) { this.to(w, { t: 'no', why }); this.lines.delete(w); try { w.close(1000); } catch { /* gone */ } }
  private bye(w: WebSocket) { const x = this.lines.get(w); if (!this.lines.delete(w)) return; if (x) this.tell(); if (!this.l.length) { /* who lost the line for a moment finds his room again */ if (this.empty) clearTimeout(this.empty); this.empty = setTimeout(() => { if (!this.l.length) { this.made = false; this.run = 0; } }, 30_000); } }
  accept(w: WebSocket) {
    if (this.lines.size > 12) { w.close(1013); return; } this.lines.set(w, null); const late = setTimeout(() => { if (this.lines.get(w) === null) this.no(w, 'auth'); }, 10_000);
    w.addEventListener('message', e => { if (typeof e.data === 'string' && e.data.length <= 16_000) void this.hear(w, e.data).catch(x => console.error('bon', x)); else w.close(1009); }); const bye = () => { clearTimeout(late); this.bye(w); }; w.addEventListener('close', bye); w.addEventListener('error', bye);
  }
  private async hear(w: WebSocket, d: string) {
    if (!this.lines.has(w)) return; const x = this.lines.get(w), now = Date.now();
    if (x) { if (now - x.t > 5000) { x.t = now; x.n = 0; } if (++x.n > 200) return w.close(1008, 'too fast'); if (d[0] === '[') { if (!this.run) return; const out = `[${x.slot},${d.slice(1)}`; try { JSON.parse(d); } catch { return; } for (const [o, y] of this.lines) if (y && o !== w) this.to(o, out); return; } }
    let m: { t?: string; token?: unknown; make?: { size?: unknown; mode?: unknown }; mode?: unknown }; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; const mode = (v: unknown): ModeId => v === 'trek' ? 'trek' : 'match';
    if (!x) {
      if (m.t !== 'hi') return; if (await this.off()) return this.no(w, 'busy'); const u = await this.who(String(m.token ?? '')); if (!u) return this.no(w, 'auth'); if (!this.lines.has(w)) return;
      if (m.make && typeof m.make === 'object') { if (this.made) return this.no(w, 'full'); this.made = true; this.run = 0; this.size = m.make.size === 2 ? 2 : 4; this.mode = mode(m.make.mode); } else if (!this.made) return this.no(w, 'none');
      // the same person again: he lost the line, or opened it in another window
      const old = [...this.lines].find(([, y]) => y?.uid === u.uid); let slot = old?.[1]?.slot ?? -1, since = old?.[1]?.since ?? now; if (old) { this.lines.delete(old[0]); this.to(old[0], { t: 'no', why: 'left' }); try { old[0].close(1000); } catch { /* gone */ } } if (slot < 0) { const used = new Set(this.l.map(y => y.slot)); slot = [0, 1, 2, 3].slice(0, this.size).find(i => !used.has(i)) ?? -1; if (slot < 0) return this.no(w, 'full'); }
      if (this.empty) { clearTimeout(this.empty); this.empty = null; } this.lines.set(w, { slot, uid: u.uid, name: u.name, since, n: 0, t: now }); return this.tell();
    }
    const lead = this.room(x.slot).lead === x.slot; switch (m.t) { case 'ping': return this.to(w, '{"t":"pong"}'); case 'start': if (lead && !this.run) { this.run = now; this.tell(); } return; case 'again': if (lead && this.run) { this.run = 0; this.tell(); } return; case 'set': if (lead && !this.run) { this.mode = mode(m.mode); this.tell(); } return; }
  }
}
