// What the training log adds up to: the knee's trend, a summary to share
// with the physio, a hint about the next phase, the set timer's hold time and
// the next weight to try. Pure helpers, so they can be tested without a browser.

import { addDays, daysBetween } from '../dates'
import type { Language } from '../i18n/types'
import { kneeSummary, type LogDay } from './log'
import { EXERCISES, type ExerciseId, type Localized } from './program'
import { shouldAddLoad } from './schedule'
import type { WorkoutSettings } from './today'

/** One point of the knee chart: a day with a knee check. */
export interface TrendPoint {
  date: string
  pain: number
  warning: boolean
}

/** The knee checks from `from` to `to`, oldest first. Skipped days have none. */
export function kneeTrend(days: readonly LogDay[], from: string, to: string): TrendPoint[] {
  return days
    .filter((day) => day.session.session_on >= from && day.session.session_on <= to)
    .flatMap((day) => {
      const knee = kneeSummary(day.session)
      return knee ? [{ date: day.session.session_on, pain: knee.pain, warning: knee.warning }] : []
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** The exercises where a weight is worth writing down. */
export const LOADABLE: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  'box_squat',
  'goblet_box_squat',
  'supported_lunge',
  'split_squat',
  'sl_rdl',
  'step_down',
  'bridge',
  'sl_bridge',
  'calf_raise',
  'sl_calf_raise',
  'lateral_lunge',
])

export function isLoadable(id: string): boolean {
  return LOADABLE.has(id as ExerciseId)
}

/** The last weight logged for an exercise. */
export interface LastLoad {
  date: string
  load: number
  repsInReserve: number | null
}

/** The newest logged weight of each exercise, from days newest first or in any order. */
export function lastLoads(days: readonly LogDay[]): Record<string, LastLoad> {
  const result: Record<string, LastLoad> = {}
  for (const day of days) {
    for (const log of day.logs) {
      if (log.load_kg === null || log.sets_done <= 0) continue
      const current = result[log.exercise_id]
      if (!current || current.date < day.session.session_on) {
        result[log.exercise_id] = { date: day.session.session_on, load: Number(log.load_kg), repsInReserve: log.reps_in_reserve }
      }
    }
  }
  return result
}

/**
 * The weight to try next, by the plan's "+2" rule: two or more good reps left
 * last time means a little more (1 kg under 10 kg, 2.5 kg from there),
 * otherwise the same again.
 */
export function suggestLoad(last: LastLoad | undefined): number | null {
  if (!last) return null
  if (!shouldAddLoad(last.repsInReserve)) return last.load
  return last.load + (last.load < 10 ? 1 : 2.5)
}

/**
 * How long one hold lasts, in seconds, for a dose given in seconds
 * ("3 × 30 s", "3 × 45–60 s" takes the lower end). Null for reps and minutes.
 */
export function holdSeconds(dose: Localized): number | null {
  const match = /(\d+)(?:\s*[–-]\s*\d+)?\s*s\b/.exec(dose.en)
  return match ? Number(match[1]) : null
}

/** The rest between sets, in seconds. */
export const REST_SECONDS = 60

/** How many weeks the physio summary covers. */
export const SUMMARY_DAYS = 28

export interface PhysioSummary {
  from: string
  to: string
  phase: number
  done: number
  partial: number
  skipped: number
  checks: number
  avgPain: number | null
  maxPain: number | null
  swellingDays: number
  gaveWayDays: number
  warningDays: string[]
  notes: { date: string; text: string }[]
  loads: { name: string; load: number; date: string }[]
}

/** The facts of the last four weeks, for the text the person shares with the physio. */
export function physioSummary(days: readonly LogDay[], settings: WorkoutSettings, today: string, language: Language): PhysioSummary {
  const back = addDays(today, -(SUMMARY_DAYS - 1))
  const from = back > settings.program_start ? back : settings.program_start
  const inRange = days.filter((day) => day.session.session_on >= from && day.session.session_on <= today)
  const trend = kneeTrend(inRange, from, today)
  const knees = inRange.map((day) => kneeSummary(day.session)).filter((knee) => knee !== null)
  const pains = trend.map((point) => point.pain)
  const loads = Object.entries(lastLoads(inRange))
    .map(([id, last]) => ({ name: EXERCISES[id as ExerciseId]?.name[language] ?? id, load: last.load, date: last.date }))
    .sort((a, b) => a.name.localeCompare(b.name, language))
  return {
    from,
    to: today,
    phase: settings.phase,
    done: inRange.filter((day) => day.session.status === 'done').length,
    partial: inRange.filter((day) => day.session.status === 'partial').length,
    skipped: inRange.filter((day) => day.session.status === 'skipped').length,
    checks: trend.length,
    avgPain: pains.length > 0 ? Math.round((pains.reduce((sum, pain) => sum + pain, 0) / pains.length) * 10) / 10 : null,
    maxPain: pains.length > 0 ? Math.max(...pains) : null,
    swellingDays: knees.filter((knee) => knee.newSwelling).length,
    gaveWayDays: knees.filter((knee) => knee.gaveWay).length,
    warningDays: trend.filter((point) => point.warning).map((point) => point.date),
    notes: inRange
      .filter((day) => day.session.note)
      .map((day) => ({ date: day.session.session_on, text: day.session.note as string }))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
    loads,
  }
}

/** The look-back for the phase hint. */
export const READY_DAYS = 14
/** Sessions done or partly done in that time, at least. */
export const READY_SESSIONS = 5
/** The highest pain in that time, at most. */
export const READY_MAX_PAIN = 2

export type Readiness =
  | { kind: 'ready'; sessions: number }
  | { kind: 'notYet'; sessions: number; warnings: number; maxPain: number | null; daysInPhase: number }

/**
 * Whether the log looks like the phase is going well enough to look at the
 * gate checklist: two weeks in the phase, five sessions in the last two
 * weeks, no warning sign and pain at 2 or less. Only a hint - moving on stays
 * the person's (and the physio's) decision. Null in the last phase.
 */
export function phaseReadiness(days: readonly LogDay[], settings: WorkoutSettings, today: string): Readiness | null {
  if (settings.phase >= 5) return null
  const from = addDays(today, -(READY_DAYS - 1))
  const since = from > settings.phase_started_on ? from : settings.phase_started_on
  const recent = days.filter((day) => day.session.session_on >= since && day.session.session_on <= today)
  const sessions = recent.filter((day) => day.session.status !== 'skipped').length
  const trend = kneeTrend(recent, since, today)
  const warnings = trend.filter((point) => point.warning).length
  const maxPain = trend.length > 0 ? Math.max(...trend.map((point) => point.pain)) : null
  const daysInPhase = daysBetween(settings.phase_started_on, today) + 1
  const ready =
    daysInPhase >= READY_DAYS && sessions >= READY_SESSIONS && warnings === 0 && maxPain !== null && maxPain <= READY_MAX_PAIN
  return ready ? { kind: 'ready', sessions } : { kind: 'notYet', sessions, warnings, maxPain, daysInPhase }
}
