import { expect, test } from '@playwright/test'
import { programSettings, seed } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

// Settings is the second tab: a short list in two groups - the training
// (the plan, its reminders, the knee) and the general ones (language,
// account) - each row opening its own screen, and back (the on-screen button
// or the phone's own) returning to the list. The whole app is the ski
// program, so there is no "ski training" section of its own.

test('Settings is a tab of its own, its rows grouped into the training and the general ones', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/')
  await page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
  const training = page.getByRole('region', { name: 'האימון' })
  const general = page.getByRole('region', { name: 'כללי' })
  await expect(training.getByRole('button', { name: /התוכנית/ })).toContainText('פעילה')
  await expect(training.getByRole('button', { name: /תזכורות/ })).toBeVisible()
  await expect(training.getByRole('button', { name: /ברך וקפיצות/ })).toContainText('בלי קפיצות')
  await expect(general.getByRole('button', { name: /שפה/ })).toContainText('עברית')
  await expect(general.getByRole('button', { name: /חשבון/ })).toContainText('test@example.com')
  // No separate section for the ski training: it is the whole app.
  await expect(page.getByText('אימון לסקי')).toHaveCount(0)
  // None of the sections' own controls until one is opened.
  await expect(page.getByLabel('תאריך יעד לסיום')).toHaveCount(0)
})

test('the program row opens only the plan: on or off, its dates and days, and back returns to the list', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings({ reminder_hour: 18, reminder_minute: 5 }) }))
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /התוכנית/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'התוכנית' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'התוכנית פעילה (מסך האימון והתזכורות)' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('תאריך יעד לסיום')).toBeVisible()
  // The reminder and the knee have pages of their own.
  await expect(page.getByLabel('שעת התזכורת הקבועה')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /אישרו קפיצות/ })).toHaveCount(0)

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
  await expect(page.getByRole('button', { name: /התוכנית/ })).toContainText('כבויה')
  // Its pages say where to set it up, rather than a form for half a plan.
  await page.getByRole('button', { name: /ברך וקפיצות/ }).click()
  await expect(page.getByText('התוכנית עוד לא הוגדרה. אפשר להגדיר אותה במסך האימון.')).toBeVisible()
})

test('the reminders page holds the usual reminder time and this device\'s notifications, and saves the time alone', async ({ page }) => {
  const settings = programSettings({ reminder_hour: 18, reminder_minute: 5 })
  const db = makeFakeDb({ workoutSettings: settings })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await expect(page.getByRole('button', { name: /תזכורות/ })).toContainText('18:05')
  await page.getByRole('button', { name: /תזכורות/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'תזכורות' })).toBeVisible()
  await expect(page.getByLabel('שעת התזכורת הקבועה')).toHaveValue('18:05')
  await expect(page.getByRole('heading', { name: 'התראות במכשיר הזה' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'הפעלת תזכורות' })).toBeVisible()
  await expect(page.getByText('אזור הזמן שלך: Asia/Jerusalem')).toBeVisible()
  await expect(page.getByText(/את התזכורת של היום בלבד/)).toBeVisible()

  await page.getByLabel('שעת התזכורת הקבועה').fill('07:30')
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('ההגדרות נשמרו')).toBeVisible()
  await expect.poll(() => [db.workoutSettings?.reminder_hour, db.workoutSettings?.reminder_minute]).toEqual([7, 30])
  // Everything else stays as it was.
  expect(db.workoutSettings?.goal_date).toBe(settings.goal_date)
  expect(db.workoutSettings?.training_days).toEqual(settings.training_days)
  expect(db.workoutSettings?.jumps_cleared).toBe(false)
})

test('the knee page turns jumps on, and the row says so', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: programSettings() })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /ברך וקפיצות/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'ברך וקפיצות' })).toBeVisible()
  await expect(page.getByLabel('תאריך יעד לסיום')).toHaveCount(0)

  await page.getByRole('button', { name: /אישרו קפיצות/ }).click()
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect.poll(() => db.workoutSettings?.jumps_cleared).toBe(true)
  await page.getByRole('button', { name: 'חזרה' }).click()
  await expect(page.getByRole('button', { name: /ברך וקפיצות/ })).toContainText('יש אישור לקפיצות')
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
  await expect(page.locator('.tab-bar')).toContainText('Progress')
  await expect(page.locator('.tab-bar')).toContainText('Settings')
  await expect.poll(() => db.profile.language).toBe('en')
  expect(await page.evaluate(() => localStorage.getItem('skihero.language'))).toBe('en')

  // The training tab follows.
  await page.locator('.tab-bar').getByRole('button', { name: 'Today' }).click()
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

test('the program page has the light week on by default, and switching it off is saved', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: programSettings() })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /התוכנית/ }).click()

  const lightWeek = page.getByRole('button', { name: 'שבוע קל בשלבים 2 ו-3' })
  await expect(lightWeek).toHaveAttribute('aria-pressed', 'true')
  await lightWeek.click()
  await expect(lightWeek).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect.poll(() => db.workoutSettings?.light_week).toBe(false)
})
