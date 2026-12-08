import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expandRepeats } from '../model/repeats.ts'
import type { BarreOverrides, ChordLibrary, Song } from '../model/types.ts'
import { BarresContext } from './barreContext.ts'
import appCss from './app.css?raw'
import { SongSheet } from './SongView.tsx'

/** Page width the sheet is laid out at, so tab rows wrap the same way on every device. */
const PAGE_WIDTH = 760

/** Light colours whatever the reader's colour scheme, since the page is meant for paper. */
const LIGHT = `:root,:root:root{color-scheme:light;--bg:#fff;--panel:#fff;--ink:#111;--muted:#555;--line:#bbb;--accent:#0f6b66;--chord:#a8330f}
@media (prefers-color-scheme: dark){:root,:root:root{color-scheme:light;--bg:#fff;--panel:#fff;--ink:#111;--muted:#555;--line:#bbb;--accent:#0f6b66;--chord:#a8330f}}
body{margin:24px auto;max-width:${PAGE_WIDTH}px;padding:0 16px}
.card{border:0;padding:0;margin:0}
*{box-sizing:border-box}
.printbar{justify-content:flex-end;margin-bottom:8px}`

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** A standalone HTML page of the song sheet, with its styles inlined, to save and print. */
export function printableHTML(song: Song, library: ChordLibrary, barres: BarreOverrides = {}): string {
  const host = document.createElement('div')
  host.style.cssText = `position:absolute;left:-10000px;top:0;width:${PAGE_WIDTH}px;visibility:hidden`
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    flushSync(() =>
      root.render(
        <BarresContext.Provider value={barres}>
          <SongSheet song={expandRepeats(song)} library={library} />
        </BarresContext.Provider>,
      ),
    )
    const body = host.innerHTML
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(song.title)}</title>
<style>
${appCss}
${LIGHT}
</style>
</head>
<body>
<div class="row noprint printbar"><button type="button" class="btn sm" onclick="window.print()">Print</button></div>
${body}
</body>
</html>
`
  } finally {
    root.unmount()
    host.remove()
  }
}

/** Replace this document's head and body with a full HTML page, leaving the address as it is. */
function showDocument(html: string): void {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = document.documentElement
  root.removeAttribute('data-theme')
  root.lang = doc.documentElement.lang
  root.replaceChildren(document.adoptNode(doc.head), document.adoptNode(doc.body))
  // The app is gone from this tab, so going to another address (Back, an edited hash) starts it again.
  window.addEventListener('hashchange', () => location.reload(), { once: true })
}

/**
 * The page at `#/song/<id>/print`: once the song is loaded, the tab becomes its printable page,
 * so the address can be bookmarked, shared and reloaded.
 */
export function PrintPage({
  song,
  library,
  barres,
  loading,
}: {
  song: Song | undefined
  library: ChordLibrary
  barres: BarreOverrides
  loading: boolean
}) {
  const shown = useRef(false)
  useEffect(() => {
    if (shown.current || loading || !song) return
    // printableHTML renders through flushSync, which cannot run while React is committing, so wait a tick.
    const timer = setTimeout(() => {
      shown.current = true
      showDocument(printableHTML(song, library, barres))
    })
    return () => clearTimeout(timer)
  }, [song, library, barres, loading])
  if (loading || song) return <p className="muted">Loading…</p>
  return (
    <p>
      That song is not here. <a href="#/">Back to songs</a>
    </p>
  )
}
