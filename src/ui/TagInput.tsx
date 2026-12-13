import { useId, useRef, useState } from 'react'
import { suggestTags } from '../model/search.ts'

/**
 * The song's tags as removable chips, then a field that offers the songbook's existing tags as you type.
 * Enter, comma or Tab adds the highlighted suggestion or the typed text; Backspace in an empty field removes
 * the last tag. A typed tag that matches an existing one but for case takes the existing spelling.
 */
export function TagInput({
  label,
  tags,
  known,
  onChange,
}: {
  label: string
  tags: string[]
  known: readonly string[]
  onChange: (tags: string[]) => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const offers = open ? suggestTags(known, tags, text) : []
  const shown = offers.length > 0

  /** Add tags, keeping the known spelling of a tag typed in another case, and skip ones already there. */
  const add = (raw: string[]) => {
    const next = [...tags]
    for (const r of raw) {
      const t = r.trim()
      if (!t) continue
      const spelled = known.find((k) => k.toLowerCase() === t.toLowerCase()) ?? t
      if (!next.some((x) => x.toLowerCase() === spelled.toLowerCase())) next.push(spelled)
    }
    if (next.length !== tags.length) onChange(next)
    setText('')
    setActive(-1)
  }
  const remove = (t: string) => onChange(tags.filter((x) => x !== t))
  /** Add the highlighted suggestion, else the typed text. Returns whether anything was taken. */
  const commit = (): boolean => {
    const pick = shown && active >= 0 ? offers[active] : text
    if (!pick.trim()) return false
    add([pick])
    return true
  }

  return (
    <div
      className="pill wide taginput"
      onMouseDown={(e) => {
        // A press on the pill's own background puts the caret in the field.
        if (e.target === e.currentTarget) {
          e.preventDefault()
          input.current?.focus()
        }
      }}
    >
      <span id={id + 'label'}>{label}</span>
      {tags.map((t) => (
        <span key={t} className="tagchip">
          {t}
          <button type="button" aria-label={`Remove tag ${t}`} onClick={() => remove(t)}>
            ×
          </button>
        </span>
      ))}
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-labelledby={id + 'label'}
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={id + 'list'}
        aria-activedescendant={shown && active >= 0 ? `${id}opt${active}` : undefined}
        autoComplete="off"
        placeholder={tags.length ? '' : 'add a tag'}
        value={text}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          add(text.split(','))
          setOpen(false)
        }}
        onChange={(e) => {
          const v = e.target.value
          setOpen(true)
          setActive(-1)
          if (v.includes(',')) {
            const parts = v.split(',')
            const rest = parts.pop() ?? ''
            add(parts)
            setText(rest)
          } else setText(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            if (!offers.length) return
            // Cycle through no highlight (-1) and each suggestion.
            const step = e.key === 'ArrowDown' ? 1 : -1
            const n = offers.length + 1
            setActive((a) => ((a + 1 + step + n) % n) - 1)
          } else if (e.key === 'Enter') {
            if (commit()) e.preventDefault()
          } else if (e.key === 'Tab') {
            if (text.trim() && commit()) e.preventDefault()
          } else if (e.key === 'Escape') {
            if (shown) {
              e.preventDefault()
              setOpen(false)
              setActive(-1)
            }
          } else if (e.key === 'Backspace' && !text && tags.length) {
            remove(tags[tags.length - 1])
          }
        }}
      />
      {shown && (
        <ul id={id + 'list'} role="listbox" className="tagoffers" aria-labelledby={id + 'label'}>
          {offers.map((t, i) => (
            <li
              key={t}
              id={`${id}opt${i}`}
              role="option"
              aria-selected={i === active}
              // Keep the caret in the field so the click does not blur it first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add([t])}
            >
              {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
