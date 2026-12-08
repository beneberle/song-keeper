import type { Song } from '../model/types.ts'
import { emptyCustom } from '../theory/library.ts'
import { bySongTitle, type StorageAdapter } from './adapter.ts'
import type { KeyValueStore } from './localStorage.ts'
import { PREFIX } from './localStorage.ts'
import { canonicalSong, parseChords, parseSong, storedChords } from './serialize.ts'

/**
 * Storage on the server (`/api`, Neon Postgres behind Vercel Functions).
 * Saves of one song made in quick succession (typing in the editor) are sent as one request
 * after `delay` ms; `flush` sends what is waiting at once, for when the page is hidden.
 * The last song list and chords read are kept in `cache` so the songbook still opens offline.
 */
export interface ApiAdapter extends StorageAdapter {
  flush(): Promise<void>
}

export interface ApiOptions {
  fetch?: typeof fetch
  base?: string
  cache?: KeyValueStore
  delay?: number
}

const CACHE_SONGS = PREFIX + 'server/songs'
const CACHE_CHORDS = PREFIX + 'server/chords'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function check(res: Response): Promise<Response> {
  if (res.ok) return res
  let message = `The server answered ${res.status}.`
  try {
    const body = (await res.json()) as { error?: unknown }
    if (typeof body.error === 'string') message = body.error
  } catch {
    // keep the status message
  }
  throw new ApiError(res.status, message)
}

const parseList = (docs: unknown): Song[] => {
  if (!Array.isArray(docs)) return []
  const out: Song[] = []
  for (const d of docs) {
    try {
      out.push(parseSong(JSON.stringify(d)))
    } catch {
      // skip unreadable songs
    }
  }
  return out.sort(bySongTitle)
}

interface Pending {
  song: Song
  timer: ReturnType<typeof setTimeout> | null
  waiters: { resolve: () => void; reject: (e: unknown) => void }[]
}

export function createApiAdapter({ fetch: f = globalThis.fetch.bind(globalThis), base = '/api', cache, delay = 800 }: ApiOptions = {}): ApiAdapter {
  const pending = new Map<string, Pending>()

  const send = (path: string, method: string, body?: string, keepalive = false) =>
    f(base + path, {
      method,
      credentials: 'same-origin',
      keepalive,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body,
    }).then(check)

  const songPath = (id: string) => '/songs/' + encodeURIComponent(id)

  const write = async (id: string, keepalive = false) => {
    const p = pending.get(id)
    if (!p) return
    pending.delete(id)
    if (p.timer) clearTimeout(p.timer)
    try {
      await send(songPath(id), 'PUT', JSON.stringify(canonicalSong(p.song, { trim: false })), keepalive)
      p.waiters.forEach((w) => w.resolve())
    } catch (e) {
      p.waiters.forEach((w) => w.reject(e))
    }
  }

  const cached = <T>(key: string, read: (text: string) => T): T | null => {
    const text = cache?.getItem(key)
    if (!text) return null
    try {
      return read(text)
    } catch {
      return null
    }
  }

  return {
    async listSongs() {
      try {
        const docs: unknown = await (await send('/songs', 'GET')).json()
        cache?.setItem(CACHE_SONGS, JSON.stringify(docs))
        // Songs still waiting to be sent are newer than the server's copy.
        const list = parseList(docs)
        return list.map((s) => pending.get(s.id)?.song ?? s)
      } catch (e) {
        const list = cached(CACHE_SONGS, (t) => parseList(JSON.parse(t)))
        if (list && !(e instanceof ApiError)) return list
        throw e
      }
    },

    async loadSong(id) {
      const waiting = pending.get(id)
      if (waiting) return waiting.song
      try {
        return parseSong(JSON.stringify(await (await send(songPath(id), 'GET')).json()))
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }
    },

    saveSong(song) {
      return new Promise<void>((resolve, reject) => {
        const p = pending.get(song.id) ?? { song, timer: null, waiters: [] }
        p.song = song
        p.waiters.push({ resolve, reject })
        if (p.timer) clearTimeout(p.timer)
        p.timer = setTimeout(() => void write(song.id), delay)
        pending.set(song.id, p)
      })
    },

    async deleteSong(id) {
      const p = pending.get(id)
      if (p) {
        if (p.timer) clearTimeout(p.timer)
        pending.delete(id)
        p.waiters.forEach((w) => w.resolve())
      }
      await send(songPath(id), 'DELETE')
    },

    async loadChords() {
      try {
        const doc: unknown = await (await send('/chords', 'GET')).json()
        cache?.setItem(CACHE_CHORDS, JSON.stringify(doc))
        return doc ? parseChords(doc) : emptyCustom()
      } catch (e) {
        const c = cached(CACHE_CHORDS, (t) => parseChords(JSON.parse(t)))
        if (c && !(e instanceof ApiError)) return c
        throw e
      }
    },

    async saveChords(chords) {
      await send('/chords', 'PUT', storedChords(chords))
    },

    async flush() {
      await Promise.all([...pending.keys()].map((id) => write(id, true)))
    },
  }
}

/** Reads go to `inner`; writes are dropped, so changes stay on screen until the page is reloaded. */
export function readOnly(inner: StorageAdapter): StorageAdapter {
  return {
    listSongs: () => inner.listSongs(),
    loadSong: (id) => inner.loadSong(id),
    loadChords: () => inner.loadChords(),
    saveSong: async () => {},
    deleteSong: async () => {},
    saveChords: async () => {},
  }
}

export type Backend = { kind: 'local' } | { kind: 'server'; editor: boolean; configured: boolean }

/**
 * Ask the server whether it is there and whether this browser may edit.
 * Without an API (plain `npm run dev`, which serves index.html for every path) the app runs on localStorage.
 */
export async function detectBackend(f: typeof fetch = globalThis.fetch.bind(globalThis), base = '/api'): Promise<Backend> {
  try {
    const res = await f(base + '/session', { credentials: 'same-origin' })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return { kind: 'local' }
    const body = (await res.json()) as { editor?: unknown; configured?: unknown }
    return { kind: 'server', editor: body.editor === true, configured: body.configured === true }
  } catch {
    // Offline with the app cached: read from the cache, edit nothing.
    return { kind: 'server', editor: false, configured: true }
  }
}

export async function signIn(passphrase: string, f: typeof fetch = globalThis.fetch.bind(globalThis), base = '/api'): Promise<void> {
  await f(base + '/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ passphrase }),
  }).then(check)
}

export async function signOut(f: typeof fetch = globalThis.fetch.bind(globalThis), base = '/api'): Promise<void> {
  await f(base + '/session', { method: 'DELETE', credentials: 'same-origin' }).then(check)
}
