import { QUALITIES, ROOTS } from './chords.ts'
import type { Voicings } from './seeder.ts'
import { INSTRUMENTS, formatFrets, parseFrets, stringCount, type Instrument, type Shape } from './tuning.ts'

/**
 * The seeded voicing table in `voicings.ts`: per instrument, every chord's voicings, primary first,
 * written as fret strings like `x 3 2 0 1 0`. These functions read it, fold chord edits into it and
 * write the module back out; `scripts/fold-chords.ts` uses them.
 */
export type VoicingTable = Record<Instrument, Record<string, readonly string[]>>

/** Every seeded key in table order: by root, then quality as listed in QUALITIES. */
export const TABLE_KEYS: readonly string[] = ROOTS.flatMap((r) => QUALITIES.map((q) => r + q.suffix))
const IN_TABLE = new Set(TABLE_KEYS)

/** A chord's shapes from the table; entries that do not parse are skipped. */
export function tableShapes(table: VoicingTable, inst: Instrument, key: string): Shape[] {
  const n = stringCount(inst)
  return (table[inst][key] ?? []).map((t) => parseFrets(t, n)).filter((f): f is Shape => f !== null)
}

/** A table built from voicing lists, in table order, with only seeded keys. */
export function toTable(v: Voicings): VoicingTable {
  const out: VoicingTable = { guitar: {}, ukulele: {} }
  for (const inst of INSTRUMENTS)
    for (const key of TABLE_KEYS) {
      const list = v[inst][key]
      if (list?.length) out[inst][key] = list.map(formatFrets)
    }
  return out
}

export interface FoldChange {
  inst: Instrument
  key: string
  before: readonly string[]
  after: readonly string[]
}
export interface FoldSkip {
  inst: Instrument
  key: string
  reason: string
}
export interface FoldResult {
  table: VoicingTable
  changed: FoldChange[]
  skipped: FoldSkip[]
}

/**
 * Put custom voicing lists into the table in place of the seeded ones. Only seeded keys can be
 * folded; chords the user added stay custom. With `only`, just those keys (any instrument) are folded.
 */
export function foldEdits(table: VoicingTable, custom: Voicings, only?: readonly string[]): FoldResult {
  const next: VoicingTable = { guitar: { ...table.guitar }, ukulele: { ...table.ukulele } }
  const changed: FoldChange[] = []
  const skipped: FoldSkip[] = []
  for (const inst of INSTRUMENTS)
    for (const [key, list] of Object.entries(custom[inst])) {
      if (only && !only.includes(key)) {
        skipped.push({ inst, key, reason: 'not picked' })
        continue
      }
      if (!IN_TABLE.has(key)) {
        skipped.push({ inst, key, reason: 'added by the user, not a seeded chord' })
        continue
      }
      const after = list.map(formatFrets)
      const before = table[inst][key] ?? []
      if (before.length === after.length && before.every((t, i) => t === after[i])) continue
      next[inst][key] = after
      changed.push({ inst, key, before, after })
    }
  return { table: next, changed, skipped }
}

const HEADER = `/**
 * The seeded voicings: every chord on both instruments, primary first, lowest string first,
 * \`x\` for muted. Built from the curated open shapes, movable barres, a voicing search and guitar
 * shapes gathered from chord sites, then edited by hand and by folding in chord edits from the app
 * (\`npm run fold-chords\`). A chord missing here falls back to the search in seeder.ts.
 * Keep one chord per line, in root then quality order.
 */
`

/** The source of `voicings.ts` for a table: one chord per line, in table order. */
export function renderTable(table: VoicingTable): string {
  const lines = [HEADER.trimEnd(), "import type { VoicingTable } from './voicingTable.ts'", '', 'export const VOICINGS: VoicingTable = {']
  for (const inst of INSTRUMENTS) {
    lines.push(`  ${inst}: {`)
    for (const key of TABLE_KEYS) {
      const list = table[inst][key]
      if (!list?.length) continue
      const name = /^[A-Za-z_]\w*$/.test(key) ? key : `'${key}'`
      lines.push(`    ${name}: [${list.map((t) => `'${t}'`).join(', ')}],`)
    }
    lines.push('  },')
  }
  lines.push('}', '')
  return lines.join('\n')
}
