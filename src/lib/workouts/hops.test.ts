import { describe, expect, it } from 'vitest'
import { bestTry, gateTests, hopGate, hopTarget, HOP_TESTS, isHopTest, latestByTest, lsi, parseMeasure, type HopRow } from './hops'

const row = (test: HopRow['test'], left1: number, right1: number, fields: Partial<HopRow> = {}): HopRow => ({
  tested_on: '2027-01-20',
  test,
  left1,
  left2: null,
  right1,
  right2: null,
  ...fields,
})

describe('hop tests', () => {
  it('knows the four tests', () => {
    expect(HOP_TESTS).toEqual(['single', 'triple', 'crossover', 'timed'])
    expect(isHopTest('triple')).toBe(true)
    expect(isHopTest('long')).toBe(false)
  })

  it('takes the longer try for distances and the faster try for the timed hop', () => {
    expect(bestTry('single', [120, 131])).toBe(131)
    expect(bestTry('timed', [2.4, 2.1])).toBe(2.1)
    expect(bestTry('single', [null, 0, -3])).toBeNull()
  })

  it('gives left as a percentage of right', () => {
    expect(lsi(row('single', 100, 125))).toBe(80)
    expect(lsi(row('triple', 300, 360, { left2: 342, right2: 380 }))).toBe(90)
  })

  it('turns a slower left time into a lower symmetry', () => {
    expect(lsi(row('timed', 2.5, 2.0))).toBe(80)
    expect(lsi(row('timed', 2.0, 2.0))).toBe(100)
  })

  it('asks 80% in phase 3, 90% in phase 4, and nothing elsewhere', () => {
    expect(hopTarget(3)).toBe(80)
    expect(hopTarget(4)).toBe(90)
    expect(hopTarget(2)).toBeNull()
    expect(hopTarget(5)).toBeNull()
    expect(gateTests(3)).toEqual(['single'])
    expect(gateTests(4)).toEqual(HOP_TESTS)
  })

  it('uses the newest result of each test', () => {
    const latest = latestByTest([row('single', 90, 120, { tested_on: '2027-01-10' }), row('single', 110, 120, { tested_on: '2027-01-20' })])
    expect(latest.single?.left1).toBe(110)
  })

  it('meets the phase 3 gate with the single hop at 80% or more', () => {
    expect(hopGate([row('single', 100, 125)], 3)).toEqual({ target: 80, passed: 1, needed: 1, met: true })
    expect(hopGate([row('single', 99, 125)], 3)?.met).toBe(false)
    expect(hopGate([], 3)).toEqual({ target: 80, passed: 0, needed: 1, met: false })
  })

  it('needs all four tests at 90% or more in phase 4', () => {
    const three = [row('single', 95, 100), row('triple', 290, 300), row('crossover', 270, 300)]
    expect(hopGate(three, 4)).toMatchObject({ passed: 3, needed: 4, met: false })
    expect(hopGate([...three, row('timed', 2.1, 2.0)], 4)).toMatchObject({ passed: 4, met: true })
    expect(hopGate(three, 2)).toBeNull()
  })

  it('reads typed measurements with a comma or a dot', () => {
    expect(parseMeasure('2,35')).toBe(2.35)
    expect(parseMeasure(' 140 ')).toBe(140)
    expect(parseMeasure('')).toBeNull()
    expect(parseMeasure('abc')).toBeNull()
    expect(parseMeasure('0')).toBeNull()
  })
})
