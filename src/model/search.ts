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

/**
 * Existing tags to offer while typing a tag: those not already chosen that contain the text (case ignored),
 * the ones starting with it first, each part sorted. Empty text offers them all.
 */
export function suggestTags(known: readonly string[], chosen: readonly string[], text: string, max = 8): string[] {
  const q = text.trim().toLowerCase()
  const taken = new Set(chosen.map((t) => t.toLowerCase()))
  const open = [...new Set(known)].filter((t) => !taken.has(t.toLowerCase()) && t.toLowerCase().includes(q)).sort()
  const starts = open.filter((t) => t.toLowerCase().startsWith(q))
  return [...starts, ...open.filter((t) => !t.toLowerCase().startsWith(q))].slice(0, max)
}

/** Heading of the group for songs with no tags. */
export const UNTAGGED = 'Everything Else...'

export interface TagGroup {
  tag: string
  songs: Song[]
}

/** Favorites first, then oldest first; songs without a year after the dated ones; same year by title. */
export const byYear = (a: Song, b: Song): number =>
  Number(b.favorite) - Number(a.favorite) ||
  Number(!a.year) - Number(!b.year) ||
  a.year.localeCompare(b.year) ||
  a.title.localeCompare(b.title)

/**
 * Songs grouped under each tag, tags sorted, then the untagged songs under UNTAGGED. A song with several tags
 * is listed under each. Each group has favorites first, then year order (`byYear`). With `only`, just that tag's group.
 */
export function groupByTag(songs: readonly Song[], only = ''): TagGroup[] {
  const tags = only ? [only] : allTags(songs)
  const pick = (keep: (s: Song) => boolean) => songs.filter(keep).sort(byYear)
  const groups = tags.map((tag) => ({ tag, songs: pick((s) => s.tags.includes(tag)) }))
  if (!only) groups.push({ tag: UNTAGGED, songs: pick((s) => s.tags.length === 0) })
  return groups.filter((g) => g.songs.length > 0)
}
