// The opening animation itself is in index.html. Here it only ends: two seconds after it began, or at once when somebody is calling.
const LONG = 2000, FADE = 200;
let over = false;
export function endSplash(now = false) {
  const el = document.getElementById('splash'); if (!el || over) return; over = true;
  const at = (window as any).splashAt ?? 0, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), FADE + 60); }, now ? 0 : Math.max(0, at + (calm ? 900 : LONG - FADE) - performance.now()));
}
export const hurrySplash = () => { over = false; endSplash(true); };
