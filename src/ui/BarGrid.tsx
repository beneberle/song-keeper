import { allowedDivs, divLabel, divName, TIMES, usedSlots, visibleSlots } from '../model/bars.ts'
import type { Cursor } from '../model/bars.ts'
import { editorBarWidth, layoutRows } from '../model/layout.ts'
import type { Division, Section, TimeSig } from '../model/types.ts'

const BAR_GAP = 8

/** The bar grid: bars wrapped into balanced rows, each showing the cells its division uses. */
export function BarGrid({
  time,
  sec,
  cursor,
  width,
  onSelect,
}: {
  time: TimeSig
  sec: Section
  cursor: Cursor | null
  width: number
  onSelect: (c: Cursor) => void
}) {
  const { step, compound } = TIMES[time]
  const widths = sec.bars.map((b) => editorBarWidth(b, time))
  const rows = layoutRows(widths, width, BAR_GAP, 4)
  return (
    <div className="bargrid">
      {rows.map((r) => (
        <div className="brow" key={r[0]}>
          {r.map((bi) => {
            const b = sec.bars[bi]
            const on = cursor?.bar === bi
            const slots = usedSlots(time, b.div)
            return (
              <div key={bi} className={'bar' + (on ? ' on' : '')} style={{ flex: `1 1 ${widths[bi]}px` }}>
                <div className="bn">Bar {bi + 1}</div>
                {b.div === 'whole' ? (
                  <div className="cells">
                    <button
                      type="button"
                      className={'cell whole' + (on && cursor?.slot === 0 ? ' on' : '')}
                      aria-label={`Bar ${bi + 1}, whole bar${b.cells[0] ? ': ' + b.cells[0] : ''}`}
                      aria-pressed={on && cursor?.slot === 0}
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

