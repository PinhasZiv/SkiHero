import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

// Runs public/sw.js's notificationclick handler against simulated phones and
// desktops. Chrome grants a notification tap exactly one "window interaction"
// and both focus() and openWindow() spend it, so whichever the worker calls
// first is the only one that can bring a window up.

const here = import.meta.dirname ?? __dirname
const source = readFileSync(join(here, '..', 'public', 'sw.js'), 'utf8')
const ORIGIN = 'https://pinhasziv.github.io'
const APP = `${ORIGIN}/SkiHero/`
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

interface FakeClient {
  url: string
  visibilityState: 'visible' | 'hidden'
  focus: () => Promise<FakeClient | null>
  navigate: (url: string) => Promise<FakeClient | null>
  postMessage: (message: unknown) => void
}

interface Log {
  opened: string[]
  focused: number
  navigated: string[]
  messages: unknown[]
}

function appWindow(
  log: Log,
  overrides: Partial<Pick<FakeClient, 'visibilityState' | 'focus' | 'navigate'>> = {},
): FakeClient {
  const client: FakeClient = {
    url: APP,
    visibilityState: 'hidden',
    focus: async () => client,
    navigate: async (url) => {
      log.navigated.push(url)
      return client
    },
    postMessage: (message) => log.messages.push(message),
    ...overrides,
  }
  const focus = client.focus
  client.focus = () => {
    log.focused += 1
    return focus()
  }
  return client
}

async function tap(options: {
  userAgent: string
  windows: (log: Log) => FakeClient[]
  action?: string
  url?: string
}): Promise<Log> {
  const log: Log = { opened: [], focused: 0, navigated: [], messages: [] }
  const handlers: Record<string, (event: unknown) => void> = {}
  const windows = options.windows(log)
  const self = {
    registration: { scope: APP },
    location: new URL(`${APP}sw.js`),
    navigator: { userAgent: options.userAgent },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler
    },
    skipWaiting() {},
    clients: {
      matchAll: async () => windows,
      openWindow: async (url: string) => {
        log.opened.push(url)
        return null
      },
    },
  }
  runInNewContext(source, { self, caches: {}, fetch: async () => ({}), URL, URLSearchParams, Response, console, setTimeout, clearTimeout, Promise })

  let pending: Promise<unknown> = Promise.resolve()
  handlers.notificationclick({
    action: options.action ?? '',
    notification: { close() {}, data: { url: options.url ?? '/SkiHero/?tab=workouts' } },
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise
    },
  })
  await pending
  return log
}

const TARGET = `${APP}?tab=workouts`

describe('tapping a notification', () => {
  it('opens the app at the workout when it is not running', async () => {
    const log = await tap({ userAgent: PHONE, windows: () => [] })
    expect(log.opened).toEqual([TARGET])
  })

  it('on a phone, launches the app at the workout when it sits in the background - without spending the tap on focus()', async () => {
    const log = await tap({ userAgent: PHONE, windows: (l) => [appWindow(l)] })
    expect(log.focused).toBe(0)
    expect(log.opened).toEqual([TARGET])
  })

  it('on a phone, launches the app even when the background copy is frozen and would never answer', async () => {
    const log = await tap({ userAgent: PHONE, windows: (l) => [appWindow(l, { focus: () => new Promise(() => {}) })] })
    expect(log.opened).toEqual([TARGET])
  })

  it('moves an app already on screen to the workout, in place', async () => {
    const log = await tap({ userAgent: PHONE, windows: (l) => [appWindow(l, { visibilityState: 'visible' })] })
    expect(log.focused).toBe(1)
    expect(log.navigated).toEqual([TARGET])
    expect(log.opened).toEqual([])
  })

  it('on a desktop, brings the existing window forward instead of opening another', async () => {
    const log = await tap({ userAgent: DESKTOP, windows: (l) => [appWindow(l)] })
    expect(log.focused).toBe(1)
    expect(log.navigated).toEqual([TARGET])
    expect(log.opened).toEqual([])
  })

  it('opens a window when the existing one refuses to come forward', async () => {
    const log = await tap({
      userAgent: DESKTOP,
      windows: (l) => [appWindow(l, { focus: async () => { throw new Error('Not allowed to focus a window.') } })],
    })
    expect(log.opened).toEqual([TARGET])
  })

  it('opens a window when focus() answers with nothing', async () => {
    const log = await tap({ userAgent: DESKTOP, windows: (l) => [appWindow(l, { focus: async () => null })] })
    expect(log.opened).toEqual([TARGET])
  })

  it('does not wait forever on a window that never answers focus()', async () => {
    const log = await tap({ userAgent: DESKTOP, windows: (l) => [appWindow(l, { focus: () => new Promise(() => {}) })] })
    expect(log.opened).toEqual([TARGET])
  })

  it('asks the page to go to the workout itself when the worker cannot navigate it', async () => {
    const log = await tap({
      userAgent: DESKTOP,
      windows: (l) => [appWindow(l, { navigate: async () => { throw new TypeError('This service worker is not the client\'s active service worker.') } })],
    })
    expect(log.messages).toEqual([{ type: 'open-url', url: TARGET }])
  })

  it('opens the app itself when the notification carries no link', async () => {
    const log: Log = { opened: [], focused: 0, navigated: [], messages: [] }
    const handlers: Record<string, (event: unknown) => void> = {}
    const self = {
      registration: { scope: APP },
      location: new URL(`${APP}sw.js`),
      navigator: { userAgent: PHONE },
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        handlers[type] = handler
      },
      skipWaiting() {},
      clients: {
        matchAll: async () => [],
        openWindow: async (url: string) => {
          log.opened.push(url)
          return null
        },
      },
    }
    runInNewContext(source, { self, caches: {}, fetch: async () => ({}), URL, URLSearchParams, Response, console, setTimeout, clearTimeout, Promise })
    let pending: Promise<unknown> = Promise.resolve()
    handlers.notificationclick({
      action: '',
      notification: { close() {}, data: null },
      waitUntil: (promise: Promise<unknown>) => {
        pending = promise
      },
    })
    await pending
    expect(log.opened).toEqual([APP])
  })
})

interface Shown {
  title: string
  options: { body: string; lang: string; dir: string; tag: string; actions: { action: string; title: string }[]; data: { url: string } }
}

async function push(payload: unknown, raw = false): Promise<Shown[]> {
  const handlers: Record<string, (event: unknown) => void> = {}
  const shown: Shown[] = []
  const self = {
    registration: {
      scope: APP,
      showNotification: async (title: string, options: Shown['options']) => {
        shown.push({ title, options })
      },
    },
    location: new URL(`${APP}sw.js`),
    navigator: { userAgent: PHONE },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler
    },
    skipWaiting() {},
    clients: { matchAll: async () => [], openWindow: async () => null },
  }
  runInNewContext(source, { self, caches: {}, fetch: async () => ({}), URL, URLSearchParams, Response, console, setTimeout, clearTimeout, Promise })

  let pending: Promise<unknown> = Promise.resolve()
  handlers.push({
    data: raw
      ? { json: () => { throw new SyntaxError('not json') }, text: () => String(payload) }
      : { json: () => payload, text: () => JSON.stringify(payload) },
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise
    },
  })
  await pending
  return shown
}

describe('a workout reminder push', () => {
  it('points the notification at the training tab, with one Open action when it carries no snooze', async () => {
    const [shown] = await push({
      title: 'האימון של היום: אימון כוח A',
      body: 'כחצי שעה.',
      lang: 'he',
      dir: 'rtl',
      tag: 'skihero-workout-2026-12-14',
      tab: 'workouts',
    })
    expect(shown.title).toBe('האימון של היום: אימון כוח A')
    expect(shown.options.data.url).toBe('/SkiHero/?tab=workouts')
    expect(shown.options.tag).toBe('skihero-workout-2026-12-14')
    expect(shown.options.actions).toEqual([{ action: 'open', title: 'לאימון של היום' }])
  })

  it('words the action in English for an English reminder, left to right', async () => {
    const [shown] = await push({ title: "Today's session", body: '', lang: 'en', tab: 'workouts' })
    expect(shown.options.actions[0].title).toBe("Open today's workout")
    expect(shown.options.dir).toBe('ltr')
    expect(shown.options.lang).toBe('en')
  })

  it('still shows something for a push that is not JSON, opening the app itself', async () => {
    const [shown] = await push('plain text', true)
    expect(shown.title).toBe('SkiHero')
    expect(shown.options.body).toBe('plain text')
    expect(shown.options.data.url).toBe('/SkiHero/')
  })

  it('has a title of its own when the server sent none', async () => {
    const [shown] = await push({ body: 'x', lang: 'en' })
    expect(shown.title).toBe('Time for your workout')
  })
})

const SNOOZE = { url: 'https://example.supabase.co/functions/v1/snooze-reminder', token: 'user.2026-12-14.sig', minutes: 60 }

describe('a reminder that carries a snooze', () => {
  it('offers Snooze and Another time, in the reminder language', async () => {
    const [he] = await push({ title: 't', body: '', lang: 'he', tab: 'workouts', snooze: SNOOZE })
    expect(he.options.actions).toEqual([
      { action: 'snooze', title: 'נודניק לשעה' },
      { action: 'reschedule', title: 'שעה אחרת היום' },
    ])
    const [en] = await push({ title: 't', body: '', lang: 'en', tab: 'workouts', snooze: SNOOZE })
    expect(en.options.actions.map((a) => a.title)).toEqual(['Snooze 1 hour', 'Another time today'])
  })

  it('ignores a snooze that is not an https address with a token', async () => {
    const [shown] = await push({ title: 't', lang: 'he', tab: 'workouts', snooze: { url: 'http://x', token: 'a' } })
    expect(shown.options.actions).toEqual([{ action: 'open', title: 'לאימון של היום' }])
  })
})

/** A tap on one of the reminder's buttons, with the server answering `answer`. */
async function tapAction(action: string, answer: { ok: boolean; status?: number; body?: unknown } | 'offline') {
  const handlers: Record<string, (event: unknown) => void> = {}
  const log = { opened: [] as string[], fetched: [] as { url: string; body: unknown }[], shown: [] as Shown[] }
  const self = {
    registration: {
      scope: APP,
      showNotification: async (title: string, options: Shown['options']) => {
        log.shown.push({ title, options })
      },
    },
    location: new URL(`${APP}sw.js`),
    navigator: { userAgent: PHONE },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler
    },
    skipWaiting() {},
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => {
        log.opened.push(url)
        return null
      },
    },
  }
  const fetch = async (url: string, init: { body: string }) => {
    log.fetched.push({ url, body: JSON.parse(init.body) })
    if (answer === 'offline') throw new TypeError('Failed to fetch')
    return { ok: answer.ok, status: answer.status ?? 200, json: async () => answer.body }
  }
  runInNewContext(source, { self, caches: {}, fetch, URL, URLSearchParams, Response, console, setTimeout, clearTimeout, Promise })
  let pending: Promise<unknown> = Promise.resolve()
  handlers.notificationclick({
    action,
    notification: {
      close() {},
      tag: 'skihero-workout-2026-12-14',
      data: { url: '/SkiHero/?tab=workouts', lang: 'he', snooze: SNOOZE },
    },
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise
    },
  })
  await pending
  return log
}

describe("tapping a reminder's buttons", () => {
  it('Snooze asks the server to move the reminder, and says the new time in its place, quietly', async () => {
    const log = await tapAction('snooze', { ok: true, body: { ok: true, remindAt: '10:15' } })
    expect(log.fetched).toEqual([{ url: SNOOZE.url, body: { token: SNOOZE.token, minutes: 60 } }])
    expect(log.opened).toEqual([])
    expect(log.shown).toHaveLength(1)
    expect(log.shown[0].title).toBe('התזכורת תחזור ב-10:15')
    expect(log.shown[0].options.tag).toBe('skihero-workout-2026-12-14')
    expect((log.shown[0].options as unknown as { silent: boolean }).silent).toBe(true)
  })

  it('Snooze opens the time picker in the app when the server refuses or cannot be reached', async () => {
    for (const answer of [{ ok: false, status: 409 }, 'offline'] as const) {
      const log = await tapAction('snooze', answer)
      expect(log.opened).toEqual([`${APP}?tab=workouts&reminder=today`])
      expect(log.shown).toEqual([])
    }
  })

  it('Another time opens the app at the time picker', async () => {
    const log = await tapAction('reschedule', { ok: true })
    expect(log.fetched).toEqual([])
    expect(log.opened).toEqual([`${APP}?tab=workouts&reminder=today`])
  })

  it('a tap on the notification itself still opens the workout', async () => {
    const log = await tapAction('', { ok: true })
    expect(log.fetched).toEqual([])
    expect(log.opened).toEqual([`${APP}?tab=workouts`])
  })
})
