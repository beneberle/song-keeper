import { describe, expect, it } from 'vitest'
import fixture from '../../reference/prototype-export.json'
import { newBar } from '../model/bars.ts'
import { migrateSong } from '../model/migrate.ts'
import { newSong } from '../model/songs.ts'
import { fullLibrary } from './serialize.ts'
import { PREFIX, createLocalStorageAdapter, memoryStore } from './localStorage.ts'

const song = migrateSong(fixture.songs[0])

describe('localStorage adapter', () => {
  it('saves, loads, lists and deletes songs', async () => {
    const store = memoryStore()
    const db = createLocalStorageAdapter(store)
    const b = { ...newSong(5, 'b'), title: 'Apple' }
    await db.saveSong(song)
    await db.saveSong(b)
    expect(await db.loadSong(song.id)).toEqual(song)
    expect((await db.listSongs()).map((s) => s.title)).toEqual(['Apple', 'Lantern on the Porch'])
    await db.deleteSong('b')
    expect(await db.loadSong('b')).toBeNull()
    expect(await db.listSongs()).toHaveLength(1)
  })

  it('keeps trailing empty bars in the working copy', async () => {
    const db = createLocalStorageAdapter(memoryStore())
    const s = structuredClone(song)
    s.sections[0].bars.push(newBar(6))
    await db.saveSong(s)
    expect((await db.loadSong(s.id))?.sections[0].bars).toHaveLength(5)
  })

  it('migrates songs on read and skips unreadable entries', async () => {
    const store = memoryStore()
    store.setItem(PREFIX + 'song/old', JSON.stringify({ id: 'old', title: 'Old', sections: [{ id: 'v', progression: ['G'] }] }))
    store.setItem(PREFIX + 'song/bad', '{not json')
    store.setItem('other-app', 'x')
    const db = createLocalStorageAdapter(store)
    const list = await db.listSongs()
    expect(list.map((s) => s.id)).toEqual(['old'])
    expect(list[0]).toMatchObject({ schema: 1, time: '4/4', lyricChords: true })
    expect(await db.loadSong('bad')).toBeNull()
  })

  it('stores only custom voicing lists', async () => {
    const store = memoryStore()
    const db = createLocalStorageAdapter(store)
    const lib = fullLibrary({ guitar: {}, ukulele: {} })
    lib.ukulele.Am7b9 = [[0, 0, 0, 0]]
    await db.saveChords({ voicings: lib, barres: { '1 3 3 2 1 1': [] } })
    expect(await db.loadChords()).toEqual({ voicings: { guitar: {}, ukulele: { Am7b9: [[0, 0, 0, 0]] } }, barres: { '1 3 3 2 1 1': [] } })
    expect(JSON.parse(store.getItem(PREFIX + 'chords')!)).toEqual({
      schema: 2,
      guitar: {},
      ukulele: { Am7b9: [[0, 0, 0, 0]] },
      barres: { '1 3 3 2 1 1': [] },
    })
  })

  it('upgrades a stored single-shape chord to a primary ahead of the seeded voicings', async () => {
    const store = memoryStore()
    store.setItem(PREFIX + 'chords', JSON.stringify({ guitar: { C: [-1, 3, 5, 5, 5, 3] }, ukulele: {} }))
    const c = await createLocalStorageAdapter(store).loadChords()
    expect(c.voicings.guitar.C[0]).toEqual([-1, 3, 5, 5, 5, 3])
    expect(c.voicings.guitar.C.length).toBeGreaterThan(1)
  })

  it('returns an empty chord set when nothing is stored', async () => {
    expect(await createLocalStorageAdapter(memoryStore()).loadChords()).toEqual({ voicings: { guitar: {}, ukulele: {} }, barres: {} })
  })
})
