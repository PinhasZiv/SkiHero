import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0008_ski_week.sql: the return date, the ski days' knee checks, and the trip reminder slots.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0008_ski_week.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0008_ski_week.sql', () => {
  it('adds an optional return date that must come after the flight', () => {
    expect(code).toContain('add column if not exists return_date date;')
    expect(code).toContain('check (return_date is null or return_date > goal_date)')
  })

  it('creates the ski days table, one check a day, pain within 0 to 10', () => {
    const created = [...code.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    expect(created).toEqual(['workout_ski_days'])
    expect(code).toContain('primary key (user_id, ski_on)')
    expect(code).toContain('check (pain between 0 and 10)')
  })

  it('switches on RLS with an owner-only policy, and keeps anonymous visitors out', () => {
    expect(code).toContain('alter table public.workout_ski_days enable row level security')
    expect(code).toMatch(/for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)\s+with check \(user_id = \(select auth\.uid\(\)\)\)/)
    expect(code).not.toMatch(/using \(true\)|with check \(true\)/)
    expect(code).toContain('revoke all on public.workout_ski_days from anon')
  })

  it('keeps every reminder slot and adds the two trip slots', () => {
    expect(code).toContain("check (slot in ('fixed', 'start', 'evening', 'morning', 'trip_morning', 'trip_evening'))")
  })

  it('can be run twice', () => {
    expect(code).toMatch(/if not exists \(\s*select 1 from pg_policies/)
    expect(code).toContain('drop constraint if exists workout_settings_return_after_goal')
  })
})
