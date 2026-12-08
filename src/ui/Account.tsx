import { useState, type FormEvent } from 'react'
import type { Backend } from '../storage/api.ts'

/** Sign in to edit (server), or an explanation that this copy keeps songs in this browser (local). */
export function Account({
  backend,
  onSignIn,
  onSignOut,
}: {
  backend: Backend
  onSignIn: (passphrase: string) => Promise<void>
  onSignOut: () => Promise<void>
}) {
  const [passphrase, setPassphrase] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  if (backend.kind === 'local') {
    return (
      <>
        <h1 className="page">Account</h1>
        <p className="muted">
          This copy of the app has no server, so songs are kept in this browser only. Run <code>vercel dev</code> to use the
          database locally, or open the deployed site.
        </p>
      </>
    )
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setProblem('')
    try {
      await fn()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!passphrase) return setProblem('Enter the passphrase.')
    void run(async () => {
      await onSignIn(passphrase)
      setPassphrase('')
    })
  }

  return (
    <>
      <h1 className="page">Account</h1>
      <p className="muted">
        Songs are stored in the songbook's database, so every device sees the same ones. Anyone with the link can read them;
        sign in on each device you edit from.
      </p>
      {backend.editor ? (
        <section className="card" aria-live="polite">
          <h3>Signed in</h3>
          <p className="small muted">This browser can add and change songs and chords.</p>
          {problem && <p className="warn small">{problem}</p>}
          <div className="row">
            <button type="button" className="btn danger" disabled={busy} onClick={() => void run(onSignOut)}>
              Sign out
            </button>
          </div>
        </section>
      ) : (
        <form className="card" onSubmit={submit}>
          <h3>Sign in to edit</h3>
          {!backend.configured && <p className="warn small">No passphrase is set on the server yet (APP_PASSPHRASE).</p>}
          <label className="f" htmlFor="passphrase">
            Passphrase
          </label>
          <input
            id="passphrase"
            type="password"
            autoComplete="current-password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
          />
          {problem && <p className="warn small">{problem}</p>}
          <div className="row">
            <button type="submit" className="btn primary" disabled={busy}>
              Sign in
            </button>
          </div>
        </form>
      )}
    </>
  )
}
