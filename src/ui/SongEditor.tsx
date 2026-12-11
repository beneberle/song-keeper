import { useRef, useState, type ReactNode } from 'react'
import { TIME_SIGS, type Cursor } from '../model/bars.ts'
import { addSection, cleanYear, copySectionIn, deleteSection, moveSection, parseTags, updateSection } from '../model/edit.ts'
import { changeTime } from '../model/migrate.ts'
import { originalOf, repeatSectionIn, repeatsOf, unlinkSection } from '../model/repeats.ts'
import { SECTION_PRESETS } from '../model/songs.ts'
import type { Instrument, Mode, Section, Song, TimeSig, Voicings } from '../model/types.ts'
import { ROOTS } from '../theory/chords.ts'
import { SelectButton } from './controls.tsx'
import { hrefFor, useContainerWidth } from './hooks.ts'
import { SectionEditor } from './SectionEditor.tsx'

type SongEdit = (fn: (song: Song) => Song) => void

const INSTRUMENT_OPTIONS = [
  { value: 'guitar', label: 'Guitar' },
  { value: 'ukulele', label: 'Ukulele' },
] as const

/** Bar-grid width inside a section card: the card's content box. */
const CARD_CHROME = 30

export function SongEditor({
  song,
  voicings,
  onEdit,
  onDelete,
  notify,
}: {
  song: Song
  voicings: Voicings
  onEdit: SongEdit
  onDelete: () => void
  notify: (msg: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useContainerWidth(ref) - CARD_CHROME
  const [active, setActive] = useState<{ sid: string; cursor: Cursor } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [tagText, setTagText] = useState(song.tags.join(', '))
  const set = (patch: Partial<Song>) => onEdit((s) => ({ ...s, ...patch }))
  const done = hrefFor({ name: 'song', id: song.id })

  return (
    <div ref={ref}>
      <h1 className="sr-only">Edit {song.title || 'song'}</h1>
      <div className="row">
        <a className="btn ghost" href={done}>
          ‹ Done
        </a>
        <div className="spacer" />
        <SelectButton<Instrument>
          label="Instrument"
          value={song.instrument}
          options={INSTRUMENT_OPTIONS}
          onChange={(instrument) => set({ instrument })}
        />
      </div>

      <section className="card" aria-label="Song details">
        <div className="grid2">
          <Field label="Title" id="f-title">
            <input id="f-title" type="text" value={song.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label="Artist" id="f-artist">
            <input id="f-artist" type="text" value={song.artist} onChange={(e) => set({ artist: e.target.value })} />
          </Field>
          <Field label="Key" id="f-key">
            <select id="f-key" value={song.key} onChange={(e) => set({ key: e.target.value })}>
              {ROOTS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="Mode" id="f-mode">
            <select id="f-mode" value={song.mode} onChange={(e) => set({ mode: e.target.value as Mode })}>
              <option value="major">Major</option>
              <option value="minor">Minor</option>
            </select>
          </Field>
          <Field label="Year" id="f-year">
            <input
              id="f-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="e.g. 1971"
              value={song.year}
              onChange={(e) => set({ year: cleanYear(e.target.value) })}
            />
          </Field>
          <Field label="Time signature" id="f-time">
            <select
              id="f-time"
              value={song.time}
              onChange={(e) => {
                const time = e.target.value as TimeSig
                onEdit((s) => changeTime(s, time))
                setActive(null)
              }}
            >
              {TIME_SIGS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Tags (comma separated)" id="f-tags">
          <input
            id="f-tags"
            type="text"
            value={tagText}
            onChange={(e) => {
              setTagText(e.target.value)
              set({ tags: parseTags(e.target.value) })
            }}
            onBlur={() => setTagText(parseTags(tagText).join(', '))}
          />
        </Field>
        <button
          type="button"
          role="switch"
          className="chip tall"
          aria-checked={song.tablature}
          onClick={() => set({ tablature: !song.tablature })}
        >
          Use tablature
        </button>
      </section>

      {song.sections.map((sec, i) => {
        const editSec = (fn: (s: Section) => Section) => onEdit((s) => updateSection(s, sec.id, fn))
        return (
          <SectionEditor
            key={sec.id}
            song={song}
            sec={sec}
            original={originalOf(song, sec)}
            index={i}
            voicings={voicings}
            width={width}
            cursor={active?.sid === sec.id ? active.cursor : null}
            setCursor={(cursor) => setActive(cursor ? { sid: sec.id, cursor } : null)}
            notify={notify}
            actions={{
              edit: editSec,
              copy: () => {
                let name = ''
                onEdit((s) => {
                  const next = copySectionIn(s, sec.id)
                  name = next.sections[next.sections.findIndex((x) => x.id === sec.id) + 1]?.name ?? ''
                  return next
                })
                if (name) notify(`Copied as ${name}.`)
              },
              repeat: () => {
                onEdit((s) => repeatSectionIn(s, sec.id))
                notify(`Added a repeat of ${sec.name || 'this section'}. Move it into place with the arrows.`)
              },
              unlink: () => {
                onEdit((s) => unlinkSection(s, sec.id))
                notify(`${sec.name || 'This section'} now has its own copy to edit.`)
              },
              editOriginal: () => {
                const orig = originalOf(song, sec)
                document.getElementById('sec-' + orig.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                document.getElementById('secname-' + orig.id)?.focus({ preventScroll: true })
              },
              move: (dir) => onEdit((s) => moveSection(s, sec.id, dir)),
              remove: () => {
                const heir = sec.repeatOf ? undefined : repeatsOf(song, sec.id)[0]
                onEdit((s) => deleteSection(s, sec.id))
                if (active?.sid === sec.id) setActive(null)
                if (heir) notify(`${heir.name || 'Its repeat'} now holds the bars and lyrics.`)
              },
            }}
          />
        )
      })}

      <section className="card" aria-label="Add a section">
        <h4 className="f">Add a section</h4>
        <div className="row">
          {SECTION_PRESETS.map((name) => (
            <button key={name} type="button" className="chip" onClick={() => onEdit((s) => addSection(s, name))}>
              + {name}
            </button>
          ))}
        </div>
      </section>

      <div className="row editor-foot">
        <a className="btn primary" href={done}>
          Done, view song
        </a>
        <div className="spacer" />
        {confirmDelete ? (
          <>
            <button type="button" className="btn danger" onClick={onDelete}>
              Yes, delete this song
            </button>
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
            Delete song
          </button>
        )}
      </div>
    </div>
  )
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="f" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  )
}
