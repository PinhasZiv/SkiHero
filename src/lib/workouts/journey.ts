// The journey to the summit (L4): the program drawn as a path from the base
// to the peak, one station per phase, with a dot where the person is now.
// The dot sits in the current phase - the person's own, not the calendar's -
// and moves along it with the days of that phase's planned span.

import { daysBetween } from '../dates'
import type { Phase } from './schedule'
import type { WorkoutSettings } from './today'
import { phaseCalendar } from './viewer'

/** The path's points: the five stations, then the summit (the flight). In a 300 × 140 drawing. */
export const STATIONS: readonly (readonly [number, number])[] = [
  [24, 122],
  [84, 98],
  [140, 104],
  [190, 70],
  [238, 54],
  [278, 18],
]

export interface JourneyPoint {
  phase: Phase
  /** How far through the current phase, 0 to 1. */
  within: number
  x: number
  y: number
}

/** Where the dot goes today. */
export function journeyPoint(settings: WorkoutSettings, today: string): JourneyPoint {
  const phase = settings.phase
  const span = phaseCalendar(settings, today).find((s) => s.phase === phase)
  let within = 0
  if (span) {
    const length = daysBetween(span.from, span.to) + 1
    within = Math.min(0.9, Math.max(0, daysBetween(span.from, today) / length))
  }
  const [x1, y1] = STATIONS[phase - 1]
  const [x2, y2] = STATIONS[phase]
  return { phase, within, x: Math.round(x1 + (x2 - x1) * within), y: Math.round(y1 + (y2 - y1) * within) }
}
