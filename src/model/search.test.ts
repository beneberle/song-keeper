import { describe, expect, it } from 'vitest'
import { migrateSong } from './migrate.ts'
import { sampleSong } from './sample.ts'
import { allTags, filterSongs } from './search.ts'

const songs = [
  sampleSong(1),
  migrateSong({ id: 'b', title: 'Blue Road', artist: 'Ana', year: '1999', tags: ['folk'], sections: [{ id: 's', lyrics: '[Am]down the [G]river' }] }),
  migrateSong({ id: 'c', title: 'Apple', favorite: false, tags: ['folk', 'easy'] }),
]
const titles = (q: string, tag = '', favoritesOnly = false) => filterSongs(songs, { query: q, tag, favoritesOnly }).map((s) => s.title)

describe('filterSongs', () => {
  it('sorts favorites first, then by title', () => {
    expect(titles('')).toEqual(['Morning Light', 'Apple', 'Blue Road'])
  })

  it.each([
    ['blue', ['Blue Road']],
    ['ANA', ['Blue Road']],
    ['1999', ['Blue Road']],
    ['folk', ['Apple', 'Blue Road']],
    ['down the river', ['Blue Road']],
    ['[am]', []], // chord markers are not searched
    ['coffee', ['Morning Light']],
  ])('finds %j', (q, expected) => {
    expect(titles(q)).toEqual(expected)
  })

  it('filters by tag and favorites', () => {
    expect(titles('', 'easy')).toEqual(['Morning Light', 'Apple'])
    expect(titles('', '', true)).toEqual(['Morning Light'])
  })
})

describe('allTags', () => {
  it('lists each tag once, sorted', () => {
    expect(allTags(songs)).toEqual(['easy', 'folk', 'sample'])
  })
})

describe('sampleSong', () => {
  it('is already in the current schema', () => {
    expect(migrateSong(sampleSong(5))).toEqual(sampleSong(5))
  })
})
