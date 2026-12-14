import { trimBars } from '../model/bars.ts'
import { migrateSong } from '../model/migrate.ts'
import { hasOwnLyrics } from '../model/repeats.ts'
import { cleanSongVoicings } from '../model/songVoicings.ts'
import { SCHEMA, type Bar, type Cols, type Section, type Song, type Voicings } from '../model/types.ts'
import { parseChord } from '../theory/chords.ts'
import { customBarres, customVoicings, emptyCustom, fullVoicings, sortKeys, type CustomChords } from '../theory/library.ts'
import type { Barre, BarreOverrides } from '../theory/barres.ts'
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

/** A repeat is written as its id, name, the id of the section it plays, and its own lyrics when it has some. */
const canonicalRepeat = (sec: Section) => ({
  id: sec.id,
  name: sec.name,
  repeatOf: sec.repeatOf ?? '',
  ...(hasOwnLyrics(sec) ? { lyrics: sec.lyrics } : {}),
})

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

/** A plain copy of a song with keys in the fixed file order. `voicings` is written only when the song has some. */
export function canonicalSong(song: Song, { trim = true }: CanonicalOptions = {}) {
  const voicings = cleanSongVoicings(song.voicings)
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
    tablature: song.tablature,
    ...(voicings ? { voicings } : {}),
    favorite: song.favorite,
    tags: song.tags.slice(),
    updated: song.updated,
    sections: song.sections.map((sec) => {
      if (sec.repeatOf) return canonicalRepeat(sec)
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

/** Only what differs from the seeded voicings and automatic barres. */
export const customChords = (c: CustomChords): CustomChords => ({
  voicings: customVoicings(c.voicings),
  barres: customBarres(c.barres),
})

/** The voicings the app uses: the seeded lists with custom lists in their place. */
export const fullLibrary = (custom: Voicings): Voicings => fullVoicings(custom)

/**
 * The document stored in `data/chords.json` and in localStorage: custom voicing lists per instrument,
 * keys by root, and barre choices per fret pattern as `[fret, fromString, toString]`, strings counted
 * from the lowest, starting at 0.
 */
function chordsDoc(c: CustomChords): { [key: string]: Json } {
  const custom = customChords(c)
  const doc: { [key: string]: Json } = { schema: CHORDS_SCHEMA }
  for (const inst of INSTRUMENTS) {
    const lists: { [key: string]: Json } = {}
    for (const key of sortKeys(Object.keys(custom.voicings[inst]))) lists[key] = custom.voicings[inst][key]
    doc[inst] = lists
  }
  const barres: { [key: string]: Json } = {}
  for (const key of Object.keys(custom.barres).sort()) barres[key] = custom.barres[key].map((b) => [b.fret, b.from, b.to])
  doc.barres = barres
  return doc
}

/** The text of `data/chords.json`. */
export const serializeChords = (c: CustomChords): string => stringify(chordsDoc(c))

/** The compact form kept in localStorage; `parseChords` reads it back. */
export const storedChords = (c: CustomChords): string => JSON.stringify(chordsDoc(c))

const isShape = (v: unknown, strings: number): v is Shape =>
  Array.isArray(v) && v.length === strings && v.every((x) => Number.isInteger(x) && x >= -1 && x <= 24)

function parseBarres(data: unknown): BarreOverrides {
  const out: BarreOverrides = {}
  if (typeof data !== 'object' || data === null) return out
  for (const [key, list] of Object.entries(data)) {
    if (!Array.isArray(list)) continue
    out[key] = list
      .filter((b): b is number[] => Array.isArray(b) && b.length === 3 && b.every((x) => Number.isInteger(x)))
      .map(([fret, from, to]): Barre => ({ fret, from, to }))
  }
  return out
}

/**
 * Read a chords file (either version), the stored copy, or the `chords` of a prototype export.
 * A single shape (version 1) becomes the primary, ahead of the remaining seeded voicings.
 * Invalid entries are dropped. Returns custom data only.
 */
export function parseChords(data: unknown): CustomChords {
  const out = emptyCustom()
  if (typeof data !== 'object' || data === null) return out
  const d = data as Record<string, unknown>
  for (const inst of INSTRUMENTS) {
    const entries = d[inst]
    if (typeof entries !== 'object' || entries === null) continue
    const n = stringCount(inst)
    for (const [key, value] of Object.entries(entries)) {
      if (!parseChord(key)) continue
      if (isShape(value, n)) out.voicings[inst][key] = [value.slice(), ...(seededVoicings()[inst][key] ?? [])]
      else if (Array.isArray(value)) {
        const list = value.filter((s): s is Shape => isShape(s, n)).map((s) => s.slice())
        if (list.length) out.voicings[inst][key] = list
      }
    }
  }
  out.barres = parseBarres(d.barres)
  return customChords(out)
}
