import { sortKeys } from '../theory/library.ts'
import { INSTRUMENTS, stringCount, type Instrument, type Shape } from '../theory/tuning.ts'
import type { ChordLibrary, Song, SongVoicings } from './types.ts'

/**
 * A song's own voicing choices: per instrument, a shape for a chord-library key as shown
 * (after transpose and capo). Chords without a choice use the library's primary voicing.
 */

const sameShape = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i])

const isShape = (v: unknown, strings: number): v is Shape =>
  Array.isArray(v) && v.length === strings && v.every((x) => Number.isInteger(x) && x >= -1 && x <= 24)

/** True when the song has no voicing choices for any instrument. */
export const noSongVoicings = (v: SongVoicings | undefined): boolean =>
  !v || INSTRUMENTS.every((inst) => !Object.keys(v[inst] ?? {}).length)

/** Valid choices only, keys sorted by root, or undefined when there are none. */
export function cleanSongVoicings(raw: unknown): SongVoicings | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as Record<string, unknown>
  const out: SongVoicings = { guitar: {}, ukulele: {} }
  for (const inst of INSTRUMENTS) {
    const entries = r[inst]
    if (typeof entries !== 'object' || entries === null) continue
    const valid = Object.entries(entries).filter((e): e is [string, Shape] => !!e[0] && isShape(e[1], stringCount(inst)))
    const byKey = new Map(valid)
    for (const key of sortKeys([...byKey.keys()])) out[inst][key] = byKey.get(key)!.slice()
  }
  return noSongVoicings(out) ? undefined : out
}

/** The shape the song uses for a chord: its own choice, else the library's primary voicing. */
export const songShape = (song: Song, library: ChordLibrary, inst: Instrument, key: string): Shape | null =>
  song.voicings?.[inst][key] ?? library[inst][key] ?? null

/** True when the song has its own choice for this chord. */
export const hasSongVoicing = (song: Song, inst: Instrument, key: string): boolean => !!song.voicings?.[inst][key]

/** The library with the song's choices in place of the primaries, for diagrams and generated tab. */
export function songLibrary(song: Song, library: ChordLibrary): ChordLibrary {
  if (noSongVoicings(song.voicings)) return library
  return {
    guitar: { ...library.guitar, ...song.voicings!.guitar },
    ukulele: { ...library.ukulele, ...song.voicings!.ukulele },
  }
}

/**
 * The song's voicings with the choice for one chord set, or cleared when `shape` is null
 * or equals the library's primary (so the song follows later changes to the primary).
 */
export function setSongVoicing(
  song: Song,
  library: ChordLibrary,
  inst: Instrument,
  key: string,
  shape: Shape | null,
): SongVoicings | undefined {
  const next: SongVoicings = { guitar: { ...song.voicings?.guitar }, ukulele: { ...song.voicings?.ukulele } }
  const primary = library[inst][key]
  if (!shape || (primary && sameShape(primary, shape))) delete next[inst][key]
  else next[inst][key] = shape.slice()
  return cleanSongVoicings(next)
}
