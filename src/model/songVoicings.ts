import { parseChord } from '../theory/chords.ts'
import { sortKeys } from '../theory/library.ts'
import { adaptToBass } from '../theory/slash.ts'
import { INSTRUMENTS, bassOf, stringCount, type Instrument, type Shape } from '../theory/tuning.ts'
import type { Song, SongVoicings, Voicings } from './types.ts'

/**
 * A song's own voicing choices: per instrument, a shape for a chord name as shown (after transpose
 * and capo). A slash chord has its own entry (`F/C`), separate from its plain chord (`F`).
 * Chords without a choice use their default: the library's primary for the name without the bass,
 * or for a slash chord the first library voicing with that bass note.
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

/**
 * The voicing a chord uses when the song has no choice for it. For a slash chord: the first of its
 * plain chord's library voicings whose lowest note is the bass; else the first that can be adapted to
 * that bass (guitar: a bass note added below, or low strings muted); else the primary.
 * A plain chord uses the primary.
 */
export function defaultShape(voicings: Voicings, inst: Instrument, key: string, name: string = key): Shape | null {
  const list = voicings[inst][key] ?? []
  const bass = parseChord(name)?.bass ?? null
  if (bass !== null) {
    const match = list.find((f) => bassOf(inst, f) === bass)
    if (match) return match
    for (const f of list) {
      const adapted = adaptToBass(inst, f, bass)
      if (adapted) return adapted
    }
  }
  return list[0] ?? null
}

/**
 * The shape the song uses for a chord: its own choice for that name, else the default for the name.
 * A slash chord does not take the song's choice for its plain chord.
 */
export const songShape = (song: Song, voicings: Voicings, inst: Instrument, key: string, name: string = key): Shape | null =>
  song.voicings?.[inst][name] ?? defaultShape(voicings, inst, key, name)

/** True when the song has its own choice for this chord name. */
export const hasSongVoicing = (song: Song, inst: Instrument, name: string): boolean => !!song.voicings?.[inst][name]

/**
 * The song's voicings with the choice for one chord name set, or cleared when `shape` is null or
 * equals the chord's default (so the song follows later changes to the library).
 */
export function setSongVoicing(
  song: Song,
  voicings: Voicings,
  inst: Instrument,
  key: string,
  name: string,
  shape: Shape | null,
): SongVoicings | undefined {
  const next: SongVoicings = { guitar: { ...song.voicings?.guitar }, ukulele: { ...song.voicings?.ukulele } }
  const fallback = defaultShape(voicings, inst, key, name)
  if (!shape || (fallback && sameShape(fallback, shape))) delete next[inst][name]
  else next[inst][name] = shape.slice()
  return cleanSongVoicings(next)
}
