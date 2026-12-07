import { useMemo } from 'react'
import { createLocalStorageAdapter, memoryStore, PREFIX, type KeyValueStore } from '../storage/localStorage.ts'
import { Toast } from './controls.tsx'
import { useRoute, useToast } from './hooks.ts'
import { Library } from './Library.tsx'
import { SongView } from './SongView.tsx'
import { useSongbook, type FirstRun } from './useSongbook.ts'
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
  const { adapter, firstRun, persistent } = useMemo(() => {
    const { store, persistent } = openStore()
    const firstRun: FirstRun = {
      check: () => store.getItem(SEEDED_KEY) === null,
      done: () => store.setItem(SEEDED_KEY, '1'),
    }
    return { adapter: createLocalStorageAdapter(store), firstRun, persistent }
  }, [])
  const book = useSongbook(adapter, firstRun)
  const [route] = useRoute()
  const [toast, notify] = useToast()
  const song = route.name === 'song' ? book.songs.find((s) => s.id === route.id) : undefined

  return (
    <>
      <header id="top" className="noprint">
        <div className="in">
          <a className="brand" href="#/">
            Pocket <i>Songbook</i>
          </a>
          <nav aria-label="Sections">
            <a href="#/" aria-current={route.name === 'library' ? 'page' : undefined}>
              Songs
            </a>
          </nav>
        </div>
      </header>
      <main>
        {!persistent && (
          <p className="warn small">This browser is not keeping data between visits. Export your songs before you leave.</p>
        )}
        {book.error && <p className="warn small">Could not save: {book.error}</p>}
        {book.status === 'loading' ? (
          <p className="muted">Loading…</p>
        ) : route.name === 'song' ? (
          song ? (
            <SongView song={song} library={book.library} onPatch={book.patchSong} />
          ) : (
            <p>
              That song is not here. <a href="#/">Back to songs</a>
            </p>
          )
        ) : (
          <Library
            songs={book.songs}
            onPatch={book.patchSong}
            onImport={book.importFiles}
            exportZip={book.exportZip}
            notify={notify}
          />
        )}
      </main>
      <Toast message={toast} />
    </>
  )
}
