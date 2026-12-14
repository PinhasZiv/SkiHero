import { describe, expect, it } from 'vitest'
import { generateVapidKeys } from './vapidKeys'
import { base64UrlDecode, base64UrlEncode } from './webpush'

// setup-keys writes this pair straight to app_config, and webpush.ts signs
// every notification with it. A pair in the wrong shape would not fail at
// setup - every push would just be rejected - so the shapes and the round
// trip are checked here.

describe('generateVapidKeys', () => {
  it('gives the public key as a 65-byte uncompressed P-256 point', async () => {
    const { publicKey } = await generateVapidKeys()
    const bytes = base64UrlDecode(publicKey)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(0x04)
    expect(publicKey).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('gives the private key as a 32-byte scalar', async () => {
    const { privateKey } = await generateVapidKeys()
    expect(base64UrlDecode(privateKey).length).toBe(32)
    expect(privateKey).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('makes a pair that signs and verifies the way webpush.ts imports it', async () => {
    const keys = await generateVapidKeys()
    const point = base64UrlDecode(keys.publicKey)
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: base64UrlEncode(point.slice(1, 33)),
      y: base64UrlEncode(point.slice(33, 65)),
      d: keys.privateKey,
      ext: true,
    }
    const signing = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    const verifying = await crypto.subtle.importKey('raw', point, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const data = new TextEncoder().encode('skihero')
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signing, data)
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifying, signature, data)).toBe(true)
  })

  it('never makes the same pair twice', async () => {
    const [a, b] = await Promise.all([generateVapidKeys(), generateVapidKeys()])
    expect(a.privateKey).not.toBe(b.privateKey)
  })
})
