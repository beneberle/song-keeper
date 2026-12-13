import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createApiAdapter, detectBackend, readOnly, signIn, signOut, type Backend } from '../storage/api.ts'
import { createLocalStorageAdapter, memoryStore, PREFIX, SEEDED_KEY, type KeyValueStore } from '../storage/localStorage.ts'
import { Toast } from './controls.tsx'
import { useRoute, useToast } from './hooks.ts'
import { BarresContext } from './barreContext.ts'
import { ChordLibrary } from './ChordLibrary.tsx'
import { Library } from './Library.tsx'
import { SongEditor } from './SongEditor.tsx'
import { allTags } from '../model/search.ts'
import { newSong } from '../model/songs.ts'
import { SongView } from './SongView.tsx'
import { PrintPage } from './printable.tsx'
import { useSongbook, type FirstRun } from './useSongbook.ts'
import { useTheme } from './theme.ts'
import { Account } from './Account.tsx'
import { Settings } from './Settings.tsx'
import './app.css'
import { Icon } from './icons.tsx'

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

const NO_FIRST_RUN: FirstRun = { check: () => false, done: () => {} }

/** Find out whether there is a server (the deployed site, `vercel dev`) before loading any songs. */
export default function App() {
  const [backend, setBackend] = useState<Backend | null>(null)
  useEffect(() => {
    void detectBackend().then(setBackend)
  }, [])
  if (!backend) return <p className="muted">Loading…</p>
  return <Songbook backend={backend} setBackend={setBackend} />
}

function Songbook({ backend, setBackend }: { backend: Backend; setBackend: (b: Backend) => void }) {
  const { store, persistent } = useMemo(() => openStore(), [])
  const server = useMemo(() => createApiAdapter({ cache: store }), [store])
  const canEdit = backend.kind === 'local' || backend.editor
  // Signed out, songs are read from the server and changes stay on screen only.
  const adapter = useMemo(
    () => (backend.kind === 'local' ? createLocalStorageAdapter(store) : canEdit ? server : readOnly(server)),
    [backend.kind, canEdit, server, store],
  )
  const firstRun = useMemo<FirstRun>(
    () =>
      backend.kind === 'local'
        ? { check: () => store.getItem(SEEDED_KEY) === null, done: () => store.setItem(SEEDED_KEY, '1') }
        : NO_FIRST_RUN,
    [backend.kind, store],
  )
  const book = useSongbook(adapter, firstRun)
  // Send edits still waiting to be saved when the page is hidden or closed.
  useEffect(() => {
    const flush = () => void server.flush()
    const onHide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [server])
  const [route, go] = useRoute()
  const [toast, notify] = useToast()
  const [theme, setTheme] = useTheme()
  const song = 'id' in route ? book.songs.find((s) => s.id === route.id) : undefined

  const title =
    route.name === 'chords'
      ? 'Chords'
      : route.name === 'account'
        ? 'Account'
        : route.name === 'settings'
        ? 'Settings'
        : route.name === 'edit'
        ? `Edit ${song?.title || 'song'}`
        : route.name === 'song' || route.name === 'print'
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

  // Leaving the editor saves the edits made there instead of waiting for the timer.
  const prevRoute = useRef(route.name)
  useEffect(() => {
    if (prevRoute.current === 'edit' && route.name !== 'edit') void server.flush()
    prevRoute.current = route.name
  }, [route.name, server])

  const onSignIn = useCallback(
    async (passphrase: string) => {
      await signIn(passphrase)
      setBackend({ kind: 'server', editor: true, configured: true })
      notify('Signed in. You can edit songs on this device.')
    },
    [setBackend, notify],
  )
  const onSignOut = useCallback(async () => {
    await server.flush()
    await signOut()
    setBackend({ kind: 'server', editor: false, configured: true })
  }, [server, setBackend])

  const createSong = () => {
    const s = newSong()
    book.saveSong(s)
    go({ name: 'edit', id: s.id })
  }

  if (route.name === 'print') {
    return (
      <PrintPage
        song={song && { ...song, ...route.view }}
        voicings={book.voicings}
        barres={book.custom.barres}
        loading={book.status === 'loading'}
      />
    )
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
            <a href="#/" aria-current={route.name === 'library' || route.name === 'song' || route.name === 'edit' ? 'page' : undefined}>
              Songs
            </a>
            <a href="#/chords" aria-current={route.name === 'chords' ? 'page' : undefined}>
              Chords
            </a>
            {backend.kind === 'server' && (
              <a
                href="#/account"
                className="acctlink"
                aria-current={route.name === 'account' ? 'page' : undefined}
                aria-label={backend.editor ? 'Account' : 'Sign in'}
                title={backend.editor ? 'Account' : 'Sign in'}
              >
                <svg className="accticon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <circle cx="8" cy="5" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M2.5 14.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span className="accttext">{backend.editor ? 'Account' : 'Sign in'}</span>
              </a>
            )}
          </nav>
          <a
            href="#/settings"
            className="cogbtn"
            title="Settings"
            aria-label="Settings"
            aria-current={route.name === 'settings' ? 'page' : undefined}
          >
            <Icon name="tools" />
          </a>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} aria-label={title}>
        <BarresContext.Provider value={book.custom.barres}>
        {!persistent && (
          <p className="warn small">This browser is not keeping data between visits. Export your songs before you leave.</p>
        )}
        {book.error && <p className="warn small">Could not save: {book.error}</p>}
        {!canEdit && (route.name === 'library' || route.name === 'chords') && (
          <p className="small muted">
            Read only. <a href="#/account">Sign in</a> to add or change songs.
          </p>
        )}
        {book.status === 'loading' ? (
          <p className="muted">Loading…</p>
        ) : route.name === 'settings' ? (
          <Settings
            songCount={book.songs.length}
            theme={theme}
            onTheme={setTheme}
            onImport={canEdit ? book.importFiles : undefined}
            exportZip={book.exportZip}
            notify={notify}
          />
        ) : route.name === 'account' ? (
          <Account backend={backend} onSignIn={onSignIn} onSignOut={onSignOut} />
        ) : route.name === 'chords' ? (
          <ChordLibrary
            songs={book.songs}
            library={book.library}
            voicings={book.voicings}
            custom={book.custom}
            onSave={book.saveChords}
            notify={notify}
            canEdit={canEdit}
          />
        ) : (route.name === 'song' || route.name === 'edit') && !song ? (
          <p>
            That song is not here. <a href="#/">Back to songs</a>
          </p>
        ) : (route.name === 'song' || !canEdit) && song ? (
          <SongView
            song={song}
            voicings={book.voicings}
            custom={book.custom}
            onSaveChords={book.saveChords}
            onPatch={book.patchSong}
            notify={notify}
            canEdit={canEdit}
          />
        ) : route.name === 'edit' && song ? (
          <SongEditor
            key={song.id}
            song={song}
            voicings={book.voicings}
            knownTags={allTags(book.songs)}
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
            onNew={canEdit ? createSong : undefined}
          />
        )}
        </BarresContext.Provider>
      </main>
      <Toast message={toast} />
    </>
  )
}
