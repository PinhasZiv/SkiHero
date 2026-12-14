import { expect, test, type Page } from '@playwright/test'
import { appToday, programSettings, seed } from './support/fixtures'
import { makeFakeDb, type FakeDb } from './support/mockSupabase'

// Today's reminder, moved for today only: from the training tab, and from the
// notification's "another time" (which opens the app at ?reminder=today).
// The page's clock is fixed at noon UTC of the app's today - 14:00 or 15:00 in
// Jerusalem - so "later today" always has room.

const NOON_UTC = () => new Date(`${appToday()}T12:00:00Z`)

/** Minutes since midnight in Jerusalem at the fixed time. */
function jerusalemMinutes(at: Date): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(at)
    .split(':')
    .map(Number)
  return h * 60 + m
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** A climbing day: balance and mobility, a training day whatever the weekday. */
function trainingDay(overrides: Partial<FakeDb> = {}): FakeDb {
  return makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()], ...overrides })
}

async function openAt(page: Page, db: FakeDb, path = '/?tab=workouts') {
  await page.clock.setFixedTime(NOON_UTC())
  await seed(page, db)
  await page.goto(path)
}

test("today's reminders are listed under the session, the usual times when nothing was moved", async ({ page }) => {
  await openAt(page, trainingDay())
  await expect(page.getByText('תזכורות היום: 09:15 · 20:00')).toBeVisible()

  // The person's own time joins them, in the order of the day.
  const withOwn = trainingDay({ workoutSettings: programSettings({ reminder_hour: 17, reminder_minute: 30 }) })
  await openAt(page, withOwn)
  await expect(page.getByText('תזכורות היום: 09:15 · 17:30 · 20:00')).toBeVisible()
})

test('a quick snooze moves today\'s reminder an hour on, for today only, and it can be moved back', async ({ page }) => {
  const db = trainingDay()
  await openAt(page, db)
  await page.getByRole('button', { name: 'שינוי להיום' }).click()
  const sheet = page.getByRole('dialog', { name: 'שינוי התזכורת להיום' })
  await expect(sheet).toBeVisible()

  const inAnHour = clock(jerusalemMinutes(NOON_UTC()) + 60)
  await sheet.getByRole('button', { name: `בעוד שעה (${inAnHour})` }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText(`התזכורת תגיע ב-${inAnHour}`)).toBeVisible()
  // Still before 18:00, so the 20:00 one stays in case the day is not logged.
  await expect(page.getByText(`התזכורת של היום הועברה ל-${inAnHour}, ועוד אחת ב-20:00 אם האימון לא יסומן.`)).toBeVisible()
  expect(db.reminderOverrides).toEqual({ [appToday()]: jerusalemMinutes(NOON_UTC()) + 60 })

  // Back to the usual times.
  await page.getByRole('button', { name: 'שינוי להיום' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'חזרה לשעות הרגילות' }).click()
  await expect(page.getByText('התזכורות של היום חזרו לשעות הרגילות')).toBeVisible()
  await expect(page.getByText('תזכורות היום: 09:15 · 20:00')).toBeVisible()
  expect(db.reminderOverrides).toEqual({})
})

test('another time later today is kept; a time already past is refused', async ({ page }) => {
  const db = trainingDay()
  await openAt(page, db)
  await page.getByRole('button', { name: 'שינוי להיום' }).click()
  const sheet = page.getByRole('dialog', { name: 'שינוי התזכורת להיום' })

  await sheet.getByLabel('שעה אחרת היום').fill('08:00')
  await sheet.getByRole('button', { name: 'שמירת השעה' }).click()
  await expect(sheet.getByRole('alert')).toHaveText('השעה הזאת כבר עברה. צריך לבחור שעה מאוחרת יותר היום.')
  expect(db.reminderOverrides ?? {}).toEqual({})

  await sheet.getByLabel('שעה אחרת היום').fill('21:30')
  await sheet.getByRole('button', { name: 'שמירת השעה' }).click()
  await expect(sheet).toHaveCount(0)
  // After 18:00 the moved reminder is the day's last one.
  await expect(page.getByText('התזכורת של היום הועברה ל-21:30.')).toBeVisible()
  expect(db.reminderOverrides).toEqual({ [appToday()]: 21 * 60 + 30 })
})

test('a reminder moved earlier shows when the tab opens', async ({ page }) => {
  await openAt(page, trainingDay({ reminderOverrides: { [appToday()]: 16 * 60 } }))
  await expect(page.getByText('התזכורת של היום הועברה ל-16:00, ועוד אחת ב-20:00 אם האימון לא יסומן.')).toBeVisible()
})

test('the notification\'s "another time" opens the training tab with the sheet, and the address is cleaned', async ({ page }) => {
  await openAt(page, trainingDay(), '/?tab=workouts&reminder=today')
  await expect(page.getByRole('dialog', { name: 'שינוי התזכורת להיום' })).toBeVisible()
  await expect.poll(() => new URL(page.url()).search).toBe('')

  // A reload does not open it again.
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.getByRole('button', { name: 'שינוי להיום' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the training tab still opens when the moved reminder cannot be read', async ({ page }) => {
  const db = trainingDay()
  await page.clock.setFixedTime(NOON_UTC())
  await seed(page, db)
  // Registered after the mock, so it wins for this one table.
  await page.route('**/rest/v1/workout_reminder_overrides**', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
  )
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'איזון וגמישות' })).toBeVisible()
  await expect(page.getByText('תזכורות היום: 09:15 · 20:00')).toBeVisible()
})
