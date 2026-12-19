import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOP_TESTS } from '../../src/lib/workouts/hops'

// 0007_hop_tests.sql: hop test results, one a test a day, owner only.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0007_hop_tests.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0007_hop_tests.sql', () => {
  it('creates the one table, keyed by person, day and test', () => {
    const created = [...code.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    expect(created).toEqual(['workout_hop_tests'])
    expect(code).toContain('primary key (user_id, tested_on, test)')
  })

  it('allows exactly the tests the app knows', () => {
    const list = HOP_TESTS.map((t) => `'${t}'`).join(', ')
    expect(code).toContain(`check (test in (${list}))`)
  })

  it('keeps every measurement positive, with the second tries optional', () => {
    for (const column of ['left1', 'right1']) expect(code).toMatch(new RegExp(`${column}\\s+numeric not null check \\(${column} > 0\\)`))
    for (const column of ['left2', 'right2']) expect(code).toMatch(new RegExp(`${column}\\s+numeric check \\(${column} > 0\\)`))
  })

  it('switches on RLS with an owner-only policy, and keeps anonymous visitors out', () => {
    expect(code).toContain('alter table public.workout_hop_tests enable row level security')
    expect(code).toMatch(/for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)\s+with check \(user_id = \(select auth\.uid\(\)\)\)/)
    expect(code).not.toMatch(/using \(true\)|with check \(true\)/)
    expect(code).toContain('revoke all on public.workout_hop_tests from anon')
  })

  it('can be run twice', () => {
    expect(code).toMatch(/if not exists \(\s*select 1 from pg_policies/)
  })
})
