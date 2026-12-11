import { chordDisplay, mod12, parseChord } from '../theory/chords.ts'
import { OPEN_PITCH, stringCount, type Instrument, type Shape } from '../theory/tuning.ts'
import { slotsOf, stepOf, trimBars, unitOf } from './bars.ts'
import type { Bar, Pattern, Section, TimeSig } from './types.ts'

/** Looks up a shape by chord-library key, or null when the library has none. */
/** A chord's shape by library key (no bass) and its name as shown (with any bass). */
export type ShapeLookup = (key: string, name: string) => Shape | null

/**
 * Indices of the strings (lowest first) played at position `k` after a chord starts.
 * Arpeggio: one string from [0, m−3, m−2, m−1, m−2, m−3, m−2, m−1] over the m sounding strings, clamped.
 * Strum: every sounding string on each beat (every `step` slots).
 */
export function playAt(shape: Shape, k: number, pattern: Exclude<Pattern, 'boom-chuck'>, step: number): number[] {
  const sounding = shape.flatMap((f, i) => (f >= 0 ? [i] : []))
  if (!sounding.length) return []
  if (pattern === 'strum') return k % step === 0 ? sounding : []
  const m = sounding.length
  const seq = [0, m - 3, m - 2, m - 1, m - 2, m - 3, m - 2, m - 1]
  return [sounding[Math.max(0, Math.min(m - 1, seq[k % 8]))]]
}

/** Guitar strings the boom-chuck "chuck" plays: G, B and high E. */
const GUITAR_CHUCK = [3, 4, 5]

/**
 * Indices of the strings (lowest first) played at `slot` of a bar in the boom-chuck pattern.
 * Beat one of the bar (slot 0) is the "boom": the lowest-sounding string that plays `bass` (the chord's
 * slash bass, else its root, as a pitch class), or the lowest-sounding string if none does.
 * Every other beat (every `step` slots) is the "chuck": on guitar the sounding strings among G, B and high E
 * (the top three sounding strings if none of those sound); on ukulele every sounding string but the boom string.
 * Off-beat slots are silent.
 */
export function boomChuckAt(shape: Shape, inst: Instrument, bass: number | null, slot: number, step: number): number[] {
  if (slot % step !== 0) return []
  const pitch = (i: number) => OPEN_PITCH[inst][i] + shape[i]
  const sounding = shape.flatMap((f, i) => (f >= 0 ? [i] : [])).sort((a, b) => pitch(a) - pitch(b))
  if (!sounding.length) return []
  const boom = sounding.find((i) => bass !== null && pitch(i) % 12 === bass) ?? sounding[0]
  if (slot === 0) return [boom]
  const chuck =
    inst === 'guitar'
      ? GUITAR_CHUCK.filter((i) => shape[i] >= 0)
      : sounding.filter((i) => i !== boom)
  const strings = chuck.length ? chuck : sounding.slice(-3)
  return strings.slice().sort((a, b) => a - b)
}

export interface TabBlock {
  /** Chord name per column where a chord starts, else ''. Null for hand-edited tab. */
  names: string[] | null
  /** cols[slot][stringTopToBottom] = '' | fret | 'x'. */
  cols: string[][]
  /** Display names of chords that have no shape in the library. */
  missing: string[]
  /** Heading for hand-edited blocks. */
  title?: string
}

/** Generate one bar of tab, one column per slot. A chord plays from its slot until the next chord. */
export function barTab(
  bar: Bar,
  time: TimeSig,
  pattern: Pattern,
  steps: number,
  inst: Instrument,
  lookup: ShapeLookup,
): TabBlock {
  const n = slotsOf(time)
  const step = stepOf(time)
  const u = unitOf(time, bar.div)
  const ns = stringCount(inst)
  const names = new Array<string>(n).fill('')
  const cols = Array.from({ length: n }, () => new Array<string>(ns).fill(''))
  const missing: string[] = []
  let cur: { shape: Shape | null; start: number; bass: number | null } | null = null
  for (let i = 0; i < n; i++) {
    const c = i % u === 0 ? bar.cells[i] : ''
    if (c) {
      const d = chordDisplay(c, steps)
      const shape = d.key ? lookup(d.key, d.name) : null
      const p = parseChord(c)
      names[i] = d.name
      cur = { shape, start: i, bass: p ? mod12((p.bass ?? p.root) + steps) : null }
      if (!shape) missing.push(d.name)
    }
    if (cur?.shape) {
      const shape = cur.shape
      const play = pattern === 'boom-chuck' ? boomChuckAt(shape, inst, cur.bass, i, step) : playAt(shape, i - cur.start, pattern, step)
      for (const si of play) cols[i][ns - 1 - si] = String(shape[si])
    }
  }
  return { names, cols, missing }
}

/**
 * Tab blocks for a section: its hand-edited tab for the instrument if there is one
 * (grouped into bars of `slots` columns, ignoring transpose and capo), otherwise generated per bar.
 */
export function sectionTab(
  sec: Section,
  time: TimeSig,
  steps: number,
  inst: Instrument,
  lookup: ShapeLookup,
): TabBlock[] {
  const n = slotsOf(time)
  const ns = stringCount(inst)
  const custom = sec.tab[inst]
  if (custom) {
    const blocks: TabBlock[] = []
    for (let i = 0; i < custom.cols.length; i += n) {
      const cols = custom.cols.slice(i, i + n).map((c) => c.slice())
      while (cols.length < n) cols.push(new Array<string>(ns).fill(''))
      blocks.push({ names: null, cols, missing: [], title: i === 0 ? 'hand-edited' : '' })
    }
    return blocks
  }
  return trimBars(sec.bars, time).map((b) => barTab(b, time, sec.pattern, steps, inst, lookup))
}

/** Starting columns for "Hand-edit tab": the generated tab, untransposed, or one empty bar. */
export function initialHandTab(sec: Section, time: TimeSig, inst: Instrument, lookup: ShapeLookup): string[][] {
  const cols = trimBars(sec.bars, time).flatMap((b) => barTab(b, time, sec.pattern, 0, inst, lookup).cols)
  return cols.length ? cols : Array.from({ length: slotsOf(time) }, () => new Array<string>(stringCount(inst)).fill(''))
}

/** Text width of a block in characters: 3 for the label and bar line, 3 per column. */
export const blockChars = (slots: number): number => 3 + 3 * slots

/**
 * Tab lines for a block, e.g. `e|-0--3-|`. Each cell is `-` plus the fret, padded to 3 with `-`.
 * `labels` are the string names, top line first.
 */
export function tabLines(cols: readonly string[][], labels: readonly string[]): string[] {
  return labels.map(
    (lb, r) => lb + '|' + cols.map((c) => '-' + (String(c[r] ?? '').trim() || '-').padEnd(2, '-')).join('') + '|',
  )
}

/**
 * Chord-name line above a block. Each name starts over the fret column of its slot
 * and is cut off before the next name. Trailing spaces are trimmed.
 */
export function namesLine(names: readonly string[]): string {
  const arr = new Array<string>(blockChars(names.length)).fill(' ')
  const pos = names.flatMap((nm, i) => (nm ? [i] : []))
  pos.forEach((i, k) => {
    const nm = names[i]
    const start = 3 + 3 * i
    const limit = k + 1 < pos.length ? 3 + 3 * pos[k + 1] - 1 : arr.length
    for (let j = 0; j < nm.length && start + j < limit; j++) arr[start + j] = nm[j]
  })
  return arr.join('').trimEnd()
}
