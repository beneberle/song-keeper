import type { Song } from '../model/types.ts'
import { bySongTitle, type StorageAdapter } from './adapter.ts'
import { canonicalSong, parseChords, parseSong, storedChords } from './serialize.ts'
import { emptyCustom, type CustomChords } from '../theory/library.ts'

/** The parts of the Web Storage API the adapter uses, so tests can pass an in-memory store. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export const PREFIX = 'pocket-songbook/'
/** Set once the first-run sample song has been added, so deleting every song does not bring it back. */
export const SEEDED_KEY = PREFIX + 'seeded'
const SONG_PREFIX = PREFIX + 'song/'
const CHORDS_KEY = PREFIX + 'chords'

/**
 * The browser working copy: one localStorage entry per song plus one for custom chords.
 * Songs keep their trailing empty bars here, so a bar added in the editor survives a reload;
 * song files and exports drop them.
 */
export function createLocalStorageAdapter(store: KeyValueStore = globalThis.localStorage): StorageAdapter {
  const readSong = (key: string): Song | null => {
    const text = store.getItem(key)
    if (text === null) return null
    try {
      return parseSong(text)
    } catch {
      return null
    }
  }

  return {
    async listSongs() {
      const keys: string[] = []
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i)
        if (k?.startsWith(SONG_PREFIX)) keys.push(k)
      }
      return keys
        .map(readSong)
        .filter((s): s is Song => s !== null)
        .sort(bySongTitle)
    },

    async loadSong(id) {
      return readSong(SONG_PREFIX + id)
    },

    async saveSong(song) {
      store.setItem(SONG_PREFIX + song.id, JSON.stringify(canonicalSong(song, { trim: false })))
    },

    async deleteSong(id) {
      store.removeItem(SONG_PREFIX + id)
    },

    async loadChords() {
      const text = store.getItem(CHORDS_KEY)
      if (!text) return emptyCustom()
      try {
        return parseChords(JSON.parse(text))
      } catch {
        return emptyCustom()
      }
    },

    async saveChords(chords: CustomChords) {
      store.setItem(CHORDS_KEY, storedChords(chords))
    },
  }
}

/** A Map-backed KeyValueStore, for tests and for running without localStorage. */
export function memoryStore(): KeyValueStore {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}
