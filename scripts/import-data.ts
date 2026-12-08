/**
 * Copy data/songs/*.json and data/chords.json into the Neon database once.
 * A song already in the database is replaced only if the file's `updated` is newer.
 * Run: vercel env pull .env.local && node --env-file=.env.local scripts/import-data.ts
 */
import { readdir, readFile } from 'node:fs/promises'
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set. Run vercel env pull .env.local first.')
const sql = neon(url)

await sql`create table if not exists songs (id text primary key, doc jsonb not null, updated bigint not null default 0)`
await sql`create table if not exists chords (id int primary key, doc jsonb not null)`

const dir = new URL('../data/songs/', import.meta.url)
for (const name of (await readdir(dir)).filter((n) => n.endsWith('.json')).sort()) {
  const doc = JSON.parse(await readFile(new URL(name, dir), 'utf8'))
  if (typeof doc?.id !== 'string') {
    console.log(`skip ${name}: no id`)
    continue
  }
  const updated = Number(doc.updated) || 0
  const rows = await sql`insert into songs (id, doc, updated) values (${doc.id}, ${JSON.stringify(doc)}::jsonb, ${updated})
    on conflict (id) do update set doc = excluded.doc, updated = excluded.updated where songs.updated < excluded.updated
    returning id`
  console.log(`${rows.length ? 'saved' : 'kept newer copy of'} ${name}`)
}

try {
  const chords = JSON.parse(await readFile(new URL('../data/chords.json', import.meta.url), 'utf8'))
  await sql`insert into chords (id, doc) values (1, ${JSON.stringify(chords)}::jsonb) on conflict (id) do nothing`
  console.log('saved chords.json (if the database had none)')
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  console.log('no data/chords.json')
}
