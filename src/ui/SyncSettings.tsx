import { useState, type FormEvent } from 'react'
import { parseRepo } from '../storage/github.ts'
import { SYNC_LABEL, type Sync } from './useSync.ts'

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function SyncSettings({ sync, notify }: { sync: Sync; notify: (msg: string) => void }) {
  const cfg = sync.config
  const [repo, setRepo] = useState(cfg ? `${cfg.owner}/${cfg.repo}` : '')
  const [branch, setBranch] = useState(cfg?.branch ?? 'main')
  const [dir, setDir] = useState(cfg?.dir ?? 'data')
  const [token, setToken] = useState('')
  const [problem, setProblem] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const r = parseRepo(repo)
    if (!r) return setProblem('Enter the repository as owner/name, for example octocat/songs.')
    const t = token.trim() || cfg?.token || ''
    if (!t) return setProblem('Paste a GitHub token.')
    setProblem('')
    setToken('')
    sync.configure({
      ...r,
      branch: branch.trim() || 'main',
      dir: dir.trim().replace(/^\/+|\/+$/g, '') || 'data',
      token: t,
    })
    notify('Sync settings saved.')
  }

  return (
    <>
      <h1 className="page">Sync</h1>
      <p className="muted">
        Keep songs in step across devices through your GitHub repository. The app reads and writes{' '}
        <code>{(cfg?.dir ?? dir) || 'data'}/songs/*.json</code> and <code>chords.json</code> on one branch, and saves your
        edits as commits about 30 seconds after you stop editing. Run <code>git pull</code> in your checkout to get them.
      </p>

      {cfg && (
        <section className="card" aria-live="polite">
          <h3>
            <span className={`syncdot ${sync.status}`} aria-hidden="true" /> {SYNC_LABEL[sync.status]}
          </h3>
          <p className="small muted">
            {cfg.owner}/{cfg.repo}, branch {cfg.branch}
            {sync.lastSync && ` · last checked ${time(sync.lastSync)}`}
            {sync.lastCommit && (
              <>
                {' · '}
                <a href={`https://github.com/${cfg.owner}/${cfg.repo}/commit/${sync.lastCommit}`} target="_blank" rel="noreferrer">
                  last commit {sync.lastCommit.slice(0, 7)}
                </a>
              </>
            )}
          </p>
          {sync.error && <p className="warn small">{sync.error}</p>}
          <div className="row">
            <button type="button" className="btn primary" disabled={sync.status === 'syncing'} onClick={() => void sync.syncNow()}>
              Sync now
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                sync.configure(null)
                setToken('')
                notify('Sync turned off. Songs stay on this device.')
              }}
            >
              Disconnect
            </button>
          </div>
        </section>
      )}

      <form className="card" onSubmit={submit}>
        <h3>{cfg ? 'Settings' : 'Connect to GitHub'}</h3>
        <div className="grid2">
          <div className="field">
            <label className="f" htmlFor="sync-repo">
              Repository
            </label>
            <input id="sync-repo" type="text" placeholder="owner/name" autoComplete="off" spellCheck={false} value={repo} onChange={(e) => setRepo(e.target.value)} />
          </div>
          <div className="field">
            <label className="f" htmlFor="sync-branch">
              Branch
            </label>
            <input id="sync-branch" type="text" autoComplete="off" spellCheck={false} value={branch} onChange={(e) => setBranch(e.target.value)} />
          </div>
          <div className="field">
            <label className="f" htmlFor="sync-dir">
              Data folder
            </label>
            <input id="sync-dir" type="text" autoComplete="off" spellCheck={false} value={dir} onChange={(e) => setDir(e.target.value)} />
          </div>
        </div>
        <label className="f" htmlFor="sync-token">
          Access token
        </label>
        <input
          id="sync-token"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={cfg ? 'Saved. Paste a new one to replace it' : 'github_pat_…'}
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <details className="small muted help">
          <summary>How to make a token</summary>
          <ol>
            <li>
              On GitHub, open Settings → Developer settings → Personal access tokens →{' '}
              <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
                Fine-grained tokens
              </a>
              .
            </li>
            <li>Under Repository access, choose Only select repositories and pick your songbook repo.</li>
            <li>Under Permissions → Repository permissions, set Contents to Read and write.</li>
            <li>Give it an expiry, generate it and paste it here. Make one per device so you can revoke one alone.</li>
          </ol>
          <p>The token is kept in this browser only. Anyone using this browser profile can use it, so don't save it on a shared computer.</p>
        </details>
        {problem && <p className="warn small">{problem}</p>}
        <div className="row">
          <button type="submit" className="btn primary">
            {cfg ? 'Save and sync' : 'Connect and sync'}
          </button>
        </div>
      </form>
    </>
  )
}
