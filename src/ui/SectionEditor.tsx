import { useLayoutEffect, useRef, useState } from 'react'
import { barsText, placeChord, sectionChords, slotsOf, type Cursor } from '../model/bars.ts'
import {
  addBar,
  addTabColumns,
  clearCell,
  moveChordIn,
  deleteBar,
  duplicateBar,
  removeTabColumn,
  setBarDivision,
  setHandTab,
  setTabCell,
} from '../model/edit.ts'
import { initialHandTab } from '../model/tab.ts'
import type { Pattern, Section, Song, Voicings } from '../model/types.ts'
import { QUALITIES, ROOTS, parseChord } from '../theory/chords.ts'
import { diatonic } from '../theory/keys.ts'
import { LABELS, stringCount } from '../theory/tuning.ts'
import { BarGrid, BarTools } from './BarGrid.tsx'
import { songShape } from '../model/songVoicings.ts'
import { Lyrics } from './Lyrics.tsx'

export interface SectionActions {
  /** Change this section, applied to its latest state. */
  edit: (fn: (sec: Section) => Section) => void
  copy: () => void
  /** Add a repeat of this section below it. */
  repeat: () => void
  /** For a repeat: make it an ordinary section with its own copy of the content. */
  unlink: () => void
  /** For a repeat: go to the section it plays. */
  editOriginal: () => void
  move: (dir: -1 | 1) => void
  remove: () => void
}

export function SectionEditor({
  song,
  sec,
  original,
  index,
  voicings,
  width,
  cursor,
  setCursor,
  actions,
  notify,
}: {
  song: Song
  sec: Section
  /** The section whose content this one plays: itself, or the original of a repeat. */
  original: Section
  index: number
  voicings: Voicings
  width: number
  cursor: Cursor | null
  setCursor: (c: Cursor | null) => void
  actions: SectionActions
  notify: (msg: string) => void
}) {
  const n = slotsOf(song.time)
  const { edit } = actions

  const pick = (chord: string) => {
    // `edit` runs its function at once on the latest section, so the new cursor can be read back.
    let next: Cursor | null = null
    edit((s) => {
      const r = placeChord(s.bars, song.time, cursor, chord)
      next = r.cursor
      return { ...s, bars: r.bars }
    })
    if (next) setCursor(next)
  }

  const head = <SectionHead song={song} sec={sec} index={index} actions={actions} />

  if (sec.repeatOf)
    return (
      <section className="card repeat-card" id={'sec-' + sec.id} aria-label={`Section: ${sec.name || 'untitled'}, a repeat of ${original.name || 'untitled'}`}>
        {head}
        <p className="repeat-note">
          Repeat of <b>{original.name || 'untitled'}</b>. It plays the same bars, lyrics and tab, and follows any change to them.
        </p>
        {barsText(original, song.time, 0) && <p className="progline">{barsText(original, song.time, 0)}</p>}
        {original.lyrics.trim() && <Lyrics text={original.lyrics} steps={0} showChords />}
        <div className="row">
          <button type="button" className="btn sm" onClick={actions.editOriginal}>
            Edit original
          </button>
          <button
            type="button"
            className="btn sm"
            title="Make this an ordinary section with its own copy of the bars and lyrics"
            onClick={actions.unlink}
          >
            Unlink
          </button>
        </div>
      </section>
    )

  return (
    <section className="card" id={'sec-' + sec.id} aria-label={`Section: ${sec.name || 'untitled'}`}>
      {head}
      <h4 className="f">
        Chord progression · {song.time} · {sec.bars.length} bar{sec.bars.length === 1 ? '' : 's'}
      </h4>
      <BarGrid
        time={song.time}
        sec={sec}
        cursor={cursor}
        width={width}
        onSelect={setCursor}
        onClearCell={(c) => edit((s) => clearCell(s, c.bar, c.slot))}
        onMoveChord={(bar, from, to) => {
          edit((s) => moveChordIn(s, song.time, bar, from, to))
          setCursor({ bar, slot: to })
        }}
      />
      <BarTools
        time={song.time}
        sec={sec}
        cursor={cursor}
        onDivision={(d) => {
          if (!cursor) return
          const r = setBarDivision(song, sec, cursor.bar, d, cursor.slot)
          edit(() => r.sec)
          setCursor({ bar: cursor.bar, slot: r.slot })
        }}
        onClear={() => cursor && edit((s) => clearCell(s, cursor.bar, cursor.slot))}
        onDuplicate={() => {
          if (!cursor) return
          edit((s) => duplicateBar(s, cursor.bar))
          setCursor({ bar: cursor.bar + 1, slot: 0 })
        }}
        onDelete={() => {
          if (!cursor) return
          edit((s) => deleteBar(s, cursor.bar, n))
          setCursor(null)
        }}
        onAdd={() => {
          edit((s) => addBar(s, n))
          setCursor({ bar: sec.bars.length, slot: 0 })
        }}
      />
      <p className="small muted hint">Pick a bar or slot, then a chord. Placing a chord moves on to the next beat, and an empty slot holds the chord before it. Drag the bar on a chord's left edge to change where it starts. With the keyboard, arrow keys move between slots, Shift with Left or Right moves the selected chord, and Delete clears one.</p>
      <ChordPicker song={song} onPick={pick} notify={notify} />

      <LyricsField sec={sec} song={song} onChange={(lyrics) => edit((s) => ({ ...s, lyrics }))} />

      {song.tablature && <TabField song={song} sec={sec} voicings={voicings} edit={edit} />}
    </section>
  )
}

function SectionHead({ song, sec, index, actions }: { song: Song; sec: Section; index: number; actions: SectionActions }) {
  const { edit } = actions
  return (
    <div className="sechead">
      <input
        type="text"
        value={sec.name}
        id={'secname-' + sec.id}
        aria-label="Section name"
        onChange={(e) => {
          const name = e.target.value
          edit((s) => ({ ...s, name }))
        }}
      />
      <button
        type="button"
        className="btn sm"
        title={sec.repeatOf ? 'Add another repeat below' : 'Copy this section below'}
        onClick={actions.copy}
      >
        Copy
      </button>
      {!sec.repeatOf && (
        <button type="button" className="btn sm" title="Add a repeat below that plays this section and follows its changes" onClick={actions.repeat}>
          Repeat
        </button>
      )}
      <button type="button" className="btn sm" aria-label="Move section up" disabled={index === 0} onClick={() => actions.move(-1)}>
        ↑
      </button>
      <button
        type="button"
        className="btn sm"
        aria-label="Move section down"
        disabled={index === song.sections.length - 1}
        onClick={() => actions.move(1)}
      >
        ↓
      </button>
      <button
        type="button"
        className="btn sm danger"
        aria-label="Delete section"
        disabled={song.sections.length <= 1}
        title={song.sections.length <= 1 ? 'A song needs at least one section' : 'Delete section'}
        onClick={actions.remove}
      >
        ✕
      </button>
    </div>
  )
}

function ChordPicker({ song, onPick, notify }: { song: Song; onPick: (chord: string) => void; notify: (msg: string) => void }) {
  const [root, setRoot] = useState<string>(song.key)
  const [suffix, setSuffix] = useState('')
  const [free, setFree] = useState('')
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
    <>
      <div className="row palette" role="group" aria-label={`Chords in ${song.key} ${song.mode}`}>
        {diatonic(song.key, song.mode).map((p) => (
          <button key={p.numeral} type="button" className="pal" onClick={() => onPick(p.name)}>
            <b>{p.name}</b>
            <small>{p.numeral}</small>
          </button>
        ))}
      </div>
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
        <button type="button" className="btn sm" onClick={() => onPick(root + suffix)}>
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
    </>
  )
}

function LyricsField({ sec, song, onChange }: { sec: Section; song: Song; onChange: (lyrics: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null)
  const chips = [...new Set(sectionChords(sec, song.time))]
  const id = 'lyr-' + sec.id

  useLayoutEffect(() => {
    const ta = ref.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.max(110, ta.scrollHeight + 4) + 'px'
    if (caret.current !== null) {
      ta.focus()
      ta.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  }, [sec.lyrics])

  const insert = (chord: string) => {
    const ta = ref.current
    const v = sec.lyrics
    const start = ta ? ta.selectionStart : v.length
    const end = ta ? ta.selectionEnd : v.length
    const mark = `[${chord}]`
    caret.current = start + mark.length
    onChange(v.slice(0, start) + mark + v.slice(end))
  }

  return (
    <>
      <label className="f lyrics-label" htmlFor={id}>
        Lyrics with chords
      </label>
      <textarea
        ref={ref}
        id={id}
        value={sec.lyrics}
        placeholder="Write [G]chords in [Em]brackets right before the word they land on."
        spellCheck
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="row chips">
        <span className="small muted">Insert at cursor:</span>
        {chips.length ? (
          chips.map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              // Keep the textarea's selection: don't take focus on mousedown
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(c)}
            >
              {c}
            </button>
          ))
        ) : (
          <span className="small muted">add chords to the bars first</span>
        )}
      </div>
    </>
  )
}

function TabField({
  song,
  sec,
  voicings,
  edit,
}: {
  song: Song
  sec: Section
  voicings: Voicings
  edit: (fn: (sec: Section) => Section) => void
}) {
  const inst = song.instrument
  const custom = sec.tab[inst]
  const labels = LABELS[inst]
  const ns = stringCount(inst)
  const id = 'pat-' + sec.id
  return (
    <>
      <div className="row tabfield">
        <label className="f inline" htmlFor={id}>
          Auto tab pattern
        </label>
        <select
          id={id}
          value={sec.pattern}
          onChange={(e) => {
            const pattern = e.target.value as Pattern
            edit((s) => ({ ...s, pattern }))
          }}
        >
          <option value="arpeggio">Arpeggio (every 8th)</option>
          <option value="strum">Strum (every beat)</option>
          <option value="boom-chuck">Boom chuck (bass on 1, chord after)</option>
          <option value="kurt-vile-picker">Kurt Vile Picker (thumb bass, fingers on the top strings)</option>
        </select>
        <span className="spacer" />
        {custom ? (
          <button type="button" className="btn sm" onClick={() => edit((s) => setHandTab(s, inst, null))}>
            Back to auto tab
          </button>
        ) : (
          <button
            type="button"
            className="btn sm"
            onClick={() =>
              edit((s) => setHandTab(s, inst, initialHandTab(s, song.time, inst, (k, name) => songShape(song, voicings, inst, k, name))))
            }
          >
            Hand-edit {inst} tab
          </button>
        )}
      </div>
      {custom && (
        <>
          <p className="small muted">
            Hand-edited tab stays as typed and ignores transpose and capo. Enter a fret number or x, or leave blank.
          </p>
          <div className="scrollx">
            <table className="tabgrid">
              <tbody>
                {labels.map((lb, r) => (
                  <tr key={r}>
                    <th scope="row">{lb}</th>
                    {custom.cols.map((c, ci) => (
                      <td key={ci} className={ci % slotsOf(song.time) === 0 && ci ? 'barline' : undefined}>
                        <input
                          inputMode="numeric"
                          maxLength={2}
                          value={c[r] ?? ''}
                          aria-label={`String ${lb}, step ${ci + 1}`}
                          onChange={(e) => {
                            const v = e.target.value
                            edit((s) => setTabCell(s, inst, ci, r, v))
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row tabcols">
            <button type="button" className="btn sm" onClick={() => edit((s) => addTabColumns(s, inst, 1, ns))}>
              + 1 step
            </button>
            <button type="button" className="btn sm" onClick={() => edit((s) => addTabColumns(s, inst, slotsOf(song.time), ns))}>
              + 1 bar
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={custom.cols.length <= 1}
              onClick={() => edit((s) => removeTabColumn(s, inst))}
            >
              − 1 step
            </button>
          </div>
        </>
      )}
    </>
  )
}
