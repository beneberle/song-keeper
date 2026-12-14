import { newBar, slotsOf } from '../model/bars.ts'
import { SCHEMA, type Bar, type Division, type Section, type Song, type TimeSig } from '../model/types.ts'

/**
 * Test songs for local development, loaded with `npm run dev:fixtures` (or `/?fixtures` on the dev server).
 * Ten original songs tagged Cajun, Bluegrass, Rock and Country, plus one untagged, chosen so that together
 * they use every part of the data model. Everything is fixed (ids, timestamps), so a load always gives the
 * same songbook.
 *
 * Keep this in step with the model: the songs are typed as `Song`, so a new required field fails the build
 * here, and fixtures.test.ts checks that every song survives a save and load unchanged. When you add a field
 * or a feature, give at least one fixture a non-default value for it.
 */

/** 2026-01-01 00:00 UTC. Song n is updated n days later. */
const T0 = Date.UTC(2026, 0, 1)
const DAY = 86_400_000

type SongInput = Partial<Song> & Pick<Song, 'id' | 'title' | 'sections'>

function song(n: number, s: SongInput): Song {
  return {
    schema: SCHEMA,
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
    updated: T0 + n * DAY,
    ...s,
  }
}

function section(id: string, name: string, bars: Bar[], lyrics: string, extra: Partial<Section> = {}): Section {
  return { id, name, bars, lyrics, pattern: 'arpeggio', tab: { guitar: null, ukulele: null }, ...extra }
}

/** A repeat of section `of`, with the empty placeholder body repeats carry in memory, and its own lyrics if given. */
const repeat = (id: string, name: string, of: string, time: TimeSig, lyrics = ''): Section => ({
  id,
  name,
  repeatOf: of,
  bars: [newBar(slotsOf(time))],
  lyrics,
  pattern: 'arpeggio',
  tab: { guitar: null, ukulele: null },
})

/** One bar from its used cells: `bar('half', 'G', 'D')` in 4/4 puts G on slot 0 and D on slot 4. */
function bar(time: TimeSig, div: Division, ...chords: string[]): Bar {
  const slots = slotsOf(time)
  const every = div === 'whole' ? slots : div === 'half' ? 4 : div === 'quarter' ? (time === '6/8' ? 3 : 2) : 1
  const cells = new Array<string>(slots).fill('')
  chords.forEach((c, i) => {
    if (i * every < slots) cells[i * every] = c
  })
  return { div, cells }
}

/** One whole bar per chord. */
const wholes = (time: TimeSig, ...chords: string[]): Bar[] => chords.map((c) => bar(time, 'whole', c))

export function fixtureSongs(): Song[] {
  return [
    // Cajun two-step in 2/4 with quarter-note changes; a favorite.
    song(1, {
      id: 'fixture-bayou-two-step',
      title: 'Bayou Two-Step',
      artist: 'The Fixture Ramblers',
      year: '1987',
      time: '2/4',
      key: 'G',
      tags: ['Cajun'],
      favorite: true,
      sections: [
        section('intro', 'Intro', [bar('2/4', 'quarter', 'G', 'D'), bar('2/4', 'quarter', 'G', 'G')], '', { pattern: 'strum' }),
        section(
          'verse',
          'Verse 1',
          [...wholes('2/4', 'G', 'G', 'D', 'D'), bar('2/4', 'quarter', 'D', 'D7'), ...wholes('2/4', 'G')],
          '[G]Fiddle starts and the [D]floor comes alive\n[D7]Partners turn on the [G]count of five',
          { pattern: 'strum' },
        ),
        section('verse-2', 'Verse 2', wholes('2/4', 'G', 'C', 'D', 'G'), '[G]Lantern swinging [C]over the door\n[D]Nobody sits when the [G]band plays more', { pattern: 'strum' }),
      ],
    }),

    // Cajun waltz in 3/4: eighth-note bar (six slots), tagged twice.
    song(2, {
      id: 'fixture-lafourche-waltz',
      title: 'Lafourche Waltz',
      artist: 'The Fixture Ramblers',
      year: '1991',
      time: '3/4',
      key: 'D',
      tags: ['Cajun', 'Country'],
      sections: [
        section(
          'verse',
          'Verse',
          [...wholes('3/4', 'D', 'A', 'A'), bar('3/4', 'eighth', 'D', '', 'G', '', 'A', 'D')],
          '[D]Slow on the water the [A]evening goes\n[A]Down by the landing where the [D]sweet wind blows',
        ),
        section('chorus', 'Chorus', wholes('3/4', 'G', 'D', 'A', 'D'), '[G]Waltz me once and [D]waltz me twice\n[A]One more turn would be [D]nice'),
      ],
    }),

    // Cajun on ukulele with a capo and a ukulele voicing choice.
    song(3, {
      id: 'fixture-crawfish-moon',
      title: 'Crawfish Moon',
      artist: 'Marie Testaud',
      year: '2003',
      key: 'A',
      capo: 2,
      instrument: 'ukulele',
      tags: ['Cajun'],
      voicings: { guitar: {}, ukulele: { G: [0, 2, 3, 2] } },
      sections: [
        section('verse', 'Verse', wholes('4/4', 'A', 'D', 'E', 'A'), '[A]Big round moon on the [D]muddy bank\n[E]Pot is boiling and the [A]pepper is rank'),
        section('chorus', 'Chorus', [bar('4/4', 'half', 'D', 'A'), bar('4/4', 'half', 'E', 'A')], '[D]Shine on, [A]shine on\n[E]Crawfish moon till the [A]night is gone'),
      ],
    }),

    // Bluegrass with half-note bars, a boom-chuck chorus and a hand-edited guitar intro, the fingerpicking
    // the Kurt Vile Picker pattern was taken from (its D bar plays the high E open; the pattern plays the shape).
    song(4, {
      id: 'fixture-blue-ridge-ramble',
      title: 'Blue Ridge Ramble',
      artist: 'Hollow Creek Boys',
      year: '1958',
      key: 'G',
      tags: ['Bluegrass'],
      favorite: true,
      sections: [
        section(
          'intro',
          'Intro',
          wholes('4/4', 'G', 'G', 'C', 'D'),
          '',
          {
            pattern: 'kurt-vile-picker',
            tab: {
              guitar: {
                cols: [
                  ['', '', '', '', '', '3'],
                  ['', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '', '', '', '3'],
                  ['3', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '0', '', '', '', ''],
                  ['', '', '', '', '', '3'],
                  ['', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '', '', '', '3'],
                  ['3', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '0', '', '', '', ''],
                  ['', '', '', '', '3', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '', '', '3', ''],
                  ['0', '', '', '', '', ''],
                  ['', '', '0', '', '', ''],
                  ['', '1', '', '', '', ''],
                  ['', '', '', '0', '', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '2', '', '', ''],
                  ['', '', '', '', '', ''],
                  ['', '', '', '0', '', ''],
                  ['0', '', '', '', '', ''],
                  ['', '', '2', '', '', ''],
                  ['', '3', '', '', '', ''],
                ],
              },
              ukulele: null,
            },
          },
        ),
        section(
          'verse',
          'Verse',
          [bar('4/4', 'half', 'G', 'C'), bar('4/4', 'half', 'G', 'D'), bar('4/4', 'half', 'G', 'C'), bar('4/4', 'half', 'D', 'G')],
          '[G]Up the ridge where the [C]laurel grows\n[G]Banjo rings and the [D]creek still flows',
          { pattern: 'strum' },
        ),
        section('chorus', 'Chorus', wholes('4/4', 'C', 'G', 'D', 'G'), '[C]Ramble on, [G]ramble free\n[D]Blue Ridge calling [G]home to me', { pattern: 'boom-chuck' }),
        repeat('chorus-2', 'Chorus', 'chorus', '4/4'),
      ],
    }),

    // Bluegrass in a minor key with slash chords and a guitar voicing choice for one of them.
    song(5, {
      id: 'fixture-high-lonesome-hollow',
      title: 'High Lonesome Hollow',
      artist: 'Hollow Creek Boys',
      year: '1962',
      key: 'A',
      mode: 'minor',
      tags: ['Bluegrass'],
      voicings: { guitar: { 'G/B': [-1, 2, 0, 0, 3, 3] }, ukulele: {} },
      sections: [
        section(
          'verse',
          'Verse',
          [...wholes('4/4', 'Am', 'G/B', 'C', 'G'), bar('4/4', 'half', 'Am', 'E7'), ...wholes('4/4', 'Am')],
          '[Am]Cold wind down the [G/B]hollow line\n[C]Mountain keeps what [G]once was mine\n[Am]Lonesome [E7]sound and the [Am]pines',
        ),
        section('bridge', 'Bridge', wholes('4/4', 'F', 'C/E', 'Dm', 'E'), '[F]Light a fire, [C/E]bar the door\n[Dm]Winter knows the [E]way once more'),
      ],
    }),

    // Rock with eighth-note bars, transposed up, chord names hidden in lyrics.
    song(6, {
      id: 'fixture-gravel-road-anthem',
      title: 'Gravel Road Anthem',
      artist: 'Static Motel',
      year: '1979',
      key: 'E',
      transpose: 2,
      lyricChords: false,
      tags: ['Rock'],
      sections: [
        section(
          'riff',
          'Riff',
          [bar('4/4', 'eighth', 'E', '', '', 'G', '', 'A', '', ''), bar('4/4', 'eighth', 'E', '', '', 'G', '', 'B', 'A', '')],
          '',
          { pattern: 'strum' },
        ),
        section('verse', 'Verse 1', [bar('4/4', 'quarter', 'E', 'E', 'A', 'E'), bar('4/4', 'quarter', 'B', 'A', 'E', 'E')], '[E]Engine loud and the [A]window down\n[B]Leaving smoke on the [E]edge of town', {
          pattern: 'strum',
        }),
        section('chorus', 'Chorus', wholes('4/4', 'A', 'E', 'B', 'E'), '[A]Turn it up, [E]turn it loud\n[B]Gravel singing to the [E]crowd', { pattern: 'strum' }),
        repeat('chorus-2', 'Chorus', 'chorus', '4/4'),
      ],
    }),

    // Rock ballad in 6/8 with tablature turned off.
    song(7, {
      id: 'fixture-neon-static',
      title: 'Neon Static',
      artist: 'Static Motel',
      year: '1984',
      time: '6/8',
      key: 'E',
      mode: 'minor',
      tablature: false,
      tags: ['Rock'],
      sections: [
        section('verse', 'Verse', [...wholes('6/8', 'Em', 'C', 'G'), bar('6/8', 'quarter', 'D', 'B7')], '[Em]Neon hums on the [C]empty street\n[G]Static in the [D]radio [B7]heat'),
        section('chorus', 'Chorus', wholes('6/8', 'C', 'D', 'Em', 'Em'), '[C]Hold the line, [D]hold the sound\n[Em]Buzzing low and the lights come down'),
      ],
    }),

    // Country with repeats (a second verse with its own lyrics), a minor seventh (Am7) and a dim chord.
    song(8, {
      id: 'fixture-two-lane-boots',
      title: 'Two-Lane Boots',
      artist: 'June Fixture',
      year: '1996',
      key: 'C',
      tags: ['Country'],
      favorite: true,
      sections: [
        section('verse', 'Verse 1', wholes('4/4', 'C', 'Am7', 'F', 'G'), '[C]Dusty boots by the [Am7]kitchen door\n[F]Same old song on the [G]radio floor'),
        section('chorus', 'Chorus', [bar('4/4', 'half', 'F', 'C'), bar('4/4', 'half', 'G', 'C#dim'), ...wholes('4/4', 'Dm', 'G7', 'C')], '[F]Two-lane [C]road, [G]take me [C#dim]home\n[Dm]Never been [G7]one to [C]roam'),
        repeat('verse-2', 'Verse 2', 'verse', '4/4', '[C]Fence line leaning [Am7]toward the west\n[F]Sunday morning [G]wearing my best'),
        repeat('chorus-2', 'Chorus', 'chorus', '4/4'),
      ],
    }),

    // Country and bluegrass waltz in F with flats (barre shapes), quarter-note bar in 3/4.
    song(9, {
      id: 'fixture-porch-light-hymn',
      title: 'Porch Light Hymn',
      artist: 'June Fixture',
      year: '2011',
      time: '3/4',
      key: 'F',
      tags: ['Country', 'Bluegrass'],
      sections: [
        section('verse', 'Verse', [...wholes('3/4', 'F', 'Bb', 'F'), bar('3/4', 'quarter', 'C', 'C7', 'C7')], '[F]Porch light burning [Bb]late tonight\n[F]Leave it on till the [C]morning [C7]light'),
        section('chorus', 'Chorus', wholes('3/4', 'Bb', 'F', 'C', 'F'), '[Bb]Sing it low and [F]sing it sweet\n[C]Rest your weary [F]feet'),
      ],
    }),

    // Untagged work in progress: no year, chords-only sections and a lyrics-only section. The seventh
    // chords use the voicings folded in from the app (Bm7, Em7, C#m7, F#m7, Amaj7, Dmaj7, C#maj7).
    song(10, {
      id: 'fixture-untitled-sketch',
      title: 'Untitled Sketch',
      artist: 'Me',
      key: 'D',
      sections: [
        section('idea', 'Idea', wholes('4/4', 'D', 'Bm', 'G', 'A'), ''),
        section('sevenths', 'Sevenths', wholes('4/4', 'Amaj7', 'C#m7', 'F#m7', 'Dmaj7', 'Bm7', 'Em7', 'C#maj7', 'Amaj7'), ''),
        section('words', 'Words', [newBar(slotsOf('4/4'))], 'Some words without chords yet\nStill working on the second line'),
      ],
    }),
  ]
}
