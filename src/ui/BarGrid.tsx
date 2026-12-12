import { useEffect, useRef, type KeyboardEvent } from 'react'
import { allowedDivs, divLabel, divName, moveCursor, TIMES, usedSlots, visibleSlots } from '../model/bars.ts'
import type { Cursor } from '../model/bars.ts'
import { editorBarWidth, layoutRows } from '../model/layout.ts'
import type { Division, Section, TimeSig } from '../model/types.ts'

/** Bars share their bar lines, so there is no gap between them. */
const BAR_GAP = 0

/**
 * The bar grid: bars wrapped into balanced rows, each showing the cells its division uses.
 * The grid is one Tab stop; arrow keys, Home and End move between cells, and Delete or
 * Backspace clears the selected one.
 */
export function BarGrid({
  time,
  sec,
  cursor,
  width,
  onSelect,
  onClearCell,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  width: number
  onSelect: (c: Cursor) => void
  onClearCell: (c: Cursor) => void
}) {
  const { step, compound } = TIMES[time]
  // Every bar card gets the same width, sized for the widest bar, so a short last row
  // does not stretch its cards: rows are laid out as columns of that one width.
  const widest = Math.max(0, ...sec.bars.map((b) => editorBarWidth(b, time)))
  const rows = layoutRows(
    sec.bars.map(() => widest),
    width,
    BAR_GAP,
    4,
  )
  const cols = Math.max(1, ...rows.map((r) => r.length))
  const barBasis = `calc((100% - ${(cols - 1) * BAR_GAP}px) / ${cols})`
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

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, here: Cursor) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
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
    <div className="bargrid" ref={gridRef} role="group" aria-label="Bars. Arrow keys move between beats, Delete clears one.">
      {rows.map((r) => (
        <div className="brow" key={r[0]}>
          {r.map((bi) => {
            const b = sec.bars[bi]
            const on = cursor?.bar === bi
            const slots = usedSlots(time, b.div)
            return (
              <div key={bi} className={'bar' + (on ? ' on' : '')} style={{ flex: `0 0 ${barBasis}` }}>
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
                      return (
                        <button
                          key={i}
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

