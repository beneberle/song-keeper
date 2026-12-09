import { useRef, useState } from 'react'
import { barsText, sectionChords } from '../model/bars.ts'
import { songChords } from '../model/lyrics.ts'
import { arrangement } from '../model/repeats.ts'
import { sectionTab } from '../model/tab.ts'
import { hasSongVoicing, setSongVoicing, songLibrary } from '../model/songVoicings.ts'
import type { ChordLibrary, Instrument, Song, Voicings } from '../model/types.ts'
import { displaySteps, keyNames } from '../theory/keys.ts'
import { LABELS } from '../theory/tuning.ts'
import { exportSong } from '../storage/files.ts'
import { fileStem, toChordPro } from '../model/chordpro.ts'
import { ChordDiagram } from './ChordDiagram.tsx'
import { FavoriteButton, Segmented, Stepper } from './controls.tsx'
import { signed } from './format.ts'
import { downloadBlob } from './download.ts'
import { hrefFor, useCharWidth, useContainerWidth, useTabOpen } from './hooks.ts'
import { Lyrics } from './Lyrics.tsx'
import { SongVoicingPicker } from './SongVoicingPicker.tsx'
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
  voicings,
  onPatch,
  notify,
}: {
  song: Song
  library: ChordLibrary
  /** Whether tablature is shown. Without `onToggleTab` the heading is plain (as on the printable page). */
  tabOpen?: boolean
  onToggleTab?: () => void
  /** Every library voicing. With `onPatch`, chord diagrams open a chooser for this song's voicing. */
  voicings?: Voicings
  onPatch?: (patch: Partial<Song>) => void
  notify?: (msg: string) => void
}) {
  const [picking, setPicking] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const width = useContainerWidth(ref)
  const charWidth = useCharWidth()
  const inst = song.instrument
  const steps = displaySteps(song.transpose, song.capo)
  const keys = keyNames(song.key, song.mode, song.transpose, song.capo)
  // The song's own voicing choices replace the library's primaries in diagrams and generated tab.
  const lib = songLibrary(song, library)
  const lookup = (key: string) => lib[inst][key] ?? null
  const choosing = !!(voicings && onPatch)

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
          chords.map((c) =>
            choosing && c.key ? (
              <button
                key={c.name}
                type="button"
                className={'dgbtn' + (hasSongVoicing(song, inst, c.key) ? ' own' : '')}
                aria-expanded={picking === c.name}
                aria-label={`${c.name}: choose its voicing in this song`}
                title="Choose the voicing for this song"
                data-pick={c.name}
                onClick={() => setPicking(picking === c.name ? null : c.name)}
              >
                <ChordDiagram name={c.name} shape={lookup(c.key)} />
              </button>
            ) : (
              <ChordDiagram key={c.name} name={c.name} shape={c.key ? lookup(c.key) : null} />
            ),
          )
        ) : (
          <span className="muted">No chords yet.</span>
        )}
      </div>
      {choosing &&
        (() => {
          const c = chords.find((x) => x.name === picking && x.key)
          if (!c || !c.key) return null
          const key = c.key
          const close = () => {
            setPicking(null)
            requestAnimationFrame(() =>
              [...document.querySelectorAll<HTMLButtonElement>('[data-pick]')].find((b) => b.dataset.pick === c.name)?.focus(),
            )
          }
          return (
            <SongVoicingPicker
              key={inst + key}
              inst={inst}
              name={c.name}
              chordKey={key}
              list={voicings![inst][key] ?? []}
              current={lookup(key)}
              custom={hasSongVoicing(song, inst, key)}
              notify={notify ?? (() => {})}
              onClose={close}
              onChoose={(shape) => onPatch!({ voicings: setSongVoicing(song, library, inst, key, shape) })}
            />
          )
        })()}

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
  voicings,
  onPatch,
  notify,
  canEdit = true,
}: {
  song: Song
  library: ChordLibrary
  voicings: Voicings
  onPatch: (id: string, patch: Partial<Song>) => void
  notify: (msg: string) => void
  canEdit?: boolean
}) {
  const keys = keyNames(song.key, song.mode, song.transpose, song.capo)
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
        {canEdit && (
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
        )}
        <a
          className="btn sm"
          target="_blank"
          href={hrefFor({
            name: 'print',
            id: song.id,
            view: { instrument: song.instrument, transpose: song.transpose, capo: song.capo, lyricChords: song.lyricChords },
          })}
          title="Open a printable page in a new tab"
        >
          Print
        </a>
        {canEdit && (
          <button
            type="button"
            className="btn sm"
            onClick={() => downloadBlob(fileStem(song.title) + '.cho', new Blob([toChordPro(song)], { type: 'text/plain' }))}
          >
            ChordPro
          </button>
        )}
      </div>

      <SongSheet
        song={song}
        library={library}
        tabOpen={tabOpen}
        onToggleTab={toggleTab}
        voicings={canEdit ? voicings : undefined}
        onPatch={canEdit ? set : undefined}
        notify={notify}
      />
    </>
  )
}
