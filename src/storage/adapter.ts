import type { CustomChords, Song } from '../model/types.ts'

/**
 * The only way the app reads and writes songs and chords.
 * Methods are async so a File System Access adapter (a repo folder on disk) can drop in later.
 *
 * Adapters store songs exactly as given. Callers set `updated` with `stampUpdated`
 * so it changes only when content changes.
 */
export interface StorageAdapter {
  /** Every stored song, migrated, sorted by title then id. Unreadable entries are skipped. */
  listSongs(): Promise<Song[]>
  /** One song by id, migrated, or null if there is none. */
  loadSong(id: string): Promise<Song | null>
  saveSong(song: Song): Promise<void>
  deleteSong(id: string): Promise<void>
  /** Custom voicing lists (added or changed chords) and barre choices. Merge with `fullLibrary` for display. */
  loadChords(): Promise<CustomChords>
  /** Stores only what differs from the seeded voicings and automatic barres. */
  saveChords(chords: CustomChords): Promise<void>
}

export const bySongTitle = (a: Song, b: Song): number =>
  a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
