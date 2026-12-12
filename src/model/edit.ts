import { moveChord, newBar, setDivision, slotsOf, snapSlot } from './bars.ts'
import { deleteSectionKeepingRepeats } from './repeats.ts'
import { duplicateSectionAt, newSection, uid } from './songs.ts'
import type { Bar, Division, Instrument, Section, Song, TimeSig } from './types.ts'

/** Pure editing operations used by the song editor. Each returns new objects. */

export function updateSection(song: Song, sid: string, fn: (sec: Section) => Section): Song {
  return { ...song, sections: song.sections.map((s) => (s.id === sid ? fn(s) : s)) }
}

export function addSection(song: Song, name: string, id: string = uid()): Song {
  return { ...song, sections: [...song.sections, newSection(name, song.time, id)] }
}

/** Copy a section and insert it after the original, named "Verse 2" and so on. */
export function copySectionIn(song: Song, sid: string, id: string = uid()): Song {
  const i = song.sections.findIndex((s) => s.id === sid)
  return i < 0 ? song : { ...song, sections: duplicateSectionAt(song.sections, i, id) }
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

/** Move where a chord starts within its bar (see `moveChord`). */
export function moveChordIn(sec: Section, time: TimeSig, bar: number, from: number, to: number): Section {
  const b = sec.bars[bar]
  if (!b) return sec
  const moved = moveChord(b, time, from, to)
  return moved === b ? sec : withBars(sec, sec.bars.map((x, i) => (i === bar ? moved : x)))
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
