// The four single-leg hop tests (M7): two tries a leg, and the limb symmetry
// index (LSI) of the left leg - the knee being rehabbed - against the right.
// The phase gates already name the targets: 80% in phase 3, 90% in phase 4.

/** Single hop, triple hop and crossover hop are distances; the 6 m hop is a time. */
export type HopTest = 'single' | 'triple' | 'crossover' | 'timed'

export const HOP_TESTS: readonly HopTest[] = ['single', 'triple', 'crossover', 'timed']

export function isHopTest(value: unknown): value is HopTest {
  return HOP_TESTS.includes(value as HopTest)
}

/** A saved result (0007_hop_tests.sql). Distances in cm, the timed test in seconds. */
export interface HopRow {
  tested_on: string
  test: HopTest
  left1: number
  left2: number | null
  right1: number
  right2: number | null
}

/** The timed test is better when shorter. */
export function lowerIsBetter(test: HopTest): boolean {
  return test === 'timed'
}

/** The better of the tries, ignoring empty or impossible ones. */
export function bestTry(test: HopTest, tries: readonly (number | null | undefined)[]): number | null {
  const valid = tries.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
  if (valid.length === 0) return null
  return lowerIsBetter(test) ? Math.min(...valid) : Math.max(...valid)
}

/** Left as a percentage of right, rounded. For the timed test a slower left lowers it. */
export function lsi(row: Pick<HopRow, 'test' | 'left1' | 'left2' | 'right1' | 'right2'>): number | null {
  const left = bestTry(row.test, [row.left1, row.left2])
  const right = bestTry(row.test, [row.right1, row.right2])
  if (left === null || right === null) return null
  const ratio = lowerIsBetter(row.test) ? right / left : left / right
  return Math.round(ratio * 100)
}

/** The symmetry the phase's gate asks for; none outside phases 3 and 4. */
export function hopTarget(phase: number): number | null {
  if (phase === 3) return 80
  if (phase === 4) return 90
  return null
}

/** The newest result of each test. */
export function latestByTest(rows: readonly HopRow[]): Partial<Record<HopTest, HopRow>> {
  const latest: Partial<Record<HopTest, HopRow>> = {}
  for (const row of rows) {
    const seen = latest[row.test]
    if (!seen || row.tested_on > seen.tested_on) latest[row.test] = row
  }
  return latest
}

/** Which tests the gate looks at: the single hop in phase 3, all four in phase 4. */
export function gateTests(phase: number): readonly HopTest[] {
  if (phase === 3) return ['single']
  if (phase === 4) return HOP_TESTS
  return []
}

export interface HopGate {
  target: number
  /** Tests the gate needs that have a result at or above the target. */
  passed: number
  needed: number
  met: boolean
}

/** Whether the newest results meet the phase's hop target. Null outside phases 3 and 4. */
export function hopGate(rows: readonly HopRow[], phase: number): HopGate | null {
  const target = hopTarget(phase)
  if (target === null) return null
  const latest = latestByTest(rows)
  const tests = gateTests(phase)
  const passed = tests.filter((test) => {
    const row = latest[test]
    const value = row ? lsi(row) : null
    return value !== null && value >= target
  }).length
  return { target, passed, needed: tests.length, met: passed === tests.length }
}

/** Reads a typed measurement: a positive number, comma or dot as the decimal mark. */
export function parseMeasure(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) && value > 0 && value < 10_000 ? value : null
}
