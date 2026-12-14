// Wording shared by the Edge Functions, in both languages. The language comes
// from the person's profile, which the app keeps in step with Settings, so a
// notification composed hours later still reads in the language they chose.

export type Language = 'he' | 'en'

export function isLanguage(value: unknown): value is Language {
  return value === 'he' || value === 'en'
}

export const TEST_NOTIFICATION: Record<Language, { title: string; body: string }> = {
  he: {
    title: 'SkiHero מוכן',
    body: 'ההתראות עובדות. כזאת תגיע ביום אימון, כדי להזכיר לך את האימון של היום.',
  },
  en: {
    title: 'SkiHero is set up',
    body: 'Notifications work. You will get one like this on a training day, to remind you of the day’s session.',
  },
}
