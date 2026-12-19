# Pocket Songbook

A personal songbook web app for learning and reference on guitar and ukulele. Songs have lyrics and chord progressions. From a progression the app lays out chord diagrams, tablature and lyrics. This repo is the MVP build. A working single-file prototype is in `reference/prototype.html`. It is the behavioral reference, so open it in a browser and read its script before changing behavior. Where this document and the prototype disagree, ask the owner.

## Stack and repo layout

Vite + React + TypeScript, deployed on Vercel (project `song-keeper`, https://song-keeper.vercel.app; pushes to `main` deploy production). A few Vercel Functions in `api/` store songs in Neon Postgres. Vitest for unit tests.

```
src/
  theory/       chords.ts (parse, transpose, display), seeder.ts (rules and search), voicings.ts (seeded voicing table), voicingTable.ts, tuning.ts
  model/        types.ts, migrate.ts, bars.ts (division/slot rules), tab.ts (tab generation), layout.ts (row wrapping)
  storage/      adapter.ts (interface), api.ts (server adapter, sign-in), localStorage.ts, files.ts (export/import)
  ui/           Library, SongView, SongEditor, BarGrid, ChordLibrary, ChordDiagram, TabBlock, Lyrics
  dev/          fixtures.ts (10 test songs for local work), seed.ts (load them into localStorage)
api/            Vercel Functions: songs/index.ts, songs/[id].ts, chords.ts, session.ts, _lib.ts (db, auth)
scripts/        import-data.ts (copy data/ into the database), fold-chords.ts (fold app chord edits into voicings.ts)
data/
  songs/        one JSON file per song, e.g. morning-light.json
  chords.json   custom and edited chord shapes only
reference/prototype.html
```

Keep `theory/`, `model/`, `storage/` and `dev/` free of React so they are unit-testable.

## Storage (important)

The Neon database is the source of truth: table `songs` (id, doc jsonb, updated) and table `chords` (one row, the chords document). Anyone can read through `/api`; writes need the editor cookie, set by signing in with the `APP_PASSPHRASE` env var (an HMAC of the passphrase, HttpOnly, SameSite=Strict, Path=/api). Songs in `data/` are the files the database was filled from (`scripts/import-data.ts`), and the file format below is still what exports write.

- One file per song: `data/songs/<slug>.json`. The slug comes from the title (lowercase, hyphens, ASCII). The file also holds a stable `id`, so renaming a song renames the file but keeps the id.
- `data/chords.json` stores only shapes the user added or edited. The seeded library is generated in code, so seed improvements never create data diffs.
- Write JSON with 2-space indent, keys in a fixed order, a trailing newline, and no timestamps that change on every save. Save `updated` only when content changes. Diffs should stay small and readable.
- `schema: 1` in every song file. Migrations live in `model/migrate.ts` and run on read.
- The app talks to storage only through `StorageAdapter` (`listSongs`, `loadSong`, `saveSong`, `deleteSong`, `loadChords`, `saveChords`).

Adapters:
1. Server adapter (`storage/api.ts`), used when `/api/session` answers JSON (Vercel, `vercel dev`). Saves of one song are sent as one PUT about 800 ms after the last change and flushed on leaving the editor or hiding the page. The last list and chords read are cached in localStorage so the app opens offline. Signed out, a read-only wrapper drops writes and the UI hides New song, Edit and Import.
2. LocalStorage adapter, used when there is no API (`npm run dev`).
3. Files: export one song as JSON, export all as a zip of `songs/*.json` plus `chords.json`, and import by multi-select of song files or a zip. Importing merges by `id`. A newer `updated` wins; on a tie, keep the existing one.
4. Stretch: a File System Access API adapter (Chromium) that reads and writes a chosen repo folder directly. Keep the adapter interface so this drops in.

## Data model

```ts
type Instrument = 'guitar' | 'ukulele';
type TimeSig = '4/4' | '3/4' | '2/4' | '6/8';
type Division = 'whole' | 'half' | 'quarter' | 'eighth';

interface Song {
  schema: 1;
  id: string;
  title: string;
  artist: string;
  year: string;            // 4 digits or ''
  time: TimeSig;
  key: string;             // 'C','C#','D','Eb',... see ROOTS
  mode: 'major' | 'minor';
  capo: number;            // 0..12
  transpose: number;       // -11..11 semitones, view setting saved with the song
  instrument: Instrument;  // last viewed instrument
  lyricChords: boolean;    // show chord names above lyrics in the song view
  voicings?: Record<Instrument, Record<string, number[]>>; // per-song shape per chord name as shown, slash chords by full name (F/C); omitted = library primary
  tags: string[];
  favorite: boolean;
  sections: Section[];
  updated: number;         // ms epoch
}
interface Section {
  id: string;
  name: string;
  bars: Bar[];
  repeatOf?: string;       // repeat of another section: plays its bars, pattern and tab; own lyrics if non-empty, else the original's
  lyrics: string;          // ChordPro-style: "[G]word [Em]word"
  pattern: 'arpeggio' | 'strum' | 'boom-chuck' | 'kurt-vile-picker';
  tab: { guitar: Cols | null; ukulele: Cols | null }; // null = auto
}
interface Bar { div: Division; cells: string[]; }  // cells.length >= slotsOf(time); chord names as written (concert key)
type Cols = { cols: string[][] };                  // hand-edited tab, cols[step][stringTopToBottom] = '' | fret | 'x'
```

Chord names are stored as authored. Transpose and capo are applied only when displaying.

## Core rules (port these exactly)

### Chords
- `ROOTS = C C# D Eb E F F# G Ab A Bb B`. Parse accepts sharps and flats, a quality (`''`, `m`, `7`, `dim`, aliases `min - maj M o °`) and an optional `/bass`. Unknown qualities (Am7 and so on) are kept as typed and transpose by root only, so they get a diagram only if the user added one to the chord library under that name.
- Display name = transposed root plus canonical suffix. The diagram key is the same without the bass.
- A slash chord (F/C) without a song choice uses the first library voicing of its plain chord whose lowest note is the bass; else, on guitar, one adapted from those voicings (a bass note added on a lower muted string within reach, or low strings muted down to at least four, in that order, `theory/slash.ts`); else the primary.
- Shapes are fret arrays, lowest string first, `-1` for muted. Guitar is EADGBE and ukulele is GCEA (re-entrant).
- Shown chords use `steps = transpose - capo`. The song header shows the sounding key (key + transpose) and, when capo > 0, the shape key (key + transpose - capo).

### Seeded voicings
`theory/voicings.ts` is the source of the seeded voicings: every root × quality on both instruments, primary first, one chord per line, as written by `renderTable`. A chord missing from it falls back to the rules below. It was generated from those rules plus guitar shapes gathered from chord sites, and it now takes hand edits: chord edits made in the app are folded in with `npm run fold-chords` (see the `fold-chord-edits` skill), after which they are no longer custom and lose their "edited" badge.

The rules, which built the table and cover missing chords (originally 48 chords per instrument: 12 roots × maj, min, 7, dim):
1. Use a curated open shape if one exists (guitar C D E G A, Am Dm Em, C7 D7 E7 G7 A7 B7; ukulele all natural roots in maj, min, 7).
2. Else for guitar maj, min and 7, use a movable barre: E shape (root on low E) or A shape (root on A), whichever root fret is lower, ties to E shape.
3. Else search: all voicings in windows of 4 frets, every sounding note a chord tone, required tones present, guitar bass note = root, ≤ 4 fingers (a barre counts as one), at least 4 strings. Score = opens·0.6 − fingers·0.8 − mutes·0.7 − span²·0.3 − 0.5 if barre − 0.9 per fret above 2 for the lowest fret, minus 0.1 per fret summed on ukulele.
The prototype's `OPEN`, `BARRE_E`, `BARRE_A` and `bestVoicing` hold the exact tables. Add unit tests with known chords, such as guitar D = `x x 0 2 3 2` and ukulele C = `0 0 0 3`. Dim shapes come from the search and have not been checked against a chord book, so verify them.

### Time signatures, bars and divisions
- A bar has one cell per eighth-note slot. `slots`: 4/4 → 8, 3/4 → 6, 2/4 → 4, 6/8 → 6. A beat is 2 slots, or 3 in 6/8.
- Division decides which slots are used. A chord holds until the next chord. `whole` = slot 0 only. `half` = every 4 slots (4/4 only). `quarter` = every beat (a dotted quarter in 6/8). `eighth` = every slot.
- Cells hidden by the current division are kept but ignored, so switching back restores them. Changing time signature pads cells but never truncates them. A division not allowed for the new time falls back to `eighth`.
- A 3/4 bar split into six slots is eighth notes. Do not label it "6th notes". Show the slot count as a hint.
- Editor placement: choosing a chord fills the selected slot and advances by `max(unit, beat)` slots, then to the next bar. After the last slot of the last bar nothing is selected and no bar is added; a chord picked with nothing selected goes in the first empty whole bar, or a new bar at the end. Trailing empty bars are ignored in the song view and in exports.
- Phrases: the editor groups a section's bars in fours (`PHRASE`); a short last group is a phrase too. A new section starts with one phrase of four empty bars. Adding works the same at every level: a quiet "+ Add …" button at the end of the list (sections, phrases, bars), while removing is in the item's own ⋯ menu or, for a bar, its toolbar. Each phrase has a ⋯ menu to duplicate it (inserted after), move it up or down, or delete it (the only phrase is emptied instead). Moving or copying pads a short phrase to four bars.

### Tab generation (per bar, one column per slot)
- Chord at slot i plays from i until the next chord. Position `k = i − chordStart`.
- Arpeggio: sounding strings S low to high, `m = |S|`; sequence `[0, m−3, m−2, m−1, m−2, m−3, m−2, m−1]` indexed by `k mod 8` and clamped. It restarts at each chord.
- Strum: all sounding strings when `k mod step == 0`, where step is 2, or 3 in 6/8.
- Boom chuck: on beat one of the bar (slot 0), the boom: the lowest-sounding string that plays the chord's bass (slash bass, else root), else the lowest-sounding string. On every other beat (slot `mod step == 0`), the chuck: on guitar the sounding strings among G, B and high E (the top three sounding strings if none of those sound), on ukulele every sounding string but the boom string. Off-beat slots are silent. A chord starting mid-bar gets only chucks.
- Kurt Vile Picker (fingerpicking, taken from a hand-edited tab): by bar slot, repeating every 8, `[bass, -, f0, -, bass, f2, f0, f1]`, where bass is the boom-chuck bass string and f0, f1, f2 are the low, middle and high of the top three sounding strings other than the bass string (G, B and high E on guitar; with fewer, the roles share them). The slot a chord starts on always plays its bass.
- Cell text is `-` plus the fret, padded to width 3. Chord names are printed above, aligned to the fret column of the slot they start on, truncated before the next name.
- Hand-edited tab is stored per section and instrument, is grouped into bars of `slots` columns for display, and ignores transpose and capo.

### Row wrapping (`layoutRows(widths, W, gap, maxPer = 4)`)
Greedy-pack bars into rows to get the row count R. Then try balanced rows of `ceil(n/R)` bars each. Use them if every row fits within W, otherwise keep the greedy rows. Examples: 5 bars → 3+2, 6 → 3+3, 8 → 4+4. Bar widths: the editor uses 92px for whole bars and `max(92, visibleCells·36+16)` otherwise; tab uses `(3+3·slots)·charWidth`. Recompute when the container width changes by more than ~30px.

### Song view (order matters)
Header → **Chords** (diagrams for every chord used, including those only in lyrics) → **Tablature** (each section with its bar progression) → **Lyrics** (each section). A section with no chords is omitted from tablature and one with no lyrics from lyrics. Controls: instrument toggle, transpose ±, capo ±, "Chords in lyrics" toggle (hides the `[chord]` markers), print, printable HTML, ChordPro export.

### Editor
A header with the title as a large inline field, the artist and year as inline fields on the line under it ("Ween · 1971"), then one row of compact labelled fields for key and mode, time signature and instrument, a Tablature switch and tags. Delete song (with a confirm) is in the top "⋯" menu. Sections fold to one row each (name, bar and line counts, chord summary); one is open at a time, and the open one shows its name field in that row. Each section's "⋯" menu holds **Copy** (deep copy added as the last section and opened, name counts up: "Verse 1" → "Verse 2", "Verse" → "Verse 2", skipping taken names), Repeat (also added last; a repeat plays its original's bars, pattern and tab and follows changes to them, and sings the original's lyrics unless it has lyrics of its own, as a second verse does), move up and down, and delete. An open section has a bar grid grouped into phrases and, once a bar is selected, a toolbar (division buttons, Clear, Duplicate, Delete bar, Done), then "+ Add phrase" and "+ Add bar"; a lyrics textarea; and the auto tab pattern select and "Hand-edit tab". An open repeat shows its progression read-only, its "Modified lyrics" box with "Standard lyrics" to go back (or the original's lyrics and a "Modify lyrics" button, which starts the box from a copy of the original's lyrics), Edit original and Unlink. One chord dock (`ChordDock`) is pinned to the bottom of the screen while a non-repeat section is open, or a repeat's own lyrics have focus: a palette of diatonic chords for the song key (with Roman numerals and V7), and under "+ other" a root and quality picker and a free-text chord field. It places the chord in the selected bar slot, or, when the lyrics have focus, inserts `[Chord]` at the cursor and also offers the chords used in that section.

### Library and Chords screens
Song list with search (title, artist, year, tags, lyrics), tag filters, favorites and a sample song. The Chords screen has an instrument toggle, quality filter, edit-a-shape (accepts `x,3,2,0,1,0` or `x32010`), add a custom chord and "Fill missing chords". Each chord can go back to its seeded voicings from its voicings panel.

## Migrations from the prototype data
- A section with `progression: string[]` becomes `bars` with one `whole` bar per chord.
- A bar with `split: true` becomes `div: 'eighth'`, otherwise `div: 'whole'`.
- Default missing `year` to `''`, `time` to `'4/4'` and `lyricChords` to `true`.

## Suggested build order
1. `theory/` and `model/` with unit tests (parse and transpose, seeder fixtures, slot and division rules, tab generation, `layoutRows`, migrations).
2. Storage adapter, per-song JSON read and write, deterministic serialization, export and import.
3. Library, SongView, ChordDiagram, TabBlock, Lyrics.
4. SongEditor with the BarGrid and the chord palette.
5. Chords screen, print stylesheet, ChordPro export.
6. Polish: keyboard access, dark mode, mobile layout checks at 400px and 1000px.

## Backlog (not in the MVP)
Drag chords onto lyric syllables; more strum and picking patterns; ChordPro import; chord-only copy of a section; metronome or playback; setlists; File System Access folder sync; chord shapes beyond maj, min, 7 and dim; a check of the dim voicings against a chord book.

## Acceptance checklist
- Open an old prototype export and see every song unchanged after migration.
- Create a 3/4 song, set a bar to 1/8, and see six slots labelled `1 & 2 & 3 &`.
- Change a 4/4 half-note bar to 1/4 and back, and see the hidden chords return.
- Transpose +2 with capo 2 and see unchanged shapes but a different sounding key.
- Duplicate "Verse 1" and edit the copy without changing the original.
- Edit one song on one device and see the change on another after a reload.
- No horizontal page scroll at 400px width.

## Conventions
Commit one logical change at a time. Run `npm test` and `npm run build` before committing. Do not store secrets or personal data in `data/`.

### Test data for local work
`npm run dev:fixtures` starts the dev server and opens `/?fixtures`, which replaces the local (localStorage) songbook with the ten songs in `src/dev/fixtures.ts`: original songs tagged Cajun, Bluegrass, Rock and Country, plus one untagged. Ids and timestamps are fixed, so every load is the same. Other local settings are kept. It works only on `npm run dev`, never in a production build, and does not touch the Neon database.

Keep the fixtures in step with the data model. When a change adds or changes a song field, a section field or an option (a time signature, division, pattern and so on), update `fixtures.ts` in the same commit so at least one fixture uses the new value, and add a check to the "cover the options of the data model" test in `fixtures.test.ts`. A new required field fails the build until the fixtures have it, and the save-and-load test fails when a migration or serializer change would alter a fixture.
