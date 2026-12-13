import { newBar, PHRASE, slotsOf } from './bars.ts'
import { SCHEMA, type Section, type Song, type TimeSig } from './types.ts'

/** A short random id, in the same style as the prototype's. */
export const uid = (): string => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

export const SECTION_PRESETS = ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Solo', 'Outro'] as const

export function newSection(name: string, time: TimeSig, id: string = uid()): Section {
  return {
    id,
    name: name || 'Verse',
    bars: Array.from({ length: PHRASE }, () => newBar(slotsOf(time))),
    lyrics: '',
    pattern: 'arpeggio',
    tab: { guitar: null, ukulele: null },
  }
}

export function newSong(now: number = Date.now(), id: string = uid()): Song {
  return {
    schema: SCHEMA,
    id,
    title: 'Untitled song',
    artist: '',
    year: '',
    time: '4/4',
    key: 'C',
    mode: 'major',
    capo: 0,
    transpose: 0,
    instrument: 'guitar',
    lyricChords: true,
    tablature: true,
    tags: [],
    favorite: false,
    sections: [newSection('Verse', '4/4')],
    updated: now,
  }
}

/**
 * The next free numbered name: "Verse 1" → "Verse 2", "Verse" → "Verse 2",
 * skipping names already taken.
 */
export function nextSectionName(name: string, taken: readonly string[]): string {
  const m = /^(.*?)(\d+)\s*$/.exec(name.trim())
  const base = m ? m[1] : name.trim() + ' '
  let n = m ? parseInt(m[2], 10) + 1 : 2
  while (taken.includes(base + n)) n++
  return base + n
}

/** Deep-copy a section with a new id and the next free name. */
export function copySection(sec: Section, taken: readonly string[], id: string = uid()): Section {
  return { ...structuredClone(sec), id, name: nextSectionName(sec.name, taken) }
}

/** Insert a copy of section `index` right after it. Returns the new sections array. */
export function duplicateSectionAt(sections: readonly Section[], index: number, id: string = uid()): Section[] {
  const copy = copySection(sections[index], sections.map((s) => s.name), id)
  return [...sections.slice(0, index + 1), copy, ...sections.slice(index + 1)]
}
