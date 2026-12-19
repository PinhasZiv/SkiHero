import type { Page, Route } from '@playwright/test'

// A small stand-in for the pieces of the Supabase REST API the app actually
// calls: the signed-in person's profile and their workout tables. It is not
// a general PostgREST clone - just enough query/filter/upsert support for
// what src/lib/api.ts and src/lib/workouts/api.ts issue.

export const FAKE_USER_ID = '11111111-1111-4111-8111-111111111111'

export interface FakeDb {
  profile: {
    id: string
    email: string | null
    display_name: string | null
    avatar_url: string | null
    timezone: string
    language: 'he' | 'en' | null
  }
  /** While true, every REST call fails with a server error. (A 500 rather
   *  than a dropped connection: supabase-js retries dropped GETs on its own
   *  for ~7s per request, which only slows the test down - the app treats
   *  both failures the same way.) */
  failing?: boolean
  /** Personal workouts. Absent means never set up - a first run. */
  workoutSettings?: FakeWorkoutSettings | null
  workoutClimbs?: string[]
  workoutSessions?: FakeWorkoutSession[]
  workoutMornings?: FakeMorning[]
  workoutHops?: FakeHop[]
  workoutSkiDays?: FakeSkiDay[]
  workoutLogs?: FakeExerciseLog[]
  workoutVideos?: Record<string, string>
  /** Today's moved reminder, by local date: minutes since midnight. */
  reminderOverrides?: Record<string, number>
  /** Every Edge Function call this session made, by name, in call order. */
  functionCalls: string[]
}

export interface FakeWorkoutSettings {
  user_id: string
  enabled: boolean
  program_start: string
  goal_date: string
  return_date?: string | null
  phase: number
  phase_started_on: string
  jumps_cleared: boolean
  light_week?: boolean
  reminder_hour: number | null
  reminder_minute: number
  training_days: number[]
}

export interface FakeWorkoutSession {
  id: string
  session_on: string
  session_kind: 'A' | 'B' | 'C' | 'D'
  phase: number
  status: 'done' | 'partial' | 'skipped'
  pain: number | null
  new_swelling: boolean | null
  gave_way: boolean | null
  note: string | null
  effort?: number | null
  duration_min?: number | null
}

export interface FakeMorning {
  check_on: string
  pain: number
  more_swelling: boolean
}

export interface FakeSkiDay {
  ski_on: string
  pain: number
  new_swelling: boolean
  gave_way: boolean
  note: string | null
}

export interface FakeHop {
  tested_on: string
  test: 'single' | 'triple' | 'crossover' | 'timed'
  left1: number
  left2: number | null
  right1: number
  right2: number | null
}

export interface FakeExerciseLog {
  session_id: string
  exercise_id: string
  sets_done: number
  load_kg: number | null
  reps_in_reserve: number | null
  feel?: 'easy' | 'right' | 'hard' | null
}

export function makeFakeDb(overrides?: Partial<FakeDb>): FakeDb {
  return {
    profile: {
      id: FAKE_USER_ID,
      email: 'test@example.com',
      display_name: 'Test Person',
      avatar_url: null,
      timezone: 'Asia/Jerusalem',
      language: 'he',
    },
    functionCalls: [],
    ...overrides,
  }
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

function eqValue(url: URL, column: string): string | null {
  const raw = url.searchParams.get(column)
  return raw?.startsWith('eq.') ? raw.slice(3) : null
}

export async function installSupabaseMock(page: Page, db: FakeDb): Promise<void> {
  await page.route('**/rest/v1/**', async (route) => {
    if (db.failing) return json(route, { message: 'service unavailable' }, 500)
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const wantsSingle = (request.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const table = url.pathname.split('/').pop() ?? ''

    if (table === 'profiles' && method === 'GET') {
      if (eqValue(url, 'id') !== db.profile.id) return json(route, null, 406)
      return json(route, wantsSingle ? db.profile : [db.profile])
    }

    if (table === 'profiles' && method === 'PATCH') {
      if (eqValue(url, 'id') !== db.profile.id) return json(route, { message: 'not your profile' }, 403)
      Object.assign(db.profile, request.postDataJSON() as Record<string, unknown>)
      return json(route, wantsSingle ? db.profile : [db.profile])
    }

    if (table === 'push_subscriptions') return json(route, [])

    if (table === 'workout_ski_days') {
      db.workoutSkiDays ??= []
      if (method === 'GET') {
        const from = (url.searchParams.get('ski_on') ?? '').replace(/^gte\./, '')
        const rows = [...db.workoutSkiDays].sort((a, b) => (a.ski_on < b.ski_on ? -1 : 1))
        return json(route, from ? rows.filter((row) => row.ski_on >= from) : rows)
      }
      if (method === 'POST') {
        const { user_id: _user, ...row } = request.postDataJSON() as FakeSkiDay & { user_id?: string }
        db.workoutSkiDays = [...db.workoutSkiDays.filter((d) => d.ski_on !== row.ski_on), row]
        return json(route, wantsSingle ? row : [row], 201)
      }
    }

    if (table === 'workout_hop_tests') {
      db.workoutHops ??= []
      if (method === 'GET') {
        const from = (url.searchParams.get('tested_on') ?? '').replace(/^gte\./, '')
        const rows = [...db.workoutHops].sort((a, b) => (a.tested_on < b.tested_on ? -1 : 1))
        return json(route, from ? rows.filter((row) => row.tested_on >= from) : rows)
      }
      if (method === 'POST') {
        const { user_id: _user, ...row } = request.postDataJSON() as FakeHop & { user_id?: string }
        db.workoutHops = [...db.workoutHops.filter((h) => !(h.tested_on === row.tested_on && h.test === row.test)), row]
        return json(route, wantsSingle ? row : [row], 201)
      }
    }

    if (table === 'workout_morning_checks') {
      db.workoutMornings ??= []
      if (method === 'GET') {
        const from = (url.searchParams.get('check_on') ?? '').replace(/^gte\./, '')
        const rows = [...db.workoutMornings].sort((a, b) => (a.check_on < b.check_on ? -1 : 1))
        return json(route, from ? rows.filter((row) => row.check_on >= from) : rows)
      }
      if (method === 'POST') {
        const { user_id: _user, ...row } = request.postDataJSON() as FakeMorning & { user_id?: string }
        db.workoutMornings = [...db.workoutMornings.filter((m) => m.check_on !== row.check_on), row]
        return json(route, wantsSingle ? row : [row], 201)
      }
    }

    if (table === 'workout_settings') {
      if (method === 'GET') return json(route, db.workoutSettings ? [db.workoutSettings] : [])
      if (method === 'POST') {
        const body = request.postDataJSON() as FakeWorkoutSettings & { updated_at?: string }
        const { updated_at: _ignored, ...row } = body
        db.workoutSettings = { ...(db.workoutSettings ?? {}), ...row }
        return json(route, wantsSingle ? db.workoutSettings : [db.workoutSettings], 201)
      }
    }

    if (table === 'workout_climbs') {
      db.workoutClimbs ??= []
      if (method === 'GET') {
        const from = (url.searchParams.get('climbed_on') ?? '').replace(/^gte\./, '')
        const rows = db.workoutClimbs.map((climbed_on) => ({ climbed_on }))
        return json(route, from ? rows.filter((row) => row.climbed_on >= from) : rows)
      }
      if (method === 'POST') {
        const body = request.postDataJSON() as { climbed_on: string }
        if (!db.workoutClimbs.includes(body.climbed_on)) db.workoutClimbs.push(body.climbed_on)
        return json(route, [], 201)
      }
      if (method === 'DELETE') {
        const date = eqValue(url, 'climbed_on')
        db.workoutClimbs = db.workoutClimbs.filter((d) => d !== date)
        return json(route, [])
      }
    }

    if (table === 'workout_sessions') {
      db.workoutSessions ??= []
      if (method === 'GET') {
        // fetchSession(): ?session_on=eq.<date>; fetchDayRecords(): gte and lt;
        // fetchLog(): gte and lte.
        const filters = url.searchParams.getAll('session_on')
        const keep = (day: string) =>
          filters.every((filter) => {
            const [op, value] = [filter.slice(0, filter.indexOf('.')), filter.slice(filter.indexOf('.') + 1)]
            if (op === 'eq') return day === value
            if (op === 'gte') return day >= value
            if (op === 'lt') return day < value
            if (op === 'lte') return day <= value
            return true
          })
        return json(route, db.workoutSessions.filter((row) => keep(row.session_on)))
      }
      if (method === 'POST') {
        const body = request.postDataJSON() as Omit<FakeWorkoutSession, 'id'> & { user_id?: string }
        const { user_id: _owner, ...fields } = body
        const existing = db.workoutSessions.find((row) => row.session_on === fields.session_on)
        const row: FakeWorkoutSession = { id: existing?.id ?? `ws-${db.workoutSessions.length + 1}`, ...fields }
        db.workoutSessions = [...db.workoutSessions.filter((r) => r.session_on !== row.session_on), row]
        return json(route, wantsSingle ? row : [row], 201)
      }
    }

    if (table === 'workout_exercise_logs') {
      db.workoutLogs ??= []
      if (method === 'GET') {
        // fetchSession(): ?session_id=eq.<id>; fetchLog(): ?session_id=in.(<ids>).
        const raw = url.searchParams.get('session_id') ?? ''
        const ids = raw.startsWith('in.(') ? raw.slice(4, -1).split(',').map((id) => id.replace(/^"|"$/g, '')) : [raw.slice(3)]
        return json(route, db.workoutLogs.filter((row) => ids.includes(row.session_id)))
      }
      if (method === 'DELETE') {
        const sessionId = eqValue(url, 'session_id')
        db.workoutLogs = db.workoutLogs.filter((row) => row.session_id !== sessionId)
        return json(route, [])
      }
      if (method === 'POST') {
        const body = request.postDataJSON() as (FakeExerciseLog & { user_id?: string })[]
        for (const { user_id: _owner, ...row } of Array.isArray(body) ? body : [body]) db.workoutLogs.push(row)
        return json(route, [], 201)
      }
    }

    if (table === 'workout_reminder_overrides') {
      db.reminderOverrides ??= {}
      if (method === 'GET') {
        const date = eqValue(url, 'local_date') ?? ''
        const remindAt = db.reminderOverrides[date]
        return json(route, remindAt === undefined ? [] : [{ remind_at: remindAt }])
      }
      if (method === 'POST') {
        const body = request.postDataJSON() as { local_date: string; remind_at: number }
        db.reminderOverrides[body.local_date] = body.remind_at
        return json(route, [], 201)
      }
      if (method === 'DELETE') {
        const date = eqValue(url, 'local_date')
        if (date) delete db.reminderOverrides[date]
        return json(route, [])
      }
    }

    if (table === 'workout_video_links') {
      db.workoutVideos ??= {}
      if (method === 'GET') return json(route, Object.entries(db.workoutVideos).map(([exercise_id, url]) => ({ exercise_id, url })))
      if (method === 'POST') {
        const body = request.postDataJSON() as { exercise_id: string; url: string }
        db.workoutVideos[body.exercise_id] = body.url
        return json(route, [], 201)
      }
      if (method === 'DELETE') {
        const exerciseId = eqValue(url, 'exercise_id')
        if (exerciseId) delete db.workoutVideos[exerciseId]
        return json(route, [])
      }
    }

    return json(route, { message: `unmocked request: ${method} ${url.pathname}${url.search}` }, 404)
  })

  await page.route('**/functions/v1/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/functions/v1/').pop() ?? ''
    db.functionCalls.push(fn)
    return json(route, { message: `unmocked function: ${fn}` }, 404)
  })

  // Nothing in the app uses realtime, but the fake host this suite points at
  // cannot resolve at all - do not let a stray socket surface as a console
  // error that makes a failing assertion harder to read.
  await page.routeWebSocket('**/realtime/v1/**', () => {})
}

function base64Url(value: object): string {
  return Buffer.from(JSON.stringify(value))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/**
 * How long the fake sign-in lasts. Two days, not the real hour: a test that
 * sets the page's clock to a fixed time later today must not find the session
 * expired and be signed out by a refresh the mock does not answer.
 */
const SESSION_SECONDS = 2 * 24 * 3600

/** A JWT-shaped (never verified anywhere in this mock) access token. */
function fakeAccessToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000)
  const header = base64Url({ alg: 'HS256', typ: 'JWT' })
  const payload = base64Url({ sub: userId, role: 'authenticated', exp: now + SESSION_SECONDS })
  return `${header}.${payload}.fake-signature`
}

/**
 * Seeds the localStorage key supabase-js reads on `getSession()`, so the app
 * starts already signed in - no OAuth flow to fake.
 */
export async function seedSession(page: Page, userId: string = FAKE_USER_ID): Promise<void> {
  const now = Math.floor(Date.now() / 1000)
  const session = {
    access_token: fakeAccessToken(userId),
    token_type: 'bearer',
    expires_in: SESSION_SECONDS,
    expires_at: now + SESSION_SECONDS,
    refresh_token: 'fake-refresh-token',
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'test@example.com',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  }
  // The default storage key is `sb-${hostname.split('.')[0]}-auth-token`,
  // matching the fake project host this suite configures Vite to use.
  await page.addInitScript(
    ({ key, value }) => window.localStorage.setItem(key, value),
    { key: 'sb-fake-project-auth-token', value: JSON.stringify(session) },
  )
}
