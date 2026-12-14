import { describe, expect, it } from 'vitest'
import { SUPABASE_ANON_KEY, SUPABASE_URL, VAPID_PUBLIC_KEY } from './config'

// SkiHero talks to its own Supabase project, never HouseHero's, and ships with
// its settings filled in so a build never falls back to the setup screen.

describe('src/config.ts', () => {
  it('points at the SkiHero project', () => {
    expect(SUPABASE_URL).toBe('https://qskcwqknqwswqfnbmbxf.supabase.co')
    expect(SUPABASE_URL).not.toContain('axamojjnbhygnclqihhe')
  })

  it('holds only a publishable key, never a secret or service-role one', () => {
    expect(SUPABASE_ANON_KEY).toMatch(/^sb_publishable_/)
    expect(SUPABASE_ANON_KEY).not.toMatch(/secret|service_role/)
  })

  it('has the public notification key in the shape browsers accept', () => {
    const padded = VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(0x04)
  })

  it('has no placeholder left', () => {
    for (const value of [SUPABASE_URL, SUPABASE_ANON_KEY, VAPID_PUBLIC_KEY]) expect(value).not.toMatch(/^PASTE_/)
  })
})
