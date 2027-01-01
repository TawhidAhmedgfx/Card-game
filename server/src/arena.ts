import { DurableObject } from 'cloudflare:workers';
import { beatOf, groundOfRules, worldFile, type GroundId } from '../../shared/dz/config';
import { Match, type Row, type Setup, type Tell } from '../../shared/dz/match';
import { pack, pick, sentAt, unpack } from '../../shared/dz/wire';
import { World, type Head } from '../../shared/dz/world';
import { BonRoom } from './bon';

interface Env { HUB: DurableObjectNamespace<import('./index').Hub>; ASSETS: Fetcher }
export interface Opening extends Setup { tickets: Record<string, number>; chat: boolean }
interface Line { slot: number; n: number; since: number; eye: number; mates: Set<number> }
const LOST_MS = 45_000;
/** The town as the referee knows it: walls, floors, doors. The same file the phones use. A match changes doors and glass, so each gets its own copy. */
async function town(env: Env, g: GroundId | '' = '') {
  const r = await env.ASSETS.fetch(new Request(`https://plaxo/dz/${worldFile(g, 'world.bin.gz')}`)); if (!r.ok || !r.body) throw new Error(`world ${r.status}`); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Head; return new World(head, b, 4 + n);
}
/** The part of the world from which a match reaches these people fastest. Bangladesh and its neighbours: Singapore. */
export function nearTo(continent?: string, country?: string): DurableObjectLocationHint {
  const c = country ?? ''; if (/^(JP|KR|TW|HK|CN|MO|MN)$/.test(c)) return 'apac-ne'; if (/^(AE|SA|QA|KW|OM|BH|IQ|IR|JO|LB|IL|YE|SY|TR)$/.test(c)) return 'me';
  return ({ EU: 'weur', NA: 'enam', SA: 'sam', AF: 'afr', OC: 'oc' } as Record<string, DurableObjectLocationHint>)[continent ?? ''] ?? 'apac-se';
}
/** the data centre this object lives in, three letters */
export const colo = async () => { try { return /colo=(\w+)/.exec(await (await fetch('https://www.cloudflare.com/cdn-cgi/trace')).text())?.[1] ?? ''; } catch { return ''; } };
/** One running match of Dead Zone. It lives beside the Hub, so fifty people shooting never slow down a card table or a chat. */
export class Arena extends DurableObject<Env> {
  private m: Match | null = null; private set: Opening | null = null; private lines = new Map<WebSocket, Line>(); private timer: ReturnType<typeof setInterval> | null = null; private seen = new Map<number, number>(); private ended = 0; private n = 0; private heard = 0; private opening: Promise<void> | null = null;
  /** this object is a room of সুন্দর বন জঙ্গল */ private bon: BonRoom | null = null;
  open(o: Opening) { return this.opening ??= this.start(o); }
  private async start(o: Opening) {
    const w = await town(this.env, groundOfRules(o.rules)), now = Date.now(); this.set = o; this.m = new Match({ id: o.id, seed: o.seed, rules: o.rules, seats: o.seats }, w, now);
    for (const s of o.seats) if (!s.bot) this.seen.set(s.slot, now + 40_000); this.timer = setInterval(() => void this.beat(), 1000 / beatOf(o.rules));
  }
  /** The owner of the app or the host ends it early. */
  stop() { this.m?.finish(Date.now(), -1); }
  /** Somebody left the room, or was removed. */
  leave(uid: string) { const f = this.m?.all.find(x => x.uid === uid); if (!f) return; this.m!.leave(f.slot, Date.now()); for (const [w, l] of this.lines) if (l.slot === f.slot) { this.lines.delete(w); try { w.send('{"gone":"left"}'); w.close(1000); } catch { /* gone */ } } }
  quiet(off: boolean) { if (this.set) this.set.chat = !off; }
  private seenTown: { parts: number; doors: number; ms: number } | null = null;
  /** can the town be opened here? Asked after a release */
  async probe() { const at = await colo(); if (!this.seenTown) { const t = Date.now(), w = await town(this.env); this.seenTown = { parts: w.head.n, doors: w.head.doors.length, ms: Date.now() - t }; } return { ...this.seenTown, at }; }
  /** for the load test: messages heard so far */
  count() { return { heard: this.heard, lines: this.lines.size, alive: this.m?.all.filter(f => !f.dead).length ?? 0, over: !!this.m?.over }; }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const bon = /^\/arena\/bon(\d{5})$/.exec(new URL(req.url).pathname); if (bon) { const hub = () => this.env.HUB.get(this.env.HUB.idFromName('main')); this.bon ??= new BonRoom(bon[1]!, async t => hub().whois(t), async () => hub().gamesOff()); const [a, w] = Object.values(new WebSocketPair()); w.accept(); this.bon.accept(w); return new Response(null, { status: 101, webSocket: a }); }
    await this.opening; const [a, w] = Object.values(new WebSocketPair()), slot = this.set?.tickets[new URL(req.url).searchParams.get('k') ?? '']; w.accept(); w.binaryType = 'arraybuffer'; const f = slot === undefined ? null : this.m?.at(slot);
    if (!this.m || this.ended || slot === undefined || !f?.here) { w.send(`{"gone":"${this.ended ? 'over' : 'no'}"}`); w.close(1000); return new Response(null, { status: 101, webSocket: a }); }
    for (const [old, l] of this.lines) if (l.slot === slot) { this.lines.delete(old); try { old.close(1000); } catch { /* gone */ } }
    const now = Date.now(); this.lines.set(w, { slot, n: 0, since: now, eye: slot, mates: new Set(this.m.all.filter(q => q.team === f.team && q.slot !== slot).map(q => q.slot)) }); this.seen.set(slot, now); w.send(JSON.stringify({ hello: this.m.hello(slot, now), time: now }));
    w.addEventListener('message', e => this.hear(w, e.data)); const bye = () => { this.lines.delete(w); }; w.addEventListener('close', bye); w.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: a });
  }
  private hear(w: WebSocket, d: unknown) {
    const l = this.lines.get(w), now = Date.now(), m = this.m; if (!l || !m || !(d instanceof ArrayBuffer) || d.byteLength > 16_000) return; this.seen.set(l.slot, now); this.heard++;
    if (now - l.since > 5000) { l.since = now; l.n = 0; } if (++l.n > 140) return void w.close(1008, 'too fast'); // sixteen a second is the most a phone sends
    const x = unpack(d); if (!x) return; if (x.poses.length < 140) for (const p of x.poses) if (Number.isFinite(p.x + p.y + p.z)) m.pose(l.slot, p, now, sentAt(x.time, now));
    for (const t of x.tells.slice(0, 120)) { if (t[0] === 'ping?') { try { w.send(pack(now, [], [['pong']])); } catch { /* gone */ } continue; } if (t[0] === 'eye') { const e = Number(t[1]); if (m.at(l.slot)?.dead && m.at(e)) l.eye = e; continue; } if (t[0] === 'say' && !this.set!.chat) continue; try { m.tell(l.slot, t, now); } catch (e) { console.error('arena', t[0], e); } }
  }
  private async beat() {
    const m = this.m; if (!m) return; const now = Date.now(); this.n++;
    if (!m.over) { try { m.tick(now); } catch (e) { console.error('arena tick', e); } for (const f of m.all) if (!f.bot && f.here && now - (this.seen.get(f.slot) ?? now) > LOST_MS) m.leave(f.slot, now); }
    const box = m.box; m.box = []; const poses = m.over ? [] : m.poses(now);
    for (const [w, l] of this.lines) {
      const me = m.at(l.slot)!; if (!me.dead) l.eye = l.slot; const e = m.at(l.eye) ?? me, tells: Tell[] = []; for (const b of box) { const to = b.to; if (to === undefined || to === l.slot || (typeof to === 'object' && Math.hypot(to.x - e.x, to.z - e.z) < to.r)) tells.push(b.m); }
      const p = poses.length ? pick(poses, { x: e.x, y: e.y, z: e.z, slot: l.slot }, l.mates, this.n, e.y > 60) : []; if (!p.length && !tells.length && this.n % 8) continue; try { w.send(pack(now, p, tells)); } catch { this.lines.delete(w); }
    }
    if (m.over && !this.ended) { this.ended = now; { const y = m.all.filter(f => !f.bot).map(f => f.tally), sum = (k: 'fired' | 'hits' | 'ok' | 'late') => y.reduce((a, t) => a + t[k], 0), no: Record<string, number> = {}; for (const t of y) for (const [k, n] of Object.entries(t.no)) no[k] = (no[k] ?? 0) + n; console.log('shots', JSON.stringify({ fired: sum('fired'), hits: sum('hits'), ok: sum('ok'), late: sum('late'), no })); } const rows: Row[] = m.over; try { await this.env.HUB.get(this.env.HUB.idFromName('main')).fightDone(this.set!.id, rows, this.set!.rules); } catch (e) { console.error('arena result', e); } }
    if (this.ended && now - this.ended > 5000) { if (this.timer) clearInterval(this.timer); this.timer = null; for (const w of this.lines.keys()) try { w.close(1000); } catch { /* gone */ } this.lines.clear(); this.m = null; }
  }
}
