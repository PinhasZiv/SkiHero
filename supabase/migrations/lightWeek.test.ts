import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0009_light_week.sql: the light-week switch on the settings.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0009_light_week.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0009_light_week.sql', () => {
  it('adds the switch, on for every program, old and new', () => {
    expect(code).toContain('alter table public.workout_settings add column if not exists light_week boolean not null default true;')
  })

  it('changes nothing else', () => {
    expect(code.trim().split(';').filter((part) => part.trim())).toHaveLength(1)
  })
})
