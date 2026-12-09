/**
 * Fold chord edits made in the app into the seeded voicing table (src/theory/voicings.ts), so they
 * become the built-in voicings and lose their "edited" badge once deployed.
 *
 * Reads the custom chords from production (GET /api/chords, public) or from a chords.json export,
 * replaces each edited seeded chord's list in the table, and rewrites voicings.ts. Chords the user
 * added (not seeded) and barre choices are reported and left alone.
 *
 * Run:
 *   npm run fold-chords                          # every edit from production, writes voicings.ts
 *   npm run fold-chords -- --dry-run             # show what would change, write nothing
 *   npm run fold-chords -- --only Dm7,Cmaj7      # just these chords
 *   npm run fold-chords -- --file chords.json    # from an export instead of production
 *   npm run fold-chords -- --url http://localhost:3000/api/chords
 */
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { parseChords } from '../src/storage/serialize.ts'
import { VOICINGS } from '../src/theory/voicings.ts'
import { foldEdits, renderTable } from '../src/theory/voicingTable.ts'

const PRODUCTION = 'https://song-keeper.vercel.app/api/chords'
const TARGET = new URL('../src/theory/voicings.ts', import.meta.url)

const { values } = parseArgs({
  options: {
    file: { type: 'string' },
    url: { type: 'string' },
    only: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
})

async function readSource(): Promise<{ doc: unknown; from: string }> {
  if (values.file) return { doc: JSON.parse(await readFile(values.file, 'utf8')), from: values.file }
  const url = values.url ?? PRODUCTION
  const res = await fetch(url)
  if (!res.ok) throw new Error(`GET ${url} answered ${res.status}`)
  return { doc: await res.json(), from: url }
}

const { doc, from } = await readSource()
// parseChords keeps only lists that differ from the current seeds, so chords already folded drop out.
const custom = parseChords(doc)
const only = values.only?.split(',').map((k) => k.trim()).filter(Boolean)
const result = foldEdits(VOICINGS, custom.voicings, only)

console.log(`Chord edits from ${from}`)
if (!result.changed.length) console.log('Nothing to fold: every seeded chord already matches.')
for (const c of result.changed) {
  console.log(`\n${c.inst} ${c.key}`)
  console.log(`  before: ${c.before.join(' | ') || '(none)'}`)
  console.log(`  after:  ${c.after.join(' | ')}`)
}
for (const s of result.skipped) console.log(`\nskipped ${s.inst} ${s.key}: ${s.reason}`)
const barres = Object.keys(custom.barres)
if (barres.length) console.log(`\nBarre choices are not folded (${barres.length}): ${barres.join('; ')}`)

if (values['dry-run']) console.log('\nDry run: voicings.ts not written.')
else if (result.changed.length) {
  await writeFile(TARGET, renderTable(result.table))
  console.log(`\nWrote ${result.changed.length} chord${result.changed.length === 1 ? '' : 's'} to src/theory/voicings.ts. Run npm test.`)
}
