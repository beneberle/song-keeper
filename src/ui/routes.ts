import type { Instrument, Song } from '../model/types.ts'

/** View settings a print link can carry, so it shows what was on screen even if those changes were not saved. */
export type PrintView = Partial<Pick<Song, 'instrument' | 'transpose' | 'capo' | 'lyricChords'>>

export type Route =
  | { name: 'library' }
  | { name: 'chords' }
  | { name: 'account' }
  | { name: 'settings' }
  | { name: 'song'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'print'; id: string; view: PrintView }

const INSTRUMENTS: readonly Instrument[] = ['guitar', 'ukulele']

function intIn(s: string | null, min: number, max: number): number | undefined {
  if (s === null || !/^-?\d+$/.test(s)) return undefined
  const n = Number(s)
  return n >= min && n <= max ? n : undefined
}

/** Read view settings from a query string, dropping anything missing or out of range. */
export function parsePrintView(query: string): PrintView {
  const q = new URLSearchParams(query)
  const view: PrintView = {}
  const inst = q.get('instrument')
  if (inst && (INSTRUMENTS as readonly string[]).includes(inst)) view.instrument = inst as Instrument
  const transpose = intIn(q.get('transpose'), -11, 11)
  if (transpose !== undefined) view.transpose = transpose
  const capo = intIn(q.get('capo'), 0, 12)
  if (capo !== undefined) view.capo = capo
  const lc = q.get('lyricChords')
  if (lc === '0' || lc === '1') view.lyricChords = lc === '1'
  return view
}

function printQuery(view: PrintView): string {
  const q = new URLSearchParams()
  if (view.instrument !== undefined) q.set('instrument', view.instrument)
  if (view.transpose !== undefined) q.set('transpose', String(view.transpose))
  if (view.capo !== undefined) q.set('capo', String(view.capo))
  if (view.lyricChords !== undefined) q.set('lyricChords', view.lyricChords ? '1' : '0')
  const s = q.toString()
  return s ? '?' + s : ''
}

export function parseHash(hash: string): Route {
  if (hash === '#/chords') return { name: 'chords' }
  if (hash === '#/settings') return { name: 'settings' }
  if (hash === '#/account' || hash === '#/sync') return { name: 'account' }
  const p = /^#\/song\/([^/?]+)\/print(?:\?(.*))?$/.exec(hash)
  if (p) return { name: 'print', id: decodeURIComponent(p[1]), view: parsePrintView(p[2] ?? '') }
  const m = /^#\/song\/([^/]+)(\/edit)?$/.exec(hash)
  if (!m) return { name: 'library' }
  const id = decodeURIComponent(m[1])
  return m[2] ? { name: 'edit', id } : { name: 'song', id }
}

export function hrefFor(r: Route): string {
  if (r.name === 'library') return '#/'
  if (r.name === 'chords') return '#/chords'
  if (r.name === 'account') return '#/account'
  if (r.name === 'settings') return '#/settings'
  const base = `#/song/${encodeURIComponent(r.id)}`
  if (r.name === 'print') return base + '/print' + printQuery(r.view)
  return r.name === 'edit' ? base + '/edit' : base
}
