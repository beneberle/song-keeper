import { describe, expect, it } from 'vitest'
import {
  moveCursor,
  activeCells,
  allowedDivs,
  barChords,
  barSlots,
  barsText,
  divLabel,
  divName,
  fitBar,
  newBar,
  placeChord,
  setDivision,
  slotLabels,
  slotsOf,
  snapSlot,
  stepOf,
  trimBars,
  unitOf,
  visibleSlots,
} from './bars.ts'
import type { Bar, Section } from './types.ts'

const bar = (div: Bar['div'], ...cells: string[]): Bar => ({ div, cells })

describe('time signatures', () => {
  it.each([
    ['4/4', 8, 2],
    ['3/4', 6, 2],
    ['2/4', 4, 2],
    ['6/8', 6, 3],
  ] as const)('%s has %i slots and %i slots per beat', (time, slots, step) => {
    expect(slotsOf(time)).toBe(slots)
    expect(stepOf(time)).toBe(step)
  })

  it('allows half notes only in 4/4', () => {
    expect(allowedDivs('4/4')).toContain('half')
    for (const t of ['3/4', '2/4', '6/8'] as const) expect(allowedDivs(t)).not.toContain('half')
  })
})

describe('divisions', () => {
  it('maps divisions to units', () => {
    expect(unitOf('4/4', 'whole')).toBe(8)
    expect(unitOf('4/4', 'half')).toBe(4)
    expect(unitOf('4/4', 'quarter')).toBe(2)
    expect(unitOf('6/8', 'quarter')).toBe(3)
    expect(unitOf('3/4', 'eighth')).toBe(1)
  })

  it('labels a 3/4 bar in eighths as 1 & 2 & 3 & with six slots, never "6th notes"', () => {
    expect(slotLabels('3/4', 'eighth')).toEqual(['1', '&', '2', '&', '3', '&'])
    expect(visibleSlots('3/4', 'eighth')).toBe(6)
    expect(divName('3/4', 'eighth')).toBe('8th notes')
    expect(divLabel('3/4', 'eighth')).toBe('1/8')
  })

  it('counts 6/8 slots 1 to 6 and calls its beat a dotted quarter', () => {
    expect(slotLabels('6/8', 'eighth')).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(slotLabels('6/8', 'quarter')).toEqual(['1', '4'])
    expect(divLabel('6/8', 'quarter')).toBe('Dotted 1/4')
    expect(divName('6/8', 'quarter')).toBe('Dotted quarter notes')
  })

  it('restores hidden chords when switching 4/4 half → quarter → half', () => {
    const half = bar('half', 'G', '', '', '', 'C', '', '', '')
    const quarter = setDivision(half, 'quarter')
    const filled = { ...quarter, cells: quarter.cells.map((c, i) => (i === 2 ? 'Em' : c)) }
    expect(activeCells(filled, '4/4').map((x) => x.chord)).toEqual(['G', 'Em', 'C'])
    const back = setDivision(filled, 'half')
    expect(activeCells(back, '4/4')).toEqual([
      { at: 0, chord: 'G' },
      { at: 4, chord: 'C' },
    ])
    // The Em is hidden, not deleted
    expect(back.cells[2]).toBe('Em')
    expect(activeCells(setDivision(back, 'quarter'), '4/4').map((x) => x.chord)).toEqual(['G', 'Em', 'C'])
  })

  it('snaps the cursor to the start of its unit', () => {
    expect(snapSlot('4/4', 'half', 6)).toBe(4)
    expect(snapSlot('6/8', 'quarter', 5)).toBe(3)
  })
})

describe('fitBar', () => {
  it('pads cells but never truncates', () => {
    expect(fitBar(bar('whole', 'G', '', '', ''), '4/4').cells).toHaveLength(8)
    expect(fitBar(bar('eighth', 'G', '', '', '', '', '', 'D', ''), '2/4').cells).toEqual(['G', '', '', '', '', '', 'D', ''])
  })

  it('falls back to eighth when the division is not allowed', () => {
    expect(fitBar(newBar(8, 'half'), '3/4').div).toBe('eighth')
    expect(fitBar(newBar(8, 'quarter'), '3/4').div).toBe('quarter')
  })
})

describe('trimBars and barsText', () => {
  const sec: Section = {
    id: 's',
    name: 'Verse',
    lyrics: '',
    pattern: 'strum',
    tab: { guitar: null, ukulele: null },
    bars: [
      bar('whole', 'G', '', '', '', '', '', '', ''),
      newBar(8),
      bar('half', 'C', '', 'Em', '', 'D/F#', '', '', ''),
      newBar(8),
      bar('whole', '', '', 'Am', '', '', '', '', ''), // only a hidden chord: still empty
    ],
  }

  it('drops trailing empty bars only', () => {
    expect(trimBars(sec.bars, '4/4')).toHaveLength(3)
  })

  it('writes the progression, transposed, with a dash for empty bars', () => {
    expect(barsText(sec, '4/4', 0)).toBe('G | – | C D/F#')
    expect(barsText(sec, '4/4', 2)).toBe('A | – | D E/Ab')
  })

  it('lists the chord names of each bar, transposed, with empty bars empty', () => {
    expect(barChords(sec, '4/4', 0)).toEqual([['G'], [], ['C', 'D/F#']])
    expect(barChords(sec, '4/4', 2)).toEqual([['A'], [], ['D', 'E/Ab']])
    expect(barSlots(sec, '4/4', 0)).toEqual([['G'], [''], ['C', 'D/F#']])
  })
})

describe('placeChord', () => {
  it('advances by a beat in eighth bars and moves on to the next bar at the end', () => {
    let r = placeChord([newBar(8, 'eighth'), newBar(8)], '4/4', { bar: 0, slot: 0 }, 'G')
    expect(r.cursor).toEqual({ bar: 0, slot: 2 })
    r = placeChord(r.bars, '4/4', { bar: 0, slot: 6 }, 'D')
    expect(r.cursor).toEqual({ bar: 1, slot: 0 })
    expect(r.bars).toHaveLength(2)
    expect(r.bars[0].cells).toEqual(['G', '', '', '', '', '', 'D', ''])
  })

  it('does not add a bar after the last one, and clears the cursor', () => {
    const r = placeChord([newBar(8), newBar(8)], '4/4', { bar: 1, slot: 0 }, 'G')
    expect(r.bars).toHaveLength(2)
    expect(r.cursor).toBeNull()
  })

  it('advances by the unit when it is longer than a beat', () => {
    expect(placeChord([newBar(8, 'half')], '4/4', { bar: 0, slot: 0 }, 'G').cursor).toEqual({ bar: 0, slot: 4 })
    expect(placeChord([newBar(6, 'quarter')], '6/8', { bar: 0, slot: 0 }, 'G').cursor).toEqual({ bar: 0, slot: 3 })
  })

  it('fills whole bars one after another, and appends one only to hold a chord placed with no cursor', () => {
    let r = placeChord([newBar(6), newBar(6)], '3/4', null, 'G')
    expect(r.cursor).toEqual({ bar: 1, slot: 0 })
    r = placeChord(r.bars, '3/4', r.cursor, 'C')
    expect(r.bars.map((b) => b.cells[0])).toEqual(['G', 'C'])
    expect(r.cursor).toBeNull()
    r = placeChord(r.bars, '3/4', r.cursor, 'D')
    expect(r.bars.map((b) => b.cells[0])).toEqual(['G', 'C', 'D'])
    expect(r.cursor).toBeNull()
  })

  it('without a cursor uses the first empty whole bar', () => {
    const bars = [bar('whole', 'G', '', '', ''), newBar(4)]
    expect(placeChord(bars, '2/4', null, 'D').bars[1].cells[0]).toBe('D')
  })

  it('does not mutate the input', () => {
    const bars = [newBar(8)]
    placeChord(bars, '4/4', { bar: 0, slot: 0 }, 'G')
    expect(bars[0].cells[0]).toBe('')
  })
})

describe('moveCursor', () => {
  const sec = (bars: Bar[]): Section => ({
    id: 's',
    name: 'Verse',
    bars,
    lyrics: '',
    pattern: 'arpeggio',
    tab: { guitar: null, ukulele: null },
  })
  const e = Array(8).fill('')
  // Bar 1 whole, bar 2 in quarters (slots 0 2 4 6), bar 3 in eighths.
  const s = sec([
    { div: 'whole', cells: e },
    { div: 'quarter', cells: e },
    { div: 'eighth', cells: e },
  ])

  it('steps left and right through shown cells, across bars', () => {
    expect(moveCursor(s, '4/4', { bar: 0, slot: 0 }, 'ArrowRight')).toEqual({ bar: 1, slot: 0 })
    expect(moveCursor(s, '4/4', { bar: 1, slot: 2 }, 'ArrowRight')).toEqual({ bar: 1, slot: 4 })
    expect(moveCursor(s, '4/4', { bar: 1, slot: 6 }, 'ArrowRight')).toEqual({ bar: 2, slot: 0 })
    expect(moveCursor(s, '4/4', { bar: 2, slot: 0 }, 'ArrowLeft')).toEqual({ bar: 1, slot: 6 })
    expect(moveCursor(s, '4/4', { bar: 0, slot: 0 }, 'ArrowLeft')).toBeNull()
    expect(moveCursor(s, '4/4', { bar: 2, slot: 7 }, 'ArrowRight')).toBeNull()
  })

  it('moves up and down a bar, keeping the slot when it is shown', () => {
    expect(moveCursor(s, '4/4', { bar: 2, slot: 4 }, 'ArrowUp')).toEqual({ bar: 1, slot: 4 })
    expect(moveCursor(s, '4/4', { bar: 2, slot: 3 }, 'ArrowUp')).toEqual({ bar: 1, slot: 0 })
    expect(moveCursor(s, '4/4', { bar: 1, slot: 6 }, 'ArrowUp')).toEqual({ bar: 0, slot: 0 })
    expect(moveCursor(s, '4/4', { bar: 0, slot: 0 }, 'ArrowUp')).toBeNull()
    expect(moveCursor(s, '4/4', { bar: 2, slot: 0 }, 'ArrowDown')).toBeNull()
  })

  it('jumps to the ends with Home and End and ignores other keys', () => {
    expect(moveCursor(s, '4/4', { bar: 1, slot: 2 }, 'Home')).toEqual({ bar: 0, slot: 0 })
    expect(moveCursor(s, '4/4', { bar: 0, slot: 0 }, 'End')).toEqual({ bar: 2, slot: 7 })
    expect(moveCursor(s, '4/4', { bar: 0, slot: 0 }, 'a')).toBeNull()
  })

  it('uses compound beats in 6/8', () => {
    const c = sec([{ div: 'quarter', cells: Array(6).fill('') }])
    expect(moveCursor(c, '6/8', { bar: 0, slot: 0 }, 'ArrowRight')).toEqual({ bar: 0, slot: 3 })
  })
})
