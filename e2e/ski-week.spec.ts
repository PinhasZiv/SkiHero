import { expect, test } from '@playwright/test'
import { programSettings, seed, shift } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

// The ski week: from the flight to the day back, a morning warm-up and an
// end-of-day knee check in place of the plan, then a summary once home.

test('a ski day shows the warm-up and the brace, and the end-of-day check gives the knee\'s light', async ({ page }) => {
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-70), phase_started_on: shift(-70), goal_date: shift(-2), return_date: shift(5) }),
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')

  const card = page.locator('.ski-day')
  await expect(card.getByRole('heading', { name: 'יום סקי 3 מתוך 7' })).toBeVisible()
  await expect(card.getByText('חימום של 8 דקות לפני העלייה למסלול')).toBeVisible()
  await expect(card.getByText('הסד על הברך לפני הגלישה.')).toBeVisible()

  await card.getByRole('button', { name: 'בדיקת ברך של סוף היום' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי יום הסקי?' })
  await expect(sheet.getByText('כמה קשה היה האימון? (לא חובה)')).toHaveCount(0)
  await sheet.getByRole('radio', { name: '3', exact: true }).click()
  await sheet.getByRole('button', { name: 'שמירה' }).click()

  await expect(page.locator('.knee-light-yellow').getByRole('heading', { name: 'הברך קצת רגישה' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'בדיקת ברך של סוף היום' })).toHaveCount(0)
  expect(db.workoutSkiDays).toEqual([{ ski_on: shift(0), pain: 3, new_swelling: false, gave_way: false, note: null }])
})

test('back from the trip, a summary of how the knee did', async ({ page }) => {
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-80), phase_started_on: shift(-80), goal_date: shift(-9), return_date: shift(-2) }),
    workoutSkiDays: [
      { ski_on: shift(-9), pain: 1, new_swelling: false, gave_way: false, note: null },
      { ski_on: shift(-8), pain: 4, new_swelling: false, gave_way: false, note: null },
    ],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  const summary = page.locator('.trip-summary')
  await expect(summary.getByRole('heading', { name: 'סיכום שבוע הסקי' })).toBeVisible()
  await expect(summary.getByText('2 בדיקות ברך מתוך 7 ימי סקי')).toBeVisible()
  await expect(summary.getByText('כאב בסוף היום: ממוצע 2.5 מתוך 10, הכי גבוה 4')).toBeVisible()
  await expect(summary.getByText('יום אחד עם ברך רגישה או סימן אזהרה')).toBeVisible()
})

test('with no return date, the day after the target keeps the usual message', async ({ page }) => {
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-70), phase_started_on: shift(-70), goal_date: shift(-2) }),
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'הגיע זמן הסקי. בהצלחה!' })).toBeVisible()
  await expect(page.locator('.ski-day')).toHaveCount(0)
})
