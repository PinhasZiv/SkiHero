import { supabase } from './supabase'
import type { Profile } from './types'

// The signed-in person's own profile. Errors are thrown rather than returned
// so callers can use one try/catch per user action, and Row Level Security
// does the access control.

/** The profile columns the app reads and writes - nothing else is fetched. */
export const PROFILE_COLUMNS = 'id, email, display_name, avatar_url, timezone, language'

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).single()
  if (error) throw error
  return data as Profile
}

export async function updateProfile(userId: string, patch: Partial<Omit<Profile, 'id'>>): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single()
  if (error) throw error
  return data as Profile
}
