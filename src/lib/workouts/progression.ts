// Progress inside a phase (L3): each dose of the main work becomes a ladder
// of three steps, moved by how the exercise felt and how the knee answered.
// Up a step after "too easy" in two sessions in a row with a green knee after
// both; down a step after "too hard", a red knee, or a yellow knee twice in a
// row; otherwise stay. Every phase starts on step 1. The knee limits (bend
// angles, no twisting on a bent knee, jumps only when cleared) are part of
// the exercises, not the dose, so no step ever changes them.

import { daysBetween } from '../dates'
import { parseDose } from './dose'
import type { Feel } from './guided'
import { kneeLight, morningBaseline, type Light } from './knee'
import type { ExerciseId, Localized, Prescription } from './program'

export type Level = 1 | 2 | 3

/** What one session said about one exercise, oldest first. */
export interface LevelEntry {
  feel: Feel | null
  /** The knee's light after that session, if known. */
  light: Light | null
}

/** Balance exercises step up by making the ground or the eyes harder, not by time. */
const BALANCE: readonly ExerciseId[] = ['single_leg_stance', 'unstable_stance', 'perturbation_stance']

export type LadderKind = 'reps' | 'hold' | 'balance'

/** How a prescription's ladder climbs, or null for work that stays as written. */
export function ladderKind(prescription: Prescription): LadderKind | null {
  if (prescription.power) return null
  if (BALANCE.includes(prescription.exercise)) return 'balance'
  const dose = parseDose(prescription.dose)
  if (!dose || dose.sets < 2) return null
  if (dose.seconds !== null) return 'hold'
  if (dose.reps !== null && dose.holdSeconds === null) return 'reps'
  return null
}

/** The step an exercise has reached, replaying its sessions in this phase. */
export function exerciseLevel(entries: readonly LevelEntry[]): Level {
  let level: Level = 1
  let easyRun = 0
  let yellowRun = 0
  for (const entry of entries) {
    yellowRun = entry.light === 'yellow' ? yellowRun + 1 : 0
    if (entry.feel === 'hard' || entry.light === 'red' || yellowRun >= 2) {
      level = Math.max(1, level - 1) as Level
      easyRun = 0
      yellowRun = 0
      continue
    }
    easyRun = entry.feel === 'easy' && entry.light === 'green' ? easyRun + 1 : 0
    if (easyRun >= 2) {
      level = Math.min(3, level + 1) as Level
      easyRun = 0
    }
  }
  return level
}

/** The third week of phases 2 and 3 is a light week: step 1 with one set fewer. */
export function isLightWeek(phase: number, phaseStartedOn: string, date: string): boolean {
  if (phase !== 2 && phase !== 3) return false
  const days = daysBetween(phaseStartedOn, date)
  return days >= 14 && days < 21
}

const CUES: Record<LadderKind, Partial<Record<Level, Localized>>> = {
  reps: { 3: { he: 'ירידה איטית של 3 שניות בכל חזרה', en: 'Lower slowly over 3 seconds each rep' } },
  hold: {},
  balance: {
    2: { he: 'עיניים עצומות או על משטח רך', en: 'Eyes closed or on a soft surface' },
    3: { he: 'עם הסחת דעת: זריקת כדור או סיבוב ראש', en: 'With a distraction: tossing a ball or turning the head' },
  },
}

const mapBoth = (dose: Localized, fn: (text: string) => string): Localized => ({ he: fn(dose.he), en: fn(dose.en) })

/** A prescription at a step: the dose and a cue change, the exercise never does. */
export function atLevel(prescription: Prescription, level: Level, lightWeek = false): Prescription {
  const kind = ladderKind(prescription)
  if (!kind) return prescription
  if (lightWeek) {
    return { ...prescription, dose: mapBoth(prescription.dose, (t) => t.replace(/^(\d+)(\s*×)/, (_, n: string, x: string) => `${Math.max(1, Number(n) - 1)}${x}`)) }
  }
  if (level === 1) return prescription
  let dose = prescription.dose
  if (kind === 'reps') dose = mapBoth(dose, (t) => t.replace(/^(\d+\s*×\s*)(\d+)/, (_, head: string, reps: string) => `${head}${Number(reps) + 2}`))
  if (kind === 'hold') {
    const add = level === 2 ? 10 : 20
    // A range ("45–60 s") moves both ends.
    dose = mapBoth(dose, (t) =>
      t.replace(/^(\d+\s*×\s*)(\d+)(?:(\s*[–-]\s*)(\d+))?/, (_, head: string, low: string, dash?: string, high?: string) =>
        `${head}${Number(low) + add}${dash && high ? `${dash}${Number(high) + add}` : ''}`,
      ),
    )
  }
  const cue = CUES[kind][level]
  return { ...prescription, dose, ...(cue ? { cue } : {}), level }
}

/** The light of a session: its own check, then the next morning's answer against the usual mornings. */
export function sessionLight(
  session: { session_on: string; status: string; pain: number | null; new_swelling: boolean | null; gave_way: boolean | null },
  mornings: readonly { check_on: string; pain: number; more_swelling: boolean }[],
): Light | null {
  if (session.status === 'skipped') return null
  const checkIn =
    session.pain === null ? null : { pain: session.pain, newSwelling: session.new_swelling === true, gaveWay: session.gave_way === true }
  const next = mornings.find((m) => daysBetween(session.session_on, m.check_on) === 1) ?? null
  const before = mornings.filter((m) => m.check_on <= session.session_on).slice(-7).map((m) => m.pain)
  if (!checkIn && !next) return null
  return kneeLight(checkIn, next ? { pain: next.pain, moreSwelling: next.more_swelling } : null, morningBaseline(before)).light
}

/**
 * Each exercise's sessions in the current phase, oldest first, with how it
 * felt and the knee's light after it.
 */
export function levelHistory(
  days: readonly { session: { session_on: string; status: string; pain: number | null; new_swelling: boolean | null; gave_way: boolean | null }; logs: readonly { exercise_id: string; sets_done: number; feel?: Feel | null }[] }[],
  mornings: readonly { check_on: string; pain: number; more_swelling: boolean }[],
  phaseStartedOn: string,
  before: string,
): Map<string, LevelEntry[]> {
  const history = new Map<string, LevelEntry[]>()
  const inPhase = days
    .filter((day) => day.session.session_on >= phaseStartedOn && day.session.session_on < before && day.session.status !== 'skipped')
    .sort((a, b) => (a.session.session_on < b.session.session_on ? -1 : 1))
  for (const day of inPhase) {
    const light = sessionLight(day.session, mornings)
    for (const log of day.logs) {
      if (log.sets_done <= 0) continue
      const list = history.get(log.exercise_id) ?? []
      list.push({ feel: log.feel ?? null, light })
      history.set(log.exercise_id, list)
    }
  }
  return history
}
