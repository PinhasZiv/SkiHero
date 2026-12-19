// Which workout falls on which day, for the personal workout tab.
//
// Shared by the app (to show today's workout) and, later, by the reminder
// Edge Function (to know whether today is a training day at all), so the
// screen and the notification cannot disagree. Pure functions over
// `YYYY-MM-DD` strings, like dates.ts.
//
// The weekly rules come from the ski-prep plan:
//   - strength sessions A, B, C and up to two balance/mobility sessions D;
//   - never two leg-strength sessions on consecutive days;
//   - an evening at the climbing wall turns that day's workout into D, and
//     the strength session moves to the next day it fits;
//   - only the person's own training days are used.
// With the default Sunday-Thursday week this gives A D B D C.

import { addDays, dayOfWeek, daysBetween } from './dates.ts'

export type SessionKind = 'A' | 'B' | 'C' | 'D'
export type StrengthKind = Exclude<SessionKind, 'D'>
export type Phase = 1 | 2 | 3 | 4 | 5

export interface WeekShape {
  /** Strength sessions to place this week, in order. */
  strength: StrengthKind[]
  /** How many balance/mobility sessions to place on the remaining days. */
  balance: number
}

/** The week each phase asks for. Phase 5 is the taper: two light sessions. */
export const WEEK_SHAPES: Record<Phase, WeekShape> = {
  1: { strength: ['A', 'B', 'C'], balance: 2 },
  2: { strength: ['A', 'B', 'C'], balance: 2 },
  3: { strength: ['A', 'B', 'C'], balance: 2 },
  4: { strength: ['A', 'B', 'C'], balance: 2 },
  5: { strength: ['A', 'B'], balance: 0 },
}

export interface WeekPlanInput {
  /** Any day of the week; the week runs Sunday to Saturday. */
  date: string
  shape: WeekShape
  /** 0 = Sunday ... 6 = Saturday. */
  trainingDays: readonly number[]
  /** Days with a climbing session that evening. */
  climbDates: readonly string[]
}

export interface PlannedDay {
  date: string
  /** null is a rest day. */
  session: SessionKind | null
  climbing: boolean
}

export interface WeekPlan {
  days: PlannedDay[]
  /** Strength sessions that found no day this week. */
  unplaced: StrengthKind[]
}

/** The Sunday that starts the week holding `date`. */
export function weekStart(date: string): string {
  return addDays(date, -dayOfWeek(date))
}

/**
 * Lays out one week. Walks Sunday to Saturday and gives each training day the
 * next strength session if it can take one (no climb that evening, and the
 * day before was not strength); otherwise a balance session while any are
 * left. A climbing day gets a balance session even beyond the weekly count,
 * because the plan turns that day's workout into balance rather than dropping
 * it - except in a week with no balance sessions at all (the taper), where it
 * rests. Non-training days rest. Each week is planned on its own, so a
 * Saturday strength session does not block the Sunday after it.
 */
export function planWeek(input: WeekPlanInput): WeekPlan {
  const start = weekStart(input.date)
  const trainingDays = new Set(input.trainingDays)
  const climbs = new Set(input.climbDates)
  const strength = [...input.shape.strength]
  let balance = input.shape.balance
  const days: PlannedDay[] = []

  for (let i = 0; i < 7; i += 1) {
    const date = addDays(start, i)
    const climbing = climbs.has(date)
    const previous = days[i - 1]?.session ?? null
    let session: SessionKind | null = null

    if (trainingDays.has(i)) {
      const strengthFits = !climbing && (previous === null || previous === 'D')
      if (strengthFits && strength.length > 0) {
        session = strength.shift() ?? null
      } else if (climbing && input.shape.balance > 0) {
        session = 'D'
        balance = Math.max(0, balance - 1)
      } else if (balance > 0) {
        session = 'D'
        balance -= 1
      }
    }

    days.push({ date, session, climbing })
  }

  return { days, unplaced: strength }
}

/** The session planned for one day. */
export function sessionOn(input: WeekPlanInput): SessionKind | null {
  return planWeek(input).days.find((day) => day.date === input.date)?.session ?? null
}

// ---------------------------------------------------------------------------
// A missed session moves to the next free day of the same week.

/** What was recorded for a day: a logged session's status. */
export interface DayRecord {
  date: string
  status: 'done' | 'partial' | 'skipped'
}

export interface WeekHistory {
  /** The person's own today: days before it are over. */
  today: string
  /** Days before the program began are never missed. */
  programStart: string
  /** Sessions logged this week, in any status. */
  records: readonly DayRecord[]
}

/**
 * The training days of the week holding `input.date`, after missed sessions
 * moved. Walks the past days of the week in order; a day that had a session
 * planned and has nothing done on it (no log, or a skip) is missed. That day
 * stops being a training day and the next non-training day of the same week
 * becomes one, so the rest of the week's sessions shift by a day. A miss with
 * no free day left in the week is dropped: the next week starts fresh.
 */
export function trainingDaysAfterMisses(input: WeekPlanInput, history: WeekHistory): number[] {
  const start = weekStart(input.date)
  const days = new Set(input.trainingDays)
  const doneOn = new Set(
    history.records.filter((record) => record.status !== 'skipped').map((record) => record.date),
  )

  for (let i = 0; i < 7; i += 1) {
    const date = addDays(start, i)
    if (date >= history.today) break
    if (date < history.programStart || doneOn.has(date) || !days.has(i)) continue
    const planned = planWeek({ ...input, trainingDays: [...days] }).days[i]?.session ?? null
    if (!planned) continue
    days.delete(i)
    for (let j = i + 1; j < 7; j += 1) {
      if (!days.has(j)) {
        days.add(j)
        break
      }
    }
  }

  return [...days].sort((a, b) => a - b)
}

/** planWeek, with this week's missed sessions moved to the next free day. */
export function planWeekWithHistory(input: WeekPlanInput, history: WeekHistory): WeekPlan {
  return planWeek({ ...input, trainingDays: trainingDaysAfterMisses(input, history) })
}

// ---------------------------------------------------------------------------
// The check-in after a workout.

export interface CheckIn {
  /** 0-10. */
  pain: number
  newSwelling: boolean
  gaveWay: boolean
}

export type CheckInVerdict = 'ok' | 'stop'

/**
 * The plan's warning signs. Mild pain up to 3 out of 10 is accepted; the knee
 * giving way, new swelling or pain above 3 means stop and see the physio or
 * orthopedist before going on. The app only says so - it decides nothing.
 */
export function assessCheckIn(checkIn: CheckIn): CheckInVerdict {
  if (checkIn.gaveWay || checkIn.newSwelling || checkIn.pain > 3) return 'stop'
  return 'ok'
}

/** The "+2" rule: two or more good reps left on the last set means more weight next time. */
export function shouldAddLoad(repsInReserve: number | null): boolean {
  return repsInReserve !== null && repsInReserve >= 2
}

// ---------------------------------------------------------------------------
// The calendar of phases. Phases move forward only when the person confirms
// the gate; these dates are only what the plan expects, for comparison.
//
// Counted back from the flight (L2): the taper is always the last 10 days,
// phase 4 starts 24 days before the flight and phase 3 45 days before. Phase
// 1 is the first week and phase 2 fills what is left.

/** The taper before the flight, in days. It is never shortened. */
export const TAPER_DAYS = 10

/** Days before the goal date that phases 3, 4 and 5 are planned to start. */
export const DAYS_BEFORE_GOAL: Record<3 | 4 | 5, number> = { 3: 45, 4: 24, 5: TAPER_DAYS }

/** The shortest each phase gets when the program is short or a phase runs late. */
export const MIN_PHASE_DAYS: Record<Phase, number> = { 1: 7, 2: 14, 3: 14, 4: 10, 5: TAPER_DAYS }

/** Days after phase 4 should have started from which the plan says to talk to the doctor. */
export const LATE_CHECK_DAYS = 8

export type PhaseStarts = Record<Phase, string>

const minDate = (a: string, b: string) => (a < b ? a : b)
const maxDate = (a: string, b: string) => (a > b ? a : b)

/**
 * The day each phase is planned to start. With `late` - the phase the person
 * is in today - a phase whose next phase should already have started pushes
 * the later ones back: each of those keeps at least its minimum length if it
 * can, and the taper stays fixed. A phase with no days left starts on the same
 * day as the next one.
 */
export function phaseStarts(
  programStart: string,
  goalDate: string,
  late?: { phase: Phase; today: string },
): PhaseStarts {
  const taper = addDays(goalDate, -DAYS_BEFORE_GOAL[5])
  const s: PhaseStarts = {
    1: programStart,
    2: addDays(programStart, MIN_PHASE_DAYS[1]),
    3: addDays(goalDate, -DAYS_BEFORE_GOAL[3]),
    4: addDays(goalDate, -DAYS_BEFORE_GOAL[4]),
    5: taper,
  }
  // A short program: phase 2 gets its minimum by shortening phase 3 down to
  // its own. With no room for both minimums, the two share what there is.
  if (daysBetween(s[2], s[3]) < MIN_PHASE_DAYS[2]) {
    const room = daysBetween(s[2], s[4])
    s[3] =
      room >= MIN_PHASE_DAYS[2] + MIN_PHASE_DAYS[3]
        ? addDays(s[2], MIN_PHASE_DAYS[2])
        : addDays(s[2], Math.max(0, Math.floor(room / 2)))
  }
  // A phase running late: the next one starts tomorrow at the earliest.
  if (late && late.phase < 5) {
    const next = (late.phase + 1) as Phase
    if (late.today >= s[next]) {
      s[next] = addDays(late.today, 1)
      for (let q = next + 1; q <= 4; q += 1) {
        const phase = q as Phase
        s[phase] = maxDate(s[phase], addDays(s[(q - 1) as Phase], MIN_PHASE_DAYS[(q - 1) as Phase]))
      }
    }
  }
  // Never later than the taper, and never before the program or the phase before.
  for (const phase of [2, 3, 4] as Phase[]) s[phase] = minDate(s[phase], taper)
  for (const phase of [4, 3, 2] as Phase[]) s[phase] = minDate(s[phase], s[(phase + 1) as Phase])
  for (const phase of [2, 3, 4, 5] as Phase[]) s[phase] = maxDate(s[phase], programStart)
  return s
}

/** The phase the calendar gives a day. */
export function phaseAt(starts: PhaseStarts, date: string): Phase {
  let phase: Phase = 1
  for (const candidate of [2, 3, 4, 5] as Phase[]) {
    if (date >= starts[candidate]) phase = candidate
  }
  return phase
}

export function expectedPhase(programStart: string, goalDate: string, today: string): Phase {
  return phaseAt(phaseStarts(programStart, goalDate), today)
}

/** True once phase 4 should have been under way for a while and has not started. */
export function shouldTalkToDoctor(programStart: string, goalDate: string, today: string, phase: Phase): boolean {
  const lateFrom = addDays(phaseStarts(programStart, goalDate)[4], LATE_CHECK_DAYS)
  return today >= lateFrom && phase < 4
}

/** Days left until the goal (the flight); 0 on the day and after. */
export function daysToGoal(today: string, goalDate: string): number {
  return Math.max(0, daysBetween(today, goalDate))
}
