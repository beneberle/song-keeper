import type { CSSProperties } from 'react'
import { barresFor, type Barre } from '../theory/barres.ts'
import type { Shape } from '../theory/tuning.ts'
import { useBarreOverrides } from './barreContext.ts'

const W = 78
const X0 = 22
const X1 = W - 10
const Y0 = 20
const FH = 18
const MIN_ROWS = 4
/** How far right of the drawing's middle the grid's middle sits, as a share of the width (the left margin holds fret numbers). */
const GRID_SHIFT = (X0 + X1) / 2 / W - 0.5

/**
 * A chord box: strings left to right from the lowest, at least 4 frets, open and muted marks above
 * the nut, and barres drawn as a bar across the strings they hold. Barres follow the user's choice
 * for this fret pattern, else the automatic one; pass `barres` to draw exactly those instead.
 */
export function ChordDiagram({ name, shape, barres }: { name: string; shape: Shape | null; barres?: readonly Barre[] }) {
  const overrides = useBarreOverrides()
  if (!shape) {
    return (
      <figure className="dg none">
        <figcaption>{name}</figcaption>
        <span>no shape</span>
      </figure>
    )
  }
  const bars = barres ?? barresFor(overrides, shape)
  const n = shape.length
  const sp = (X1 - X0) / (n - 1)
  const fretted = shape.filter((f) => f > 0)
  const maxF = fretted.length ? Math.max(...fretted) : 0
  const minF = fretted.length ? Math.min(...fretted) : 1
  const base = maxF <= MIN_ROWS ? 1 : minF
  const rows = Math.max(MIN_ROWS, maxF - base + 1)
  const H = Y0 + FH * rows + 6
  const rowY = (f: number) => Y0 + (f - base) * FH + FH / 2
  const label = shape.map((f) => (f < 0 ? 'x' : f)).join(' ')
  const barreText = bars.map((b) => `, barre at fret ${b.fret}`).join('')
  return (
    <figure className="dg" style={{ '--dg-shift': GRID_SHIFT } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name}: ${label}${barreText}`}>
        {Array.from({ length: rows + 1 }, (_, i) => (
          <line key={'f' + i} className={i === 0 && base === 1 ? 'nut' : 'ln'} x1={X0} x2={X1} y1={Y0 + i * FH} y2={Y0 + i * FH} />
        ))}
        {shape.map((_, i) => (
          <line key={'s' + i} className="ln" x1={X0 + i * sp} x2={X0 + i * sp} y1={Y0} y2={Y0 + rows * FH} />
        ))}
        {base > 1 && (
          <text x={1} y={Y0 + FH * 0.5 + 4}>
            {base}
          </text>
        )}
        {bars.map((b) => (
          <rect
            key={`b${b.fret}-${b.from}-${b.to}`}
            className="dot barre"
            x={X0 + b.from * sp - 5}
            y={rowY(b.fret) - 4}
            width={(b.to - b.from) * sp + 10}
            height={8}
            rx={4}
          />
        ))}
        {shape.map((f, i) => {
          const cx = X0 + i * sp
          if (f > 0) return <circle key={'d' + i} className="dot" cx={cx} cy={rowY(f)} r={5} />
          if (f === 0) return <circle key={'d' + i} className="mk" cx={cx} cy={10} r={3} />
          return <path key={'d' + i} className="mk" d={`M${cx - 3} 7 L${cx + 3} 13 M${cx + 3} 7 L${cx - 3} 13`} />
        })}
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  )
}
