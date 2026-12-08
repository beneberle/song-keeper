import { describe, expect, it } from 'vitest'
import { autoBarres, barreCandidates, barresFor, fitsShape, patternKey, setBarres, toggleBarre } from './barres.ts'

const F = [1, 3, 3, 2, 1, 1]
const C_A_SHAPE = [-1, 3, 5, 5, 5, 3]
const A_OPEN = [-1, 0, 2, 2, 2, 0]
const CMAJ7_HIGH = [-1, -1, 10, 12, 12, 12]

describe('fitsShape', () => {
  it('needs both ends at the fret and nothing lower, open or muted between', () => {
    expect(fitsShape({ fret: 1, from: 0, to: 5 }, F)).toBe(true)
    expect(fitsShape({ fret: 1, from: 0, to: 3 }, F)).toBe(false) // string 3 is at fret 2, not an end at 1
    expect(fitsShape({ fret: 2, from: 2, to: 4 }, A_OPEN)).toBe(true)
    expect(fitsShape({ fret: 3, from: 0, to: 5 }, C_A_SHAPE)).toBe(false) // muted low string
    expect(fitsShape({ fret: 2, from: 1, to: 4 }, A_OPEN)).toBe(false) // open string inside
  })
})

describe('barreCandidates', () => {
  it('lists every barre at every fret', () => {
    expect(barreCandidates(CMAJ7_HIGH)).toEqual([
      { fret: 12, from: 3, to: 4 },
      { fret: 12, from: 3, to: 5 },
      { fret: 12, from: 4, to: 5 },
    ])
  })
})

describe('autoBarres', () => {
  it.each([
    ['F', F, [{ fret: 1, from: 0, to: 5 }]],
    ['C A-shape', C_A_SHAPE, [{ fret: 3, from: 1, to: 5 }]],
    ['Bm', [-1, 2, 4, 4, 3, 2], [{ fret: 2, from: 1, to: 5 }]],
    ['open A', A_OPEN, []],
    ['open C', [-1, 3, 2, 0, 1, 0], []],
    ['open D', [-1, -1, 0, 2, 3, 2], []],
    ['ukulele D', [2, 2, 2, 0], []],
    ['ukulele Bb', [3, 2, 1, 1], []],
    ['high Cmaj7', CMAJ7_HIGH, []],
  ])('%s', (_, shape, barres) => {
    expect(autoBarres(shape)).toEqual(barres)
  })
})

describe('overrides', () => {
  it('adds a barre at a higher fret and stores it by pattern', () => {
    const o = toggleBarre({}, CMAJ7_HIGH, { fret: 12, from: 3, to: 5 })
    expect(o).toEqual({ 'x x 10 12 12 12': [{ fret: 12, from: 3, to: 5 }] })
    expect(barresFor(o, CMAJ7_HIGH)).toEqual([{ fret: 12, from: 3, to: 5 }])
  })

  it('keeps several barres at different frets', () => {
    const shape = [-1, 3, 5, 5, 5, 3]
    let o = toggleBarre({}, shape, { fret: 5, from: 2, to: 4 })
    expect(barresFor(o, shape)).toEqual([
      { fret: 3, from: 1, to: 5 },
      { fret: 5, from: 2, to: 4 },
    ])
    o = toggleBarre(o, shape, { fret: 5, from: 2, to: 4 })
    expect(o).toEqual({})
  })

  it('stores "no barre" for a shape that would get one automatically', () => {
    const o = toggleBarre({}, F, { fret: 1, from: 0, to: 5 })
    expect(o[patternKey(F)]).toEqual([])
    expect(barresFor(o, F)).toEqual([])
  })

  it('drops barres that do not fit, and ignores stored ones that no longer fit', () => {
    expect(setBarres({}, A_OPEN, [{ fret: 2, from: 1, to: 4 }])).toEqual({})
    expect(barresFor({ [patternKey(A_OPEN)]: [{ fret: 9, from: 0, to: 1 }] }, A_OPEN)).toEqual([])
  })
})
