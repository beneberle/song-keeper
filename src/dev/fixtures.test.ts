import { describe, expect, it } from 'vitest'
import { allowedDivs, slotsOf, TIME_SIGS } from '../model/bars.ts'
import { groupByTag, UNTAGGED } from '../model/search.ts'
import { PATTERNS } from '../model/types.ts'
import { canonicalSong, parseSong, serializeSong, slugify } from '../storage/serialize.ts'
import { createLocalStorageAdapter, memoryStore, PREFIX, SEEDED_KEY } from '../storage/localStorage.ts'
import { fixtureSongs } from './fixtures.ts'
import { seedFixtures } from './seed.ts'

const songs = fixtureSongs()

describe('fixture songs', () => {
  it('are ten songs with unique ids and slugs', () => {
    expect(songs).toHaveLength(10)
    expect(new Set(songs.map((s) => s.id)).size).toBe(10)
    expect(new Set(songs.map((s) => slugify(s.title))).size).toBe(10)
  })

  it('are the same on every call', () => {
    expect(fixtureSongs().map(serializeSong)).toEqual(songs.map(serializeSong))
  })

  it('group under Bluegrass, Cajun, Country, Rock and Everything Else', () => {
    expect(groupByTag(songs).map((g) => g.tag)).toEqual(['Bluegrass', 'Cajun', 'Country', 'Rock', UNTAGGED])
  })

  // The guard that keeps fixtures in step with the model: a migration or serializer change that
  // alters a fixture fails here, and the fixture should be updated to the new shape.
  it.each(songs.map((s) => [s.id, s] as const))('%s survives a save and load unchanged', (_, s) => {
    expect(parseSong(JSON.stringify(canonicalSong(s, { trim: false })))).toEqual(s)
    expect(parseSong(serializeSong(s))).toEqual(s)
  })

  it.each(songs.map((s) => [s.id, s] as const))('%s has well-formed bars and repeats', (_, s) => {
    const ids = new Set(s.sections.map((x) => x.id))
    expect(ids.size).toBe(s.sections.length)
    for (const sec of s.sections) {
      if (sec.repeatOf) {
        const of = s.sections.find((x) => x.id === sec.repeatOf)
        expect(of && !of.repeatOf).toBe(true)
        continue
      }
      for (const b of sec.bars) {
        expect(b.cells.length).toBe(slotsOf(s.time))
        expect(allowedDivs(s.time)).toContain(b.div)
      }
    }
  })

  // When a feature adds a field or option, add a case here and a fixture that uses it.
  it('cover the options of the data model', () => {
    const sections = songs.flatMap((s) => s.sections)
    const bars = sections.flatMap((x) => x.bars)
    expect(new Set(songs.map((s) => s.time))).toEqual(new Set(TIME_SIGS))
    expect(new Set(bars.map((b) => b.div))).toEqual(new Set(['whole', 'half', 'quarter', 'eighth']))
    expect(new Set(songs.map((s) => s.mode))).toEqual(new Set(['major', 'minor']))
    expect(new Set(songs.map((s) => s.instrument))).toEqual(new Set(['guitar', 'ukulele']))
    expect(new Set(sections.filter((x) => !x.repeatOf).map((x) => x.pattern))).toEqual(new Set(PATTERNS))
    expect(new Set(songs.map((s) => s.lyricChords))).toEqual(new Set([true, false]))
    expect(new Set(songs.map((s) => s.tablature))).toEqual(new Set([true, false]))
    expect(new Set(songs.map((s) => s.favorite))).toEqual(new Set([true, false]))
    expect(songs.some((s) => s.capo > 0)).toBe(true)
    expect(songs.some((s) => s.transpose !== 0)).toBe(true)
    expect(songs.some((s) => s.year === '')).toBe(true)
    expect(songs.some((s) => s.voicings?.guitar && Object.keys(s.voicings.guitar).length)).toBe(true)
    expect(songs.some((s) => s.voicings?.ukulele && Object.keys(s.voicings.ukulele).length)).toBe(true)
    expect(sections.some((x) => x.repeatOf && !x.lyrics)).toBe(true)
    expect(sections.some((x) => x.repeatOf && x.lyrics.trim())).toBe(true)
    expect(sections.some((x) => x.tab.guitar)).toBe(true)
    expect(bars.some((b) => b.cells.some((c) => c.includes('/')))).toBe(true)
  })
})

describe('seedFixtures', () => {
  it('replaces stored songs and custom chords, keeps other settings and marks first run done', async () => {
    const store = memoryStore()
    store.setItem(PREFIX + 'song/old', '{}')
    store.setItem(PREFIX + 'chords', '{}')
    store.setItem(PREFIX + 'theme', 'dark')
    expect(await seedFixtures(store)).toBe(10)
    expect(store.getItem(PREFIX + 'song/old')).toBeNull()
    expect(store.getItem(PREFIX + 'chords')).toBeNull()
    expect(store.getItem(PREFIX + 'theme')).toBe('dark')
    expect(store.getItem(SEEDED_KEY)).toBe('1')
    const listed = await createLocalStorageAdapter(store).listSongs()
    expect(listed.map((s) => s.id).sort()).toEqual(songs.map((s) => s.id).sort())
  })
})
