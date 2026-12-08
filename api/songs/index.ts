import { db, handle, json } from '../_lib.js'

/** GET: every song document. The app migrates and sorts them. */
export function GET() {
  return handle(async () => {
    const sql = await db()
    const rows = (await sql`select doc from songs`) as { doc: unknown }[]
    return json(rows.map((r) => r.doc))
  })
}
