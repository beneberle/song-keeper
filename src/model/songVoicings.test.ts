import { describe, expect, it } from 'vitest'
import { parseSong, serializeSong } from '../storage/serialize.ts'
import { migrateSong } from './migrate.ts'
import { newSong } from './songs.ts'
import { bassOf } from '../theory/tuning.ts'
import { cleanSongVoicings, defaultShape, hasSongVoicing, setSongVoicing, songShape } from './songVoicings.ts'
import type { Voicings } from './types.ts'

const X = -1
/** Library voicings, primary first. `library.guitar.G[0]` is the G primary. */
const library: Voicings = {
  guitar: { G: [[3, 2, 0, 0, 0, 3]], C: [[X, 3, 2, 0, 1, 0]] },
  ukulele: { G: [[0, 2, 3, 2]] },
}
const ALT_G = [3, X, 0, 0, 3, 3]

describe('song voicings', () => {
  it('uses the library primary until the song chooses another', () => {
    const song = newSong(0, 'a')
    expect(songShape(song, library, 'guitar', 'G')).toEqual(library.guitar.G[0])
    const voicings = setSongVoicing(song, library, 'guitar', 'G', 'G', ALT_G)
    const chosen = { ...song, voicings }
    expect(songShape(chosen, library, 'guitar', 'G')).toEqual(ALT_G)
    expect(songShape(chosen, library, 'ukulele', 'G')).toEqual(library.ukulele.G[0])
  })

  it('clears the choice when set back to the primary or to null', () => {
    const song = { ...newSong(0, 'a'), voicings: { guitar: { G: ALT_G, C: [X, 3, 5, 5, 5, 3] }, ukulele: {} } }
    expect(setSongVoicing(song, library, 'guitar', 'G', 'G', library.guitar.G[0])).toEqual({ guitar: { C: [X, 3, 5, 5, 5, 3] }, ukulele: {} })
    const none = { ...song, voicings: setSongVoicing(song, library, 'guitar', 'C', 'C', null) }
    expect(setSongVoicing(none, library, 'guitar', 'G', 'G', null)).toBeUndefined()
  })

  it('keeps a shape for a chord the library has no voicing for', () => {
    const v = setSongVoicing(newSong(0, 'a'), library, 'guitar', 'Cmaj9', 'Cmaj9', [X, 3, 2, 4, 3, X])
    expect(v?.guitar.Cmaj9).toEqual([X, 3, 2, 4, 3, X])
  })

  it('keeps a slash chord choice apart from its plain chord', () => {
    const F = [1, 3, 3, 2, 1, 1]
    const F_C = [8, 8, 10, 10, 10, 8]
    const lib: Voicings = { guitar: { F: [F] }, ukulele: {} }
    const song = newSong(0, 'a')
    const slash = { ...song, voicings: setSongVoicing(song, lib, 'guitar', 'F', 'F/C', F_C) }
    expect(slash.voicings).toEqual({ guitar: { 'F/C': F_C }, ukulele: {} })
    expect(songShape(slash, lib, 'guitar', 'F', 'F/C')).toEqual(F_C)
    expect(songShape(slash, lib, 'guitar', 'F', 'F')).toEqual(F)
    expect(hasSongVoicing(slash, 'guitar', 'F')).toBe(false)
    // A choice for the plain chord does not carry over to the slash chord either: it keeps its default.
    const plain = { ...song, voicings: setSongVoicing(song, lib, 'guitar', 'F', 'F', F_C) }
    expect(songShape(plain, lib, 'guitar', 'F', 'F/C')).toEqual([X, 3, 3, 2, 1, 1])
    expect(cleanSongVoicings(slash.voicings)).toEqual(slash.voicings)
  })

  it('defaults a slash chord to the first library voicing with that bass, else the primary', () => {
    const F = [1, 3, 3, 2, 1, 1]
    const F_A = [5, X, 3, 5, 6, X] // lowest note A on the low E string
    const F_C = [X, 3, 3, 2, 1, 1]
    const F_C2 = [8, 8, 10, 10, 10, 8] // lowest note C too, later in the list
    const lib: Voicings = { guitar: { F: [F, F_A, F_C, F_C2] }, ukulele: { C: [[0, 0, 0, 3], [5, 4, 3, 3]] } }
    expect(defaultShape(lib, 'guitar', 'F', 'F/C')).toEqual(F_C)
    expect(defaultShape(lib, 'guitar', 'F', 'F/A')).toEqual(F_A)
    // No voicing has G lowest, so the first one that takes a G bass note below it is adapted.
    expect(defaultShape(lib, 'guitar', 'F', 'F/G')).toEqual([3, 3, 3, 2, 1, 1])
    expect(defaultShape({ guitar: { F: [F] }, ukulele: {} }, 'guitar', 'F', 'F/A')).toEqual(F)
    expect(defaultShape(lib, 'guitar', 'F', 'F')).toEqual(F)
    expect(defaultShape(lib, 'guitar', 'Bb', 'Bb/D')).toBeNull()
    // The song shape follows the default, and choosing the default stores nothing.
    const song = newSong(0, 'a')
    expect(songShape(song, lib, 'guitar', 'F', 'F/C')).toEqual(F_C)
    expect(setSongVoicing(song, lib, 'guitar', 'F', 'F/C', F_C)).toBeUndefined()
    expect(setSongVoicing(song, lib, 'guitar', 'F', 'F/C', F)).toEqual({ guitar: { 'F/C': F }, ukulele: {} })
    // Ukulele is re-entrant: 5 4 3 3 has E lowest (C string, fret 4), and the open G string of 0 0 0 3
    // is high, so C/G finds no match and keeps the primary.
    expect(defaultShape(lib, 'ukulele', 'C', 'C/E')).toEqual([5, 4, 3, 3])
    expect(defaultShape(lib, 'ukulele', 'C', 'C/G')).toEqual([0, 0, 0, 3])
  })

  it('finds the lowest note a shape sounds', () => {
    expect(bassOf('guitar', [X, 3, 2, 0, 1, 0])).toBe(0) // C
    expect(bassOf('guitar', [3, 2, 0, 0, 0, 3])).toBe(7) // G
    expect(bassOf('ukulele', [0, 0, 0, 3])).toBe(0) // C, since the G string is high
    expect(bassOf('ukulele', [2, 4, 3, 2])).toBe(4) // E on the C string, under the G string's A
    expect(bassOf('guitar', [X, X, X, X, X, X])).toBeNull()
  })

  it('drops shapes with the wrong string count or bad frets', () => {
    expect(cleanSongVoicings({ guitar: { G: [0, 2, 3, 2], C: [X, 3, 2, 0, 1, 99] }, ukulele: 'no' })).toBeUndefined()
  })

  it('writes voicings only when a song has some, keys by root, and reads them back', () => {
    const plain = newSong(0, 'a')
    expect(serializeSong(plain)).not.toContain('voicings')
    expect(migrateSong(JSON.parse(serializeSong(plain)))).not.toHaveProperty('voicings')
    const song = { ...plain, voicings: { guitar: { G: ALT_G, C: [X, 3, 5, 5, 5, 3] }, ukulele: {} } }
    const text = serializeSong(song)
    expect(text).toContain('"voicings": {\n    "guitar": {\n      "C": [-1, 3, 5, 5, 5, 3],\n      "G": [3, -1, 0, 0, 3, 3]\n    },\n    "ukulele": {}\n  },')
    expect(parseSong(text).voicings).toEqual({ guitar: { C: [X, 3, 5, 5, 5, 3], G: ALT_G }, ukulele: {} })
  })
})
