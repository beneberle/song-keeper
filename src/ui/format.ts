/** Signed semitones: +2, −3, 0. */
export const signed = (n: number): string => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n)
