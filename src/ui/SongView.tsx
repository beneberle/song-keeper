import { useRef } from 'react'
import { barsText, sectionChords } from '../model/bars.ts'
import { songChords } from '../model/lyrics.ts'
import { arrangement } from '../model/repeats.ts'
import { sectionTab } from '../model/tab.ts'
import type { ChordLibrary, Instrument, Song } from '../model/types.ts'
import { displaySteps, keyNames } from '../theory/keys.ts'
import { LABELS } from '../theory/tuning.ts'
import { exportSong } from '../storage/files.ts'
import { fileStem, toChordPro } from '../model/chordpro.ts'
import { ChordDiagram } from './ChordDiagram.tsx'
import { FavoriteButton, Segmented, Stepper } from './controls.tsx'
import { signed } from './format.ts'
import { downloadBlob } from './download.ts'
import { printableHTML } from './printable.tsx'
import { useBarreOverrides } from './barreContext.ts'
import { hrefFor, useCharWidth, useContainerWidth, useTabOpen } from './hooks.ts'
import { Lyrics } from './Lyrics.tsx'
import { TabRows } from './TabBlock.tsx'

const INSTRUMENT_OPTIONS = [
  { value: 'guitar', label: 'Guitar' },
  { value: 'ukulele', label: 'Ukulele' },
] as const

/** The song sheet: header, then Chords, Tablature and Lyrics, in that order. */
export function SongSheet({
  song,
  library,
  tabOpen = true,
  onToggleTab,
}: {
  song: Song
  library: ChordLibrary
  /** Whether tablature is shown. Without `onToggleTab` the heading is plain (as on the printable page). */
  tabOpen?: boolean
  onToggleTab?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useContainerWidth(ref)
  const charWidth = useCharWidth()
  const inst = song.instrument
  const steps = displaySteps(song.transpose, song.capo)
  const keys = keyNames(song.key, song.mode, song.transpose, song.capo)
  const lookup = (key: string) => library[inst][key] ?? null

  const chords = songChords(song, steps)
  // Each section in order with repeats resolved. Content plays in full the first time; later times are marked as repeats.
  const order = arrangement(song)
  const hasRepeats = order.some((o) => o.repeat)
  // Songs with tablature turned off in the editor have no Tablature part.
  const tabs = !song.tablature
    ? []
    : order
        .filter((o) => !o.repeat)
        .map((o) => o.sec)
        .filter((sec) => sectionChords(sec, song.time).length > 0 || sec.tab[inst])
        .map((sec) => ({ sec, blocks: sectionTab(sec, song.time, steps, inst, lookup) }))
        .filter((t) => t.blocks.length > 0)
  const lyrics = order.filter((o) => o.sec.lyrics.trim())

  const sub = [
    song.artist,
    song.year,
    song.time,
    'Key ' + keys.sound,
    song.capo ? `Capo ${song.capo} · play ${keys.shape} shapes` : '',
    inst === 'guitar' ? 'Guitar' : 'Ukulele',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="card sheet" ref={ref}>
      <header className="sb-head">
        <h1>{song.title}</h1>
        <p>{sub}</p>
        {hasRepeats && (
          <p className="order">
            <span className="sr-only">Section order: </span>
            {order.map((o) => o.sec.name || 'Untitled').join(' · ')}
          </p>
        )}
      </header>

      <h3 className="part">Chords</h3>
      <div className="chordstrip">
        {chords.length ? (
          chords.map((c) => <ChordDiagram key={c.name} name={c.name} shape={c.key ? lookup(c.key) : null} />)
        ) : (
          <span className="muted">No chords yet.</span>
        )}
      </div>

      {tabs.length > 0 && (
        <>
          {onToggleTab ? (
            <h3 className="part">
              <button
                type="button"
                className="part-toggle"
                aria-expanded={tabOpen}
                aria-controls="sheet-tab"
                onClick={onToggleTab}
              >
                <span className="caret" aria-hidden="true">
                  ▸
                </span>
                Tablature
              </button>
            </h3>
          ) : (
            <h3 className="part">Tablature</h3>
          )}
          <div id="sheet-tab" hidden={!tabOpen}>
            {tabs.map(({ sec, blocks }) => (
              <section className="sec" key={sec.id}>
                <h4>
                  {sec.name} <span className="progline">{barsText(sec, song.time, steps)}</span>
                </h4>
                <TabRows blocks={blocks} labels={LABELS[inst]} width={width} charWidth={charWidth} />
              </section>
            ))}
          </div>
        </>
      )}

      {lyrics.length > 0 && (
        <>
          <h3 className="part">Lyrics</h3>
          {lyrics.map(({ sec, repeat, firstName }) =>
            repeat ? (
              <section className="sec repeat" key={sec.id}>
                <h4>
                  {sec.name}{' '}
                  <span className="repeat-of">{sec.name === firstName ? '(repeat)' : `(repeat of ${firstName})`}</span>
                </h4>
              </section>
            ) : (
              <section className="sec" key={sec.id}>
                <h4>{sec.name}</h4>
                <Lyrics text={sec.lyrics} steps={steps} showChords={song.lyricChords} />
              </section>
            ),
          )}
        </>
      )}
    </div>
  )
}

export function SongView({
  song,
  library,
  onPatch,
  canEdit = true,
}: {
  song: Song
  library: ChordLibrary
  onPatch: (id: string, patch: Partial<Song>) => void
  canEdit?: boolean
}) {
  const keys = keyNames(song.key, song.mode, song.transpose, song.capo)
  const barres = useBarreOverrides()
  const [tabOpen, toggleTab] = useTabOpen()
  const set = (patch: Partial<Song>) => onPatch(song.id, patch)
  return (
    <>
      <div className="row noprint">
        <a className="btn ghost" href="#/">
          ‹ Songs
        </a>
        <div className="spacer" />
        <FavoriteButton on={song.favorite} title={song.title} onToggle={() => set({ favorite: !song.favorite })} />
        {canEdit && (
          <a className="btn" href={hrefFor({ name: 'edit', id: song.id })}>
            Edit
          </a>
        )}
      </div>

      <div className="row noprint controls">
        <Segmented<Instrument>
          label="Instrument"
          value={song.instrument}
          options={INSTRUMENT_OPTIONS}
          onChange={(instrument) => set({ instrument })}
        />
        <Stepper
          label="Transpose"
          value={song.transpose}
          min={-11}
          max={11}
          format={signed}
          downLabel="Transpose down a semitone"
          upLabel="Transpose up a semitone"
          onChange={(transpose) => set({ transpose })}
        />
        <Stepper
          label="Capo"
          value={song.capo}
          min={0}
          max={12}
          downLabel="Capo down a fret"
          upLabel="Capo up a fret"
          onChange={(capo) => set({ capo })}
        />
        <button
          type="button"
          className="chip tall"
          aria-pressed={song.lyricChords}
          onClick={() => set({ lyricChords: !song.lyricChords })}
        >
          Chords in lyrics
        </button>
      </div>

      <div className="row noprint small muted status">
        <span>
          Sounds in {keys.sound}
          {song.capo ? `, shapes in ${keys.shape}` : ''}.
        </span>
        <span className="spacer" />
        <button type="button" className="btn sm" onClick={() => window.print()}>
          Print
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const f = exportSong(song)
            downloadBlob(f.name, new Blob([f.text], { type: 'application/json' }))
          }}
        >
          Song file
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() =>
            downloadBlob(fileStem(song.title) + '.html', new Blob([printableHTML(song, library, barres)], { type: 'text/html' }))
          }
        >
          Printable page
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => downloadBlob(fileStem(song.title) + '.cho', new Blob([toChordPro(song)], { type: 'text/plain' }))}
        >
          ChordPro
        </button>
      </div>

      <SongSheet song={song} library={library} tabOpen={tabOpen} onToggleTab={toggleTab} />
    </>
  )
}
