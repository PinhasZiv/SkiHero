import type { Page } from '@playwright/test'
import { FAKE_USER_ID, installSupabaseMock, seedSession, type FakeDb, type FakeWorkoutSettings } from './mockSupabase'

/** "Today" as the app itself sees it - the fake profile's own timezone. */
export function appToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
}

/** A date `n` days from the app's today. */
export function shift(n: number): string {
  const [y, m, d] = appToday().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** A program that is set up and on, training every day, 60 days to go. */
export function programSettings(overrides: Partial<FakeWorkoutSettings> = {}): FakeWorkoutSettings {
  return {
    user_id: FAKE_USER_ID,
    enabled: true,
    program_start: appToday(),
    goal_date: shift(60),
    phase: 1,
    phase_started_on: appToday(),
    jumps_cleared: false,
    reminder_hour: null,
    reminder_minute: 0,
    training_days: [0, 1, 2, 3, 4, 5, 6],
    ...overrides,
  }
}

/** Signed in, the interface in `language`, the fake server answering. */
export async function seed(page: Page, db: FakeDb, language: 'he' | 'en' = 'he'): Promise<void> {
  await seedSession(page)
  await page.addInitScript((lang) => window.localStorage.setItem('skihero.language', lang), language)
  await installSupabaseMock(page, db)
}
