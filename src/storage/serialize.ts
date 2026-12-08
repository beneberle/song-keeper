import { trimBars } from '../model/bars.ts'
import { migrateSong } from '../model/migrate.ts'
import { SCHEMA, type Bar, type Cols, type Section, type Song, type Voicings } from '../model/types.ts'
import { parseChord } from '../theory/chords.ts'
import { customVoicings, emptyVoicings, fullVoicings, sortKeys } from '../theory/library.ts'
import { seededVoicings } from '../theory/seeder.ts'
import { INSTRUMENTS, stringCount, type Shape } from '../theory/tuning.ts'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

/**
 * JSON with 2-space indent and a trailing newline, where arrays of plain values
 * (bar cells, tags, fret shapes, tab columns) stay on one line so diffs stay short.
 * Keys are written in insertion order, so callers build objects in a fixed order.
 */
export function stringify(value: Json): string {
  return write(value, '') + '\n'
}

function write(v: Json, indent: string): string {
  if (Array.isArray(v)) {
    if (!v.length) return '[]'
    if (v.every((x) => x === null || typeof x !== 'object')) return '[' + v.map((x) => JSON.stringify(x)).join(', ') + ']'
    const inner = indent + '  '
    return '[\n' + v.map((x) => inner + write(x, inner)).join(',\n') + '\n' + indent + ']'
  }
  if (v !== null && typeof v === 'object') {
    const keys = Object.keys(v)
    if (!keys.length) return '{}'
    const inner = indent + '  '
    return '{\n' + keys.map((k) => `${inner}${JSON.stringify(k)}: ${write(v[k], inner)}`).join(',\n') + '\n' + indent + '}'
  }
  return JSON.stringify(v)
}

const canonicalBar = (b: Bar) => ({ div: b.div, cells: b.cells.slice() })
const canonicalCols = (c: Cols | null) => (c ? { cols: c.cols.map((col) => col.slice()) } : null)

function canonicalSection(sec: Section, bars: Bar[]) {
  return {
    id: sec.id,
    name: sec.name,
    pattern: sec.pattern,
    bars: bars.map(canonicalBar),
    lyrics: sec.lyrics,
    tab: { guitar: canonicalCols(sec.tab.guitar), ukulele: canonicalCols(sec.tab.ukulele) },
  }
}

export interface CanonicalOptions {
  /** Drop trailing empty bars (keeping at least one), as song files and exports do. */
  trim?: boolean
}

/** A plain copy of a song with keys in the fixed file order. */
export function canonicalSong(song: Song, { trim = true }: CanonicalOptions = {}) {
  return {
    schema: SCHEMA,
    id: song.id,
    title: song.title,
    artist: song.artist,
    year: song.year,
    key: song.key,
    mode: song.mode,
    time: song.time,
    capo: song.capo,
    transpose: song.transpose,
    instrument: song.instrument,
    lyricChords: song.lyricChords,
    favorite: song.favorite,
    tags: song.tags.slice(),
    updated: song.updated,
    sections: song.sections.map((sec) => {
      let bars = sec.bars
      if (trim) {
        bars = trimBars(sec.bars, song.time)
        if (!bars.length) bars = sec.bars.slice(0, 1)
      }
      return canonicalSection(sec, bars)
    }),
  }
}

/** The text of `data/songs/<slug>.json` for a song. */
export const serializeSong = (song: Song): string => stringify(canonicalSong(song))

/** Parse a song file (or any stored song JSON) and migrate it to the current schema. */
export const parseSong = (text: string): Song => migrateSong(JSON.parse(text))

/** True when two songs would write the same file, ignoring `updated`. */
export const sameContent = (a: Song, b: Song): boolean =>
  serializeSong({ ...a, updated: 0 }) === serializeSong({ ...b, updated: 0 })

/**
 * Set `updated` for a save: keep the previous time when the file content would not change,
 * otherwise use `now`. Keeps song files free of timestamp-only diffs.
 */
export function stampUpdated(prev: Song | null, next: Song, now: number): Song {
  const updated = prev && sameContent(prev, next) ? prev.updated : now
  return updated === next.updated ? next : { ...next, updated }
}

/**
 * Lowercase ASCII slug for a file name: accents stripped, anything else becomes a hyphen.
 * Falls back to `untitled`.
 */
export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  return slug || 'untitled'
}

// ---------- chords.json ----------

/**
 * Version of `chords.json`. 1 held one shape per chord; 2 holds a list of voicings per chord, primary first.
 * Song files keep their own `SCHEMA`.
 */
export const CHORDS_SCHEMA = 2

/** Only the voicing lists that differ from the seeded ones: user-added or changed chords. */
export const customChords = (v: Voicings): Voicings => customVoicings(v)

/** The voicings the app uses: the seeded lists with custom lists in their place. */
export const fullLibrary = (custom: Voicings): Voicings => fullVoicings(custom)

/** The text of `data/chords.json`: custom voicing lists only, one shape per line, keys by root. */
export function serializeChords(v: Voicings): string {
  const custom = customVoicings(v)
  const doc: { [key: string]: Json } = { schema: CHORDS_SCHEMA }
  for (const inst of INSTRUMENTS) {
    const lists: { [key: string]: Json } = {}
    for (const key of sortKeys(Object.keys(custom[inst]))) lists[key] = custom[inst][key]
    doc[inst] = lists
  }
  return stringify(doc)
}

const isShape = (v: unknown, strings: number): v is Shape =>
  Array.isArray(v) && v.length === strings && v.every((x) => Number.isInteger(x) && x >= -1 && x <= 24)

/**
 * Read a chords file (either version), the stored copy, or the `chords` of a prototype export.
 * A single shape (version 1) becomes the primary, ahead of the remaining seeded voicings.
 * Invalid entries are dropped. Returns custom lists only.
 */
export function parseChords(data: unknown): Voicings {
  const out = emptyVoicings()
  if (typeof data !== 'object' || data === null) return out
  const d = data as Record<string, unknown>
  for (const inst of INSTRUMENTS) {
    const entries = d[inst]
    if (typeof entries !== 'object' || entries === null) continue
    const n = stringCount(inst)
    for (const [key, value] of Object.entries(entries)) {
      if (!parseChord(key)) continue
      if (isShape(value, n)) out[inst][key] = [value.slice(), ...(seededVoicings()[inst][key] ?? [])]
      else if (Array.isArray(value)) {
        const list = value.filter((s): s is Shape => isShape(s, n)).map((s) => s.slice())
        if (list.length) out[inst][key] = list
      }
    }
  }
  return customVoicings(out)
}
