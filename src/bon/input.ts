// Fingers, mouse and keys. Buttons carry data-b in the page; everything else left is the stick, right the view.
export type Btn = 'fire' | 'fire2' | 'aim' | 'jump' | 'crouch' | 'reload' | 'swap' | 'kit' | 'shop' | 'zoom' | 'menu';
export class Input {
  mx = 0; my = 0; run = false; yaw = 0; pitch = 0; fire = false; held = new Set<Btn>(); taps: Btn[] = []; paused = false; touch = matchMedia('(pointer: coarse)').matches; /** where the stick was put down, for drawing it */ stick: { x: number; y: number; dx: number; dy: number } | null = null; sens = 1;
  private who = new Map<number, { k: 'stick' | 'look'; b?: Btn; x: number; y: number }>(); private keys = new Set<string>(); private off: (() => void)[] = []; slow = 1;
  constructor(private el: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, k: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    on(el, 'pointerdown', (e: PointerEvent) => this.down(e)); on(window, 'pointermove', (e: PointerEvent) => this.move(e)); on(window, 'pointerup', (e: PointerEvent) => this.up(e)); on(window, 'pointercancel', (e: PointerEvent) => this.up(e)); on(el, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'keydown', (e: KeyboardEvent) => { if (this.paused || e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return; this.keys.add(e.code); const b = KEYS[e.code]; if (b) { e.preventDefault(); this.press(b); } this.walk(); }); on(window, 'keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); const b = KEYS[e.code]; if (b) this.held.delete(b); this.walk(); }); on(window, 'blur', () => this.calm());
    on(window, 'wheel', (e: WheelEvent) => { if (this.locked) this.taps.push(this.held.has('aim') ? 'zoom' : e.deltaY > 0 ? 'swap' : 'swap'); }, { passive: true });
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (!this.touch && !this.locked) void Promise.resolve(this.el.requestPointerLock?.()).catch(() => {}); }
  private press(b: Btn) { this.held.add(b); this.taps.push(b); }
  private walk() { const k = (...l: string[]) => +l.some(c => this.keys.has(c)); this.mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); this.my = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); this.run = !!k('ShiftLeft', 'ShiftRight'); }
  private down(e: PointerEvent) {
    if (this.paused) return; const t = e.target as HTMLElement; if (t.closest('[data-ui]')) return; if (e.pointerType === 'mouse') { this.touch = false; if (!this.locked) { this.lock(); return; } if (e.button === 0) this.press('fire'); else if (e.button === 2) this.press('aim'); else if (e.button === 1) this.taps.push('zoom'); return; }
    this.touch = true; e.preventDefault(); const b = (t.closest('[data-b]') as HTMLElement | null)?.dataset.b as Btn | undefined; if (b) { this.press(b); this.who.set(e.pointerId, { k: 'look', b, x: e.clientX, y: e.clientY }); return; }
    const r = this.el.getBoundingClientRect(), left = (e.clientX - r.left) / r.width < 0.42; if (left && ![...this.who.values()].some(w => w.k === 'stick')) { this.who.set(e.pointerId, { k: 'stick', x: e.clientX, y: e.clientY }); this.stick = { x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 }; } else this.who.set(e.pointerId, { k: 'look', x: e.clientX, y: e.clientY });
  }
  private move(e: PointerEvent) {
    if (this.paused) return; if (e.pointerType === 'mouse') { if (this.locked) { this.yaw -= e.movementX * 0.0022 * this.sens * this.slow; this.pitch -= e.movementY * 0.0022 * this.sens * this.slow; } return; } const w = this.who.get(e.pointerId); if (!w) return;
    if (w.k === 'stick') { let dx = e.clientX - w.x, dy = e.clientY - w.y; const d = Math.hypot(dx, dy), R = 52; if (d > R) { dx *= R / d; dy *= R / d; } const q = Math.min(1, d / R), dead = q < 0.12 ? 0 : 1; this.mx = dx / R * dead; this.my = -dy / R * dead; this.run = d > R * 1.25 && this.my > 0.55; if (this.stick) { this.stick.dx = dx; this.stick.dy = dy; } return; }
    const dx = e.clientX - w.x, dy = e.clientY - w.y; w.x = e.clientX; w.y = e.clientY; const k = 0.0052 * this.sens * this.slow * (1 + Math.min(0.9, Math.hypot(dx, dy) / 45)); this.yaw -= dx * k; this.pitch -= dy * k * 0.82;
  }
  private up(e: PointerEvent) { if (e.pointerType === 'mouse') { if (e.button === 0) this.held.delete('fire'); if (e.button === 2) this.held.delete('aim'); return; } const w = this.who.get(e.pointerId); if (!w) return; this.who.delete(e.pointerId); if (w.k === 'stick') { this.mx = this.my = 0; this.run = false; this.stick = null; } if (w.b) this.held.delete(w.b); }
  calm() { this.keys.clear(); this.held.clear(); this.who.clear(); this.taps = []; this.mx = this.my = 0; this.run = false; this.stick = null; }
  free() { for (const f of this.off) f(); if (this.locked) document.exitPointerLock(); }
}
const KEYS: Record<string, Btn> = { Space: 'jump', KeyC: 'crouch', ControlLeft: 'crouch', KeyR: 'reload', KeyQ: 'swap', KeyH: 'kit', KeyB: 'shop', KeyZ: 'zoom', KeyV: 'zoom', Escape: 'menu' };
