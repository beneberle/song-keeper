import { describe, expect, it } from 'vitest'
import {
  STANDARD_KEYS,
  chordKeyFor,
  editedCount,
  missingKeys,
  removeShape,
  resetToSeeded,
  setShape,
  shapeSource,
} from './library.ts'
import { seededLibrary, type ChordLibrary } from './seeder.ts'

const empty = (): ChordLibrary => ({ guitar: {}, ukulele: {} })
const full = (custom: ChordLibrary): ChordLibrary => ({
  guitar: { ...seededLibrary().guitar, ...custom.guitar },
  ukulele: { ...seededLibrary().ukulele, ...custom.ukulele },
})

describe('STANDARD_KEYS', () => {
  it('lists 48 keys by root then quality', () => {
    expect(STANDARD_KEYS).toHaveLength(48)
    expect(STANDARD_KEYS.slice(0, 5)).toEqual(['C', 'Cm', 'C7', 'Cdim', 'C#'])
  })
})

describe('chordKeyFor', () => {
  it.each([
    ['Cmin', 'Cm'],
    ['Am7', 'Am7'],
    [' Db ', 'C#'],
    ['D/F#', null],
    ['H7', null],
    ['', null],
  ])('%j → %j', (name, key) => {
    expect(chordKeyFor(name)).toBe(key)
  })
})

describe('custom shapes', () => {
  it('stores edits, drops edits equal to the seeded shape, and tells sources apart', () => {
    let c = setShape(empty(), 'guitar', 'C', [-1, 3, 5, 5, 5, 3])
    c = setShape(c, 'guitar', 'Am7', [-1, 0, 2, 0, 1, 0])
    expect(shapeSource(c, 'guitar', 'C')).toBe('edited')
    expect(shapeSource(c, 'guitar', 'Am7')).toBe('added')
    expect(shapeSource(c, 'guitar', 'D')).toBe('seeded')
    expect(editedCount(c, 'guitar')).toBe(1)
    c = setShape(c, 'guitar', 'C', seededLibrary().guitar.C)
    expect(c.guitar).toEqual({ Am7: [-1, 0, 2, 0, 1, 0] })
  })

  it('removes a custom shape', () => {
    const c = setShape(empty(), 'ukulele', 'Am7', [0, 0, 0, 0])
    expect(removeShape(c, 'ukulele', 'Am7').ukulele).toEqual({})
    expect(removeShape(c, 'ukulele', 'G')).toBe(c)
  })

  it('resets seeded chords for one instrument and keeps added ones', () => {
    let c = setShape(empty(), 'guitar', 'C', [-1, 3, 5, 5, 5, 3])
    c = setShape(c, 'guitar', 'Am7', [-1, 0, 2, 0, 1, 0])
    c = setShape(c, 'ukulele', 'C', [5, 4, 3, 3])
    const r = resetToSeeded(c, 'guitar')
    expect(r.guitar).toEqual({ Am7: [-1, 0, 2, 0, 1, 0] })
    expect(r.ukulele).toEqual({ C: [5, 4, 3, 3] })
  })
})

describe('missingKeys', () => {
  it('lists chords without a shape, by library key, once each', () => {
    const lib = full(setShape(empty(), 'guitar', 'Am7', [-1, 0, 2, 0, 1, 0]))
    expect(missingKeys(['G', 'Am7', 'Gsus4', 'D/F#', 'Cmaj7', 'Gsus4', 'N.C.'], lib, 'guitar')).toEqual(['Cmaj7', 'Gsus4'])
    expect(missingKeys(['Am7'], lib, 'ukulele')).toEqual(['Am7'])
  })
})
