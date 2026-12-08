import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { migrateSong } from '../model/migrate.ts'
import type { CustomChords, Song } from '../model/types.ts'
import { emptyCustom } from '../theory/library.ts'
import { parseChords, serializeChords, serializeSong, slugify } from './serialize.ts'

export interface TextFile {
  name: string
  text: string
}

/**
 * A file name for every song: `<slug>.json`, with `-2`, `-3`… when titles collide.
 * Collisions are settled by id order so the names do not depend on list order.
 */
export function assignFileNames(songs: readonly Song[]): Map<string, string> {
  const names = new Map<string, string>()
  const taken = new Set<string>()
  const ordered = [...songs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const s of ordered) {
    const base = slugify(s.title)
    let name = base + '.json'
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}.json`
    taken.add(name)
    names.set(s.id, name)
  }
  return names
}

/** One song as a downloadable file. */
export const exportSong = (song: Song): TextFile => ({ name: slugify(song.title) + '.json', text: serializeSong(song) })

/** A fixed timestamp for zip entries, so the same songs always make the same zip. */
const ZIP_MTIME = new Date('2000-01-01T00:00:00Z')

/** Everything as a zip laid out like the repo's `data/` folder: `songs/*.json` and `chords.json`. */
export function exportAll(songs: readonly Song[], chords: CustomChords): Uint8Array {
  const names = assignFileNames(songs)
  const entries: Record<string, Uint8Array> = {}
  for (const s of [...songs].sort((a, b) => names.get(a.id)!.localeCompare(names.get(b.id)!)))
    entries['songs/' + names.get(s.id)] = strToU8(serializeSong(s))
  entries['chords.json'] = strToU8(serializeChords(chords))
  return zipSync(entries, { mtime: ZIP_MTIME, level: 6 })
}

export interface ImportFile {
  name: string
  data: Uint8Array | string
}

export interface ImportBundle {
  /** Raw song objects, not yet migrated. */
  songs: unknown[]
  /** Custom voicing lists and barre choices found, later files winning. */
  chords: CustomChords
  /** One message per file or entry that could not be read. */
  errors: string[]
}

const isZip = (f: ImportFile) =>
  /\.zip$/i.test(f.name) || (typeof f.data !== 'string' && f.data[0] === 0x50 && f.data[1] === 0x4b)

/**
 * Read files picked for import: song files, a chords file, a zip of either,
 * or a prototype export (`{"format": "pocket-songbook", "songs": [...], "chords": {...}}`).
 */
export function readImportFiles(files: readonly ImportFile[]): ImportBundle {
  const out: ImportBundle = { songs: [], chords: emptyCustom(), errors: [] }

  const addChords = (c: CustomChords) => {
    out.chords = mergeChords(out.chords, c)
  }

  const readJson = (name: string, text: string) => {
    let d: unknown
    try {
      d = JSON.parse(text)
    } catch {
      out.errors.push(`${name}: not valid JSON`)
      return
    }
    if (typeof d !== 'object' || d === null) {
      out.errors.push(`${name}: not a song or chords file`)
      return
    }
    const o = d as Record<string, unknown>
    if (Array.isArray(o.songs)) {
      out.songs.push(...o.songs)
      if (o.chords) addChords(parseChords(o.chords))
    } else if (typeof o.id === 'string') out.songs.push(o)
    else if ('guitar' in o || 'ukulele' in o) addChords(parseChords(o))
    else out.errors.push(`${name}: not a song or chords file`)
  }

  for (const f of files) {
    if (isZip(f)) {
      let entries: Record<string, Uint8Array>
      try {
        entries = unzipSync(typeof f.data === 'string' ? strToU8(f.data, true) : f.data)
      } catch {
        out.errors.push(`${f.name}: not a readable zip`)
        continue
      }
      for (const path of Object.keys(entries).sort()) {
        if (!/\.json$/i.test(path) || path.split('/').some((p) => p.startsWith('.') || p === '__MACOSX')) continue
        readJson(`${f.name}/${path}`, strFromU8(entries[path]))
      }
    } else readJson(f.name, typeof f.data === 'string' ? f.data : strFromU8(f.data))
  }
  return out
}

export interface MergeResult {
  /** The full song list after the merge. */
  songs: Song[]
  /** Songs that were not there before. */
  added: Song[]
  /** Songs that replaced an older copy. */
  updated: Song[]
  /** Incoming songs that were not newer than the copy already there. */
  unchanged: number
  errors: string[]
}

/** Merge songs by id. A newer `updated` wins; on a tie the existing copy stays. */
export function mergeSongs(existing: readonly Song[], incoming: readonly unknown[]): MergeResult {
  const byId = new Map(existing.map((s) => [s.id, s]))
  const added: Song[] = []
  const updated: Song[] = []
  const errors: string[] = []
  let unchanged = 0
  for (const raw of incoming) {
    let s: Song
    try {
      s = migrateSong(raw)
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
      continue
    }
    const cur = byId.get(s.id)
    if (!cur) {
      byId.set(s.id, s)
      added.push(s)
    } else if (s.updated > cur.updated) {
      byId.set(s.id, s)
      const i = added.indexOf(cur)
      if (i >= 0) added[i] = s
      else {
        const j = updated.indexOf(cur)
        if (j >= 0) updated[j] = s
        else updated.push(s)
      }
    } else unchanged++
  }
  return { songs: [...byId.values()], added, updated, unchanged, errors }
}

/** Merge custom chords: an incoming voicing list or barre choice replaces the existing one with the same name. */
export function mergeChords(existing: CustomChords, incoming: CustomChords): CustomChords {
  return {
    voicings: {
      guitar: { ...existing.voicings.guitar, ...incoming.voicings.guitar },
      ukulele: { ...existing.voicings.ukulele, ...incoming.voicings.ukulele },
    },
    barres: { ...existing.barres, ...incoming.barres },
  }
}
