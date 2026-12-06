/** The 12 chord roots, spelled as the app displays them (from the prototype's ROOTS). */
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const

export type Root = (typeof ROOTS)[number]
