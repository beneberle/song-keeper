import { describe, expect, it } from 'vitest'
import { activeCells, newBar, placeChord, slotLabels } from './bars.ts'
import {
  addBar,
  addPhrase,
  addSection,
  addTabColumns,
  cleanTabCell,
  cleanYear,
  clearCell,
  copySectionIn,
  deleteBar,
  deletePhrase,
  deleteSection,
  duplicateBar,
  duplicatePhrase,
  movePhrase,
  moveSection,
  phraseCount,
  parseTags,
  removeTabColumn,
  setBarDivision,
  setHandTab,
  setTabCell,
  updateSection,
} from './edit.ts'
import { changeTime } from './migrate.ts'
import { newSong } from './songs.ts'
import type { Section, Song } from './types.ts'

const song = (): Song => {
  let s = newSong(1, 'song')
  s = { ...s, sections: [{ ...s.sections[0], id: 'v', name: 'Verse 1' }] }
  s = addSection(s, 'Chorus', 'c')
  return s
}

describe('sections', () => {
  it('adds, moves and deletes, keeping at least one', () => {
    let s = song()
    expect(s.sections.map((x) => x.name)).toEqual(['Verse 1', 'Chorus'])
    s = moveSection(s, 'c', -1)
    expect(s.sections.map((x) => x.id)).toEqual(['c', 'v'])
    expect(moveSection(s, 'c', -1)).toBe(s)
    s = deleteSection(s, 'c')
    expect(deleteSection(s, 'v')).toBe(s)
  })

  it('copies "Verse 1" to "Verse 2" at the end, and the copy edits independently', () => {
    let s = song()
    s = updateSection(s, 'v', (sec) => ({ ...sec, lyrics: '[G]la', bars: [{ div: 'whole', cells: ['G', '', '', '', '', '', '', ''] }] }))
    s = copySectionIn(s, 'v', 'v2')
    expect(s.sections.map((x) => x.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2'])
    const edited = updateSection(s, 'v2', (sec) => ({ ...sec, lyrics: '[C]new', bars: placeChord(sec.bars, '4/4', { bar: 0, slot: 0 }, 'C').bars }))
    expect(edited.sections[0].lyrics).toBe('[G]la')
    expect(edited.sections[0].bars[0].cells[0]).toBe('G')
    expect(edited.sections[2].bars[0].cells[0]).toBe('C')
  })
})

describe('bars', () => {
  it('shows six slots labelled 1 & 2 & 3 & for a 3/4 bar set to 1/8', () => {
    let s = addSection(changeTime(song(), '3/4'), 'Waltz', 'w')
    const { sec } = setBarDivision(s, s.sections[2], 0, 'eighth', 0)
    s = updateSection(s, 'w', () => sec)
    expect(s.sections[2].bars[0].cells).toHaveLength(6)
    expect(slotLabels(s.time, s.sections[2].bars[0].div)).toEqual(['1', '&', '2', '&', '3', '&'])
    // Bars written in 4/4 keep their 8 cells after the change, and show the same six slots
    expect(s.sections[0].bars[0].cells).toHaveLength(8)
  })

  it('changes 4/4 half → quarter → half and the hidden chords return', () => {
    const s = song()
    let sec: Section = { ...s.sections[0], bars: [{ div: 'half', cells: ['G', '', '', '', 'C', '', '', ''] }] }
    sec = setBarDivision(s, sec, 0, 'quarter', 0).sec
    sec = { ...sec, bars: placeChord(sec.bars, '4/4', { bar: 0, slot: 2 }, 'Em').bars }
    sec = setBarDivision(s, sec, 0, 'half', 2).sec
    expect(activeCells(sec.bars[0], '4/4').map((x) => x.chord)).toEqual(['G', 'C'])
    sec = setBarDivision(s, sec, 0, 'quarter', 0).sec
    expect(activeCells(sec.bars[0], '4/4').map((x) => x.chord)).toEqual(['G', 'Em', 'C'])
  })

  it('snaps the cursor when the division gets coarser', () => {
    const s = song()
    expect(setBarDivision(s, s.sections[0], 0, 'half', 6).slot).toBe(4)
  })

  it('clears, duplicates, adds and deletes bars', () => {
    let sec = song().sections[0]
    sec = { ...sec, bars: [{ div: 'eighth', cells: ['G', 'A', '', '', '', '', '', ''] }] }
    sec = clearCell(sec, 0, 1)
    expect(sec.bars[0].cells.slice(0, 2)).toEqual(['G', ''])
    sec = duplicateBar(sec, 0)
    expect(sec.bars).toHaveLength(2)
    sec.bars[1].cells[0] = 'D'
    expect(sec.bars[0].cells[0]).toBe('G')
    sec = addBar(sec, 8)
    expect(sec.bars).toHaveLength(3)
    sec = deleteBar(deleteBar(sec, 0, 8), 0, 8)
    expect(sec.bars).toHaveLength(1)
    expect(deleteBar(sec, 0, 8).bars).toEqual([newBar(8)])
  })
})

describe('phrases', () => {
  const whole = (...chords: string[]): Section => ({
    ...song().sections[0],
    bars: chords.map((c) => ({ div: 'whole' as const, cells: [c, '', '', '', '', '', '', ''] })),
  })
  const firsts = (sec: Section) => sec.bars.map((b) => b.cells[0])

  it('a new section starts with one phrase of four empty bars', () => {
    const sec = addSection(song(), 'Bridge', 'b').sections.at(-1)!
    expect(sec.bars).toEqual([newBar(8), newBar(8), newBar(8), newBar(8)])
    expect(phraseCount(sec)).toBe(1)
  })

  it('counts a short last group as a phrase', () => {
    expect(phraseCount(whole('G', 'C', 'D', 'G', 'Em'))).toBe(2)
    expect(phraseCount(whole())).toBe(1)
  })

  it('duplicates a phrase after itself as a deep copy', () => {
    const sec = duplicatePhrase(whole('G', 'C', 'D', 'G', 'Em', 'C', 'D', 'D'), 0, 8)
    expect(firsts(sec)).toEqual(['G', 'C', 'D', 'G', 'G', 'C', 'D', 'G', 'Em', 'C', 'D', 'D'])
    sec.bars[4].cells[0] = 'A'
    expect(sec.bars[0].cells[0]).toBe('G')
  })

  it('moves a phrase up or down, padding a short one to four bars', () => {
    const sec = whole('G', 'C', 'D', 'G', 'Em', 'C')
    expect(firsts(movePhrase(sec, 1, -1, 8))).toEqual(['Em', 'C', '', '', 'G', 'C', 'D', 'G'])
    expect(firsts(movePhrase(sec, 0, 1, 8))).toEqual(['Em', 'C', '', '', 'G', 'C', 'D', 'G'])
    expect(movePhrase(sec, 0, -1, 8)).toBe(sec)
    expect(movePhrase(sec, 1, 1, 8)).toBe(sec)
  })

  it('adds and deletes phrases, emptying the last one instead of removing it', () => {
    let sec = addPhrase(whole('G', 'C'), 8)
    expect(firsts(sec)).toEqual(['G', 'C', '', '', '', '', '', ''])
    sec = deletePhrase(sec, 0, 8)
    expect(sec.bars).toHaveLength(4)
    expect(deletePhrase(whole('G'), 0, 8).bars).toEqual([newBar(8), newBar(8), newBar(8), newBar(8)])
  })
})

describe('hand-edited tab', () => {
  it('cleans cells to digits or x, two characters at most', () => {
    expect(cleanTabCell('1a2b3')).toBe('12')
    expect(cleanTabCell('X')).toBe('x')
  })

  it('edits cells and adds and removes columns', () => {
    let sec = setHandTab(song().sections[0], 'ukulele', [['', '', '', '']])
    sec = setTabCell(sec, 'ukulele', 0, 3, '5')
    expect(sec.tab.ukulele?.cols).toEqual([['', '', '', '5']])
    expect(sec.tab.guitar).toBeNull()
    sec = addTabColumns(sec, 'ukulele', 8, 4)
    expect(sec.tab.ukulele?.cols).toHaveLength(9)
    sec = removeTabColumn(sec, 'ukulele')
    expect(sec.tab.ukulele?.cols).toHaveLength(8)
    sec = setHandTab(sec, 'ukulele', [['1', '', '', '']])
    expect(removeTabColumn(sec, 'ukulele')).toBe(sec)
    expect(setHandTab(sec, 'ukulele', null).tab.ukulele).toBeNull()
  })
})

describe('song fields', () => {
  it('parses tags', () => {
    expect(parseTags('folk, easy,, Folk , easy')).toEqual(['folk', 'easy', 'Folk'])
    expect(parseTags('  ')).toEqual([])
  })

  it('cleans the year', () => {
    expect(cleanYear('c. 1971!')).toBe('1971')
    expect(cleanYear('197123')).toBe('1971')
  })
})
