import { describe, expect, it } from 'vitest'
import { sampleSong } from '../model/sample.ts'
import { newSong } from '../model/songs.ts'
import type { Song } from '../model/types.ts'
import { emptyCustom } from '../theory/library.ts'
import {
  ConflictError,
  createGitHubApi,
  gitBlobSha,
  parseRepo,
  syncWithGitHub,
  type FileChange,
  type RepoApi,
  type RepoEntry,
  type SyncBase,
} from './github.ts'
import { createLocalStorageAdapter, memoryStore } from './localStorage.ts'
import { serializeChords, serializeSong } from './serialize.ts'

/** An in-memory repo: commits are snapshots of path → text. */
function fakeRepo(files: Record<string, string> = {}) {
  const commits = new Map<string, Map<string, string>>([['c0', new Map(Object.entries(files))]])
  const blobs = new Map<string, string>()
  const state = { head: 'c0', n: 0, messages: [] as string[], raceOnce: null as null | (() => void) }
  const tree = (ref = state.head) => commits.get(ref)!

  const api: RepoApi = {
    async head() {
      return state.head
    },
    async list(path, ref) {
      const out: RepoEntry[] = []
      const seen = new Set<string>()
      for (const p of tree(ref).keys()) {
        if (!p.startsWith(path + '/')) continue
        const rest = p.slice(path.length + 1)
        const name = rest.split('/')[0]
        if (seen.has(name)) continue
        seen.add(name)
        const isFile = !rest.includes('/')
        const text = tree(ref).get(p)!
        const sha = isFile ? await gitBlobSha(text) : 'tree'
        if (isFile) blobs.set(sha, text)
        out.push({ name, path: `${path}/${name}`, sha, type: isFile ? 'file' : 'dir' })
      }
      return out
    },
    async blob(sha) {
      const t = blobs.get(sha)
      if (t === undefined) throw new Error('no blob ' + sha)
      return t
    },
    async commit(parent, changes: FileChange[], message) {
      if (state.raceOnce) {
        const race = state.raceOnce
        state.raceOnce = null
        race()
      }
      if (parent !== state.head) throw new ConflictError()
      const next = new Map(tree(parent))
      for (const c of changes) {
        if (c.content === null) {
          if (!next.has(c.path)) throw new Error('delete of missing ' + c.path)
          next.delete(c.path)
        } else next.set(c.path, c.content)
      }
      const sha = `c${++state.n}`
      commits.set(sha, next)
      state.head = sha
      state.messages.push(message)
      return sha
    },
  }
  /** A commit made by someone else (another device or a git push). */
  const push = (edit: (files: Map<string, string>) => void) => {
    const next = new Map(tree())
    edit(next)
    const sha = `c${++state.n}`
    commits.set(sha, next)
    state.head = sha
  }
  return { api, state, files: () => Object.fromEntries(tree()), push }
}

const song = (id: string, title: string, updated: number, extra: Partial<Song> = {}): Song => ({
  ...newSong(updated, id),
  title,
  ...extra,
})

function device() {
  const db = createLocalStorageAdapter(memoryStore())
  let base: SyncBase | null = null
  return {
    db,
    async sync(api: RepoApi) {
      const r = await syncWithGitHub(api, db, base, 'data')
      base = r.base
      return r
    },
    titles: async () => (await db.listSongs()).map((s) => s.title),
  }
}

describe('gitBlobSha', () => {
  it('matches git hash-object', async () => {
    // printf 'hello\n' | git hash-object --stdin
    expect(await gitBlobSha('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a')
    expect(await gitBlobSha('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
  })
})

describe('syncWithGitHub', () => {
  it('pulls repo songs into an empty working copy without committing', async () => {
    const a = song('a', 'Apple', 1)
    const repo = fakeRepo({ 'data/songs/apple.json': serializeSong(a), 'README.md': 'x' })
    const d = device()
    const r = await d.sync(repo.api)
    expect(r.commit).toBeNull()
    expect(r.pulled).toBe(1)
    expect(await d.db.loadSong('a')).toEqual(a)
  })

  it('pushes a new and an edited song in one commit, named like a hand commit', async () => {
    const repo = fakeRepo({ 'data/songs/apple.json': serializeSong(song('a', 'Apple', 1)) })
    const d = device()
    await d.sync(repo.api)
    await d.db.saveSong(song('a', 'Apple', 2, { artist: 'Someone' }))
    let r = await d.sync(repo.api)
    expect(repo.state.messages).toEqual(['Update Apple from the app'])
    expect(r.pushed).toEqual(['Update Apple'])
    const banana = song('b', 'Banana', 3)
    await d.db.saveSong(banana)
    await d.db.saveSong(song('a', 'Apple', 4, { artist: 'Someone else' }))
    r = await d.sync(repo.api)
    expect(repo.state.messages[1]).toBe('Sync 2 changes from the app\n\n- Update Apple\n- Add Banana\n')
    expect(repo.files()['data/songs/banana.json']).toBe(serializeSong(banana))
  })

  it('does nothing when neither side changed', async () => {
    const repo = fakeRepo({ 'data/songs/apple.json': serializeSong(song('a', 'Apple', 1)) })
    const d = device()
    await d.sync(repo.api)
    const r = await d.sync(repo.api)
    expect(r).toMatchObject({ commit: null, pulled: 0, pushed: [] })
  })

  it('carries changes between two devices', async () => {
    const repo = fakeRepo()
    const phone = device()
    const laptop = device()
    await phone.db.saveSong(song('a', 'Apple', 1))
    await phone.sync(repo.api)
    await laptop.sync(repo.api)
    expect(await laptop.titles()).toEqual(['Apple'])

    await laptop.db.saveSong(song('a', 'Apple Pie', 2))
    await laptop.sync(repo.api)
    expect(Object.keys(repo.files())).toEqual(['data/songs/apple-pie.json'])
    await phone.sync(repo.api)
    expect(await phone.titles()).toEqual(['Apple Pie'])

    await phone.db.deleteSong('a')
    await phone.sync(repo.api)
    expect(repo.state.messages.at(-1)).toBe('Delete Apple Pie from the app')
    expect(repo.files()).toEqual({})
    await laptop.sync(repo.api)
    expect(await laptop.titles()).toEqual([])
  })

  it('keeps the newer copy when both sides edited a song, and an edit over a deletion', async () => {
    const repo = fakeRepo()
    const phone = device()
    const laptop = device()
    await phone.db.saveSong(song('a', 'Apple', 1))
    await phone.db.saveSong(song('b', 'Banana', 1))
    await phone.sync(repo.api)
    await laptop.sync(repo.api)

    await phone.db.saveSong(song('a', 'Apple', 5, { artist: 'Phone' }))
    await laptop.db.saveSong(song('a', 'Apple', 3, { artist: 'Laptop' }))
    await phone.db.deleteSong('b')
    await laptop.db.saveSong(song('b', 'Banana', 4, { artist: 'Laptop' }))
    await phone.sync(repo.api)
    await laptop.sync(repo.api)
    expect((await laptop.db.loadSong('a'))?.artist).toBe('Phone')
    expect((await laptop.db.loadSong('b'))?.artist).toBe('Laptop')
    await phone.sync(repo.api)
    expect(await phone.titles()).toEqual(['Apple', 'Banana'])
  })

  it('removes a song deleted in the repo unless it was edited here', async () => {
    const repo = fakeRepo({
      'data/songs/apple.json': serializeSong(song('a', 'Apple', 1)),
      'data/songs/banana.json': serializeSong(song('b', 'Banana', 1)),
    })
    const d = device()
    await d.sync(repo.api)
    await d.db.saveSong(song('b', 'Banana', 2, { artist: 'Kept' }))
    repo.push((f) => {
      f.delete('data/songs/apple.json')
      f.delete('data/songs/banana.json')
    })
    await d.sync(repo.api)
    expect(await d.titles()).toEqual(['Banana'])
    expect(Object.keys(repo.files())).toEqual(['data/songs/banana.json'])
  })

  it('merges a first sync of a device that already has songs', async () => {
    const repo = fakeRepo({ 'data/songs/apple.json': serializeSong(song('a', 'Apple', 5)) })
    const d = device()
    await d.db.saveSong(song('a', 'Apple', 1, { artist: 'old' }))
    await d.db.saveSong(song('c', 'Cherry', 1))
    await d.sync(repo.api)
    expect((await d.db.loadSong('a'))?.artist).toBe('')
    expect(Object.keys(repo.files()).sort()).toEqual(['data/songs/apple.json', 'data/songs/cherry.json'])
  })

  it('keeps the untouched sample song on the device', async () => {
    const repo = fakeRepo()
    const d = device()
    await d.db.saveSong(sampleSong(7))
    const r = await d.sync(repo.api)
    expect(r.commit).toBeNull()
    await d.db.saveSong({ ...sampleSong(8), title: 'My Morning Light' })
    await d.sync(repo.api)
    expect(Object.keys(repo.files())).toEqual(['data/songs/my-morning-light.json'])
  })

  it('leaves unreadable files in the repo alone', async () => {
    const repo = fakeRepo({ 'data/songs/notes.json': '{oops', 'data/songs/sub/x.json': '{}' })
    const d = device()
    await d.db.saveSong(song('a', 'Apple', 1))
    await d.sync(repo.api)
    expect(Object.keys(repo.files()).sort()).toEqual(['data/songs/apple.json', 'data/songs/notes.json', 'data/songs/sub/x.json'])
  })

  it('syncs custom chords, merging when both sides changed', async () => {
    const repo = fakeRepo()
    const phone = device()
    const laptop = device()
    const c1 = emptyCustom()
    c1.voicings.guitar['Am7'] = [[-1, 0, 2, 0, 1, 0]]
    await phone.db.saveChords(c1)
    await phone.sync(repo.api)
    expect(repo.files()['data/chords.json']).toBe(serializeChords(c1))
    expect(repo.state.messages).toEqual(['Update chord shapes from the app'])

    const c2 = emptyCustom()
    c2.voicings.ukulele['Am7'] = [[0, 0, 0, 0]]
    await laptop.db.saveChords(c2)
    await laptop.sync(repo.api)
    const merged = await laptop.db.loadChords()
    expect(Object.keys(merged.voicings.guitar)).toEqual(['Am7'])
    expect(Object.keys(merged.voicings.ukulele)).toEqual(['Am7'])
    await phone.sync(repo.api)
    expect(await phone.db.loadChords()).toEqual(merged)
  })

  it('does not create chords.json when there are no custom chords', async () => {
    const repo = fakeRepo()
    const d = device()
    await d.db.saveSong(song('a', 'Apple', 1))
    await d.sync(repo.api)
    expect(Object.keys(repo.files())).toEqual(['data/songs/apple.json'])
  })

  it('starts over when the branch moves during the commit', async () => {
    const repo = fakeRepo()
    const d = device()
    await d.db.saveSong(song('a', 'Apple', 1))
    repo.state.raceOnce = () => repo.push((f) => f.set('data/songs/zebra.json', serializeSong(song('z', 'Zebra', 1))))
    await d.sync(repo.api)
    expect(Object.keys(repo.files()).sort()).toEqual(['data/songs/apple.json', 'data/songs/zebra.json'])
    expect(await d.titles()).toEqual(['Apple', 'Zebra'])
  })
})

describe('parseRepo', () => {
  it('reads owner/name, URLs and SSH remotes', () => {
    const want = { owner: 'me', repo: 'song-keeper' }
    expect(parseRepo('me/song-keeper')).toEqual(want)
    expect(parseRepo(' https://github.com/me/song-keeper.git ')).toEqual(want)
    expect(parseRepo('github.com/me/song-keeper/')).toEqual(want)
    expect(parseRepo('git@github.com:me/song-keeper.git')).toEqual(want)
    expect(parseRepo('song-keeper')).toBeNull()
    expect(parseRepo('me/song keeper')).toBeNull()
  })
})

describe('createGitHubApi', () => {
  const cfg = { owner: 'me', repo: 'songs', branch: 'main', dir: 'data', token: 't0k' }

  it('sends the token, skips the cache and decodes base64 blobs', async () => {
    const calls: [string, RequestInit][] = []
    const api = createGitHubApi(cfg, async (url, init) => {
      calls.push([String(url), init!])
      return new Response(JSON.stringify({ content: 'aMOpbGxvCg==\n', encoding: 'base64' }))
    })
    expect(await api.blob('abc')).toBe('héllo\n')
    expect(calls[0][0]).toBe('https://api.github.com/repos/me/songs/git/blobs/abc')
    expect(calls[0][1].cache).toBe('no-store')
    expect((calls[0][1].headers as Record<string, string>).Authorization).toBe('Bearer t0k')
  })

  it('treats a missing folder as empty and explains a refused token', async () => {
    const api = createGitHubApi(cfg, async (url) =>
      String(url).includes('/contents/')
        ? new Response('{"message":"Not Found"}', { status: 404 })
        : new Response('{"message":"Bad credentials"}', { status: 401 }),
    )
    expect(await api.list('data/songs', 'c0')).toEqual([])
    await expect(api.head()).rejects.toThrow(/refused the token/)
  })

  it('reports a moved branch as a conflict', async () => {
    const api = createGitHubApi(cfg, async (_url, init) => {
      if (init?.method === 'PATCH') return new Response('{"message":"Update is not a fast forward"}', { status: 422 })
      return new Response(JSON.stringify({ sha: 'x', tree: { sha: 't' } }))
    })
    await expect(api.commit('c0', [{ path: 'data/a.json', content: '{}\n' }], 'm')).rejects.toBeInstanceOf(ConflictError)
  })
})
