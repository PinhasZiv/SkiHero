/* SkiHero service worker.
 *
 * Three jobs:
 *   1. Receive push messages (the workout reminders) while the app is closed
 *      and show the notification.
 *   2. Open (or focus) the app where that notification points - today's
 *      workout - when it is tapped.
 *   3. The reminder's two buttons: "snooze" moves today's reminder an hour on
 *      without opening the app, and "another time" opens the app at the
 *      picker for today's time.
 *
 * Caching is deliberately modest. The app is useless without the network
 * anyway, so the cache exists to make a warm start instant, not to fake an
 * offline mode that would show a stale workout.
 */

// Stamped with a hash of the build at build time (scripts/swVersion.ts), so
// each deploy gets a fresh cache - see 'activate' below for what is dropped.
const CACHE = 'skihero-v1'
const SCOPE_PATH = new URL(self.registration.scope).pathname
// Remembers which cache the version before this one used, so it survives
// exactly one deploy - see 'activate'.
const META_CACHE = 'skihero-meta'
const META_KEY = `${SCOPE_PATH}__skihero_meta__`

// The notification body/title come from the server already worded in the
// person's own language, but the action button title is drawn locally - it
// never went through that path, so it needs its own tiny lookup by the same
// `lang` field.
const ACTION_LABELS = {
  he: { open: 'לאימון של היום', snooze: 'נודניק לשעה', other: 'שעה אחרת היום' },
  en: { open: "Open today's workout", snooze: 'Snooze 1 hour', other: 'Another time today' },
}
// What the tray says once a snooze went through, with the time it moved to.
const SNOOZED = {
  he: (time) => ({ title: `התזכורת תחזור ב-${time}`, body: 'אפשר לשנות את השעה במסך האימון.' }),
  en: (time) => ({ title: `Reminder moved to ${time}`, body: 'You can change the time on the training screen.' }),
}
const FALLBACK_TITLE = { he: 'הגיע הזמן לאימון', en: 'Time for your workout' }

/**
 * The app shell from the server itself, never the browser's HTTP cache.
 * GitHub Pages lets browsers reuse a page for 10 minutes, so a plain fetch
 * right after a deploy could hand back the previous version's HTML - which
 * names files the deploy just removed. That was the white screen. Revalidating
 * costs one small request (a 304 when nothing changed).
 */
function fetchFresh(url) {
  return fetch(url, { cache: 'no-cache', credentials: 'same-origin' })
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        fetchFresh(SCOPE_PATH).then((response) => (response.ok ? cache.put(SCOPE_PATH, response) : undefined)),
      )
      .catch(() => {}),
  )
  self.skipWaiting()
})

// Keeps this version's cache and the one before it, and drops anything older.
// Dropping the previous one right away used to strand a copy of the app still
// open on that version (or one whose page came from the HTTP cache): its
// files were gone from the phone and, after the deploy, from the server too.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const meta = await caches.open(META_CACHE)
      const saved = await meta.match(META_KEY)
      const record = saved ? await saved.json().catch(() => ({})) : {}
      const previous = record.current && record.current !== CACHE ? record.current : (record.previous ?? null)
      const keep = new Set([CACHE, META_CACHE, previous].filter(Boolean))
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))
      await meta.put(META_KEY, new Response(JSON.stringify({ current: CACHE, previous })))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // never cache Supabase calls

  // Navigations: the newest shell from the server, so a deploy is picked up
  // at once; the cached one only when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetchFresh(request.url)
        // A navigation may not be answered with a redirected response; let
        // the browser follow any redirect itself.
        .then((response) => (response.redirected ? fetch(request) : response))
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(SCOPE_PATH, copy)).catch(() => {})
          }
          return response
        })
        // This version's own shell first - the previous one is still cached.
        .catch(() =>
          caches
            .open(CACHE)
            .then((cache) => cache.match(SCOPE_PATH))
            .then((hit) => hit || caches.match(SCOPE_PATH))
            .then((hit) => hit || Response.error()),
        ),
    )
    return
  }

  // Built assets carry a content hash in the filename, so a cache hit - in
  // this version's cache or the previous one's - is always the right answer.
  if (/\.(js|css|png|svg|webmanifest|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            // Never keep an error: a 404 cached once would stay a 404.
            if (response.ok) {
              const copy = response.clone()
              caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {})
            }
            return response
          }),
      ),
    )
  }
})

/** Where tapping the notification lands: the tab it names, if any - a
 *  workout reminder sends `tab: 'workouts'`. */
function notificationUrl(payload) {
  const params = new URLSearchParams()
  if (payload.tab) params.set('tab', payload.tab)
  const query = params.toString()
  return query ? `${SCOPE_PATH}?${query}` : SCOPE_PATH
}

/** The training screen with the picker for today's reminder time open. */
const PICK_TIME_URL = `${SCOPE_PATH}?tab=workouts&reminder=today`

/** A snooze the server can act on: its address and the signed token. */
function snoozeOf(payload) {
  const snooze = payload.snooze
  if (!snooze || typeof snooze.url !== 'string' || typeof snooze.token !== 'string') return null
  if (!snooze.url.startsWith('https://')) return null
  return { url: snooze.url, token: snooze.token, minutes: Number(snooze.minutes) || 60 }
}

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { title: 'SkiHero', body: event.data ? event.data.text() : '' }
  }

  const lang = payload.lang === 'en' ? 'en' : 'he'
  const labels = ACTION_LABELS[lang]
  const snooze = snoozeOf(payload)
  const options = {
    body: payload.body || '',
    // The interface is Hebrew by default, so the notification is laid out
    // right to left too - otherwise the tray renders the punctuation on the
    // wrong side.
    lang,
    dir: payload.dir || (lang === 'he' ? 'rtl' : 'ltr'),
    // A stable tag replaces the day's earlier reminder instead of stacking.
    tag: payload.tag || 'skihero',
    renotify: true,
    icon: `${SCOPE_PATH}icons/icon-192.png`,
    badge: `${SCOPE_PATH}icons/badge-96.png`,
    vibrate: [120, 60, 120],
    data: { url: notificationUrl(payload), lang, snooze },
    // Tapping the notification itself already opens today's workout, so the
    // buttons are for moving the reminder when the server allows it.
    actions: snooze
      ? [
          { action: 'snooze', title: labels.snooze },
          { action: 'reschedule', title: labels.other },
        ]
      : [{ action: 'open', title: labels.open }],
  }

  event.waitUntil(self.registration.showNotification(payload.title || FALLBACK_TITLE[lang], options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const absolute = (path) => new URL(path, self.location.origin).href

  if (event.action === 'snooze' && data.snooze) {
    event.waitUntil(snoozeReminder(data, event.notification.tag))
    return
  }
  if (event.action === 'reschedule') {
    event.waitUntil(openApp(absolute(PICK_TIME_URL)))
    return
  }
  event.waitUntil(openApp(absolute(data.url || SCOPE_PATH)))
})

/**
 * Moves today's reminder on without opening the app, and says so in the tray
 * (quietly, in the reminder's place). When the server cannot be reached or
 * refuses, the app opens at the time picker instead, so the tap is never
 * lost.
 */
async function snoozeReminder(data, tag) {
  const lang = data.lang === 'en' ? 'en' : 'he'
  try {
    const response = await fetch(data.snooze.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: data.snooze.token, minutes: data.snooze.minutes }),
    })
    if (!response.ok) throw new Error(`snooze refused: ${response.status}`)
    const result = await response.json()
    const { title, body } = SNOOZED[lang](result.remindAt)
    await self.registration.showNotification(title, {
      body,
      lang,
      dir: lang === 'he' ? 'rtl' : 'ltr',
      tag: tag || 'skihero',
      silent: true,
      icon: `${SCOPE_PATH}icons/icon-192.png`,
      badge: `${SCOPE_PATH}icons/badge-96.png`,
      data: { url: notificationUrl({ tab: 'workouts' }), lang },
    })
  } catch {
    // The tap gave this worker one window interaction; it is still unspent.
    await openApp(new URL(PICK_TIME_URL, self.location.origin).href)
  }
}

// How long a window gets to answer focus() before the tap opens a fresh one.
const FOCUS_TIMEOUT_MS = 1500

function isPhone() {
  const data = self.navigator.userAgentData
  if (data && typeof data.mobile === 'boolean') return data.mobile
  return /Android|iPhone|iPad|iPod|Mobile/i.test(self.navigator.userAgent || '')
}

/**
 * Brings the app up at `url` after a notification tap.
 *
 * Chrome grants the tap a single "window interaction", and focus() and
 * openWindow() each spend it - so whichever is called first is the only one
 * that can bring a window up. On a phone, focus() on an app sitting in the
 * background (or frozen there by Android) can fail or never answer, leaving
 * the tap with no result at all. openWindow() is how the phone launches the
 * installed app at a URL, running or not, so that is the one used there.
 * focus() is kept for an app already on screen, and for desktops, where it
 * brings the existing window forward instead of opening another.
 */
async function openApp(url) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const app = windows.find((client) => new URL(client.url).pathname.startsWith(SCOPE_PATH))
  if (!app || (isPhone() && app.visibilityState !== 'visible')) return self.clients.openWindow(url)

  const focused = await Promise.race([
    app.focus().catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), FOCUS_TIMEOUT_MS)),
  ])
  // Chrome has spent the tap by now, but other browsers may still allow this.
  if (!focused) return self.clients.openWindow(url).catch(() => null)

  try {
    return await focused.navigate(url)
  } catch {
    // navigate() only works on a page this worker controls - one opened
    // before the worker took over is asked to go there itself (see main.tsx).
    focused.postMessage({ type: 'open-url', url })
    return focused
  }
}
