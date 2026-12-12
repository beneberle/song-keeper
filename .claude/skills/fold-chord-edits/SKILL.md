---
name: fold-chord-edits
description: Fold chord voicing edits made in the Pocket Songbook app (production or a chords.json export) into the seeded voicing table, so they become the built-in defaults and lose their "edited" badge. Use when the owner asks to fold, promote, bake in or make default the chord edits from production, or asks why a chord still shows "edited".
---

# Fold chord edits into the seeder

Chord edits made in the app are stored in the database (`chords` table, served at `GET /api/chords`) as
custom voicing lists. A chord shows the "edited" badge while its stored list differs from the seeded
list. The seeded lists live in one table, `src/theory/voicings.ts`. Folding copies the stored list into
that table; once deployed, the stored copy equals the seed, the app treats it as not custom, and the
badge goes away. The stale database copy is dropped the next time anyone saves a chord change, so
nothing needs to be written to the database.

## Steps

1. Preview what production holds. Show the owner the output.

   ```bash
   npm run fold-chords -- --dry-run
   ```

   For an export instead of production, add `--file path/to/chords.json`.

2. Ask the owner which chords to fold, unless they already said ("all of them", "just Dm7"). Note for
   them anything the script skipped: chords they added themselves (not seeded, such as `Cmaj7#11`)
   stay custom, and barre choices are not folded.

3. Fold. With no `--only`, every listed chord is folded.

   ```bash
   npm run fold-chords -- --only Dm7,Cmaj7
   ```

4. Check the shapes. `npm test` fails if any seeded voicing sounds a note outside the chord or misses
   the root. If a test fails, show the owner the shape and ask; do not edit their shape to make it
   pass. Also name the notes of each new primary for the owner. Compute them, never work them out by
   head (an open D string read as E once turned a correct Em7 into a "missing 7th"):

   ```bash
   node --experimental-strip-types --input-type=module -e "
   const {TUNING}=await import('$PWD/src/theory/tuning.ts');const {ROOTS}=await import('$PWD/src/theory/chords.ts');
   for (const s of ['0 2 0 0 0 0']) console.log(s, s.split(' ').map((f,i)=>f==='x'?'-':ROOTS[(TUNING.guitar[i]+Number(f))%12]).join(' '))"
   ```

5. Run `npm test` and `npm run build`, review `git diff src/theory/voicings.ts` (one line per chord
   changed), and commit with a message naming the chords, for example
   "Fold the Dm7 and Cmaj7 voicing edits from the app into the seeded voicings".

6. Tell the owner the badges go away after the commit is deployed (pushing `main` deploys
   production), and ask before pushing.

## Notes

- Core chords (major, minor, 7, dim) are listed in the table like every other chord; folding a new
  primary for G or F works the same way. The test "keeps the prototype library exactly for the core
  qualities" in `src/theory/seeder.test.ts` pins the original core primaries: if the owner folds a new
  core primary, update that test's expectation for the chord, and say so in the commit.
- Do not hand-format `voicings.ts`: a test checks it is exactly what `renderTable` writes.
- A chord missing from the table falls back to the voicing search in `seeder.ts`.
