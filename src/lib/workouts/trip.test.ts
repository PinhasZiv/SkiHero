import { describe, expect, it } from 'vitest'
import { showsTripSummary, skiLight, tripDay, tripSummary } from './trip'

const trip = { goal_date: '2027-02-28', return_date: '2027-03-07' }
const check = (ski_on: string, pain: number, more: Partial<{ new_swelling: boolean; gave_way: boolean }> = {}) => ({
  ski_on,
  pain,
  new_swelling: false,
  gave_way: false,
  ...more,
})

describe('the ski week in the app', () => {
  it('counts the trip\'s days from the flight to the day before the return', () => {
    expect(tripDay(trip, '2027-02-27')).toBeNull()
    expect(tripDay(trip, '2027-02-28')).toEqual({ day: 1, days: 7 })
    expect(tripDay(trip, '2027-03-06')).toEqual({ day: 7, days: 7 })
    expect(tripDay(trip, '2027-03-07')).toBeNull()
    expect(tripDay({ goal_date: '2027-02-28', return_date: null }, '2027-03-01')).toBeNull()
  })

  it('shows the summary for two weeks after the return', () => {
    expect(showsTripSummary(trip, '2027-03-06')).toBe(false)
    expect(showsTripSummary(trip, '2027-03-07')).toBe(true)
    expect(showsTripSummary(trip, '2027-03-20')).toBe(true)
    expect(showsTripSummary(trip, '2027-03-21')).toBe(false)
  })

  it('lights an end-of-day check like a session\'s', () => {
    expect(skiLight(check('2027-03-01', 1))).toBe('green')
    expect(skiLight(check('2027-03-01', 3))).toBe('yellow')
    expect(skiLight(check('2027-03-01', 2, { new_swelling: true }))).toBe('red')
    expect(skiLight(check('2027-03-01', 5))).toBe('red')
  })

  it('sums up the trip from its own days only', () => {
    expect(tripSummary(trip, [check('2027-02-28', 1), check('2027-03-01', 3), check('2027-03-02', 2, { gave_way: true }), check('2027-03-08', 9)])).toEqual({
      days: 7,
      checks: 3,
      avgPain: 2,
      maxPain: 3,
      alertDays: 2,
    })
    expect(tripSummary({ goal_date: '2027-02-28', return_date: null }, [])).toBeNull()
  })
})
