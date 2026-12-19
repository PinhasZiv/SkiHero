import { describe, expect, it } from 'vitest'
import { composeTripReminder, inTrip, TRIP_EVENING_MINUTES, TRIP_MORNING_MINUTES, tripReminderDue } from './tripReminders.ts'

const base = { enabled: true, goalDate: '2027-02-28', returnDate: '2027-03-07', windowMinutes: 15, checked: false }

describe('the ski week', () => {
  it('runs from the flight to the day before the return, and only with a return date', () => {
    expect(inTrip('2027-02-28', '2027-03-07', '2027-02-27')).toBe(false)
    expect(inTrip('2027-02-28', '2027-03-07', '2027-02-28')).toBe(true)
    expect(inTrip('2027-02-28', '2027-03-07', '2027-03-06')).toBe(true)
    expect(inTrip('2027-02-28', '2027-03-07', '2027-03-07')).toBe(false)
    expect(inTrip('2027-02-28', null, '2027-03-01')).toBe(false)
  })

  it('reminds of the warm-up in the morning and the knee check in the evening', () => {
    expect(tripReminderDue({ ...base, localDate: '2027-03-01', localMinutes: TRIP_MORNING_MINUTES })).toBe('trip_morning')
    expect(tripReminderDue({ ...base, localDate: '2027-03-01', localMinutes: TRIP_EVENING_MINUTES + 5 })).toBe('trip_evening')
    expect(tripReminderDue({ ...base, localDate: '2027-03-01', localMinutes: 12 * 60 })).toBeNull()
  })

  it('skips the evening reminder once the check is saved, and everything outside the trip or when off', () => {
    expect(tripReminderDue({ ...base, checked: true, localDate: '2027-03-01', localMinutes: TRIP_EVENING_MINUTES })).toBeNull()
    expect(tripReminderDue({ ...base, localDate: '2027-03-07', localMinutes: TRIP_MORNING_MINUTES })).toBeNull()
    expect(tripReminderDue({ ...base, enabled: false, localDate: '2027-03-01', localMinutes: TRIP_MORNING_MINUTES })).toBeNull()
  })

  it('words both reminders in both languages', () => {
    expect(composeTripReminder('trip_morning', 'he').body).toContain('8 דקות')
    expect(composeTripReminder('trip_evening', 'en').title).toMatch(/knee/)
  })
})
