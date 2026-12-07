import { slotsOf, unitOf } from './bars.ts'
import { blockChars } from './tab.ts'
import type { Bar, TimeSig } from './types.ts'

/**
 * Wrap items into rows. Greedy packing gives the row count R; then try balanced rows of
 * ceil(n / R) items and use them if every row fits within W, otherwise keep the greedy rows.
 * Returns item indices per row. 5 → 3+2, 6 → 3+3, 8 → 4+4 when they fit.
 */
export function layoutRows(widths: readonly number[], W: number, gap: number, maxPer = 4): number[][] {
  const n = widths.length
  if (!n) return []
  const greedy: number[][] = []
  let cur: number[] = []
  let sum = 0
  widths.forEach((w, i) => {
    const add = (cur.length ? gap : 0) + w
    if (cur.length && (cur.length >= maxPer || sum + add > W)) {
      greedy.push(cur)
      cur = []
      sum = 0
    }
    sum += (cur.length ? gap : 0) + w
    cur.push(i)
  })
  if (cur.length) greedy.push(cur)

  const per = Math.ceil(n / greedy.length)
  const balanced: number[][] = []
  for (let i = 0; i < n; i += per) {
    const row: number[] = []
    for (let k = i; k < Math.min(i + per, n); k++) row.push(k)
    balanced.push(row)
  }
  const fits =
    per <= maxPer && balanced.every((r) => r.reduce((a, i) => a + widths[i], 0) + gap * (r.length - 1) <= W + 0.5)
  return fits ? balanced : greedy
}

/** Editor bar width in px: 92 for whole bars, else max(92, visibleCells·36 + 16). */
export function editorBarWidth(bar: Bar, time: TimeSig): number {
  if (bar.div === 'whole') return 92
  const visible = Math.ceil(slotsOf(time) / unitOf(time, bar.div))
  return Math.max(92, visible * 36 + 16)
}

/** Tab block width in px for a monospace font with the given character width. */
export const tabBlockWidth = (time: TimeSig, charWidth: number): number => blockChars(slotsOf(time)) * charWidth

/** Recompute rows only when the container width changes by more than this. */
export const RELAYOUT_THRESHOLD = 30
