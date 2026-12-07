import { describe, expect, it } from 'vitest'
import { lyricChordNames, parseLyrics, songChords } from './lyrics.ts'
import { migrateSong } from './migrate.ts'

describe('parseLyrics', () => {
  it('splits lines into chord segments', () => {
    expect(parseLyrics('[G]Morning light [Em]comes', 0)).toEqual([
      {
        kind: 'chords',
        segments: [
          { chord: 'G', text: 'Morning light ' },
          { chord: 'Em', text: 'comes' },
        ],
      },
    ])
  })

  it('keeps text before the first chord and chords with no text', () => {
    expect(parseLyrics('I [C]feel [D] [G]', 0)).toEqual([
      {
        kind: 'chords',
        segments: [
          { chord: '', text: 'I ' },
          { chord: 'C', text: 'feel ' },
          { chord: 'D', text: ' ' },
          { chord: 'G', text: '' },
        ],
      },
    ])
  })

  it('transposes chords', () => {
    const [line] = parseLyrics('[G]la [D/F#]la', 2)
    expect(line.kind === 'chords' && line.segments.map((s) => s.chord)).toEqual(['A', 'E/Ab'])
  })

  it('marks blank and plain lines', () => {
    expect(parseLyrics('one\n  \ntwo', 0)).toEqual([
      { kind: 'plain', text: 'one' },
      { kind: 'blank' },
      { kind: 'plain', text: 'two' },
    ])
  })

  it('hides chord markers when chords are off', () => {
    expect(parseLyrics('[G]Hello [C]there\n[D]', 0, false)).toEqual([{ kind: 'plain', text: 'Hello there' }, { kind: 'blank' }])
  })
})

describe('songChords', () => {
  const song = migrateSong({
    id: 'a',
    sections: [
      { id: 'v', bars: [{ div: 'whole', cells: ['G'] }, { div: 'whole', cells: ['Em'] }], lyrics: '[G]a [Bm]b' },
      { id: 'c', bars: [{ div: 'whole', cells: ['C'] }], lyrics: '[Gmaj]c [A7sus4]d' },
    ],
  })

  it('lists bar and lyric chords once each, in first-use order, canonical names', () => {
    expect(songChords(song, 0).map((c) => c.name)).toEqual(['G', 'Em', 'Bm', 'C', 'A7sus4'])
  })

  it('transposes, giving library keys', () => {
    expect(songChords(song, -2)).toContainEqual({ name: 'F', key: 'F' })
  })

  it('reads chord names from lyrics', () => {
    expect(lyricChordNames('[G]a [] [D/F#]b')).toEqual(['G', '', 'D/F#'])
  })
})
