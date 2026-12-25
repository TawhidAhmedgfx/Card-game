/** Everything that makes the picture finer or the phone cooler. One preset, and every value can be changed by itself. */
export type Preset = 'low' | 'medium' | 'high' | 'ultra';
/** px: most points of the 3D picture for one point of the page (buttons and words are drawn apart and stay sharp). res: share of that. aa: smooth edges. live: shadows of whatever moves */
export type Quality = { pbr: boolean; normals: boolean; texSkip: number; shadows: 0 | 1024 | 1536 | 2048; live: boolean; px: number; res: number; aa: boolean; grass: number; view: number; fx: number; fps: 30 | 45 | 60; people: number };
/** Nobody gets more than 30 pictures a second by himself: twice as many pictures are twice the heat. 45 and 60 are for those who choose them. */
export const PRESETS: Record<Preset, Quality> = {
  low: { pbr: false, normals: false, texSkip: 1, shadows: 0, live: false, px: 1.1, res: 1, aa: false, grass: 0, view: 170, fx: 0.4, fps: 30, people: 10 },
  medium: { pbr: true, normals: true, texSkip: 1, shadows: 1024, live: true, px: 1.2, res: 1, aa: false, grass: 0.45, view: 240, fx: 0.7, fps: 30, people: 18 },
  high: { pbr: true, normals: true, texSkip: 0, shadows: 1536, live: true, px: 1.5, res: 1, aa: false, grass: 1, view: 330, fx: 1, fps: 30, people: 28 },
  ultra: { pbr: true, normals: true, texSkip: 0, shadows: 2048, live: true, px: 2.2, res: 1, aa: true, grass: 1.6, view: 460, fx: 1.3, fps: 30, people: 40 },
};
/** the switch "keep the phone cool" */
export const chill = (q: Quality): Quality => ({ ...q, pbr: false, normals: false, texSkip: 1, shadows: 0, live: false, px: 1, res: 1, aa: false, grass: Math.min(q.grass, 0.25), view: Math.min(q.view, 200), fx: Math.min(q.fx, 0.4), fps: 30, people: Math.min(q.people, 12) });
export const Q: Quality = { ...PRESETS.high };
let match = false;
/** Materials are made when a match opens, so what they are made of stays the same until it ends. */
export const holdLook = (on: boolean) => { match = on; };
export const setQuality = (q: Partial<Quality>) => Object.assign(Q, q, match ? { pbr: Q.pbr, normals: Q.normals, texSkip: Q.texSkip } : null);
