import { QUALITIES, QUALITY_BY_ID, ROOTS, parseChord, type Quality, type QualityId } from './chords.ts'
import { VOICINGS } from './voicings.ts'
import { tableShapes } from './voicingTable.ts'
import { INSTRUMENTS, TUNING, type Instrument, type Shape } from './tuning.ts'

/** One shape per chord (the primary voicing), per instrument, keyed by chord-library key (e.g. `C#m`). */
export type ChordLibrary = Record<Instrument, Record<string, Shape>>
/** Every voicing per chord, primary first, per instrument, keyed by chord-library key. */
export type Voicings = Record<Instrument, Record<string, Shape[]>>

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
  return rankedVoicings(inst, root, q)[0] ?? null
}

/**
 * Every voicing the search accepts, best first. Ties keep search order, so the first is `bestVoicing`.
 * `reach` is the fret span allowed (3 = a 4-fret window); a wider reach is a fallback for dense chords.
 */
export function rankedVoicings(inst: Instrument, root: number, q: Quality, reach = 3): Shape[] {
  const t = TUNING[inst]
  const n = t.length
  const tones = q.tones.map((x) => (x + root) % 12)
  const req = q.req.map((x) => (x + root) % 12)
  const found: { shape: Shape; score: number }[] = []

  for (let a = 0; a <= n - MIN_STRINGS; a++) {
    for (let b = a + MIN_STRINGS - 1; b < n; b++) {
      if (inst === 'ukulele' && (a !== 0 || b !== n - 1)) continue
      for (let p = 0; p <= 9; p++) {
        const opts = Array.from({ length: reach + 1 + (p === 0 ? 1 : 0) }, (_, i) => p + i)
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
          if (maxF - minF > reach) return
          const countMin = fretted.filter((f) => f === minF).length
          const isBarre = countMin >= 2 && opens === 0
          const fingers = fretted.length - (isBarre ? countMin - 1 : 0)
          if (fingers > 4) return
          const mutes = n - (b - a + 1)
          const span = maxF - minF
          let score =
            -(minF > 2 ? (minF - 2) * 0.9 : 0) - mutes * 0.7 - fingers * 0.8 + opens * 0.6 - span * span * 0.3 - (isBarre ? 0.5 : 0)
          if (inst === 'ukulele') score -= fretted.reduce((x, y) => x + y, 0) * 0.1
          found.push({ shape: frets.slice(), score })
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
  // The same voicing can turn up from two windows; keep its first (best) entry.
  const seen = new Set<string>()
  return found
    .sort((x, y) => y.score - x.score)
    .map((c) => c.shape)
    .filter((f) => {
      const k = f.join()
      return !seen.has(k) && !!seen.add(k)
    })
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

const ALTERNATES_FROM_SEARCH = 3
const sameShape = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i])
const lowestFret = (f: Shape) => Math.min(...f.filter((x) => x > 0), 99)

/** Search results at new positions up the neck. */
function searchAlternates(primary: Shape, ranked: Shape[]): Shape[] {
  const out: Shape[] = []
  const used = new Set([lowestFret(primary)])
  for (const f of ranked) {
    if (out.length >= ALTERNATES_FROM_SEARCH) break
    const at = lowestFret(f)
    if (used.has(at) || sameShape(f, primary)) continue
    used.add(at)
    out.push(f)
  }
  return out
}

/** Voicings with a one-fret wider reach, for dense chords (e.g. ukulele maj9) the normal search misses. */
const stretched = (inst: Instrument, root: number, q: Quality): Shape[] => rankedVoicings(inst, root, q, 4)

/**
 * Voicings by the rules alone, primary first: core qualities use the curated open shape, a barre or
 * the search; other qualities use the search. Alternates are search results further up the neck.
 * This built the voicing table's ukulele lists and core primaries, and covers any chord the table lacks.
 */
export function searchedVoicings(inst: Instrument, root: number, q: Quality): Shape[] {
  const primary = (q.core ? shapeFor(inst, root, q) : null) ?? bestVoicing(inst, root, q) ?? stretched(inst, root, q)[0]
  if (!primary) return []
  let rest = searchAlternates(primary, rankedVoicings(inst, root, q))
  if (!rest.length) rest = searchAlternates(primary, stretched(inst, root, q))
  return [primary, ...rest]
}

/** All seeded voicings for one chord, primary first, without duplicates: its voicing-table list, else the rules. */
export function seedVoicings(inst: Instrument, root: number, q: Quality): Shape[] {
  const listed = tableShapes(VOICINGS, inst, ROOTS[root] + q.suffix)
  const out: Shape[] = []
  for (const f of listed.length ? listed : searchedVoicings(inst, root, q)) if (!out.some((g) => sameShape(f, g))) out.push(f)
  return out
}

/** The seeded voicings: 12 roots × every quality for each instrument. */
export function seedAllVoicings(): Voicings {
  const out: Voicings = { guitar: {}, ukulele: {} }
  for (const inst of INSTRUMENTS)
    for (let r = 0; r < 12; r++)
      for (const q of QUALITIES) {
        const list = seedVoicings(inst, r, q)
        if (list.length) out[inst][ROOTS[r] + q.suffix] = list
      }
  return out
}

/** The primary voicing of every chord. */
export function primaries(v: Voicings): ChordLibrary {
  const out: ChordLibrary = { guitar: {}, ukulele: {} }
  for (const inst of INSTRUMENTS)
    for (const [key, list] of Object.entries(v[inst])) if (list.length) out[inst][key] = list[0]
  return out
}

let seededV: Voicings | null = null
let seeded: ChordLibrary | null = null
/** The seeded voicings, computed once. Treat the result as read-only. */
export function seededVoicings(): Voicings {
  return (seededV ??= seedAllVoicings())
}
/** The seeded primary shapes, computed once. Treat the result as read-only. */
export function seededLibrary(): ChordLibrary {
  return (seeded ??= primaries(seededVoicings()))
}

/** The seeded primary shape for a library key, or null for slash chords and unknown qualities. */
export function defaultFrets(inst: Instrument, key: string): Shape | null {
  const p = parseChord(key)
  if (!p || !p.qual || p.bass !== null) return null
  return seededLibrary()[inst][ROOTS[p.root] + QUALITY_BY_ID[p.qual].suffix]?.slice() ?? null
}
