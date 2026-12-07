import type { Shape } from '../theory/tuning.ts'

const W = 78
const X0 = 22
const X1 = W - 10
const Y0 = 20
const FH = 14
const H = Y0 + FH * 4 + 6

/** A chord box: strings left to right from the lowest, 4 frets, open and muted marks above the nut. */
export function ChordDiagram({ name, shape }: { name: string; shape: Shape | null }) {
  if (!shape) {
    return (
      <figure className="dg none">
        <figcaption>{name}</figcaption>
        <span>no shape</span>
      </figure>
    )
  }
  const n = shape.length
  const sp = (X1 - X0) / (n - 1)
  const fretted = shape.filter((f) => f > 0)
  const maxF = fretted.length ? Math.max(...fretted) : 0
  const minF = fretted.length ? Math.min(...fretted) : 1
  const base = maxF <= 4 ? 1 : minF
  const label = shape.map((f) => (f < 0 ? 'x' : f)).join(' ')
  return (
    <figure className="dg">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name}: ${label}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={'f' + i} className={i === 0 && base === 1 ? 'nut' : 'ln'} x1={X0} x2={X1} y1={Y0 + i * FH} y2={Y0 + i * FH} />
        ))}
        {shape.map((_, i) => (
          <line key={'s' + i} className="ln" x1={X0 + i * sp} x2={X0 + i * sp} y1={Y0} y2={Y0 + 4 * FH} />
        ))}
        {base > 1 && (
          <text x={1} y={Y0 + FH * 0.5 + 4}>
            {base}
          </text>
        )}
        {shape.map((f, i) => {
          const cx = X0 + i * sp
          if (f > 0) return <circle key={'d' + i} className="dot" cx={cx} cy={Y0 + (f - base) * FH + FH / 2} r={5} />
          if (f === 0) return <circle key={'d' + i} className="mk" cx={cx} cy={10} r={3} />
          return <path key={'d' + i} className="mk" d={`M${cx - 3} 7 L${cx + 3} 13 M${cx + 3} 7 L${cx - 3} 13`} />
        })}
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  )
}
