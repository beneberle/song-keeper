import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newSong } from '../model/songs.ts'
import type { Song } from '../model/types.ts'
import { createApiAdapter, detectBackend, readOnly } from './api.ts'
import { memoryStore } from './localStorage.ts'

type Call = { url: string; method: string; body?: string }

/** A fake /api holding songs in a Map. */
function fakeServer() {
  const songs = new Map<string, unknown>()
  let chords: unknown = null
  const calls: Call[] = []
  let offline = false
  const f = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input)
    const method = init.method ?? 'GET'
    const body = typeof init.body === 'string' ? init.body : undefined
    calls.push({ url, method, body })
    if (offline) throw new TypeError('Failed to fetch')
    const ok = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })
    if (url === '/api/songs') return ok([...songs.values()])
    if (url === '/api/chords') {
      if (method === 'PUT') chords = JSON.parse(body!)
      return ok(method === 'PUT' ? { ok: true } : chords)
    }
    const id = decodeURIComponent(url.slice('/api/songs/'.length))
    if (method === 'PUT') songs.set(id, JSON.parse(body!))
    if (method === 'DELETE') songs.delete(id)
    if (method === 'GET' && !songs.has(id))
      return new Response(JSON.stringify({ error: 'There is no such song.' }), { status: 404, headers: { 'content-type': 'application/json' } })
    return ok(method === 'GET' ? songs.get(id) : { ok: true })
  }) as typeof fetch
  return {
    f,
    songs,
    calls,
    setOffline: (v: boolean) => {
      offline = v
    },
  }
}

const song = (title: string, id: string): Song => ({ ...newSong(1000, id), title })

describe('createApiAdapter', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends quick saves of one song as one request after the delay', async () => {
    const srv = fakeServer()
    const a = createApiAdapter({ fetch: srv.f, delay: 500 })
    const s = song('A', 'a1')
    const done = Promise.all([a.saveSong(s), a.saveSong({ ...s, title: 'AB' }), a.saveSong({ ...s, title: 'ABC' })])
    expect(srv.calls).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(500)
    await done
    expect(srv.calls.filter((c) => c.method === 'PUT')).toHaveLength(1)
    expect((srv.songs.get('a1') as Song).title).toBe('ABC')
  })

  it('flush sends waiting saves at once', async () => {
    const srv = fakeServer()
    const a = createApiAdapter({ fetch: srv.f, delay: 60_000 })
    const saved = a.saveSong(song('B', 'b1'))
    await a.flush()
    await saved
    expect(srv.songs.has('b1')).toBe(true)
  })

  it('lists, migrates and sorts songs, and loads one or null', async () => {
    const srv = fakeServer()
    const a = createApiAdapter({ fetch: srv.f, delay: 0 })
    srv.songs.set('z', song('Zebra', 'z'))
    srv.songs.set('m', song('apple', 'm'))
    srv.songs.set('bad', { nope: true })
    expect((await a.listSongs()).map((s) => s.title)).toEqual(['apple', 'Zebra'])
    expect((await a.loadSong('z'))?.title).toBe('Zebra')
    expect(await a.loadSong('missing')).toBeNull()
  })

  it('deleting drops a waiting save', async () => {
    const srv = fakeServer()
    const a = createApiAdapter({ fetch: srv.f, delay: 500 })
    const saved = a.saveSong(song('C', 'c1'))
    await a.deleteSong('c1')
    await saved
    await vi.advanceTimersByTimeAsync(600)
    expect(srv.calls.map((c) => c.method)).toEqual(['DELETE'])
  })

  it('reads the cached list when offline', async () => {
    const srv = fakeServer()
    const cache = memoryStore()
    const a = createApiAdapter({ fetch: srv.f, cache })
    srv.songs.set('d', song('D', 'd'))
    await a.listSongs()
    srv.setOffline(true)
    expect((await a.listSongs()).map((s) => s.id)).toEqual(['d'])
  })

  it('stores custom chords and reads empty ones as empty', async () => {
    const srv = fakeServer()
    const a = createApiAdapter({ fetch: srv.f })
    expect(await a.loadChords()).toEqual({ voicings: { guitar: {}, ukulele: {} }, barres: {} })
    const chords = { voicings: { guitar: { Am7: [[-1, 0, 2, 0, 1, 0]] }, ukulele: {} }, barres: {} }
    await a.saveChords(chords)
    expect((await a.loadChords()).voicings.guitar.Am7).toEqual([[-1, 0, 2, 0, 1, 0]])
  })
})

describe('readOnly', () => {
  it('reads through and drops writes', async () => {
    const srv = fakeServer()
    srv.songs.set('e', song('E', 'e'))
    const a = readOnly(createApiAdapter({ fetch: srv.f }))
    await a.saveSong(song('F', 'f'))
    await a.deleteSong('e')
    expect((await a.listSongs()).map((s) => s.id)).toEqual(['e'])
    expect(srv.calls.every((c) => c.method === 'GET')).toBe(true)
  })
})

describe('detectBackend', () => {
  it('is local when /api serves the HTML page (vite dev)', async () => {
    const f = (async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch
    expect(await detectBackend(f)).toEqual({ kind: 'local' })
  })
  it('reads the session from the server', async () => {
    const f = (async () =>
      new Response(JSON.stringify({ editor: true, configured: true }), { headers: { 'content-type': 'application/json' } })) as typeof fetch
    expect(await detectBackend(f)).toEqual({ kind: 'server', editor: true, configured: true })
  })
})
