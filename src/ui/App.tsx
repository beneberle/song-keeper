import { useCallback, useEffect, useMemo, useRef } from 'react'
import { createLocalStorageAdapter, memoryStore, PREFIX, type KeyValueStore } from '../storage/localStorage.ts'
import { Toast } from './controls.tsx'
import { useRoute, useToast } from './hooks.ts'
import { BarresContext } from './barreContext.ts'
import { ChordLibrary } from './ChordLibrary.tsx'
import { Library } from './Library.tsx'
import { SongEditor } from './SongEditor.tsx'
import { newSong } from '../model/songs.ts'
import { SongView } from './SongView.tsx'
import { useSongbook, type FirstRun } from './useSongbook.ts'
import { nextTheme, THEME_LABEL, useTheme } from './theme.ts'
import { SyncSettings } from './SyncSettings.tsx'
import { SYNC_LABEL, useGitHubSync } from './useSync.ts'
import './app.css'

const SEEDED_KEY = PREFIX + 'seeded'

/** localStorage if it works here, else an in-memory store and a warning. */
function openStore(): { store: KeyValueStore; persistent: boolean } {
  try {
    const ls = window.localStorage
    ls.setItem(PREFIX + 'probe', '1')
    ls.removeItem(PREFIX + 'probe')
    return { store: ls, persistent: true }
  } catch {
    return { store: memoryStore(), persistent: false }
  }
}

export default function App() {
  const { store, adapter, firstRun, persistent } = useMemo(() => {
    const { store, persistent } = openStore()
    const firstRun: FirstRun = {
      check: () => store.getItem(SEEDED_KEY) === null,
      done: () => store.setItem(SEEDED_KEY, '1'),
    }
    return { store, adapter: createLocalStorageAdapter(store), firstRun, persistent }
  }, [])
  // The songbook tells sync about edits; sync tells the songbook to reload after pulling.
  const noteWrite = useRef<() => void>(() => {})
  const onWrite = useCallback(() => noteWrite.current(), [])
  const book = useSongbook(adapter, firstRun, onWrite)
  const sync = useGitHubSync(store, adapter, book.reload, book.status === 'ready')
  useEffect(() => {
    noteWrite.current = sync.noteWrite
  }, [sync.noteWrite])
  const [route, go] = useRoute()
  const [toast, notify] = useToast()
  const [theme, setTheme] = useTheme()
  const song = route.name === 'song' || route.name === 'edit' ? book.songs.find((s) => s.id === route.id) : undefined

  const title =
    route.name === 'chords'
      ? 'Chords'
      : route.name === 'sync'
        ? 'Sync'
        : route.name === 'edit'
        ? `Edit ${song?.title || 'song'}`
        : route.name === 'song'
          ? song?.title || 'Song'
          : 'Songs'
  useEffect(() => {
    document.title = `${title} · Pocket Songbook`
  }, [title])

  // After moving to another page, put keyboard and screen-reader focus at the start of the new content.
  const mainRef = useRef<HTMLElement>(null)
  const firstRoute = useRef(true)
  const routeKey = route.name + ('id' in route ? route.id : '')
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [routeKey])

  // Leaving the editor pushes the edits made there instead of waiting for the timer.
  const prevRoute = useRef(route.name)
  const { syncNow, status: syncStatus } = sync
  useEffect(() => {
    if (prevRoute.current === 'edit' && route.name !== 'edit' && syncStatus === 'pending') void syncNow()
    prevRoute.current = route.name
  }, [route.name, syncNow, syncStatus])

  const createSong = () => {
    const s = newSong()
    book.saveSong(s)
    go({ name: 'edit', id: s.id })
  }

  return (
    <>
      <a
        className="skip noprint"
        href="#main"
        onClick={(e) => {
          // The hash carries the route, so move focus without changing it.
          e.preventDefault()
          mainRef.current?.focus()
        }}
      >
        Skip to content
      </a>
      <header id="top" className="noprint">
        <div className="in">
          <a className="brand" href="#/">
            Pocket <i>Songbook</i>
          </a>
          <nav aria-label="Sections">
            <a href="#/" aria-current={route.name === 'chords' || route.name === 'sync' ? undefined : 'page'}>
              Songs
            </a>
            <a href="#/chords" aria-current={route.name === 'chords' ? 'page' : undefined}>
              Chords
            </a>
            <a
              href="#/sync"
              className="synclink"
              aria-current={route.name === 'sync' ? 'page' : undefined}
              aria-label={`Sync: ${SYNC_LABEL[sync.status]}`}
              title={SYNC_LABEL[sync.status]}
            >
              <span className={`syncdot ${sync.status}`} aria-hidden="true" />
              <span className="synctext">Sync</span>
            </a>
          </nav>
          <button
            type="button"
            className="themebtn"
            title="Colour theme"
            aria-label={`Colour theme: ${THEME_LABEL[theme]}. Switch to ${THEME_LABEL[nextTheme(theme)]}`}
            onClick={() => setTheme(nextTheme(theme))}
          >
            {theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'}
          </button>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} aria-label={title}>
        <BarresContext.Provider value={book.custom.barres}>
        {!persistent && (
          <p className="warn small">This browser is not keeping data between visits. Export your songs before you leave.</p>
        )}
        {book.error && <p className="warn small">Could not save: {book.error}</p>}
        {book.status === 'loading' ? (
          <p className="muted">Loading…</p>
        ) : route.name === 'sync' ? (
          <SyncSettings sync={sync} notify={notify} />
        ) : route.name === 'chords' ? (
          <ChordLibrary
            songs={book.songs}
            library={book.library}
            voicings={book.voicings}
            custom={book.custom}
            onSave={book.saveChords}
            notify={notify}
          />
        ) : (route.name === 'song' || route.name === 'edit') && !song ? (
          <p>
            That song is not here. <a href="#/">Back to songs</a>
          </p>
        ) : route.name === 'song' && song ? (
          <SongView song={song} library={book.library} onPatch={book.patchSong} />
        ) : route.name === 'edit' && song ? (
          <SongEditor
            key={song.id}
            song={song}
            library={book.library}
            onEdit={(fn) => book.editSong(song.id, fn)}
            onDelete={() => {
              book.deleteSong(song.id)
              go({ name: 'library' })
              notify(`Deleted ${song.title || 'the song'}.`)
            }}
            notify={notify}
          />
        ) : (
          <Library
            songs={book.songs}
            onPatch={book.patchSong}
            onImport={book.importFiles}
            exportZip={book.exportZip}
            onNew={createSong}
            notify={notify}
          />
        )}
        </BarresContext.Provider>
      </main>
      <Toast message={toast} />
    </>
  )
}
