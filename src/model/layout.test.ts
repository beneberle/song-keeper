import { describe, expect, it } from 'vitest'
import { editorBarWidth, layoutRows, tabBlockWidth } from './layout.ts'

const sizes = (rows: number[][]) => rows.map((r) => r.length)

describe('layoutRows', () => {
  const w = (n: number) => new Array(n).fill(100)

  it.each([
    [5, [3, 2]],
    [6, [3, 3]],
    [8, [4, 4]],
    [4, [4]],
    [9, [3, 3, 3]],
  ])('balances %i bars as %j', (n, expected) => {
    expect(sizes(layoutRows(w(n), 450, 10))).toEqual(expected)
  })

  it('respects the container width', () => {
    expect(sizes(layoutRows(w(5), 320, 10))).toEqual([3, 2])
    expect(sizes(layoutRows(w(5), 210, 10))).toEqual([2, 2, 1])
  })

  it('keeps greedy rows when balanced rows would not fit', () => {
    expect(layoutRows([100, 100, 300, 100], 320, 10)).toEqual([[0, 1], [2], [3]])
  })

  it('puts an over-wide item on its own row', () => {
    expect(layoutRows([500, 100], 300, 10)).toEqual([[0], [1]])
  })

  it('honours maxPer', () => {
    expect(sizes(layoutRows(w(6), 10000, 10, 2))).toEqual([2, 2, 2])
  })

  it('returns no rows for no items', () => {
    expect(layoutRows([], 300, 10)).toEqual([])
  })
})

describe('widths', () => {
  it('sizes editor bars by visible cells', () => {
    expect(editorBarWidth({ div: 'whole', cells: [] }, '4/4')).toBe(92)
    expect(editorBarWidth({ div: 'half', cells: [] }, '4/4')).toBe(92)
    expect(editorBarWidth({ div: 'quarter', cells: [] }, '4/4')).toBe(160)
    expect(editorBarWidth({ div: 'eighth', cells: [] }, '4/4')).toBe(304)
    expect(editorBarWidth({ div: 'eighth', cells: [] }, '3/4')).toBe(232)
  })

  it('sizes tab blocks as (3 + 3·slots) characters', () => {
    expect(tabBlockWidth('4/4', 8)).toBe(216)
    expect(tabBlockWidth('6/8', 10)).toBe(210)
  })
})
