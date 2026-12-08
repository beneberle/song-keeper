import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sampleSong } from '../model/sample.ts'
import type { ChordLibrary, CustomChords, Song, Voicings } from '../model/types.ts'
import { emptyCustom } from '../theory/library.ts'
import { bySongTitle, type StorageAdapter } from '../storage/adapter.ts'
import { exportAll, mergeChords, mergeSongs, readImportFiles } from '../storage/files.ts'
import { customChords, fullLibrary, stampUpdated } from '../storage/serialize.ts'
import { primaries } from '../theory/seeder.ts'

export interface ImportSummary {
  added: number
  updated: number
  unchanged: number
  chords: number
  errors: string[]
}

export interface FirstRun {
  check: () => boolean
  done: () => void
}

export interface Songbook {
  status: 'loading' | 'ready' | 'error'
  error: string
  songs: Song[]
  /** The primary voicing of every chord, used in songs. */
  library: ChordLibrary
  /** Every voicing of every chord: seeded lists with custom lists in their place. */
  voicings: Voicings
  /** Only the voicing lists the user added or changed, and the barres they chose. */
  custom: CustomChords
  /** Replace the custom chords. */
  saveChords: (custom: CustomChords) => void
  /** Save a changed song. `updated` is set here and only moves when content changes. */
  saveSong: (song: Song) => void
  /** Apply a change to the latest saved state of a song, so edits in quick succession all land. */
  editSong: (id: string, fn: (song: Song) => Song) => void
  /** Change some fields of a song, applied to its latest saved state. */
  patchSong: (id: string, patch: Partial<Song>) => void
  deleteSong: (id: string) => void
  importFiles: (files: readonly File[]) => Promise<ImportSummary>
  exportZip: () => Blob
  /** Read songs and chords again from storage, after something else (sync) changed it. */
  reload: () => Promise<void>
}

/**
 * Songs and chords loaded through a StorageAdapter. State updates at once; writes run behind it.
 * When storage is empty and `firstRun.check()` is true, the sample song is added and `firstRun.done()` called.
 * The sample has a fixed id, so a repeated first run (React StrictMode) saves it twice harmlessly.
 * `onWrite` is called after every change the user makes, so sync can schedule a push.
 */
export function useSongbook(adapter: StorageAdapter, firstRun: FirstRun, onWrite?: () => void): Songbook {
  const [status, setStatus] = useState<Songbook['status']>('loading')
  const [error, setError] = useState('')
  const [songs, setSongs] = useState<Song[]>([])
  const [custom, setCustom] = useState<CustomChords>(emptyCustom)
  // The latest list, so callbacks stay stable and back-to-back saves see each other.
  const songsRef = useRef<Song[]>([])
  const onWriteRef = useRef(onWrite)
  useEffect(() => {
    onWriteRef.current = onWrite
  }, [onWrite])
  const wrote = useCallback(() => onWriteRef.current?.(), [])

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e))
  }, [])

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        let list = await adapter.listSongs()
        if (!list.length && firstRun.check()) {
          const s = sampleSong()
          await adapter.saveSong(s)
          firstRun.done()
          list = [s]
        }
        const chords = await adapter.loadChords()
        if (!live) return
        songsRef.current = list
        setSongs(list)
        setCustom(chords)
        setStatus('ready')
      } catch (e) {
        if (!live) return
        fail(e)
        setStatus('error')
      }
    })()
    return () => {
      live = false
    }
  }, [adapter, firstRun, fail])

  const voicings = useMemo(() => fullLibrary(custom.voicings), [custom.voicings])
  const library = useMemo(() => primaries(voicings), [voicings])

  const saveSong = useCallback(
    (next: Song) => {
      const prev = songsRef.current.find((s) => s.id === next.id) ?? null
      const stamped = stampUpdated(prev, next, Date.now())
      const list = prev ? songsRef.current.map((s) => (s.id === next.id ? stamped : s)) : [...songsRef.current, stamped].sort(bySongTitle)
      songsRef.current = list
      setSongs(list)
      adapter.saveSong(stamped).then(wrote, fail)
    },
    [adapter, fail, wrote],
  )

  const editSong = useCallback(
    (id: string, fn: (song: Song) => Song) => {
      const cur = songsRef.current.find((s) => s.id === id)
      if (cur) saveSong(fn(cur))
    },
    [saveSong],
  )

  const patchSong = useCallback((id: string, patch: Partial<Song>) => editSong(id, (s) => ({ ...s, ...patch })), [editSong])

  const deleteSong = useCallback(
    (id: string) => {
      const list = songsRef.current.filter((s) => s.id !== id)
      songsRef.current = list
      setSongs(list)
      adapter.deleteSong(id).then(wrote, fail)
    },
    [adapter, fail, wrote],
  )

  const saveChords = useCallback(
    (next: CustomChords) => {
      const c = customChords(next)
      setCustom(c)
      adapter.saveChords(c).then(wrote, fail)
    },
    [adapter, fail, wrote],
  )

  const importFiles = useCallback(
    async (files: readonly File[]): Promise<ImportSummary> => {
      const read = await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })))
      const bundle = readImportFiles(read)
      const merged = mergeSongs(songsRef.current, bundle.songs)
      for (const s of [...merged.added, ...merged.updated]) await adapter.saveSong(s)
      const list = merged.songs.sort(bySongTitle)
      songsRef.current = list
      setSongs(list)
      const chordCount =
        Object.keys(bundle.chords.voicings.guitar).length +
        Object.keys(bundle.chords.voicings.ukulele).length +
        Object.keys(bundle.chords.barres).length
      if (chordCount) {
        const next = mergeChords(custom, bundle.chords)
        await adapter.saveChords(next)
        setCustom(customChords(next))
      }
      wrote()
      return {
        added: merged.added.length,
        updated: merged.updated.length,
        unchanged: merged.unchanged,
        chords: chordCount,
        errors: [...bundle.errors, ...merged.errors],
      }
    },
    [adapter, custom, wrote],
  )

  const reload = useCallback(async () => {
    const [list, chords] = await Promise.all([adapter.listSongs(), adapter.loadChords()])
    songsRef.current = list
    setSongs(list)
    setCustom(chords)
  }, [adapter])

  const exportZip = useCallback(
    () => new Blob([exportAll(songsRef.current, custom) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }),
    [custom],
  )

  return { status, error, songs, library, voicings, custom, saveChords, saveSong, editSong, patchSong, deleteSong, importFiles, exportZip, reload }
}
