import { createHmac, timingSafeEqual } from 'node:crypto'
import { neon } from '@neondatabase/serverless'

/**
 * Shared helpers for the API functions (files starting with `_` are not routes).
 * Songs live in Neon Postgres: one row per song holding its JSON, plus one row of custom chords.
 * Anyone can read; writing needs the editor cookie, which signing in with APP_PASSPHRASE sets.
 */

const url = process.env.DATABASE_URL
const sql = url ? neon(url) : null

let ready: Promise<unknown> | null = null

/** The database, with its tables created on first use. */
export async function db() {
  if (!sql) throw new HttpError(503, 'The database is not configured (DATABASE_URL is missing).')
  ready ??= sql
    .transaction([
      sql`create table if not exists songs (id text primary key, doc jsonb not null, updated bigint not null default 0)`,
      sql`create table if not exists chords (id int primary key, doc jsonb not null)`,
    ])
    .catch((e) => {
      ready = null
      throw e
    })
  await ready
  return sql
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  })

/** Run a handler, turning thrown errors into JSON error responses. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong on the server.' }, 500)
  }
}

// --- Sign-in -------------------------------------------------------------

export const COOKIE = 'songbook_editor'
const ONE_YEAR = 60 * 60 * 24 * 365

const passphrase = () => process.env.APP_PASSPHRASE ?? ''

/** The cookie value: an HMAC keyed by the passphrase, so changing the passphrase signs every device out. */
const editorToken = (key: string) => createHmac('sha256', key).update('pocket-songbook editor v1').digest('base64url')

const sameText = (a: string, b: string) => {
  const x = createHmac('sha256', 'compare').update(a).digest()
  const y = createHmac('sha256', 'compare').update(b).digest()
  return timingSafeEqual(x, y)
}

const cookieValue = (req: Request, name: string) => {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return ''
}

export function isEditor(req: Request): boolean {
  const key = passphrase()
  if (!key) return false
  const got = cookieValue(req, COOKIE)
  return got !== '' && sameText(got, editorToken(key))
}

/** Writes need the editor cookie and a JSON body (which a cross-site form cannot send). */
export function requireEditor(req: Request): void {
  if (!isEditor(req)) throw new HttpError(401, 'Sign in to save changes.')
  if (!(req.headers.get('content-type') ?? '').startsWith('application/json') && req.method !== 'DELETE')
    throw new HttpError(415, 'Send JSON.')
}

/** Check a passphrase and return the Set-Cookie header that signs this browser in. */
export function signIn(given: string): string {
  const key = passphrase()
  if (!key) throw new HttpError(503, 'No passphrase is set on the server (APP_PASSPHRASE).')
  if (!sameText(given, key)) throw new HttpError(401, 'That passphrase is not right.')
  return `${COOKIE}=${editorToken(key)}; Path=/api; Max-Age=${ONE_YEAR}; HttpOnly; Secure; SameSite=Strict`
}

export const signOutCookie = `${COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Strict`

// --- Bodies --------------------------------------------------------------

const MAX_BODY = 1_000_000

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text()
  if (text.length > MAX_BODY) throw new HttpError(413, 'That is too large to save.')
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'The body is not valid JSON.')
  }
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Song ids come from the app (`uid()`) or from imported files: short, no slashes. */
export function songId(req: Request): string {
  const id = decodeURIComponent(new URL(req.url).pathname.split('/').pop() ?? '')
  if (!/^[\w-]{1,100}$/.test(id)) throw new HttpError(400, 'That is not a song id.')
  return id
}
