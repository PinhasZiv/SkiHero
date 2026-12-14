import { describe, expect, it } from 'vitest'
import { minutesOfDayIn } from '../dates'
import { clock, minutesOfField, pickProblem, snoozeTarget, SNOOZE_CHOICES, todaysReminders } from './reminders'

const at = (hour: number, minute = 0) => hour * 60 + minute

describe('clock and minutesOfField', () => {
  it('turn minutes into a time field and back', () => {
    expect(clock(at(9, 5))).toBe('09:05')
    expect(clock(at(23, 59))).toBe('23:59')
    expect(minutesOfField('16:30')).toBe(at(16, 30))
    expect(minutesOfField('7:00')).toBe(at(7))
  })

  it('refuse what is not a time', () => {
    for (const value of ['', '24:00', '12:60', 'soon', '12']) expect(minutesOfField(value), value).toBeNull()
  })
})

describe('pickProblem', () => {
  it('accepts a time later today', () => {
    expect(pickProblem('16:30', at(14))).toBeNull()
  })

  it('asks for a time when the field is empty', () => {
    expect(pickProblem('', at(14))).toBe('noTime')
  })

  it('refuses a time that has passed, or is now', () => {
    expect(pickProblem('13:00', at(14))).toBe('past')
    expect(pickProblem('14:00', at(14))).toBe('past')
  })
})

describe('todaysReminders', () => {
  it('lists the usual day in time order', () => {
    expect(todaysReminders({ reminder_hour: 14, reminder_minute: 0 }, null)).toEqual({
      times: ['09:15', '14:00', '20:00'],
      moved: null,
      evening: true,
    })
  })

  it("shows today's own time in place of the others", () => {
    expect(todaysReminders({ reminder_hour: 14, reminder_minute: 0 }, at(16, 30))).toEqual({
      times: ['16:30', '20:00'],
      moved: '16:30',
      evening: true,
    })
    expect(todaysReminders({ reminder_hour: null, reminder_minute: 0 }, at(21))).toEqual({
      times: ['21:00'],
      moved: '21:00',
      evening: false,
    })
  })
})

describe('the quick snooze choices', () => {
  it('are half an hour, an hour and two hours, and stop at the end of the day', () => {
    expect([...SNOOZE_CHOICES]).toEqual([30, 60, 120])
    expect(SNOOZE_CHOICES.map((m) => snoozeTarget(at(22, 30), m))).toEqual([at(23), at(23, 30), null])
  })
})

describe('minutesOfDayIn', () => {
  it("reads the clock in the person's own timezone", () => {
    const instant = new Date('2026-12-14T10:15:00Z')
    expect(minutesOfDayIn('Asia/Jerusalem', instant)).toBe(at(12, 15))
    expect(minutesOfDayIn('UTC', instant)).toBe(at(10, 15))
  })

  it('reads midnight as 0', () => {
    expect(minutesOfDayIn('UTC', new Date('2026-12-14T00:00:00Z'))).toBe(0)
  })

  it('falls back to the device clock for an unknown timezone', () => {
    expect(() => minutesOfDayIn('Not/AZone')).not.toThrow()
  })
})
