/** Fingers become the wish of a driver. Three ways: arrows, a stick, or tilting the phone. No screen needed, so the tests drive with it too. */
export type Way = 'keys' | 'stick' | 'tilt'; export type Hands = { left: boolean; right: boolean; gas: boolean; brake: boolean; mx: number; mz: number; /** degrees the phone is turned like a steering wheel, from its middle */ tilt: number };
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, bend = (v: number, dead: number) => { const a = Math.abs(v); return a < dead ? 0 : Math.sign(v) * ((a - dead) / (1 - dead)) ** 1.35; };
/** split: the stick only steers, gas and brake are buttons */
export function handsOn(way: Way, split: boolean, h: Hands): { gas: number; turn: number } {
  const pedal = (h.gas ? 1 : 0) - (h.brake ? 1 : 0); if (way === 'keys') return { gas: pedal || h.mz, turn: (h.right ? 1 : 0) - (h.left ? 1 : 0) || h.mx };
  if (way === 'tilt') return { gas: pedal || h.mz, turn: Math.abs(h.mx) > 0.2 ? h.mx : bend(cl(h.tilt / 28, -1, 1), 0.07) };
  return { gas: pedal || (split ? 0 : Math.abs(h.mz) < 0.22 ? 0 : cl(h.mz * 1.15, -1, 1)), turn: bend(h.mx, 0.1) };
}
