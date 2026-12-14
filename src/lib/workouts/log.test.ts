import { describe, expect, it } from 'vitest'
import { doneExercises, groupLog, kneeSummary, logTotals } from './log'
import type { WorkoutSession } from './today'

const session = (overrides: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: 's1',
  session_on: '2026-12-14',
  session_kind: 'A',
  phase: 1,
  status: 'done',
  pain: 1,
  new_swelling: false,
  gave_way: false,
  note: null,
  ...overrides,
})

describe('kneeSummary', () => {
  it('reads the check-in of a finished session', () => {
    expect(kneeSummary(session({ pain: 2, note: 'קצת נוקשה' }))).toEqual({
      pain: 2,
      newSwelling: false,
      gaveWay: false,
      note: 'קצת נוקשה',
      warning: false,
    })
  })

  it('marks the plan stop signs as a warning', () => {
    expect(kneeSummary(session({ pain: 4 }))?.warning).toBe(true)
    expect(kneeSummary(session({ new_swelling: true }))?.warning).toBe(true)
    expect(kneeSummary(session({ gave_way: true }))?.warning).toBe(true)
  })

  it('has nothing for a skipped day', () => {
    expect(kneeSummary(session({ status: 'skipped', pain: null, new_swelling: null, gave_way: null }))).toBeNull()
  })
})

describe('doneExercises', () => {
  it('names what was done, in the person language, leaving out what was not', () => {
    const logs = [
      { exercise_id: 'bike_warmup', sets_done: 1, load_kg: null, reps_in_reserve: null },
      { exercise_id: 'bike_warmup_x', sets_done: 2, load_kg: null, reps_in_reserve: null },
      { exercise_id: 'bike_warmup', sets_done: 0, load_kg: null, reps_in_reserve: null },
    ]
    expect(doneExercises(logs, 'he')).toEqual([
      { name: 'אופניים נייחים', sets: 1, load: null },
      { name: 'bike_warmup_x', sets: 2, load: null },
    ])
    expect(doneExercises(logs.slice(0, 1), 'en')).toEqual([{ name: 'Stationary bike', sets: 1, load: null }])
  })

  it('carries the weight that was logged', () => {
    const logs = [{ exercise_id: 'box_squat', sets_done: 3, load_kg: 12.5, reps_in_reserve: 2 }]
    expect(doneExercises(logs, 'he')).toEqual([{ name: 'סקוואט לספסל', sets: 3, load: 12.5 }])
  })
})

describe('groupLog and logTotals', () => {
  it('puts the newest day first, with its own exercises under it, and counts each kind', () => {
    const days = groupLog(
      [
        session({ id: 'old', session_on: '2026-12-12', status: 'skipped' }),
        session({ id: 'new', session_on: '2026-12-14' }),
        session({ id: 'mid', session_on: '2026-12-13', status: 'partial' }),
      ],
      [
        { session_id: 'new', exercise_id: 'a', sets_done: 3, load_kg: null, reps_in_reserve: null },
        { session_id: 'mid', exercise_id: 'b', sets_done: 1, load_kg: null, reps_in_reserve: null },
      ],
    )
    expect(days.map((d) => d.session.id)).toEqual(['new', 'mid', 'old'])
    expect(days[0].logs).toEqual([{ exercise_id: 'a', sets_done: 3, load_kg: null, reps_in_reserve: null }])
    expect(days[2].logs).toEqual([])
    expect(logTotals(days)).toEqual({ done: 1, partial: 1, skipped: 1 })
  })
})
