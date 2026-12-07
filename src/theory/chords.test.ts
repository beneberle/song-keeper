import { describe, expect, it } from 'vitest'
import { ROOTS, chordDisplay, parseChord } from './chords.ts'

describe('ROOTS', () => {
  it('lists 12 roots in chromatic order with the prototype spelling', () => {
    expect(ROOTS).toEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
  })
})

describe('parseChord', () => {
  it.each([
    ['C', 0, 'maj'],
    ['Am', 9, 'min'],
    ['F#7', 6, 'dom7'],
    ['Bbdim', 10, 'dim'],
    ['Db', 1, 'maj'],
    ['G#m', 8, 'min'],
  ])('parses %s', (name, root, qual) => {
    expect(parseChord(name)).toMatchObject({ root, qual, bass: null })
  })

  it.each([
    ['Cmaj', 'maj'], ['CM', 'maj'],
    ['Cmin', 'min'], ['C-', 'min'],
    ['Co', 'dim'], ['C°', 'dim'],
  ])('accepts the alias %s', (name, qual) => {
    expect(parseChord(name)?.qual).toBe(qual)
  })

  it('parses a slash bass', () => {
    expect(parseChord('D/F#')).toEqual({ root: 2, rest: '', qual: 'maj', bass: 6 })
  })

  it('keeps unknown qualities as typed', () => {
    expect(parseChord('Am7')).toEqual({ root: 9, rest: 'm7', qual: null, bass: null })
  })

  it('does not treat object keys as qualities', () => {
    expect(parseChord('Cconstructor')?.qual).toBeNull()
  })

  it('trims whitespace', () => {
    expect(parseChord('  Em ')?.root).toBe(4)
  })

  it.each(['', 'H', 'c', 'x32010', 'C/H'])('rejects %j', (name) => {
    expect(parseChord(name)).toBeNull()
  })
})

describe('chordDisplay', () => {
  it('canonicalises suffixes', () => {
    expect(chordDisplay('Cmin', 0)).toEqual({ name: 'Cm', key: 'Cm' })
    expect(chordDisplay('C°', 0)).toEqual({ name: 'Cdim', key: 'Cdim' })
  })

  it('transposes up and down with wraparound and ROOTS spelling', () => {
    expect(chordDisplay('G', 2).name).toBe('A')
    expect(chordDisplay('A', 3).name).toBe('C')
    expect(chordDisplay('C', -1).name).toBe('B')
    expect(chordDisplay('C#', 2).name).toBe('Eb')
    expect(chordDisplay('Db', 0).name).toBe('C#')
    expect(chordDisplay('E', -14).name).toBe('D')
  })

  it('transposes the bass but keeps it out of the key', () => {
    expect(chordDisplay('D/F#', 2)).toEqual({ name: 'E/Ab', key: 'E' })
  })

  it('transposes unknown qualities by root only', () => {
    expect(chordDisplay('Am7', 2)).toEqual({ name: 'Bm7', key: 'Bm7' })
  })

  it('passes unparseable names through with no key', () => {
    expect(chordDisplay('N.C.', 3)).toEqual({ name: 'N.C.', key: null })
  })
})
