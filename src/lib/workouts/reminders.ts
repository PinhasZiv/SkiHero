// Today's reminders as the app shows them, and moving today's one. The rules
// themselves are the server's (supabase/functions/_shared/workoutReminders.ts),
// re-exported so the screen lists exactly what send-reminders will send.

export {
  LAST_MINUTE,
  reminderSchedule,
  snoozeTarget,
  type ScheduledReminder,
} from '../../../supabase/functions/_shared/workoutReminders.ts'

import { LAST_MINUTE, reminderSchedule } from '../../../supabase/functions/_shared/workoutReminders.ts'

/** The quick choices on the "change today's reminder" sheet, in minutes. */
export const SNOOZE_CHOICES = [30, 60, 120] as const

/** "09:05" for 545 minutes. */
export function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Minutes since midnight from a time field ("16:30"), or null for anything else. */
export function minutesOfField(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return hour * 60 + minute
}

export type PickProblem = 'noTime' | 'past' | null

/** Why a time picked for today cannot be used, or null when it can. */
export function pickProblem(value: string, nowMinutes: number): PickProblem {
  const at = minutesOfField(value)
  if (at === null) return 'noTime'
  if (at <= nowMinutes || at > LAST_MINUTE) return 'past'
  return null
}

/**
 * Today's reminder times in the order of the day, the time it was moved to
 * (if it was), and whether the 20:00 one is still among them. The whole day
 * is listed, past times included, so the line reads the same all day.
 */
export function todaysReminders(
  settings: { reminder_hour: number | null; reminder_minute: number },
  remindAt: number | null,
): { times: string[]; moved: string | null; evening: boolean } {
  const list = reminderSchedule(settings, remindAt === null ? null : { remindAt })
  const moved = list.find((item) => item.slot === 'later')
  return {
    times: [...list].sort((a, b) => a.at - b.at).map((item) => clock(item.at)),
    moved: moved ? clock(moved.at) : null,
    evening: list.some((item) => item.slot === 'evening'),
  }
}
