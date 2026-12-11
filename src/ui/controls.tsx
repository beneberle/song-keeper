import type { ReactNode } from 'react'

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="seg2" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** One compact button showing the current choice; it opens the platform's dropdown to pick another. */
export function SelectButton<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <span className="selbtn">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="caret" aria-hidden="true" />
    </span>
  )
}

/** A labelled −/+ control for a bounded integer. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  format = String,
  downLabel,
  upLabel,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  format?: (v: number) => string
  downLabel: string
  upLabel: string
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-label={downLabel} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <output aria-live="polite">{format(value)}</output>
      <button type="button" aria-label={upLabel} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </div>
  )
}

export function FavoriteButton({ on, title, onToggle }: { on: boolean; title: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="star"
      aria-pressed={on}
      aria-label={`Favorite: ${title}`}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onToggle()
      }}
    >
      {on ? '★' : '☆'}
    </button>
  )
}

export function Toast({ message }: { message: string }) {
  return (
    <div className={'toast' + (message ? ' on' : '')} role="status" aria-live="polite">
      {message}
    </div>
  )
}
