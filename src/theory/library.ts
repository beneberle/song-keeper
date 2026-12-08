import { setBarres, type BarreOverrides } from './barres.ts'
import { QUALITIES, ROOTS, chordDisplay, parseChord } from './chords.ts'
import { seededVoicings, type ChordLibrary, type Voicings } from './seeder.ts'
import { INSTRUMENTS, type Instrument, type Shape } from './tuning.ts'

/**
 * Operations on the custom voicing set: the chords whose voicing list the user added or changed.
 * Each chord has a list of voicings; the first is its primary, used in songs. The seeded lists
 * are generated in code; the full set is seeded + custom, where a custom list replaces the seeded one.
 */

export const emptyVoicings = (): Voicings => ({ guitar: {}, ukulele: {} })

/** Everything `chords.json` holds: changed voicing lists and the barres chosen for fret patterns. */
export interface CustomChords {
  voicings: Voicings
  barres: BarreOverrides
}

export const emptyCustom = (): CustomChords => ({ voicings: emptyVoicings(), barres: {} })

/** Barre choices that differ from the automatic ones and fit their pattern. */
export function customBarres(barres: BarreOverrides): BarreOverrides {
  let out: BarreOverrides = {}
  for (const [key, list] of Object.entries(barres)) {
    const shape = key.split(' ').map((t) => (t === 'x' ? -1 : Number(t)))
    if (shape.every((f) => Number.isInteger(f) && f >= -1 && f <= 24)) out = setBarres(out, shape, list)
  }
  return out
}

const sameShape = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i])
const sameList = (a: readonly Shape[] | undefined, b: readonly Shape[]) =>
  !!a && a.length === b.length && a.every((s, i) => sameShape(s, b[i]))

/** Copy a list, dropping repeats (the first one stays). */
function dedupe(list: readonly Shape[]): Shape[] {
  const out: Shape[] = []
  for (const s of list) if (!out.some((t) => sameShape(s, t))) out.push(s.slice())
  return out
}

const withInst = (custom: Voicings, inst: Instrument, lists: Record<string, Shape[]>): Voicings => ({
  ...custom,
  [inst]: lists,
})

/** Every seeded key in display order: by root, then by quality as listed in QUALITIES. */
export const STANDARD_KEYS: readonly string[] = ROOTS.flatMap((r) => QUALITIES.map((q) => r + q.suffix))
const STANDARD = new Set(STANDARD_KEYS)

export const isStandardKey = (key: string): boolean => STANDARD.has(key)

/**
 * The library key for a chord name typed by the user: canonical suffix, no slash bass.
 * `Cmin` → `Cm`, `CM7` → `Cmaj7`. Null if it is not a chord name or has a slash bass.
 */
export function chordKeyFor(name: string): string | null {
  const p = parseChord(name)
  if (!p || p.bass !== null) return null
  return chordDisplay(name, 0).key
}

/** The custom lists only: entries equal to the seeded list are dropped, repeats removed. */
export function customVoicings(v: Voicings): Voicings {
  const seed = seededVoicings()
  const out = emptyVoicings()
  for (const inst of INSTRUMENTS)
    for (const [key, list] of Object.entries(v[inst] ?? {})) {
      const clean = dedupe(list)
      if (clean.length && !sameList(seed[inst][key], clean)) out[inst][key] = clean
    }
  return out
}

/** The voicings the app uses: the seeded lists with custom lists in their place. */
export function fullVoicings(custom: Voicings): Voicings {
  const seed = seededVoicings()
  const out = emptyVoicings()
  for (const inst of INSTRUMENTS) {
    for (const [key, list] of Object.entries(seed[inst])) out[inst][key] = list
    for (const [key, list] of Object.entries(custom[inst] ?? {})) if (list.length) out[inst][key] = list
  }
  return out
}

/** A chord's voicings, primary first: the custom list, else the seeded one, else none. */
export const voicingsOf = (custom: Voicings, inst: Instrument, key: string): Shape[] =>
  custom[inst][key] ?? seededVoicings()[inst][key] ?? []

/** Replace a chord's list. A list equal to the seeded one, or an empty list, is stored as no override. */
export function setVoicings(custom: Voicings, inst: Instrument, key: string, list: readonly Shape[]): Voicings {
  const rest = { ...custom[inst] }
  const clean = dedupe(list)
  if (!clean.length || sameList(seededVoicings()[inst][key], clean)) delete rest[key]
  else rest[key] = clean
  return withInst(custom, inst, rest)
}

/** Replace voicing `i`. Index 0 sets the primary; for a chord with no voicings yet this adds one. */
export function editVoicing(custom: Voicings, inst: Instrument, key: string, i: number, shape: Shape): Voicings {
  const list = voicingsOf(custom, inst, key).slice()
  if (i < 0 || i > list.length) return custom
  list[i] = shape.slice()
  // An edit that matches another voicing keeps the edited position and drops the other copy.
  return setVoicings(custom, inst, key, list.filter((s, j) => j === i || !sameShape(s, shape)))
}

/** Set the primary shape of a chord (adding the chord if it is new). */
export const setShape = (custom: Voicings, inst: Instrument, key: string, shape: Shape): Voicings =>
  editVoicing(custom, inst, key, 0, shape)

/** Add a voicing at the end of a chord's list. A shape it already has is left where it is. */
export const addVoicing = (custom: Voicings, inst: Instrument, key: string, shape: Shape): Voicings =>
  setVoicings(custom, inst, key, [...voicingsOf(custom, inst, key), shape])

/** Move voicing `i` to the front, making it the primary. */
export function makePrimary(custom: Voicings, inst: Instrument, key: string, i: number): Voicings {
  const list = voicingsOf(custom, inst, key)
  if (i <= 0 || i >= list.length) return custom
  return setVoicings(custom, inst, key, [list[i], ...list.filter((_, j) => j !== i)])
}

/** Remove voicing `i`. The last voicing of a seeded chord stays; for an added chord it removes the chord. */
export function removeVoicing(custom: Voicings, inst: Instrument, key: string, i: number): Voicings {
  const list = voicingsOf(custom, inst, key)
  if (i < 0 || i >= list.length) return custom
  if (list.length === 1 && seededVoicings()[inst][key]) return custom
  return setVoicings(custom, inst, key, list.filter((_, j) => j !== i))
}

/** Drop a chord's custom list: a changed seeded chord goes back to its seeded voicings, an added chord goes away. */
export function resetChord(custom: Voicings, inst: Instrument, key: string): Voicings {
  if (!(key in custom[inst])) return custom
  const rest = { ...custom[inst] }
  delete rest[key]
  return withInst(custom, inst, rest)
}

/** Put every seeded chord back to its seeded voicings. Chords the user added are kept. */
export function resetToSeeded(custom: Voicings, inst: Instrument): Voicings {
  const seed = seededVoicings()[inst]
  return withInst(custom, inst, Object.fromEntries(Object.entries(custom[inst]).filter(([k]) => !(k in seed))))
}

/** How many seeded chords have a changed voicing list. */
export const editedCount = (custom: Voicings, inst: Instrument): number =>
  Object.keys(custom[inst]).filter((k) => k in seededVoicings()[inst]).length

export type ShapeSource = 'seeded' | 'edited' | 'added'

export function shapeSource(custom: Voicings, inst: Instrument, key: string): ShapeSource {
  if (!(key in custom[inst])) return 'seeded'
  return key in seededVoicings()[inst] ? 'edited' : 'added'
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
