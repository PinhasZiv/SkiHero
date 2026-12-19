// The ski week on the app's side (L5): which day of the trip today is, the
// light of an end-of-day check, and the summary once the trip is over.

import { addDays, daysBetween } from '../dates'
import { kneeLight, type Light } from './knee'
import { inTrip } from './schedule'
import type { WorkoutSettings } from './today'

/** How long after the return the trip's summary stays on the screen. */
export const SUMMARY_DAYS = 14

/** Day `day` of `days` on a ski day, or null on any other day. */
export function tripDay(settings: Pick<WorkoutSettings, 'goal_date' | 'return_date'>, today: string): { day: number; days: number } | null {
  if (!inTrip(settings.goal_date, settings.return_date, today)) return null
  return { day: daysBetween(settings.goal_date, today) + 1, days: daysBetween(settings.goal_date, settings.return_date as string) }
}

/** True in the two weeks after the return, while the summary is worth showing. */
export function showsTripSummary(settings: Pick<WorkoutSettings, 'goal_date' | 'return_date'>, today: string): boolean {
  if (!settings.return_date) return false
  return today >= settings.return_date && today < addDays(settings.return_date, SUMMARY_DAYS)
}

export interface SkiCheck {
  ski_on: string
  pain: number
  new_swelling: boolean
  gave_way: boolean
}

/** The light of an end-of-day check, by the same rules as after a session. */
export function skiLight(check: SkiCheck): Light {
  return kneeLight({ pain: check.pain, newSwelling: check.new_swelling, gaveWay: check.gave_way }, null, null).light
}

export interface TripSummary {
  days: number
  checks: number
  avgPain: number | null
  maxPain: number | null
  /** Days whose check was yellow or red. */
  alertDays: number
}

export function tripSummary(settings: Pick<WorkoutSettings, 'goal_date' | 'return_date'>, checks: readonly SkiCheck[]): TripSummary | null {
  if (!settings.return_date) return null
  const inside = checks.filter((c) => inTrip(settings.goal_date, settings.return_date, c.ski_on))
  const pains = inside.map((c) => c.pain)
  return {
    days: daysBetween(settings.goal_date, settings.return_date),
    checks: inside.length,
    avgPain: pains.length ? Math.round((pains.reduce((a, b) => a + b, 0) / pains.length) * 10) / 10 : null,
    maxPain: pains.length ? Math.max(...pains) : null,
    alertDays: inside.filter((c) => skiLight(c) !== 'green').length,
  }
}
