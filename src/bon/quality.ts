// What each picture quality costs. Only what stands around the player exists on the graphics chip at all; these numbers say how far that is.
export type Level = 'low' | 'medium' | 'ultra';
export interface Look { dots: number; /** metres: real trees, far pictures, small plants, stones */ near: number; far: number; herbs: number; stones: number; grass: number; grassR: number; rich: number; shadow: 0 | 1024 | 2048; /** pictures between two shadows */ beat: number; pbr: boolean; soil: 512 | 1024; aniso: number; shafts: number; dust: number; clouds: 0 | 1 | 2; film: boolean; haze: number }
export const LOOKS: Record<Level, Look> = {
  low: { dots: 1.0, near: 24, far: 88, herbs: 20, stones: 34, grass: 1300, grassR: 13, rich: 0.55, shadow: 0, beat: 0, pbr: false, soil: 512, aniso: 2, shafts: 0, dust: 0, clouds: 0, film: false, haze: 0.0165 },
  medium: { dots: 1.5, near: 38, far: 125, herbs: 29, stones: 48, grass: 3600, grassR: 18, rich: 0.85, shadow: 1024, beat: 3, pbr: true, soil: 1024, aniso: 4, shafts: 16, dust: 140, clouds: 1, film: false, haze: 0.0125 },
  ultra: { dots: 2.0, near: 56, far: 180, herbs: 42, stones: 70, grass: 9000, grassR: 25, rich: 1, shadow: 2048, beat: 2, pbr: true, soil: 1024, aniso: 8, shafts: 30, dust: 320, clouds: 2, film: true, haze: 0.0105 },
};
