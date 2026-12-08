import { sampleSong } from '../model/sample.ts'
import type { CustomChords, Song } from '../model/types.ts'
import { emptyCustom } from '../theory/library.ts'
import type { StorageAdapter } from './adapter.ts'
import { assignFileNames, mergeChords } from './files.ts'
import { parseChords, parseSong, sameContent, serializeChords, serializeSong } from './serialize.ts'

/**
 * Sync with the repo on GitHub: the browser working copy (any StorageAdapter, normally localStorage)
 * is reconciled with `<dir>/songs/*.json` and `<dir>/chords.json` on one branch, and local changes
 * are pushed as a single commit. Git stays the source of truth; the app is one more writer.
 */

export interface GitHubConfig {
  owner: string
  repo: string
  branch: string
  /** The data folder in the repo, `data` by default. */
  dir: string
  /** A fine-grained personal access token with Contents: read and write on this repo only. */
  token: string
}

export interface RepoEntry {
  name: string
  path: string
  sha: string
  type: string
}

/** A file to write, or to delete when `content` is null. */
export interface FileChange {
  path: string
  content: string | null
}

/** The few repository operations sync needs, so tests can use an in-memory repo. */
export interface RepoApi {
  /** The commit sha the branch points at. */
  head(): Promise<string>
  /** The entries of a folder at a commit; empty when the folder does not exist. */
  list(path: string, ref: string): Promise<RepoEntry[]>
  /** A file's text by blob sha. */
  blob(sha: string): Promise<string>
  /** Commit the changes on top of `parent` and move the branch. Throws ConflictError if the branch moved. */
  commit(parent: string, changes: FileChange[], message: string): Promise<string>
}

export class GitHubError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
  }
}

/** The branch moved while committing; sync again from the new head. */
export class ConflictError extends GitHubError {
  constructor() {
    super('The branch changed on GitHub while saving.', 422)
    this.name = 'ConflictError'
  }
}

/** The sha Git gives a file with this text, so local content can be compared with the repo without downloading it. */
export async function gitBlobSha(text: string): Promise<string> {
  const body = new TextEncoder().encode(text)
  const header = new TextEncoder().encode(`blob ${body.length}\0`)
  const all = new Uint8Array(header.length + body.length)
  all.set(header)
  all.set(body, header.length)
  const digest = await crypto.subtle.digest('SHA-1', all)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** "owner/repo", a github.com URL or an SSH remote, as owner and repo. */
export function parseRepo(text: string): { owner: string; repo: string } | null {
  const m = /^(?:(?:https?:\/\/)?github\.com\/|git@github\.com:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(text.trim())
  return m ? { owner: m[1], repo: m[2] } : null
}

const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/')

function decodeBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/** The GitHub REST API for one repo and branch. */
export function createGitHubApi(cfg: GitHubConfig, fetchFn: typeof fetch = (...args) => fetch(...args)): RepoApi {
  const root = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`
  const branch = encPath(cfg.branch)

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response
    try {
      res = await fetchFn(root + path, {
        method,
        // GitHub sends max-age=60 on some reads; a cached head would hide other devices' commits.
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${cfg.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new GitHubError('Could not reach GitHub. Check the connection.', 0)
    }
    if (res.ok) return (await res.json()) as T
    let detail = ''
    try {
      detail = ((await res.json()) as { message?: string }).message ?? ''
    } catch {
      // No JSON body.
    }
    throw new GitHubError(describeError(res.status, detail, cfg), res.status)
  }

  return {
    async head() {
      const ref = await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${branch}`)
      return ref.object.sha
    },

    async list(path, ref) {
      try {
        const data = await call<RepoEntry[] | RepoEntry>('GET', `/contents/${encPath(path)}?ref=${encodeURIComponent(ref)}`)
        return Array.isArray(data) ? data : []
      } catch (e) {
        if (e instanceof GitHubError && e.status === 404) return []
        throw e
      }
    },

    async blob(sha) {
      const b = await call<{ content: string; encoding: string }>('GET', `/git/blobs/${sha}`)
      return b.encoding === 'base64' ? decodeBase64(b.content) : b.content
    },

    async commit(parent, changes, message) {
      const base = await call<{ tree: { sha: string } }>('GET', `/git/commits/${parent}`)
      const tree = await call<{ sha: string }>('POST', '/git/trees', {
        base_tree: base.tree.sha,
        tree: changes.map((c) =>
          c.content === null
            ? { path: c.path, mode: '100644', type: 'blob', sha: null }
            : { path: c.path, mode: '100644', type: 'blob', content: c.content },
        ),
      })
      const commit = await call<{ sha: string }>('POST', '/git/commits', { message, tree: tree.sha, parents: [parent] })
      try {
        await call('PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha, force: false })
      } catch (e) {
        if (e instanceof GitHubError && e.status === 422) throw new ConflictError()
        throw e
      }
      return commit.sha
    },
  }
}

function describeError(status: number, detail: string, cfg: GitHubConfig): string {
  const repo = `${cfg.owner}/${cfg.repo}`
  if (status === 401) return 'GitHub refused the token. It may have expired or been revoked.'
  if (status === 403 && /rate limit/i.test(detail)) return 'GitHub rate limit reached. Try again in a few minutes.'
  if (status === 403) return `The token cannot write to ${repo}. It needs Contents: read and write on that repository.`
  if (status === 404) return `GitHub could not find ${repo} with a branch ${cfg.branch}, or the token cannot see it.`
  return `GitHub returned ${status}${detail ? `: ${detail}` : ''}.`
}

// ---------- sync ----------

/** What the repo held at the last sync, so each side's changes since then can be told apart. */
export interface SyncBase {
  /** The commit the last sync ended on. */
  head: string
  /** Per song id: its file path and blob sha. */
  songs: Record<string, { path: string; sha: string }>
  /** The blob sha of chords.json, or null when there was none. */
  chords: string | null
}

export interface SyncReport {
  base: SyncBase
  /** The new commit, or null when there was nothing to push. */
  commit: string | null
  /** One line per pushed change, e.g. "Update Morning Light". */
  pushed: string[]
  /** Songs and chord files changed in the working copy. */
  pulled: number
}

const SAMPLE_ID = sampleSong(0).id
/** The first-run sample song, unedited. It stays on the device and is not pushed. */
const isUntouchedSample = (s: Song) => s.id === SAMPLE_ID && sameContent(s, sampleSong(s.updated))

const songSha = (s: Song | null) => (s ? gitBlobSha(serializeSong(s)) : Promise.resolve(undefined))
const chordsSha = (c: CustomChords) => gitBlobSha(serializeChords(c))

/**
 * Reconcile the working copy with the repo, three ways against `base` (null on the first sync).
 * A song changed on one side only takes that side. Changed on both, the newer `updated` wins and a
 * tie keeps the repo's copy; a deletion loses to an edit. Custom chords merge, local entries winning.
 * The repo files are then made to match, in one commit. A working-copy entry edited during the sync
 * is left alone, and the next sync pushes it.
 */
export async function syncWithGitHub(
  api: RepoApi,
  local: StorageAdapter,
  base: SyncBase | null,
  dir: string,
  attempts = 3,
): Promise<SyncReport> {
  for (let i = 1; ; i++) {
    try {
      return await syncOnce(api, local, base, dir)
    } catch (e) {
      if (!(e instanceof ConflictError) || i >= attempts) throw e
    }
  }
}

async function syncOnce(api: RepoApi, local: StorageAdapter, base: SyncBase | null, dir: string): Promise<SyncReport> {
  const head = await api.head()
  const songsDir = `${dir}/songs`
  const chordsPath = `${dir}/chords.json`
  const [songEntries, dirEntries] = await Promise.all([api.list(songsDir, head), api.list(dir, head)])
  const files = songEntries.filter((e) => e.type === 'file' && /\.json$/i.test(e.name)).sort((a, b) => (a.path < b.path ? -1 : 1))
  const chordsEntry = dirEntries.find((e) => e.type === 'file' && e.path === chordsPath)

  // Which song each repo file holds. A file unchanged since the last sync is known by its sha;
  // others are downloaded. Unreadable files are left alone, as is a second file for the same id.
  const knownSha = new Map(Object.entries(base?.songs ?? {}).map(([id, b]) => [b.sha, id]))
  const read = await Promise.all(
    files.map(async (f) => {
      const id = knownSha.get(f.sha)
      if (id) return { f, id, song: null as Song | null }
      try {
        const song = parseSong(await api.blob(f.sha))
        return { f, id: song.id, song }
      } catch {
        return null
      }
    }),
  )
  const remote = new Map<string, { path: string; sha: string; song: Song | null }>()
  for (const r of read) if (r && !remote.has(r.id)) remote.set(r.id, { path: r.f.path, sha: r.f.sha, song: r.song })
  const remoteSong = async (id: string) => {
    const r = remote.get(id)!
    return (r.song ??= parseSong(await api.blob(r.sha)))
  }

  const localSongs = await local.listSongs()
  const localById = new Map(localSongs.map((s) => [s.id, s]))
  const localSha = new Map(await Promise.all(localSongs.map(async (s) => [s.id, await gitBlobSha(serializeSong(s))] as const)))

  // Decide each song.
  const kept = new Map<string, Song>()
  const toLocal: { id: string; song: Song | null }[] = []
  const ids = new Set([...Object.keys(base?.songs ?? {}), ...remote.keys(), ...localById.keys()])
  for (const id of ids) {
    const b = base?.songs[id]
    const r = remote.get(id)
    const l = localById.get(id) ?? null
    const lChanged = l ? localSha.get(id) !== b?.sha : !!b
    const rChanged = r ? r.sha !== b?.sha : !!b
    let keep: Song | null
    if (!rChanged) keep = l
    else if (!lChanged) keep = r ? await remoteSong(id) : null
    else if (l && r) {
      const rs = await remoteSong(id)
      keep = r.sha === localSha.get(id) || l.updated > rs.updated ? l : rs
    } else keep = l ?? (r ? await remoteSong(id) : null)
    if (keep) kept.set(id, keep)
    if (keep !== l) toLocal.push({ id, song: keep })
  }

  // Update the working copy, skipping entries edited since they were read.
  let pulled = 0
  for (const { id, song } of toLocal) {
    if ((await songSha(await local.loadSong(id))) !== localSha.get(id)) continue
    if (song) await local.saveSong(song)
    else await local.deleteSong(id)
    pulled++
  }

  // The song files the repo should hold.
  const changes: FileChange[] = []
  const pushed: string[] = []
  const pushSongs = [...kept.values()].filter((s) => remote.has(s.id) || !isUntouchedSample(s))
  const names = assignFileNames(pushSongs)
  const remoteShaByPath = new Map(files.map((f) => [f.path, f.sha]))
  const wanted = new Set<string>()
  const songsBase: SyncBase['songs'] = {}
  for (const s of [...pushSongs].sort((a, b) => names.get(a.id)!.localeCompare(names.get(b.id)!))) {
    const path = `${songsDir}/${names.get(s.id)}`
    const text = serializeSong(s)
    const sha = await gitBlobSha(text)
    wanted.add(path)
    songsBase[s.id] = { path, sha }
    if (remoteShaByPath.get(path) === sha) continue
    changes.push({ path, content: text })
    pushed.push(`${remote.has(s.id) ? 'Update' : 'Add'} ${s.title || 'untitled song'}`)
  }
  for (const [id, r] of remote) {
    if (wanted.has(r.path)) continue
    changes.push({ path: r.path, content: null })
    if (!kept.has(id)) {
      const title = await remoteSong(id).then(
        (s) => s.title,
        () => r.path.slice(songsDir.length + 1),
      )
      pushed.push(`Delete ${title || 'untitled song'}`)
    }
  }

  // Custom chords: one file, merged when both sides changed.
  const localChords = await local.loadChords()
  const lcSha = await chordsSha(localChords)
  const rcSha = chordsEntry?.sha ?? null
  const bcSha = base?.chords ?? null
  const lcChanged = lcSha !== bcSha
  let chords: CustomChords = localChords
  if (rcSha !== bcSha) {
    if (rcSha) {
      const remoteChords = parseChords(JSON.parse(await api.blob(rcSha)))
      chords = lcChanged ? mergeChords(remoteChords, localChords) : remoteChords
    } else if (!lcChanged) chords = emptyCustom()
  }
  const cText = serializeChords(chords)
  const cSha = await gitBlobSha(cText)
  if (cSha !== lcSha && (await chordsSha(await local.loadChords())) === lcSha) {
    await local.saveChords(chords)
    pulled++
  }
  let chordsBase = rcSha
  const empty = cText === serializeChords(emptyCustom())
  if (cSha !== rcSha && !(empty && !rcSha)) {
    changes.push({ path: chordsPath, content: cText })
    pushed.push('Update chord shapes')
    chordsBase = cSha
  }

  let commit: string | null = null
  if (changes.length) commit = await api.commit(head, changes, commitMessage(pushed))
  return { base: { head: commit ?? head, songs: songsBase, chords: chordsBase }, commit, pushed, pulled }
}

/** "Update Morning Light from the app", or a count with one line per change. */
export function commitMessage(lines: readonly string[]): string {
  if (lines.length === 1) return `${lines[0]} from the app`
  return `Sync ${lines.length} changes from the app\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`
}
