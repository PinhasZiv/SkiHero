import { describe, expect, it } from 'vitest'
import { asksMorningCheck, composeMorningCheck, MORNING_MINUTES, morningCheckDue, showsMorningCheck } from './morningCheck.ts'

const base = { active: true, yesterday: 'done' as const, answered: false }

describe('the morning knee check', () => {
  it('asks after a done or partial session, not after a skip or a rest day', () => {
    expect(asksMorningCheck(base)).toBe(true)
    expect(asksMorningCheck({ ...base, yesterday: 'partial' })).toBe(true)
    expect(asksMorningCheck({ ...base, yesterday: 'skipped' })).toBe(false)
    expect(asksMorningCheck({ ...base, yesterday: null })).toBe(false)
  })

  it('asks once: not after it is answered, and not when the program is off', () => {
    expect(asksMorningCheck({ ...base, answered: true })).toBe(false)
    expect(asksMorningCheck({ ...base, active: false })).toBe(false)
  })

  it('sends the push in the window after 08:00 only', () => {
    expect(morningCheckDue({ ...base, localMinutes: MORNING_MINUTES, windowMinutes: 15 })).toBe(true)
    expect(morningCheckDue({ ...base, localMinutes: MORNING_MINUTES + 14, windowMinutes: 15 })).toBe(true)
    expect(morningCheckDue({ ...base, localMinutes: MORNING_MINUTES + 15, windowMinutes: 15 })).toBe(false)
    expect(morningCheckDue({ ...base, localMinutes: MORNING_MINUTES - 1, windowMinutes: 15 })).toBe(false)
  })

  it('shows the question on the training screen until noon', () => {
    expect(showsMorningCheck({ ...base, localMinutes: 6 * 60 })).toBe(true)
    expect(showsMorningCheck({ ...base, localMinutes: 11 * 60 + 59 })).toBe(true)
    expect(showsMorningCheck({ ...base, localMinutes: 12 * 60 })).toBe(false)
  })

  it('words the push in both languages', () => {
    expect(composeMorningCheck('he').title).toBe('איך הברך הבוקר?')
    expect(composeMorningCheck('en').title).toBe('How is the knee this morning?')
  })
})
