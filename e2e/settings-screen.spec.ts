import { expect, test } from '@playwright/test'
import { programSettings, seed } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

// Settings is the second tab: a short list - the training program, this
// device's notifications, the language and the account - each row opening its
// own screen, and back (the on-screen button or the phone's own) returning to
// the list.

test('Settings is a tab of its own, listing the program, notifications, language and account', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/')
  await page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
  await expect(page.getByRole('button', { name: /אימון לסקי/ })).toContainText('פעילה')
  await expect(page.getByRole('button', { name: /התראות/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /שפה/ })).toContainText('עברית')
  await expect(page.getByRole('button', { name: /חשבון/ })).toContainText('test@example.com')
  // None of the sections' own controls until one is opened.
  await expect(page.getByLabel('תאריך יעד לסיום')).toHaveCount(0)
})

test('the program row opens the workout settings form, filled in, and back returns to the list', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings({ reminder_hour: 18, reminder_minute: 5 }) }))
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /אימון לסקי/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'אימון לסקי' })).toBeVisible()
  await expect(page.getByLabel('שעת תזכורת לאימון')).toHaveValue('18:05')
  await expect(page.getByRole('button', { name: 'התוכנית פעילה (מסך האימון והתזכורות)' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'חזרה' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()

  // The phone's back does the same - and stays on Settings.
  await page.getByRole('button', { name: /שפה/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'שפה' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
  await expect(page.locator('.tab-bar .tab-active')).toContainText('הגדרות')
})

test('Settings can be reached before the program is set up, and says it is off', async ({ page }) => {
  await seed(page, makeFakeDb())
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'מתחילים להתאמן לסקי' })).toBeVisible()
  await page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' }).click()
  await expect(page.getByRole('button', { name: /אימון לסקי/ })).toContainText('כבויה')
})

test('the notifications screen offers to turn reminders on, and names the timezone', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /התראות/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'התראות במכשיר הזה' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'הפעלת תזכורות' })).toBeVisible()
  await expect(page.getByText('אזור הזמן שלך: Asia/Jerusalem')).toBeVisible()
})

test('switching the language to English flips the whole app to English, left to right, and records it', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: programSettings() })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.getByRole('button', { name: /שפה/ }).click()
  await page.getByRole('button', { name: 'English' }).click()

  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1, name: 'Language' })).toBeVisible()
  await expect(page.locator('.tab-bar')).toContainText('Training')
  await expect(page.locator('.tab-bar')).toContainText('Settings')
  await expect.poll(() => db.profile.language).toBe('en')
  expect(await page.evaluate(() => localStorage.getItem('skihero.language'))).toBe('en')

  // The training tab follows.
  await page.locator('.tab-bar').getByRole('button', { name: 'Training' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Training' })).toBeVisible()
  await expect(page.getByText(/Phase 1 · 60 days to the target date/)).toBeVisible()

  // And back to Hebrew.
  await page.locator('.tab-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Language/ }).click()
  await page.getByRole('button', { name: 'עברית' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect.poll(() => db.profile.language).toBe('he')
})

test('the account screen shows who is signed in, and signing out returns to the sign-in screen', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.route('**/auth/v1/logout**', (route) => route.fulfill({ status: 204, body: '' }))
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /חשבון/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'חשבון' })).toBeVisible()
  await expect(page.getByText('test@example.com')).toBeVisible()

  const signOut = page.getByRole('button', { name: 'התנתקות' })
  await expect(signOut).toBeVisible()
  await signOut.click()
  await expect(page.getByRole('button', { name: 'כניסה עם Google' })).toBeVisible()
  await expect(page.locator('.tab-bar')).toHaveCount(0)
})
