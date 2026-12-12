import { describe, expect, it } from 'vitest'
import fixture from '../../reference/prototype-export.json'
import { changeTime, migrateSong } from './migrate.ts'

describe('migrateSong', () => {
  it('leaves every song in the prototype export unchanged apart from adding schema and tablature', () => {
    for (const raw of fixture.songs) {
      expect(migrateSong(raw)).toEqual({ ...raw, schema: 1, tablature: true })
    }
  })

  it('is idempotent', () => {
    const once = migrateSong(fixture.songs[0])
    expect(migrateSong(once)).toEqual(once)
  })

  it('does not mutate its input', () => {
    const raw = structuredClone(fixture.songs[0])
    migrateSong(raw)
    expect(raw).toEqual(fixture.songs[0])
  })

  it('turns a progression into one whole bar per chord', () => {
    const s = migrateSong({ id: 'a', sections: [{ id: 'v', name: 'Verse', progression: ['G', 'C'] }] })
    expect(s.sections[0].bars).toEqual([
      { div: 'whole', cells: ['G', '', '', '', '', '', '', ''] },
      { div: 'whole', cells: ['C', '', '', '', '', '', '', ''] },
    ])
    expect(s.sections[0]).not.toHaveProperty('progression')
  })

  it('maps split bars to eighth and others to whole', () => {
    const s = migrateSong({
      id: 'a',
      sections: [{ id: 'v', bars: [{ split: true, cells: ['G', '', 'C'] }, { cells: ['D'] }] }],
    })
    expect(s.sections[0].bars.map((b) => b.div)).toEqual(['eighth', 'whole'])
    expect(s.sections[0].bars[0].cells).toEqual(['G', '', 'C', '', '', '', '', ''])
    expect(s.sections[0].bars[0]).not.toHaveProperty('split')
  })

  it('defaults year, time and lyricChords', () => {
    const s = migrateSong({ id: 'a', title: 'Old', sections: [] })
    expect(s).toMatchObject({ year: '', time: '4/4', lyricChords: true, tablature: true, schema: 1 })
    expect(s.sections).toHaveLength(1)
    expect(s.sections[0].bars).toHaveLength(1)
  })

  it('defaults tablature on and keeps it off when it was turned off', () => {
    expect(migrateSong({ id: 'a' }).tablature).toBe(true)
    expect(migrateSong({ id: 'a', tablature: false }).tablature).toBe(false)
  })

  it('keeps lyricChords off when it was turned off', () => {
    expect(migrateSong({ id: 'a', lyricChords: false }).lyricChords).toBe(false)
  })

  it('falls back to eighth for a division the time signature lacks', () => {
    const s = migrateSong({ id: 'a', time: '3/4', sections: [{ id: 'v', bars: [{ div: 'half', cells: [] }] }] })
    expect(s.sections[0].bars[0]).toEqual({ div: 'eighth', cells: ['', '', '', '', '', ''] })
  })

  it('clamps capo and transpose', () => {
    expect(migrateSong({ id: 'a', capo: 20, transpose: -15 })).toMatchObject({ capo: 12, transpose: -11 })
  })

  it('keeps hand-edited tab', () => {
    const cols = { cols: [['', '3', '', '', '', '']] }
    const s = migrateSong({ id: 'a', sections: [{ id: 'v', tab: { guitar: cols, ukulele: null } }] })
    expect(s.sections[0].tab).toEqual({ guitar: cols, ukulele: null })
  })

  it('rejects input without an id', () => {
    expect(() => migrateSong({ title: 'x' })).toThrow()
    expect(() => migrateSong(null)).toThrow()
  })
})

describe('changeTime', () => {
  it('pads cells, never truncates, and fixes divisions the new time lacks', () => {
    const s = migrateSong({
      id: 'a',
      time: '4/4',
      sections: [{ id: 'v', bars: [{ div: 'half', cells: ['G', '', '', '', 'C', '', '', ''] }] }],
    })
    const waltz = changeTime(s, '3/4')
    expect(waltz.sections[0].bars[0]).toEqual({ div: 'eighth', cells: ['G', '', '', '', 'C', '', '', ''] })
    expect(s.sections[0].bars[0].div).toBe('half')
  })

  it('keeps a known tab pattern and falls back to arpeggio for others', () => {
    const pat = (pattern: unknown) => migrateSong({ id: 'a', sections: [{ id: 'v', pattern }] }).sections[0].pattern
    expect(pat('boom-chuck')).toBe('boom-chuck')
    expect(pat('strum')).toBe('strum')
    expect(pat('kurt-vile-picker')).toBe('kurt-vile-picker')
    expect(pat('polka')).toBe('arpeggio')
  })
})
