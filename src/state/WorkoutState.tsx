import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as workoutApi from '../lib/workouts/api'
import type { WorkoutSettings } from '../lib/workouts/today'
import { useApp } from './AppState'

interface WorkoutContextValue {
  /** null for someone who never set the program up (and until loaded). */
  settings: WorkoutSettings | null
  /** True once the settings were read - with or without a row. */
  loaded: boolean
  /** Reading the settings failed: whether the program was set up is unknown. */
  failed: boolean
  /** The program is set up and switched on, so the workout screen shows;
   *  otherwise the setup form takes its place. */
  enabled: boolean
  retry: () => void
  save: (input: workoutApi.SettingsInput) => Promise<WorkoutSettings>
}

const WorkoutContext = createContext<WorkoutContextValue | null>(null)

/**
 * The signed-in person's workout settings - the whole app hangs on them.
 * No row yet means a first run, which shows the setup form. A failed read is
 * kept apart from "no row": showing the setup form then would invite
 * overwriting a program that is there, just not reachable right now.
 */
export function WorkoutProvider({ children }: { children: ReactNode }) {
  const { session } = useApp()
  const userId = session?.user.id ?? null
  const [settings, setSettings] = useState<WorkoutSettings | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setFailed(false)
    setLoaded(false)
    if (!userId) {
      setSettings(null)
      return
    }
    let cancelled = false
    workoutApi
      .fetchWorkoutSettings()
      .then((row) => {
        if (cancelled) return
        setSettings(row)
        setLoaded(true)
      })
      .catch((cause) => {
        if (cancelled) return
        console.error('could not load the workout settings', cause)
        setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const save = useCallback(
    async (input: workoutApi.SettingsInput) => {
      if (!userId) throw new Error('not signed in')
      const row = await workoutApi.saveWorkoutSettings(userId, input)
      setSettings(row)
      setLoaded(true)
      return row
    },
    [userId],
  )

  const value = useMemo(
    () => ({ settings, loaded, failed, enabled: settings?.enabled === true, retry, save }),
    [settings, loaded, failed, retry, save],
  )
  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>
}

export function useWorkouts(): WorkoutContextValue {
  const value = useContext(WorkoutContext)
  if (!value) throw new Error('useWorkouts must be used inside WorkoutProvider')
  return value
}
