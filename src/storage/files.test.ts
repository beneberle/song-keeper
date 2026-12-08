import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import fixture from '../../reference/prototype-export.json'
import { migrateSong } from '../model/migrate.ts'
import { newSong } from '../model/songs.ts'
import type { Song } from '../model/types.ts'
import { assignFileNames, exportAll, exportSong, mergeChords, mergeSongs, readImportFiles } from './files.ts'
import { serializeSong } from './serialize.ts'

const lantern = migrateSong(fixture.songs[0])
const song = (id: string, title: string, updated = 1): Song => ({ ...newSong(updated, id), title })
const noChords = { voicings: { guitar: {}, ukulele: {} }, barres: {} }
const unzipText = (zip: Uint8Array) =>
  Object.fromEntries(Object.entries(unzipSync(zip)).map(([k, v]) => [k, strFromU8(v)]))

describe('file names', () => {
  it('uses the title slug', () => {
    expect(exportSong(lantern)).toEqual({ name: 'lantern-on-the-porch.json', text: serializeSong(lantern) })
  })

  it('numbers colliding titles by id order, whatever the list order', () => {
    const a = song('a', 'Blues'), b = song('b', 'blues!'), c = song('c', 'Other')
    const expected = new Map([['a', 'blues.json'], ['b', 'blues-2.json'], ['c', 'other.json']])
    expect(assignFileNames([a, b, c])).toEqual(expected)
    expect(new Map([...assignFileNames([c, b, a])].sort())).toEqual(expected)
  })
})

describe('exportAll', () => {
  const songs = [lantern, song('z', 'Morning Light', 7)]
  const custom = { voicings: { guitar: { Am7b9: [[-1, 0, 2, 0, 1, 0]] }, ukulele: {} }, barres: { 'x x 10 12 12 12': [{ fret: 12, from: 3, to: 5 }] } }

  it('zips songs/*.json and chords.json', () => {
    const files = unzipText(exportAll(songs, custom))
    expect(Object.keys(files)).toEqual(['songs/lantern-on-the-porch.json', 'songs/morning-light.json', 'chords.json'])
    expect(files['songs/lantern-on-the-porch.json']).toBe(serializeSong(lantern))
    expect(JSON.parse(files['chords.json']).guitar).toEqual(custom.voicings.guitar)
    expect(JSON.parse(files['chords.json']).barres).toEqual({ 'x x 10 12 12 12': [[12, 3, 5]] })
  })

  it('is byte-for-byte deterministic', () => {
    expect(exportAll(songs, custom)).toEqual(exportAll([...songs].reverse(), custom))
  })

  it('changes exactly one file when one song is edited', () => {
    const before = unzipText(exportAll(songs, custom))
    const edited = { ...lantern, sections: lantern.sections.map((s, i) => (i ? s : { ...s, lyrics: 'New words' })), updated: 9 }
    const after = unzipText(exportAll([edited, songs[1]], custom))
    const changed = Object.keys(after).filter((k) => after[k] !== before[k])
    expect(changed).toEqual(['songs/lantern-on-the-porch.json'])
  })
})

describe('readImportFiles', () => {
  it('reads a prototype export, songs unchanged after migration', () => {
    const bundle = readImportFiles([{ name: 'pocket-songbook.json', data: JSON.stringify(fixture) }])
    expect(bundle.errors).toEqual([])
    expect(bundle.songs.map(migrateSong)).toEqual(fixture.songs.map((s) => ({ ...s, schema: 1, tablature: true })))
    // The export carries the whole seeded library, which is not custom
    expect(bundle.chords).toEqual(noChords)
  })

  it('round-trips an exportAll zip', () => {
    const chords = { voicings: { guitar: {}, ukulele: { Am7b9: [[0, 0, 0, 0]] } }, barres: { '3 2 1 1': [{ fret: 1, from: 2, to: 3 }] } }
    const zip = exportAll([lantern], chords)
    const bundle = readImportFiles([{ name: 'songbook.zip', data: zip }])
    expect(bundle.songs.map(migrateSong)).toEqual([lantern])
    expect(bundle.chords).toEqual(chords)
  })

  it('reads several song files and reports bad ones', () => {
    const bundle = readImportFiles([
      exportSong(lantern),
      { name: 'b.json', data: new TextEncoder().encode(serializeSong(song('b', 'B'))) },
      { name: 'broken.json', data: '{' },
      { name: 'list.json', data: '[1, 2]' },
      { name: 'odd.json', data: '{"hello": 1}' },
      { name: 'bad.zip', data: new Uint8Array([1, 2, 3]) },
    ].map((f) => ('text' in f ? { name: f.name, data: f.text } : f)))
    expect(bundle.songs).toHaveLength(2)
    expect(bundle.errors).toEqual([
      'broken.json: not valid JSON',
      'list.json: not a song or chords file',
      'odd.json: not a song or chords file',
      'bad.zip: not a readable zip',
    ])
  })
})

describe('mergeSongs', () => {
  const existing = [song('a', 'A', 10), song('b', 'B', 10)]

  it('adds new songs, replaces older ones and keeps the existing copy on a tie', () => {
    const r = mergeSongs(existing, [
      { ...song('a', 'A newer', 11) },
      { ...song('b', 'B same time', 10) },
      { ...song('c', 'C', 1) },
      { title: 'no id' },
    ])
    expect(r.songs.map((s) => s.title)).toEqual(['A newer', 'B', 'C'])
    expect(r.added.map((s) => s.id)).toEqual(['c'])
    expect(r.updated.map((s) => s.id)).toEqual(['a'])
    expect(r.unchanged).toBe(1)
    expect(r.errors).toHaveLength(1)
  })

  it('keeps an older import from overwriting a newer local copy', () => {
    expect(mergeSongs(existing, [song('a', 'Old', 3)]).songs[0].title).toBe('A')
  })

  it('takes the newest when one import holds the same id twice', () => {
    const r = mergeSongs([], [song('x', 'v1', 1), song('x', 'v2', 2), song('x', 'v0', 0)])
    expect(r.songs.map((s) => s.title)).toEqual(['v2'])
    expect(r.added.map((s) => s.title)).toEqual(['v2'])
  })
})

describe('mergeChords', () => {
  it('lets incoming lists replace existing ones', () => {
    const a = [[0, 0, 0, 0, 0, 0]]
    const b = [[1, 1, 1, 1, 1, 1]]
    const a2 = [[2, 2, 2, 2, 2, 2], [0, 0, 0, 0, 0, 0]]
    const bar = (fret: number) => [{ fret, from: 0, to: 5 }]
    expect(
      mergeChords(
        { voicings: { guitar: { A: a, B: b }, ukulele: {} }, barres: { p: bar(1), q: bar(2) } },
        { voicings: { guitar: { A: a2 }, ukulele: {} }, barres: { p: bar(3) } },
      ),
    ).toEqual({ voicings: { guitar: { A: a2, B: b }, ukulele: {} }, barres: { p: bar(3), q: bar(2) } })
  })
})
