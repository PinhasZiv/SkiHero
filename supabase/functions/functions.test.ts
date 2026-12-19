import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Static checks on the Edge Functions themselves, which run on Deno and have
// no unit tests of their own beyond the shared modules they call.

const here = import.meta.dirname ?? __dirname
const read = (path: string) => readFileSync(join(here, path), 'utf8')
const code = (path: string) => read(path).replace(/^\s*\/\/.*$/gm, '')

describe('the Edge Functions', () => {
  it('are exactly the four SkiHero needs', () => {
    const dirs = readdirSync(here, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== '_shared')
      .map((entry) => entry.name)
      .sort()
    expect(dirs).toEqual(['send-reminders', 'send-test', 'setup-keys', 'snooze-reminder'])
  })

  it('are each listed in config.toml with the right JWT setting', () => {
    const toml = read('../config.toml')
    expect(toml).toMatch(/\[functions\.send-reminders\]\s+verify_jwt = false/)
    expect(toml).toMatch(/\[functions\.send-test\]\s+verify_jwt = true/)
    expect(toml).toMatch(/\[functions\.setup-keys\]\s+verify_jwt = false/)
    expect(toml).toMatch(/\[functions\.snooze-reminder\]\s+verify_jwt = false/)
  })

  it('snooze only after the signed token checks out, and only today, later the same day', () => {
    const body = code('snooze-reminder/index.ts')
    const serve = body.indexOf('Deno.serve')
    const guard = body.indexOf('readSnoozeToken(config.cronSecret', serve)
    const write = body.indexOf('.upsert(', serve)
    expect(guard).toBeGreaterThan(-1)
    expect(write).toBeGreaterThan(guard)
    // The day in the token has to be the person's own today.
    const dayCheck = body.indexOf('!== claim.localDate', serve)
    expect(dayCheck).toBeGreaterThan(guard)
    expect(write).toBeGreaterThan(dayCheck)
    // The row it writes is the token's person and day, never the request's.
    expect(body).toMatch(/user_id: claim\.userId,\s+local_date: claim\.localDate/)
    expect(body).toContain('snoozeTarget(')
    // Only one table is written.
    const tables = [...body.matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1])
    expect(new Set(tables)).toEqual(new Set(['profiles', 'workout_reminder_overrides']))
  })

  it('put a snooze token for the reminder person and day in each reminder', () => {
    const body = code('send-reminders/index.ts')
    expect(body).toContain('signSnoozeToken(config.cronSecret, row.user_id, localDate)')
    expect(body).toContain('/functions/v1/snooze-reminder')
    // A moved reminder is claimed only while unsent, for the time it was moved to.
    expect(body).toMatch(/\.eq\('remind_at', moved\.remind_at\)\s+\.is\('sent_at', null\)/)
  })

  it('check the cron secret before doing anything, where no JWT is checked', () => {
    for (const name of ['send-reminders', 'setup-keys']) {
      const body = code(`${name}/index.ts`)
      const guard = body.indexOf("request.headers.get('x-cron-secret')")
      expect(guard, name).toBeGreaterThan(-1)
      // Nothing is sent or written before the guard.
      const firstWrite = Math.min(
        ...['sendPush(', '.update(', '.insert(', '.delete(']
          .map((call) => body.indexOf(call, body.indexOf('Deno.serve')))
          .filter((index) => index > -1),
      )
      expect(firstWrite, name).toBeGreaterThan(guard)
    }
  })

  it('send reminders from the workout tables only', () => {
    const body = code('send-reminders/index.ts')
    const tables = [...body.matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1])
    expect(new Set(tables)).toEqual(
      new Set([
        'profiles',
        'push_subscriptions',
        'workout_settings',
        'workout_climbs',
        'workout_sessions',
        'workout_reminder_log',
        'workout_reminder_overrides',
        'workout_morning_checks',
        'workout_ski_days',
      ]),
    )
    expect(body).toContain("tab: 'workouts'")
  })

  it('never answer with the private notification key', () => {
    const body = code('setup-keys/index.ts')
    for (const response of body.matchAll(/json\(\{([^}]*)\}/g)) {
      expect(response[1]).not.toMatch(/private/i)
    }
    // An existing pair is never replaced.
    expect(body).toContain(".is('vapid_private_key', null)")
  })

  it('carry no HouseHero names into what people see', () => {
    for (const path of ['send-reminders/index.ts', 'send-test/index.ts', 'snooze-reminder/index.ts', '_shared/messages.ts']) {
      expect(code(path), path).not.toMatch(/househero/i)
    }
  })
})
