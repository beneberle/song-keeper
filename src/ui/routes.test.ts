import { describe, expect, it } from 'vitest'
import { hrefFor, parseHash, type Route } from './routes.ts'

describe('routes', () => {
  it('round-trips every route', () => {
    const routes: Route[] = [
      { name: 'library' },
      { name: 'chords' },
      { name: 'account' },
      { name: 'settings' },
      { name: 'song', id: 'a b' },
      { name: 'edit', id: 'x1' },
      { name: 'print', id: 'x1', view: {} },
      { name: 'print', id: 'x1', view: { instrument: 'ukulele', transpose: -2, capo: 3, lyricChords: false } },
    ]
    for (const r of routes) expect(parseHash(hrefFor(r))).toEqual(r)
  })

  it('builds a readable print link', () => {
    expect(hrefFor({ name: 'print', id: 'x1', view: { instrument: 'guitar', transpose: 2, capo: 2, lyricChords: true } })).toBe(
      '#/song/x1/print?instrument=guitar&transpose=2&capo=2&lyricChords=1',
    )
  })

  it('drops print settings that are unknown or out of range', () => {
    expect(parseHash('#/song/x1/print?instrument=banjo&transpose=12&capo=-1&lyricChords=yes&foo=1')).toEqual({
      name: 'print',
      id: 'x1',
      view: {},
    })
    expect(parseHash('#/song/x1/print?transpose=1.5&capo=12')).toEqual({ name: 'print', id: 'x1', view: { capo: 12 } })
  })

  it('falls back to the library for unknown hashes', () => {
    expect(parseHash('#/song/x1/other')).toEqual({ name: 'library' })
    expect(parseHash('')).toEqual({ name: 'library' })
  })
})
