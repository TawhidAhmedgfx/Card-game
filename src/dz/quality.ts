/** Everything that makes the picture finer or the phone cooler. One preset, and every value can be changed by itself. */
export type Preset = 'low' | 'medium' | 'ultra'; export const ORDER: Preset[] = ['low', 'medium', 'ultra'];
/** Since 3.8 there are three: Smooth (low), Standard (medium), Ultra. dots: points of the picture for one point of the page (buttons and words are drawn apart and are always sharp), 9 = as many as the screen has. less: what the heat guard takes from that. aa: smooth edges, 0 none, 1 of everything built, 2 also of leaves and hair. aniso: how sharp floors stay at a flat angle. fps: the most; how many there really are, see Beat */
export type Quality = { pbr: boolean; normals: boolean; texSkip: number; aniso: 1 | 2 | 4 | 8; fine: 0 | 1 | 2; shadows: 0 | 1024 | 1536 | 2048; /** torches and headlights that really light: 0 = painted circles */ lights: 0 | 1 | 3 | 4; live: boolean; reach: number; dots: number; less: number; aa: 0 | 1 | 2; grass: number; /** houses: how far, in metres from their walls, in full and in half detail */ steps: [number, number]; /** people: the same, three steps; 0: never in full detail, not even myself */ body: [number, number, number]; view: number; fx: number; fps: 30 | 45 | 60; people: number };
const LIGHT = { pbr: false, normals: false, fine: 0, shadows: 0, live: false, reach: 1, less: 1 } as const;
export const PRESETS: Record<Preset, Quality> = {
  low: { ...LIGHT, lights: 0, texSkip: 0, aniso: 1, dots: 1, aa: 0, grass: 0.2, steps: [15, 45], body: [0, 20, 48], view: 240, fx: 0.7, fps: 30, people: 10 },
  medium: { ...LIGHT, lights: 1, texSkip: 0, aniso: 2, dots: 1.3, aa: 1, grass: 0.6, steps: [18, 75], body: [0, 28, 70], view: 300, fx: 0.9, fps: 60, people: 18 },
  ultra: { ...LIGHT, fine: 1, lights: 3, texSkip: 0, aniso: 4, dots: 9, aa: 2, grass: 1.1, steps: [40, 160], body: [0, 40, 90], view: 420, fx: 1.2, fps: 60, people: 30 },
};
/** Smooth on a very weak chip */
export const PLAIN: Quality = { ...PRESETS.low, dots: 0.8, grass: 0, view: 170, fx: 0.4 };
/** the switch "keep the phone cool" */
export const chill = (q: Quality): Quality => ({ ...q, fine: 0, lights: 0, texSkip: 0, aniso: 1, dots: 0.8, aa: 0, grass: Math.min(q.grass, 0.2), view: Math.min(q.view, 200), fx: Math.min(q.fx, 0.4), fps: 30, people: 10 });
export const Q: Quality = { ...PRESETS.medium };
export const setQuality = (q: Partial<Quality>) => Object.assign(Q, q);
/** Points of the picture for one point of the page; nobody draws more than about four million points. */
export const ratio = (w: number, h: number) => { const d = window.devicePixelRatio || 1; return Math.min(Math.min(d, Q.dots) * Q.less, Math.sqrt(4.2e6 / Math.max(1, w * h))); };
