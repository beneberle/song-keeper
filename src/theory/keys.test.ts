import { describe, expect, it } from 'vitest'
import { chordDisplay } from './chords.ts'
import { diatonic, displaySteps, keyNames } from './keys.ts'

describe('keyNames', () => {
  it('shows the sounding key and the capo shape key', () => {
    expect(keyNames('G', 'major', 0, 0)).toEqual({ sound: 'G', shape: 'G' })
    expect(keyNames('G', 'major', 0, 2)).toEqual({ sound: 'G', shape: 'F' })
    expect(keyNames('Am', 'minor', 0, 0).sound).toBe('Cm') // unknown key falls back to C
    expect(keyNames('A', 'minor', -3, 0).sound).toBe('F#m')
  })

  it('transpose +2 with capo 2 keeps the shapes but changes the sounding key', () => {
    const steps = displaySteps(2, 2)
    expect(steps).toBe(0)
    expect(['G', 'Em', 'C', 'D'].map((c) => chordDisplay(c, steps).name)).toEqual(['G', 'Em', 'C', 'D'])
    expect(keyNames('G', 'major', 2, 2)).toEqual({ sound: 'A', shape: 'G' })
  })
})

describe('diatonic', () => {
  it('lists the major palette with numerals and V7', () => {
    expect(diatonic('G', 'major')).toEqual([
      { name: 'G', numeral: 'I' },
      { name: 'Am', numeral: 'ii' },
      { name: 'Bm', numeral: 'iii' },
      { name: 'C', numeral: 'IV' },
      { name: 'D', numeral: 'V' },
      { name: 'D7', numeral: 'V7' },
      { name: 'Em', numeral: 'vi' },
      { name: 'F#dim', numeral: 'vii°' },
    ])
  })

  it('lists the minor palette with both v and V', () => {
    expect(diatonic('A', 'minor').map((c) => c.name)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'E', 'E7', 'F', 'G'])
  })
})
