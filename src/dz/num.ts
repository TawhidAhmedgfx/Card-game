/** The length of a step. Math.hypot does the same but leaves something to be cleared away after every call, and it is called thousands of times in a picture. */
export const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
/** between two reported places, d ms apart, along a curve that keeps to both speeds; t ms after the first. Behind the second one goes on as he went, for a tenth of a second at most. */
export const glide = (a: number, b: number, va: number, vb: number, d: number, t: number) => { if (d <= 0) return b; if (t >= d) return b + vb * Math.min(100, t - d) / 1000; const k = Math.max(0, t / d), q = k * k, c = q * k, s = d / 1000; return a * (2 * c - 3 * q + 1) + va * s * (c - 2 * q + k) + b * (3 * q - 2 * c) + vb * s * (c - q); };
