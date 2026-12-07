import { trimBars } from '../model/bars.ts'
import { migrateSong } from '../model/migrate.ts'
import { SCHEMA, type Bar, type ChordLibrary, type Cols, type Section, type Song } from '../model/types.ts'
import { parseChord } from '../theory/chords.ts'
import { seededLibrary } from '../theory/seeder.ts'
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

const emptyLibrary = (): ChordLibrary => ({ guitar: {}, ukulele: {} })

const sameShape = (a: readonly number[] | undefined, b: readonly number[]) =>
  !!a && a.length === b.length && a.every((x, i) => x === b[i])

/** Only the shapes that differ from the seeded library: user-added or edited chords. */
export function customChords(lib: ChordLibrary): ChordLibrary {
  const seed = seededLibrary()
  const out = emptyLibrary()
  for (const inst of INSTRUMENTS)
    for (const [key, shape] of Object.entries(lib[inst] ?? {}))
      if (!sameShape(seed[inst][key], shape)) out[inst][key] = shape.slice()
  return out
}

/** The library the app uses: the seeded shapes with custom shapes on top. */
export function fullLibrary(custom: ChordLibrary): ChordLibrary {
  const seed = seededLibrary()
  const out = emptyLibrary()
  for (const inst of INSTRUMENTS) {
    for (const [key, shape] of Object.entries(seed[inst])) out[inst][key] = shape.slice()
    for (const [key, shape] of Object.entries(custom[inst] ?? {})) out[inst][key] = shape.slice()
  }
  return out
}

/** Chord keys sorted by root (C first), then by name, so the file order never depends on edit order. */
function sortChordKeys(keys: string[]): string[] {
  const rank = (k: string) => parseChord(k)?.root ?? 12
  return keys.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
}

/** The text of `data/chords.json`: custom shapes only. */
export function serializeChords(lib: ChordLibrary): string {
  const custom = customChords(lib)
  const doc: { [key: string]: Json } = { schema: SCHEMA }
  for (const inst of INSTRUMENTS) {
    const shapes: { [key: string]: Json } = {}
    for (const key of sortChordKeys(Object.keys(custom[inst]))) shapes[key] = custom[inst][key]
    doc[inst] = shapes
  }
  return stringify(doc)
}

const isShape = (v: unknown, strings: number): v is Shape =>
  Array.isArray(v) && v.length === strings && v.every((x) => Number.isInteger(x) && x >= -1 && x <= 24)

/** Read a chords file, or the `chords` of a prototype export. Invalid entries are dropped. Returns custom shapes only. */
export function parseChords(data: unknown): ChordLibrary {
  const out = emptyLibrary()
  if (typeof data !== 'object' || data === null) return out
  const d = data as Record<string, unknown>
  for (const inst of INSTRUMENTS) {
    const shapes = d[inst]
    if (typeof shapes !== 'object' || shapes === null) continue
    for (const [key, shape] of Object.entries(shapes))
      if (isShape(shape, stringCount(inst)) && parseChord(key)) out[inst][key] = shape.slice()
  }
  return customChords(out)
}
