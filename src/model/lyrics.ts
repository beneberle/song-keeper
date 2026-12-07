import { chordDisplay } from '../theory/chords.ts'
import { sectionChords } from './bars.ts'
import type { Song } from './types.ts'

const CHORD_MARK = /\[[^\]]*\]/g

/** A chord name (possibly '') and the text sung from it until the next chord. */
export interface LyricSegment {
  chord: string
  text: string
}

export type LyricLine =
  | { kind: 'blank' }
  | { kind: 'plain'; text: string }
  | { kind: 'chords'; segments: LyricSegment[] }

/** Chord names in `[...]` markers, in order, as written. */
export const lyricChordNames = (lyrics: string): string[] => (lyrics.match(CHORD_MARK) ?? []).map((m) => m.slice(1, -1))

/**
 * Split ChordPro-style lyrics into lines of segments, transposing chords by `steps`.
 * With `showChords` false the markers are removed and lines come back plain.
 */
export function parseLyrics(lyrics: string, steps: number, showChords = true): LyricLine[] {
  return String(lyrics ?? '')
    .split('\n')
    .map((raw): LyricLine => {
      const line = showChords ? raw : raw.replace(CHORD_MARK, '')
      if (!line.trim()) return { kind: 'blank' }
      if (!/\[[^\]]*\]/.test(line)) return { kind: 'plain', text: line }
      const segments: LyricSegment[] = []
      let cur: LyricSegment = { chord: '', text: '' }
      for (const tok of line.split(/(\[[^\]]*\])/)) {
        if (tok.length > 1 && tok.startsWith('[') && tok.endsWith(']')) {
          if (cur.chord || cur.text) segments.push(cur)
          cur = { chord: chordDisplay(tok.slice(1, -1), steps).name, text: '' }
        } else cur.text += tok
      }
      if (cur.chord || cur.text) segments.push(cur)
      return { kind: 'chords', segments }
    })
}

/**
 * Every chord a song uses, for the Chords strip: from bars and lyrics, section by section,
 * transposed by `steps`, unique by display name, in first-use order.
 */
export function songChords(song: Song, steps: number): { name: string; key: string | null }[] {
  const seen = new Set<string>()
  const out: { name: string; key: string | null }[] = []
  for (const sec of song.sections)
    for (const c of [...sectionChords(sec, song.time), ...lyricChordNames(sec.lyrics)]) {
      const d = chordDisplay(c, steps)
      if (seen.has(d.name)) continue
      seen.add(d.name)
      out.push(d)
    }
  return out
}
