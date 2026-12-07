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

  it('stores only custom chord shapes', async () => {
    const store = memoryStore()
    const db = createLocalStorageAdapter(store)
    const lib = fullLibrary({ guitar: {}, ukulele: {} })
    lib.ukulele.Am7 = [0, 0, 0, 0]
    await db.saveChords(lib)
    expect(await db.loadChords()).toEqual({ guitar: {}, ukulele: { Am7: [0, 0, 0, 0] } })
    expect(JSON.parse(store.getItem(PREFIX + 'chords')!)).toEqual({ guitar: {}, ukulele: { Am7: [0, 0, 0, 0] } })
  })

  it('returns an empty chord set when nothing is stored', async () => {
    expect(await createLocalStorageAdapter(memoryStore()).loadChords()).toEqual({ guitar: {}, ukulele: {} })
  })
})
