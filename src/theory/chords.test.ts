import { describe, expect, it } from 'vitest'
import { ROOTS } from './chords.ts'

describe('ROOTS', () => {
  it('lists 12 roots in chromatic order with the prototype spelling', () => {
    expect(ROOTS).toEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
  })
})
