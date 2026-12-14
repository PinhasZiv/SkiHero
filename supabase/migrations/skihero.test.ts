import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0001_skihero.sql: people, their devices and the server's settings. SkiHero
// is personal, so the rule everywhere is "only your own row", and nothing in
// the file may carry a secret - the repo is public.

const sql = readFileSync(join(import.meta.dirname ?? __dirname, '0001_skihero.sql'), 'utf8')
const code = sql.replace(/--.*$/gm, '')

describe('0001_skihero.sql', () => {
  it('creates only profiles, push_subscriptions and app_config', () => {
    const created = [...code.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    expect(created.sort()).toEqual(['app_config', 'profiles', 'push_subscriptions'])
  })

  it('has nothing shared: no spaces, members or sharing helpers', () => {
    expect(code).not.toMatch(/space|is_member|is_owner|shares_space_with|points/)
  })

  it('switches on RLS for every table', () => {
    for (const table of ['profiles', 'push_subscriptions', 'app_config']) {
      expect(code, table).toContain(`alter table public.${table} enable row level security`)
    }
  })

  it('lets a person see and change only their own profile', () => {
    expect(code).toMatch(/create policy profiles_select on public\.profiles for select to authenticated\s+using \(id = \(select auth\.uid\(\)\)\)/)
    expect(code).toMatch(/create policy profiles_update[^;]+using \(id = \(select auth\.uid\(\)\)\) with check \(id = \(select auth\.uid\(\)\)\)/)
    // Only these columns are theirs to change.
    expect(code).toContain('grant update (display_name, avatar_url, timezone, language) on public.profiles to authenticated')
    expect(code).toContain('revoke all on public.profiles from anon, authenticated')
  })

  it('keeps every device row to its owner, for every verb', () => {
    for (const verb of ['select', 'insert', 'update', 'delete']) {
      expect(code, verb).toMatch(new RegExp(`create policy push_${verb} on public\\.push_subscriptions for ${verb} to authenticated`))
    }
    const policies = code.match(/create policy push_\w+[^;]+;/g) ?? []
    expect(policies).toHaveLength(4)
    for (const policy of policies) expect(policy).toContain('user_id = (select auth.uid())')
  })

  it('locks app_config away from the app entirely', () => {
    expect(code).toContain('revoke all on public.app_config from anon, authenticated')
    expect(code).not.toMatch(/create policy \w+ on public\.app_config/)
  })

  it('carries no key: the pair is made later by setup-keys', () => {
    expect(code).not.toMatch(/'B[A-Za-z0-9_-]{80,}'/)
    expect(code).not.toMatch(/PASTE_/)
    expect(code).toMatch(/vapid_private_key text,/)
  })

  it('lets only a signed-in person claim a device, and the new-user hook stays server-only', () => {
    expect(code).toContain("revoke execute on function public.claim_push_subscription(text, text, text, text) from public, anon")
    expect(code).toContain('grant execute on function public.claim_push_subscription(text, text, text, text) to authenticated')
    expect(code).toContain("raise exception 'not authenticated'")
    expect(code).toContain('revoke execute on function public.handle_new_user() from public, anon, authenticated')
  })

  it('wakes the reminder function every 15 minutes with the generated secret', () => {
    expect(code).toMatch(/cron\.schedule\(\s*'skihero-reminders',\s*'\*\/15 \* \* \* \*'/)
    expect(code).toContain("'x-cron-secret', (select cron_secret from public.app_config)")
    expect(code).toContain("'https://qskcwqknqwswqfnbmbxf.supabase.co/functions/v1/send-reminders'")
  })

  it('never deletes anything, so re-running it is safe', () => {
    expect(code).not.toMatch(/\bdelete from\b|\btruncate\b|\bdrop table\b/i)
  })
})
