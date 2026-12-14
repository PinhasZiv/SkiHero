import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Static checks on the Edge Functions themselves, which run on Deno and have
// no unit tests of their own beyond the shared modules they call.

const here = import.meta.dirname ?? __dirname
const read = (path: string) => readFileSync(join(here, path), 'utf8')
const code = (path: string) => read(path).replace(/^\s*\/\/.*$/gm, '')

describe('the Edge Functions', () => {
  it('are exactly the three SkiHero needs', () => {
    const dirs = readdirSync(here, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== '_shared')
      .map((entry) => entry.name)
      .sort()
    expect(dirs).toEqual(['send-reminders', 'send-test', 'setup-keys'])
  })

  it('are each listed in config.toml with the right JWT setting', () => {
    const toml = read('../config.toml')
    expect(toml).toMatch(/\[functions\.send-reminders\]\s+verify_jwt = false/)
    expect(toml).toMatch(/\[functions\.send-test\]\s+verify_jwt = true/)
    expect(toml).toMatch(/\[functions\.setup-keys\]\s+verify_jwt = false/)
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
      new Set(['profiles', 'push_subscriptions', 'workout_settings', 'workout_climbs', 'workout_sessions', 'workout_reminder_log']),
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
    for (const path of ['send-reminders/index.ts', 'send-test/index.ts', '_shared/messages.ts']) {
      expect(code(path), path).not.toMatch(/househero/i)
    }
  })
})
