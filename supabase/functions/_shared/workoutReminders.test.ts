import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  composeWorkoutReminder,
  plannedSession,
  reminderSchedule,
  snoozeTarget,
  workoutReminderDue,
  type WorkoutReminderInput,
  type WorkoutReminderSettings,
} from './workoutReminders'

// 2026-12-13 is a Sunday. The default week is A D B D C, Sunday to Thursday.
const settings = (overrides: Partial<WorkoutReminderSettings> = {}): WorkoutReminderSettings => ({
  enabled: true,
  program_start: '2026-12-13',
  goal_date: '2027-02-28',
  phase: 1,
  reminder_hour: 7,
  reminder_minute: 30,
  training_days: [0, 1, 2, 3, 4],
  ...overrides,
})

const at = (hour: number, minute = 0) => hour * 60 + minute

const input = (overrides: Partial<WorkoutReminderInput> = {}): WorkoutReminderInput => ({
  settings: settings(),
  climbDates: [],
  logged: false,
  records: [],
  localDate: '2026-12-13',
  localMinutes: at(7, 30),
  windowMinutes: 60,
  ...overrides,
})

describe('workoutReminderDue', () => {
  it('sends the start reminder at the time they picked, with the day session', () => {
    expect(workoutReminderDue(input())).toEqual({ slot: 'start', session: 'A' })
    expect(workoutReminderDue(input({ localMinutes: at(8, 29) }))).toEqual({ slot: 'start', session: 'A' })
  })

  it('sends nothing before that time or once the window has passed', () => {
    expect(workoutReminderDue(input({ localMinutes: at(7, 29) }))).toBeNull()
    expect(workoutReminderDue(input({ localMinutes: at(8, 30) }))).toBeNull()
    expect(workoutReminderDue(input({ localMinutes: at(12) }))).toBeNull()
  })

  it('sends the evening reminder at 20:00 when nothing is logged yet', () => {
    expect(workoutReminderDue(input({ localMinutes: at(20) }))).toEqual({ slot: 'evening', session: 'A' })
    expect(workoutReminderDue(input({ localMinutes: at(20, 59) }))).toEqual({ slot: 'evening', session: 'A' })
    expect(workoutReminderDue(input({ localMinutes: at(21) }))).toBeNull()
  })

  it('sends nothing once the day is logged, whether done, partial or skipped', () => {
    expect(workoutReminderDue(input({ logged: true }))).toBeNull()
    expect(workoutReminderDue(input({ logged: true, localMinutes: at(20) }))).toBeNull()
  })

  it('skips the evening one when their own time is close to it, but keeps their own', () => {
    const late = settings({ reminder_hour: 18, reminder_minute: 30 })
    expect(workoutReminderDue(input({ settings: late, localMinutes: at(18, 30) }))).toEqual({ slot: 'start', session: 'A' })
    expect(workoutReminderDue(input({ settings: late, localMinutes: at(20) }))).toBeNull()
    const sixPm = settings({ reminder_hour: 18, reminder_minute: 0 })
    expect(workoutReminderDue(input({ settings: sixPm, localMinutes: at(20) }))).toEqual({ slot: 'evening', session: 'A' })
  })

  it('sends the fixed 9:15 reminder too, on top of their own time', () => {
    expect(workoutReminderDue(input({ localMinutes: at(9, 15) }))).toEqual({ slot: 'fixed', session: 'A' })
    expect(workoutReminderDue(input({ localMinutes: at(10, 14) }))).toEqual({ slot: 'fixed', session: 'A' })
    expect(workoutReminderDue(input({ localMinutes: at(9, 14) }))).toBeNull()
    expect(workoutReminderDue(input({ localMinutes: at(10, 15) }))).toBeNull()
    expect(workoutReminderDue(input({ logged: true, localMinutes: at(9, 15) }))).toBeNull()
  })

  it('leaves the fixed one out when their own time is within an hour of 9:15', () => {
    const nine = settings({ reminder_hour: 9, reminder_minute: 0 })
    expect(workoutReminderDue(input({ settings: nine, localMinutes: at(9, 15) }))).toEqual({ slot: 'start', session: 'A' })
    expect(workoutReminderDue(input({ settings: nine, localMinutes: at(10) }))).toBeNull()
    const ten = settings({ reminder_hour: 10, reminder_minute: 0 })
    expect(workoutReminderDue(input({ settings: ten, localMinutes: at(9, 15) }))).toBeNull()
    expect(workoutReminderDue(input({ settings: ten, localMinutes: at(10) }))).toEqual({ slot: 'start', session: 'A' })
    const eleven = settings({ reminder_hour: 11, reminder_minute: 0 })
    expect(workoutReminderDue(input({ settings: eleven, localMinutes: at(9, 15) }))).toEqual({ slot: 'fixed', session: 'A' })
  })

  it('with no time picked, still sends the 9:15 and 20:00 reminders', () => {
    const none = settings({ reminder_hour: null })
    expect(workoutReminderDue(input({ settings: none, localMinutes: at(7, 30) }))).toBeNull()
    expect(workoutReminderDue(input({ settings: none, localMinutes: at(9, 15) }))).toEqual({ slot: 'fixed', session: 'A' })
    expect(workoutReminderDue(input({ settings: none, localMinutes: at(20) }))).toEqual({ slot: 'evening', session: 'A' })
  })

  it('reminds on the day a missed session moved to', () => {
    // Sunday's A was missed, so Monday holds A and Friday becomes a training day.
    expect(workoutReminderDue(input({ localDate: '2026-12-14', localMinutes: at(9, 15) }))).toEqual({
      slot: 'fixed',
      session: 'A',
    })
    const doneThroughWed = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'].map((date) => ({
      date,
      status: 'done' as const,
    }))
    expect(
      workoutReminderDue(input({ localDate: '2026-12-18', localMinutes: at(9, 15), records: doneThroughWed })),
    ).toEqual({ slot: 'fixed', session: 'C' })
    const doneAll = [...doneThroughWed, { date: '2026-12-17', status: 'done' as const }]
    expect(workoutReminderDue(input({ localDate: '2026-12-18', localMinutes: at(9, 15), records: doneAll }))).toBeNull()
  })

  it('sends nothing on a rest day: Friday and Saturday by default, when the week was done', () => {
    const records = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((date) => ({
      date,
      status: 'done' as const,
    }))
    expect(workoutReminderDue(input({ localDate: '2026-12-18', records }))).toBeNull()
    expect(workoutReminderDue(input({ localDate: '2026-12-19', localMinutes: at(20), records }))).toBeNull()
  })

  it('names the balance session on a climbing day', () => {
    const records = [
      { date: '2026-12-13', status: 'done' as const },
      { date: '2026-12-14', status: 'done' as const },
    ]
    expect(workoutReminderDue(input({ localDate: '2026-12-15', climbDates: ['2026-12-15'], records }))).toEqual({
      slot: 'start',
      session: 'D',
    })
  })

  it('sends nothing with the tab switched off, or outside the program dates', () => {
    expect(workoutReminderDue(input({ settings: settings({ enabled: false }) }))).toBeNull()
    expect(workoutReminderDue(input({ localDate: '2026-12-06' }))).toBeNull()
    expect(workoutReminderDue(input({ localDate: '2027-02-28' }))).toBeNull()
  })
})

describe('plannedSession', () => {
  it('follows the same week as the training screen when every session was done', () => {
    const week = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']
    const records = week.map((date) => ({ date, status: 'done' as const }))
    expect(week.map((date) => plannedSession(settings(), [], date, records))).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('moves a missed session the same way the screen does', () => {
    expect(plannedSession(settings(), [], '2026-12-14', [{ date: '2026-12-13', status: 'skipped' }])).toBe('A')
    expect(plannedSession(settings(), [], '2026-12-14', [{ date: '2026-12-13', status: 'done' }])).toBe('D')
  })

  it('ignores a phase outside 1 to 5', () => {
    expect(plannedSession(settings({ phase: 9 }), [], '2026-12-13')).toBeNull()
  })
})

describe('composeWorkoutReminder', () => {
  it('names the session in both languages', () => {
    expect(composeWorkoutReminder({ slot: 'start', session: 'A' }, 'he').title).toBe('האימון של היום: אימון כוח A')
    expect(composeWorkoutReminder({ slot: 'start', session: 'D' }, 'en').title).toBe("Today's session: Balance and mobility")
    expect(composeWorkoutReminder({ slot: 'fixed', session: 'A' }, 'he').title).toBe('האימון של היום: אימון כוח A')
    expect(composeWorkoutReminder({ slot: 'evening', session: 'B' }, 'he')).toEqual({
      title: 'האימון של היום עוד לא סומן',
      body: 'אימון כוח B. אם עשית אותו או דילגת, אפשר לסמן את זה עכשיו.',
    })
  })

  it('carries no medical detail and no link', () => {
    for (const slot of ['fixed', 'start', 'evening'] as const) {
      for (const language of ['he', 'en'] as const) {
        const { title, body } = composeWorkoutReminder({ slot, session: 'C' }, language)
        expect(`${title} ${body}`).not.toMatch(/https?:|MRI|ACL|menisc|כאב|pain/i)
      }
    }
  })
})

describe('send-reminders wiring', () => {
  const source = readFileSync(join(import.meta.dirname ?? __dirname, '..', 'send-reminders', 'index.ts'), 'utf8')

  it('claims each workout reminder in its own log before sending', () => {
    const claim = source.indexOf(".from('workout_reminder_log')")
    expect(claim).toBeGreaterThan(-1)
    expect(source.indexOf('workoutReminderDue(')).toBeLessThan(claim)
    // The push for the workout comes after the claim, never before it.
    expect(source.indexOf("tab: 'workouts'")).toBeGreaterThan(claim)
  })

  it('looks at everyone who switched the tab on, with or without a time of their own', () => {
    expect(source).toMatch(/from\('workout_settings'\)[\s\S]{0,200}\.eq\('enabled', true\)/)
    expect(source).not.toMatch(/\.not\('reminder_hour', 'is', null\)/)
  })

  it('passes this week\'s log in, so a missed session moves the same way as on the screen', () => {
    expect(source).toMatch(/\.select\('user_id, session_on, status'\)/)
    expect(source).toMatch(/workoutReminderDue\(\{[\s\S]{0,600}records:/)
  })
})

describe("today's own reminder time (snooze or another time)", () => {
  const moved = (remindAt: number, sent = false) => ({ remindAt, sent })

  it('goes out once at the chosen time, with the day session', () => {
    expect(workoutReminderDue(input({ override: moved(at(10, 15)), localMinutes: at(10, 16) }))).toEqual({
      slot: 'later',
      session: 'A',
    })
    expect(workoutReminderDue(input({ override: moved(at(10, 15), true), localMinutes: at(10, 16) }))).toBeNull()
  })

  it('replaces the 09:15 and the usual time for the day', () => {
    // The usual time is 07:30 and 09:15 would go out too, but not today.
    expect(workoutReminderDue(input({ override: moved(at(12)), localMinutes: at(7, 31) }))).toBeNull()
    expect(workoutReminderDue(input({ override: moved(at(12)), localMinutes: at(9, 16) }))).toBeNull()
  })

  it('still leaves the evening reminder when the chosen time is early enough', () => {
    expect(workoutReminderDue(input({ override: moved(at(12), true), localMinutes: at(20, 1) }))).toEqual({
      slot: 'evening',
      session: 'A',
    })
    // 19:00 leaves less than two hours, so 20:00 would arrive right after it.
    expect(workoutReminderDue(input({ override: moved(at(19), true), localMinutes: at(20, 1) }))).toBeNull()
  })

  it('sends nothing once the day is logged, or on a rest day', () => {
    expect(workoutReminderDue(input({ override: moved(at(10)), localMinutes: at(10, 1), logged: true }))).toBeNull()
    // 2026-12-18 is a Friday: a rest day once the week's sessions are done.
    const week = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((date) => ({
      date,
      status: 'done' as const,
    }))
    expect(
      workoutReminderDue(input({ override: moved(at(10)), localMinutes: at(10, 1), localDate: '2026-12-18', records: week })),
    ).toBeNull()
  })

  it('without one, the day goes exactly as before', () => {
    expect(workoutReminderDue(input({ override: null }))).toEqual({ slot: 'start', session: 'A' })
  })
})

describe('reminderSchedule', () => {
  it('lists the usual time, 09:15 and 20:00', () => {
    expect(reminderSchedule({ reminder_hour: 14, reminder_minute: 0 })).toEqual([
      { slot: 'start', at: at(14) },
      { slot: 'fixed', at: at(9, 15) },
      { slot: 'evening', at: at(20) },
    ])
  })

  it('leaves out 09:15 near the usual time, and 20:00 after a late one', () => {
    expect(reminderSchedule({ reminder_hour: 9, reminder_minute: 0 }).map((r) => r.slot)).toEqual(['start', 'evening'])
    expect(reminderSchedule({ reminder_hour: 19, reminder_minute: 0 }).map((r) => r.slot)).toEqual(['start', 'fixed'])
    expect(reminderSchedule({ reminder_hour: null, reminder_minute: 0 }).map((r) => r.slot)).toEqual(['fixed', 'evening'])
  })

  it("puts today's own time in place of the others", () => {
    expect(reminderSchedule({ reminder_hour: 14, reminder_minute: 0 }, { remindAt: at(16, 30) })).toEqual([
      { slot: 'later', at: at(16, 30) },
      { slot: 'evening', at: at(20) },
    ])
    expect(reminderSchedule({ reminder_hour: 14, reminder_minute: 0 }, { remindAt: at(21) })).toEqual([
      { slot: 'later', at: at(21) },
    ])
  })
})

describe('snoozeTarget', () => {
  it('moves the reminder later within the day', () => {
    expect(snoozeTarget(at(9, 15), 60)).toBe(at(10, 15))
    expect(snoozeTarget(at(22, 59), 60)).toBe(at(23, 59))
  })

  it('refuses to run past midnight', () => {
    expect(snoozeTarget(at(23, 30), 60)).toBeNull()
  })
})

describe('composeWorkoutReminder for a moved reminder', () => {
  it('reads like the day reminder', () => {
    expect(composeWorkoutReminder({ slot: 'later', session: 'B' }, 'he').title).toBe('האימון של היום: אימון כוח B')
    expect(composeWorkoutReminder({ slot: 'later', session: 'B' }, 'en').title).toBe("Today's session: Strength B")
  })
})
