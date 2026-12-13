import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from './icons.tsx'

export interface MenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  title?: string
  danger?: boolean
  /** With `icon` menus: the item shows only this icon, named by its label. */
  icon?: IconName
}

/**
 * A "⋯" button that opens a short list of actions below it. With `icon`, the button is a
 * square "tools" icon, and when every item has an icon the actions are a row of icon buttons,
 * each named by its label (tooltip and screen readers); Left and Right move between them. Escape or a click
 * elsewhere closes it, and so does choosing an action.
 */
export function Menu({ label, items, icon }: { label: string; items: readonly MenuItem[]; icon?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      ref.current?.querySelector<HTMLButtonElement>('.menubtn')?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    // Focus the first action, so the keyboard lands in the menu.
    ref.current?.querySelector<HTMLButtonElement>('.menupop button:not(:disabled)')?.focus()
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  // Items all with icons show as a row of icon buttons; otherwise as a list of labels.
  const row = !!icon && items.every((it) => it.icon)
  // In a row of icons, Left and Right move between the enabled actions.
  const arrows = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const i = btns.indexOf(document.activeElement as HTMLButtonElement)
    const next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]
    if (next) {
      e.preventDefault()
      next.focus()
    }
  }

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className={'btn ghost menubtn' + (icon ? ' iconbtn' : '')}
        aria-label={label}
        title={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {icon ? <Icon name="tools" /> : '⋯'}
      </button>
      {open && (
        <div className={'menupop' + (row ? ' icons' : '')} id={id} role="group" aria-label={label} onKeyDown={row ? arrows : undefined}>
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              className={it.danger ? 'danger' : undefined}
              disabled={it.disabled}
              title={row ? it.label + (it.title ? ': ' + it.title : '') : it.title}
              aria-label={row ? it.label : undefined}
              onClick={() => {
                setOpen(false)
                it.onSelect()
              }}
            >
              {row && it.icon ? <Icon name={it.icon} /> : it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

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
