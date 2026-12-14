import { daysBetween } from './dates'
import type { Language } from './i18n/types'

// Numbers, dates and names, in whichever language is showing.
//
// Hebrew has a dual form - "יומיים", not "2 ימים" - and inflects nouns by
// number. English does neither. The difference is small but it is what
// separates an interface that reads like Hebrew from one that reads like a
// machine translation, so it lives here rather than in each dictionary.

const LOCALES: Record<Language, string> = { he: 'he-IL', en: 'en-GB' }

/** "יום" / "יומיים" / "3 ימים", or "1 day" / "3 days". */
export function days(count: number, language: Language): string {
  const n = Math.abs(count)
  if (language === 'en') return n === 1 ? '1 day' : `${n} days`
  if (n === 1) return 'יום'
  if (n === 2) return 'יומיים'
  return `${n} ימים`
}

/** "היום" / "בעוד יומיים", or "today" / "in 2 days". */
export function relativeDay(isoDate: string, today: string, language: Language): string {
  const delta = daysBetween(today, isoDate)

  if (language === 'en') {
    if (delta === 0) return 'today'
    if (delta === 1) return 'tomorrow'
    if (delta === -1) return 'yesterday'
    return delta > 0 ? `in ${days(delta, 'en')}` : `${days(delta, 'en')} ago`
  }

  if (delta === 0) return 'היום'
  if (delta === 1) return 'מחר'
  if (delta === 2) return 'מחרתיים'
  if (delta === -1) return 'אתמול'
  return delta > 0 ? `בעוד ${days(delta, 'he')}` : `לפני ${days(delta, 'he')}`
}

/** "יום ה׳, 3 בספט׳" / "Thu, 3 Sep" */
export function formatDate(isoDate: string, language: Language): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(LOCALES[language], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Short weekday label for day-of-week pickers. index: 0=Sunday..6=Saturday. */
export function weekdayShort(index: number, language: Language): string {
  const he = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
  const en = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return language === 'en' ? en[index] : he[index]
}

const WEEKDAY_NAMES: Record<Language, string[]> = {
  he: ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
}

/** Full weekday name. index: 0=Sunday..6=Saturday. */
export function weekdayName(index: number, language: Language): string {
  return WEEKDAY_NAMES[language][index]
}
