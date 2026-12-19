import { describe, expect, it } from 'vitest'
import { kneeLight, morningBaseline } from './knee'

const calm = { pain: 1, newSwelling: false, gaveWay: false }

describe('morningBaseline', () => {
  it('takes the median of recent mornings', () => {
    expect(morningBaseline([])).toBeNull()
    expect(morningBaseline([2])).toBe(2)
    expect(morningBaseline([0, 4, 1])).toBe(1)
    expect(morningBaseline([0, 1, 2, 3])).toBe(1.5)
  })
})

describe('kneeLight', () => {
  it('is green when the session and the morning are calm', () => {
    expect(kneeLight(calm, { pain: 1, moreSwelling: false }, 1)).toEqual({ light: 'green', reason: 'calm' })
    expect(kneeLight(calm, null, null)).toEqual({ light: 'green', reason: 'calm' })
    expect(kneeLight(null, null, null).light).toBe('green')
  })

  it('keeps the plan\u2019s stop signs red: pain above 3, new swelling, giving way', () => {
    expect(kneeLight({ ...calm, pain: 4 }, null, null)).toEqual({ light: 'red', reason: 'stopSign' })
    expect(kneeLight({ ...calm, newSwelling: true }, null, null).light).toBe('red')
    expect(kneeLight({ ...calm, gaveWay: true }, null, null).light).toBe('red')
  })

  it('is yellow for pain of exactly 3 after the session', () => {
    expect(kneeLight({ ...calm, pain: 3 }, null, null)).toEqual({ light: 'yellow', reason: 'mildPain' })
  })

  it('reads the morning against the usual morning', () => {
    expect(kneeLight(calm, { pain: 2, moreSwelling: false }, 1)).toEqual({ light: 'yellow', reason: 'morningUp' })
    expect(kneeLight(calm, { pain: 3, moreSwelling: false }, 1)).toEqual({ light: 'yellow', reason: 'morningUp' })
    expect(kneeLight(calm, { pain: 3, moreSwelling: false }, 0)).toEqual({ light: 'red', reason: 'morningHigh' })
    expect(kneeLight(calm, { pain: 0, moreSwelling: false }, 2).light).toBe('green')
  })

  it('is red for more swelling or morning pain above 3, whatever the usual', () => {
    expect(kneeLight(calm, { pain: 0, moreSwelling: true }, 0)).toEqual({ light: 'red', reason: 'morningSwelling' })
    expect(kneeLight(calm, { pain: 4, moreSwelling: false }, 4)).toEqual({ light: 'red', reason: 'morningHigh' })
  })

  it('uses the plain limit before there is a usual morning', () => {
    expect(kneeLight(calm, { pain: 3, moreSwelling: false }, null)).toEqual({ light: 'yellow', reason: 'mildPain' })
    expect(kneeLight(calm, { pain: 2, moreSwelling: false }, null).light).toBe('green')
  })
})
