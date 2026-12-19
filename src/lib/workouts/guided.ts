// The guided session: one exercise at a time, set by set, with the rest in
// between, so the whole workout runs from one "start" tap. Pure functions over
// the day's items; the screen keeps the state and draws it.

import { parseDose, type Dose } from './dose'
import { REST_SECONDS } from './insights'
import type { WorkoutItem } from './today'

export type Side = 'left' | 'right' | null
export type Feel = 'easy' | 'right' | 'hard'
export const FEELS: Feel[] = ['easy', 'right', 'hard']

export interface GuidedState {
  /** The exercise on screen, by its place in the day's list. */
  index: number
  /** 1-based. */
  set: number
  /** For an exercise done on each leg in turn: which leg now. Left first. */
  side: Side
  stage: 'work' | 'rest' | 'feel' | 'finished'
  /** Exercises finished, by id. */
  done: string[]
}

export type GuidedEvent = 'setDone' | 'restOver' | 'next' | 'skip' | 'back' | 'feel'

/** The dose as numbers; a dose the parser does not know counts as one set. */
export function doseOf(item: WorkoutItem): Dose {
  return (
    parseDose(item.prescription.dose) ?? {
      sets: 1,
      reps: null,
      seconds: null,
      minutes: null,
      holdSeconds: null,
      perSide: false,
    }
  )
}

/** Rest between sets: a full minute for the main work, half that for the warm-up and flexion work. */
export function restSeconds(item: WorkoutItem): number {
  return item.section === 'main' ? REST_SECONDS : 30
}

/** The main work gets a one-tap "how did that feel", which steers progression later. */
export function asksFeel(item: WorkoutItem): boolean {
  return item.section === 'main'
}

function at(items: readonly WorkoutItem[], index: number, done: string[]): GuidedState {
  if (index >= items.length) return { index: items.length, set: 1, side: null, stage: 'finished', done }
  return { index, set: 1, side: doseOf(items[index]).perSide ? 'left' : null, stage: 'work', done }
}

/** Where a session starts: the first exercise not yet ticked. */
export function startState(items: readonly WorkoutItem[], ticked: ReadonlySet<string> = new Set()): GuidedState {
  const done = items.filter((item) => ticked.has(item.prescription.exercise)).map((item) => item.prescription.exercise)
  const first = items.findIndex((item) => !ticked.has(item.prescription.exercise))
  return at(items, first === -1 ? items.length : first, done)
}

function complete(items: readonly WorkoutItem[], state: GuidedState): GuidedState {
  const item = items[state.index]
  const id = item.prescription.exercise
  const done = state.done.includes(id) ? state.done : [...state.done, id]
  if (asksFeel(item)) return { ...state, done, stage: 'feel' }
  return at(items, state.index + 1, done)
}

export function guidedReduce(items: readonly WorkoutItem[], state: GuidedState, event: GuidedEvent): GuidedState {
  if (state.stage === 'finished' && event !== 'back') return state
  const item = items[state.index]
  switch (event) {
    case 'setDone': {
      if (state.stage !== 'work' || !item) return state
      const dose = doseOf(item)
      // The second leg follows the first straight away; the rest comes after both.
      if (dose.perSide && state.side === 'left') return { ...state, side: 'right' }
      if (state.set < dose.sets) return { ...state, stage: 'rest' }
      return complete(items, state)
    }
    case 'restOver':
      if (state.stage !== 'rest' || !item) return state
      return { ...state, set: state.set + 1, side: doseOf(item).perSide ? 'left' : null, stage: 'work' }
    case 'next':
      return item ? complete(items, state) : state
    case 'feel':
      return state.stage === 'feel' ? at(items, state.index + 1, state.done) : state
    case 'skip':
      return at(items, state.index + 1, state.done)
    case 'back':
      return at(items, Math.max(0, Math.min(state.index, items.length) - 1), state.done)
  }
}

/** Where to keep the session on this device, so leaving and coming back resumes it. */
export const guidedKey = (date: string): string => `skihero.guided.${date}`

/** A saved state, if it still fits today's list. */
export function restoreState(raw: string | null, items: readonly WorkoutItem[]): GuidedState | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<GuidedState>
    const stages = ['work', 'rest', 'feel', 'finished']
    if (
      typeof value.index !== 'number' ||
      value.index < 0 ||
      value.index > items.length ||
      typeof value.set !== 'number' ||
      value.set < 1 ||
      !stages.includes(value.stage as string) ||
      !Array.isArray(value.done)
    ) {
      return null
    }
    const ids = new Set<string>(items.map((item) => item.prescription.exercise))
    const done = value.done.filter((id): id is string => typeof id === 'string' && ids.has(id))
    const side = value.side === 'left' || value.side === 'right' ? value.side : null
    return { index: value.index, set: value.set, side, stage: value.stage as GuidedState['stage'], done }
  } catch {
    return null
  }
}

/** Minutes from the guided start to `now`, for the session's length; null when it is not a sane number. */
export function minutesSince(startedAt: number | null, now: number): number | null {
  if (startedAt === null || !Number.isFinite(startedAt) || now <= startedAt) return null
  return Math.min(300, Math.max(1, Math.round((now - startedAt) / 60_000)))
}
