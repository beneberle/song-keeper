import { describe, expect, it } from 'vitest'
import { migrateSong } from './migrate.ts'
import { sampleSong } from './sample.ts'
import { allTags, filterSongs, groupByTag, suggestTags, UNTAGGED } from './search.ts'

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

describe('suggestTags', () => {
  const known = ['Rock', 'bluegrass', 'Cajun', 'folk rock', 'easy']
  it('offers unchosen tags containing the text, prefix matches first', () => {
    expect(suggestTags(known, [], 'ro')).toEqual(['Rock', 'folk rock'])
    expect(suggestTags(known, ['rock'], 'ro')).toEqual(['folk rock'])
  })
  it('offers every unchosen tag for empty text, up to the limit', () => {
    expect(suggestTags(known, ['easy'], ' ')).toEqual(['Cajun', 'Rock', 'bluegrass', 'folk rock'])
    expect(suggestTags(known, [], '', 2)).toEqual(['Cajun', 'Rock'])
  })
})

describe('sampleSong', () => {
  it('is already in the current schema', () => {
    expect(migrateSong(sampleSong(5))).toEqual(sampleSong(5))
  })
})

describe('groupByTag', () => {
  const untagged = migrateSong({ id: 'd', title: 'Drift', tags: [] })
  const older = migrateSong({ id: 'e', title: 'Zephyr', year: '1962', tags: ['folk'] })
  const all = filterSongs([...songs, untagged, older], { query: '', tag: '', favoritesOnly: false })
  const shape = (tag = '') => groupByTag(all, tag).map((g) => [g.tag, g.songs.map((s) => s.title)])

  it('lists each tag in order, songs under every tag they carry, untagged last', () => {
    expect(shape()).toEqual([
      ['easy', ['Morning Light', 'Apple']],
      ['folk', ['Zephyr', 'Blue Road', 'Apple']],
      ['sample', ['Morning Light']],
      [UNTAGGED, ['Drift']],
    ])
  })

  it('shows only the chosen tag when one is selected', () => {
    expect(shape('folk')).toEqual([['folk', ['Zephyr', 'Blue Road', 'Apple']]])
  })

  it('orders each group by year, oldest first, songs without a year last', () => {
    // Zephyr 1962 before Blue Road 1999, though the input puts titles first.
    expect(shape('folk')[0][1]).toEqual(['Zephyr', 'Blue Road', 'Apple'])
  })

  it('keeps favorites at the top of each group, in year order among themselves', () => {
    const fav = migrateSong({ id: 'f', title: 'Late Favorite', year: '2020', favorite: true, tags: ['folk'] })
    expect(groupByTag([...all, fav], 'folk')[0].songs.map((s) => s.title)).toEqual(['Late Favorite', 'Zephyr', 'Blue Road', 'Apple'])
  })

  it('drops the untagged group when every song has a tag', () => {
    expect(groupByTag(songs).map((g) => g.tag)).not.toContain(UNTAGGED)
  })
})
