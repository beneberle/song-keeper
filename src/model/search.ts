import type { Song } from './types.ts'

export interface SongFilter {
  /** Free text matched against title, artist, year, tags and lyrics (without chord markers). */
  query: string
  /** Only songs with this tag; '' for any. */
  tag: string
  favoritesOnly: boolean
}

const haystack = (s: Song): string =>
  [s.title, s.artist, s.year, s.tags.join(' '), ...s.sections.map((x) => x.lyrics.replace(/\[[^\]]*\]/g, ''))]
    .join(' ')
    .toLowerCase()

/** Songs matching the filter, favorites first, then by title. */
export function filterSongs(songs: readonly Song[], f: SongFilter): Song[] {
  const q = f.query.trim().toLowerCase()
  return songs
    .filter((s) => (!f.favoritesOnly || s.favorite) && (!f.tag || s.tags.includes(f.tag)) && (!q || haystack(s).includes(q)))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title))
}

/** Every tag used, sorted. */
export const allTags = (songs: readonly Song[]): string[] => [...new Set(songs.flatMap((s) => s.tags))].sort()
