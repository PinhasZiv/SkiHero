// The periodic wake-up.
//
// A PWA cannot schedule itself: a service worker only runs when a push
// arrives. So "is a training reminder due now?" is worked out here. pg_cron
// calls this every 15 minutes (0001_skihero.sql). For everyone whose program
// is on, it asks workoutReminderDue() whether one of the day's reminders has
// just come due - 09:15 on a training day, the time they picked, and an
// evening nudge if nothing is logged yet - and pushes it to their devices.
//
// One row per person, day and slot in workout_reminder_log is the duplicate
// guard: two overlapping runs both try to insert it, and only the one that
// succeeds sends. A reminder moved to another time today (a snooze, or a time
// picked in the app - workout_reminder_overrides) is claimed on its own row
// instead, so a second snooze the same day can go out too.
//
// Each reminder carries a signed snooze token (_shared/snoozeToken.ts), so its
// "snooze" button can move it without the app being open.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { addDays, minutesOfDayIn, todayIn } from '../_shared/dates.ts'
import { loadConfig } from '../_shared/config.ts'
import { isLanguage, type Language } from '../_shared/messages.ts'
import { signSnoozeToken } from '../_shared/snoozeToken.ts'
import { sendPush, type PushTarget } from '../_shared/webpush.ts'
import {
  composeWorkoutReminder,
  snoozeTarget,
  SNOOZE_MINUTES,
  workoutReminderDue,
  type WorkoutReminderSettings,
} from '../_shared/workoutReminders.ts'
import { composeMorningCheck, morningCheckDue } from '../_shared/morningCheck.ts'
import { composeTripReminder, tripReminderDue } from '../_shared/tripReminders.ts'
import { weekStart, type DayRecord } from '../_shared/workoutSchedule.ts'

interface Profile {
  id: string
  display_name: string | null
  timezone: string
  language: Language | null
}

interface Subscription extends PushTarget {
  id: string
  user_id: string
  failure_count: number
}

// How long after a reminder's time we will still deliver. Wide enough to
// absorb cron jitter and a cold start; the log stops it repeating.
const WINDOW_MINUTES = Number(Deno.env.get('REMINDER_WINDOW_MINUTES') ?? '60')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const admin = createClient(
  SUPABASE_URL,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
)

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** One push to each of a person's devices, with the same bookkeeping for
 *  success, a dead endpoint and a transient failure. */
async function pushToSubscriptions(
  subs: Subscription[],
  payload: unknown,
  vapid: Parameters<typeof sendPush>[2],
): Promise<number> {
  let sent = 0
  for (const sub of subs) {
    const result = await sendPush(sub, payload, vapid)
    if (result.ok) {
      sent++
      await admin
        .from('push_subscriptions')
        .update({ last_sent_at: new Date().toISOString(), failure_count: 0 })
        .eq('id', sub.id)
    } else if (result.gone) {
      // The browser has forgotten this subscription; stop writing to it.
      await admin.from('push_subscriptions').delete().eq('id', sub.id)
    } else {
      console.error('push failed', sub.endpoint.slice(0, 60), result.status, result.detail)
      await admin
        .from('push_subscriptions')
        .update({ failure_count: sub.failure_count + 1 })
        .eq('id', sub.id)
    }
  }
  return sent
}

Deno.serve(async (request) => {
  const config = await loadConfig(admin)
  if (!config) return json({ error: 'not_configured' }, 500)

  // Deployed without JWT checks (pg_cron has no user session), so the shared
  // secret is what keeps this endpoint from being a free push cannon.
  if (request.headers.get('x-cron-secret') !== config.cronSecret) return json({ error: 'forbidden' }, 403)

  const url = new URL(request.url)
  // `?dry=1` reports who *would* be reminded, without sending or logging.
  // `?at=<ISO time>` (dry runs only) asks as if it were that moment.
  const dryRun = url.searchParams.get('dry') === '1'
  const at = dryRun ? url.searchParams.get('at') : null
  const now = at && !Number.isNaN(Date.parse(at)) ? new Date(at) : new Date()
  const utcToday = now.toISOString().slice(0, 10)

  const [profiles, subscriptions, workoutSettings] = await Promise.all([
    admin.from('profiles').select('id, display_name, timezone, language'),
    admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth, failure_count'),
    admin
      .from('workout_settings')
      .select('user_id, enabled, program_start, goal_date, return_date, phase, reminder_hour, reminder_minute, training_days')
      .eq('enabled', true),
  ])
  const failed = [profiles, subscriptions, workoutSettings].find((r) => r.error)
  if (failed?.error) {
    console.error('load failed', failed.error)
    return json({ error: failed.error.message }, 500)
  }

  const profilesById = new Map(((profiles.data ?? []) as Profile[]).map((p) => [p.id, p]))
  const subsByUser = new Map<string, Subscription[]>()
  for (const sub of (subscriptions.data ?? []) as Subscription[]) {
    const list = subsByUser.get(sub.user_id) ?? []
    list.push(sub)
    subsByUser.set(sub.user_id, list)
  }

  type WorkoutRow = WorkoutReminderSettings & { user_id: string; return_date: string | null }
  const candidates = ((workoutSettings.data ?? []) as WorkoutRow[]).filter(
    (row) => profilesById.has(row.user_id) && subsByUser.get(row.user_id)?.length,
  )
  const report: unknown[] = []
  let sent = 0

  if (candidates.length) {
    const userIds = candidates.map((row) => row.user_id)
    // Wide enough for every time zone's "today" and the week around it.
    const [climbs, sessions, overrides, mornings, skiDays] = await Promise.all([
      admin
        .from('workout_climbs')
        .select('user_id, climbed_on')
        .in('user_id', userIds)
        .gte('climbed_on', addDays(utcToday, -8))
        .lte('climbed_on', addDays(utcToday, 8)),
      // The whole week so far: a missed session moves to the next free day.
      admin
        .from('workout_sessions')
        .select('user_id, session_on, status')
        .in('user_id', userIds)
        .gte('session_on', addDays(utcToday, -8))
        .lte('session_on', addDays(utcToday, 1)),
      // A time picked for today only - today is within a day of UTC's.
      admin
        .from('workout_reminder_overrides')
        .select('user_id, local_date, remind_at, sent_at')
        .in('user_id', userIds)
        .gte('local_date', addDays(utcToday, -1))
        .lte('local_date', addDays(utcToday, 1)),
      // This morning's knee answers - today is within a day of UTC's.
      admin
        .from('workout_morning_checks')
        .select('user_id, check_on')
        .in('user_id', userIds)
        .gte('check_on', addDays(utcToday, -1))
        .lte('check_on', addDays(utcToday, 1)),
      // Today's end-of-day check on a ski day - today is within a day of UTC's.
      admin
        .from('workout_ski_days')
        .select('user_id, ski_on')
        .in('user_id', userIds)
        .gte('ski_on', addDays(utcToday, -1))
        .lte('ski_on', addDays(utcToday, 1)),
    ])
    const loadError = climbs.error ?? sessions.error ?? overrides.error ?? mornings.error ?? skiDays.error
    if (loadError) {
      console.error('loading workout days failed', loadError.message)
      return json({ error: loadError.message }, 500)
    }
    const overrideRows = (overrides.data ?? []) as {
      user_id: string
      local_date: string
      remind_at: number
      sent_at: string | null
    }[]
    const climbRows = (climbs.data ?? []) as { user_id: string; climbed_on: string }[]
    const sessionRows = (sessions.data ?? []) as { user_id: string; session_on: string; status: DayRecord['status'] }[]
    const morningRows = (mornings.data ?? []) as { user_id: string; check_on: string }[]
    const skiDayRows = (skiDays.data ?? []) as { user_id: string; ski_on: string }[]

    for (const row of candidates) {
      const profile = profilesById.get(row.user_id)
      if (!profile) continue
      const localDate = todayIn(profile.timezone, now)
      const ownSessions = sessionRows.filter((session) => session.user_id === row.user_id)
      const from = weekStart(localDate)
      const moved = overrideRows.find((o) => o.user_id === row.user_id && o.local_date === localDate) ?? null
      const localMinutes = minutesOfDayIn(profile.timezone, now)
      const language: Language = isLanguage(profile.language) ? profile.language : 'he'

      // The ski week: a morning warm-up reminder and an evening knee check, in place of the plan.
      const trip = tripReminderDue({
        enabled: row.enabled,
        goalDate: row.goal_date,
        returnDate: row.return_date,
        localDate,
        localMinutes,
        windowMinutes: WINDOW_MINUTES,
        checked: skiDayRows.some((d) => d.user_id === row.user_id && d.ski_on === localDate),
      })
      if (trip) {
        const words = composeTripReminder(trip, language)
        if (dryRun) {
          report.push({ workout: { user: profile.display_name ?? row.user_id, slot: trip, body: words.body } })
        } else {
          const claim = await admin
            .from('workout_reminder_log')
            .insert({ user_id: row.user_id, local_date: localDate, slot: trip })
            .select('user_id')
          if (!claim.error && claim.data?.length) {
            sent += await pushToSubscriptions(
              subsByUser.get(row.user_id) ?? [],
              {
                title: words.title,
                body: words.body,
                lang: language,
                dir: language === 'he' ? 'rtl' : 'ltr',
                tag: `skihero-${trip}-${localDate}`,
                tab: 'workouts',
              },
              config.vapid,
            )
          }
        }
        continue
      }

      // The morning after a session: one question about the knee, at 08:00.
      const yesterday = ownSessions.find((session) => session.session_on === addDays(localDate, -1))?.status ?? null
      const morningDue = morningCheckDue({
        active: row.enabled && localDate >= row.program_start && localDate < row.goal_date,
        yesterday,
        answered: morningRows.some((m) => m.user_id === row.user_id && m.check_on === localDate),
        localMinutes,
        windowMinutes: WINDOW_MINUTES,
      })
      if (morningDue) {
        const morning = composeMorningCheck(language)
        if (dryRun) {
          report.push({ workout: { user: profile.display_name ?? row.user_id, slot: 'morning', body: morning.body } })
        } else {
          const claim = await admin
            .from('workout_reminder_log')
            .insert({ user_id: row.user_id, local_date: localDate, slot: 'morning' })
            .select('user_id')
          if (!claim.error && claim.data?.length) {
            sent += await pushToSubscriptions(
              subsByUser.get(row.user_id) ?? [],
              {
                title: morning.title,
                body: morning.body,
                lang: language,
                dir: language === 'he' ? 'rtl' : 'ltr',
                // Its own tag, so it never replaces the day's workout reminder.
                tag: `skihero-morning-${localDate}`,
                tab: 'workouts',
              },
              config.vapid,
            )
          }
        }
      }

      const due = workoutReminderDue({
        settings: row,
        climbDates: climbRows.filter((climb) => climb.user_id === row.user_id).map((climb) => climb.climbed_on),
        logged: ownSessions.some((session) => session.session_on === localDate),
        records: ownSessions
          .filter((session) => session.session_on >= from && session.session_on < localDate)
          .map((session) => ({ date: session.session_on, status: session.status })),
        localDate,
        localMinutes,
        windowMinutes: WINDOW_MINUTES,
        override: moved ? { remindAt: moved.remind_at, sent: moved.sent_at !== null } : null,
      })
      if (!due) continue
      const { title, body } = composeWorkoutReminder(due, language)

      if (dryRun) {
        report.push({ workout: { user: profile.display_name ?? row.user_id, slot: due.slot, body } })
        continue
      }

      // A moved reminder is claimed on its own row, for the time it was moved
      // to: a newer time for the same day is a new claim.
      const claim =
        due.slot === 'later' && moved
          ? await admin
              .from('workout_reminder_overrides')
              .update({ sent_at: new Date().toISOString() })
              .eq('user_id', row.user_id)
              .eq('local_date', localDate)
              .eq('remind_at', moved.remind_at)
              .is('sent_at', null)
              .select('user_id')
          : await admin
              .from('workout_reminder_log')
              .insert({ user_id: row.user_id, local_date: localDate, slot: due.slot })
              .select('user_id')
      if (claim.error || !claim.data?.length) continue // already sent

      // The snooze button only when a snooze still lands today.
      const snooze =
        snoozeTarget(localMinutes, SNOOZE_MINUTES) === null
          ? undefined
          : {
              url: `${SUPABASE_URL}/functions/v1/snooze-reminder`,
              token: await signSnoozeToken(config.cronSecret, row.user_id, localDate),
              minutes: SNOOZE_MINUTES,
            }

      sent += await pushToSubscriptions(
        subsByUser.get(row.user_id) ?? [],
        {
          title,
          body,
          lang: language,
          dir: language === 'he' ? 'rtl' : 'ltr',
          // One tag a day: a later reminder replaces the earlier one.
          tag: `skihero-workout-${localDate}`,
          tab: 'workouts',
          snooze,
        },
        config.vapid,
      )
    }
  }

  return json({ ok: true, dryRun, sent, checked: candidates.length, report })
})
