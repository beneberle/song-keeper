import { barsText } from './bars.ts'
import { expandRepeats } from './repeats.ts'
import type { Song } from './types.ts'

/**
 * A ChordPro file for a song, in its authored key: title, artist, year, time, key and capo
 * directives, then each section as a comment with its bar progression and its lyrics. Repeats are written out in full.
 */
export function toChordPro(song: Song): string {
  const s = expandRepeats(song)
  const lines = [`{title: ${s.title}}`]
  if (s.artist) lines.push(`{artist: ${s.artist}}`)
  if (s.year) lines.push(`{year: ${s.year}}`)
  lines.push(`{time: ${s.time}}`)
  lines.push(`{key: ${s.key}${s.mode === 'minor' ? 'm' : ''}}`)
  if (s.capo) lines.push(`{capo: ${s.capo}}`)
  for (const sec of s.sections) {
    lines.push('', `{comment: ${sec.name}}`)
    const bars = barsText(sec, s.time, 0)
    if (bars) lines.push(`{comment: Bars: ${bars}}`)
    if (sec.lyrics.trim()) lines.push(sec.lyrics.replace(/\s+$/, ''))
  }
  return lines.join('\n') + '\n'
}

/** A file name stem for exports, from the title. Keeps spaces; drops characters file systems dislike. */
export const fileStem = (title: string): string => title.replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'song'
