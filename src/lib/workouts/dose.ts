// The plan writes each dose as text ("3 × 8 each leg", "3 × 30 s"). The
// guided session needs it as numbers: how many sets, reps or seconds, and
// whether each leg takes a turn. The English wording is the one parsed, as
// it is the same in both languages' plans; program.test checks that every
// dose in the program parses.

import type { Localized } from './program'

export interface Dose {
  sets: number
  /** Reps per set, for a dose counted in reps. */
  reps: number | null
  /** A timed set, in seconds ("3 × 30 s", "45 s"). */
  seconds: number | null
  /** A timed block, in minutes ("6 min"). */
  minutes: number | null
  /** A hold inside each rep ("2 × 10, 5 s hold"). */
  holdSeconds: number | null
  /** Done on each leg (or side, or way) in turn. */
  perSide: boolean
}

const SIDE = /\s+each\s+(?:leg|side|way)$/

export function parseDose(dose: Localized): Dose | null {
  let text = dose.en.trim()
  let holdSeconds: number | null = null
  const hold = /,\s*(\d+)\s*s\s+hold$/.exec(text)
  if (hold) {
    holdSeconds = Number(hold[1])
    text = text.slice(0, hold.index)
  }
  const perSide = SIDE.test(text)
  text = text.replace(SIDE, '')
  const base = { reps: null, seconds: null, minutes: null, holdSeconds, perSide }

  let match = /^(\d+)\s*min$/.exec(text)
  if (match) return { ...base, sets: 1, minutes: Number(match[1]) }
  match = /^(\d+)\s*s$/.exec(text)
  if (match) return { ...base, sets: 1, seconds: Number(match[1]) }
  match = /^(\d+)(?:\s+steps)?$/.exec(text)
  if (match) return { ...base, sets: 1, reps: Number(match[1]) }
  // A range takes its lower end: "45–60 s" holds for 45.
  match = /^(\d+)\s*×\s*(\d+)(?:\s*[–-]\s*\d+)?\s*s$/.exec(text)
  if (match) return { ...base, sets: Number(match[1]), seconds: Number(match[2]) }
  match = /^(\d+)\s*×\s*(\d+)(?:\s+steps)?$/.exec(text)
  if (match) return { ...base, sets: Number(match[1]), reps: Number(match[2]) }
  return null
}

/** Seconds a timed set or block lasts, or null for a dose counted in reps. */
export function workSeconds(dose: Dose): number | null {
  if (dose.seconds !== null) return dose.seconds
  if (dose.minutes !== null) return dose.minutes * 60
  return null
}
