import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { barsText, PHRASE, slotsOf, type Cursor } from '../model/bars.ts'
import {
  addBar,
  addPhrase,
  addTabColumns,
  clearCell,
  deleteBar,
  deletePhrase,
  duplicateBar,
  duplicatePhrase,
  movePhrase,
  removeTabColumn,
  setBarDivision,
  setHandTab,
  setTabCell,
} from '../model/edit.ts'
import { initialHandTab } from '../model/tab.ts'
import type { Pattern, Section, Song, Voicings } from '../model/types.ts'
import { LABELS, stringCount } from '../theory/tuning.ts'
import { BarGrid, BarTools, type PhraseOp } from './BarGrid.tsx'
import { Menu } from './controls.tsx'
import { hasOwnLyrics, setRepeatLyrics } from '../model/repeats.ts'
import { songShape } from '../model/songVoicings.ts'
import { Lyrics } from './Lyrics.tsx'

export interface SectionActions {
  /** Change this section, applied to its latest state. */
  edit: (fn: (sec: Section) => Section) => void
  copy: () => void
  /** Add a repeat of this section as the last section. */
  repeat: () => void
  /** For a repeat: make it an ordinary section with its own copy of the content. */
  unlink: () => void
  /** For a repeat: go to the section it plays. */
  editOriginal: () => void
  move: (dir: -1 | 1) => void
  remove: () => void
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * One section of the editor: a row that names it and sums up its chords, and, when open,
 * its bars, lyrics and tab. Chords come from the editor's dock, not from here.
 */
export function SectionEditor({
  song,
  sec,
  original,
  index,
  voicings,
  width,
  open,
  onToggle,
  cursor,
  setCursor,
  lyricsTarget,
  onLyricsFocus,
  insertRef,
  actions,
}: {
  song: Song
  sec: Section
  /** The section whose content this one plays: itself, or the original of a repeat. */
  original: Section
  index: number
  voicings: Voicings
  width: number
  open: boolean
  onToggle: () => void
  cursor: Cursor | null
  setCursor: (c: Cursor | null) => void
  /** The dock is inserting chords into these lyrics. */
  lyricsTarget: boolean
  onLyricsFocus: () => void
  /** Set while open: where the lyrics field puts its insert-at-caret function for the dock. */
  insertRef?: RefObject<((chord: string) => void) | null>
  actions: SectionActions
}) {
  const n = slotsOf(song.time)
  const { edit } = actions
  const name = sec.name || 'Untitled'
  const bodyId = 'secbody-' + sec.id
  const prog = barsText(original, song.time, 0)
  const lines = original.lyrics.split('\n').filter((l) => l.trim()).length
  const ownLyrics = hasOwnLyrics(sec)
  const originalName = original.name || 'untitled'
  const meta = sec.repeatOf
    ? `repeat of ${originalName}` + (ownLyrics ? ', modified lyrics' : '')
    : plural(sec.bars.length, 'bar') + (lines ? ' · ' + plural(lines, 'line') : '')
  // A repeat shows a lyrics box once it has modified lyrics or the user starts modifying them.
  const [writing, setWriting] = useState(false)
  useEffect(() => {
    if (!open) setWriting(false)
  }, [open])
  const lyricsOpen = ownLyrics || writing

  const phraseOp = (p: number, op: PhraseOp) => {
    if (op === 'duplicate') {
      edit((s) => duplicatePhrase(s, p, n))
      setCursor({ bar: (p + 1) * PHRASE, slot: 0 })
    } else if (op === 'delete') {
      edit((s) => deletePhrase(s, p, n))
      setCursor(null)
    } else {
      const dir = op === 'up' ? -1 : 1
      edit((s) => movePhrase(s, p, dir, n))
      setCursor(null)
    }
  }

  const menu = (
    <Menu
      icon
      label={`Actions for ${name}`}
      items={[
        { label: sec.repeatOf ? 'Add another repeat' : 'Copy', icon: 'copy', onSelect: actions.copy },
        ...(sec.repeatOf
          ? []
          : [{ label: 'Repeat', icon: 'repeat' as const, title: 'A repeat plays this section and follows its changes', onSelect: actions.repeat }]),
        { label: 'Move up', icon: 'up', disabled: index === 0, onSelect: () => actions.move(-1) },
        { label: 'Move down', icon: 'down', disabled: index === song.sections.length - 1, onSelect: () => actions.move(1) },
        {
          label: 'Delete section',
          icon: 'trash',
          danger: true,
          disabled: song.sections.length <= 1,
          title: song.sections.length <= 1 ? 'A song needs at least one section' : undefined,
          onSelect: actions.remove,
        },
      ]}
    />
  )

  return (
    <section className={'secitem' + (open ? ' open' : '')} id={'sec-' + sec.id} aria-label={`Section: ${name}`}>
      <div className="sechead">
        {open ? (
          <>
            <button type="button" className="sectoggle chevbtn" aria-expanded aria-controls={bodyId} aria-label={`Close ${name}`} onClick={onToggle}>
              <span className="chev" aria-hidden="true" />
            </button>
            <input
              type="text"
              className="secname"
              value={sec.name}
              id={'secname-' + sec.id}
              aria-label="Section name"
              placeholder="Section name"
              onChange={(e) => {
                const v = e.target.value
                edit((s) => ({ ...s, name: v }))
              }}
            />
            <span className="small muted secmeta">{meta}</span>
          </>
        ) : (
          <button type="button" className="sectoggle" aria-expanded={false} onClick={onToggle}>
            <span className="chev" aria-hidden="true" />
            <span className="sectitle">
              <b>{name}</b>
              <span className="small muted">{meta}</span>
            </span>
            <span className="secprog">{/[^–| ]/.test(prog) ? (sec.repeatOf ? '↻ ' : '') + prog : 'No chords yet'}</span>
          </button>
        )}
        {menu}
      </div>

      {open && sec.repeatOf && (
        <div className="secbody" id={bodyId}>
          <p className="repeat-note">
            Repeat of <b>{originalName}</b>. Same bars and tab.
            {lyricsOpen ? ' Modified lyrics.' : ` Same ${originalName} lyrics, unless you modify them.`}
          </p>
          {/[^–| ]/.test(prog) && <p className="repeat-prog">↻ {prog}</p>}
          {lyricsOpen ? (
            <LyricsField
              sec={sec}
              label="Modified lyrics"
              placeholder={`Words to the ${originalName} chords. Add [G]chords in brackets, or pick them from the chord bar below. Leave empty to sing the standard ${originalName} lyrics.`}
              active={lyricsTarget}
              onFocus={onLyricsFocus}
              insertRef={insertRef}
              onChange={(lyrics) => edit((s) => setRepeatLyrics(s, lyrics))}
            />
          ) : (
            original.lyrics.trim() && <Lyrics text={original.lyrics} steps={0} showChords />
          )}
          <div className="row">
            {lyricsOpen ? (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  edit((s) => setRepeatLyrics(s, ''))
                  setWriting(false)
                  // The lyrics box goes away, so the chord dock does too.
                  setCursor(null)
                }}
              >
                Standard lyrics
              </button>
            ) : (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  // Start from the original's lyrics, to change only what differs.
                  edit((s) => setRepeatLyrics(s, original.lyrics))
                  setWriting(true)
                  requestAnimationFrame(() => document.getElementById('lyr-' + sec.id)?.focus())
                }}
              >
                Modify lyrics
              </button>
            )}
            <button type="button" className="btn sm" onClick={actions.editOriginal}>
              Edit original
            </button>
            <button
              type="button"
              className="btn sm"
              title="Make this an ordinary section with its own copy of the bars, tab and lyrics"
              onClick={actions.unlink}
            >
              Unlink
            </button>
          </div>
        </div>
      )}

      {open && !sec.repeatOf && (
        <div className="secbody" id={bodyId}>
          <BarGrid
            time={song.time}
            sec={sec}
            cursor={cursor}
            width={width}
            onSelect={setCursor}
            onClearCell={(c) => edit((s) => clearCell(s, c.bar, c.slot))}
            onPhrase={phraseOp}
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
            onDone={() => setCursor(null)}
            onDelete={() => {
              if (!cursor) return
              edit((s) => deleteBar(s, cursor.bar, n))
              setCursor(null)
            }}
          />
          <div className="row adds">
            <button
              type="button"
              className="btn add"
              onClick={() => {
                const at = Math.ceil(sec.bars.length / PHRASE) * PHRASE
                edit((s) => addPhrase(s, n))
                setCursor({ bar: at, slot: 0 })
              }}
            >
              + Add phrase
            </button>
            <button
              type="button"
              className="btn add"
              onClick={() => {
                edit((s) => addBar(s, n))
                setCursor({ bar: sec.bars.length, slot: 0 })
              }}
            >
              + Add bar
            </button>
          </div>

          <LyricsField
            sec={sec}
            active={lyricsTarget}
            onFocus={onLyricsFocus}
            insertRef={insertRef}
            onChange={(lyrics) => edit((s) => ({ ...s, lyrics }))}
          />

          {song.tablature && <TabField song={song} sec={sec} voicings={voicings} edit={edit} />}
        </div>
      )}
    </section>
  )
}

function LyricsField({
  sec,
  label = 'Lyrics with chords',
  placeholder = 'Write [G]chords in [Em]brackets right before the word they land on, or pick them from the chord bar below.',
  active,
  onFocus,
  insertRef,
  onChange,
}: {
  sec: Section
  label?: string
  placeholder?: string
  active: boolean
  onFocus: () => void
  insertRef?: RefObject<((chord: string) => void) | null>
  onChange: (lyrics: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null)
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

  // Hand the dock a way to insert at the caret, kept current with the latest lyrics.
  useEffect(() => {
    if (!insertRef) return
    const insert = (chord: string) => {
      const ta = ref.current
      const v = sec.lyrics
      const start = ta ? ta.selectionStart : v.length
      const end = ta ? ta.selectionEnd : v.length
      const mark = `[${chord}]`
      caret.current = start + mark.length
      onChange(v.slice(0, start) + mark + v.slice(end))
    }
    insertRef.current = insert
    return () => {
      if (insertRef.current === insert) insertRef.current = null
    }
  })

  return (
    <>
      <label className="f lyrics-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        className={active ? 'docked' : undefined}
        value={sec.lyrics}
        placeholder={placeholder}
        spellCheck
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
      />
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
