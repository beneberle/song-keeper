import { db, handle, HttpError, isObject, json, readJson, requireEditor, songId } from '../_lib.js'

/** One song: GET reads it, PUT stores the app's JSON for it, DELETE removes it. */
export function GET(req: Request) {
  return handle(async () => {
    const sql = await db()
    const rows = (await sql`select doc from songs where id = ${songId(req)}`) as { doc: unknown }[]
    if (!rows.length) throw new HttpError(404, 'There is no such song.')
    return json(rows[0].doc)
  })
}

export function PUT(req: Request) {
  return handle(async () => {
    requireEditor(req)
    const id = songId(req)
    const doc = await readJson(req)
    if (!isObject(doc) || doc.id !== id || typeof doc.title !== 'string' || !Array.isArray(doc.sections))
      throw new HttpError(400, 'That is not a song.')
    const updated = typeof doc.updated === 'number' && Number.isFinite(doc.updated) ? Math.round(doc.updated) : 0
    const sql = await db()
    await sql`insert into songs (id, doc, updated) values (${id}, ${JSON.stringify(doc)}::jsonb, ${updated})
      on conflict (id) do update set doc = excluded.doc, updated = excluded.updated`
    return json({ ok: true })
  })
}

export function DELETE(req: Request) {
  return handle(async () => {
    requireEditor(req)
    const sql = await db()
    await sql`delete from songs where id = ${songId(req)}`
    return json({ ok: true })
  })
}
