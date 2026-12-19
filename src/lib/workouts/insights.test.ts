import { describe, expect, it } from 'vitest'
import {
  holdSeconds,
  kneeTrend,
  minDaysInPhase,
  morningWarning,
  phaseReadiness,
  physioSummary,
} from './insights'
import type { LogDay } from './log'
import type { ExerciseLog, WorkoutSession, WorkoutSettings } from './today'

const settings: WorkoutSettings = {
  user_id: 'u1',
  enabled: true,
  program_start: '2026-11-01',
  goal_date: '2027-02-01',
  phase: 1,
  phase_started_on: '2026-11-01',
  jumps_cleared: false,
  reminder_hour: 9,
  reminder_minute: 0,
  training_days: [0, 2, 4],
}

function day(date: string, overrides: Partial<WorkoutSession> = {}, logs: ExerciseLog[] = []): LogDay {
  return {
    session: {
      id: date,
      session_on: date,
      session_kind: 'A',
      phase: 1,
      status: 'done',
      pain: 1,
      new_swelling: false,
      gave_way: false,
      note: null,
      ...overrides,
    },
    logs,
  }
}

const log = (exercise_id: string, load_kg: number | null, reps_in_reserve: number | null = null): ExerciseLog => ({
  exercise_id,
  sets_done: 3,
  load_kg,
  reps_in_reserve,
})

describe('kneeTrend', () => {
  it('lists the knee checks in range, oldest first, and leaves skips out', () => {
    const days = [
      day('2026-12-10', { pain: 4 }),
      day('2026-12-08', { status: 'skipped', pain: null, new_swelling: null, gave_way: null }),
      day('2026-12-06', { pain: 2 }),
      day('2026-11-01', { pain: 0 }),
    ]
    expect(kneeTrend(days, '2026-12-01', '2026-12-14')).toEqual([
      { date: '2026-12-06', pain: 2, warning: false },
      { date: '2026-12-10', pain: 4, warning: true },
    ])
  })
})

describe('holdSeconds', () => {
  it('reads holds in seconds and nothing else', () => {
    expect(holdSeconds({ he: '', en: '3 × 30 s' })).toBe(30)
    expect(holdSeconds({ he: '', en: '3 × 45–60 s' })).toBe(45)
    expect(holdSeconds({ he: '', en: '3 × 30 s each side' })).toBe(30)
    expect(holdSeconds({ he: '', en: '3 × 10 each leg' })).toBeNull()
    expect(holdSeconds({ he: '', en: '6 min' })).toBeNull()
    expect(holdSeconds({ he: '', en: '2 × 10, 5 s hold' })).toBe(5)
  })
})

describe('physioSummary', () => {
  it('sums up the last four weeks', () => {
    const days = [
      day('2026-12-12', { pain: 4, new_swelling: true, note: 'נפיחות בערב' }, [log('box_squat', 14, 2)]),
      day('2026-12-10', { pain: 2, status: 'partial' }),
      day('2026-12-08', { status: 'skipped', pain: null, new_swelling: null, gave_way: null }),
      day('2026-11-01', { pain: 9 }),
    ]
    const summary = physioSummary(days, settings, '2026-12-14')
    expect(summary).toMatchObject({
      from: '2026-11-17',
      to: '2026-12-14',
      done: 1,
      partial: 1,
      skipped: 1,
      checks: 2,
      avgPain: 3,
      maxPain: 4,
      swellingDays: 1,
      gaveWayDays: 0,
      warningDays: ['2026-12-12'],
      notes: [{ date: '2026-12-12', text: 'נפיחות בערב' }],
    })
    // Weights are no longer part of the summary.
    expect(summary).not.toHaveProperty('loads')
  })

  it('adds the mornings and the average effort', () => {
    const days = [day('2026-12-12', { pain: 1, effort: 4 }), day('2026-12-10', { pain: 1, effort: 3 }), day('2026-12-09', { pain: 1 })]
    const mornings = [
      { check_on: '2026-12-13', pain: 2, more_swelling: true },
      { check_on: '2026-12-11', pain: 1, more_swelling: false },
      { check_on: '2026-10-01', pain: 9, more_swelling: true },
    ]
    expect(physioSummary(days, settings, '2026-12-14', mornings)).toMatchObject({
      mornings: 2,
      avgMorningPain: 1.5,
      morningSwellingDays: 1,
      avgEffort: 3.5,
    })
    expect(physioSummary(days, settings, '2026-12-14')).toMatchObject({ mornings: 0, avgMorningPain: null })
  })

  it('adds the newest symmetry of each hop test in the four weeks', () => {
    const hop = (tested_on: string, test: 'single' | 'timed', left1: number, right1: number) => ({ tested_on, test, left1, left2: null, right1, right2: null })
    const hops = [hop('2026-12-01', 'single', 80, 100), hop('2026-12-12', 'single', 90, 100), hop('2026-12-12', 'timed', 2.5, 2.0), hop('2026-10-01', 'single', 50, 100)]
    expect(physioSummary([], settings, '2026-12-14', [], hops).hops).toEqual([
      { test: 'single', lsi: 90, date: '2026-12-12' },
      { test: 'timed', lsi: 80, date: '2026-12-12' },
    ])
    expect(physioSummary([], settings, '2026-12-14').hops).toEqual([])
  })

  it('starts no earlier than the program', () => {
    expect(physioSummary([], { ...settings, program_start: '2026-12-10' }, '2026-12-14').from).toBe('2026-12-10')
  })
})

describe('phaseReadiness', () => {
  const calm = ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-11'].map((date) => day(date, { pain: 1 }))

  it('hints at the gates after two calm weeks with five sessions', () => {
    expect(phaseReadiness(calm, settings, '2026-12-14')).toEqual({ kind: 'ready', sessions: 5 })
  })

  it('waits on a warning sign, pain above 2 or too few sessions', () => {
    expect(phaseReadiness([...calm, day('2026-12-13', { gave_way: true })], settings, '2026-12-14')).toMatchObject({ kind: 'notYet', warnings: 1 })
    expect(phaseReadiness([...calm, day('2026-12-13', { pain: 3 })], settings, '2026-12-14')).toMatchObject({ kind: 'notYet', maxPain: 3 })
    expect(phaseReadiness(calm.slice(1), settings, '2026-12-14')).toMatchObject({ kind: 'notYet', sessions: 4 })
  })

  it('waits two weeks into a new phase', () => {
    const fresh = { ...settings, phase: 2 as const, phase_started_on: '2026-12-05' }
    expect(phaseReadiness(calm, fresh, '2026-12-14')).toMatchObject({ kind: 'notYet', daysInPhase: 10 })
  })

  it('waits one week into phase 1, which the plan keeps to a week', () => {
    const week = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-13'].map((date) => day(date, { pain: 1 }))
    const phaseOne = { ...settings, phase: 1 as const, phase_started_on: '2026-12-08' }
    expect(phaseReadiness(week, phaseOne, '2026-12-14')).toEqual({ kind: 'ready', sessions: 5 })
    expect(phaseReadiness(week.slice(0, 4), phaseOne, '2026-12-12')).toMatchObject({ kind: 'notYet', daysInPhase: 5 })
    expect(minDaysInPhase(1)).toBe(7)
    expect(minDaysInPhase(2)).toBe(14)
    expect(minDaysInPhase(4)).toBe(14)
  })

  it('counts a bad morning as a warning sign', () => {
    const swollen = [{ check_on: '2026-12-12', pain: 1, more_swelling: true }]
    expect(phaseReadiness(calm, settings, '2026-12-14', swollen)).toMatchObject({ kind: 'notYet', warnings: 1 })
    const sore = [{ check_on: '2026-12-12', pain: 4, more_swelling: false }]
    expect(phaseReadiness(calm, settings, '2026-12-14', sore)).toMatchObject({ kind: 'notYet', warnings: 1 })
    const fine = [{ check_on: '2026-12-12', pain: 2, more_swelling: false }]
    expect(phaseReadiness(calm, settings, '2026-12-14', fine)).toEqual({ kind: 'ready', sessions: 5 })
    expect(morningWarning({ check_on: 'd', pain: 3, more_swelling: false })).toBe(false)
  })

  it('has nothing to say in the last phase', () => {
    expect(phaseReadiness(calm, { ...settings, phase: 5 }, '2026-12-14')).toBeNull()
  })
})
