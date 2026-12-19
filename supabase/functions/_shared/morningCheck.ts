// The morning after a session, one question about the knee. In the pain
// monitoring model the plan follows, what decides is whether pain has settled
// by the next morning - not only how it felt right after the workout.
// Shared by the reminder function (when to ask) and the app (whether to show
// the question), so the two cannot disagree.

import type { Language } from './messages.ts'

/** 08:00 on the person's own clock. */
export const MORNING_MINUTES = 8 * 60

/** The question stays on the training screen until noon. */
export const MORNING_UNTIL_MINUTES = 12 * 60

export type SessionStatus = 'done' | 'partial' | 'skipped'

export interface MorningInput {
  /** The program is switched on and running today. */
  active: boolean
  /** What was logged yesterday, if anything. */
  yesterday: SessionStatus | null
  /** Today's morning answer is already in. */
  answered: boolean
}

/** Whether there is a morning question to ask today at all. */
export function asksMorningCheck(input: MorningInput): boolean {
  return input.active && !input.answered && (input.yesterday === 'done' || input.yesterday === 'partial')
}

/** Whether the push goes out now: once, in the window after 08:00. */
export function morningCheckDue(input: MorningInput & { localMinutes: number; windowMinutes: number }): boolean {
  const since = input.localMinutes - MORNING_MINUTES
  return asksMorningCheck(input) && since >= 0 && since < input.windowMinutes
}

/** Whether the training screen still shows the question. */
export function showsMorningCheck(input: MorningInput & { localMinutes: number }): boolean {
  return asksMorningCheck(input) && input.localMinutes < MORNING_UNTIL_MINUTES
}

export function composeMorningCheck(language: Language): { title: string; body: string } {
  return language === 'he'
    ? { title: 'איך הברך הבוקר?', body: 'שאלה אחת על הברך אחרי האימון של אתמול. לוקח עשר שניות.' }
    : { title: 'How is the knee this morning?', body: "One question about the knee after yesterday's workout. Ten seconds." }
}
