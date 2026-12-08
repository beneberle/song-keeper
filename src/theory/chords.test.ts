import { describe, expect, it } from 'vitest'
import { CORE_QUALITIES, QUALITIES, QUALITY_ALIASES, ROOTS, chordDisplay, parseChord } from './chords.ts'

describe('ROOTS', () => {
  it('lists 12 roots in chromatic order with the prototype spelling', () => {
    expect(ROOTS).toEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
  })
})

describe('QUALITIES', () => {
  it('has unique suffixes, each its own alias, with required tones among the tones', () => {
    expect(new Set(QUALITIES.map((q) => q.suffix)).size).toBe(QUALITIES.length)
    for (const q of QUALITIES) {
      expect(QUALITY_ALIASES[q.suffix]).toBe(q.id)
      for (const t of q.req) expect(q.tones).toContain(t)
    }
  })

  it('keeps the four core qualities first', () => {
    expect(CORE_QUALITIES.map((q) => q.id)).toEqual(['maj', 'min', 'dom7', 'dim'])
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
    ['C+', 'aug'], ['Csus', 'sus4'], ['CM7', 'maj7'], ['Cmin7', 'm7'], ['Cø', 'm7b5'],
    ['Co7', 'dim7'], ['Cadd2', 'add9'], ['C6add9', '69'], ['Cmin9', 'm9'],
  ])('accepts the alias %s', (name, qual) => {
    expect(parseChord(name)?.qual).toBe(qual)
  })

  it('parses a slash bass', () => {
    expect(parseChord('D/F#')).toEqual({ root: 2, rest: '', qual: 'maj', bass: 6 })
  })

  it('keeps unknown qualities as typed', () => {
    expect(parseChord('Am7b9')).toEqual({ root: 9, rest: 'm7b9', qual: null, bass: null })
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
    expect(chordDisplay('AM7', 2)).toEqual({ name: 'Bmaj7', key: 'Bmaj7' })
    expect(chordDisplay('Ebmin7/Bb', 0)).toEqual({ name: 'Ebm7/Bb', key: 'Ebm7' })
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
    expect(chordDisplay('Am7b9', 2)).toEqual({ name: 'Bm7b9', key: 'Bm7b9' })
  })

  it('passes unparseable names through with no key', () => {
    expect(chordDisplay('N.C.', 3)).toEqual({ name: 'N.C.', key: null })
  })
})
