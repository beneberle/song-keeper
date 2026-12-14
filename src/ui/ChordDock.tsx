import { useState, type MouseEvent } from 'react'
import { sectionChords, type Cursor } from '../model/bars.ts'
import type { Section, Song } from '../model/types.ts'
import { QUALITIES, ROOTS, parseChord } from '../theory/chords.ts'
import { diatonic } from '../theory/keys.ts'

/** Where a chord from the dock goes: into the open section's bars, or its lyrics at the caret. */
export type DockTarget = 'bars' | 'lyrics'

/** Keep focus (and the lyrics caret, or the selected bar cell) where it is when a dock button is pressed. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

/**
 * The one chord picker of the editor, pinned to the bottom of the screen while a section is open.
 * It places chords in the selected bar slot, or inserts [Chord] in the lyrics when they have focus.
 */
export function ChordDock({
  song,
  sec,
  target,
  cursor,
  onPick,
  onBars,
  barsLocked = false,
  notify,
}: {
  song: Song
  sec: Section
  target: DockTarget
  cursor: Cursor | null
  onPick: (chord: string) => void
  onBars: () => void
  /** The section's bars are a repeat's, edited only in its original: offer lyrics only. */
  barsLocked?: boolean
  notify: (msg: string) => void
}) {
  const [more, setMore] = useState(false)
  const [root, setRoot] = useState<string>(song.key)
  const [suffix, setSuffix] = useState('')
  const [free, setFree] = useState('')
  const name = sec.name || 'this section'
  const lyrics = target === 'lyrics'
  const used = lyrics ? [...new Set(sectionChords(sec, song.time))] : []

  const where = lyrics
    ? `Inserting into the ${name} lyrics, at the cursor`
    : cursor
      ? `Placing in ${name}, bar ${cursor.bar + 1}, then on to the next beat`
      : sec.bars.some((b) => b.div === 'whole' && !b.cells[0])
        ? `Placing in ${name}, at the next empty bar`
        : `Placing in ${name}, in a new bar at the end`

  const addFree = () => {
    const v = free.trim()
    if (!parseChord(v)) {
      notify('Not a chord name. Try Am7 or D/F#.')
      return
    }
    onPick(v)
    setFree('')
  }

  return (
    <aside className="dock" aria-label="Chord picker">
      <div className="dockhead">
        <span className={'dot' + (lyrics ? ' lyr' : '')} aria-hidden="true" />
        <span className="grow small" aria-live="polite">
          {where}
        </span>
        {lyrics && !barsLocked && (
          <button type="button" className="btn sm ghost" onClick={onBars}>
            Place in bars instead
          </button>
        )}
      </div>
      {lyrics && used.length > 0 && (
        <div className="row used" role="group" aria-label={`Chords in ${name}`}>
          {used.map((c) => (
            <button key={c} type="button" className="pal sm" onMouseDown={keepFocus} onClick={() => onPick(c)}>
              <b>{c}</b>
            </button>
          ))}
        </div>
      )}
      <div className="palette" role="group" aria-label={`Chords in ${song.key} ${song.mode}`}>
        {diatonic(song.key, song.mode).map((p) => (
          <button key={p.numeral} type="button" className="pal" onMouseDown={keepFocus} onClick={() => onPick(p.name)}>
            <b>{p.name}</b>
            <small>{p.numeral}</small>
          </button>
        ))}
        <button type="button" className="pal more" aria-expanded={more} onMouseDown={keepFocus} onClick={() => setMore(!more)}>
          <b>{more ? '−' : '+'}</b>
          <small>other</small>
        </button>
      </div>
      {more && (
        <div className="row picker">
          <select aria-label="Root" value={root} onChange={(e) => setRoot(e.target.value)}>
            {ROOTS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <select aria-label="Quality" value={suffix} onChange={(e) => setSuffix(e.target.value)}>
            {QUALITIES.map((q) => (
              <option key={q.id} value={q.suffix}>
                {q.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn sm" onMouseDown={keepFocus} onClick={() => onPick(root + suffix)}>
            Add
          </button>
          <form
            className="row free"
            onSubmit={(e) => {
              e.preventDefault()
              addFree()
            }}
          >
            <input type="text" placeholder="or type: Am7, D/F#" aria-label="Other chord" value={free} onChange={(e) => setFree(e.target.value)} />
            <button type="submit" className="btn sm">
              Add
            </button>
          </form>
        </div>
      )}
    </aside>
  )
}
