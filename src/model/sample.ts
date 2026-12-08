import { barsFrom } from './bars.ts'
import { SCHEMA, type Song } from './types.ts'

/** The original sample song added on first run, as in the prototype. */
export function sampleSong(now: number = Date.now()): Song {
  return {
    schema: SCHEMA,
    id: 'sample-morning-light',
    title: 'Morning Light',
    artist: 'Sample song (original)',
    year: '2026',
    time: '4/4',
    key: 'G',
    mode: 'major',
    capo: 0,
    transpose: 0,
    instrument: 'guitar',
    lyricChords: true,
    tablature: true,
    tags: ['sample', 'easy'],
    favorite: true,
    updated: now,
    sections: [
      {
        id: 'verse',
        name: 'Verse',
        bars: barsFrom(['G', 'Em', 'C', 'D'], 8),
        pattern: 'arpeggio',
        tab: { guitar: null, ukulele: null },
        lyrics: "[G]Morning light comes [Em]through the window\n[C]Coffee's on and [D]the day is slow",
      },
      {
        id: 'chorus',
        name: 'Chorus',
        bars: [...barsFrom(['C', 'G', 'D'], 8), { div: 'half', cells: ['D', '', '', '', 'G', '', '', ''] }],
        pattern: 'strum',
        tab: { guitar: null, ukulele: null },
        lyrics: '[C]Strum it easy, [G]play it slow\n[D]Every chord is [G]good to know',
      },
    ],
  }
}
