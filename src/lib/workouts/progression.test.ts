import { describe, expect, it } from 'vitest'
import { parseDose } from './dose'
import { EXERCISES, PROGRAM, type Prescription } from './program'
import { atLevel, exerciseLevel, isLightWeek, ladderKind, levelHistory, sessionLight, type LevelEntry } from './progression'

const P = (exercise: Prescription['exercise'], en: string, he = en): Prescription => ({ exercise, dose: { he, en } })
const easyGreen: LevelEntry = { feel: 'easy', light: 'green' }

describe('exerciseLevel', () => {
  it('starts on step 1', () => {
    expect(exerciseLevel([])).toBe(1)
  })

  it('goes up after too easy twice in a row with a green knee after both', () => {
    expect(exerciseLevel([easyGreen])).toBe(1)
    expect(exerciseLevel([easyGreen, easyGreen])).toBe(2)
    expect(exerciseLevel([easyGreen, easyGreen, easyGreen, easyGreen])).toBe(3)
    expect(exerciseLevel(Array(10).fill(easyGreen))).toBe(3)
  })

  it('needs both sessions in a row and both knees green', () => {
    expect(exerciseLevel([easyGreen, { feel: 'right', light: 'green' }, easyGreen])).toBe(1)
    expect(exerciseLevel([easyGreen, { feel: 'easy', light: 'yellow' }])).toBe(1)
    expect(exerciseLevel([easyGreen, { feel: 'easy', light: null }])).toBe(1)
  })

  it('stays on just right, and on one yellow knee', () => {
    expect(exerciseLevel([easyGreen, easyGreen, { feel: 'right', light: 'green' }, { feel: 'right', light: 'yellow' }])).toBe(2)
  })

  it('goes down on too hard, a red knee, or a yellow knee twice in a row', () => {
    const two = [easyGreen, easyGreen]
    expect(exerciseLevel([...two, { feel: 'hard', light: 'green' }])).toBe(1)
    expect(exerciseLevel([...two, { feel: 'right', light: 'red' }])).toBe(1)
    expect(exerciseLevel([...two, { feel: 'right', light: 'yellow' }, { feel: 'right', light: 'yellow' }])).toBe(1)
    expect(exerciseLevel([{ feel: 'hard', light: 'red' }])).toBe(1)
  })
})

describe('atLevel', () => {
  it('adds two reps on step 2, and a slow lowering on step 3', () => {
    const squat = P('goblet_box_squat', '3 × 10', '3 × 10')
    expect(atLevel(squat, 1)).toBe(squat)
    expect(atLevel(squat, 2)).toMatchObject({ dose: { he: '3 × 12', en: '3 × 12' }, level: 2 })
    expect(atLevel(squat, 3)).toMatchObject({ dose: { en: '3 × 12' }, level: 3, cue: { en: 'Lower slowly over 3 seconds each rep' } })
  })

  it('adds 10 seconds to a hold on step 2 and 20 on step 3, range included', () => {
    expect(atLevel(P('side_plank', '3 × 30 s each side', '3 × 30 שנ׳ לכל צד'), 2).dose).toEqual({ he: '3 × 40 שנ׳ לכל צד', en: '3 × 40 s each side' })
    expect(atLevel(P('wall_sit', '3 × 45–60 s', '3 × 45–60 שנ׳'), 3).dose).toEqual({ he: '3 × 65–80 שנ׳', en: '3 × 65–80 s' })
  })

  it('makes balance harder by the ground or the eyes, not the time', () => {
    const stance = P('single_leg_stance', '3 × 30 s each leg')
    expect(atLevel(stance, 2)).toMatchObject({ dose: stance.dose, cue: { en: 'Eyes closed or on a soft surface' } })
    expect(atLevel(stance, 3).cue?.en).toMatch(/distraction/)
  })

  it('leaves the power block, single blocks and warm-up work as written', () => {
    const hop: Prescription = { ...P('pogo_hops', '3 × 20'), power: true }
    expect(ladderKind(hop)).toBeNull()
    expect(ladderKind(P('bike_warmup', '6 min'))).toBeNull()
    expect(atLevel(hop, 3)).toBe(hop)
  })

  it('takes one set off in a light week, at step 1', () => {
    expect(atLevel(P('step_down', '3 × 10 each leg', '3 × 10 לכל רגל'), 3, true)).toEqual(P('step_down', '2 × 10 each leg', '2 × 10 לכל רגל'))
  })

  it('never changes the exercise or its knee limit, and every step still parses', () => {
    for (const phase of Object.values(PROGRAM)) {
      for (const plan of Object.values(phase)) {
        for (const p of plan?.main ?? []) {
          for (const level of [1, 2, 3] as const) {
            for (const light of [false, true]) {
              const stepped = atLevel(p, level, light)
              expect(stepped.exercise).toBe(p.exercise)
              expect(EXERCISES[stepped.exercise].limit).toEqual(EXERCISES[p.exercise].limit)
              expect(parseDose(stepped.dose), `${p.exercise} ${stepped.dose.en}`).not.toBeNull()
            }
          }
        }
      }
    }
  })
})

describe('isLightWeek', () => {
  it('is the third week of phases 2 and 3 only', () => {
    expect(isLightWeek(2, '2027-01-01', '2027-01-14')).toBe(false)
    expect(isLightWeek(2, '2027-01-01', '2027-01-15')).toBe(true)
    expect(isLightWeek(3, '2027-01-01', '2027-01-21')).toBe(true)
    expect(isLightWeek(3, '2027-01-01', '2027-01-22')).toBe(false)
    expect(isLightWeek(1, '2027-01-01', '2027-01-15')).toBe(false)
    expect(isLightWeek(4, '2027-01-01', '2027-01-15')).toBe(false)
  })
})

describe('the history behind the ladder', () => {
  const session = (session_on: string, pain: number | null, status = 'done') => ({ session_on, status, pain, new_swelling: false, gave_way: false })

  it('lights a session by its check and the next morning against the usual mornings', () => {
    expect(sessionLight(session('2027-01-10', 1), [])).toBe('green')
    expect(sessionLight(session('2027-01-10', 3), [])).toBe('yellow')
    expect(sessionLight(session('2027-01-10', 1), [{ check_on: '2027-01-11', pain: 2, more_swelling: true }])).toBe('red')
    expect(sessionLight(session('2027-01-10', null, 'skipped'), [])).toBeNull()
  })

  it('collects each exercise in this phase, oldest first, leaving out skips and earlier phases', () => {
    const log = (exercise_id: string, feel: 'easy' | 'right' | 'hard') => ({ exercise_id, sets_done: 3, feel })
    const history = levelHistory(
      [
        { session: session('2027-01-12', 0), logs: [log('step_down', 'easy')] },
        { session: session('2027-01-10', 0), logs: [log('step_down', 'right'), { exercise_id: 'side_plank', sets_done: 0 }] },
        { session: session('2027-01-05', 0), logs: [log('step_down', 'hard')] },
        { session: session('2027-01-11', null, 'skipped'), logs: [] },
      ],
      [],
      '2027-01-08',
      '2027-01-14',
    )
    expect(history.get('step_down')).toEqual([
      { feel: 'right', light: 'green' },
      { feel: 'easy', light: 'green' },
    ])
    expect(history.has('side_plank')).toBe(false)
  })
})
