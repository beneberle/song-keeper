import { OPEN_PITCH, bassOf, type Instrument, type Shape } from './tuning.ts'

/** Fewest strings a shape keeps when strings are muted to bring the bass up. */
const MIN_STRINGS = 4
/** Widest fret span (between fretted notes) a shape may have once a bass note is added. */
const REACH = 3

const sounding = (shape: Shape) => shape.filter((f) => f >= 0).length

/**
 * Put a bass note under a shape on a muted string below its lowest sounding string: open if that
 * string's open note is the bass, otherwise at a fret within reach of the shape's other fretted notes.
 * The nearest such string is used. E.g. C `x 3 2 0 1 0` with G in the bass → `3 3 2 0 1 0`.
 */
export function addBass(inst: Instrument, shape: Shape, bass: number): Shape | null {
  const lowest = shape.findIndex((f) => f >= 0)
  if (lowest <= 0) return null
  const fretted = shape.filter((f) => f > 0)
  for (let i = lowest - 1; i >= 0; i--) {
    const fret = (((bass - OPEN_PITCH[inst][i]) % 12) + 12) % 12
    const frets = fret > 0 ? [...fretted, fret] : fretted
    if (frets.length && Math.max(...frets) - Math.min(...frets) > REACH) continue
    const out = shape.slice()
    out[i] = fret
    if (bassOf(inst, out) === bass) return out
  }
  return null
}

/**
 * Mute the lowest sounding strings, one at a time, until the bass note is the lowest note, keeping at
 * least four strings. E.g. F `1 3 3 2 1 1` with C in the bass → `x 3 3 2 1 1`.
 */
export function muteToBass(inst: Instrument, shape: Shape, bass: number): Shape | null {
  const out = shape.slice()
  while (sounding(out) > MIN_STRINGS) {
    out[out.findIndex((f) => f >= 0)] = -1
    if (bassOf(inst, out) === bass) return out
  }
  return null
}

/**
 * A shape changed to sound `bass` as its lowest note, or null if neither change works. Adding a bass
 * note comes first, as it keeps the full chord; muting is the fallback. Guitar only: ukulele chords
 * use all four strings, and the library already has many with other notes in the bass.
 */
export function adaptToBass(inst: Instrument, shape: Shape, bass: number): Shape | null {
  if (inst !== 'guitar') return null
  if (bassOf(inst, shape) === bass) return shape.slice()
  return addBass(inst, shape, bass) ?? muteToBass(inst, shape, bass)
}
