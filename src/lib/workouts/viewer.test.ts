import { describe, expect, it } from 'vitest'
import { addDays } from '../dates'
import type { WorkoutSettings } from './today'
import { isLaterWeek, phaseCalendar, phaseOn, phaseSessions, typicalWeek } from './viewer'

// 2026-12-13 is a Sunday.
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

describe('phaseOn', () => {
  const today = '2026-12-16'

  it('keeps the current phase from its start up to today, and for later days before the calendar moves on', () => {
    expect(phaseOn(settings(), today, today)).toEqual({ phase: 1, estimated: false })
    expect(phaseOn(settings(), '2026-12-19', today)).toEqual({ phase: 1, estimated: false })
  })

  it('gives a later day the phase the calendar expects by then, marked as an estimate', () => {
    expect(phaseOn(settings(), '2026-12-20', today)).toEqual({ phase: 2, estimated: true })
    expect(phaseOn(settings(), '2027-01-21', today)).toEqual({ phase: 3, estimated: true })
    expect(phaseOn(settings(), '2027-02-25', today)).toEqual({ phase: 5, estimated: true })
  })

  it('never puts a later day behind the phase the person already reached', () => {
    const ahead = settings({ phase: 3, phase_started_on: '2026-12-15' })
    expect(phaseOn(ahead, '2026-12-28', today)).toEqual({ phase: 3, estimated: false })
  })

  it('gives a day before the current phase began the phase the calendar had then', () => {
    const later = settings({ phase: 2, phase_started_on: '2026-12-20' })
    expect(phaseOn(later, '2026-12-14', '2026-12-22')).toEqual({ phase: 1, estimated: true })
    expect(phaseOn(later, '2026-12-21', '2026-12-22')).toEqual({ phase: 2, estimated: false })
  })
})

describe('isLaterWeek', () => {
  it('is true only from the next Sunday on', () => {
    expect(isLaterWeek('2026-12-19', '2026-12-16')).toBe(false)
    expect(isLaterWeek('2026-12-20', '2026-12-16')).toBe(true)
    expect(isLaterWeek('2026-12-10', '2026-12-16')).toBe(false)
  })
})

describe('phaseCalendar', () => {
  it('counts the phases back from the goal, the taper the last 10 days', () => {
    // Goal 7 March: phase 3 from 45 days before, phase 4 from 24, the taper from 10.
    expect(phaseCalendar(settings())).toEqual([
      { phase: 1, from: '2026-12-13', to: '2026-12-19', current: true },
      { phase: 2, from: '2026-12-20', to: '2027-01-20', current: false },
      { phase: 3, from: '2027-01-21', to: '2027-02-10', current: false },
      { phase: 4, from: '2027-02-11', to: '2027-02-24', current: false },
      { phase: 5, from: '2027-02-25', to: '2027-03-06', current: false },
    ])
  })

  it('keeps the taper in a short program and leaves out phases with no days', () => {
    const short = phaseCalendar(settings({ goal_date: '2027-01-20', phase: 2 }))
    expect(short.at(-1)).toEqual({ phase: 5, from: '2027-01-10', to: '2027-01-19', current: false })
    expect(short.find((span) => span.phase === 2)?.current).toBe(true)
    for (let i = 1; i < short.length; i += 1) expect(short[i].from).toBe(addDays(short[i - 1].to, 1))
  })

  it('moves the later phases when the current one runs late', () => {
    const late = phaseCalendar(settings({ phase: 2 }), '2027-01-25')
    expect(late.find((span) => span.phase === 3)?.from).toBe('2027-01-26')
    expect(late.find((span) => span.phase === 5)?.from).toBe('2027-02-25')
  })
})

describe('phaseSessions and typicalWeek', () => {
  it('lists the sessions each phase uses', () => {
    expect(phaseSessions(1)).toEqual(['A', 'B', 'C', 'D'])
    expect(phaseSessions(5)).toEqual(['A', 'B'])
  })

  it('shows a usual week on the person\'s own training days', () => {
    expect(typicalWeek(2, [0, 1, 2, 3, 4])).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
    expect(typicalWeek(5, [0, 1, 2, 3, 4])).toEqual(['A', null, 'B', null, null, null, null])
    expect(typicalWeek(2, [0, 2, 4])).toEqual(['A', null, 'B', null, 'C', null, null])
  })
})
