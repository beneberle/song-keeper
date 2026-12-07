import { QUALITIES, QUALITY_BY_ID, ROOTS, parseChord, type Quality, type QualityId } from './chords.ts'
import { INSTRUMENTS, TUNING, type Instrument, type Shape } from './tuning.ts'

/** Chord shapes per instrument, keyed by chord-library key (e.g. `C#m`). */
export type ChordLibrary = Record<Instrument, Record<string, Shape>>

const X = -1

/** Textbook open shapes, lowest string first. Used before any barre or search. */
export const OPEN: Readonly<Record<Instrument, Readonly<Record<string, Shape>>>> = {
  guitar: {
    C: [X, 3, 2, 0, 1, 0], D: [X, X, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], G: [3, 2, 0, 0, 0, 3], A: [X, 0, 2, 2, 2, 0],
    Am: [X, 0, 2, 2, 1, 0], Dm: [X, X, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0],
    C7: [X, 3, 2, 3, 1, 0], D7: [X, X, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], A7: [X, 0, 2, 0, 2, 0], B7: [X, 2, 1, 2, 0, 2],
  },
  ukulele: {
    C: [0, 0, 0, 3], D: [2, 2, 2, 0], E: [4, 4, 4, 2], F: [2, 0, 1, 0], G: [0, 2, 3, 2], A: [2, 1, 0, 0], B: [4, 3, 2, 2],
    Cm: [0, 3, 3, 3], Dm: [2, 2, 1, 0], Em: [0, 4, 3, 2], Fm: [1, 0, 1, 3], Gm: [0, 2, 3, 1], Am: [2, 0, 0, 0], Bm: [4, 2, 2, 2],
    C7: [0, 0, 0, 1], D7: [2, 2, 2, 3], E7: [1, 2, 0, 2], F7: [2, 3, 1, 3], G7: [0, 2, 1, 2], A7: [0, 1, 0, 0], B7: [2, 3, 2, 2],
  },
}

/** Movable guitar barre shapes at fret 0: root on the low E string. */
export const BARRE_E: Readonly<Partial<Record<QualityId, Shape>>> = {
  maj: [0, 2, 2, 1, 0, 0], min: [0, 2, 2, 0, 0, 0], dom7: [0, 2, 0, 1, 0, 0],
}
/** Movable guitar barre shapes at fret 0: root on the A string. */
export const BARRE_A: Readonly<Partial<Record<QualityId, Shape>>> = {
  maj: [X, 0, 2, 2, 2, 0], min: [X, 0, 2, 2, 1, 0], dom7: [X, 0, 2, 0, 2, 0],
}

const MIN_STRINGS = 4

/**
 * Search for the most playable voicing in 4-fret windows (frets 0..13).
 * Every sounding note is a chord tone, all required tones sound, the guitar bass is the root,
 * at most 4 fingers (a barre counts as one) and at least 4 adjacent strings sound.
 * Ukulele voicings always use all four strings.
 */
export function bestVoicing(inst: Instrument, root: number, q: Quality): Shape | null {
  const t = TUNING[inst]
  const n = t.length
  const tones = q.tones.map((x) => (x + root) % 12)
  const req = q.req.map((x) => (x + root) % 12)
  let best: Shape | null = null
  let bestScore = -1e9

  for (let a = 0; a <= n - MIN_STRINGS; a++) {
    for (let b = a + MIN_STRINGS - 1; b < n; b++) {
      if (inst === 'ukulele' && (a !== 0 || b !== n - 1)) continue
      for (let p = 0; p <= 9; p++) {
        const opts = p === 0 ? [0, 1, 2, 3, 4] : [p, p + 1, p + 2, p + 3]
        const frets: Shape = new Array(n).fill(X)

        const evaluate = () => {
          const pcs = new Set<number>()
          for (let i = a; i <= b; i++) pcs.add((t[i] + frets[i]) % 12)
          if (!req.every((x) => pcs.has(x))) return
          if (inst === 'guitar' && (t[a] + frets[a]) % 12 !== root) return
          const fretted: number[] = []
          let opens = 0
          for (let i = a; i <= b; i++) {
            if (frets[i] > 0) fretted.push(frets[i])
            else opens++
          }
          if (!fretted.length) return
          const minF = Math.min(...fretted)
          const maxF = Math.max(...fretted)
          if (maxF - minF > 3) return
          const countMin = fretted.filter((f) => f === minF).length
          const isBarre = countMin >= 2 && opens === 0
          const fingers = fretted.length - (isBarre ? countMin - 1 : 0)
          if (fingers > 4) return
          const mutes = n - (b - a + 1)
          const span = maxF - minF
          let score =
            -(minF > 2 ? (minF - 2) * 0.9 : 0) - mutes * 0.7 - fingers * 0.8 + opens * 0.6 - span * span * 0.3 - (isBarre ? 0.5 : 0)
          if (inst === 'ukulele') score -= fretted.reduce((x, y) => x + y, 0) * 0.1
          if (score > bestScore) {
            bestScore = score
            best = frets.slice()
          }
        }

        const recurse = (i: number) => {
          if (i > b) {
            evaluate()
            return
          }
          for (const f of opts) {
            if (tones.includes((t[i] + f) % 12)) {
              frets[i] = f
              recurse(i + 1)
            }
          }
          frets[i] = X
        }
        recurse(a)
      }
    }
  }
  return best
}

/** An open shape, else (guitar maj, min, 7) an E- or A-shape barre at the lower root fret, ties to E. */
export function standardShape(inst: Instrument, root: number, q: Quality): Shape | null {
  const open = OPEN[inst][ROOTS[root] + q.suffix]
  if (open) return open.slice()
  const e = BARRE_E[q.id]
  const a = BARRE_A[q.id]
  if (inst === 'guitar' && e && a) {
    const rE = (root - 4 + 12) % 12
    const rA = (root - 9 + 12) % 12
    const useE = rE <= rA || rA === 0
    const [shape, r] = useE ? [e, rE] : [a, rA]
    if (r > 0) return shape.map((f) => (f < 0 ? f : f + r))
  }
  return null
}

export function shapeFor(inst: Instrument, root: number, q: Quality): Shape | null {
  return standardShape(inst, root, q) ?? bestVoicing(inst, root, q)
}

/** The seeded library: 12 roots × maj, min, 7, dim for each instrument. */
export function seedAll(): ChordLibrary {
  const out: ChordLibrary = { guitar: {}, ukulele: {} }
  for (const inst of INSTRUMENTS)
    for (let r = 0; r < 12; r++)
      for (const q of QUALITIES) {
        const f = shapeFor(inst, r, q)
        if (f) out[inst][ROOTS[r] + q.suffix] = f
      }
  return out
}

let seeded: ChordLibrary | null = null
/** The seeded library, computed once. Treat the result as read-only. */
export function seededLibrary(): ChordLibrary {
  return (seeded ??= seedAll())
}

/** The seeded shape for a library key, or null for slash chords and unknown qualities. */
export function defaultFrets(inst: Instrument, key: string): Shape | null {
  const p = parseChord(key)
  if (!p || !p.qual || p.bass !== null) return null
  return shapeFor(inst, p.root, QUALITY_BY_ID[p.qual])
}
