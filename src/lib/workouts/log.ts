// The training log: what was done each day and how the knee felt. Pure
// helpers over logged rows, kept out of the components so they can be tested
// without a browser.

import type { Language } from '../i18n/types'
import { EXERCISES, type ExerciseId } from './program'
import { assessCheckIn } from './schedule'
import type { ExerciseLog, WorkoutSession, WorkoutStatus } from './today'

/** One logged day: the session row and the exercises ticked in it. */
export interface LogDay {
  session: WorkoutSession
  logs: ExerciseLog[]
}

/** The knee check of a session, or null for a skip (nothing was asked). */
export interface KneeSummary {
  pain: number
  newSwelling: boolean
  gaveWay: boolean
  note: string | null
  /** One of the plan's stop signs: pain above 3, new swelling, giving way. */
  warning: boolean
}

export function kneeSummary(session: WorkoutSession): KneeSummary | null {
  if (session.status === 'skipped' || session.pain === null) return null
  const answers = { pain: session.pain, newSwelling: session.new_swelling === true, gaveWay: session.gave_way === true }
  return { ...answers, note: session.note, warning: assessCheckIn(answers) === 'stop' }
}

/** The exercises done, in the person's language, in the order they were logged. */
export function doneExercises(
  logs: readonly ExerciseLog[],
  language: Language,
): { name: string; sets: number; load: number | null }[] {
  return logs
    .filter((log) => log.sets_done > 0)
    .map((log) => ({
      // An id the app no longer knows still shows, as itself.
      name: EXERCISES[log.exercise_id as ExerciseId]?.name[language] ?? log.exercise_id,
      sets: log.sets_done,
      load: log.load_kg === null ? null : Number(log.load_kg),
    }))
}

/** How many days of each kind the log holds. */
export function logTotals(days: readonly LogDay[]): Record<WorkoutStatus, number> {
  const totals: Record<WorkoutStatus, number> = { done: 0, partial: 0, skipped: 0 }
  for (const day of days) totals[day.session.status] += 1
  return totals
}

/** Newest day first, and the exercise rows each under its own session. */
export function groupLog(sessions: readonly WorkoutSession[], logs: readonly (ExerciseLog & { session_id: string })[]): LogDay[] {
  return [...sessions]
    .sort((a, b) => (a.session_on < b.session_on ? 1 : a.session_on > b.session_on ? -1 : 0))
    .map((session) => ({
      session,
      logs: logs
        .filter((log) => log.session_id === session.id)
        .map(({ session_id: _session, ...log }) => log),
    }))
}
