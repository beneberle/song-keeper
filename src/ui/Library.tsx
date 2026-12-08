import { useRef, useState } from 'react'
import { allTags, filterSongs } from '../model/search.ts'
import type { Song } from '../model/types.ts'
import { FavoriteButton } from './controls.tsx'
import { downloadBlob, today } from './download.ts'
import { hrefFor } from './hooks.ts'
import type { ImportSummary } from './useSongbook.ts'

function summarize(r: ImportSummary): string {
  const parts = [`${r.added} new`, `${r.updated} updated`]
  if (r.unchanged) parts.push(`${r.unchanged} already up to date`)
  if (r.chords) parts.push(`${r.chords} chord shape${r.chords === 1 ? '' : 's'}`)
  let msg = `Imported ${parts.join(', ')}.`
  if (r.errors.length) msg += ` Skipped ${r.errors.length}: ${r.errors.slice(0, 2).join('; ')}${r.errors.length > 2 ? '…' : ''}`
  return msg
}

export function Library({
  songs,
  onPatch,
  onImport,
  exportZip,
  onNew,
  notify,
}: {
  songs: Song[]
  onPatch: (id: string, patch: Partial<Song>) => void
  /** Absent when this browser may not edit (signed out). */
  onImport?: (files: File[]) => Promise<ImportSummary>
  exportZip: () => Blob
  /** Absent when this browser may not edit (signed out). */
  onNew?: () => void
  notify: (msg: string) => void
}) {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const tags = allTags(songs)
  const list = filterSongs(songs, { query, tag, favoritesOnly })

  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !onImport) return
    try {
      notify(summarize(await onImport([...files])))
    } catch (e) {
      notify('Import failed: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <>
      <div className="row">
        <h1 className="page">Songs</h1>
        <div className="spacer" />
        {onNew && (
          <button type="button" className="btn primary" onClick={onNew}>
            New song
          </button>
        )}
      </div>
      <input
        type="search"
        placeholder="Search title, artist, year, tag or lyrics"
        aria-label="Search songs"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="row filters" role="group" aria-label="Filters">
        <button type="button" className="chip" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>
          ★ Favorites
        </button>
        {tags.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>
            {t}
          </button>
        ))}
      </div>

      {list.length ? (
        <ul className="songlist">
          {list.map((s) => (
            <li key={s.id}>
              <a className="songrow" href={hrefFor({ name: 'song', id: s.id })}>
                <div className="grow">
                  <h3>{s.title}</h3>
                  <div className="meta">
                    {[s.artist, s.year, s.time, 'Key ' + s.key + (s.mode === 'minor' ? 'm' : ''), s.instrument === 'ukulele' ? 'Ukulele' : 'Guitar']
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {s.tags.length > 0 && (
                    <div className="row tags">
                      {s.tags.map((t) => (
                        <span key={t} className="chip">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </a>
              <FavoriteButton on={s.favorite} title={s.title} onToggle={() => onPatch(s.id, { favorite: !s.favorite })} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{songs.length ? 'No songs match.' : 'No songs yet. Add your first one, or import song files.'}</p>
      )}

      <section className="card library-files">
        <h3>Song files</h3>
        <p className="small muted">
          Export a zip of <code>songs/*.json</code> and <code>chords.json</code> as a backup.
          {onImport && ' Import song files, a zip or a prototype export; a newer copy of a song replaces an older one.'}
        </p>
        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={!songs.length}
            onClick={() => downloadBlob(`pocket-songbook-${today()}.zip`, exportZip())}
          >
            Export all (zip)
          </button>
          {onImport && (
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
              Import files…
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept=".json,.zip,application/json,application/zip"
            multiple
            hidden
            onChange={(e) => void onFiles(e.target.files)}
          />
        </div>
      </section>
    </>
  )
}
