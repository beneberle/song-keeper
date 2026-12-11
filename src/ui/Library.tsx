import { useState } from 'react'
import { allTags, filterSongs, groupByTag } from '../model/search.ts'
import type { Song } from '../model/types.ts'
import { FavoriteButton } from './controls.tsx'
import { hrefFor } from './hooks.ts'

export function Library({
  songs,
  onPatch,
  onNew,
}: {
  songs: Song[]
  onPatch: (id: string, patch: Partial<Song>) => void
  /** Absent when this browser may not edit (signed out). */
  onNew?: () => void
}) {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const tags = allTags(songs)
  const list = filterSongs(songs, { query, tag, favoritesOnly })
  const groups = groupByTag(list, tag)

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
        groups.map((g, i) => (
          <section key={g.tag} className="taggroup" aria-labelledby={'taggroup-' + i}>
            <h2 id={'taggroup-' + i} className="taghead">
              {g.tag}
            </h2>
            <ul className="songlist">
              {g.songs.map((s) => (
                <li key={s.id}>
                  <a className="songrow" href={hrefFor({ name: 'song', id: s.id })}>
                    <div className="grow">
                      <h3>{s.title}</h3>
                      <div className="meta">
                        {[s.artist, s.year]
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
          </section>
        ))
      ) : (
        <p className="muted">
          {songs.length
            ? 'No songs match.'
            : onNew
              ? 'No songs yet. Add your first one, or import song files in Settings.'
              : 'No songs yet.'}
        </p>
      )}
    </>
  )
}
