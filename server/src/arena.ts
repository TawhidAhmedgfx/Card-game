import { DurableObject } from 'cloudflare:workers';
import { HZ } from '../../shared/jhor/data';
import { Battle, packAll, type Row, type Setup, type Tell, type Told } from '../../shared/jhor/battle';

interface Env { HUB: DurableObjectNamespace<import('./index').Hub> }
export interface Opening extends Setup { tickets: Record<string, number>; chat: boolean }
interface Line { slot: number; n: number; since: number }
const LOST_MS = 25_000;
/** One running match of ঝড়. It lives beside the Hub, so twenty people shooting never slow down a card table or a chat. */
export class Arena extends DurableObject<Env> {
  private b: Battle | null = null; private set: Opening | null = null; private lines = new Map<WebSocket, Line>(); private box: Told[] = []; private own = new Map<number, Told[]>(); private timer: ReturnType<typeof setInterval> | null = null; private seen = new Map<number, number>(); private ended = 0; private born = 0;
  open(o: Opening) {
    if (this.b) return; const now = Date.now(); this.set = o; this.born = now;
    this.b = new Battle({ id: o.id, mode: o.mode, map: o.map, seed: o.seed, players: o.players }, now, (m, slot) => { if (slot === undefined) this.box.push(m); else { const l = this.own.get(slot) ?? []; l.push(m); this.own.set(slot, l); } });
    for (const p of o.players) this.seen.set(p.slot, now); this.timer = setInterval(() => void this.beat(), 1000 / HZ);
  }
  /** The owner of the app or the host ends it early. */
  stop() { this.b?.finish(); }
  /** Somebody left the room, or was removed. */
  leave(uid: string) { const f = this.b?.all.find(x => x.uid === uid); if (!f) return; this.b!.leave(f.slot, Date.now()); for (const [w, l] of this.lines) if (l.slot === f.slot) { this.lines.delete(w); try { w.send('{"gone":1}'); w.close(1000); } catch { /* gone */ } } }
  quiet(off: boolean) { if (this.set) this.set.chat = !off; }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const [a, w] = Object.values(new WebSocketPair()), slot = this.set?.tickets[new URL(req.url).searchParams.get('k') ?? '']; w.accept();
    if (!this.b || this.ended || slot === undefined || !this.b.at(slot)?.here) { w.send('{"gone":1}'); w.close(1000); return new Response(null, { status: 101, webSocket: a }); }
    for (const [old, l] of this.lines) if (l.slot === slot) { this.lines.delete(old); try { old.close(1000); } catch { /* gone */ } }
    this.lines.set(w, { slot, n: 0, since: Date.now() }); this.seen.set(slot, Date.now()); w.send(JSON.stringify({ start: this.b.start(Date.now()), slot }));
    w.addEventListener('message', e => this.hear(w, e.data)); const bye = () => { this.lines.delete(w); }; w.addEventListener('close', bye); w.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: a });
  }
  private hear(w: WebSocket, d: unknown) {
    const l = this.lines.get(w), now = Date.now(); if (!l || !this.b || typeof d !== 'string' || d.length > 9000) return; this.seen.set(l.slot, now);
    if (now - l.since > 5000) { l.since = now; l.n = 0; } if (++l.n > 160) return void w.close(1008, 'too fast'); // twelve a second is normal
    let m: Tell[]; try { m = JSON.parse(d); } catch { return; } if (!Array.isArray(m)) return;
    for (const x of m.slice(0, 80)) { if (!Array.isArray(x)) continue; try { if (x[0] === 'c') { if (this.set!.chat) this.b.chat(l.slot, x[1], !!x[2]); } else this.b.tell(l.slot, x, now); } catch (e) { console.error('arena', e); } }
  }
  private async beat() {
    const b = this.b; if (!b) return; const now = Date.now();
    try { b.tick(now); } catch (e) { console.error('arena tick', e); }
    if (!b.over) for (const f of b.all) if (f.here && now - (this.seen.get(f.slot) ?? now) > LOST_MS) b.leave(f.slot, now);
    const all = this.box, pose = b.over ? null : packAll(b.all, now), text = all.length ? JSON.stringify({ e: all }) : ''; this.box = [];
    for (const [w, l] of this.lines) { const mine = this.own.get(l.slot); try { if (mine) w.send(JSON.stringify({ e: [...all, ...mine] })); else if (text) w.send(text); if (pose) w.send(pose); } catch { this.lines.delete(w); } } this.own.clear();
    if (b.over && !this.ended) { this.ended = now; const rows: Row[] = b.over; try { await this.env.HUB.get(this.env.HUB.idFromName('main')).fightDone(this.set!.id, rows); } catch (e) { console.error('arena result', e); } }
    if (this.ended && now - this.ended > 4000) { if (this.timer) clearInterval(this.timer); this.timer = null; for (const w of this.lines.keys()) try { w.close(1000); } catch { /* gone */ } this.lines.clear(); }
  }
}
