import { describe, expect, it } from 'vitest'
import { fileStem, toChordPro } from './chordpro.ts'
import { sampleSong } from './sample.ts'

describe('toChordPro', () => {
  it('writes directives, section comments with bars, and lyrics', () => {
    expect(toChordPro({ ...sampleSong(1), capo: 2, transpose: 3 })).toBe(`{title: Morning Light}
{artist: Sample song (original)}
{year: 2026}
{time: 4/4}
{key: G}
{capo: 2}

{comment: Verse}
{comment: Bars: G | Em | C | D}
[G]Morning light comes [Em]through the window
[C]Coffee's on and [D]the day is slow

{comment: Chorus}
{comment: Bars: C | G | D | D G}
[C]Strum it easy, [G]play it slow
[D]Every chord is [G]good to know
`)
  })

  it('leaves out empty optional fields', () => {
    const s = { ...sampleSong(1), artist: '', year: '', mode: 'minor' as const, key: 'A' }
    s.sections = [{ ...s.sections[0], lyrics: '  ', bars: [] }]
    expect(toChordPro(s)).toBe('{title: Morning Light}\n{time: 4/4}\n{key: Am}\n\n{comment: Verse}\n')
  })
})

describe('fileStem', () => {
  it('keeps letters, digits, spaces, hyphens and underscores', () => {
    expect(fileStem("Don't Stop / Go!")).toBe('Dont Stop  Go')
    expect(fileStem('???')).toBe('song')
  })
})
