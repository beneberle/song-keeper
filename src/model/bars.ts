import { chordDisplay } from '../theory/chords.ts'
import type { Bar, Division, Section, TimeSig } from './types.ts'

export interface TimeInfo {
  /** Eighth-note slots per bar. */
  slots: number
  /** Slots per beat: 2, or 3 in compound time. */
  step: number
  compound: boolean
}

export const TIMES: Readonly<Record<TimeSig, TimeInfo>> = {
  '4/4': { slots: 8, step: 2, compound: false },
  '3/4': { slots: 6, step: 2, compound: false },
  '2/4': { slots: 4, step: 2, compound: false },
  '6/8': { slots: 6, step: 3, compound: true },
}

export const TIME_SIGS = Object.keys(TIMES) as TimeSig[]

export const isTimeSig = (v: unknown): v is TimeSig => typeof v === 'string' && Object.hasOwn(TIMES, v)

export const slotsOf = (time: TimeSig): number => TIMES[time].slots
export const stepOf = (time: TimeSig): number => TIMES[time].step

/** Divisions offered for a time signature. Half notes exist only in 4/4. */
export const allowedDivs = (time: TimeSig): Division[] =>
  time === '4/4' ? ['whole', 'half', 'quarter', 'eighth'] : ['whole', 'quarter', 'eighth']

/** Short button label for a division. */
export function divLabel(time: TimeSig, d: Division): string {
  if (d === 'whole') return 'Whole'
  if (d === 'half') return '1/2'
  if (d === 'quarter') return time === '6/8' ? 'Dotted 1/4' : '1/4'
  return '1/8'
}

const DIV_NAMES: Record<Division, string> = {
  whole: 'Whole bar',
  half: 'Half notes',
  quarter: 'Quarter notes',
  eighth: '8th notes',
}

/** Long name for a division, e.g. for a tooltip or the bar info line. */
export const divName = (time: TimeSig, d: Division): string =>
  d === 'quarter' && time === '6/8' ? 'Dotted quarter notes' : DIV_NAMES[d]

/** Slots between usable cells for a division. */
export function unitOf(time: TimeSig, div: Division): number {
  switch (div) {
    case 'whole':
      return slotsOf(time)
    case 'half':
      return 4
    case 'quarter':
      return stepOf(time)
    case 'eighth':
      return 1
  }
}

/** Number of cells the division shows, used as the slot-count hint. */
export const visibleSlots = (time: TimeSig, div: Division): number => Math.ceil(slotsOf(time) / unitOf(time, div))

/** Indices of the slots a division uses. */
export function usedSlots(time: TimeSig, div: Division): number[] {
  const out: number[] = []
  for (let i = 0, u = unitOf(time, div); i < slotsOf(time); i += u) out.push(i)
  return out
}

/** Count labels for each used slot: `1 & 2 & 3 &` in simple time, `1 2 3 4 5 6` in 6/8. */
export function slotLabels(time: TimeSig, div: Division): string[] {
  const { compound } = TIMES[time]
  return usedSlots(time, div).map((i) => (compound ? String(i + 1) : i % 2 === 0 ? String(i / 2 + 1) : '&'))
}

export const newBar = (slots: number, div: Division = 'whole'): Bar => ({ div, cells: new Array<string>(slots).fill('') })

/** One whole bar per chord. */
export const barsFrom = (chords: readonly string[], slots: number): Bar[] =>
  chords.map((c) => {
    const b = newBar(slots)
    b.cells[0] = c
    return b
  })

export interface ActiveCell {
  at: number
  chord: string
}

/** Chords that sound in a bar under its division. Hidden cells are ignored. */
export function activeCells(bar: Bar, time: TimeSig): ActiveCell[] {
  return usedSlots(time, bar.div).flatMap((at) => (bar.cells[at] ? [{ at, chord: bar.cells[at] }] : []))
}

/** Bars without trailing empty bars, as shown in the song view and exports. */
export function trimBars(bars: readonly Bar[], time: TimeSig): Bar[] {
  const b = bars.slice()
  while (b.length && !activeCells(b[b.length - 1], time).length) b.pop()
  return b
}

/** All chords played in a section's bars, in order, with repeats. */
export const sectionChords = (sec: Section, time: TimeSig): string[] =>
  trimBars(sec.bars, time).flatMap((b) => activeCells(b, time).map((x) => x.chord))

/** Chord names shown in each bar, transposed by `steps`, without trailing empty bars. An empty bar is `[]`. */
export const barChords = (sec: Section, time: TimeSig, steps: number): string[][] =>
  trimBars(sec.bars, time).map((b) => activeCells(b, time).map((x) => chordDisplay(x.chord, steps).name))

/** One-line progression, e.g. `G | Em | C D | –`, transposed by `steps`. */
export const barsText = (sec: Section, time: TimeSig, steps: number): string =>
  barChords(sec, time, steps)
    .map((names) => names.join(' ') || '–')
    .join(' | ')

/** Pad cells for a time signature and fix a division it does not allow. Never truncates. */
export function fitBar(bar: Bar, time: TimeSig): Bar {
  const n = slotsOf(time)
  const cells = bar.cells.length >= n ? bar.cells.slice() : [...bar.cells, ...new Array<string>(n - bar.cells.length).fill('')]
  const div = allowedDivs(time).includes(bar.div) ? bar.div : 'eighth'
  return { div, cells }
}

/** Change a bar's division. Hidden cells are kept, so switching back restores them. */
export const setDivision = (bar: Bar, div: Division): Bar => ({ div, cells: bar.cells.slice() })

/** Snap a slot to the start of its unit under a division, e.g. after the division changes. */
export const snapSlot = (time: TimeSig, div: Division, slot: number): number => slot - (slot % unitOf(time, div))

/**
 * Where the chord starting at slot `from` can be moved to within its bar: from one cell after the chord
 * before it (or the bar's start) to one cell before the chord after it (or the bar's last cell).
 * Moving it lengthens the chord before and shortens this one, or the reverse. Null when the bar is
 * whole, the slot is hidden or empty, or the chord starts the bar (slot 0 always starts a chord).
 */
export function chordRange(bar: Bar, time: TimeSig, from: number): { min: number; max: number } | null {
  if (bar.div === 'whole' || from === 0 || !bar.cells[from] || !usedSlots(time, bar.div).includes(from)) return null
  const u = unitOf(time, bar.div)
  const at = activeCells(bar, time).map((a) => a.at)
  const prev = at.filter((s) => s < from).pop()
  const next = at.find((s) => s > from)
  return { min: prev === undefined ? 0 : prev + u, max: next === undefined ? slotsOf(time) - u : next - u }
}

/** Move the chord starting at `from` to start at `to`, if `to` is a shown cell within `chordRange`. Else the bar is unchanged. */
export function moveChord(bar: Bar, time: TimeSig, from: number, to: number): Bar {
  const r = chordRange(bar, time, from)
  if (!r || to === from || to < r.min || to > r.max || !usedSlots(time, bar.div).includes(to)) return bar
  const cells = bar.cells.slice()
  cells[to] = cells[from]
  cells[from] = ''
  return { div: bar.div, cells }
}

/** Editor cursor: a bar index and a slot within it. */
export interface Cursor {
  bar: number
  slot: number
}

/**
 * Put a chord at the cursor and advance it by max(unit, beat) slots, then to the next bar,
 * appending an empty bar if needed. With no cursor, use the first empty whole bar, or append one.
 */
export function placeChord(
  bars: readonly Bar[],
  time: TimeSig,
  cursor: Cursor | null,
  chord: string,
): { bars: Bar[]; cursor: Cursor } {
  const n = slotsOf(time)
  const out = bars.map((b) => ({ div: b.div, cells: b.cells.slice() }))
  let at = cursor && out[cursor.bar] ? cursor : null
  if (!at) {
    let bi = out.findIndex((b) => !b.cells[0] && b.div === 'whole')
    if (bi < 0) {
      out.push(newBar(n))
      bi = out.length - 1
    }
    at = { bar: bi, slot: 0 }
  }
  const bar = out[at.bar]
  bar.cells[at.slot] = chord
  const next = at.slot + Math.max(unitOf(time, bar.div), stepOf(time))
  if (next < n) return { bars: out, cursor: { bar: at.bar, slot: next } }
  if (at.bar + 1 >= out.length) out.push(newBar(n))
  return { bars: out, cursor: { bar: at.bar + 1, slot: 0 } }
}

/** The cells a bar shows, in order: slot 0 for a whole bar, else the slots its division uses. */
export const shownSlots = (time: TimeSig, div: Division): number[] => (div === 'whole' ? [0] : usedSlots(time, div))

/**
 * Where a key press moves the cursor: Left/Right to the previous or next cell across bars,
 * Up/Down to the same slot in the previous or next bar (its first cell if that slot is hidden),
 * Home/End to the first or last cell of the section. Null if the key does not move it.
 */
export function moveCursor(sec: Section, time: TimeSig, from: Cursor, key: string): Cursor | null {
  const cells = sec.bars.flatMap((b, bar) => shownSlots(time, b.div).map((slot) => ({ bar, slot })))
  if (!cells.length) return null
  const at = Math.max(0, cells.findIndex((c) => c.bar === from.bar && c.slot === from.slot))
  const toBar = (bar: number): Cursor | null => {
    if (bar < 0 || bar >= sec.bars.length) return null
    const slots = shownSlots(time, sec.bars[bar].div)
    return { bar, slot: slots.includes(from.slot) ? from.slot : slots[0] }
  }
  switch (key) {
    case 'ArrowLeft':
      return at > 0 ? cells[at - 1] : null
    case 'ArrowRight':
      return at < cells.length - 1 ? cells[at + 1] : null
    case 'ArrowUp':
      return toBar(from.bar - 1)
    case 'ArrowDown':
      return toBar(from.bar + 1)
    case 'Home':
      return cells[0]
    case 'End':
      return cells[cells.length - 1]
    default:
      return null
  }
}
