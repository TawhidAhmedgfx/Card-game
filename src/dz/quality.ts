/** Everything that makes the picture finer or the phone cooler. One preset, and every value can be changed by itself. */
export type Preset = 'low' | 'medium' | 'high' | 'ultra';
export type Quality = { pbr: boolean; normals: boolean; texSkip: number; shadows: 0 | 1024 | 1536 | 2048; res: number; grass: number; view: number; fx: number; fps: 30 | 45 | 60; people: number };
export const PRESETS: Record<Preset, Quality> = {
  low: { pbr: false, normals: false, texSkip: 1, shadows: 0, res: 0.62, grass: 0, view: 170, fx: 0.4, fps: 30, people: 10 },
  medium: { pbr: true, normals: true, texSkip: 1, shadows: 1024, res: 0.8, grass: 0.45, view: 240, fx: 0.7, fps: 60, people: 18 },
  high: { pbr: true, normals: true, texSkip: 0, shadows: 1536, res: 1, grass: 1, view: 330, fx: 1, fps: 60, people: 28 },
  ultra: { pbr: true, normals: true, texSkip: 0, shadows: 2048, res: 1.3, grass: 1.6, view: 460, fx: 1.3, fps: 60, people: 40 },
};
export const Q: Quality = { ...PRESETS.high };
export const setQuality = (q: Partial<Quality>) => Object.assign(Q, q);
