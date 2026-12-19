import { describe, expect, it } from 'vitest'
import { parseDose, workSeconds } from './dose'
import { FLEXION, POWER, PROGRAM, TAPER_LIGHT, WARM_UP } from './program'

const en = (text: string) => ({ he: '', en: text })

describe('parseDose', () => {
  it('reads sets and reps, with or without each leg', () => {
    expect(parseDose(en('3 × 10'))).toMatchObject({ sets: 3, reps: 10, seconds: null, perSide: false })
    expect(parseDose(en('3 × 8 each leg'))).toMatchObject({ sets: 3, reps: 8, perSide: true })
    expect(parseDose(en('3 × 10 steps each way'))).toMatchObject({ sets: 3, reps: 10, perSide: true })
    expect(parseDose(en('10 each way'))).toMatchObject({ sets: 1, reps: 10, perSide: true })
  })

  it('reads timed sets and blocks', () => {
    expect(parseDose(en('3 × 30 s each side'))).toMatchObject({ sets: 3, seconds: 30, perSide: true })
    expect(parseDose(en('3 × 45–60 s'))).toMatchObject({ sets: 3, seconds: 45 })
    expect(parseDose(en('45 s'))).toMatchObject({ sets: 1, seconds: 45 })
    expect(parseDose(en('6 min'))).toMatchObject({ sets: 1, minutes: 6 })
    expect(workSeconds(parseDose(en('6 min'))!)).toBe(360)
    expect(workSeconds(parseDose(en('3 × 10'))!)).toBeNull()
  })

  it('reads a hold inside each rep', () => {
    expect(parseDose(en('2 × 10, 5 s hold'))).toMatchObject({ sets: 2, reps: 10, holdSeconds: 5 })
  })

  it('says nothing about wording it does not know', () => {
    expect(parseDose(en('as many as you like'))).toBeNull()
  })

  it('parses every dose in the program', () => {
    const all = [
      ...WARM_UP,
      ...FLEXION,
      ...POWER,
      ...Object.values(PROGRAM).flatMap((phase) => Object.values(phase).flatMap((plan) => plan?.main ?? [])),
      ...TAPER_LIGHT.main,
    ]
    const unknown = all.filter((p) => parseDose(p.dose) === null).map((p) => p.dose.en)
    expect(unknown).toEqual([])
  })
})
