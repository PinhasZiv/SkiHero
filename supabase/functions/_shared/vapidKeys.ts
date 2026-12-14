// A fresh VAPID key pair, in the shapes webpush.ts expects: the public key as
// the 65-byte uncompressed P-256 point, the private key as the 32-byte
// scalar, both base64url.

import { base64UrlEncode } from './webpush.ts'

export interface GeneratedVapidKeys {
  publicKey: string
  privateKey: string
}

export async function generateVapidKeys(): Promise<GeneratedVapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  if (!jwk.d) throw new Error('no private scalar in the generated key')
  return { publicKey: base64UrlEncode(raw), privateKey: jwk.d }
}
