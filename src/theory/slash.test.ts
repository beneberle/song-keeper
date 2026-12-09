import { describe, expect, it } from 'vitest'
import { PITCH_CLASS } from './chords.ts'
import { adaptToBass, addBass, muteToBass } from './slash.ts'
import { parseFrets } from './tuning.ts'

const g = (t: string) => parseFrets(t, 6)!
const pc = (n: string) => PITCH_CLASS[n]

describe('slash chord shapes', () => {
  it.each([
    ['C', 'G', 'x 3 2 0 1 0', '3 3 2 0 1 0'],
    ['C', 'E', 'x 3 2 0 1 0', '0 3 2 0 1 0'],
    ['Am', 'E', 'x 0 2 2 1 0', '0 0 2 2 1 0'],
    ['D', 'F#', 'x x 0 2 3 2', '2 x 0 2 3 2'],
    ['D', 'A', 'x x 0 2 3 2', 'x 0 0 2 3 2'],
    ['F', 'C', '1 3 3 2 1 1', 'x 3 3 2 1 1'],
    ['G', 'B', '3 2 0 0 0 3', 'x 2 0 0 0 3'],
    ['G', 'D', '3 2 0 0 0 3', 'x x 0 0 0 3'],
  ])('%s/%s from %s → %s', (_, bass, from, to) => {
    expect(adaptToBass('guitar', g(from), pc(bass))).toEqual(g(to))
  })

  it('adds a bass note before muting, and only within reach', () => {
    expect(addBass('guitar', g('x 3 2 0 1 0'), pc('G'))).toEqual(g('3 3 2 0 1 0'))
    // F# is fret 9 on the A string and fret 2 on the low E: both too far from frets 10–13.
    expect(addBass('guitar', g('x x 10 12 13 12'), pc('F#'))).toBeNull()
    // An open string is always in reach.
    expect(addBass('guitar', g('x x 3 2 1 1'), pc('A'))).toEqual(g('x 0 3 2 1 1'))
    // No muted string below the lowest sounding one.
    expect(addBass('guitar', g('1 3 3 2 1 1'), pc('C'))).toBeNull()
  })

  it('keeps at least four strings when muting', () => {
    // C/G by muting would need x x x 0 1 0.
    expect(muteToBass('guitar', g('x 3 2 0 1 0'), pc('G'))).toBeNull()
    expect(adaptToBass('guitar', g('1 3 3 2 1 1'), pc('A'))).toBeNull()
  })

  it('leaves a shape that already has the bass, and does not adapt ukulele shapes', () => {
    expect(adaptToBass('guitar', g('x 3 2 0 1 0'), pc('C'))).toEqual(g('x 3 2 0 1 0'))
    expect(adaptToBass('ukulele', [0, 0, 0, 3], pc('E'))).toBeNull()
  })
})
