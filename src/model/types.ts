import type { Mode } from '../theory/keys.ts'
import type { Instrument } from '../theory/tuning.ts'

export type { Instrument } from '../theory/tuning.ts'
export type { Mode } from '../theory/keys.ts'
export type { ChordLibrary, Voicings } from '../theory/seeder.ts'
export type { CustomChords } from '../theory/library.ts'
export type { Barre, BarreOverrides } from '../theory/barres.ts'

export type TimeSig = '4/4' | '3/4' | '2/4' | '6/8'
export type Division = 'whole' | 'half' | 'quarter' | 'eighth'
/**
 * Auto tab pattern. 'boom-chuck': bass note on beat one, chord on the high strings on the other beats.
 * 'kurt-vile-picker': fingerpicked, thumb on the bass on beats one and three, fingers on the top strings.
 */
export type Pattern = 'arpeggio' | 'strum' | 'boom-chuck' | 'kurt-vile-picker'
export const PATTERNS: readonly Pattern[] = ['arpeggio', 'strum', 'boom-chuck', 'kurt-vile-picker']

/** One chosen shape per chord-library key, per instrument. */
export type SongVoicings = Record<Instrument, Record<string, number[]>>

export const SCHEMA = 1

export interface Song {
  schema: typeof SCHEMA
  id: string
  title: string
  artist: string
  /** 4 digits or ''. */
  year: string
  time: TimeSig
  /** Authored key root, e.g. 'C', 'C#', 'Eb'. */
  key: string
  mode: Mode
  /** 0..12 */
  capo: number
  /** -11..11 semitones. A view setting saved with the song. */
  transpose: number
  /** Last viewed instrument. */
  instrument: Instrument
  /** Show chord names above lyrics in the song view. */
  lyricChords: boolean
  /** Show tablature: the tab fields in the editor and the Tablature part of the song view. */
  tablature: boolean
  /**
   * This song's voicing choices per instrument, keyed by chord name as shown (after transpose and capo),
   * slash chords by their full name (`F/C`). Chords left out use the library's primary voicing for the
   * name without the bass. Absent when there are none.
   */
  voicings?: SongVoicings
  tags: string[]
  favorite: boolean
  sections: Section[]
  /** ms epoch, changed only when content changes. */
  updated: number
}

export interface Section {
  id: string
  name: string
  /**
   * Id of another section of the same song whose bars, pattern and tab this one plays, and its
   * lyrics too unless this one has lyrics of its own. A repeat's own bars, pattern and tab are
   * empty placeholders. See model/repeats.ts.
   */
  repeatOf?: string
  bars: Bar[]
  /** ChordPro-style: "[G]word [Em]word". For a repeat, its own lyrics, or '' to sing the original's. */
  lyrics: string
  pattern: Pattern
  /** Hand-edited tab per instrument; null means generate it. */
  tab: { guitar: Cols | null; ukulele: Cols | null }
}

/** One cell per eighth-note slot. Chord names as written (concert key). cells.length >= slotsOf(time). */
export interface Bar {
  div: Division
  cells: string[]
}

/** Hand-edited tab: cols[step][stringTopToBottom] = '' | fret | 'x'. */
export interface Cols {
  cols: string[][]
}
