// What the training log adds up to: the knee's trend, a summary to share
// with the physio, a hint about the next phase and the set timer's hold time. Pure helpers, so they can be tested without a browser.

import { addDays, daysBetween } from '../dates'
import { HOP_TESTS, latestByTest, lsi, type HopRow, type HopTest } from './hops'
import { kneeSummary, type LogDay } from './log'
import type { Localized } from './program'
import { PAIN_LIMIT } from './knee'

/** A morning answer, as the log needs it. */
export interface MorningPoint {
  check_on: string
  pain: number
  more_swelling: boolean
}

/** A morning counts as a warning sign with more swelling or pain above the plan's limit. */
export function morningWarning(morning: MorningPoint): boolean {
  return morning.more_swelling || morning.pain > PAIN_LIMIT
}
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
  mornings: number
  avgMorningPain: number | null
  morningSwellingDays: number
  avgEffort: number | null
  /** The newest symmetry of each hop test tested in these weeks, left against right. */
  hops: { test: HopTest; lsi: number; date: string }[]
}

/** The facts of the last four weeks, for the text the person shares with the physio. */
export function physioSummary(
  days: readonly LogDay[],
  settings: WorkoutSettings,
  today: string,
  mornings: readonly MorningPoint[] = [],
  hops: readonly HopRow[] = [],
): PhysioSummary {
  const back = addDays(today, -(SUMMARY_DAYS - 1))
  const from = back > settings.program_start ? back : settings.program_start
  const inRange = days.filter((day) => day.session.session_on >= from && day.session.session_on <= today)
  const ownMornings = mornings.filter((m) => m.check_on >= from && m.check_on <= today)
  const trend = kneeTrend(inRange, from, today)
  const knees = inRange.map((day) => kneeSummary(day.session)).filter((knee) => knee !== null)
  const pains = trend.map((point) => point.pain)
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
    mornings: ownMornings.length,
    avgMorningPain: average(ownMornings.map((m) => m.pain)),
    morningSwellingDays: ownMornings.filter((m) => m.more_swelling).length,
    avgEffort: average(inRange.map((day) => day.session.effort).filter((e): e is number => typeof e === 'number')),
    hops: hopLines(hops.filter((h) => h.tested_on >= from && h.tested_on <= today)),
  }
}

function hopLines(rows: readonly HopRow[]): PhysioSummary['hops'] {
  const latest = latestByTest(rows)
  return HOP_TESTS.flatMap((test) => {
    const row = latest[test]
    const value = row ? lsi(row) : null
    return row && value !== null ? [{ test, lsi: value, date: row.tested_on }] : []
  })
}

function average(values: readonly number[]): number | null {
  return values.length > 0 ? Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10 : null
}

/** The look-back for the phase hint. */
export const READY_DAYS = 14
/** Sessions done or partly done in that time, at least. */
export const READY_SESSIONS = 5
/** The highest pain in that time, at most. */
export const READY_MAX_PAIN = 2

/** Days in the phase before the hint can say ready: the plan gives phase 1 a week. */
export function minDaysInPhase(phase: number): number {
  return phase === 1 ? 7 : READY_DAYS
}

export type Readiness =
  | { kind: 'ready'; sessions: number }
  | { kind: 'notYet'; sessions: number; warnings: number; maxPain: number | null; daysInPhase: number }

/**
 * Whether the log looks like the phase is going well enough to look at the
 * gate checklist: two weeks in the phase (one week in phase 1), five sessions in the last two
 * weeks, no warning sign and pain at 2 or less. Only a hint - moving on stays
 * the person's (and the physio's) decision. Null in the last phase.
 */
export function phaseReadiness(
  days: readonly LogDay[],
  settings: WorkoutSettings,
  today: string,
  mornings: readonly MorningPoint[] = [],
): Readiness | null {
  if (settings.phase >= 5) return null
  const from = addDays(today, -(READY_DAYS - 1))
  const since = from > settings.phase_started_on ? from : settings.phase_started_on
  const recent = days.filter((day) => day.session.session_on >= since && day.session.session_on <= today)
  const sessions = recent.filter((day) => day.session.status !== 'skipped').length
  const trend = kneeTrend(recent, since, today)
  // A bad morning after a session counts as much as a bad check right after it.
  const warnings =
    trend.filter((point) => point.warning).length +
    mornings.filter((m) => m.check_on >= since && m.check_on <= today && morningWarning(m)).length
  const maxPain = trend.length > 0 ? Math.max(...trend.map((point) => point.pain)) : null
  const daysInPhase = daysBetween(settings.phase_started_on, today) + 1
  const ready =
    daysInPhase >= minDaysInPhase(settings.phase) && sessions >= READY_SESSIONS && warnings === 0 && maxPain !== null && maxPain <= READY_MAX_PAIN
  return ready ? { kind: 'ready', sessions } : { kind: 'notYet', sessions, warnings, maxPain, daysInPhase }
}
