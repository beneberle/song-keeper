import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { allowedDivs, chordRange, divLabel, divName, moveCursor, TIMES, unitOf, usedSlots, visibleSlots } from '../model/bars.ts'
import type { Cursor } from '../model/bars.ts'
import { editorBarWidth, layoutRows } from '../model/layout.ts'
import type { Division, Section, TimeSig } from '../model/types.ts'

const BAR_GAP = 8

/**
 * The bar grid: bars wrapped into balanced rows, each showing the cells its division uses.
 * The grid is one Tab stop; arrow keys, Home and End move between cells, and Delete or
 * Backspace clears the selected one. In a divided bar, the left edge of each chord after the first
 * is a handle: drag it to change where that chord starts (Shift+Left and Shift+Right do the same).
 */
export function BarGrid({
  time,
  sec,
  cursor,
  width,
  onSelect,
  onClearCell,
  onMoveChord,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  width: number
  onSelect: (c: Cursor) => void
  onClearCell: (c: Cursor) => void
  /** Move the chord starting at `from` in bar `bar` to start at `to`. */
  onMoveChord: (bar: number, from: number, to: number) => void
}) {
  const { step, compound } = TIMES[time]
  const widths = sec.bars.map((b) => editorBarWidth(b, time))
  const rows = layoutRows(widths, width, BAR_GAP, 4)
  const gridRef = useRef<HTMLDivElement>(null)
  // The one cell reachable by Tab: the selected one, else the first.
  const tabCell = cursor && sec.bars[cursor.bar] ? cursor : { bar: 0, slot: 0 }
  const isTab = (bar: number, slot: number) => tabCell.bar === bar && tabCell.slot === slot

  // Keep focus on the selected cell when the cursor moves while the grid has focus.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid || !cursor || !grid.contains(document.activeElement)) return
    const el = grid.querySelector<HTMLButtonElement>(`[data-cell="${cursor.bar}-${cursor.slot}"]`)
    if (el && el !== document.activeElement) el.focus()
  }, [cursor])

  // Dragging a chord edge. The window gets the pointer events, since the handle moves with the chord.
  const latest = useRef({ sec, onMoveChord })
  latest.current = { sec, onMoveChord }
  const [dragging, setDragging] = useState<number | null>(null)
  const startDrag = (e: ReactPointerEvent<HTMLSpanElement>, bar: number, slot: number) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const at = { slot }
    setDragging(bar)
    onSelect({ bar, slot })
    const move = (ev: PointerEvent) => {
      const b = latest.current.sec.bars[bar]
      const r = b && chordRange(b, time, at.slot)
      if (!r) return
      let best = at.slot
      let dist = Infinity
      for (const s of usedSlots(time, b.div)) {
        if (s < r.min || s > r.max) continue
        const el = gridRef.current?.querySelector(`[data-cell="${bar}-${s}"]`)
        if (!el) continue
        const d = Math.abs(el.getBoundingClientRect().left - ev.clientX)
        if (d < dist) [best, dist] = [s, d]
      }
      if (best !== at.slot) {
        latest.current.onMoveChord(bar, at.slot, best)
        at.slot = best
      }
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDragging(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, here: Cursor) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      const b = sec.bars[here.bar]
      const r = b && chordRange(b, time, here.slot)
      const to = here.slot + (e.key === 'ArrowLeft' ? -1 : 1) * unitOf(time, b.div)
      if (r && to >= r.min && to <= r.max) onMoveChord(here.bar, here.slot, to)
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      onSelect(here)
      onClearCell(here)
      return
    }
    const next = moveCursor(sec, time, here, e.key)
    if (next) {
      e.preventDefault()
      onSelect(next)
    }
  }

  return (
    <div
      className="bargrid"
      ref={gridRef}
      role="group"
      aria-label="Bars. Arrow keys move between beats, Delete clears one, Shift with Left or Right moves where a chord starts."
    >
      {rows.map((r) => (
        <div className="brow" key={r[0]}>
          {r.map((bi) => {
            const b = sec.bars[bi]
            const on = cursor?.bar === bi
            const slots = usedSlots(time, b.div)
            return (
              <div key={bi} className={'bar' + (on ? ' on' : '') + (dragging === bi ? ' dragging' : '')} style={{ flex: `1 1 ${widths[bi]}px` }}>
                <div className="bn">Bar {bi + 1}</div>
                {b.div === 'whole' ? (
                  <div className="cells">
                    <button
                      type="button"
                      className={'cell whole' + (on && cursor?.slot === 0 ? ' on' : '')}
                      aria-label={`Bar ${bi + 1}, whole bar${b.cells[0] ? ': ' + b.cells[0] : ''}`}
                      aria-pressed={on && cursor?.slot === 0}
                      data-cell={`${bi}-0`}
                      tabIndex={isTab(bi, 0) ? 0 : -1}
                      onKeyDown={(e) => onKeyDown(e, { bar: bi, slot: 0 })}
                      onClick={() => onSelect({ bar: bi, slot: 0 })}
                    >
                      <small>whole bar</small>
                      <b>{b.cells[0] || '·'}</b>
                    </button>
                  </div>
                ) : (
                  <div className={'cells ' + (slots.length >= 5 ? 'sp' : 'md')}>
                    {slots.map((i) => {
                      const label = compound ? String(i + 1) : i % 2 === 0 ? String(i / 2 + 1) : '&'
                      const c = b.cells[i]
                      const sel = on && cursor?.slot === i
                      const range = chordRange(b, time, i)
                      const movable = !!range && range.min < range.max
                      return (
                        <div key={i} className="slotw">
                          {movable && (
                            <span
                              className="edge"
                              aria-hidden="true"
                              title={`Drag to change where ${c} starts`}
                              onPointerDown={(e) => startDrag(e, bi, i)}
                            />
                          )}
                        <button
                          type="button"
                          className={'cell' + (i % step === 0 ? ' q' : '') + (sel ? ' on' : '') + (c ? '' : ' hold')}
                          aria-label={`Bar ${bi + 1}, beat ${label}${c ? ': ' + c : ''}`}
                          aria-pressed={sel}
                          data-cell={`${bi}-${i}`}
                          tabIndex={isTab(bi, i) ? 0 : -1}
                          onKeyDown={(e) => onKeyDown(e, { bar: bi, slot: i })}
                          onClick={() => onSelect({ bar: bi, slot: i })}
                        >
                          <small>{label}</small>
                          <b>{c || '·'}</b>
                        </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Division buttons and bar actions for the selected bar. */
export function BarTools({
  time,
  sec,
  cursor,
  onDivision,
  onClear,
  onDuplicate,
  onDelete,
  onAdd,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  onDivision: (d: Division) => void
  onClear: () => void
  onDuplicate: () => void
  onDelete: () => void
  onAdd: () => void
}) {
  const bar = cursor ? sec.bars[cursor.bar] : undefined
  const info = bar
    ? `Bar ${cursor!.bar + 1} · ${divName(time, bar.div)}` + (bar.div === 'whole' ? '' : ` (${visibleSlots(time, bar.div)} slots)`)
    : 'Select a bar'
  const off = !bar
  return (
    <>
      <div className="row bartools">
        <span className="small muted" aria-live="polite">
          {info}
        </span>
      </div>
      <div className="row bartools">
        <div className="seg2" role="group" aria-label="Divide bar by">
          {allowedDivs(time).map((d) => (
            <button
              key={d}
              type="button"
              title={divName(time, d)}
              aria-pressed={!!bar && bar.div === d}
              disabled={off}
              onClick={() => onDivision(d)}
            >
              {divLabel(time, d)}
            </button>
          ))}
        </div>
        <button type="button" className="btn sm" disabled={off} onClick={onClear}>
          Clear
        </button>
        <button type="button" className="btn sm" disabled={off} onClick={onDuplicate}>
          Duplicate bar
        </button>
        <button type="button" className="btn sm" disabled={off} onClick={onDelete}>
          Delete bar
        </button>
        <span className="spacer" />
        <button type="button" className="btn sm" onClick={onAdd}>
          + Bar
        </button>
      </div>
    </>
  )
}

