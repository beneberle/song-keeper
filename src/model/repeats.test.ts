import { describe, expect, it } from 'vitest'
import { barsFrom } from './bars.ts'
import { toChordPro } from './chordpro.ts'
import { copySectionIn, deleteSection, moveSection, updateSection } from './edit.ts'
import { songChords } from './lyrics.ts'
import { changeTime, migrateSong } from './migrate.ts'
import {
  arrangement,
  expandRepeats,
  hasOwnLyrics,
  normalizeRepeats,
  originalOf,
  repeatSectionIn,
  repeatsOf,
  resolveSection,
  setRepeatLyrics,
  unlinkSection,
} from './repeats.ts'
import { newSong } from './songs.ts'
import type { Section, Song } from './types.ts'
import { parseSong, serializeSong } from '../storage/serialize.ts'

const sec = (id: string, name: string, chords: string[], lyrics = ''): Section => ({
  id,
  name,
  bars: barsFrom(chords, 8),
  lyrics,
  pattern: 'arpeggio',
  tab: { guitar: null, ukulele: null },
})

/** Verse 1, Chorus, Verse 2, then a repeat of the Chorus. */
const song = (): Song => {
  const s: Song = {
    ...newSong(1, 'song'),
    sections: [
      sec('v1', 'Verse 1', ['G', 'C'], '[G]One [C]two'),
      sec('c', 'Chorus', ['D', 'G'], '[D]Sing [G]out'),
      sec('v2', 'Verse 2', ['G', 'C'], '[G]Three [C]four'),
    ],
  }
  return repeatSectionIn(moveSection(s, 'v2', -1), 'c', 'r')
}

const ids = (s: Song) => s.sections.map((x) => x.id)

describe('repeatSectionIn', () => {
  it('adds a repeat under the section\'s name, with no content of its own', () => {
    const s = song()
    expect(ids(s)).toEqual(['v1', 'v2', 'c', 'r'])
    const r = s.sections[3]
    expect(r).toMatchObject({ id: 'r', name: 'Chorus', repeatOf: 'c', lyrics: '' })
    expect(r.bars).toHaveLength(1)
    expect(r.bars[0].cells.every((c) => !c)).toBe(true)
  })

  it('adds the repeat as the last section', () => {
    const s = repeatSectionIn(song(), 'v1', 'r2')
    expect(ids(s)).toEqual(['v1', 'v2', 'c', 'r', 'r2'])
  })

  it('repeats the original when asked to repeat a repeat', () => {
    const s = repeatSectionIn(song(), 'r', 'r2')
    expect(s.sections.find((x) => x.id === 'r2')?.repeatOf).toBe('c')
  })

  it('copying a repeat makes another repeat of the same original', () => {
    const s = copySectionIn(song(), 'r', 'r2')
    expect(s.sections.find((x) => x.id === 'r2')).toMatchObject({ name: 'Chorus 2', repeatOf: 'c' })
  })
})

describe('resolving', () => {
  it('plays the original content under its own id and name', () => {
    const s = song()
    const r = s.sections[3]
    expect(originalOf(s, r).id).toBe('c')
    const resolved = resolveSection(s, { ...r, name: 'Last chorus' })
    expect(resolved).toMatchObject({ id: 'r', name: 'Last chorus', lyrics: '[D]Sing [G]out' })
    expect(resolved.repeatOf).toBeUndefined()
    expect(resolved.bars).toEqual(s.sections[2].bars)
  })

  it('follows edits to the original', () => {
    const s = updateSection(song(), 'c', (x) => ({ ...x, lyrics: '[Em]New words' }))
    expect(resolveSection(s, s.sections[3]).lyrics).toBe('[Em]New words')
  })

  it('arrangement marks content already heard, even when the repeat comes first', () => {
    const s = song()
    expect(arrangement(s).map((o) => [o.sec.id, o.repeat, o.firstName])).toEqual([
      ['v1', false, 'Verse 1'],
      ['v2', false, 'Verse 2'],
      ['c', false, 'Chorus'],
      ['r', true, 'Chorus'],
    ])
    const early = moveSection(moveSection(s, 'r', -1), 'r', -1)
    expect(arrangement(early).map((o) => [o.sec.id, o.repeat])).toEqual([
      ['v1', false],
      ['r', false],
      ['v2', false],
      ['c', true],
    ])
  })

  it('expandRepeats writes every repeat out in full', () => {
    const full = expandRepeats(song())
    expect(full.sections.every((x) => !x.repeatOf)).toBe(true)
    expect(full.sections[3].lyrics).toBe('[D]Sing [G]out')
  })

  it('chords used are the same with or without the repeat', () => {
    const s = song()
    expect(songChords(s, 0)).toEqual(songChords({ ...s, sections: s.sections.slice(0, 3) }, 0))
  })

  it('ChordPro writes the repeat in full', () => {
    const cho = toChordPro(song())
    expect(cho.match(/\{comment: Chorus\}/g)).toHaveLength(2)
    expect(cho.match(/\[D\]Sing \[G\]out/g)).toHaveLength(2)
  })
})

describe('unlinkSection', () => {
  it('gives the repeat its own deep copy, so later edits stay apart', () => {
    let s = unlinkSection(song(), 'r')
    const r = s.sections[3]
    expect(r.repeatOf).toBeUndefined()
    expect(r).toMatchObject({ id: 'r', name: 'Chorus', lyrics: '[D]Sing [G]out' })
    s = updateSection(s, 'c', (x) => ({ ...x, lyrics: 'changed' }))
    s.sections[2].bars[0].cells[0] = 'Em'
    expect(s.sections[3].lyrics).toBe('[D]Sing [G]out')
    expect(s.sections[3].bars[0].cells[0]).toBe('D')
  })

  it('leaves ordinary sections alone', () => {
    const s = song()
    expect(unlinkSection(s, 'c')).toEqual(s)
  })
})

describe('deleting', () => {
  it('a repeat just goes', () => {
    expect(ids(deleteSection(song(), 'r'))).toEqual(['v1', 'v2', 'c'])
  })

  it('an original hands its content to its first repeat, and the others follow that one', () => {
    let s = repeatSectionIn(song(), 'r', 'r2')
    s = deleteSection(s, 'c')
    expect(ids(s)).toEqual(['v1', 'v2', 'r', 'r2'])
    expect(s.sections[2]).toMatchObject({ id: 'r', name: 'Chorus', lyrics: '[D]Sing [G]out' })
    expect(s.sections[2].repeatOf).toBeUndefined()
    expect(s.sections[3].repeatOf).toBe('r')
    expect(repeatsOf(s, 'c')).toEqual([])
  })
})

describe('song files', () => {
  it('write a repeat as id, name and repeatOf only', () => {
    const text = serializeSong(song())
    expect(text).toContain(`    {\n      "id": "r",\n      "name": "Chorus",\n      "repeatOf": "c"\n    }`)
  })

  it('read back unchanged', () => {
    const s = song()
    expect(parseSong(serializeSong(s))).toEqual(s)
  })

  it('songs without repeats write no repeatOf', () => {
    const s = unlinkSection(song(), 'r')
    expect(serializeSong(s)).not.toContain('repeatOf')
  })

  it('survive a time signature change', () => {
    const s = changeTime(song(), '3/4')
    expect(parseSong(serializeSong(s)).sections[3]).toMatchObject({ repeatOf: 'c' })
  })
})

describe('normalizeRepeats (on read)', () => {
  const raw = (sections: unknown[]) => ({ id: 'x', time: '4/4', sections })
  const plain = (id: string) => ({ id, name: id, bars: [{ div: 'whole', cells: ['G'] }], lyrics: id })

  it('points chains at the original', () => {
    const s = migrateSong(raw([plain('a'), { id: 'b', name: 'b', repeatOf: 'a' }, { id: 'c', name: 'c', repeatOf: 'b' }]))
    expect(s.sections.map((x) => x.repeatOf)).toEqual([undefined, 'a', 'a'])
  })

  it('turns a repeat of a missing or looping section into an ordinary one, keeping what it holds', () => {
    const s = migrateSong(
      raw([
        plain('a'),
        { ...plain('b'), repeatOf: 'gone' },
        { id: 'c', name: 'c', repeatOf: 'd' },
        { id: 'd', name: 'd', repeatOf: 'c' },
        { id: 'e', name: 'e', repeatOf: 'e' },
      ]),
    )
    expect(s.sections.map((x) => x.repeatOf)).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(s.sections[1].lyrics).toBe('b')
  })

  it('drops any bars stored on a repeat but keeps its own lyrics', () => {
    const s = migrateSong(raw([plain('a'), { ...plain('b'), repeatOf: 'a' }]))
    expect(s.sections[1]).toMatchObject({ repeatOf: 'a', lyrics: 'b' })
    expect(s.sections[1].bars[0].cells.every((c) => !c)).toBe(true)
  })

  it('treats blank lyrics on a repeat as none', () => {
    const s = migrateSong(raw([plain('a'), { id: 'b', name: 'b', repeatOf: 'a', lyrics: '  \n' }]))
    expect(s.sections[1].lyrics).toBe('')
  })

  it('is a no-op for sections without repeats', () => {
    const list = song().sections.slice(0, 3)
    expect(normalizeRepeats(list, '4/4')).toEqual(list)
  })
})

describe('a repeat with its own lyrics', () => {
  /** Verse 1, Chorus, then Verse 2 as a repeat of Verse 1 with new words. */
  const verses = (): Song => {
    const s: Song = {
      ...newSong(1, 'song'),
      sections: [sec('v1', 'Verse 1', ['G', 'C'], '[G]One [C]two'), sec('c', 'Chorus', ['D', 'G'], '[D]Sing [G]out')],
    }
    const r = repeatSectionIn(s, 'v1', 'v2')
    return updateSection(r, 'v2', (x) => setRepeatLyrics({ ...x, name: 'Verse 2' }, 'Three four'))
  }

  it('plays the original bars with its own lyrics, and follows chord edits', () => {
    let s = verses()
    const v2 = s.sections[2]
    expect(hasOwnLyrics(v2)).toBe(true)
    expect(resolveSection(s, v2)).toMatchObject({ id: 'v2', name: 'Verse 2', lyrics: 'Three four' })
    s = updateSection(s, 'v1', (x) => ({ ...x, bars: barsFrom(['Em', 'C'], 8), lyrics: 'changed' }))
    const resolved = resolveSection(s, s.sections[2])
    expect(resolved.bars[0].cells[0]).toBe('Em')
    expect(resolved.lyrics).toBe('Three four')
  })

  it('clearing its lyrics sings the original\'s again', () => {
    const s = updateSection(verses(), 'v2', (x) => setRepeatLyrics(x, ''))
    expect(hasOwnLyrics(s.sections[2])).toBe(false)
    expect(resolveSection(s, s.sections[2]).lyrics).toBe('[G]One [C]two')
  })

  it('setRepeatLyrics leaves ordinary sections alone', () => {
    const s = verses()
    expect(setRepeatLyrics(s.sections[0], 'x')).toBe(s.sections[0])
  })

  it('arrangement marks the chords as repeated but the lyrics as new', () => {
    expect(arrangement(verses()).map((o) => [o.sec.id, o.repeat, o.lyricsRepeat, o.lyricsFirstName])).toEqual([
      ['v1', false, false, 'Verse 1'],
      ['c', false, false, 'Chorus'],
      ['v2', true, false, 'Verse 2'],
    ])
  })

  it('arrangement still marks a plain repeat\'s lyrics as heard', () => {
    const s = repeatSectionIn(verses(), 'v1', 'v3')
    expect(arrangement(s).at(-1)).toMatchObject({ repeat: true, lyricsRepeat: true, lyricsFirstName: 'Verse 1' })
  })

  it('chords used include chords written only in its lyrics', () => {
    const s = updateSection(verses(), 'v2', (x) => setRepeatLyrics(x, '[Am]Three four'))
    expect(songChords(s, 0).map((c) => c.name)).toContain('Am')
  })

  it('ChordPro and the printable page write its own lyrics', () => {
    const s = verses()
    expect(expandRepeats(s).sections[2].lyrics).toBe('Three four')
    const cho = toChordPro(s)
    expect(cho).toContain('Three four')
    expect(cho.match(/\[G\]One \[C\]two/g)).toHaveLength(1)
  })

  it('unlinking keeps its own lyrics with a copy of the bars', () => {
    const s = unlinkSection(verses(), 'v2')
    expect(s.sections[2].repeatOf).toBeUndefined()
    expect(s.sections[2]).toMatchObject({ lyrics: 'Three four', bars: s.sections[0].bars })
  })

  it('deleting the original: the heir keeps its own lyrics, and other repeats keep the original\'s', () => {
    let s = repeatSectionIn(verses(), 'v1', 'v3')
    s = deleteSection(s, 'v1')
    expect(ids(s)).toEqual(['c', 'v2', 'v3'])
    expect(s.sections[1]).toMatchObject({ id: 'v2', lyrics: 'Three four' })
    expect(s.sections[1].bars[0].cells[0]).toBe('G')
    expect(s.sections[2]).toMatchObject({ repeatOf: 'v2', lyrics: '[G]One [C]two' })
  })

  it('song files write its lyrics after repeatOf and read back unchanged', () => {
    const s = verses()
    const text = serializeSong(s)
    expect(text).toContain(`    {\n      "id": "v2",\n      "name": "Verse 2",\n      "repeatOf": "v1",\n      "lyrics": "Three four"\n    }`)
    expect(parseSong(text)).toEqual(s)
  })
})
