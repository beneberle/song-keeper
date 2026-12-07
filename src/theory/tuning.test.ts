import { describe, expect, it } from 'vitest'
import { formatFrets, parseFrets } from './tuning.ts'

describe('parseFrets', () => {
  it.each(['x,3,2,0,1,0', 'x 3 2 0 1 0', 'x32010', 'X, 3, 2, 0, 1, 0'])('parses %j', (text) => {
    expect(parseFrets(text, 6)).toEqual([-1, 3, 2, 0, 1, 0])
  })

  it('accepts two-digit frets when separated', () => {
    expect(parseFrets('x 10 12 12 11 10', 6)).toEqual([-1, 10, 12, 12, 11, 10])
  })

  it.each(['x3201', '0,0,0', 'x,3,2,0,1,q', '1,2,3,100,1,1'])('rejects %j for 6 strings', (text) => {
    expect(parseFrets(text, 6)).toBeNull()
  })

  it('parses compact ukulele shapes', () => {
    expect(parseFrets('0003', 4)).toEqual([0, 0, 0, 3])
  })
})

describe('formatFrets', () => {
  it('round-trips with parseFrets', () => {
    expect(formatFrets([-1, 3, 2, 0, 1, 0])).toBe('x 3 2 0 1 0')
  })
})
