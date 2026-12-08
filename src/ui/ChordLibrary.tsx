import { useState } from 'react'
import { sectionChords } from '../model/bars.ts'
import { lyricChordNames } from '../model/lyrics.ts'
import type { ChordLibrary as Library, Instrument, Song } from '../model/types.ts'
import { QUALITIES, ROOTS, parseChord, type QualityId } from '../theory/chords.ts'
import {
  STANDARD_KEYS,
  chordKeyFor,
  editedCount,
  isStandardKey,
  missingKeys,
  removeShape,
  resetToSeeded,
  setShape,
  shapeSource,
  sortKeys,
} from '../theory/library.ts'
import { defaultFrets } from '../theory/seeder.ts'
import { formatFrets, parseFrets, stringCount } from '../theory/tuning.ts'
import { ChordDiagram } from './ChordDiagram.tsx'
import { Segmented } from './controls.tsx'

const INSTRUMENT_OPTIONS = [
  { value: 'guitar', label: 'Guitar' },
  { value: 'ukulele', label: 'Ukulele' },
] as const

const example = (inst: Instrument) => (inst === 'guitar' ? 'x,0,2,0,1,0' : '0,2,0,0')

/** Every chord name the songs use, in bars and lyrics. */
const songChordNames = (songs: readonly Song[]): string[] =>
  songs.flatMap((s) => s.sections.flatMap((sec) => [...sectionChords(sec, s.time), ...lyricChordNames(sec.lyrics)]))

export function ChordLibrary({
  songs,
  library,
  custom,
  onSave,
  notify,
}: {
  songs: readonly Song[]
  library: Library
  custom: Library
  onSave: (custom: Library) => void
  notify: (msg: string) => void
}) {
  const [inst, setInst] = useState<Instrument>('guitar')
  const [quality, setQuality] = useState<QualityId | 'all'>('all')
  const [editing, setEditing] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [newName, setNewName] = useState('')
  const [newFrets, setNewFrets] = useState('')

  const shapes = library[inst]
  const edited = editedCount(custom, inst)
  const extras = sortKeys(Object.keys(shapes).filter((k) => !isStandardKey(k)))
  const missing = missingKeys(songChordNames(songs), library, inst)
  const n = stringCount(inst)

  const save = (key: string, text: string): boolean => {
    const f = parseFrets(text, n)
    if (!f) {
      notify(`Enter ${n} values, like ${example(inst)}.`)
      return false
    }
    onSave(setShape(custom, inst, key, f))
    return true
  }

  const addChord = () => {
    const key = chordKeyFor(newName)
    if (!key) {
      notify('Enter a chord name without a slash, like Am7.')
      return
    }
    const existed = key in shapes
    if (save(key, newFrets)) {
      notify(existed ? `Updated ${key}.` : `Added ${key}.`)
      setNewName('')
      setNewFrets('')
    }
  }

  const card = (key: string) => (
    <ChordCard
      key={key}
      inst={inst}
      chordKey={key}
      shape={shapes[key] ?? null}
      source={shapeSource(custom, inst, key)}
      editing={editing === key}
      onEdit={() => setEditing(key)}
      onCancel={() => setEditing(null)}
      onSave={(text) => save(key, text) && setEditing(null)}
      onSeeded={() => {
        onSave(removeShape(custom, inst, key))
        setEditing(null)
      }}
      onRemove={() => {
        onSave(removeShape(custom, inst, key))
        setEditing(null)
        notify(`Removed ${key}.`)
      }}
    />
  )

  const visible = (key: string) => {
    if (quality === 'all') return true
    const p = parseChord(key)
    return p?.qual === quality
  }

  return (
    <>
      <div className="row">
        <h1 className="page">Chords</h1>
        <div className="spacer" />
        <Segmented<Instrument>
          label="Instrument"
          value={inst}
          options={INSTRUMENT_OPTIONS}
          onChange={(v) => {
            setInst(v)
            setEditing(null)
            setConfirmReset(false)
          }}
        />
      </div>
      <div className="row filters" role="group" aria-label="Quality">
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
          {Object.keys(shapes).length} {inst} chords: a shape for every root in major, minor, 7th and diminished, plus your own.
          {edited ? ` ${edited} seeded shape${edited === 1 ? ' is' : 's are'} edited.` : ''} Edit any shape, or add chords below.
        </p>
        <div className="row">
          {confirmReset ? (
            <>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  onSave(resetToSeeded(custom, inst))
                  setConfirmReset(false)
                  notify(`Reset ${edited} ${inst} chord${edited === 1 ? '' : 's'} to seeded shapes.`)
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
              Reset {inst} chords to seeded shapes
            </button>
          )}
        </div>
        <p className="small muted">Your own chords are kept when you reset.</p>
      </section>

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

      {ROOTS.map((root) => {
        const keys = STANDARD_KEYS.filter((k) => parseChord(k)?.root === ROOTS.indexOf(root) && visible(k))
        return (
          <section key={root} aria-label={`${root} chords`}>
            <h2 className="rootlabel">{root}</h2>
            <div className="cgrid">{keys.map(card)}</div>
          </section>
        )
      })}

      {quality === 'all' && extras.length > 0 && (
        <section aria-label="Your own chords">
          <h2 className="rootlabel">Your own chords</h2>
          <div className="cgrid">{extras.map(card)}</div>
        </section>
      )}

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
              <input id="nc-name" type="text" placeholder="Am7" value={newName} onChange={(e) => setNewName(e.target.value)} />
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
    </>
  )
}

function ChordCard({
  inst,
  chordKey,
  shape,
  source,
  editing,
  onEdit,
  onCancel,
  onSave,
  onSeeded,
  onRemove,
}: {
  inst: Instrument
  chordKey: string
  shape: number[] | null
  source: 'seeded' | 'edited' | 'added'
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onSave: (text: string) => void
  onSeeded: () => void
  onRemove: () => void
}) {
  const current = shape ? formatFrets(shape).replace(/ /g, ',') : ''
  const [text, setText] = useState(current)
  const hasSeed = defaultFrets(inst, chordKey) !== null
  return (
    <div className={'chordcard' + (source === 'seeded' ? '' : ' custom')}>
      <ChordDiagram name={chordKey} shape={shape} />
      <div className="small muted mono">{shape ? formatFrets(shape) : 'missing'}</div>
      {source !== 'seeded' && <div className="badge">{source}</div>}
      {editing ? (
        <form
          className="cedit"
          onSubmit={(e) => {
            e.preventDefault()
            onSave(text)
          }}
        >
          <input type="text" value={text} aria-label={`Frets for ${chordKey}`} autoFocus onChange={(e) => setText(e.target.value)} />
          <div className="acts">
            <button type="submit" className="btn sm primary">
              Save
            </button>
            {source === 'edited' && hasSeed && (
              <button type="button" className="btn sm" onClick={onSeeded}>
                Seeded
              </button>
            )}
            {source === 'added' && (
              <button type="button" className="btn sm danger" onClick={onRemove}>
                Remove
              </button>
            )}
            <button type="button" className="btn sm" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="acts">
          <button type="button" className="btn sm" aria-label={`Edit ${chordKey}`}
            onClick={() => {
              setText(current)
              onEdit()
            }}
          >
            Edit
          </button>
        </div>
      )}
    </div>
  )
}
