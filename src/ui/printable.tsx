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
*{box-sizing:border-box}`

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
${body}
</body>
</html>
`
  } finally {
    root.unmount()
    host.remove()
  }
}
