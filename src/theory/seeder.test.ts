import { describe, expect, it } from 'vitest'
import fixture from '../../reference/prototype-export.json'
import { CORE_QUALITIES, QUALITIES, QUALITY_BY_ID, ROOTS, type Quality } from './chords.ts'
import {
  BARRE_A, BARRE_E, OPEN, bestVoicing, defaultFrets, primaries, rankedVoicings, seededLibrary, seededVoicings,
  standardShape,
} from './seeder.ts'
import { INSTRUMENTS, TUNING, parseFrets, type Instrument, type Shape } from './tuning.ts'

const seeded = seededLibrary()
const voicings = seededVoicings()

function checkTones(inst: Instrument, r: number, q: Quality, shape: Shape, label: string) {
  const t = TUNING[inst]
  const sounding = shape.flatMap((f, i) => (f < 0 ? [] : [(t[i] + f) % 12]))
  const tones = q.tones.map((x) => (x + r) % 12)
  expect(sounding.every((pc) => tones.includes(pc)), `${label} tones`).toBe(true)
  expect(sounding, `${label} root`).toContain(r)
  expect(sounding.length, `${label} strings`).toBeGreaterThanOrEqual(inst === 'guitar' ? 3 : 4)
}

describe('seeded library', () => {
  it('seeds every root and quality on both instruments', () => {
    for (const inst of INSTRUMENTS) expect(Object.keys(seeded[inst])).toHaveLength(12 * QUALITIES.length)
  })

  it('keeps the prototype library exactly for the core qualities', () => {
    const core = new Set(ROOTS.flatMap((r) => CORE_QUALITIES.map((q) => r + q.suffix)))
    for (const inst of INSTRUMENTS) {
      const picked = Object.fromEntries(Object.entries(seeded[inst]).filter(([k]) => core.has(k)))
      expect(picked).toEqual(fixture.chords[inst])
    }
  })

  it('puts the primary first in each voicing list, with no duplicates', () => {
    expect(primaries(voicings)).toEqual(seeded)
    for (const inst of INSTRUMENTS)
      for (const [key, list] of Object.entries(voicings[inst])) {
        expect(new Set(list.map((f) => f.join())).size, key).toBe(list.length)
        for (const f of list) expect(f, key).toHaveLength(TUNING[inst].length)
      }
  })

  it('offers alternates for every chord', () => {
    for (const inst of INSTRUMENTS)
      for (const [key, list] of Object.entries(voicings[inst])) expect(list.length, `${inst} ${key}`).toBeGreaterThan(1)
  })

  it.each(INSTRUMENTS)('every %s voicing sounds only chord tones, with the root', (inst) => {
    for (let r = 0; r < 12; r++)
      for (const q of QUALITIES)
        voicings[inst][ROOTS[r] + q.suffix].forEach((f, i) => checkTones(inst, r, q, f, `${inst} ${ROOTS[r]}${q.suffix} #${i}`))
  })

  it.each([
    ['guitar', 'D', 'x x 0 2 3 2'],
    ['guitar', 'C', 'x 3 2 0 1 0'],
    ['guitar', 'G', '3 2 0 0 0 3'],
    ['guitar', 'F', '1 3 3 2 1 1'], // E-shape barre at fret 1
    ['guitar', 'Bb', 'x 1 3 3 3 1'], // A-shape barre at fret 1
    ['guitar', 'Bm', 'x 2 4 4 3 2'],
    ['guitar', 'F#m', '2 4 4 2 2 2'],
    ['guitar', 'Ab7', '4 6 4 5 4 4'],
    ['ukulele', 'C', '0 0 0 3'],
    ['ukulele', 'Am', '2 0 0 0'],
    ['ukulele', 'G7', '0 2 1 2'],
  ] as const)('%s %s = %s', (inst, key, frets) => {
    expect(seeded[inst][key]).toEqual(parseFrets(frets, TUNING[inst].length))
  })

  // Dim shapes come from the search. This checks the notes; a check against a chord book is in the backlog.
  it.each(INSTRUMENTS)('every %s shape sounds only chord tones, with every required tone', (inst) => {
    const t = TUNING[inst]
    for (let r = 0; r < 12; r++)
      for (const q of CORE_QUALITIES) {
        const shape = seeded[inst][ROOTS[r] + q.suffix]
        const sounding = shape.flatMap((f, i) => (f < 0 ? [] : [(t[i] + f) % 12]))
        const tones = q.tones.map((x) => (x + r) % 12)
        expect(sounding.every((pc) => tones.includes(pc)), `${inst} ${ROOTS[r]}${q.suffix}`).toBe(true)
        for (const x of q.req) expect(sounding, `${inst} ${ROOTS[r]}${q.suffix}`).toContain((x + r) % 12)
        expect(sounding.length).toBeGreaterThanOrEqual(4)
        if (inst === 'guitar') expect(sounding[0], `${ROOTS[r]}${q.suffix} bass`).toBe(r)
      }
  })
})

describe('standardShape', () => {
  it('prefers curated open shapes', () => {
    expect(standardShape('guitar', 7, QUALITY_BY_ID.dom7)).toEqual(OPEN.guitar.G7)
  })

  it('picks the barre with the lower root fret, ties going to the E shape', () => {
    // C#: E shape at 9, A shape at 4
    expect(standardShape('guitar', 1, QUALITY_BY_ID.maj)).toEqual(BARRE_A.maj!.map((f) => (f < 0 ? f : f + 4)))
    // F: E shape at 1, A shape at 8
    expect(standardShape('guitar', 5, QUALITY_BY_ID.min)).toEqual(BARRE_E.min!.map((f) => f + 1))
  })

  it('returns null for guitar dim and ukulele chords without an open shape', () => {
    expect(standardShape('guitar', 0, QUALITY_BY_ID.dim)).toBeNull()
    expect(standardShape('ukulele', 1, QUALITY_BY_ID.maj)).toBeNull()
  })
})

describe('bestVoicing', () => {
  it('ranks the best voicing first', () => {
    expect(rankedVoicings('guitar', 0, QUALITY_BY_ID.dim)[0]).toEqual(bestVoicing('guitar', 0, QUALITY_BY_ID.dim))
  })

  it('finds a voicing for every root and core quality', () => {
    for (const inst of INSTRUMENTS)
      for (let r = 0; r < 12; r++) for (const q of CORE_QUALITIES) expect(bestVoicing(inst, r, q)).not.toBeNull()
  })

  it('reaches dense ukulele chords with a wider stretch', () => {
    expect(bestVoicing('ukulele', 7, QUALITY_BY_ID.maj9)).toBeNull()
    expect(rankedVoicings('ukulele', 7, QUALITY_BY_ID.maj9, 4).length).toBeGreaterThan(0)
  })
})

describe('defaultFrets', () => {
  it('returns the seeded shape for a library key', () => {
    expect(defaultFrets('guitar', 'Em')).toEqual(OPEN.guitar.Em)
  })
  it('returns null for slash chords and unknown qualities', () => {
    expect(defaultFrets('guitar', 'D/F#')).toBeNull()
    expect(defaultFrets('guitar', 'Am7b9')).toBeNull()
  })
})
