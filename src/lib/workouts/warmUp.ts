// Skipping the warm-up when the body is already warm, for instance right
// after climbing. The warm-up then leaves the day's list: it doesn't count
// towards a full session, and the guided session starts after it. The flexion
// work and the main work stay, and skipping any of those still makes the
// session partial. The choice is kept on this device for that day only.

import type { WorkoutItem } from './today'

/** Where the choice is kept on this device, for one day. */
export const warmUpSkipKey = (date: string): string => `skihero.warmUpSkipped.${date}`

/** The exercises still to do today: all of them, or all but the warm-up. */
export function itemsToDo(items: readonly WorkoutItem[], warmUpSkipped: boolean): WorkoutItem[] {
  return warmUpSkipped ? items.filter((item) => item.section !== 'warmUp') : [...items]
}

/** Whether the day has a warm-up to skip. */
export function hasWarmUp(items: readonly WorkoutItem[]): boolean {
  return items.some((item) => item.section === 'warmUp')
}
