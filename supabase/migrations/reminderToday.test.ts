import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0004_reminder_today.sql: the one-day reminder time. It is personal like the
// rest of the workout data, so only its owner may read or change a row.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0004_reminder_today.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0004_reminder_today.sql', () => {
  it('creates the one table, keyed by person and day', () => {
    const created = [...code.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    expect(created).toEqual(['workout_reminder_overrides'])
    expect(code).toContain('primary key (user_id, local_date)')
  })

  it('keeps the time within one day', () => {
    expect(code).toContain('check (remind_at between 0 and 1439)')
  })

  it('switches on RLS with an owner-only policy for reading and writing', () => {
    expect(code).toContain('alter table public.workout_reminder_overrides enable row level security')
    expect(code).toMatch(/for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)\s+with check \(user_id = \(select auth\.uid\(\)\)\)/)
    expect(code).not.toMatch(/using \(true\)|with check \(true\)/)
  })

  it('keeps anonymous visitors out', () => {
    expect(code).toContain('revoke all on public.workout_reminder_overrides from anon')
  })

  it('can be run twice', () => {
    expect(code).toMatch(/if not exists \(\s*select 1 from pg_policies/)
  })
})
