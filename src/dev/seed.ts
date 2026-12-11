import { createLocalStorageAdapter, PREFIX, SEEDED_KEY, type KeyValueStore } from '../storage/localStorage.ts'
import { fixtureSongs } from './fixtures.ts'

/**
 * Replace the local songbook with the fixture songs: every stored song and the custom chords are removed,
 * then the fixtures are saved. Other local settings (theme and so on) are kept. Marks first run as done so
 * the sample song is not added on top.
 */
export async function seedFixtures(store: KeyValueStore): Promise<number> {
  const drop: string[] = []
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (k?.startsWith(PREFIX + 'song/') || k === PREFIX + 'chords') drop.push(k)
  }
  drop.forEach((k) => store.removeItem(k))
  const adapter = createLocalStorageAdapter(store)
  const songs = fixtureSongs()
  for (const s of songs) await adapter.saveSong(s)
  store.setItem(SEEDED_KEY, '1')
  return songs.length
}
