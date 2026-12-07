import { describe, expect, it } from 'vitest'
import { migrateSong } from './migrate.ts'
import { duplicateSectionAt, newSong, nextSectionName } from './songs.ts'

describe('nextSectionName', () => {
  it.each([
    ['Verse 1', [], 'Verse 2'],
    ['Verse', [], 'Verse 2'],
    ['Verse 1', ['Verse 1', 'Verse 2'], 'Verse 3'],
    ['Chorus', ['Chorus', 'Chorus 2'], 'Chorus 3'],
    ['Part 9 ', [], 'Part 10'],
  ])('%j with %j taken → %j', (name, taken, expected) => {
    expect(nextSectionName(name, taken)).toBe(expected)
  })
})

describe('duplicateSectionAt', () => {
  it('inserts a deep copy after the original that can be edited on its own', () => {
    const song = migrateSong({
      id: 'a',
      sections: [
        { id: 'v1', name: 'Verse 1', lyrics: '[G]Hi', bars: [{ div: 'whole', cells: ['G'] }] },
        { id: 'c', name: 'Chorus' },
      ],
    })
    const sections = duplicateSectionAt(song.sections, 0, 'copy')
    expect(sections.map((s) => s.name)).toEqual(['Verse 1', 'Verse 2', 'Chorus'])
    expect(sections[1].id).toBe('copy')

    sections[1].bars[0].cells[0] = 'C'
    sections[1].lyrics = '[C]Bye'
    expect(song.sections[0].bars[0].cells[0]).toBe('G')
    expect(song.sections[0].lyrics).toBe('[G]Hi')
  })
})

describe('newSong', () => {
  it('creates a valid song that migration leaves alone', () => {
    const s = newSong(123, 'id1')
    expect(migrateSong(s)).toEqual(s)
  })
})
