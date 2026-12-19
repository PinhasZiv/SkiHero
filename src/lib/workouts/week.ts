// The week at a glance (Q6 + M5): the sessions done this week out of those
// planned, and the streak of weeks in a row with at least 80% of the planned
// sessions done. Kept small and quiet on purpose: in a knee-rehab app study
// with reminders and game elements, sessions per week stayed about the same
// as regular physio (Gruner and others, 2021), so the point is an easy start,
// not a game.

import { addDays } from '../dates'
import { WEEK_SHAPES, planWeek, weekStart, type DayRecord, type SessionKind } from './schedule'
import type { WorkoutSettings } from './today'
import { phaseOn } from './viewer'

/** The share of planned sessions a week needs to count toward the streak. */
export const STREAK_SHARE = 0.8

export type DayMark = 'done' | 'partial' | 'skipped' | 'planned' | 'missed' | 'rest'

export interface WeekProgress {
  /** Sessions done (fully or partly) this week. */
  done: number
  /** Sessions the week was planned to hold. */
  planned: number
  /** Sunday first. */
  days: { date: string; mark: DayMark }[]
}

function inProgram(settings: WorkoutSettings, date: string): boolean {
  return date >= settings.program_start && date < settings.goal_date
}

/** The sessions a week was planned to hold, by its own layout, before any session moved. */
function plannedDays(settings: WorkoutSettings, climbs: readonly string[], start: string, today: string): (SessionKind | null)[] {
  const phase = phaseOn(settings, start < settings.program_start ? settings.program_start : start, today).phase
  const plan = planWeek({ date: start, shape: WEEK_SHAPES[phase], trainingDays: settings.training_days, climbDates: [...climbs] })
  return plan.days.map((day) => (inProgram(settings, day.date) ? day.session : null))
}

/**
 * This week's ring: sessions done out of planned, and a mark for each day. A
 * session moved after a missed day still counts toward the same week.
 */
export function weekProgress(
  settings: WorkoutSettings,
  climbs: readonly string[],
  records: readonly DayRecord[],
  today: string,
): WeekProgress {
  const start = weekStart(today)
  const sessions = plannedDays(settings, climbs, start, today)
  const byDate = new Map(records.map((record) => [record.date, record.status]))
  const days = sessions.map((session, i) => {
    const date = addDays(start, i)
    const status = byDate.get(date)
    let mark: DayMark
    if (status) mark = status
    else if (!session) mark = 'rest'
    else mark = date < today ? 'missed' : 'planned'
    return { date, mark }
  })
  const done = days.filter((day) => day.mark === 'done' || day.mark === 'partial').length
  const planned = sessions.filter(Boolean).length
  return { done, planned: Math.max(planned, done), days }
}

/**
 * Whole weeks in a row, back from last week, with at least 80% of the planned
 * sessions done. The current week does not count until it ends. A week with
 * nothing planned (before the program, or only rest days) neither counts nor
 * breaks it.
 */
export function weekStreak(
  settings: WorkoutSettings,
  climbs: readonly string[],
  records: readonly DayRecord[],
  today: string,
): number {
  const doneOn = new Set(records.filter((record) => record.status !== 'skipped').map((record) => record.date))
  let streak = 0
  let start = addDays(weekStart(today), -7)
  while (addDays(start, 6) >= settings.program_start) {
    const planned = plannedDays(settings, climbs, start, today).filter(Boolean).length
    if (planned > 0) {
      let done = 0
      for (let i = 0; i < 7; i += 1) if (doneOn.has(addDays(start, i))) done += 1
      if (done < planned * STREAK_SHARE) break
      streak += 1
    }
    start = addDays(start, -7)
  }
  return streak
}

/** The key that remembers a day's celebration was shown, so a reload does not repeat it. */
export function celebratedKey(date: string): string {
  return `skihero.celebrated.${date}`
}
