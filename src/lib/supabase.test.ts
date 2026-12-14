import { describe, expect, it } from 'vitest'
import * as config from '../config'
import { filledIn, normalizeSupabaseUrl } from './supabase'

// This exists because of a real setup mistake: Supabase's dashboard shows
// "Project URL" directly above "REST API URL" (which already ends in
// /rest/v1), and pasting the wrong one breaks every request in a way that
// gives no hint the URL itself is the problem - supabase-js just appends its
// own path onto whatever it is given.

describe('normalizeSupabaseUrl', () => {
  it('leaves a correct project URL untouched', () => {
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co')).toBe('https://abcdefgh.supabase.co')
  })

  it('strips a pasted REST API URL down to the project URL', () => {
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/rest/v1/')).toBe('https://abcdefgh.supabase.co')
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/rest/v1')).toBe('https://abcdefgh.supabase.co')
  })

  it('strips the other Supabase API paths the same way', () => {
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/auth/v1/')).toBe('https://abcdefgh.supabase.co')
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/realtime/v1')).toBe('https://abcdefgh.supabase.co')
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/storage/v1/')).toBe('https://abcdefgh.supabase.co')
  })

  it('drops a bare trailing slash even without an API path', () => {
    expect(normalizeSupabaseUrl('https://abcdefgh.supabase.co/')).toBe('https://abcdefgh.supabase.co')
  })

  it('leaves an unfilled placeholder as-is, for isConfigured to catch', () => {
    expect(normalizeSupabaseUrl('PASTE_YOUR_SUPABASE_URL_HERE')).toBe('PASTE_YOUR_SUPABASE_URL_HERE')
  })
})

describe('filledIn', () => {
  it('treats an unfilled PASTE_ placeholder as missing', () => {
    expect(filledIn('PASTE_SKIHERO_ANON_KEY')).toBe('')
    expect(filledIn('PASTE_SKIHERO_VAPID_PUBLIC_KEY')).toBe('')
    expect(filledIn(undefined)).toBe('')
    expect(filledIn('')).toBe('')
  })

  it('keeps a real value as it is', () => {
    expect(filledIn('sb_publishable_abc')).toBe('sb_publishable_abc')
    expect(filledIn('BCyWeQ')).toBe('BCyWeQ')
  })
})

describe('src/config.ts', () => {
  it("points at SkiHero's own Supabase project, as a bare project URL", () => {
    expect(config.SUPABASE_URL).toBe('https://qskcwqknqwswqfnbmbxf.supabase.co')
    expect(normalizeSupabaseUrl(config.SUPABASE_URL)).toBe(config.SUPABASE_URL)
  })

  it('counts as configured only once the key is filled in', () => {
    expect(config.isConfigured).toBe(!config.SUPABASE_ANON_KEY.startsWith('PASTE_'))
  })
})
