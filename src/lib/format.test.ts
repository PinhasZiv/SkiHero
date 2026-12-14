import { describe, expect, it } from 'vitest'
import { days, formatDate, formatTime, relativeDay, weekdayName, weekdayShort } from './format'

describe('days', () => {
  it('uses the Hebrew dual form for two, and plain plurals in English', () => {
    expect(days(1, 'he')).toBe('יום')
    expect(days(2, 'he')).toBe('יומיים')
    expect(days(3, 'he')).toBe('3 ימים')
    expect(days(1, 'en')).toBe('1 day')
    expect(days(-4, 'en')).toBe('4 days')
  })
})

describe('relativeDay', () => {
  const today = '2026-12-14'
  it('names the near days in both languages', () => {
    expect(relativeDay('2026-12-14', today, 'he')).toBe('היום')
    expect(relativeDay('2026-12-15', today, 'he')).toBe('מחר')
    expect(relativeDay('2026-12-16', today, 'he')).toBe('מחרתיים')
    expect(relativeDay('2026-12-13', today, 'he')).toBe('אתמול')
    expect(relativeDay('2026-12-15', today, 'en')).toBe('tomorrow')
    expect(relativeDay('2026-12-13', today, 'en')).toBe('yesterday')
  })

  it('counts the further ones', () => {
    expect(relativeDay('2026-12-19', today, 'he')).toBe('בעוד 5 ימים')
    expect(relativeDay('2026-12-12', today, 'he')).toBe('לפני יומיים')
    expect(relativeDay('2026-12-19', today, 'en')).toBe('in 5 days')
    expect(relativeDay('2026-12-11', today, 'en')).toBe('3 days ago')
  })
})

describe('formatDate', () => {
  it('shows the weekday and the date, never shifted by the device timezone', () => {
    expect(formatDate('2026-09-03', 'he')).toBe('יום ה׳, 3 בספט׳')
    expect(formatDate('2026-09-03', 'en')).toBe('Thu 3 Sept')
  })
})

describe('formatTime', () => {
  it('zero-pads hours and minutes', () => {
    expect(formatTime(7, 5)).toBe('07:05')
    expect(formatTime(20, 0)).toBe('20:00')
  })
})

describe('weekdayShort', () => {
  it('gives a short label for every day of the week, in both languages', () => {
    expect(weekdayShort(0, 'en')).toBe('Sun')
    expect(weekdayShort(6, 'en')).toBe('Sat')
    expect(weekdayShort(1, 'he')).toBe('ב׳')
  })
})

describe('weekdayName', () => {
  it('gives the full name, Sunday first', () => {
    expect(weekdayName(0, 'en')).toBe('Sunday')
    expect(weekdayName(6, 'he')).toBe('שבת')
  })
})
