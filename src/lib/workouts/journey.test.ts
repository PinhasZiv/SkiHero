import { describe, expect, it } from 'vitest'
import { journeyPoint, STATIONS } from './journey'
import type { WorkoutSettings } from './today'

const settings = (overrides: Partial<WorkoutSettings> = {}): WorkoutSettings => ({
  user_id: 'u1',
  enabled: true,
  program_start: '2026-12-14',
  goal_date: '2027-02-28',
  phase: 1,
  phase_started_on: '2026-12-14',
  jumps_cleared: false,
  reminder_hour: null,
  reminder_minute: 0,
  training_days: [0, 1, 2, 3, 4],
  ...overrides,
})

describe('journeyPoint', () => {
  it('starts at the first station on the first day', () => {
    expect(journeyPoint(settings(), '2026-12-14')).toMatchObject({ phase: 1, within: 0, x: STATIONS[0][0], y: STATIONS[0][1] })
  })

  it('moves along the current phase with its days', () => {
    // Phase 1 runs 14 to 20 December: day 4 of 7.
    const point = journeyPoint(settings(), '2026-12-17')
    expect(point.within).toBeCloseTo(3 / 7)
    expect(point.x).toBeGreaterThan(STATIONS[0][0])
    expect(point.x).toBeLessThan(STATIONS[1][0])
  })

  it('stays short of the next station while the phase has not moved on', () => {
    const late = journeyPoint(settings(), '2027-01-05')
    expect(late.phase).toBe(1)
    expect(late.within).toBeLessThan(1)
    expect(late.x).toBeLessThan(STATIONS[1][0])
  })

  it('follows the person\'s own phase, not the calendar\'s', () => {
    const ahead = journeyPoint(settings({ phase: 3, phase_started_on: '2027-01-10' }), '2027-01-14')
    expect(ahead.phase).toBe(3)
    expect(ahead.x).toBeGreaterThanOrEqual(STATIONS[2][0])
  })
})
