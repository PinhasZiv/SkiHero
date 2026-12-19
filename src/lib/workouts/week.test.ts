import { describe, expect, it } from 'vitest'
import type { DayRecord } from './schedule'
import type { WorkoutSettings } from './today'
import { celebratedKey, STREAK_SHARE, weekProgress, weekStreak } from './week'

// 2026-12-13 is a Sunday. Training Sunday to Thursday gives A, D, B, D, C.
const settings = (overrides: Partial<WorkoutSettings> = {}): WorkoutSettings => ({
  user_id: 'u1',
  enabled: true,
  program_start: '2026-12-13',
  goal_date: '2027-03-07',
  phase: 1,
  phase_started_on: '2026-12-13',
  jumps_cleared: false,
  reminder_hour: null,
  reminder_minute: 0,
  training_days: [0, 1, 2, 3, 4],
  ...overrides,
})

const done = (date: string, status: DayRecord['status'] = 'done'): DayRecord => ({ date, status })

describe('weekProgress', () => {
  it('counts done and partial sessions out of the week\'s planned ones, with a mark a day', () => {
    const week = weekProgress(settings(), [], [done('2026-12-13'), done('2026-12-14', 'partial'), done('2026-12-15', 'skipped')], '2026-12-16')
    expect(week.done).toBe(2)
    expect(week.planned).toBe(5)
    expect(week.days.map((day) => day.mark)).toEqual(['done', 'partial', 'skipped', 'planned', 'planned', 'rest', 'rest'])
  })

  it('marks a planned day that passed with nothing logged as missed', () => {
    const week = weekProgress(settings(), [], [done('2026-12-13')], '2026-12-15')
    expect(week.days[1].mark).toBe('missed')
    expect(week.days[2].mark).toBe('planned')
  })

  it('plans only the days inside the program', () => {
    const week = weekProgress(settings({ program_start: '2026-12-16', phase_started_on: '2026-12-16' }), [], [], '2026-12-16')
    expect(week.planned).toBe(2)
    expect(week.days.slice(0, 3).map((day) => day.mark)).toEqual(['rest', 'rest', 'rest'])
  })

  it('fills the ring to the full, never past it', () => {
    // An extra session on a rest day still fills the ring, not past it.
    const week = weekProgress(settings({ training_days: [0] }), [], [done('2026-12-13'), done('2026-12-14')], '2026-12-15')
    expect(week.done).toBe(2)
    expect(week.planned).toBe(2)
  })
})

describe('weekStreak', () => {
  const today = '2026-12-30' // a Wednesday; the current week starts on the 27th

  it('counts whole weeks back from last week with at least 80% done', () => {
    expect(STREAK_SHARE).toBe(0.8)
    const records = [
      ...['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d) => done(d)),
      // Four of five, one of them partial: still 80%.
      ...['2026-12-20', '2026-12-21', '2026-12-22'].map((d) => done(d)),
      done('2026-12-23', 'partial'),
    ]
    expect(weekStreak(settings(), [], records, today)).toBe(2)
  })

  it('breaks on a week below 80%, and does not count the current week', () => {
    const records = [
      ...['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d) => done(d)),
      ...['2026-12-20', '2026-12-21', '2026-12-22'].map((d) => done(d)),
      done('2026-12-23', 'skipped'),
      ...['2026-12-27', '2026-12-28', '2026-12-29'].map((d) => done(d)),
    ]
    expect(weekStreak(settings(), [], records, today)).toBe(0)
  })

  it('lets a week with nothing planned pass without breaking or counting', () => {
    expect(weekStreak(settings({ training_days: [] }), [], [], today)).toBe(0)
    const records = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => done(d))
    // The program's first week ended before it began here: only the week of the 20th counts.
    expect(weekStreak(settings({ program_start: '2026-12-20', phase_started_on: '2026-12-20' }), [], records, today)).toBe(1)
  })

  it('remembers a day\'s celebration under its own key', () => {
    expect(celebratedKey('2026-12-30')).toBe('skihero.celebrated.2026-12-30')
  })
})
