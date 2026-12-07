import { PITCH_CLASS, QUALITY_BY_ID, ROOTS, mod12, type QualityId } from './chords.ts'

export type Mode = 'major' | 'minor'

export interface KeyNames {
  /** The key the song sounds in: key + transpose. */
  sound: string
  /** The key of the shapes played behind a capo: key + transpose - capo. */
  shape: string
}

/** Semitones to shift authored chords for display: transpose minus capo. */
export const displaySteps = (transpose: number, capo: number): number => transpose - capo

export function keyNames(key: string, mode: Mode, transpose: number, capo: number): KeyNames {
  const kp = PITCH_CLASS[key] ?? 0
  const suffix = mode === 'minor' ? 'm' : ''
  return {
    sound: ROOTS[mod12(kp + transpose)] + suffix,
    shape: ROOTS[mod12(kp + displaySteps(transpose, capo))] + suffix,
  }
}

export interface PaletteChord {
  name: string
  /** Roman numeral, e.g. `ii`, `V7`, `vii°`. */
  numeral: string
}

type Degree = [interval: number, numeral: string, quality: QualityId]

const MAJOR: readonly Degree[] = [
  [0, 'I', 'maj'], [2, 'ii', 'min'], [4, 'iii', 'min'], [5, 'IV', 'maj'],
  [7, 'V', 'maj'], [7, 'V7', 'dom7'], [9, 'vi', 'min'], [11, 'vii°', 'dim'],
]
const MINOR: readonly Degree[] = [
  [0, 'i', 'min'], [2, 'ii°', 'dim'], [3, 'III', 'maj'], [5, 'iv', 'min'], [7, 'v', 'min'],
  [7, 'V', 'maj'], [7, 'V7', 'dom7'], [8, 'VI', 'maj'], [10, 'VII', 'maj'],
]

/** Diatonic chords for the editor palette, in the authored (concert) key. */
export function diatonic(key: string, mode: Mode): PaletteChord[] {
  const kp = PITCH_CLASS[key] ?? 0
  return (mode === 'minor' ? MINOR : MAJOR).map(([iv, numeral, q]) => ({
    name: ROOTS[(kp + iv) % 12] + QUALITY_BY_ID[q].suffix,
    numeral,
  }))
}
