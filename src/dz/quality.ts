/** Everything that makes the picture finer or the phone cooler. One preset, and every value can be changed by itself. */
export type Preset = 'low' | 'medium' | 'high' | 'ultra'; export const ORDER: Preset[] = ['low', 'medium', 'high', 'ultra'];
/** sharp: share of the points of the screen, each side (buttons and words are drawn apart and are always sharp). aa: smooth edges, 0 none, 1 of everything built, 2 also of leaves and hair. aniso: how sharp floors stay at a flat angle.
 *  fine: a second picture close up, 1 colour, 2 also its relief. live: shadows of whatever moves. reach: how far shadows are drawn, share */
export type Quality = { pbr: boolean; normals: boolean; texSkip: number; aniso: 1 | 2 | 4 | 8; fine: 0 | 1 | 2; shadows: 0 | 1024 | 1536 | 2048; /** torches and headlights that really light: 0 = painted circles */ lights: 0 | 1 | 3 | 4; live: boolean; reach: number; sharp: number; aa: 0 | 1 | 2; grass: number; /** houses: how far, in metres from their walls, in full and in half detail */ steps: [number, number]; /** people: the same, three steps; 0: never in full detail, not even myself */ body: [number, number, number]; view: number; fx: number; fps: 30 | 45 | 60; people: number };
/** Nobody gets more than 30 pictures a second by himself: twice as many pictures are twice the heat. 45 and 60 are for those who choose them. */
export const PRESETS: Record<Preset, Quality> = {
  low: { pbr: false, lights: 0, normals: false, texSkip: 1, aniso: 1, fine: 0, shadows: 0, live: false, reach: 1, sharp: 0.5, aa: 0, grass: 0.45, steps: [15, 45], body: [0, 20, 48], view: 240, fx: 0.7, fps: 30, people: 18 },
  medium: { pbr: false, lights: 1, normals: false, texSkip: 0, aniso: 2, fine: 0, shadows: 0, live: false, reach: 1, sharp: 0.62, aa: 1, grass: 0.8, steps: [18, 75], body: [9, 28, 70], view: 290, fx: 0.9, fps: 30, people: 24 },
  high: { pbr: true, lights: 3, normals: true, texSkip: 0, aniso: 4, fine: 1, shadows: 2048, live: true, reach: 1, sharp: 0.8, aa: 2, grass: 1.3, steps: [60, 240], body: [14, 34, 80], view: 400, fx: 1.15, fps: 30, people: 34 },
  ultra: { pbr: true, lights: 4, normals: true, texSkip: 0, aniso: 8, fine: 2, shadows: 2048, live: true, reach: 1.2, sharp: 1, aa: 2, grass: 1.7, steps: [110, 480], body: [18, 45, 100], view: 520, fx: 1.3, fps: 30, people: 40 },
};
/** "low" on a very weak chip: no relief, no shadows */
export const PLAIN: Quality = { ...PRESETS.low, pbr: false, lights: 0, normals: false, shadows: 0, live: false, sharp: 0.42, grass: 0, view: 170, fx: 0.4, people: 10 };
/** the switch "keep the phone cool" */
export const chill = (q: Quality): Quality => ({ ...q, pbr: false, lights: 0, normals: false, texSkip: 1, aniso: 1, fine: 0, shadows: 0, live: false, sharp: 0.42, aa: 0, grass: Math.min(q.grass, 0.25), view: Math.min(q.view, 200), fx: Math.min(q.fx, 0.4), fps: 30, people: Math.min(q.people, 12) });
export const Q: Quality = { ...PRESETS.medium };
export const setQuality = (q: Partial<Quality>) => Object.assign(Q, q);
/** Points of the picture for one point of the page. On a screen without finer points nothing is taken away, and nobody draws more than about four million points. */
export const ratio = (w: number, h: number) => { const d = window.devicePixelRatio || 1; return Math.min(Math.max(Math.min(d, 1), d * Q.sharp), Math.sqrt(4.2e6 / Math.max(1, w * h))); };
