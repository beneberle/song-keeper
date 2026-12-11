import { useRef, useState } from 'react'
import { sectionChords } from '../model/bars.ts'
import { lyricChordNames } from '../model/lyrics.ts'
import type { ChordLibrary as Library, CustomChords, Instrument, Song, Voicings } from '../model/types.ts'
import { barreCandidates, barresFor, toggleBarre, type Barre } from '../theory/barres.ts'
import { QUALITIES, ROOTS, parseChord, type QualityId } from '../theory/chords.ts'
import {
  STANDARD_KEYS,
  chordKeyFor,
  editedCount,
  isStandardKey,
  missingKeys,
  addVoicing,
  editVoicing,
  makePrimary,
  removeVoicing,
  resetChord,
  resetToSeeded,
  setShape,
  shapeSource,
  sortKeys,
} from '../theory/library.ts'
import { defaultFrets } from '../theory/seeder.ts'
import type { Shape } from '../theory/tuning.ts'
import { formatFrets, parseFrets, stringCount } from '../theory/tuning.ts'
import { ChordDiagram } from './ChordDiagram.tsx'
import { SelectButton } from './controls.tsx'

const CORE_IDS = new Set<QualityId>(QUALITIES.filter((q) => q.core).map((q) => q.id))

const INSTRUMENT_OPTIONS = [
  { value: 'guitar', label: 'Guitar' },
  { value: 'ukulele', label: 'Ukulele' },
] as const

const example = (inst: Instrument) => (inst === 'guitar' ? 'x,0,2,0,1,0' : '0,2,0,0')

/** Every chord name the songs use, in bars and lyrics. */
const songChordNames = (songs: readonly Song[]): string[] =>
  songs.flatMap((s) => s.sections.flatMap((sec) => [...sectionChords(sec, s.time), ...lyricChordNames(sec.lyrics)]))

type QualityFilter = QualityId | 'all' | 'core'

export function ChordLibrary({
  songs,
  library,
  voicings,
  custom,
  onSave,
  notify,
  canEdit,
}: {
  songs: readonly Song[]
  library: Library
  voicings: Voicings
  custom: CustomChords
  onSave: (custom: CustomChords) => void
  notify: (msg: string) => void
  /** False when signed out: chords and their voicings can be looked at but not changed. */
  canEdit: boolean
}) {
  const [inst, setInst] = useState<Instrument>('guitar')
  const [quality, setQuality] = useState<QualityFilter>('core')
  /** The chord whose voicings panel is open. */
  const [open, setOpen] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [newName, setNewName] = useState('')
  const [newFrets, setNewFrets] = useState('')

  const cv = custom.voicings
  const saveV = (v: Voicings) => onSave({ ...custom, voicings: v })
  const shapes = library[inst]
  const edited = editedCount(cv, inst)
  const extras = sortKeys(Object.keys(shapes).filter((k) => !isStandardKey(k)))
  const missing = missingKeys(songChordNames(songs), library, inst)
  const n = stringCount(inst)

  const read = (text: string): Shape | null => {
    const f = parseFrets(text, n)
    if (!f) notify(`Enter ${n} values, like ${example(inst)}.`)
    return f
  }

  const addChord = () => {
    const key = chordKeyFor(newName)
    if (!key) {
      notify('Enter a chord name without a slash, like Cmaj7#11.')
      return
    }
    const f = read(newFrets)
    if (f) {
      const existed = key in shapes
      saveV(existed ? addVoicing(cv, inst, key, f) : setShape(cv, inst, key, f))
      notify(existed ? `Added a voicing to ${key}.` : `Added ${key}.`)
      setOpen(key)
      setNewName('')
      setNewFrets('')
    }
  }

  /** Close the open voicing panel and give focus back to the button that opened it. */
  const closePanel = () => {
    const key = open
    setOpen(null)
    requestAnimationFrame(() => {
      const btn = [...document.querySelectorAll<HTMLButtonElement>('[data-voicings]')].find((b) => b.dataset.voicings === key)
      btn?.focus()
    })
  }

  const card = (key: string) => {
    const list = voicings[inst][key] ?? []
    const isOpen = open === key
    return [
      <ChordCard
        key={key}
        chordKey={key}
        shape={shapes[key] ?? null}
        count={list.length}
        source={shapeSource(cv, inst, key)}
        open={isOpen}
        onToggle={() => setOpen(isOpen ? null : key)}
      />,
      isOpen && (
        <VoicingPanel
          key={key + '-voicings'}
          inst={inst}
          chordKey={key}
          list={list}
          source={shapeSource(cv, inst, key)}
          canEdit={canEdit}
          read={read}
          onClose={closePanel}
          onEdit={(i, f) => saveV(editVoicing(cv, inst, key, i, f))}
          onAdd={(f) => {
            saveV(addVoicing(cv, inst, key, f))
            notify(`Added a voicing to ${key}.`)
          }}
          onPrimary={(i) => {
            saveV(makePrimary(cv, inst, key, i))
            notify(`${key} now uses that voicing in songs.`)
          }}
          onRemove={(i) => saveV(removeVoicing(cv, inst, key, i))}
          barresOf={(f) => barresFor(custom.barres, f)}
          onToggleBarre={(f, b) => onSave({ ...custom, barres: toggleBarre(custom.barres, f, b) })}
          onReset={() => {
            saveV(resetChord(cv, inst, key))
            if (!defaultFrets(inst, key)) setOpen(null)
            notify(defaultFrets(inst, key) ? `${key} is back to its seeded voicings.` : `Removed ${key}.`)
          }}
        />
      ),
    ]
  }

  const visible = (key: string) => {
    if (quality === 'all') return true
    const q = parseChord(key)?.qual
    if (quality === 'core') return !!q && CORE_IDS.has(q)
    return q === quality
  }

  return (
    <>
      <div className="row">
        <h1 className="page">Chords</h1>
        <div className="spacer" />
        <SelectButton<Instrument>
          label="Instrument"
          value={inst}
          options={INSTRUMENT_OPTIONS}
          onChange={(v) => {
            setInst(v)
            setOpen(null)
            setConfirmReset(false)
          }}
        />
      </div>
      <div className="row filters" role="group" aria-label="Quality">
        <button type="button" className="chip" aria-pressed={quality === 'core'} onClick={() => setQuality('core')}>
          Core
        </button>
        <button type="button" className="chip" aria-pressed={quality === 'all'} onClick={() => setQuality('all')}>
          All
        </button>
        {QUALITIES.map((q) => (
          <button key={q.id} type="button" className="chip" aria-pressed={quality === q.id} onClick={() => setQuality(q.id)}>
            {q.label}
          </button>
        ))}
      </div>

      <section className="card">
        <h3>Chord seeder</h3>
        <p className="small muted">
          {Object.keys(shapes).length} {inst} chords: every root in {QUALITIES.length} qualities, plus your own. Each chord has a
          primary voicing, used in songs, and alternates you can switch to.
          {edited ? ` ${edited} seeded chord${edited === 1 ? ' is' : 's are'} changed.` : ''}{' '}
          {canEdit ? "Open a chord's voicings to edit, add or reorder them." : "Open a chord's voicings to see them."}
        </p>
        {canEdit && (
          <>
            <div className="row">
              {confirmReset ? (
                <>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => {
                      saveV(resetToSeeded(cv, inst))
                      setConfirmReset(false)
                      notify(`Reset ${edited} ${inst} chord${edited === 1 ? '' : 's'} to seeded voicings.`)
                    }}
                  >
                    Yes, reset {edited} chord{edited === 1 ? '' : 's'}
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                    Keep them
                  </button>
                </>
              ) : (
                <button type="button" className="btn danger" disabled={!edited} onClick={() => setConfirmReset(true)}>
                  Reset {inst} chords to seeded voicings
                </button>
              )}
            </div>
            <p className="small muted">Your own chords are kept when you reset.</p>
          </>
        )}
      </section>

      {canEdit && (
        <section className="card">
          <h3>Fill missing chords</h3>
          {missing.length ? (
            <>
              <p className="small muted">These chords appear in your songs but have no {inst} shape yet. Pick one to add its shape.</p>
              <div className="row">
                {missing.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setNewName(k)
                      setNewFrets('')
                      document.getElementById('nc-frets')?.focus()
                    }}
                  >
                    + {k}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="small muted">Every chord in your songs has a {inst} shape.</p>
          )}
        </section>
      )}

      {ROOTS.map((root) => {
        const keys = STANDARD_KEYS.filter((k) => parseChord(k)?.root === ROOTS.indexOf(root) && visible(k))
        if (!keys.length) return null
        return (
          <section key={root} aria-label={`${root} chords`}>
            <h2 className="rootlabel">{root}</h2>
            <div className="cgrid">{keys.map(card)}</div>
          </section>
        )
      })}

      {(quality === 'all' || quality === 'core') && extras.length > 0 && (
        <section aria-label="Your own chords">
          <h2 className="rootlabel">Your own chords</h2>
          <div className="cgrid">{extras.map(card)}</div>
        </section>
      )}

      {canEdit && (
        <section className="card" aria-label="Add a chord">
          <h3>Add a chord</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              addChord()
            }}
          >
            <div className="grid2">
              <div className="field">
                <label className="f" htmlFor="nc-name">
                  Name
                </label>
                <input id="nc-name" type="text" placeholder="Cmaj7#11" value={newName} onChange={(e) => setNewName(e.target.value)} />
              </div>
              <div className="field">
                <label className="f" htmlFor="nc-frets">
                  Frets, low string first
                </label>
                <input
                  id="nc-frets"
                  type="text"
                  placeholder={example(inst)}
                  value={newFrets}
                  onChange={(e) => setNewFrets(e.target.value)}
                />
              </div>
            </div>
            <p className="small muted">Use x for a muted string. Separate with commas, or write single digits together like x02010.</p>
            <button type="submit" className="btn">
              Add {inst} chord
            </button>
          </form>
        </section>
      )}
    </>
  )
}

function ChordCard({
  chordKey,
  shape,
  count,
  source,
  open,
  onToggle,
}: {
  chordKey: string
  shape: Shape | null
  count: number
  source: 'seeded' | 'edited' | 'added'
  open: boolean
  onToggle: () => void
}) {
  return (
    <div className={'chordcard' + (source === 'seeded' ? '' : ' custom') + (open ? ' open' : '')}>
      <ChordDiagram name={chordKey} shape={shape} />
      <div className="small muted mono">{shape ? formatFrets(shape) : 'missing'}</div>
      {source !== 'seeded' && <div className="badge">{source}</div>}
      <div className="acts">
        <button type="button" className="btn sm" aria-expanded={open} data-voicings={chordKey} aria-label={`${chordKey}: ${count} voicing${count === 1 ? '' : 's'}`} onClick={onToggle}>
          {count} voicing{count === 1 ? '' : 's'}
        </button>
      </div>
    </div>
  )
}

/** Every voicing of one chord, primary first, with edit, reorder, remove and add. */
function VoicingPanel({
  inst,
  chordKey,
  list,
  source,
  canEdit,
  read,
  onClose,
  onEdit,
  onAdd,
  onPrimary,
  onRemove,
  onReset,
  barresOf,
  onToggleBarre,
}: {
  inst: Instrument
  chordKey: string
  list: readonly Shape[]
  source: 'seeded' | 'edited' | 'added'
  canEdit: boolean
  read: (text: string) => Shape | null
  onClose: () => void
  onEdit: (i: number, f: Shape) => void
  onAdd: (f: Shape) => void
  onPrimary: (i: number) => void
  onRemove: (i: number) => void
  onReset: () => void
  barresOf: (f: Shape) => Barre[]
  onToggleBarre: (f: Shape, b: Barre) => void
}) {
  const [editing, setEditing] = useState<number | null>(null)
  const [barring, setBarring] = useState<number | null>(null)
  const n = list[0]?.length ?? (inst === 'guitar' ? 6 : 4)
  /** Strings are numbered the usual way: 1 is the highest, n the lowest. */
  const barreLabel = (b: Barre) => `Fret ${b.fret}, strings ${n - b.from}–${n - b.to}`
  const [text, setText] = useState('')
  const [adding, setAdding] = useState('')
  const seeded = defaultFrets(inst, chordKey) !== null
  const canRemove = list.length > 1 || !seeded
  const panel = useRef<HTMLElement>(null)
  /** Leave the fret editor and put focus back on its Edit button. */
  const stopEditing = (i: number) => {
    setEditing(null)
    requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>(`[data-edit="${i}"]`)?.focus())
  }
  return (
    <section
      className="card voicings"
      aria-label={`${chordKey} voicings`}
      ref={panel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      <div className="row">
        <h3>
          {chordKey} <span className="muted small">{list.length} voicing{list.length === 1 ? '' : 's'}</span>
        </h3>
        <div className="spacer" />
        {canEdit && source !== 'seeded' && (
          <button type="button" className="btn sm" onClick={onReset}>
            {seeded ? 'Back to seeded voicings' : 'Remove chord'}
          </button>
        )}
        <button type="button" className="btn sm" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="vgrid">
        {list.map((f, i) => (
          <div key={f.join()} className={'chordcard' + (i === 0 ? ' primary' : '')}>
            {canEdit && (
              <button
                type="button"
                className="star vstar"
                aria-pressed={i === 0}
                disabled={i === 0}
                aria-label={i === 0 ? `Voicing 1 is the primary ${chordKey}` : `Make voicing ${i + 1} the primary ${chordKey}`}
                title={i === 0 ? 'Primary voicing, used in songs' : 'Make primary'}
                onClick={() => onPrimary(i)}
              >
                {i === 0 ? '★' : '☆'}
              </button>
            )}
            <ChordDiagram name={i === 0 ? 'Primary' : `#${i + 1}`} shape={f} />
            <div className="small muted mono">{formatFrets(f)}</div>
            {editing === i ? (
              <form
                className="cedit"
                onSubmit={(e) => {
                  e.preventDefault()
                  const g = read(text)
                  if (g) {
                    onEdit(i, g)
                    stopEditing(i)
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    stopEditing(i)
                  }
                }}
              >
                <input type="text" value={text} aria-label={`Frets for ${chordKey} voicing ${i + 1}`} autoFocus onChange={(e) => setText(e.target.value)} />
                <div className="acts">
                  <button type="submit" className="btn sm primary">
                    Save
                  </button>
                  <button type="button" className="btn sm" onClick={() => stopEditing(i)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : canEdit ? (
              <div className="acts">
                <button
                  type="button"
                  className="btn sm"
                  aria-label={`Edit ${chordKey} voicing ${i + 1}`}
                  data-edit={i}
                  onClick={() => {
                    setText(formatFrets(f).replace(/ /g, ','))
                    setEditing(i)
                  }}
                >
                  Edit
                </button>
                {canRemove && (
                  <button type="button" className="btn sm danger" aria-label={`Remove ${chordKey} voicing ${i + 1}`} onClick={() => onRemove(i)}>
                    Remove
                  </button>
                )}
                {barreCandidates(f).length > 0 && (
                  <button
                    type="button"
                    className="btn sm"
                    aria-expanded={barring === i}
                    aria-label={`Barres for ${chordKey} voicing ${i + 1}`}
                    onClick={() => setBarring(barring === i ? null : i)}
                  >
                    Barre
                  </button>
                )}
              </div>
            ) : null}
            {barring === i && editing !== i && (
              <div className="barres" role="group" aria-label={`Barres for ${chordKey} voicing ${i + 1}`}>
                {barreCandidates(f).map((b) => {
                  const on = barresOf(f).some((c) => c.fret === b.fret && c.from === b.from && c.to === b.to)
                  return (
                    <button key={barreLabel(b)} type="button" className="chip" aria-pressed={on} onClick={() => onToggleBarre(f, b)}>
                      {barreLabel(b)}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </div>
      {canEdit && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            const f = read(adding)
            if (f) {
              onAdd(f)
              setAdding('')
            }
          }}
        >
          <input
            type="text"
            placeholder={example(inst)}
            aria-label={`New ${chordKey} voicing, low string first`}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
          />
          <button type="submit" className="btn sm">
            Add voicing
          </button>
        </form>
      )}
    </section>
  )
}
