import { describe, expect, it } from 'vitest'
import { guidedReduce, startState } from './guided'
import { finishStatus, workoutFor, type WorkoutSettings } from './today'
import { hasWarmUp, itemsToDo, warmUpSkipKey } from './warmUp'

const settings: WorkoutSettings = {
  user_id: 'u1',
  enabled: true,
  program_start: '2026-12-13',
  goal_date: '2027-02-28',
  phase: 1,
  phase_started_on: '2026-12-13',
  jumps_cleared: false,
  reminder_hour: null,
  reminder_minute: 0,
  training_days: [0, 1, 2, 3, 4, 5, 6],
}

// Sunday 20 December is a strength session, with a warm-up first.
const day = workoutFor(settings, [], '2026-12-20')

describe('skipping the warm-up', () => {
  it('has a warm-up to skip on a session day', () => {
    expect(hasWarmUp(day.items)).toBe(true)
    expect(hasWarmUp(itemsToDo(day.items, true))).toBe(false)
  })

  it('leaves the flexion and the main work, in their order', () => {
    const left = itemsToDo(day.items, true)
    expect(left).toEqual(day.items.filter((item) => item.section !== 'warmUp'))
    expect(left[0].section).toBe('flexion')
    expect(itemsToDo(day.items, false)).toEqual(day.items)
  })

  it('makes the session full when everything else is done', () => {
    const left = itemsToDo(day.items, true)
    expect(finishStatus(left.length, left.length)).toBe('done')
    // Without the skip, the same work is a partial session.
    expect(finishStatus(left.length, day.items.length)).toBe('partial')
  })

  it('still makes the session partial when main work is left out', () => {
    const left = itemsToDo(day.items, true)
    expect(finishStatus(left.length - 1, left.length)).toBe('partial')
  })

  it('starts the guided session at the flexion work', () => {
    const left = itemsToDo(day.items, true)
    const state = startState(left)
    expect(left[state.index].section).toBe('flexion')
    // Going back from the first exercise stays there: the warm-up is not on the list.
    expect(guidedReduce(left, state, 'back').index).toBe(0)
  })

  it('is kept per day', () => {
    expect(warmUpSkipKey('2026-12-21')).not.toBe(warmUpSkipKey('2026-12-22'))
  })
})
