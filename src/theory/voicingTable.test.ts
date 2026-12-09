import { describe, expect, it } from 'vitest'
import { parseChords } from '../storage/serialize.ts'
import { seededVoicings } from './seeder.ts'
import { VOICINGS } from './voicings.ts'
import text from './voicings.ts?raw'
import { TABLE_KEYS, foldEdits, renderTable, toTable } from './voicingTable.ts'

const X = -1

describe('voicing table', () => {
  it('lists every seeded chord on both instruments', () => {
    for (const inst of ['guitar', 'ukulele'] as const) expect(Object.keys(VOICINGS[inst])).toEqual(TABLE_KEYS)
  })

  it('is written exactly as renderTable writes it, so folding leaves no stray diffs', () => {
    expect(renderTable(VOICINGS)).toBe(text)
    expect(toTable(seededVoicings())).toEqual(VOICINGS)
  })

  it('seeds guitar Dm7 with the open shape first, as edited in the app', () => {
    expect(seededVoicings().guitar.Dm7[0]).toEqual([X, X, 0, 2, 1, 1])
  })

  it('reads a stored edit equal to the table as not custom, so it shows no edited badge', () => {
    const stored = { schema: 2, guitar: { Dm7: seededVoicings().guitar.Dm7 }, ukulele: {}, barres: {} }
    expect(parseChords(stored).voicings.guitar).toEqual({})
  })
})

describe('foldEdits', () => {
  const table = { guitar: { G: ['3 2 0 0 0 3', '3 5 5 4 3 3'], Am: ['x 0 2 2 1 0'] }, ukulele: { G: ['0 2 3 2'] } }

  it('replaces edited seeded chords and reports the change', () => {
    const r = foldEdits(table, { guitar: { G: [[3, X, 0, 0, 3, 3], [3, 2, 0, 0, 0, 3]] }, ukulele: {} })
    expect(r.table.guitar.G).toEqual(['3 x 0 0 3 3', '3 2 0 0 0 3'])
    expect(r.table.guitar.Am).toEqual(table.guitar.Am)
    expect(r.changed).toEqual([{ inst: 'guitar', key: 'G', before: table.guitar.G, after: ['3 x 0 0 3 3', '3 2 0 0 0 3'] }])
    expect(table.guitar.G).toEqual(['3 2 0 0 0 3', '3 5 5 4 3 3'])
  })

  it('leaves chords the user added, and chords not picked with only', () => {
    const r = foldEdits(table, { guitar: { 'Cmaj7#11': [[X, 3, 2, 4, 2, 2]], Am: [[5, 7, 7, 5, 5, 5]] }, ukulele: { G: [[4, 2, 3, 2]] } }, ['G'])
    expect(r.changed.map((c) => `${c.inst} ${c.key}`)).toEqual(['ukulele G'])
    expect(r.skipped.map((s) => `${s.inst} ${s.key}: ${s.reason}`)).toEqual([
      'guitar Cmaj7#11: not picked',
      'guitar Am: not picked',
    ])
    expect(foldEdits(table, { guitar: { 'Cmaj7#11': [[X, 3, 2, 4, 2, 2]] }, ukulele: {} }).skipped[0].reason).toMatch(/added by the user/)
  })
})
