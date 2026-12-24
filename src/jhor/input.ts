// Fingers, mouse and keys become the same few wishes: move, look, fire, fly...
export type Key = 'fire' | 'jump' | 'crouch' | 'aim' | 'reload' | 'swap' | 'frag' | 'smoke' | 'mine' | 'take';
const KEYS: Record<string, Key> = { Space: 'jump', KeyC: 'crouch', ControlLeft: 'crouch', KeyR: 'reload', KeyQ: 'swap', KeyG: 'frag', KeyF: 'smoke', KeyX: 'mine', KeyE: 'take' };
export class Input {
  mx = 0; mz = 0; sprint = false; yaw = 0; pitch = 0; down = new Set<Key>(); hits: Key[] = []; ups: Key[] = []; touch = matchMedia('(pointer: coarse)').matches; sens = 1; stick: { x: number; y: number; dx: number; dy: number } | null = null; onStick: () => void = () => {}; paused = false;
  private ptr = new Map<number, { kind: 'move' | 'look' | 'key'; key?: Key; el?: Element; x: number; y: number; ox: number; oy: number }>(); private held = new Set<string>(); private off: (() => void)[] = [];
  constructor(private root: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, k: K, f: (e: HTMLElementEventMap[K]) => void) => { t.addEventListener(k, f as EventListener, { passive: false }); this.off.push(() => t.removeEventListener(k, f as EventListener)); };
    on(root, 'pointerdown', e => {
      if (this.paused || (e.target as Element).closest('[data-ui]')) return; e.preventDefault(); const el = (e.target as Element).closest('[data-k]'), key = el?.getAttribute('data-k') as Key | undefined;
      if (e.pointerType === 'mouse' && !el) { this.touch = false; if (document.pointerLockElement !== root) { void Promise.resolve(root.requestPointerLock?.() as unknown).catch(() => {}); return; } this.press(e.button === 2 ? 'aim' : 'fire'); return; }
      if (e.pointerType !== 'mouse') this.touch = true; try { root.setPointerCapture(e.pointerId); } catch { /* already gone */ } const b = root.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      if (key) { this.press(key); el!.setAttribute('data-on', ''); this.ptr.set(e.pointerId, { kind: 'key', key, el: el!, x, y, ox: x, oy: y }); }
      else if (x - b.left < b.width * 0.42 && ![...this.ptr.values()].some(p => p.kind === 'move')) { this.ptr.set(e.pointerId, { kind: 'move', x, y, ox: x, oy: y }); this.stick = { x: x - b.left, y: y - b.top, dx: 0, dy: 0 }; this.onStick(); }
      else this.ptr.set(e.pointerId, { kind: 'look', x, y, ox: x, oy: y });
    });
    on(root, 'pointermove', e => {
      if (document.pointerLockElement === root) { if (!this.paused) this.turn(e.movementX * 0.0022, e.movementY * 0.0022); return; }
      const p = this.ptr.get(e.pointerId); if (!p) return; e.preventDefault(); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (p.kind === 'move') { const R = 56; let x = p.x - p.ox, y = p.y - p.oy; const l = Math.hypot(x, y); if (l > R * 1.45) { p.ox += x * (1 - (R * 1.45) / l); p.oy += y * (1 - (R * 1.45) / l); x = p.x - p.ox; y = p.y - p.oy; } const k = Math.min(1, l / R) / (l || 1); this.mx = x * k; this.mz = -y * k; if (l < 7) this.mx = this.mz = 0; this.sprint = l > R * 0.96 && -y / l > 0.55; const b = root.getBoundingClientRect(); this.stick = { x: p.ox - b.left, y: p.oy - b.top, dx: x * Math.min(1, R / (l || 1)), dy: y * Math.min(1, R / (l || 1)) }; this.onStick(); }
      else if (p.kind === 'look' || p.key === 'fire' || p.key === 'jump' || p.key === 'frag' || p.key === 'smoke' || p.key === 'aim') { const q = 0.0052 * (1 + Math.min(1, Math.hypot(dx, dy) / 26) * 0.55); this.turn(dx * q, dy * q); }
    });
    const up = (e: PointerEvent) => { const p = this.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.release(e.button === 2 ? 'aim' : 'fire'); return; } this.ptr.delete(e.pointerId); if (p.kind === 'move') { this.mx = this.mz = 0; this.sprint = false; this.stick = null; this.onStick(); } if (p.key) { this.release(p.key); p.el?.removeAttribute('data-on'); } };
    on(root, 'pointerup', up); on(root, 'pointercancel', up); on(root, 'contextmenu', e => e.preventDefault());
    on(root, 'wheel', e => { if (!(e.target as Element).closest('[data-ui]')) this.hits.push('swap'); });
    const key = (e: KeyboardEvent, d: boolean) => { if (this.paused || (e.target as Element)?.closest?.('input,textarea')) return; if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { d ? this.held.add(e.code) : this.held.delete(e.code); this.keys(); e.preventDefault(); return; } const k = KEYS[e.code]; if (!k) return; e.preventDefault(); if (d && !e.repeat) this.press(k); else if (!d) this.release(k); };
    on(window, 'keydown' as never, ((e: Event) => key(e as KeyboardEvent, true)) as never); on(window, 'keyup' as never, ((e: Event) => key(e as KeyboardEvent, false)) as never); on(window, 'blur' as never, (() => this.calm()) as never);
  }
  private keys() { const h = this.held, a = (x: string, y: string) => +(h.has(x) || h.has(y)); this.mx = a('KeyD', 'ArrowRight') - a('KeyA', 'ArrowLeft'); this.mz = a('KeyW', 'ArrowUp') - a('KeyS', 'ArrowDown'); const l = Math.hypot(this.mx, this.mz); if (l > 1) { this.mx /= l; this.mz /= l; } this.sprint = this.mz > 0 && (h.has('ShiftLeft') || h.has('ShiftRight')); }
  slow = 1;
  private turn(x: number, y: number) { const s = this.sens * this.slow; this.yaw -= x * s; this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - y * s)); }
  press(k: Key) { this.down.add(k); this.hits.push(k); }
  release(k: Key) { if (this.down.delete(k)) this.ups.push(k); }
  calm() { this.held.clear(); this.mx = this.mz = 0; this.sprint = false; this.down.clear(); this.hits = []; this.ups = []; for (const p of this.ptr.values()) p.el?.removeAttribute('data-on'); this.ptr.clear(); this.stick = null; this.onStick(); }
  free() { this.off.forEach(f => f()); if (document.pointerLockElement === this.root) document.exitPointerLock(); }
}
