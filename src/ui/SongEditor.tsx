import { useEffect, useRef, useState, type ReactNode } from 'react'
import { placeChord, TIME_SIGS, type Cursor } from '../model/bars.ts'
import { addSection, cleanYear, copySectionIn, deleteSection, moveSection, updateSection } from '../model/edit.ts'
import { changeTime } from '../model/migrate.ts'
import { originalOf, repeatSectionIn, repeatsOf, resolveSection, unlinkSection } from '../model/repeats.ts'
import { SECTION_PRESETS, uid } from '../model/songs.ts'
import type { Instrument, Mode, Section, Song, TimeSig, Voicings } from '../model/types.ts'
import { ROOTS } from '../theory/chords.ts'
import { ChordDock, type DockTarget } from './ChordDock.tsx'
import { Menu } from './controls.tsx'
import { hrefFor, useContainerWidth } from './hooks.ts'
import { SectionEditor } from './SectionEditor.tsx'
import { TagInput } from './TagInput.tsx'

type SongEdit = (fn: (song: Song) => Song) => void

/** Bar-grid width inside a section: the editor's content box, less a little room. */
const CARD_CHROME = 30

export function SongEditor({
  song,
  voicings,
  knownTags,
  onEdit,
  onDelete,
  notify,
}: {
  song: Song
  voicings: Voicings
  /** Every tag in the songbook, offered while typing a tag. */
  knownTags: readonly string[]
  onEdit: SongEdit
  onDelete: () => void
  notify: (msg: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useContainerWidth(ref) - CARD_CHROME
  // One section is open at a time; the chord dock works on it.
  const [openId, setOpenId] = useState<string | null>(song.sections[0]?.id ?? null)
  const [cursor, setCursor] = useState<Cursor | null>(null)
  const [target, setTarget] = useState<DockTarget>('bars')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  /** A section to bring into view, with the caret in its name, once it has opened. */
  const focusName = useRef<string | null>(null)
  /** Inserts a chord at the caret of the open section's lyrics; set by its lyrics field. */
  const insertLyric = useRef<((chord: string) => void) | null>(null)
  const set = (patch: Partial<Song>) => onEdit((s) => ({ ...s, ...patch }))
  const done = hrefFor({ name: 'song', id: song.id })

  const open = (sid: string | null) => {
    setOpenId(sid)
    setCursor(null)
    setTarget('bars')
  }

  // After opening a section to work on it, bring it into view and put the caret in its name.
  useEffect(() => {
    const id = focusName.current
    if (!id || id !== openId) return
    focusName.current = null
    document.getElementById('sec-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    document.getElementById('secname-' + id)?.focus({ preventScroll: true })
  })

  const openSec = song.sections.find((s) => s.id === openId)
  // A repeat's bars belong to its original, so the dock serves a repeat only while its own lyrics have focus,
  // offering the chords it plays.
  const dockSec = !openSec ? null : !openSec.repeatOf ? openSec : target === 'lyrics' ? resolveSection(song, openSec) : null

  const pick = (chord: string) => {
    if (!dockSec) return
    if (target === 'lyrics' && insertLyric.current) {
      insertLyric.current(chord)
      return
    }
    if (openSec?.repeatOf) return
    // `onEdit` runs its function at once on the latest song, so the new cursor can be read back.
    let next: Cursor | null | undefined
    onEdit((s) =>
      updateSection(s, dockSec.id, (sec) => {
        const r = placeChord(sec.bars, s.time, cursor, chord)
        next = r.cursor
        return { ...sec, bars: r.bars }
      }),
    )
    // Null after the last bar: nothing is selected, and no empty bar is added.
    if (next !== undefined) setCursor(next)
  }

  return (
    <div ref={ref} className="editor">
      <h1 className="sr-only">Edit {song.title || 'song'}</h1>
      <div className="row">
        <a className="btn ghost" href={done}>
          ‹ Done
        </a>
        <div className="spacer" />
        <Menu icon label="Song actions" items={[{ label: 'Delete song…', danger: true, onSelect: () => setConfirmDelete(true) }]} />
      </div>
      {confirmDelete && (
        <div className="row confirm" role="alert">
          <span className="grow">Delete “{song.title || 'this song'}” for good?</span>
          <button type="button" className="btn danger" onClick={onDelete}>
            Yes, delete it
          </button>
          <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
        </div>
      )}

      <section className="songhead" aria-label="Song details">
        <input
          type="text"
          className="titlein"
          aria-label="Title"
          placeholder="Song title"
          value={song.title}
          onChange={(e) => set({ title: e.target.value })}
        />
        <div className="byline">
          <input
            type="text"
            className="artistin"
            aria-label="Artist"
            placeholder="Artist"
            size={Math.max(6, song.artist.length + 1)}
            value={song.artist}
            onChange={(e) => set({ artist: e.target.value })}
          />
          <span className="dotsep" aria-hidden="true">
            ·
          </span>
          <input
            type="text"
            className="yearin"
            aria-label="Year"
            inputMode="numeric"
            maxLength={4}
            size={4}
            placeholder="Year"
            value={song.year}
            onChange={(e) => set({ year: cleanYear(e.target.value) })}
          />
        </div>
        <div className="pills">
          <Pill label="Key">
            <select value={song.key} onChange={(e) => set({ key: e.target.value })}>
              {ROOTS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <select aria-label="Mode" value={song.mode} onChange={(e) => set({ mode: e.target.value as Mode })}>
              <option value="major">major</option>
              <option value="minor">minor</option>
            </select>
          </Pill>
          <Pill label="Time">
            <select
              value={song.time}
              onChange={(e) => {
                const time = e.target.value as TimeSig
                onEdit((s) => changeTime(s, time))
                setCursor(null)
              }}
            >
              {TIME_SIGS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Pill>
          <Pill>
            <select aria-label="Instrument" value={song.instrument} onChange={(e) => set({ instrument: e.target.value as Instrument })}>
              <option value="guitar">guitar</option>
              <option value="ukulele">ukulele</option>
            </select>
          </Pill>
          <button
            type="button"
            role="switch"
            className="chip pill"
            aria-checked={song.tablature}
            onClick={() => set({ tablature: !song.tablature })}
          >
            Tablature
          </button>
          <TagInput label="Tags" tags={song.tags} known={knownTags} onChange={(tags) => set({ tags })} />
        </div>
      </section>

      <div className="seclist">
        {song.sections.map((sec, i) => {
          const editSec = (fn: (s: Section) => Section) => onEdit((s) => updateSection(s, sec.id, fn))
          const isOpen = sec.id === openId
          return (
            <SectionEditor
              key={sec.id}
              song={song}
              sec={sec}
              original={originalOf(song, sec)}
              index={i}
              voicings={voicings}
              width={width}
              open={isOpen}
              onToggle={() => open(isOpen ? null : sec.id)}
              cursor={isOpen ? cursor : null}
              setCursor={(c) => {
                setCursor(c)
                setTarget('bars')
              }}
              lyricsTarget={isOpen && target === 'lyrics'}
              onLyricsFocus={() => setTarget('lyrics')}
              insertRef={isOpen ? insertLyric : undefined}
              actions={{
                edit: editSec,
                copy: () => {
                  // The copy goes last: open it and bring it into view.
                  const id = uid()
                  let name = ''
                  onEdit((s) => {
                    const next = copySectionIn(s, sec.id, id)
                    name = next.sections.at(-1)?.name ?? ''
                    return next
                  })
                  open(id)
                  focusName.current = id
                  if (name) notify(`Copied as ${name}, at the end of the song.`)
                },
                repeat: () => {
                  const id = uid()
                  onEdit((s) => repeatSectionIn(s, sec.id, id))
                  open(id)
                  focusName.current = id
                  notify(`Added a repeat of ${sec.name || 'this section'} at the end of the song.`)
                },
                unlink: () => {
                  onEdit((s) => unlinkSection(s, sec.id))
                  notify(`${sec.name || 'This section'} now has its own copy to edit.`)
                },
                editOriginal: () => {
                  const orig = originalOf(song, sec)
                  open(orig.id)
                  focusName.current = orig.id
                },
                move: (dir) => onEdit((s) => moveSection(s, sec.id, dir)),
                remove: () => {
                  const heir = sec.repeatOf ? undefined : repeatsOf(song, sec.id)[0]
                  onEdit((s) => deleteSection(s, sec.id))
                  if (isOpen) open(null)
                  if (heir) notify(`${heir.name || 'Its repeat'} now holds the bars and lyrics.`)
                },
              }}
            />
          )
        })}
      </div>

      <div className="row addsec">
        <button type="button" className="btn add" aria-expanded={addOpen} onClick={() => setAddOpen(!addOpen)}>
          + Add section
        </button>
        {addOpen &&
          SECTION_PRESETS.map((name) => (
            <button
              key={name}
              type="button"
              className="chip tall"
              onClick={() => {
                const id = uid()
                onEdit((s) => addSection(s, name, id))
                open(id)
                focusName.current = id
                setAddOpen(false)
              }}
            >
              {name}
            </button>
          ))}
      </div>

      <div className="row editor-foot">
        <a className="btn primary" href={done}>
          Done, view song
        </a>
      </div>

      {dockSec && (
        <ChordDock
          song={song}
          sec={dockSec}
          target={target}
          cursor={cursor}
          onPick={pick}
          onBars={() => setTarget('bars')}
          barsLocked={!!openSec?.repeatOf}
          notify={notify}
        />
      )}
    </div>
  )
}

/** A compact labelled field in the song header: a small caption and its control in one box. */
/** A compact field; without a label its control names itself (aria-label). */
function Pill({ label, wide, children }: { label?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={'pill' + (wide ? ' wide' : '') + (label ? '' : ' bare')}>
      {label && <span>{label}</span>}
      {children}
    </label>
  )
}
