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

export type QualityId = 'maj' | 'min' | 'dom7' | 'dim'

export interface Quality {
  id: QualityId
  /** Canonical suffix used in display names and chord-library keys. */
  suffix: string
  label: string
  /** Intervals (semitones above the root) that may sound in a voicing. */
  tones: readonly number[]
  /** Intervals that must sound. A 7th may drop the fifth. */
  req: readonly number[]
}

export const QUALITIES: readonly Quality[] = [
  { id: 'maj', suffix: '', label: 'Major', tones: [0, 4, 7], req: [0, 4, 7] },
  { id: 'min', suffix: 'm', label: 'Minor', tones: [0, 3, 7], req: [0, 3, 7] },
  { id: 'dom7', suffix: '7', label: '7th', tones: [0, 4, 7, 10], req: [0, 4, 10] },
  { id: 'dim', suffix: 'dim', label: 'Diminished', tones: [0, 3, 6], req: [0, 3, 6] },
]

export const QUALITY_BY_ID: Readonly<Record<QualityId, Quality>> = Object.fromEntries(
  QUALITIES.map((q) => [q.id, q]),
) as Record<QualityId, Quality>

/** Suffixes the parser understands, mapped to a quality. Anything else is kept as typed. */
export const QUALITY_ALIASES: Readonly<Record<string, QualityId>> = {
  '': 'maj', maj: 'maj', M: 'maj',
  m: 'min', min: 'min', '-': 'min',
  '7': 'dom7',
  dim: 'dim', o: 'dim', '°': 'dim',
}

export interface ParsedChord {
  root: number
  /** The suffix as typed, between the root and any slash. */
  rest: string
  /** The recognised quality, or null when the suffix is not one we know (e.g. `Am7`). */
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
