import { describe, expect, it } from 'vitest'
import { en } from './i18n/en'
import { he } from './i18n/he'
import { directionOf, isLanguage, LANGUAGES } from './i18n/types'

// The type system already forces the two dictionaries to have the same shape.
// These tests cover what it cannot: that no entry was left in the wrong
// language, and that the number and date wording is right in both.

const entries = (value: unknown, path = ''): [string, string][] => {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') return []
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => entries(child, path ? `${path}.${key}` : key))
  }
  return []
}

const hebrew = /[֐-׿]/

describe('the dictionaries', () => {
  it('has no untranslated Hebrew left in the English dictionary', () => {
    const leftovers = entries(en).filter(([, text]) => hebrew.test(text))
    // The language picker names each language in its own script, so that one
    // Hebrew string in the English dictionary is correct.
    expect(leftovers.map(([path]) => path)).toEqual([])
  })

  it('has Hebrew text in the Hebrew dictionary', () => {
    const translated = entries(he).filter(([, text]) => hebrew.test(text))
    expect(translated.length).toBeGreaterThan(40)
    // Everything but the product name is in Hebrew.
    const untranslated = entries(he).filter(([, text]) => !hebrew.test(text) && /[a-z]{4,}/i.test(text))
    expect(untranslated.map(([path]) => path)).toEqual(['appName'])
  })

  it('covers the same keys in both, including the nested ones', () => {
    expect(entries(en).map(([path]) => path).sort()).toEqual(entries(he).map(([path]) => path).sort())
  })
})

describe('language metadata', () => {
  it('maps each language to its writing direction', () => {
    expect(directionOf('he')).toBe('rtl')
    expect(directionOf('en')).toBe('ltr')
  })

  it('rejects anything that is not a supported language', () => {
    expect(LANGUAGES.every(isLanguage)).toBe(true)
    expect(isLanguage('fr')).toBe(false)
    expect(isLanguage(null)).toBe(false)
    expect(isLanguage(undefined)).toBe(false)
  })
})

describe('the product name', () => {
  it('is SkiHero in both languages - the Latin name stays in Hebrew too', () => {
    expect(he.appName).toBe('SkiHero')
    expect(en.appName).toBe('SkiHero')
  })

  it('leaves no trace of the app this one was cut from', () => {
    const all = [...entries(he), ...entries(en)].map(([, text]) => text).join('\n')
    expect(all).not.toMatch(/HouseHero|מרחב|משימ|תגמול|נקודות|\bspace\b|\btasks?\b|\brewards?\b|\bpoints\b/i)
  })
})

describe('the three tabs', () => {
  it('are today, progress and settings, in both languages', () => {
    expect(he.nav).toEqual({ workouts: 'היום', progress: 'התקדמות', settings: 'הגדרות' })
    expect(en.nav).toEqual({ workouts: 'Today', progress: 'Progress', settings: 'Settings' })
  })
})

describe('the training wording', () => {
  it('counts the days to the target date', () => {
    expect(he.workouts.daysToGoal(1)).toBe('מחר תאריך היעד')
    expect(he.workouts.daysToGoal(60)).toBe('עוד 60 ימים לתאריך היעד')
    expect(en.workouts.daysToGoal(1)).toBe('Target date tomorrow')
    expect(en.workouts.daysToGoal(60)).toBe('60 days to the target date')
  })

  it('counts ticked exercises', () => {
    expect(he.workouts.progress(2, 9)).toBe('2 מתוך 9 תרגילים')
  })

  it('says notifications are about workouts, not anything else', () => {
    expect(he.settings.pushState.subscribed).toContain('אימון')
    expect(en.settings.pushState.subscribed).toContain('workout')
  })
})
