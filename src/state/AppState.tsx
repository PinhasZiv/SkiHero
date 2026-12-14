import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { todayIn } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { getLanguage, isLanguage, setLanguage } from '../lib/i18n'
import { restorePushIfGranted } from '../lib/push'
import { COLD_START_RETRY_DELAYS_MS, withRetry } from '../lib/retry'
import { supabase } from '../lib/supabase'
import * as api from '../lib/api'
import type { Profile } from '../lib/types'

interface AppContextValue {
  session: Session | null
  profile: Profile | null
  /** Today's date in the signed-in person's timezone, as `YYYY-MM-DD`. */
  today: string
  loading: boolean
  /** The initial load failed - there is nothing to show at all. */
  error: string | null
  /** A refresh after the initial load failed: what is on screen still
   *  stands, it just may not be current. */
  stale: boolean
  reload: () => Promise<void>
  setProfile: (profile: Profile) => void
}

const AppContext = createContext<AppContextValue | null>(null)

/** How long after the last refresh coming back to the app refreshes again. */
const REFRESH_AFTER_MS = 30_000

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const loadedOnceRef = useRef(false)
  const [today, setToday] = useState(() => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone))

  const timezone = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const userId = session?.user.id ?? null

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setAuthReady(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // The language stored on the profile follows the person to a new device;
  // a profile with none yet takes this device's choice, which the reminder
  // job then words its notifications in.
  const adoptLanguage = useCallback((loaded: Profile) => {
    if (isLanguage(loaded.language)) {
      setLanguage(loaded.language)
      return
    }
    api
      .updateProfile(loaded.id, { language: getLanguage() })
      .catch((cause) => console.error('could not record the language preference', cause))
  }, [])

  const reload = useCallback(async () => {
    if (!userId) return
    setError(null)
    try {
      // A cold start (opening the PWA after it sat backgrounded, or from
      // fully closed) can race the very first request against a session
      // token that is still being refreshed, or a network interface that has
      // not woken up yet. That clears up on its own, so this retries
      // silently rather than making it a manual step.
      const nextProfile = await withRetry(() => api.fetchProfile(userId), COLD_START_RETRY_DELAYS_MS)
      setProfile(nextProfile)
      adoptLanguage(nextProfile)
      loadedOnceRef.current = true
      setStale(false)
    } catch (cause) {
      // Reopening the app with no signal should not replace a perfectly
      // good, already-loaded screen with a full-screen error. Only the very
      // first load has nothing to fall back on.
      if (loadedOnceRef.current) setStale(true)
      else setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }, [userId, adoptLanguage])

  // The date has to be re-derived rather than captured once: the app is meant
  // to stay open, and a screen that still says "today" after midnight would
  // be lying.
  useEffect(() => {
    const tick = () => setToday(todayIn(timezone))
    tick()
    const interval = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [timezone])

  useEffect(() => {
    if (!authReady) return
    if (!userId) {
      loadedOnceRef.current = false
      setStale(false)
      setLoading(false)
      setProfile(null)
      return
    }
    setLoading(true)
    void reload()
  }, [authReady, userId, reload])

  // Coming back to the app after a while refreshes it.
  const lastRefresh = useRef(Date.now())
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !userId) return
      if (Date.now() - lastRefresh.current < REFRESH_AFTER_MS) return
      lastRefresh.current = Date.now()
      void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, reload])

  // Whatever went stale while offline catches up the moment the connection
  // is back, without waiting for the next visibility change.
  useEffect(() => {
    if (!userId || !stale) return
    const onOnline = () => void reload()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [userId, stale, reload])

  // Reminders are timed against the stored timezone, so it follows the
  // device on every load - someone abroad might never open the settings.
  const storedTimezone = profile?.timezone
  useEffect(() => {
    if (!userId || !storedTimezone) return
    const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (storedTimezone === deviceTimezone) return
    api
      .updateProfile(userId, { timezone: deviceTimezone })
      .then(setProfile)
      .catch((cause) => console.error('could not sync the timezone', cause))
  }, [userId, storedTimezone])

  // A device can wipe the push subscription along with the sign-in session
  // while leaving the OS notification permission granted. If so, this
  // silently re-subscribes - no prompt, since permission is already decided -
  // the moment a session comes back.
  useEffect(() => {
    if (!userId) return
    void restorePushIfGranted()
  }, [userId])

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      profile,
      today,
      loading: loading || !authReady,
      error,
      stale,
      reload,
      setProfile,
    }),
    [session, profile, today, loading, authReady, error, stale, reload],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext)
  if (!value) throw new Error('useApp must be used inside AppProvider')
  return value
}
