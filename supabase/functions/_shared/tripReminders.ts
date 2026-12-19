// The ski week (L5): from the flight to the day back, the training plan
// gives way to ski days. Each morning a reminder for the 8-minute warm-up
// and the brace; each evening one for the end-of-day knee check, unless it
// is already done. Shared by the app and the reminder Edge Function, so both
// agree on which days are ski days.

import type { Language } from './messages.ts'

/** The morning warm-up reminder, local time. */
export const TRIP_MORNING_MINUTES = 7 * 60 + 30
/** The end-of-day knee check reminder, local time. */
export const TRIP_EVENING_MINUTES = 18 * 60 + 30

export type TripSlot = 'trip_morning' | 'trip_evening'

/** True on a ski day: from the flight (the goal date) up to the day before the return. */
export function inTrip(goalDate: string, returnDate: string | null | undefined, localDate: string): boolean {
  return Boolean(returnDate) && localDate >= goalDate && localDate < (returnDate as string)
}

export interface TripReminderInput {
  enabled: boolean
  goalDate: string
  returnDate: string | null | undefined
  localDate: string
  localMinutes: number
  windowMinutes: number
  /** The end-of-day check is already saved for today. */
  checked: boolean
}

/** The trip reminder due now, if any. */
export function tripReminderDue(input: TripReminderInput): TripSlot | null {
  if (!input.enabled || !inTrip(input.goalDate, input.returnDate, input.localDate)) return null
  const within = (at: number) => input.localMinutes - at >= 0 && input.localMinutes - at < input.windowMinutes
  if (within(TRIP_MORNING_MINUTES)) return 'trip_morning'
  if (!input.checked && within(TRIP_EVENING_MINUTES)) return 'trip_evening'
  return null
}

export function composeTripReminder(slot: TripSlot, language: Language): { title: string; body: string } {
  if (slot === 'trip_morning') {
    return language === 'he'
      ? { title: 'בוקר טוב, יום סקי', body: 'חימום של 8 דקות לפני העלייה למסלול, והסד על הברך.' }
      : { title: 'Good morning, ski day', body: 'An 8-minute warm-up before the first run, and the brace on the knee.' }
  }
  return language === 'he'
    ? { title: 'איך הברך אחרי יום הסקי?', body: 'בדיקה קצרה של סוף היום, כדי לדעת אם מחר יום רגיל או יום קל.' }
    : { title: 'How is the knee after skiing?', body: 'A short end-of-day check, to know whether tomorrow is a normal day or a light one.' }
}
