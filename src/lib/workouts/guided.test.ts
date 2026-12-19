import { describe, expect, it } from 'vitest'
import { asksFeel, guidedReduce, minutesSince, restoreState, restSeconds, startState, type GuidedEvent, type GuidedState } from './guided'
import type { WorkoutItem } from './today'

const item = (exercise: string, en: string, section: WorkoutItem['section'] = 'main'): WorkoutItem =>
  ({ section, prescription: { exercise, dose: { he: en, en } } }) as WorkoutItem

const items: WorkoutItem[] = [
  item('bike_warmup', '6 min', 'warmUp'),
  item('supported_lunge', '2 × 8 each leg'),
  item('plank', '2 × 30 s'),
]

function run(events: GuidedEvent[], from: GuidedState = startState(items)): GuidedState {
  return events.reduce((state, event) => guidedReduce(items, state, event), from)
}

describe('the guided session', () => {
  it('starts on the first exercise not yet ticked', () => {
    expect(startState(items)).toMatchObject({ index: 0, set: 1, stage: 'work', done: [] })
    expect(startState(items, new Set(['bike_warmup']))).toMatchObject({ index: 1, side: 'left', done: ['bike_warmup'] })
    expect(startState(items, new Set(['bike_warmup', 'supported_lunge', 'plank']))).toMatchObject({ stage: 'finished' })
  })

  it('moves straight on after a one-set warm-up, without asking how it felt', () => {
    expect(run(['setDone'])).toMatchObject({ index: 1, set: 1, side: 'left', stage: 'work', done: ['bike_warmup'] })
    expect(asksFeel(items[0])).toBe(false)
  })

  it('does the left leg, then the right, then rests, then the next set', () => {
    const lunge = run(['setDone'])
    expect(run(['setDone'], lunge)).toMatchObject({ set: 1, side: 'right', stage: 'work' })
    expect(run(['setDone', 'setDone'], lunge)).toMatchObject({ set: 1, stage: 'rest' })
    expect(run(['setDone', 'setDone', 'restOver'], lunge)).toMatchObject({ set: 2, side: 'left', stage: 'work' })
  })

  it('asks how the main work felt after its last set, then goes on', () => {
    const lunge = run(['setDone'])
    const afterLast = run(['setDone', 'setDone', 'restOver', 'setDone', 'setDone'], lunge)
    expect(afterLast).toMatchObject({ index: 1, stage: 'feel', done: ['bike_warmup', 'supported_lunge'] })
    expect(run(['feel'], afterLast)).toMatchObject({ index: 2, set: 1, side: null, stage: 'work' })
  })

  it('finishes after the last exercise', () => {
    const plank = run(['skip', 'skip'])
    expect(plank).toMatchObject({ index: 2 })
    const end = run(['setDone', 'restOver', 'setDone', 'feel'], plank)
    expect(end).toMatchObject({ stage: 'finished', done: ['plank'] })
    expect(guidedReduce(items, end, 'setDone')).toBe(end)
  })

  it('skips without ticking, finishes an exercise early with next, and steps back', () => {
    expect(run(['skip'])).toMatchObject({ index: 1, done: [] })
    expect(run(['next'])).toMatchObject({ index: 1, done: ['bike_warmup'] })
    expect(run(['skip', 'back'])).toMatchObject({ index: 0, set: 1, stage: 'work' })
    expect(run(['back'])).toMatchObject({ index: 0 })
  })

  it('rests a minute in the main work and half that before it', () => {
    expect(restSeconds(items[1])).toBe(60)
    expect(restSeconds(items[0])).toBe(30)
  })

  it('restores a saved session only when it still fits the day', () => {
    const saved = JSON.stringify(run(['setDone']))
    expect(restoreState(saved, items)).toMatchObject({ index: 1, side: 'left', done: ['bike_warmup'] })
    expect(restoreState(null, items)).toBeNull()
    expect(restoreState('not json', items)).toBeNull()
    expect(restoreState(JSON.stringify({ index: 9, set: 1, stage: 'work', done: [] }), items)).toBeNull()
    expect(restoreState(JSON.stringify({ index: 0, set: 1, stage: 'work', done: ['gone', 'bike_warmup'] }), items)).toMatchObject({
      done: ['bike_warmup'],
    })
  })
})

describe('minutesSince', () => {
  it('rounds to whole minutes between 1 and 300', () => {
    expect(minutesSince(0, 25 * 60_000)).toBe(25)
    expect(minutesSince(0, 10_000)).toBe(1)
    expect(minutesSince(0, 9 * 3600_000)).toBe(300)
  })

  it('gives nothing without a sane start', () => {
    expect(minutesSince(null, 1000)).toBeNull()
    expect(minutesSince(Number.NaN, 1000)).toBeNull()
    expect(minutesSince(5000, 1000)).toBeNull()
  })
})
