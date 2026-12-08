/** The 12 chord roots, spelled as the app displays them (from the prototype's ROOTS). */
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const

export type Root = (typeof ROOTS)[number]

/** Pitch class of every accepted note spelling, sharps and flats. */
export const PITCH_CLASS: Readonly<Record<string, number>> = {
  C: 0, 'B#': 0,
  'C#': 1, Db: 1,
  D: 2,
  'D#': 3, Eb: 3,
  E: 4, Fb: 4,
  F: 5, 'E#': 5,
  'F#': 6, Gb: 6,
  G: 7,
  'G#': 8, Ab: 8,
  A: 9,
  'A#': 10, Bb: 10,
  B: 11, Cb: 11,
}

export type QualityId =
  | 'maj' | 'min' | 'dom7' | 'dim'
  | 'aug' | 'sus2' | 'sus4'
  | '6' | 'm6' | 'maj7' | 'm7' | 'm7b5' | 'dim7'
  | 'add9' | 'madd9' | '69' | 'm69' | '9' | 'maj9' | 'm9' | '11' | '13'

export interface Quality {
  id: QualityId
  /** Canonical suffix used in display names and chord-library keys. */
  suffix: string
  label: string
  /** Intervals (semitones above the root) that may sound in a voicing. */
  tones: readonly number[]
  /** Intervals that must sound. Sevenths and extensions may drop the fifth (and the 13th the 11th). */
  req: readonly number[]
  /** The four core qualities of the original seeded library (maj, min, 7, dim). */
  core?: true
}

export const QUALITIES: readonly Quality[] = [
  { id: 'maj', suffix: '', label: 'Major', tones: [0, 4, 7], req: [0, 4, 7], core: true },
  { id: 'min', suffix: 'm', label: 'Minor', tones: [0, 3, 7], req: [0, 3, 7], core: true },
  { id: 'dom7', suffix: '7', label: '7th', tones: [0, 4, 7, 10], req: [0, 4, 10], core: true },
  { id: 'dim', suffix: 'dim', label: 'Diminished', tones: [0, 3, 6], req: [0, 3, 6], core: true },
  { id: 'aug', suffix: 'aug', label: 'Augmented', tones: [0, 4, 8], req: [0, 4, 8] },
  { id: 'sus2', suffix: 'sus2', label: 'Sus 2', tones: [0, 2, 7], req: [0, 2, 7] },
  { id: 'sus4', suffix: 'sus4', label: 'Sus 4', tones: [0, 5, 7], req: [0, 5, 7] },
  { id: '6', suffix: '6', label: '6th', tones: [0, 4, 7, 9], req: [0, 4, 9] },
  { id: 'm6', suffix: 'm6', label: 'Minor 6th', tones: [0, 3, 7, 9], req: [0, 3, 9] },
  { id: 'maj7', suffix: 'maj7', label: 'Major 7th', tones: [0, 4, 7, 11], req: [0, 4, 11] },
  { id: 'm7', suffix: 'm7', label: 'Minor 7th', tones: [0, 3, 7, 10], req: [0, 3, 10] },
  { id: 'm7b5', suffix: 'm7b5', label: 'Half-diminished', tones: [0, 3, 6, 10], req: [0, 3, 6, 10] },
  { id: 'dim7', suffix: 'dim7', label: 'Diminished 7th', tones: [0, 3, 6, 9], req: [0, 3, 6, 9] },
  { id: 'add9', suffix: 'add9', label: 'Add 9', tones: [0, 2, 4, 7], req: [0, 2, 4] },
  { id: 'madd9', suffix: 'madd9', label: 'Minor add 9', tones: [0, 2, 3, 7], req: [0, 2, 3] },
  { id: '69', suffix: '69', label: '6/9', tones: [0, 2, 4, 7, 9], req: [0, 2, 4, 9] },
  { id: 'm69', suffix: 'm69', label: 'Minor 6/9', tones: [0, 2, 3, 7, 9], req: [0, 2, 3, 9] },
  { id: '9', suffix: '9', label: '9th', tones: [0, 2, 4, 7, 10], req: [0, 2, 4, 10] },
  { id: 'maj9', suffix: 'maj9', label: 'Major 9th', tones: [0, 2, 4, 7, 11], req: [0, 2, 4, 11] },
  { id: 'm9', suffix: 'm9', label: 'Minor 9th', tones: [0, 2, 3, 7, 10], req: [0, 2, 3, 10] },
  { id: '11', suffix: '11', label: '11th', tones: [0, 2, 4, 5, 7, 10], req: [0, 5, 10] },
  { id: '13', suffix: '13', label: '13th', tones: [0, 2, 4, 7, 9, 10], req: [0, 4, 9, 10] },
]

/** The four qualities of the original seeded library, used by the editor's quick picker. */
export const CORE_QUALITIES: readonly Quality[] = QUALITIES.filter((q) => q.core)

export const QUALITY_BY_ID: Readonly<Record<QualityId, Quality>> = Object.fromEntries(
  QUALITIES.map((q) => [q.id, q]),
) as Record<QualityId, Quality>

/** Suffixes the parser understands, mapped to a quality. Anything else is kept as typed. */
export const QUALITY_ALIASES: Readonly<Record<string, QualityId>> = {
  '': 'maj', maj: 'maj', M: 'maj',
  m: 'min', min: 'min', '-': 'min',
  '7': 'dom7', dom7: 'dom7',
  dim: 'dim', o: 'dim', '°': 'dim',
  aug: 'aug', '+': 'aug',
  sus2: 'sus2', sus4: 'sus4', sus: 'sus4',
  '6': '6', maj6: '6', M6: '6',
  m6: 'm6', min6: 'm6', '-6': 'm6',
  maj7: 'maj7', M7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  m7: 'm7', min7: 'm7', '-7': 'm7',
  m7b5: 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5', 'min7b5': 'm7b5', '-7b5': 'm7b5',
  dim7: 'dim7', o7: 'dim7', '°7': 'dim7',
  add9: 'add9', add2: 'add9',
  madd9: 'madd9', minadd9: 'madd9', 'm(add9)': 'madd9', '(add9)': 'add9',
  '69': '69', '6add9': '69',
  m69: 'm69', min69: 'm69', 'm6add9': 'm69',
  '9': '9', dom9: '9',
  maj9: 'maj9', M9: 'maj9',
  m9: 'm9', min9: 'm9', '-9': 'm9',
  '11': '11', dom11: '11',
  '13': '13', dom13: '13',
}

export interface ParsedChord {
  root: number
  /** The suffix as typed, between the root and any slash. */
  rest: string
  /** The recognised quality, or null when the suffix is not one we know (e.g. `Cmaj7#11`). */
  qual: QualityId | null
  /** Pitch class of the bass note after a slash, or null. */
  bass: number | null
}

const CHORD_RE = /^([A-G])([#b]?)([^/]*)(?:\/([A-G][#b]?))?$/

/** Parse a chord name like `Am`, `F#7`, `Bbdim`, `D/F#` or `Cmaj9`. Returns null if it has no valid root. */
export function parseChord(name: string): ParsedChord | null {
  const m = CHORD_RE.exec(String(name).trim())
  if (!m) return null
  const root = PITCH_CLASS[m[1] + m[2]]
  if (root === undefined) return null
  const rest = m[3]
  const qual = Object.hasOwn(QUALITY_ALIASES, rest) ? QUALITY_ALIASES[rest] : null
  const bass = m[4] ? PITCH_CLASS[m[4]] : null
  return { root, rest, qual, bass: bass ?? null }
}

/** Wrap any integer into 0..11. */
export const mod12 = (n: number): number => ((n % 12) + 12) % 12

export interface ChordDisplay {
  /** Name to show, transposed, with canonical suffix and any slash bass. */
  name: string
  /** Chord-library key: the name without the slash bass. Null when the name could not be parsed. */
  key: string | null
}

/**
 * Transpose a chord name by `steps` semitones for display.
 * Known qualities get their canonical suffix; unknown ones keep the suffix as typed.
 * Unparseable names are returned unchanged with a null key.
 */
export function chordDisplay(name: string, steps: number): ChordDisplay {
  const p = parseChord(name)
  if (!p) return { name: String(name), key: null }
  const suffix = p.qual ? QUALITY_BY_ID[p.qual].suffix : p.rest
  const key = ROOTS[mod12(p.root + steps)] + suffix
  const display = p.bass !== null ? `${key}/${ROOTS[mod12(p.bass + steps)]}` : key
  return { name: display, key }
}
