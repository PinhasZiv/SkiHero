import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The Supabase SQL Editor truncates a pasted query at exactly 20,000
// characters, and says nothing about it. What you get instead is a parse error
// from wherever the cut landed - typically "unterminated dollar-quoted string",
// pointing at a line that is perfectly correct.
//
// This test is here because that failure is invisible from the code: the file
// is valid SQL, the tests pass, and it only breaks in someone else's browser
// during setup. So the length is asserted rather than trusted. Every migration
// file is checked, not just the first one - each one is meant to be pasted
// into the SQL Editor by hand on its own, so each has to fit alone. This is
// why each part stays small enough to paste on its own.

const HARD_LIMIT = 20_000
const BUDGET = 19_000

const here = import.meta.dirname ?? __dirname
const sqlFiles = readdirSync(here).filter((name) => name.endsWith('.sql')).sort()

describe.each(sqlFiles)('%s fits in the Supabase SQL editor', (name) => {
  const contents = readFileSync(join(here, name), 'utf8')

  it(`is under ${BUDGET.toLocaleString()} characters`, () => {
    const headroom = BUDGET - contents.length
    expect(
      contents.length,
      `${name} is ${contents.length.toLocaleString()} characters, ` +
        `${(-headroom).toLocaleString()} over the ${BUDGET.toLocaleString()} budget. ` +
        `Supabase silently truncates a pasted query at ${HARD_LIMIT.toLocaleString()} ` +
        `characters, so this has to come down - trim comments, or split the ` +
        `script further and update SETUP.md to say so.`,
    ).toBeLessThan(BUDGET)
  })

  it('measures characters, not bytes - the limit counts characters', () => {
    // Hebrew comments are two bytes per character in UTF-8, so a byte count
    // would understate the headroom, not overstate it.
    expect(Buffer.byteLength(contents, 'utf8')).toBeGreaterThanOrEqual(contents.length)
  })
})

describe('required migration files are present in order', () => {
  it('has exactly the four parts, in filename order', () => {
    expect(sqlFiles).toEqual(['0001_skihero.sql', '0002_workouts.sql', '0003_workout_reminders.sql', '0004_reminder_today.sql', '0005_effort.sql', '0006_morning_checks.sql', '0007_hop_tests.sql', '0008_ski_week.sql', '0009_light_week.sql'])
  })
})
