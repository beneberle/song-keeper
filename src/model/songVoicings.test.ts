import { describe, expect, it } from 'vitest'
import { parseSong, serializeSong } from '../storage/serialize.ts'
import { migrateSong } from './migrate.ts'
import { newSong } from './songs.ts'
import { cleanSongVoicings, setSongVoicing, songLibrary, songShape } from './songVoicings.ts'
import type { ChordLibrary } from './types.ts'

const X = -1
const library: ChordLibrary = {
  guitar: { G: [3, 2, 0, 0, 0, 3], C: [X, 3, 2, 0, 1, 0] },
  ukulele: { G: [0, 2, 3, 2] },
}
const ALT_G = [3, X, 0, 0, 3, 3]

describe('song voicings', () => {
  it('uses the library primary until the song chooses another', () => {
    const song = newSong(0, 'a')
    expect(songShape(song, library, 'guitar', 'G')).toEqual(library.guitar.G)
    const voicings = setSongVoicing(song, library, 'guitar', 'G', ALT_G)
    const chosen = { ...song, voicings }
    expect(songShape(chosen, library, 'guitar', 'G')).toEqual(ALT_G)
    expect(songShape(chosen, library, 'ukulele', 'G')).toEqual(library.ukulele.G)
    expect(songLibrary(chosen, library).guitar).toEqual({ ...library.guitar, G: ALT_G })
  })

  it('clears the choice when set back to the primary or to null', () => {
    const song = { ...newSong(0, 'a'), voicings: { guitar: { G: ALT_G, C: [X, 3, 5, 5, 5, 3] }, ukulele: {} } }
    expect(setSongVoicing(song, library, 'guitar', 'G', library.guitar.G)).toEqual({ guitar: { C: [X, 3, 5, 5, 5, 3] }, ukulele: {} })
    const none = { ...song, voicings: setSongVoicing(song, library, 'guitar', 'C', null) }
    expect(setSongVoicing(none, library, 'guitar', 'G', null)).toBeUndefined()
  })

  it('keeps a shape for a chord the library has no voicing for', () => {
    const v = setSongVoicing(newSong(0, 'a'), library, 'guitar', 'Cmaj9', [X, 3, 2, 4, 3, X])
    expect(v?.guitar.Cmaj9).toEqual([X, 3, 2, 4, 3, X])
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
