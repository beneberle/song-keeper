import { db, handle, HttpError, isObject, json, readJson, requireEditor } from './_lib.js'

/** The custom chords document: GET reads it (null if none yet), PUT replaces it. */
export function GET() {
  return handle(async () => {
    const sql = await db()
    const rows = (await sql`select doc from chords where id = 1`) as { doc: unknown }[]
    return json(rows.length ? rows[0].doc : null)
  })
}

export function PUT(req: Request) {
  return handle(async () => {
    requireEditor(req)
    const doc = await readJson(req)
    if (!isObject(doc)) throw new HttpError(400, 'That is not a chords document.')
    const sql = await db()
    await sql`insert into chords (id, doc) values (1, ${JSON.stringify(doc)}::jsonb)
      on conflict (id) do update set doc = excluded.doc`
    return json({ ok: true })
  })
}
