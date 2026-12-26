/** The length of a step. Math.hypot does the same but leaves something to be cleared away after every call, and it is called thousands of times in a picture. */
export const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
