# Pocket Songbook

A personal songbook for learning and playing songs on guitar and ukulele. Each song holds lyrics and a chord progression laid out in bars. From that, the app draws chord diagrams, generates tablature (arpeggio or strum) and shows lyrics with chords above the words. Transpose and capo are applied only when displaying, so stored songs keep their original chords.

The app runs on Vercel at https://song-keeper.vercel.app. Songs live in a Neon Postgres database behind a few Vercel Functions (`api/`), so every device sees the same songs. Anyone with the link can read them; editing needs a passphrase. The JSON files under `data/` are the starting point the database was filled from, and Export all still writes songs in that format as a backup.

## Status

Pre-MVP. The Vite + React + TypeScript project is scaffolded with Vitest, and the app itself is not built yet. This repo currently holds:

| Path | What it is |
| --- | --- |
| `CLAUDE.md` | The MVP spec: stack, data model, rules to port and the acceptance checklist |
| `reference/prototype.html` | A working single-file prototype. It defines how the app should behave; open it in a browser |
| `reference/prototype-export.json` | An export from the prototype (one sample song plus the full seeded chord library). Use it as a fixture for migration and seeder tests |

## Planned stack and layout

Vite + React + TypeScript, Vitest for unit tests.

```
src/
  theory/   chords, voicing seeder, tunings          (no React)
  model/    types, migrations, bars, tab, layout     (no React)
  storage/  StorageAdapter, server API adapter, localStorage, file export/import (no React)
  ui/       Library, SongView, SongEditor, BarGrid, ChordLibrary, ...
api/        Vercel Functions: songs, chords, session (sign-in)
scripts/    import-data.ts, a one-off copy of data/ into the database
data/
  songs/<slug>.json   one file per song, schema: 1
  chords.json         custom and changed chord voicings only
reference/
```

## Next steps

1. ~~**Scaffold** the Vite + React + TS project with Vitest.~~ Done.
2. ~~**Theory and model**~~ Done: chord parsing and transposing, the voicing seeder (it matches the prototype's library exactly), keys and the diatonic palette, bar and division rules, chord placement, migrations, tab generation, lyric parsing and `layoutRows`, all with unit tests. Still to do: check the seeded dim shapes against a chord book (in the Backlog).
3. ~~**Storage**~~ Done: the `StorageAdapter` interface, a localStorage adapter, song and chord files written the same way every time (`updated` changes only when content does), and export/import (one song, a zip of all songs, prototype exports, merge by `id`). The File System Access adapter is still a stretch goal.
4. ~~**Views**~~ Done: Library (search, tag and favorite filters, sample song on first run, export all as a zip, import files), SongView (Chords, then Tablature, then Lyrics, with instrument, transpose, capo and chords-in-lyrics controls, print and a song file download), ChordDiagram, TabBlock and Lyrics. The ChordPro export and the printable HTML page are part of step 6.
5. ~~**Editor**~~ Done: SongEditor (title, artist, year, time signature, key and mode, tags; New song, Edit and Delete), sections (rename, move, copy as "Verse 2", delete), the BarGrid with its toolbar (divisions, Clear, Duplicate bar, Delete bar, + Bar), the diatonic palette, the root and quality picker, free-text chords, lyric chord chips, the auto tab pattern and hand-edited tab.
6. ~~**Chords screen**, print stylesheet and ChordPro export~~ Done: instrument toggle, quality filter, editing shapes (`x,3,2,0,1,0` or `x32010`), adding and removing your own chords, "Fill missing chords" (chords your songs use that have no shape), reset to seeded shapes, a print stylesheet, a printable HTML page and ChordPro export.
7. ~~**Chord library expansion**~~ Done: 22 chord qualities (adding aug, sus2, sus4, 6, m6, maj7, m7, m7b5, dim7, add9, madd9, 69, m69, 9, maj9, m9, 11 and 13 to the original four). Every chord has a primary voicing, used in songs, plus alternates. Guitar alternates are 1,031 voicings gathered from online sources, covering all 264 chords (fret numbers only, in `src/theory/scraped.ts`). Ukulele alternates come from the voicing search. The core primaries are unchanged. `chords.json` is now schema 2 (a list of voicings per chord), and older single-shape files still load. The Chords screen has a voicings panel to make a voicing primary, edit, remove or add one. Diagrams draw barres: an automatic one when more than four strings are fretted, and any barre you turn on per voicing (saved by fret pattern in `chords.json`).
8. ~~**Polish**~~ Done: a theme button in the top bar (Auto follows the system, or force Light or Dark; saved on this device only, never in `data/`). For the keyboard: a skip link; focus moves to the new page after navigation, and each page sets its own title. The bar grid is one Tab stop: arrow keys, Home and End move between slots and bars, and Delete or Backspace clears a slot. Escape cancels a voicing edit or closes the voicings panel. Every page was checked for horizontal scroll at 400px and 1000px.

9. ~~**Sync across devices**~~ Done: songs and chords are stored in a Neon Postgres database through Vercel Functions. Open the site on any device to read them; sign in with the passphrase (Sign in in the top bar) on each device you edit from. Edits are saved about a second after you stop typing, and when you leave the editor or the page.

When the MVP is done, it should pass the acceptance checklist in `CLAUDE.md`. Ideas left out of the MVP are listed in its Backlog.

## Development

Requires Node 20.19+ or 22.12+, as Vite 8 does (developed on Node 24).

```bash
npm install
npm run dev         # start the dev server
npm test            # run unit tests once (Vitest)
npm run test:watch  # run tests in watch mode
npm run lint        # oxlint
npm run build       # type-check and build to dist/
```

Unit tests sit next to the code as `src/**/*.test.ts`. Run `npm test` and `npm run build` before committing.

`npm run dev` has no API, so the app falls back to keeping songs in this browser's localStorage. To work against the database locally, run `vercel dev` (after `vercel link` and `vercel env pull .env.local`), which serves the app and `api/` together.

### Deploys and the database

The Vercel project `song-keeper` is connected to this repo: every push to `main` deploys production at https://song-keeper.vercel.app, and every other branch or pull request gets a preview URL. Vercel builds with `npm run build` and serves `dist/` plus the functions in `api/`. Routes are hash routes, so reloading any page works without rewrites. The build holds no songs and no secrets.

Environment variables on the Vercel project:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Set by the Neon integration (`song-keeper-db`). The tables `songs` and `chords` are created on first use |
| `APP_PASSPHRASE` | The passphrase for editing. Changing it signs every device out |

To copy the songs in `data/` into the database (a song already there is replaced only by a newer file):

```bash
vercel env pull .env.local
node --env-file=.env.local scripts/import-data.ts
```
