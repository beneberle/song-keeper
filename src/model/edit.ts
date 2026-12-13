import { newBar, PHRASE, setDivision, slotsOf, snapSlot } from './bars.ts'
import { deleteSectionKeepingRepeats } from './repeats.ts'
import { copySection, newSection, uid } from './songs.ts'
import type { Bar, Division, Instrument, Section, Song } from './types.ts'

/** Pure editing operations used by the song editor. Each returns new objects. */

export function updateSection(song: Song, sid: string, fn: (sec: Section) => Section): Song {
  return { ...song, sections: song.sections.map((s) => (s.id === sid ? fn(s) : s)) }
}

export function addSection(song: Song, name: string, id: string = uid()): Song {
  return { ...song, sections: [...song.sections, newSection(name, song.time, id)] }
}

/** Copy a section and add it as the last section, named "Verse 2" and so on. */
export function copySectionIn(song: Song, sid: string, id: string = uid()): Song {
  const sec = song.sections.find((s) => s.id === sid)
  if (!sec) return song
  return { ...song, sections: [...song.sections, copySection(sec, song.sections.map((s) => s.name), id)] }
}

/** Move a section up (-1) or down (+1). Out-of-range moves change nothing. */
export function moveSection(song: Song, sid: string, dir: -1 | 1): Song {
  const i = song.sections.findIndex((s) => s.id === sid)
  const j = i + dir
  if (i < 0 || j < 0 || j >= song.sections.length) return song
  const sections = song.sections.slice()
  ;[sections[i], sections[j]] = [sections[j], sections[i]]
  return { ...song, sections }
}

/** Remove a section. A song keeps at least one. Repeats of a removed original keep its content. */
export const deleteSection = (song: Song, sid: string): Song => deleteSectionKeepingRepeats(song, sid)

const withBars = (sec: Section, bars: Bar[]): Section => ({ ...sec, bars })
const copyBar = (b: Bar): Bar => ({ div: b.div, cells: b.cells.slice() })

/** Set a bar's division, keeping hidden cells. Returns the cursor slot snapped to the new unit. */
export function setBarDivision(song: Song, sec: Section, bar: number, div: Division, slot: number): { sec: Section; slot: number } {
  const bars = sec.bars.map((b, i) => (i === bar ? setDivision(b, div) : b))
  return { sec: withBars(sec, bars), slot: snapSlot(song.time, div, slot) }
}

export function clearCell(sec: Section, bar: number, slot: number): Section {
  return withBars(
    sec,
    sec.bars.map((b, i) => (i === bar ? { div: b.div, cells: b.cells.map((c, j) => (j === slot ? '' : c)) } : b)),
  )
}

/** Insert a copy of a bar after it. */
export function duplicateBar(sec: Section, bar: number): Section {
  const bars = sec.bars.slice()
  bars.splice(bar + 1, 0, copyBar(sec.bars[bar]))
  return withBars(sec, bars)
}

/** Remove a bar; the last remaining bar is emptied instead. */
export function deleteBar(sec: Section, bar: number, slots: number): Section {
  if (sec.bars.length <= 1) return withBars(sec, [newBar(slots)])
  return withBars(
    sec,
    sec.bars.filter((_, i) => i !== bar),
  )
}

export const addBar = (sec: Section, slots: number): Section => withBars(sec, [...sec.bars, newBar(slots)])

// ---------- phrases: groups of PHRASE bars, edited as a unit ----------

/** How many phrases a section's bars make; a short last group counts as one. */
export const phraseCount = (sec: Section): number => Math.max(1, Math.ceil(sec.bars.length / PHRASE))

/** The bars of phrase `p`, copied and padded with empty bars to a full phrase. */
function phraseBars(sec: Section, p: number, slots: number): Bar[] {
  const bars = sec.bars.slice(p * PHRASE, (p + 1) * PHRASE).map(copyBar)
  while (bars.length < PHRASE) bars.push(newBar(slots))
  return bars
}

/** Split bars into phrases, padding a short last one so every phrase is whole. */
const phrases = (sec: Section, slots: number): Bar[][] =>
  Array.from({ length: phraseCount(sec) }, (_, p) => phraseBars(sec, p, slots))

/** Append a phrase of empty bars, after padding a short last phrase. */
export const addPhrase = (sec: Section, slots: number): Section =>
  withBars(sec, [...phrases(sec, slots).flat(), ...phraseBars({ ...sec, bars: [] }, 0, slots)])

/** Insert a copy of phrase `p` right after it. */
export function duplicatePhrase(sec: Section, p: number, slots: number): Section {
  const list = phrases(sec, slots)
  if (p < 0 || p >= list.length) return sec
  list.splice(p + 1, 0, list[p].map(copyBar))
  return withBars(sec, list.flat())
}

/** Swap phrase `p` with the one before (-1) or after (+1). Out-of-range moves change nothing. */
export function movePhrase(sec: Section, p: number, dir: -1 | 1, slots: number): Section {
  const list = phrases(sec, slots)
  const q = p + dir
  if (p < 0 || q < 0 || q >= list.length) return sec
  ;[list[p], list[q]] = [list[q], list[p]]
  return withBars(sec, list.flat())
}

/** Remove phrase `p`; the last remaining phrase is emptied instead. */
export function deletePhrase(sec: Section, p: number, slots: number): Section {
  const list = phrases(sec, slots)
  if (list.length <= 1) return withBars(sec, phraseBars({ ...sec, bars: [] }, 0, slots))
  return withBars(sec, list.filter((_, i) => i !== p).flat())
}

// ---------- hand-edited tab ----------

/** Keep a typed tab cell to digits or `x`, at most 2 characters. */
export const cleanTabCell = (v: string): string => v.replace(/[^0-9xX]/g, '').toLowerCase().slice(0, 2)

export function setHandTab(sec: Section, inst: Instrument, cols: string[][] | null): Section {
  return { ...sec, tab: { ...sec.tab, [inst]: cols ? { cols } : null } }
}

export function setTabCell(sec: Section, inst: Instrument, col: number, row: number, value: string): Section {
  const t = sec.tab[inst]
  if (!t) return sec
  const cols = t.cols.map((c, i) => (i === col ? c.map((v, r) => (r === row ? cleanTabCell(value) : v)) : c))
  return setHandTab(sec, inst, cols)
}

export function addTabColumns(sec: Section, inst: Instrument, count: number, strings: number): Section {
  const t = sec.tab[inst]
  if (!t) return sec
  return setHandTab(sec, inst, [...t.cols, ...Array.from({ length: count }, () => new Array<string>(strings).fill(''))])
}

/** Drop the last column, keeping at least one. */
export function removeTabColumn(sec: Section, inst: Instrument): Section {
  const t = sec.tab[inst]
  if (!t || t.cols.length <= 1) return sec
  return setHandTab(sec, inst, t.cols.slice(0, -1))
}

// ---------- song fields ----------

/** "folk, easy,, Folk " → ['folk', 'easy', 'Folk'] (trimmed, blanks and exact repeats removed). */
export const parseTags = (text: string): string[] => [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))]

/** Digits only, at most 4. */
export const cleanYear = (text: string): string => text.replace(/\D/g, '').slice(0, 4)

/** Slots per bar for the song, for new bars. */
export const songSlots = (song: Song): number => slotsOf(song.time)
