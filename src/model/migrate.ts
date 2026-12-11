import { PITCH_CLASS } from '../theory/chords.ts'
import { barsFrom, fitBar, isTimeSig, newBar, slotsOf } from './bars.ts'
import { normalizeRepeats } from './repeats.ts'
import { cleanSongVoicings } from './songVoicings.ts'
import { PATTERNS, SCHEMA, type Bar, type Cols, type Division, type Pattern, type Section, type Song, type TimeSig } from './types.ts'

type Raw = Record<string, unknown>

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const int = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : fallback

const DIVISIONS: readonly Division[] = ['whole', 'half', 'quarter', 'eighth']

function migrateBar(raw: unknown, time: TimeSig): Bar {
  const b = isObj(raw) ? raw : {}
  const cells = Array.isArray(b.cells) ? b.cells.map((c) => str(c)) : []
  // Prototype bars had `split: true` for eighth notes, otherwise one whole-bar chord.
  const div: Division = DIVISIONS.includes(b.div as Division) ? (b.div as Division) : b.split ? 'eighth' : 'whole'
  return fitBar({ div, cells }, time)
}

function migrateCols(raw: unknown): Cols | null {
  if (!isObj(raw) || !Array.isArray(raw.cols)) return null
  return { cols: raw.cols.map((c) => (Array.isArray(c) ? c.map((v) => str(v)) : [])) }
}

function migrateSection(raw: unknown, time: TimeSig, index: number): Section {
  const s = isObj(raw) ? raw : {}
  const n = slotsOf(time)
  let bars: Bar[]
  if (Array.isArray(s.bars)) bars = s.bars.map((b) => migrateBar(b, time))
  else if (Array.isArray(s.progression)) bars = barsFrom(s.progression.map((c) => str(c)), n)
  else bars = []
  if (!bars.length) bars = [newBar(n)]
  const tab = isObj(s.tab) ? s.tab : {}
  const sec: Section = {
    id: str(s.id) || `s${index + 1}`,
    name: str(s.name, 'Verse'),
    bars,
    lyrics: str(s.lyrics),
    pattern: PATTERNS.includes(s.pattern as Pattern) ? (s.pattern as Pattern) : 'arpeggio',
    tab: { guitar: migrateCols(tab.guitar), ukulele: migrateCols(tab.ukulele) },
  }
  const repeatOf = str(s.repeatOf)
  if (repeatOf) sec.repeatOf = repeatOf
  return sec
}

/**
 * Bring any stored song (prototype export or older schema) to the current schema.
 * Pure: returns a new object and never mutates the input.
 * Throws if the input is not an object with an id.
 */
export function migrateSong(raw: unknown): Song {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id) throw new Error('Not a song: missing id')
  const time: TimeSig = isTimeSig(raw.time) ? raw.time : '4/4'
  const sections = normalizeRepeats(
    Array.isArray(raw.sections) ? raw.sections.map((s, i) => migrateSection(s, time, i)) : [],
    time,
  )
  const key = str(raw.key)
  const voicings = cleanSongVoicings(raw.voicings)
  const song: Song = {
    schema: SCHEMA,
    id: raw.id,
    title: str(raw.title, 'Untitled song'),
    artist: str(raw.artist),
    // Digits only, at most 4. A partial year typed in the prototype is kept rather than lost.
    year: str(raw.year).replace(/\D/g, '').slice(0, 4),
    time,
    key: Object.hasOwn(PITCH_CLASS, key) ? key : 'C',
    mode: raw.mode === 'minor' ? 'minor' : 'major',
    capo: int(raw.capo, 0, 12, 0),
    transpose: int(raw.transpose, -11, 11, 0),
    instrument: raw.instrument === 'ukulele' ? 'ukulele' : 'guitar',
    lyricChords: raw.lyricChords !== false,
    tablature: raw.tablature !== false,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    favorite: raw.favorite === true,
    sections: sections.length ? sections : [migrateSection({ id: 's1', name: 'Verse' }, time, 0)],
    updated: int(raw.updated, 0, Number.MAX_SAFE_INTEGER, 0),
  }
  if (voicings) song.voicings = voicings
  return song
}

/** Change a song's time signature: pad cells (never truncate) and fall back to eighth for divisions the new time lacks. */
export function changeTime(song: Song, time: TimeSig): Song {
  return {
    ...song,
    time,
    sections: song.sections.map((sec) => ({ ...sec, bars: sec.bars.map((b) => fitBar(b, time)) })),
  }
}
