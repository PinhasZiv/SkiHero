import { describe, expect, it } from 'vitest'
import { daysBetween } from '../dates'
import {
  WEEK_SHAPES,
  assessCheckIn,
  daysToGoal,
  expectedPhase,
  MIN_PHASE_DAYS,
  phaseStarts,
  TAPER_DAYS,
  planWeek,
  planWeekWithHistory,
  sessionOn,
  trainingDaysAfterMisses,
  shouldAddLoad,
  shouldTalkToDoctor,
  weekStart,
  type DayRecord,
  type WeekPlanInput,
} from './schedule'

// 2026-12-13 is a Sunday.
const SUN = '2026-12-13'
const MON = '2026-12-14'
const TUE = '2026-12-15'
const WED = '2026-12-16'
const THU = '2026-12-17'
const FRI = '2026-12-18'
const SAT = '2026-12-19'
const SUN_TO_THU = [0, 1, 2, 3, 4]

function week(overrides: Partial<WeekPlanInput> = {}): (string | null)[] {
  const plan = planWeek({
    date: WED,
    shape: WEEK_SHAPES[2],
    trainingDays: SUN_TO_THU,
    climbDates: [],
    ...overrides,
  })
  return plan.days.map((day) => day.session)
}

describe('weekStart', () => {
  it('goes back to the Sunday of the same week', () => {
    expect(weekStart(SUN)).toBe(SUN)
    expect(weekStart(WED)).toBe(SUN)
    expect(weekStart(SAT)).toBe(SUN)
  })
})

describe('planWeek', () => {
  it('lays out A D B D C over Sunday to Thursday, resting on the weekend', () => {
    expect(week()).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('never puts strength on two days in a row', () => {
    for (const climb of [[], [SUN], [TUE], [THU], [SUN, TUE]]) {
      const days = week({ climbDates: climb })
      for (let i = 1; i < days.length; i += 1) {
        const strength = (s: string | null) => s === 'A' || s === 'B' || s === 'C'
        expect(strength(days[i - 1]) && strength(days[i]), `climbs ${climb.join(',')}`).toBe(false)
      }
    }
  })

  it('turns a climbing strength day into balance and moves strength on', () => {
    // Tuesday's B moves to Wednesday; Thursday follows strength, so it is
    // balance, and C finds no day left in the week.
    const plan = planWeek({ date: WED, shape: WEEK_SHAPES[2], trainingDays: SUN_TO_THU, climbDates: [TUE] })
    expect(plan.days.map((d) => d.session)).toEqual(['A', 'D', 'D', 'B', null, null, null])
    expect(plan.unplaced).toEqual(['C'])
    expect(plan.days[2].climbing).toBe(true)
  })

  it('gives a climbing day balance even beyond the weekly count', () => {
    const days = week({ climbDates: [SUN, THU] })
    expect(days[0]).toBe('D')
    expect(days[4]).toBe('D')
  })

  it('uses Friday when it is a training day and a session is left over', () => {
    const plan = planWeek({
      date: WED,
      shape: WEEK_SHAPES[2],
      trainingDays: [0, 1, 2, 3, 4, 5],
      climbDates: [TUE],
    })
    expect(plan.days.map((d) => d.session)).toEqual(['A', 'D', 'D', 'B', null, 'C', null])
    expect(plan.unplaced).toEqual([])
  })

  it('only trains on the chosen days', () => {
    expect(week({ trainingDays: [0, 2, 4] })).toEqual(['A', null, 'B', null, 'C', null, null])
  })

  it('has two light sessions and no balance in the taper week, even on a climbing day', () => {
    expect(week({ shape: WEEK_SHAPES[5] })).toEqual(['A', null, 'B', null, null, null, null])
    expect(week({ shape: WEEK_SHAPES[5], climbDates: [SUN] })).toEqual([null, 'A', null, 'B', null, null, null])
  })

  it('plans the same week whichever day of it is asked about', () => {
    const fromSun = planWeek({ date: SUN, shape: WEEK_SHAPES[1], trainingDays: SUN_TO_THU, climbDates: [] })
    const fromSat = planWeek({ date: SAT, shape: WEEK_SHAPES[1], trainingDays: SUN_TO_THU, climbDates: [] })
    expect(fromSat).toEqual(fromSun)
  })

  it('ignores climbs from other weeks', () => {
    expect(week({ climbDates: ['2026-12-08', '2026-12-22'] })).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })
})

describe('sessionOn', () => {
  const base = { shape: WEEK_SHAPES[1], trainingDays: SUN_TO_THU, climbDates: [] as string[] }
  it('returns the session for that one day', () => {
    expect(sessionOn({ ...base, date: SUN })).toBe('A')
    expect(sessionOn({ ...base, date: MON })).toBe('D')
    expect(sessionOn({ ...base, date: THU })).toBe('C')
    expect(sessionOn({ ...base, date: FRI })).toBeNull()
  })
})

describe('a missed session moves to the next free day', () => {
  const base = { shape: WEEK_SHAPES[1], trainingDays: SUN_TO_THU, climbDates: [] as string[] }
  const done = (...dates: string[]): DayRecord[] => dates.map((date) => ({ date, status: 'done' }))
  const plan = (date: string, today: string, records: DayRecord[], programStart = '2026-12-01') =>
    planWeekWithHistory({ ...base, date }, { today, programStart, records }).days.map((day) => day.session)

  it('keeps the week as it is when every past session was done', () => {
    expect(plan(WED, WED, done(SUN, MON, TUE))).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('moves a missed Sunday to Monday and shifts the rest of the week by a day', () => {
    expect(plan(MON, MON, [])).toEqual([null, 'A', 'D', 'B', 'D', 'C', null])
    expect(trainingDaysAfterMisses({ ...base, date: MON }, { today: MON, programStart: '2026-12-01', records: [] })).toEqual([
      1, 2, 3, 4, 5,
    ])
  })

  it('counts a skip as missed, and a partial session as done', () => {
    expect(plan(MON, MON, [{ date: SUN, status: 'skipped' }])).toEqual([null, 'A', 'D', 'B', 'D', 'C', null])
    expect(plan(MON, MON, [{ date: SUN, status: 'partial' }])).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('moves a missed Thursday to Friday', () => {
    expect(plan(FRI, FRI, done(SUN, MON, TUE, WED))).toEqual(['A', 'D', 'B', 'D', null, 'C', null])
  })

  it('keeps moving when the moved session is missed too', () => {
    expect(plan(TUE, TUE, [])).toEqual([null, null, 'A', 'D', 'B', 'D', 'C'])
  })

  it('drops a miss with no free day left this week, and starts the next week fresh', () => {
    const everyDay = { ...base, trainingDays: [0, 1, 2, 3, 4, 5, 6] }
    const days = planWeekWithHistory({ ...everyDay, date: MON }, { today: MON, programStart: '2026-12-01', records: [] })
    expect(days.days.map((day) => day.session)).toEqual([null, 'A', 'D', 'B', 'D', 'C', null])
    // Saturday missed: the week after begins with its own A, untouched.
    const nextSunday = '2026-12-20'
    expect(plan(nextSunday, nextSunday, done(SUN, MON, TUE, WED, THU))).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('never counts today, a later day, or a day before the program began as missed', () => {
    expect(plan(SUN, SUN, [])).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
    expect(plan(THU, MON, [])).toEqual([null, 'A', 'D', 'B', 'D', 'C', null])
    expect(plan(WED, WED, done(TUE), TUE)).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })

  it('leaves a missed rest day alone', () => {
    expect(plan(SAT, SAT, done(SUN, MON, TUE, WED, THU))).toEqual(['A', 'D', 'B', 'D', 'C', null, null])
  })
})

describe('assessCheckIn', () => {
  it('accepts mild pain up to 3 out of 10', () => {
    expect(assessCheckIn({ pain: 0, newSwelling: false, gaveWay: false })).toBe('ok')
    expect(assessCheckIn({ pain: 3, newSwelling: false, gaveWay: false })).toBe('ok')
  })

  it('says stop for pain above 3, new swelling or the knee giving way', () => {
    expect(assessCheckIn({ pain: 4, newSwelling: false, gaveWay: false })).toBe('stop')
    expect(assessCheckIn({ pain: 0, newSwelling: true, gaveWay: false })).toBe('stop')
    expect(assessCheckIn({ pain: 0, newSwelling: false, gaveWay: true })).toBe('stop')
  })
})

describe('shouldAddLoad', () => {
  it('adds weight only with two or more reps left', () => {
    expect(shouldAddLoad(null)).toBe(false)
    expect(shouldAddLoad(1)).toBe(false)
    expect(shouldAddLoad(2)).toBe(true)
    expect(shouldAddLoad(4)).toBe(true)
  })
})

describe('the phase calendar', () => {
  const start = '2026-12-14'
  const goal = '2027-02-28'

  it('counts phases 3 to 5 back from the flight, with a 10-day taper', () => {
    expect(phaseStarts(start, goal)).toEqual({
      1: '2026-12-14',
      2: '2026-12-21',
      3: '2027-01-14',
      4: '2027-02-04',
      5: '2027-02-18',
    })
    expect(expectedPhase(start, goal, '2026-12-20')).toBe(1)
    expect(expectedPhase(start, goal, '2026-12-21')).toBe(2)
    expect(expectedPhase(start, goal, '2027-01-13')).toBe(2)
    expect(expectedPhase(start, goal, '2027-01-14')).toBe(3)
    expect(expectedPhase(start, goal, '2027-02-04')).toBe(4)
    expect(expectedPhase(start, goal, '2027-02-18')).toBe(5)
  })

  it('moves with the flight, and the taper stays 10 days', () => {
    const later = phaseStarts(start, '2027-03-07')
    expect(later[3]).toBe('2027-01-21')
    expect(later[5]).toBe('2027-02-25')
    expect(daysBetween(later[5], '2027-03-07')).toBe(TAPER_DAYS)
  })

  it('in a short program, shortens phase 3 to its minimum so phase 2 keeps two weeks', () => {
    const short = phaseStarts(start, '2027-02-15')
    expect(short[2]).toBe('2026-12-21')
    expect(short[3]).toBe('2027-01-04')
    expect(daysBetween(short[3], short[4])).toBeGreaterThanOrEqual(MIN_PHASE_DAYS[3])
    expect(daysBetween(short[5], '2027-02-15')).toBe(TAPER_DAYS)
  })

  it('with no room for both minimums, phases 2 and 3 share what there is', () => {
    const short = phaseStarts(start, '2027-02-01')
    expect(short[2]).toBe('2026-12-21')
    expect(short[3]).toBe('2026-12-30')
    expect(short[4]).toBe('2027-01-08')
    expect(daysBetween(short[5], '2027-02-01')).toBe(TAPER_DAYS)
  })

  it('in a very short program, keeps the order and the taper', () => {
    const tiny = phaseStarts(start, '2026-12-30')
    expect(tiny[5]).toBe('2026-12-20')
    for (const phase of [2, 3, 4] as const) expect(tiny[phase] <= tiny[(phase + 1) as 3 | 4 | 5]).toBe(true)
    expect(tiny[2] >= start).toBe(true)
  })

  it('in a long program, gives the extra time to phase 2', () => {
    const long = phaseStarts(start, '2027-05-01')
    expect(long[2]).toBe('2026-12-21')
    expect(long[3]).toBe('2027-03-17')
    expect(long[4]).toBe('2027-04-07')
  })

  it('pushes later phases back when a phase runs late, never the taper', () => {
    // Still in phase 2 on 20 January: phase 3 from tomorrow, phase 4 after its two weeks.
    const late = phaseStarts(start, goal, { phase: 2, today: '2027-01-20' })
    expect(late[3]).toBe('2027-01-21')
    expect(late[4]).toBe('2027-02-04')
    expect(late[5]).toBe('2027-02-18')
    const later = phaseStarts(start, goal, { phase: 2, today: '2027-01-27' })
    expect(later[3]).toBe('2027-01-28')
    expect(later[4]).toBe('2027-02-11')
    expect(later[5]).toBe('2027-02-18')
    // On time: nothing moves.
    expect(phaseStarts(start, goal, { phase: 2, today: '2027-01-10' })).toEqual(phaseStarts(start, goal))
  })

  it('flags a doctor talk 8 days after phase 4 should have started, if it has not', () => {
    expect(shouldTalkToDoctor(start, goal, '2027-02-11', 3)).toBe(false)
    expect(shouldTalkToDoctor(start, goal, '2027-02-12', 3)).toBe(true)
    expect(shouldTalkToDoctor(start, goal, '2027-02-12', 4)).toBe(false)
  })

  it('counts days to the target date and stops at zero', () => {
    expect(daysToGoal('2026-12-14', '2027-02-28')).toBe(76)
    expect(daysToGoal('2027-02-28', '2027-02-28')).toBe(0)
    expect(daysToGoal('2027-03-02', '2027-02-28')).toBe(0)
  })
})
