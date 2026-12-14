import { describe, expect, it } from 'vitest'
import {
  holdSeconds,
  isLoadable,
  kneeTrend,
  lastLoads,
  phaseReadiness,
  physioSummary,
  suggestLoad,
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

describe('weights', () => {
  it('takes the newest weight of each exercise', () => {
    const days = [
      day('2026-12-10', {}, [log('box_squat', 12, 1)]),
      day('2026-12-12', {}, [log('box_squat', 14, 2), log('bridge', null)]),
    ]
    expect(lastLoads(days)).toEqual({ box_squat: { date: '2026-12-12', load: 14, repsInReserve: 2 } })
  })

  it('adds a little only when two reps were left', () => {
    expect(suggestLoad(undefined)).toBeNull()
    expect(suggestLoad({ date: 'd', load: 14, repsInReserve: 1 })).toBe(14)
    expect(suggestLoad({ date: 'd', load: 14, repsInReserve: 2 })).toBe(16.5)
    expect(suggestLoad({ date: 'd', load: 6, repsInReserve: 3 })).toBe(7)
    expect(suggestLoad({ date: 'd', load: 6, repsInReserve: null })).toBe(6)
  })

  it('asks for a weight on strength work only', () => {
    expect(isLoadable('goblet_box_squat')).toBe(true)
    expect(isLoadable('plank')).toBe(false)
    expect(isLoadable('bike_warmup')).toBe(false)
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
    const summary = physioSummary(days, settings, '2026-12-14', 'he')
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
      loads: [{ name: 'סקוואט לספסל', load: 14, date: '2026-12-12' }],
    })
  })

  it('starts no earlier than the program', () => {
    expect(physioSummary([], { ...settings, program_start: '2026-12-10' }, '2026-12-14', 'en').from).toBe('2026-12-10')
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

  it('has nothing to say in the last phase', () => {
    expect(phaseReadiness(calm, { ...settings, phase: 5 }, '2026-12-14')).toBeNull()
  })
})
