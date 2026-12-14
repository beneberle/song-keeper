import { newBar, slotsOf } from './bars.ts'
import { uid } from './songs.ts'
import type { Section, Song, TimeSig } from './types.ts'

/**
 * Repeat sections. A repeat points at another section of the same song with `repeatOf` and plays
 * that section's bars, pattern and tab. Its lyrics are its own when it has some (a second verse to the
 * same chords), else the original's (a chorus sung again). It keeps its own id, name and lyrics; its
 * other fields are empty placeholders, and song files write just `id`, `name`, `repeatOf` and any lyrics.
 */

export const isRepeat = (sec: Section): boolean => Boolean(sec.repeatOf)

/** True for a repeat that sings its own lyrics instead of its original's. */
export const hasOwnLyrics = (sec: Section): boolean => Boolean(sec.repeatOf && sec.lyrics.trim())

/** An empty section body, as repeats carry in memory. */
function placeholder(sec: Section, repeatOf: string, time: TimeSig, lyrics = ''): Section {
  return {
    id: sec.id,
    name: sec.name,
    repeatOf,
    bars: [newBar(slotsOf(time))],
    lyrics,
    pattern: 'arpeggio',
    tab: { guitar: null, ukulele: null },
  }
}

/** The section that holds the content `sec` plays: itself, or the original it repeats. */
export function originalOf(song: Song, sec: Section): Section {
  if (!sec.repeatOf) return sec
  return song.sections.find((s) => s.id === sec.repeatOf && !s.repeatOf) ?? sec
}

/** The repeats of a section, in song order. */
export const repeatsOf = (song: Song, sid: string): Section[] => song.sections.filter((s) => s.repeatOf === sid)

/** A section with its original's content, keeping its own id, name and any own lyrics, and dropping `repeatOf`. */
export function resolveSection(song: Song, sec: Section): Section {
  if (!sec.repeatOf) return sec
  const { id, name } = sec
  const original = structuredClone(originalOf(song, sec))
  return { ...original, id, name, lyrics: hasOwnLyrics(sec) ? sec.lyrics : original.lyrics }
}

/** The song with every repeat written out in full, for ChordPro and the printable page. */
export const expandRepeats = (song: Song): Song =>
  song.sections.some(isRepeat) ? { ...song, sections: song.sections.map((s) => resolveSection(song, s)) } : song

export interface Occurrence {
  /** The section with its content resolved. */
  sec: Section
  /** False the first time this content plays in the song, true every later time. */
  repeat: boolean
  /** The name the content had the first time it played. */
  firstName: string
  /** Like `repeat`, for the lyrics alone: a repeat with its own lyrics sings them for the first time. */
  lyricsRepeat: boolean
  /** The name of the section that first sang these lyrics. */
  lyricsFirstName: string
}

/** Each section in song order, marking content already heard. A repeat placed before its original plays first. */
export function arrangement(song: Song): Occurrence[] {
  const first = new Map<string, string>()
  const firstLyrics = new Map<string, string>()
  return song.sections.map((s) => {
    const key = originalOf(song, s).id
    const firstName = first.get(key)
    if (firstName === undefined) first.set(key, s.name)
    const lyricsKey = hasOwnLyrics(s) ? s.id : key
    const lyricsFirstName = firstLyrics.get(lyricsKey)
    if (lyricsFirstName === undefined) firstLyrics.set(lyricsKey, s.name)
    return {
      sec: resolveSection(song, s),
      repeat: firstName !== undefined,
      firstName: firstName ?? s.name,
      lyricsRepeat: lyricsFirstName !== undefined,
      lyricsFirstName: lyricsFirstName ?? s.name,
    }
  })
}

/**
 * Point repeats straight at an original in the same list: chains collapse, and a repeat whose
 * original is missing (or only repeats lead back to itself) becomes an ordinary section with what it holds.
 */
export function normalizeRepeats(sections: Section[], time: TimeSig): Section[] {
  const byId = new Map(sections.map((s) => [s.id, s]))
  return sections.map((s) => {
    if (!s.repeatOf) return s
    const seen = new Set([s.id])
    let target = byId.get(s.repeatOf)
    while (target?.repeatOf && !seen.has(target.id)) {
      seen.add(target.id)
      target = byId.get(target.repeatOf)
    }
    if (!target || target.repeatOf || target.id === s.id) {
      const plain = { ...s }
      delete plain.repeatOf
      return plain
    }
    return placeholder(s, target.id, time, s.lyrics.trim() ? s.lyrics : '')
  })
}

/** Add a repeat of a section (or of the original, for a repeat) as the last section, under the original's name. */
export function repeatSectionIn(song: Song, sid: string, id: string = uid()): Song {
  const i = song.sections.findIndex((s) => s.id === sid)
  if (i < 0) return song
  const original = originalOf(song, song.sections[i])
  if (original.repeatOf) return song
  const rep = placeholder({ ...original, id }, original.id, song.time)
  return { ...song, sections: [...song.sections, rep] }
}

/** A repeat's own lyrics: set them, or clear them ('') to sing the original's again. */
export const setRepeatLyrics = (sec: Section, lyrics: string): Section => (sec.repeatOf ? { ...sec, lyrics } : sec)

/** Turn a repeat into an ordinary section holding a copy of its original's content (and its own lyrics, if any). */
export function unlinkSection(song: Song, sid: string): Song {
  return {
    ...song,
    sections: song.sections.map((s) => (s.id === sid && s.repeatOf ? resolveSection(song, s) : s)),
  }
}

/**
 * Remove a section. When it is an original with repeats, its first repeat takes over the content
 * (keeping its own id, name and lyrics) and the others repeat that one. When the heir has lyrics of its own,
 * the others that sang the removed section's lyrics keep them as their own. A song keeps at least one section.
 */
export function deleteSectionKeepingRepeats(song: Song, sid: string): Song {
  if (song.sections.length <= 1) return song
  const gone = song.sections.find((s) => s.id === sid)
  if (!gone) return song
  const heirs = gone.repeatOf ? [] : repeatsOf(song, sid)
  const heir = heirs[0]
  const sections = song.sections
    .filter((s) => s.id !== sid)
    .map((s) => {
      if (!heir) return s
      if (s.id === heir.id) return resolveSection(song, s)
      if (s.repeatOf === sid) {
        const lyrics = hasOwnLyrics(s) || !hasOwnLyrics(heir) ? s.lyrics : gone.lyrics
        return { ...s, repeatOf: heir.id, lyrics }
      }
      return s
    })
  return { ...song, sections }
}
