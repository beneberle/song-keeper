import { QUALITIES, ROOTS, chordDisplay, parseChord } from './chords.ts'
import { seededLibrary, type ChordLibrary } from './seeder.ts'
import type { Instrument, Shape } from './tuning.ts'

/**
 * Operations on the custom chord set: the shapes a user added or edited.
 * The seeded library is generated in code; the full library is seeded + custom.
 */

const sameShape = (a: readonly number[] | undefined, b: readonly number[]) =>
  !!a && a.length === b.length && a.every((x, i) => x === b[i])

const withInst = (custom: ChordLibrary, inst: Instrument, shapes: Record<string, Shape>): ChordLibrary => ({
  ...custom,
  [inst]: shapes,
})

/** The 48 seeded keys in display order: by root, then maj, m, 7, dim. */
export const STANDARD_KEYS: readonly string[] = ROOTS.flatMap((r) => QUALITIES.map((q) => r + q.suffix))
const STANDARD = new Set(STANDARD_KEYS)

export const isStandardKey = (key: string): boolean => STANDARD.has(key)

/**
 * The library key for a chord name typed by the user: canonical suffix, no slash bass.
 * `Cmin` → `Cm`, `Am7` → `Am7`. Null if it is not a chord name or has a slash bass.
 */
export function chordKeyFor(name: string): string | null {
  const p = parseChord(name)
  if (!p || p.bass !== null) return null
  return chordDisplay(name, 0).key
}

/** Set a shape. A shape equal to the seeded one is stored as no override. */
export function setShape(custom: ChordLibrary, inst: Instrument, key: string, shape: Shape): ChordLibrary {
  const rest = { ...custom[inst] }
  if (sameShape(seededLibrary()[inst][key], shape)) delete rest[key]
  else rest[key] = shape.slice()
  return withInst(custom, inst, rest)
}

/** Remove a custom shape: an edited seeded chord goes back to its seeded shape, an added chord goes away. */
export function removeShape(custom: ChordLibrary, inst: Instrument, key: string): ChordLibrary {
  if (!(key in custom[inst])) return custom
  const rest = { ...custom[inst] }
  delete rest[key]
  return withInst(custom, inst, rest)
}

/** Put every seeded chord back to its seeded shape. Chords the user added are kept. */
export function resetToSeeded(custom: ChordLibrary, inst: Instrument): ChordLibrary {
  const seed = seededLibrary()[inst]
  return withInst(
    custom,
    inst,
    Object.fromEntries(Object.entries(custom[inst]).filter(([k]) => !(k in seed))),
  )
}

/** How many seeded chords have an edited shape. */
export const editedCount = (custom: ChordLibrary, inst: Instrument): number =>
  Object.keys(custom[inst]).filter((k) => k in seededLibrary()[inst]).length

export type ShapeSource = 'seeded' | 'edited' | 'added'

export function shapeSource(custom: ChordLibrary, inst: Instrument, key: string): ShapeSource {
  if (!(key in custom[inst])) return 'seeded'
  return key in seededLibrary()[inst] ? 'edited' : 'added'
}

/** Chord-library keys used by the given chord names that have no shape, sorted by root then name. */
export function missingKeys(names: Iterable<string>, library: ChordLibrary, inst: Instrument): string[] {
  const out = new Set<string>()
  for (const n of names) {
    const key = chordDisplay(n, 0).key
    if (key && !library[inst][key]) out.add(key)
  }
  return sortKeys([...out])
}

/** Sort chord keys by root (C first), then by name. */
export function sortKeys(keys: string[]): string[] {
  const rank = (k: string) => parseChord(k)?.root ?? 12
  return keys.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
}
