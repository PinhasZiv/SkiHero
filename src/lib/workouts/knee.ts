// The knee's traffic light: green, yellow or red, from the check right after
// a session and the answer the next morning. Based on the pain monitoring
// model (Thomeé 1997): pain during and after exercise is acceptable when it
// settles by the next morning. The plan's own limit (pain above 3 is a stop
// sign) stays as it was. The app only suggests - the person and the physio
// decide.

import { assessCheckIn, type CheckIn } from './schedule'

/** The plan's limit: pain above this is a stop sign. */
export const PAIN_LIMIT = 3

export interface MorningAnswer {
  pain: number
  moreSwelling: boolean
}

export type Light = 'green' | 'yellow' | 'red'

export interface KneeLight {
  light: Light
  /** Why, for the words on screen. */
  reason: 'calm' | 'mildPain' | 'morningUp' | 'stopSign' | 'morningSwelling' | 'morningHigh'
}

/** The usual morning pain: the median of the recent mornings, or null with none. */
export function morningBaseline(recent: readonly number[]): number | null {
  if (recent.length === 0) return null
  const sorted = [...recent].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Red: a stop sign right after the session (pain above 3, new swelling, the
 * knee giving way), more swelling in the morning, morning pain above 3, or
 * morning pain 3 or more above the usual. Yellow: pain of exactly 3 after the
 * session, or morning pain 1-2 above the usual. Green otherwise.
 */
export function kneeLight(checkIn: CheckIn | null, morning: MorningAnswer | null, baseline: number | null): KneeLight {
  if (checkIn && assessCheckIn(checkIn) === 'stop') return { light: 'red', reason: 'stopSign' }
  if (morning?.moreSwelling) return { light: 'red', reason: 'morningSwelling' }
  if (morning && morning.pain > PAIN_LIMIT) return { light: 'red', reason: 'morningHigh' }
  const rise = morning && baseline !== null ? morning.pain - baseline : 0
  if (rise >= 3) return { light: 'red', reason: 'morningHigh' }
  if (rise >= 1) return { light: 'yellow', reason: 'morningUp' }
  if (morning && baseline === null && morning.pain === PAIN_LIMIT) return { light: 'yellow', reason: 'mildPain' }
  if (checkIn && checkIn.pain === PAIN_LIMIT) return { light: 'yellow', reason: 'mildPain' }
  return { light: 'green', reason: 'calm' }
}
