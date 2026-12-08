# Pocket Songbook

A personal songbook for learning and playing songs on guitar and ukulele. Each song holds lyrics and a chord progression laid out in bars. From that, the app draws chord diagrams, generates tablature (arpeggio or strum) and shows lyrics with chords above the words. Transpose and capo are applied only when displaying, so stored songs keep their original chords.

There is no backend. Songs are stored as one JSON file per song under `data/`, and Git is the source of truth, so edits show up as small, readable diffs.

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
  storage/  StorageAdapter, localStorage, file export/import, GitHub sync (no React)
  ui/       Library, SongView, SongEditor, BarGrid, ChordLibrary, ...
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

9. **Sync across devices** through this GitHub repo. On the Sync screen, enter the repo, branch and a fine-grained token with Contents read and write on this repo only. The app then commits song and chord changes to `data/` itself and pulls other devices' commits when it opens or comes back into view. Run `git pull` in your checkout to get the app's commits. To use it on a phone, the app has to be hosted somewhere (it is a static site, and the songs come from GitHub with your token, not from the host).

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

### Deploys

Every push to `main` deploys the app to GitHub Pages at https://beneberle.github.io/song-keeper/ through `.github/workflows/pages.yml`, which runs the tests, builds with `BASE_PATH=/song-keeper/` (read as Vite's `base` in `vite.config.ts`) and publishes `dist/`. You can also run it by hand from the Actions tab. The build is static: it holds only the code and the built-in sample song, never files from `data/` or a token. Songs reach each device through the Sync screen (`#/sync`). Routes are hash routes, so reloading any page works without server rewrites.
