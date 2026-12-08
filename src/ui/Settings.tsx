import { useRef } from 'react'
import { Segmented } from './controls.tsx'
import { downloadBlob, today } from './download.ts'
import { THEME_LABEL, THEMES, type Theme } from './theme.ts'
import type { ImportSummary } from './useSongbook.ts'

function summarize(r: ImportSummary): string {
  const parts = [`${r.added} new`, `${r.updated} updated`]
  if (r.unchanged) parts.push(`${r.unchanged} already up to date`)
  if (r.chords) parts.push(`${r.chords} chord shape${r.chords === 1 ? '' : 's'}`)
  let msg = `Imported ${parts.join(', ')}.`
  if (r.errors.length) msg += ` Skipped ${r.errors.length}: ${r.errors.slice(0, 2).join('; ')}${r.errors.length > 2 ? '…' : ''}`
  return msg
}

const THEME_OPTIONS = THEMES.map((t) => ({ value: t, label: THEME_LABEL[t] }))

/** Device preferences (colour theme) and, for a signed-in editor, song file export and import. */
export function Settings({
  songCount,
  theme,
  onTheme,
  onImport,
  exportZip,
  notify,
}: {
  songCount: number
  theme: Theme
  onTheme: (t: Theme) => void
  /** Absent when this browser may not edit (signed out): then neither import nor export is offered. */
  onImport?: (files: File[]) => Promise<ImportSummary>
  exportZip: () => Blob
  notify: (msg: string) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)

  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !onImport) return
    try {
      notify(summarize(await onImport([...files])))
    } catch (e) {
      notify('Import failed: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <>
      <h1 className="page">Settings</h1>

      <section className="card">
        <h3>Appearance</h3>
        <p className="small muted">Colour theme for this device. Auto follows the system setting.</p>
        <Segmented label="Colour theme" value={theme} options={THEME_OPTIONS} onChange={onTheme} />
      </section>

      {onImport ? (
        <section className="card">
          <h3>Song files</h3>
          <p className="small muted">
            Export a zip of <code>songs/*.json</code> and <code>chords.json</code> as a backup. Import song files, a zip or a
            prototype export; a newer copy of a song replaces an older one.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn"
              disabled={!songCount}
              onClick={() => downloadBlob(`pocket-songbook-${today()}.zip`, exportZip())}
            >
              Export all (zip)
            </button>
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
              Import files…
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,.zip,application/json,application/zip"
              multiple
              hidden
              onChange={(e) => void onFiles(e.target.files)}
            />
          </div>
        </section>
      ) : (
        <section className="card">
          <h3>Song files</h3>
          <p className="small muted">
            <a href="#/account">Sign in</a> to import or export song files.
          </p>
        </section>
      )}
    </>
  )
}
