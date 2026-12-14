// Day arithmetic on `YYYY-MM-DD` strings, and "today" in a timezone.
//
// The workout schedule shared with the server (lib/workouts/schedule.ts, a
// re-export of supabase/functions/_shared/workoutSchedule.ts) has its own
// copies of these; the app keeps its own small set so nothing else on the
// client depends on server files.

const MS_PER_DAY = 86_400_000

/** Parses `YYYY-MM-DD` as a UTC midnight instant, purely for day arithmetic. */
function toUtcMillis(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** `YYYY-MM-DD` from a Date's UTC fields. */
function formatIso(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Whole days from `from` to `to`. Both are `YYYY-MM-DD`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMillis(to) - toUtcMillis(from)) / MS_PER_DAY)
}

export function addDays(isoDate: string, days: number): string {
  return formatIso(new Date(toUtcMillis(isoDate) + days * MS_PER_DAY))
}

/** Today's date in the given IANA timezone, as `YYYY-MM-DD`. An unknown
 *  timezone falls back to the device's own. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' }
  try {
    // en-CA formats as YYYY-MM-DD, which is exactly the shape that is stored.
    return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: timezone }).format(now)
  } catch {
    return new Intl.DateTimeFormat('en-CA', options).format(now)
  }
}
