import { useEffect, useRef, type KeyboardEvent } from 'react'
import { allowedDivs, divLabel, divName, moveCursor, PHRASE, TIMES, usedSlots, visibleSlots } from '../model/bars.ts'
import type { Cursor } from '../model/bars.ts'
import { editorBarWidth, layoutRows } from '../model/layout.ts'
import type { Division, Section, TimeSig } from '../model/types.ts'
import { Menu } from './controls.tsx'

export type PhraseOp = 'duplicate' | 'up' | 'down' | 'delete'

/** Bars share their bar lines, so there is no gap between them. */
const BAR_GAP = 0
/** Room kept right of each phrase for its menu button. */
const MENU_W = 40

/**
 * The bar grid: bars grouped into phrases of four, each phrase with a menu button at its
 * right to copy, move or delete it, and wrapped into balanced rows, each bar showing the cells its division uses.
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
  onPhrase,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  width: number
  /** Select a beat, or null to clear the selection. */
  onSelect: (c: Cursor | null) => void
  onClearCell: (c: Cursor) => void
  onPhrase: (p: number, op: PhraseOp) => void
}) {
  const { step, compound } = TIMES[time]
  // Every bar card gets the same width, sized for the widest bar, so a short last row
  // does not stretch its cards: rows are laid out as columns of that one width.
  const widest = Math.max(0, ...sec.bars.map((b) => editorBarWidth(b, time)))
  // Every phrase wraps the same way, laid out as a full one, so its bars line up with the others.
  const rows = layoutRows(
    Array.from({ length: Math.min(PHRASE, sec.bars.length) }, () => widest),
    width - MENU_W,
    BAR_GAP,
    4,
  )
  const phraseCount = Math.max(1, Math.ceil(sec.bars.length / PHRASE))
  const phraseRows = (p: number): number[][] =>
    rows.map((r) => r.map((i) => p * PHRASE + i).filter((bi) => bi < sec.bars.length)).filter((r) => r.length)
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

  // Clicking the selected beat again clears the selection.
  const toggle = (c: Cursor) => onSelect(cursor?.bar === c.bar && cursor.slot === c.slot ? null : c)

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, here: Cursor) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape' && cursor) {
      e.preventDefault()
      onSelect(null)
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
      aria-label="Bars. Arrow keys move between beats, Delete clears one, Escape deselects."
    >
      {Array.from({ length: phraseCount }, (_, p) => {
        const first = p * PHRASE + 1
        const last = Math.min(sec.bars.length, (p + 1) * PHRASE)
        const label = `Phrase ${p + 1}`
        return (
          <div className="phrase" key={p} role="group" aria-label={`${label}, bars ${first} to ${last}`}>
            <div className="pbars">
              {phraseRows(p).map((r) => (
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
                              onClick={() => toggle({ bar: bi, slot: 0 })}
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
                                  onClick={() => toggle({ bar: bi, slot: i })}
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
            <Menu
              icon
              label={`Actions for ${label}`}
              items={[
                {
                  label: 'Duplicate phrase',
                    icon: 'copy',
                  onSelect: () => onPhrase(p, 'duplicate'),
                },
                {
                  label: 'Move up',
                    icon: 'up',
                  disabled: p === 0,
                  onSelect: () => onPhrase(p, 'up'),
                },
                {
                  label: 'Move down',
                    icon: 'down',
                  disabled: p === phraseCount - 1,
                  onSelect: () => onPhrase(p, 'down'),
                },
                {
                  label: phraseCount > 1 ? 'Delete phrase' : 'Clear phrase',
                    icon: 'trash',
                  danger: true,
                  onSelect: () => onPhrase(p, 'delete'),
                },
              ]}
            />
          </div>
        )
      })}
    </div>
  )
}

/** Division buttons and bar actions for the selected bar; nothing until a bar is selected. */
export function BarTools({
  time,
  sec,
  cursor,
  onDivision,
  onClear,
  onDuplicate,
  onDelete,
  onDone,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  onDone: () => void
  onDivision: (d: Division) => void
  onClear: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const bar = cursor ? sec.bars[cursor.bar] : undefined
  if (!cursor || !bar) return null
  const info = `Bar ${cursor.bar + 1} · ${divName(time, bar.div)}` + (bar.div === 'whole' ? '' : ` (${visibleSlots(time, bar.div)} slots)`)
  return (
    <div className="row bartools" role="group" aria-label={`Bar ${cursor.bar + 1}`}>
      <span className="small" aria-live="polite">
        {info}
      </span>
      <div className="seg2" role="group" aria-label="Divide bar by">
        {allowedDivs(time).map((d) => (
          <button key={d} type="button" title={divName(time, d)} aria-pressed={bar.div === d} onClick={() => onDivision(d)}>
            {divLabel(time, d)}
          </button>
        ))}
      </div>
      <span className="spacer" />
      <button type="button" className="btn sm ghost" onClick={onClear}>
        Clear
      </button>
      <button type="button" className="btn sm ghost" onClick={onDuplicate}>
        Duplicate
      </button>
      <button type="button" className="btn sm ghost danger" onClick={onDelete}>
        Delete bar
      </button>
      <button type="button" className="btn sm ghost" title="Deselect the bar (Escape)" onClick={onDone}>
        Done
      </button>
    </div>
  )
}
