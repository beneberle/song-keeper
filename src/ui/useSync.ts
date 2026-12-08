import { useCallback, useEffect, useRef, useState } from 'react'
import type { StorageAdapter } from '../storage/adapter.ts'
import { createGitHubApi, syncWithGitHub, type GitHubConfig, type SyncBase } from '../storage/github.ts'
import { PREFIX, type KeyValueStore } from '../storage/localStorage.ts'

const CONFIG_KEY = PREFIX + 'github'
const BASE_KEY = PREFIX + 'github-base'

/** Push this long after the last edit, so a burst of edits becomes one commit. */
export const PUSH_DELAY_MS = 30_000
/** Check for changes from other devices on focus at most this often. */
const PULL_INTERVAL_MS = 30_000

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'pending' | 'error'

export const SYNC_LABEL: Record<SyncStatus, string> = {
  off: 'Sync is off',
  syncing: 'Syncing…',
  synced: 'Synced',
  pending: 'Changes not yet synced',
  error: 'Sync failed',
}

export interface Sync {
  config: GitHubConfig | null
  status: SyncStatus
  error: string
  lastSync: number | null
  /** The last commit the app made, for a link to it. */
  lastCommit: string | null
  /** Save settings (null disconnects) and sync. */
  configure: (config: GitHubConfig | null) => void
  syncNow: () => Promise<void>
  /** Call after a local change; schedules a push. */
  noteWrite: () => void
}

function readJson<T>(store: KeyValueStore, key: string): T | null {
  try {
    const text = store.getItem(key)
    return text ? (JSON.parse(text) as T) : null
  } catch {
    return null
  }
}

const sameTarget = (a: GitHubConfig | null, b: GitHubConfig | null) =>
  !!a && !!b && a.owner === b.owner && a.repo === b.repo && a.branch === b.branch && a.dir === b.dir

/**
 * Sync with GitHub when configured: on start, when the page comes back into view, after edits
 * (debounced) and on request. Settings and the last-sync state live in this browser only.
 */
export function useGitHubSync(store: KeyValueStore, adapter: StorageAdapter, reload: () => Promise<void>, ready: boolean): Sync {
  const [config, setConfig] = useState(() => readJson<GitHubConfig>(store, CONFIG_KEY))
  const [status, setStatus] = useState<SyncStatus>(config ? 'synced' : 'off')
  const [error, setError] = useState('')
  const [lastSync, setLastSync] = useState<number | null>(null)
  const [lastCommit, setLastCommit] = useState<string | null>(null)

  const configRef = useRef(config)
  const running = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const dirty = useRef(false)
  const lastAttempt = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  const syncNow = useCallback(async () => {
    if (!configRef.current) return
    if (running.current) {
      again.current = true
      return running.current
    }
    window.clearTimeout(timer.current)
    setStatus('syncing')
    const work = (async () => {
      let failed = ''
      do {
        again.current = false
        dirty.current = false
        lastAttempt.current = Date.now()
        const cfg = configRef.current
        if (!cfg) break
        try {
          const base = readJson<SyncBase>(store, BASE_KEY)
          const report = await syncWithGitHub(createGitHubApi(cfg), adapter, base, cfg.dir)
          if (configRef.current !== cfg) break
          store.setItem(BASE_KEY, JSON.stringify(report.base))
          if (report.pulled) await reload()
          if (report.commit) setLastCommit(report.commit)
          setLastSync(Date.now())
          failed = ''
        } catch (e) {
          failed = e instanceof Error ? e.message : String(e)
          dirty.current = true
        }
      } while (again.current && !failed)
      setError(failed)
      setStatus(!configRef.current ? 'off' : failed ? 'error' : dirty.current ? 'pending' : 'synced')
    })()
    running.current = work
    try {
      await work
    } finally {
      running.current = null
    }
  }, [store, adapter, reload])

  const noteWrite = useCallback(() => {
    if (!configRef.current) return
    dirty.current = true
    if (running.current) {
      again.current = true
      return
    }
    setStatus((s) => (s === 'error' ? s : 'pending'))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void syncNow(), PUSH_DELAY_MS)
  }, [syncNow])

  const configure = useCallback(
    (next: GitHubConfig | null) => {
      if (!sameTarget(configRef.current, next)) store.removeItem(BASE_KEY)
      if (next) store.setItem(CONFIG_KEY, JSON.stringify(next))
      else store.removeItem(CONFIG_KEY)
      configRef.current = next
      setConfig(next)
      setError('')
      setLastCommit(null)
      setStatus(next ? 'pending' : 'off')
      window.clearTimeout(timer.current)
      if (next) void syncNow()
    },
    [store, syncNow],
  )

  // First sync once the working copy has loaded.
  useEffect(() => {
    if (ready && configRef.current) void syncNow()
  }, [ready, syncNow])

  // Pull when the page comes back; push pending edits when it is hidden or comes back online.
  useEffect(() => {
    if (!ready) return
    const onVisible = () => {
      if (!configRef.current) return
      if (document.visibilityState === 'hidden') {
        if (dirty.current) void syncNow()
      } else if (dirty.current || Date.now() - lastAttempt.current > PULL_INTERVAL_MS) void syncNow()
    }
    const onOnline = () => {
      if (configRef.current) void syncNow()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [ready, syncNow])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { config, status, error, lastSync, lastCommit, configure, syncNow, noteWrite }
}
