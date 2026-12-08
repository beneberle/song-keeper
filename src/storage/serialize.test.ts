import { describe, expect, it } from 'vitest'
import fixture from '../../reference/prototype-export.json'
import { newBar } from '../model/bars.ts'
import { migrateSong } from '../model/migrate.ts'
import { seededVoicings, type Voicings } from '../theory/seeder.ts'
import type { BarreOverrides } from '../theory/barres.ts'
import {
  canonicalSong,
  customChords,
  fullLibrary,
  parseChords,
  parseSong,
  sameContent,
  serializeChords,
  serializeSong,
  slugify,
  stampUpdated,
  stringify,
} from './serialize.ts'

const song = migrateSong(fixture.songs[0])

describe('stringify', () => {
  it('indents by 2, inlines arrays of plain values and ends with a newline', () => {
    expect(stringify({ a: 1, b: ['x', ''], c: [{ d: [] }], e: {}, f: null, g: [[1, 2], [3]] })).toBe(
      `{
  "a": 1,
  "b": ["x", ""],
  "c": [
    {
      "d": []
    }
  ],
  "e": {},
  "f": null,
  "g": [
    [1, 2],
    [3]
  ]
}
`,
    )
  })
})

describe('serializeSong', () => {
  const text = serializeSong(song)

  it('writes keys in a fixed order whatever the input order', () => {
    const shuffled = Object.fromEntries(Object.entries(song).reverse()) as typeof song
    expect(serializeSong(shuffled)).toBe(text)
    expect(Object.keys(JSON.parse(text))).toEqual([
      'schema', 'id', 'title', 'artist', 'year', 'key', 'mode', 'time', 'capo', 'transpose',
      'instrument', 'lyricChords', 'tablature', 'favorite', 'tags', 'updated', 'sections',
    ])
    expect(Object.keys(JSON.parse(text).sections[0])).toEqual(['id', 'name', 'pattern', 'bars', 'lyrics', 'tab'])
  })

  it('keeps each bar on two short lines', () => {
    expect(text).toContain(`        {
          "div": "whole",
          "cells": ["G", "", "", "", "", "", "", ""]
        },`)
    expect(text.endsWith('}\n')).toBe(true)
    expect(text).not.toMatch(/\r|\t/)
  })

  it('round-trips through parseSong', () => {
    expect(parseSong(text)).toEqual(song)
  })

  it('drops trailing empty bars but keeps hidden cells and at least one bar', () => {
    const s = structuredClone(song)
    s.sections[0].bars.push(newBar(6), newBar(6))
    s.sections[1].bars = [newBar(6)]
    s.sections[0].bars[0] = { div: 'whole', cells: ['G', '', '', 'C', '', ''] }
    const out = parseSong(serializeSong(s))
    expect(out.sections[0].bars).toHaveLength(4)
    expect(out.sections[0].bars[0].cells[3]).toBe('C')
    expect(out.sections[1].bars).toEqual([newBar(6)])
    const first = canonicalSong(s, { trim: false }).sections[0]
    expect('bars' in first && first.bars).toHaveLength(6)
  })
})

describe('updated', () => {
  it('ignores updated and trailing empty bars when comparing content', () => {
    const b = structuredClone(song)
    b.updated = 1
    b.sections[0].bars.push(newBar(6))
    expect(sameContent(song, b)).toBe(true)
    b.sections[0].lyrics += '!'
    expect(sameContent(song, b)).toBe(false)
  })

  it('stamps a new time only when content changes', () => {
    const same = { ...song }
    expect(stampUpdated(song, same, 999).updated).toBe(song.updated)
    expect(stampUpdated(song, { ...song, title: 'New' }, 999).updated).toBe(999)
    expect(stampUpdated(song, { ...song, transpose: 2 }, 999).updated).toBe(999)
    expect(stampUpdated(null, song, 999).updated).toBe(999)
  })
})

describe('slugify', () => {
  it.each([
    ['Morning Light', 'morning-light'],
    ["Don't Stop", 'dont-stop'],
    ['Café del Mar', 'cafe-del-mar'],
    ['  --Hello,   World!!  ', 'hello-world'],
    ['Über 99 Luftballons', 'uber-99-luftballons'],
    ['日本語', 'untitled'],
    ['', 'untitled'],
  ])('%j → %j', (title, slug) => {
    expect(slugify(title)).toBe(slug)
  })

  it('stays under 60 characters without a trailing hyphen', () => {
    const s = slugify('a'.repeat(59) + ' b')
    expect(s.length).toBeLessThanOrEqual(60)
    expect(s.endsWith('-')).toBe(false)
  })
})

describe('chords.json', () => {
  const seed = seededVoicings()
  const only = (voicings: Voicings, barres: BarreOverrides = {}) => ({ voicings, barres })

  it('stores nothing for the seeded voicings and automatic barres', () => {
    expect(customChords(only(seed, { '1 3 3 2 1 1': [{ fret: 1, from: 0, to: 5 }] }))).toEqual(only({ guitar: {}, ukulele: {} }))
    expect(serializeChords(only(seed))).toBe('{\n  "schema": 2,\n  "guitar": {},\n  "ukulele": {},\n  "barres": {}\n}\n')
  })

  it('stores added and changed lists one voicing per line, and barre choices by pattern', () => {
    const lib = fullLibrary({ guitar: {}, ukulele: {} })
    lib.guitar.Am7b9 = [[-1, 0, 2, 0, 1, 0]]
    lib.guitar.C = [[-1, 3, 5, 5, 5, 3], [-1, 3, 2, 0, 1, 0]]
    lib.guitar['Cmaj7#11'] = [[-1, 3, 4, 4, 0, 0]]
    const barres = {
      'x x 10 12 12 12': [{ fret: 12, from: 3, to: 5 }],
      '1 3 3 2 1 1': [],
    }
    expect(serializeChords(only(lib, barres))).toBe(`{
  "schema": 2,
  "guitar": {
    "C": [
      [-1, 3, 5, 5, 5, 3],
      [-1, 3, 2, 0, 1, 0]
    ],
    "Cmaj7#11": [
      [-1, 3, 4, 4, 0, 0]
    ],
    "Am7b9": [
      [-1, 0, 2, 0, 1, 0]
    ]
  },
  "ukulele": {},
  "barres": {
    "1 3 3 2 1 1": [],
    "x x 10 12 12 12": [
      [12, 3, 5]
    ]
  }
}
`)
  })

  it('layers custom lists over the seeded voicings', () => {
    const lib = fullLibrary({ guitar: { C: [[-1, 3, 5, 5, 5, 3]] }, ukulele: {} })
    expect(lib.guitar.C).toEqual([[-1, 3, 5, 5, 5, 3]])
    expect(lib.guitar.D).toEqual(seed.guitar.D)
  })

  it('round-trips through the file text', () => {
    const custom = only(
      { guitar: { C: [[-1, 3, 5, 5, 5, 3], [-1, 3, 2, 0, 1, 0]] }, ukulele: { Am7b9: [[0, 0, 0, 0]] } },
      { '3 2 1 1': [{ fret: 1, from: 2, to: 3 }] },
    )
    expect(parseChords(JSON.parse(serializeChords({ ...custom, voicings: fullLibrary(custom.voicings) })))).toEqual(custom)
  })

  it('parses version 2, dropping bad entries, bad shapes, lists equal to the seeded ones and barres that do not fit', () => {
    expect(
      parseChords({
        schema: 2,
        guitar: {
          Am7b9: [[-1, 0, 2, 0, 1, 0], [1, 2]],
          D: seed.guitar.D,
          H7: [[0, 0, 0, 0, 0, 0]],
          E: [[0, 2, 2, 1]],
          F: [],
        },
        ukulele: { Am7b9: [[0, 0, 0, 0]] },
        barres: { 'x 0 2 2 2 0': [[2, 1, 4], [2, 2, 4]], 'x 3 2 0 1 0': [[3, 1, 2]], nonsense: [[1, 0, 1]], 'x 1 2': 'no' },
      }),
    ).toEqual(
      only(
        { guitar: { Am7b9: [[-1, 0, 2, 0, 1, 0]] }, ukulele: { Am7b9: [[0, 0, 0, 0]] } },
        { 'x 0 2 2 2 0': [{ fret: 2, from: 2, to: 4 }] },
      ),
    )
  })

  it('upgrades version 1 single shapes: the shape becomes primary, ahead of the seeded voicings', () => {
    const c = parseChords({
      schema: 1,
      guitar: { C: [-1, 3, 5, 5, 5, 3], D: seed.guitar.D[0], Am7b9: [-1, 0, 2, 0, 1, 0] },
      ukulele: {},
    }).voicings
    expect(c.guitar.C).toEqual([[-1, 3, 5, 5, 5, 3], ...seed.guitar.C.filter((f) => f.join() !== '-1,3,5,5,5,3')])
    expect(c.guitar.D).toBeUndefined()
    expect(c.guitar.Am7b9).toEqual([[-1, 0, 2, 0, 1, 0]])
  })
})
