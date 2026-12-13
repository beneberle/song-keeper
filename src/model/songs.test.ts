import { describe, expect, it } from 'vitest'
import { migrateSong } from './migrate.ts'
import { newSong, nextSectionName } from './songs.ts'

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

describe('newSong', () => {
  it('creates a valid song that migration leaves alone', () => {
    const s = newSong(123, 'id1')
    expect(migrateSong(s)).toEqual(s)
  })
})
