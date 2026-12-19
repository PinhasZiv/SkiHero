import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0006_morning_checks.sql: the morning knee answer, one a day, owner only.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0006_morning_checks.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0006_morning_checks.sql', () => {
  it('creates the one table, keyed by person and day', () => {
    const created = [...code.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    expect(created).toEqual(['workout_morning_checks'])
    expect(code).toContain('primary key (user_id, check_on)')
  })

  it('keeps pain within 0 to 10', () => {
    expect(code).toContain('check (pain between 0 and 10)')
  })

  it('switches on RLS with an owner-only policy, and keeps anonymous visitors out', () => {
    expect(code).toContain('alter table public.workout_morning_checks enable row level security')
    expect(code).toMatch(/for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)\s+with check \(user_id = \(select auth\.uid\(\)\)\)/)
    expect(code).not.toMatch(/using \(true\)|with check \(true\)/)
    expect(code).toContain('revoke all on public.workout_morning_checks from anon')
  })

  it('lets the reminder log record the morning push, keeping every slot it had', () => {
    expect(code).toContain("check (slot in ('fixed', 'start', 'evening', 'morning'))")
  })

  it('can be run twice', () => {
    expect(code).toMatch(/if not exists \(\s*select 1 from pg_policies/)
    expect(code).toContain('drop constraint if exists workout_reminder_log_slot_check')
  })
})
