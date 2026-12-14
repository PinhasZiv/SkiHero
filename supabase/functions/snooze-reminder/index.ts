// The "snooze" button on a training reminder.
//
// The service worker calls this when the button is tapped. It has no sign-in
// of its own, so the reminder carried a signed token (_shared/snoozeToken.ts)
// naming the person and the day. That token is the whole authorization: it
// can move one person's reminder for that one day, later the same day, and
// nothing else. Deployed without JWT checks for that reason.
//
// The new time goes into workout_reminder_overrides, the same row the app
// writes when the time is picked there, and send-reminders sends it.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { loadConfig } from '../_shared/config.ts'
import { minutesOfDayIn, todayIn } from '../_shared/dates.ts'
import { readSnoozeToken } from '../_shared/snoozeToken.ts'
import { snoozeTarget, SNOOZE_MINUTES } from '../_shared/workoutReminders.ts'

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
)

// The app is served from another origin (GitHub Pages), so the browser asks
// first. The token, not the origin, is what is checked.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  let body: { token?: unknown; minutes?: unknown }
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  const minutes = body.minutes === undefined ? SNOOZE_MINUTES : Number(body.minutes)
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) return json({ error: 'bad_request' }, 400)

  const config = await loadConfig(admin)
  if (!config) return json({ error: 'not_configured' }, 500)

  const claim = await readSnoozeToken(config.cronSecret, body.token)
  if (!claim) return json({ error: 'forbidden' }, 403)

  const profile = await admin.from('profiles').select('timezone').eq('id', claim.userId).maybeSingle()
  if (profile.error) return json({ error: profile.error.message }, 500)
  if (!profile.data) return json({ error: 'forbidden' }, 403)

  // A reminder from yesterday still in the tray cannot move today's.
  const now = new Date()
  if (todayIn(profile.data.timezone, now) !== claim.localDate) return json({ error: 'expired' }, 410)

  const remindAt = snoozeTarget(minutesOfDayIn(profile.data.timezone, now), minutes)
  if (remindAt === null) return json({ error: 'too_late' }, 409)

  const saved = await admin.from('workout_reminder_overrides').upsert({
    user_id: claim.userId,
    local_date: claim.localDate,
    remind_at: remindAt,
    sent_at: null,
    updated_at: now.toISOString(),
  })
  if (saved.error) {
    console.error('saving the snooze failed', saved.error.message)
    return json({ error: saved.error.message }, 500)
  }
  return json({ ok: true, remindAt: clock(remindAt) })
})
