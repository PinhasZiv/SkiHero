// The pass a reminder carries so its "snooze" button works without the app.
//
// A notification's buttons are handled by the service worker, which has no
// sign-in of its own (the session lives in the page's storage). So each
// reminder carries a short token that says "this person may move today's
// reminder" and nothing more: it names one person and one day, and is signed
// with a key only the server has. The snooze-reminder function checks the
// signature and the day before it changes anything.

import { base64UrlEncode } from './webpush.ts'

const encoder = new TextEncoder()

/** The signing key is derived from the server's cron secret, never sent anywhere. */
async function keyFor(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(`snooze:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
}

async function signature(secret: string, message: string): Promise<string> {
  const mac = await crypto.subtle.sign('HMAC', await keyFor(secret), encoder.encode(message))
  return base64UrlEncode(new Uint8Array(mac))
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** `<user id>.<YYYY-MM-DD>.<signature>` */
export async function signSnoozeToken(secret: string, userId: string, localDate: string): Promise<string> {
  const message = `${userId}.${localDate}`
  return `${message}.${await signature(secret, message)}`
}

/** Same length, every character compared, so the time taken says nothing. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** The person and day a token is for, or null for anything not signed by us. */
export async function readSnoozeToken(
  secret: string,
  token: unknown,
): Promise<{ userId: string; localDate: string } | null> {
  if (typeof token !== 'string' || token.length > 200) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, localDate, given] = parts
  if (!UUID.test(userId) || !DATE.test(localDate)) return null
  const expected = await signature(secret, `${userId}.${localDate}`)
  return sameText(given, expected) ? { userId, localDate } : null
}
