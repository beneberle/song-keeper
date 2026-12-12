import { describe, expect, it } from 'vitest'
import { seededLibrary } from '../theory/seeder.ts'
import { LABELS, type Instrument } from '../theory/tuning.ts'
import { newBar } from './bars.ts'
import { barTab, boomChuckAt, initialHandTab, kurtVilePickerAt, namesLine, playAt, sectionTab, tabLines, type ShapeLookup } from './tab.ts'
import type { Bar, Section } from './types.ts'

const lib = seededLibrary()
const lookup =
  (inst: Instrument): ShapeLookup =>
  (key) =>
    lib[inst][key] ?? null

const whole = (chord: string, n = 8): Bar => {
  const b = newBar(n)
  b.cells[0] = chord
  return b
}

const section = (bars: Bar[], pattern: Section['pattern'] = 'arpeggio'): Section => ({
  id: 's',
  name: 'Verse',
  bars,
  lyrics: '',
  pattern,
  tab: { guitar: null, ukulele: null },
})

describe('playAt', () => {
  const G = [3, 2, 0, 0, 0, 3]
  it('arpeggiates 0, m−3, m−2, m−1, m−2, m−3, m−2, m−1', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => playAt(G, k, 'arpeggio', 2)[0])).toEqual([0, 3, 4, 5, 4, 3, 4, 5, 0])
  })

  it('arpeggiates over sounding strings only', () => {
    const D = [-1, -1, 0, 2, 3, 2]
    expect([0, 1, 2, 3].map((k) => playAt(D, k, 'arpeggio', 2)[0])).toEqual([2, 3, 4, 5])
  })

  it('clamps the sequence for few strings', () => {
    expect([0, 1, 2, 3].map((k) => playAt([-1, -1, -1, -1, 1, 0], k, 'arpeggio', 2)[0])).toEqual([4, 4, 4, 5])
  })

  it('strums all sounding strings every step', () => {
    expect(playAt([-1, -1, 0, 2, 3, 2], 0, 'strum', 2)).toEqual([2, 3, 4, 5])
    expect(playAt([-1, -1, 0, 2, 3, 2], 1, 'strum', 2)).toEqual([])
    expect(playAt([0, 0, 0, 3], 3, 'strum', 3)).toEqual([0, 1, 2, 3])
  })

  it('plays nothing for an all-muted shape', () => {
    expect(playAt([-1, -1, -1, -1], 0, 'strum', 2)).toEqual([])
  })
})

describe('barTab', () => {
  it('arpeggiates a whole G bar on guitar', () => {
    const b = barTab(whole('G'), '4/4', 'arpeggio', 0, 'guitar', lookup('guitar'))
    expect(b.names).toEqual(['G', '', '', '', '', '', '', ''])
    expect(tabLines(b.cols, LABELS.guitar)).toEqual([
      'e|----------3-----------3-|',
      'B|-------0-----0-----0----|',
      'G|----0-----------0-------|',
      'D|------------------------|',
      'A|------------------------|',
      'E|-3----------------------|',
    ])
    expect(b.missing).toEqual([])
  })

  it('restarts the pattern at each chord and transposes', () => {
    const bar: Bar = { div: 'half', cells: ['C', '', '', '', 'G', '', '', ''] }
    const b = barTab(bar, '4/4', 'strum', 2, 'ukulele', lookup('ukulele'))
    expect(b.names).toEqual(['D', '', '', '', 'A', '', '', ''])
    expect(tabLines(b.cols, LABELS.ukulele)).toEqual([
      'A|-0-----0-----0-----0----|',
      'E|-2-----2-----0-----0----|',
      'C|-2-----2-----1-----1----|',
      'G|-2-----2-----2-----2----|',
    ])
  })

  it('ignores chords in cells hidden by the division', () => {
    const bar: Bar = { div: 'whole', cells: ['G', '', '', '', 'C', '', '', ''] }
    expect(barTab(bar, '4/4', 'strum', 0, 'guitar', lookup('guitar')).names).toEqual(['G', '', '', '', '', '', '', ''])
  })

  it('looks a slash chord up by its key and its full name, transposed', () => {
    const asked: string[] = []
    const b = barTab(whole('F/C'), '4/4', 'strum', 2, 'guitar', (key, name) => (asked.push(`${key} ${name}`), [-1, 3, 3, 2, 1, 1]))
    expect(asked).toEqual(['G G/D'])
    expect(b.names?.[0]).toBe('G/D')
  })

  it('reports chords without a shape and leaves their columns empty', () => {
    const b = barTab(whole('Am7b9'), '4/4', 'strum', 0, 'guitar', lookup('guitar'))
    expect(b.missing).toEqual(['Am7b9'])
    expect(b.cols.flat().every((c) => c === '')).toBe(true)
  })

  it('strums 6/8 every three slots', () => {
    const b = barTab(whole('E', 6), '6/8', 'strum', 0, 'guitar', lookup('guitar'))
    expect(b.cols.map((c) => c.some(Boolean))).toEqual([true, false, false, true, false, false])
  })
})

describe('boom-chuck', () => {
  const shapes: Record<string, number[]> = { G: [3, 2, 0, 0, 0, 3], C: [-1, 3, 2, 0, 1, 0], 'G/B': [-1, 2, 0, 0, 3, 3] }
  const fixed: ShapeLookup = (_, name) => shapes[name] ?? null

  it('plays the low root on beat one and G, B and high E on the other beats', () => {
    const b = barTab(whole('G'), '4/4', 'boom-chuck', 0, 'guitar', fixed)
    expect(tabLines(b.cols, LABELS.guitar)).toEqual([
      'e|-------3-----3-----3----|',
      'B|-------0-----0-----0----|',
      'G|-------0-----0-----0----|',
      'D|------------------------|',
      'A|------------------------|',
      'E|-3----------------------|',
    ])
  })

  it('takes the root from the lowest string that plays it, and a slash chord its bass', () => {
    expect(boomChuckAt(shapes.C, 'guitar', 0, 0, 2)).toEqual([1])
    expect(boomChuckAt(shapes['G/B'], 'guitar', 11, 0, 2)).toEqual([1])
    const b = barTab(whole('G/B'), '4/4', 'boom-chuck', 0, 'guitar', fixed)
    expect(b.cols[0]).toEqual(['', '', '', '', '2', ''])
  })

  it('falls back to the lowest string when no string plays the bass', () => {
    expect(boomChuckAt([3, 2, 0, 0, 0, 3], 'guitar', 9, 0, 2)).toEqual([0])
  })

  it('chucks on every beat after the first in 3/4 and 6/8, and leaves off-beats silent', () => {
    const beats = (time: '3/4' | '6/8') =>
      barTab(whole('G', 6), time, 'boom-chuck', 0, 'guitar', fixed).cols.map((c) => c.filter(Boolean).length)
    expect(beats('3/4')).toEqual([1, 0, 3, 0, 3, 0])
    expect(beats('6/8')).toEqual([1, 0, 0, 3, 0, 0])
  })

  it('keeps the boom on beat one of the bar when a chord changes mid-bar', () => {
    const bar: Bar = { div: 'half', cells: ['G', '', '', '', 'C', '', '', ''] }
    const cols = barTab(bar, '4/4', 'boom-chuck', 0, 'guitar', fixed).cols
    expect(cols[0]).toEqual(['', '', '', '', '', '3'])
    expect(cols[4]).toEqual(['0', '1', '0', '', '', ''])
  })

  it('on ukulele booms the lowest-pitched root and chucks the other strings', () => {
    // C = 0 0 0 3: the C string is the lowest note (the G string is high).
    expect(boomChuckAt([0, 0, 0, 3], 'ukulele', 0, 0, 2)).toEqual([1])
    expect(boomChuckAt([0, 0, 0, 3], 'ukulele', 0, 2, 2)).toEqual([0, 2, 3])
  })
})

describe('Kurt Vile Picker', () => {
  const shapes: Record<string, number[]> = {
    G: [3, 2, 0, 0, 0, 3],
    C: [-1, 3, 2, 0, 1, 0],
    D: [-1, -1, 0, 2, 3, 2],
    'G/B': [-1, 2, 0, 0, 3, 3],
  }
  const fixed: ShapeLookup = (_, name) => shapes[name] ?? null
  const lines = (bar: Bar, time: '4/4' | '3/4' = '4/4') =>
    tabLines(barTab(bar, time, 'kurt-vile-picker', 0, 'guitar', fixed).cols, LABELS.guitar)

  // The hand-edited Blue Ridge Ramble intro the pattern was taken from: bass, rest, G, rest, bass, high E, G, B.
  it('reproduces the hand-edited G and C bars', () => {
    expect(lines(whole('G'))).toEqual([
      'e|----------------3-------|',
      'B|----------------------0-|',
      'G|-------0-----------0----|',
      'D|------------------------|',
      'A|------------------------|',
      'E|-3-----------3----------|',
    ])
    expect(lines(whole('C'))).toEqual([
      'e|----------------0-------|',
      'B|----------------------1-|',
      'G|-------0-----------0----|',
      'D|------------------------|',
      'A|-3-----------3----------|',
      'E|------------------------|',
    ])
  })

  it('picks the chord shape on D, where the hand-edited bar played the high E open', () => {
    expect(lines(whole('D'))).toEqual([
      'e|----------------2-------|',
      'B|----------------------3-|',
      'G|-------2-----------2----|',
      'D|-0-----------0----------|',
      'A|------------------------|',
      'E|------------------------|',
    ])
  })

  it('plays a slash bass, and the bass on the slot a chord starts on', () => {
    expect(kurtVilePickerAt(shapes['G/B'], 'guitar', 11, 0, 0)).toEqual([1])
    const half: Bar = { div: 'half', cells: ['G', '', '', '', 'C', '', '', ''] }
    expect(barTab(half, '4/4', 'kurt-vile-picker', 0, 'guitar', fixed).cols[4]).toEqual(['', '', '', '', '3', ''])
    const quarter: Bar = { div: 'quarter', cells: ['G', '', 'C', '', '', '', '', ''] }
    const cols = barTab(quarter, '4/4', 'kurt-vile-picker', 0, 'guitar', fixed).cols
    expect(cols[2]).toEqual(['', '', '', '', '3', ''])
    expect(cols[5]).toEqual(['0', '', '', '', '', ''])
  })

  it('follows the bar slots in 3/4', () => {
    expect(lines(whole('G', 6), '3/4')).toEqual([
      'e|----------------3-|',
      'B|------------------|',
      'G|-------0----------|',
      'D|------------------|',
      'A|------------------|',
      'E|-3-----------3----|',
    ])
  })

  it('on ukulele uses the strings other than the bass for the fingers', () => {
    // C = 0 0 0 3: the C string is the bass; the fingers are G, E and A.
    expect(kurtVilePickerAt([0, 0, 0, 3], 'ukulele', 0, 0, 0)).toEqual([1])
    expect(kurtVilePickerAt([0, 0, 0, 3], 'ukulele', 0, 2, 0)).toEqual([0])
    expect(kurtVilePickerAt([0, 0, 0, 3], 'ukulele', 0, 5, 0)).toEqual([3])
    expect(kurtVilePickerAt([0, 0, 0, 3], 'ukulele', 0, 7, 0)).toEqual([2])
  })

  it('is silent when nothing sounds', () => {
    expect(kurtVilePickerAt([-1, -1, -1, -1, -1, -1], 'guitar', 7, 0, 0)).toEqual([])
  })
})

describe('sectionTab', () => {
  it('skips trailing empty bars', () => {
    const blocks = sectionTab(section([whole('G'), whole('C'), newBar(8)]), '4/4', 0, 'guitar', lookup('guitar'))
    expect(blocks).toHaveLength(2)
  })

  it('uses hand-edited tab grouped into bars, ignoring transpose', () => {
    const sec = section([whole('G')])
    sec.tab.ukulele = { cols: Array.from({ length: 10 }, (_, i) => ['', '', '', String(i)]) }
    const blocks = sectionTab(sec, '4/4', 5, 'ukulele', lookup('ukulele'))
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ names: null, title: 'hand-edited' })
    expect(blocks[0].cols[3][3]).toBe('3')
    expect(blocks[1].cols).toHaveLength(8)
    expect(blocks[1].cols[2]).toEqual(['', '', '', ''])
  })
})

describe('initialHandTab', () => {
  it('starts from the generated tab, or one empty bar', () => {
    expect(initialHandTab(section([whole('G'), whole('C')]), '3/4', 'guitar', lookup('guitar'))).toHaveLength(12)
    expect(initialHandTab(section([newBar(8)]), '4/4', 'ukulele', lookup('ukulele'))).toEqual(
      Array.from({ length: 8 }, () => ['', '', '', '']),
    )
  })
})

describe('namesLine', () => {
  it('aligns names to their fret column', () => {
    expect(namesLine(['G', '', '', '', 'C', '', '', ''])).toBe('   G           C')
  })

  it('truncates a name before the next one', () => {
    expect(namesLine(['Bbdim', 'Ab', '', ''])).toBe('   Bb Ab')
  })
})

describe('tabLines', () => {
  it('pads two-digit frets and muted marks', () => {
    expect(tabLines([['10'], ['x']], ['e'])).toEqual(['e|-10-x-|'])
  })
})
