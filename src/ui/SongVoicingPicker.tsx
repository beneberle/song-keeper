import { useState } from 'react'
import type { Instrument } from '../model/types.ts'
import { formatFrets, parseFrets, stringCount, type Shape } from '../theory/tuning.ts'
import { ChordDiagram } from './ChordDiagram.tsx'

const same = (a: readonly number[] | null, b: readonly number[]) => !!a && a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Choose which voicing one chord uses in this song: one of the library's voicings, or a shape
 * typed in. The default is the library's primary, or for a slash chord the first voicing with that
 * bass; choosing it clears the song's own choice.
 */
export function SongVoicingPicker({
  inst,
  name,
  chordKey,
  list,
  current,
  custom,
  onChoose,
  onAddToLibrary,
  onClose,
  notify,
}: {
  inst: Instrument
  /** The chord as shown, e.g. `G/B`. */
  name: string
  /** Its library key, e.g. `G`. */
  chordKey: string
  /** The library's voicings for the key, primary first. */
  list: readonly Shape[]
  /** The shape the song uses now. */
  current: Shape | null
  /** True when the song has its own choice for this chord. */
  custom: boolean
  /** A shape, or null for the default. */
  onChoose: (shape: Shape | null) => void
  /** Add a shape to the library as another voicing of `chordKey`, for every song to use. */
  onAddToLibrary?: (shape: Shape) => void
  onClose: () => void
  notify: (msg: string) => void
}) {
  const n = stringCount(inst)
  const [text, setText] = useState(current ? formatFrets(current).replace(/ /g, ',') : '')
  // The song's own shape is listed too when the library does not have it.
  const own = custom && current && !list.some((s) => same(current, s)) ? current : null
  const options = [...list.map((shape, i) => ({ shape, label: i === 0 ? 'Primary' : `#${i + 1}` })), ...(own ? [{ shape: own, label: 'Custom' }] : [])]
  return (
    <section
      className="card voicings songvoicings noprint"
      aria-label={`${name} voicing in this song`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      <div className="row">
        <h3>
          {name} <span className="muted small">in this song</span>
        </h3>
        <div className="spacer" />
        {custom && (
          <button type="button" className="btn sm" onClick={() => onChoose(null)}>
            {name === chordKey ? 'Use primary' : 'Use default'}
          </button>
        )}
        <button type="button" className="btn sm" onClick={onClose}>
          Close
        </button>
      </div>
      {options.length > 0 && (
        <div className="vgrid">
          {options.map(({ shape, label }) => {
            const on = same(current, shape)
            return (
              <button
                key={shape.join()}
                type="button"
                className={'chordcard vpick' + (on ? ' primary' : '')}
                aria-pressed={on}
                aria-label={`Use ${label === 'Custom' ? 'the custom' : label === 'Primary' ? 'the primary' : `voicing ${label.slice(1)} of`} ${name}: ${formatFrets(shape)}`}
                onClick={() => onChoose(shape)}
              >
                <ChordDiagram name={label} shape={shape} />
                <span className="small muted mono">{formatFrets(shape)}</span>
              </button>
            )
          })}
        </div>
      )}
      {own && onAddToLibrary && (
        <div className="row">
          <button type="button" className="btn sm" onClick={() => onAddToLibrary(own)}>
            Add to library
          </button>
          <span className="small muted">
            Adds {formatFrets(own)} to the {chordKey} voicings, so every song can choose it.
          </span>
        </div>
      )}
      {!options.length && (
        <p className="small muted">The chord library has no {inst} voicing for {chordKey}. Enter one for this song below.</p>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const f = parseFrets(text, n)
          if (!f) notify(`Enter ${n} values, like ${inst === 'guitar' ? 'x,0,2,0,1,0' : '0,2,0,0'}.`)
          else onChoose(f)
        }}
      >
        <input
          type="text"
          value={text}
          aria-label={`Custom ${name} voicing for this song, low string first`}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn sm">
          Use these frets
        </button>
      </form>
      <p className="small muted">Changes this song only. Edit the chord library to change the primary everywhere.</p>
    </section>
  )
}
