import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0005_effort.sql: effort and duration per session, and how each exercise felt.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0005_effort.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0005_effort.sql', () => {
  it('adds three optional columns and no table', () => {
    expect(code).not.toMatch(/create table/i)
    expect(code).toContain('alter table public.workout_sessions add column if not exists effort smallint;')
    expect(code).toContain('alter table public.workout_sessions add column if not exists duration_min smallint;')
    expect(code).toContain('alter table public.workout_exercise_logs add column if not exists feel text;')
    expect(code).not.toMatch(/not null/i)
  })

  it('keeps each value in its range', () => {
    expect(code).toContain('check (effort between 1 and 5)')
    expect(code).toContain('check (duration_min between 1 and 300)')
    expect(code).toContain("check (feel in ('easy', 'right', 'hard'))")
  })

  it('can be run twice', () => {
    expect(code.match(/if not exists \(select 1 from pg_constraint/g)).toHaveLength(3)
  })

  it('touches no policy and deletes nothing', () => {
    expect(code).not.toMatch(/policy|drop |delete |truncate/i)
  })
})
