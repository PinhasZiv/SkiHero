import type { Language } from './i18n/types'

export interface Profile {
  id: string
  email: string | null
  display_name: string | null
  avatar_url: string | null
  timezone: string
  /**
   * Null until the person has been on a device once. Nullable rather than
   * defaulted so a browser-detected language is not overwritten by a server
   * default the moment they sign in.
   */
  language: Language | null
}
