import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, todayIn } from './dates'

describe('date arithmetic', () => {
  it('counts whole days between dates', () => {
    expect(daysBetween('2026-03-01', '2026-03-08')).toBe(7)
    expect(daysBetween('2026-03-08', '2026-03-01')).toBe(-7)
    expect(daysBetween('2026-03-01', '2026-03-01')).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    expect(daysBetween('2026-12-28', '2027-01-04')).toBe(7)
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('handles leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
  })

  it('is not thrown off by a daylight-saving change', () => {
    // Israel moves its clocks forward in late March.
    expect(addDays('2026-03-26', 2)).toBe('2026-03-28')
    expect(daysBetween('2026-03-26', '2026-03-28')).toBe(2)
  })
})

describe('todayIn', () => {
  it('reads the local date in a named timezone - the day rolls over at local midnight', () => {
    const instant = new Date('2026-06-01T22:30:00Z')
    expect(todayIn('Asia/Jerusalem', instant)).toBe('2026-06-02')
    expect(todayIn('UTC', instant)).toBe('2026-06-01')
    expect(todayIn('Asia/Jerusalem', new Date('2026-06-01T20:59:00Z'))).toBe('2026-06-01')
    expect(todayIn('Asia/Jerusalem', new Date('2026-06-01T21:00:00Z'))).toBe('2026-06-02')
  })

  it('falls back to the device timezone for a name it does not know, instead of throwing', () => {
    expect(todayIn('Not/AZone', new Date('2026-06-01T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
