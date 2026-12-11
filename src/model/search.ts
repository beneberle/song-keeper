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

/** Heading of the group for songs with no tags. */
export const UNTAGGED = 'Everything Else...'

export interface TagGroup {
  tag: string
  songs: Song[]
}

/**
 * Songs grouped under each tag, tags sorted, then the untagged songs under UNTAGGED. A song with several tags
 * is listed under each. Order within a group is the input order. With `only`, just that tag's group.
 */
export function groupByTag(songs: readonly Song[], only = ''): TagGroup[] {
  const tags = only ? [only] : allTags(songs)
  const groups = tags.map((tag) => ({ tag, songs: songs.filter((s) => s.tags.includes(tag)) }))
  if (!only) groups.push({ tag: UNTAGGED, songs: songs.filter((s) => s.tags.length === 0) })
  return groups.filter((g) => g.songs.length > 0)
}
