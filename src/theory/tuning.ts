export type Instrument = 'guitar' | 'ukulele'

export const INSTRUMENTS: readonly Instrument[] = ['guitar', 'ukulele']

/**
 * A chord shape: one fret per string, lowest string first, -1 for a muted string.
 * Guitar is E A D G B E. Ukulele is G C E A (re-entrant, so the G string is high).
 */
export type Shape = number[]

/** Open-string pitch classes, lowest string first. */
export const TUNING: Record<Instrument, readonly number[]> = {
  guitar: [4, 9, 2, 7, 11, 4],
  ukulele: [7, 0, 4, 9],
}

/** Open-string pitches as MIDI notes, lowest string first. The ukulele G string is high (G4). */
export const OPEN_PITCH: Record<Instrument, readonly number[]> = {
  guitar: [40, 45, 50, 55, 59, 64],
  ukulele: [67, 60, 64, 69],
}

/** Pitch class of the lowest note a shape sounds, or null if every string is muted. */
export function bassOf(inst: Instrument, shape: Shape): number | null {
  let low: number | null = null
  shape.forEach((f, i) => {
    if (f < 0) return
    const p = OPEN_PITCH[inst][i] + f
    if (low === null || p < low) low = p
  })
  return low === null ? null : low % 12
}

/** String labels for tablature, top line (highest string) first. */
export const LABELS: Record<Instrument, readonly string[]> = {
  guitar: ['e', 'B', 'G', 'D', 'A', 'E'],
  ukulele: ['A', 'E', 'C', 'G'],
}

export const stringCount = (inst: Instrument): number => TUNING[inst].length

/**
 * Parse a fret list typed by the user, such as `x,3,2,0,1,0`, `x 3 2 0 1 0` or `x32010`.
 * The compact form works only when every fret is one character.
 * Returns null unless there is exactly one value per string.
 */
export function parseFrets(text: string, strings: number): Shape | null {
  let parts = text.trim().toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (parts.length === 1 && parts[0].length === strings) parts = parts[0].split('')
  if (parts.length !== strings) return null
  const out: Shape = []
  for (const p of parts) {
    if (p === 'x') {
      out.push(-1)
      continue
    }
    if (!/^\d{1,2}$/.test(p)) return null
    out.push(parseInt(p, 10))
  }
  return out
}

/** Format a shape for display and editing, e.g. `x 3 2 0 1 0`. */
export const formatFrets = (shape: Shape): string => shape.map((f) => (f < 0 ? 'x' : String(f))).join(' ')
