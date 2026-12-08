import { handle, isEditor, isObject, json, readJson, signIn, signOutCookie, HttpError } from './_lib.js'

/** GET: whether this browser may edit. POST {passphrase}: sign in. DELETE: sign out. */
export function GET(req: Request) {
  return handle(async () => json({ editor: isEditor(req), configured: Boolean(process.env.APP_PASSPHRASE) }))
}

export function POST(req: Request) {
  return handle(async () => {
    const body = await readJson(req)
    if (!isObject(body) || typeof body.passphrase !== 'string') throw new HttpError(400, 'Send a passphrase.')
    // A short pause makes guessing slow.
    await new Promise((r) => setTimeout(r, 400))
    return json({ editor: true }, 200, { 'set-cookie': signIn(body.passphrase) })
  })
}

export function DELETE() {
  return handle(async () => json({ editor: false }, 200, { 'set-cookie': signOutCookie }))
}
