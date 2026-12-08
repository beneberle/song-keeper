import { describe, expect, it } from 'vitest'
import {
  STANDARD_KEYS,
  addVoicing,
  chordKeyFor,
  customVoicings,
  editVoicing,
  editedCount,
  emptyVoicings,
  fullVoicings,
  makePrimary,
  missingKeys,
  removeVoicing,
  resetChord,
  resetToSeeded,
  setShape,
  shapeSource,
  voicingsOf,
} from './library.ts'
import { QUALITIES } from './chords.ts'
import { primaries, seededVoicings } from './seeder.ts'

const seedC = () => seededVoicings().guitar.C
const BARRE_C = [-1, 3, 5, 5, 5, 3]
const AM7B9 = [-1, 0, 2, 0, 1, 0]

describe('STANDARD_KEYS', () => {
  it('lists every root and quality by root then quality', () => {
    expect(STANDARD_KEYS).toHaveLength(12 * QUALITIES.length)
    expect(STANDARD_KEYS.slice(0, 5)).toEqual(['C', 'Cm', 'C7', 'Cdim', 'Caug'])
  })
})

describe('chordKeyFor', () => {
  it.each([
    ['Cmin', 'Cm'],
    ['CM7', 'Cmaj7'],
    ['Am7b9', 'Am7b9'],
    [' Db ', 'C#'],
    ['D/F#', null],
    ['H7', null],
    ['', null],
  ])('%j → %j', (name, key) => {
    expect(chordKeyFor(name)).toBe(key)
  })
})

describe('voicing lists', () => {
  it('reads the seeded list until a custom one replaces it', () => {
    expect(voicingsOf(emptyVoicings(), 'guitar', 'C')).toEqual(seedC())
    expect(voicingsOf(emptyVoicings(), 'guitar', 'Am7b9')).toEqual([])
  })

  it('edits the primary, keeping the alternates, and drops a list equal to the seeded one', () => {
    let c = setShape(emptyVoicings(), 'guitar', 'C', [-1, 3, 2, 0, 1, -1])
    expect(c.guitar.C[0]).toEqual([-1, 3, 2, 0, 1, -1])
    expect(c.guitar.C.slice(1)).toEqual(seedC().slice(1))
    c = setShape(c, 'guitar', 'C', seedC()[0])
    expect(c.guitar).toEqual({})
  })

  it('makes an alternate primary and back', () => {
    const c = makePrimary(emptyVoicings(), 'guitar', 'C', 1)
    expect(c.guitar.C[0]).toEqual(seedC()[1])
    expect(c.guitar.C[1]).toEqual(seedC()[0])
    expect(makePrimary(c, 'guitar', 'C', 1).guitar).toEqual({})
    expect(makePrimary(c, 'guitar', 'C', 0)).toBe(c)
  })

  it('adds voicings without repeats', () => {
    let c = addVoicing(emptyVoicings(), 'guitar', 'Am7b9', AM7B9)
    c = addVoicing(c, 'guitar', 'Am7b9', AM7B9)
    expect(c.guitar.Am7b9).toEqual([AM7B9])
    c = addVoicing(c, 'guitar', 'C', seedC()[0])
    expect(c.guitar.C).toBeUndefined()
  })

  it('an edit that matches another voicing removes the other copy', () => {
    const c = editVoicing(emptyVoicings(), 'guitar', 'C', 0, seedC()[1])
    expect(c.guitar.C).toEqual([seedC()[1], ...seedC().slice(2)])
  })

  it('removes voicings but keeps the last one of a seeded chord', () => {
    let c = removeVoicing(emptyVoicings(), 'guitar', 'C', 1)
    expect(c.guitar.C).toEqual(seedC().filter((_, i) => i !== 1))
    while (c.guitar.C.length > 1) c = removeVoicing(c, 'guitar', 'C', 0)
    expect(removeVoicing(c, 'guitar', 'C', 0)).toBe(c)
    const added = setShape(emptyVoicings(), 'ukulele', 'Am7b9', [0, 0, 0, 0])
    expect(removeVoicing(added, 'ukulele', 'Am7b9', 0).ukulele).toEqual({})
  })

  it('tells sources apart, counts edits and resets', () => {
    let c = setShape(emptyVoicings(), 'guitar', 'C', BARRE_C)
    c = setShape(c, 'guitar', 'Am7b9', AM7B9)
    c = setShape(c, 'ukulele', 'C', [5, 4, 3, 3])
    expect(shapeSource(c, 'guitar', 'C')).toBe('edited')
    expect(shapeSource(c, 'guitar', 'Am7b9')).toBe('added')
    expect(shapeSource(c, 'guitar', 'D')).toBe('seeded')
    expect(editedCount(c, 'guitar')).toBe(1)
    expect(resetChord(c, 'guitar', 'C').guitar.C).toBeUndefined()
    expect(resetChord(c, 'guitar', 'G')).toBe(c)
    const r = resetToSeeded(c, 'guitar')
    expect(r.guitar).toEqual({ Am7b9: [AM7B9] })
    expect(r.ukulele.C[0]).toEqual([5, 4, 3, 3])
  })

  it('splits a full set into custom lists and back', () => {
    const custom = setShape(addVoicing(emptyVoicings(), 'guitar', 'Am7b9', AM7B9), 'guitar', 'C', BARRE_C)
    const full = fullVoicings(custom)
    expect(full.guitar.D).toEqual(seededVoicings().guitar.D)
    expect(customVoicings(full)).toEqual(custom)
  })
})

describe('missingKeys', () => {
  it('lists chords without a shape, by library key, once each', () => {
    const lib = primaries(fullVoicings(setShape(emptyVoicings(), 'guitar', 'Am7b9', AM7B9)))
    expect(missingKeys(['G', 'Am7b9', 'Gm11b5', 'D/F#', 'Cmaj7#11', 'Gm11b5', 'N.C.'], lib, 'guitar')).toEqual([
      'Cmaj7#11',
      'Gm11b5',
    ])
    expect(missingKeys(['Am7b9', 'Cmaj7'], lib, 'ukulele')).toEqual(['Am7b9'])
  })
})
