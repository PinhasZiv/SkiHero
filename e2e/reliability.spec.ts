import { expect, test, type Page } from '@playwright/test'
import { programSettings, seed } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

/** Pretends the app sat in the background for a while and came back - the
 *  moment it refreshes. Only Date.now() moves; timers run as normal. */
async function returnAfterAWhile(page: Page) {
  await page.evaluate(() => {
    const realNow = Date.now.bind(Date)
    Date.now = () => realNow() + 60_000
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

test.describe('losing the connection', () => {
  test('a failed refresh keeps the workout on screen with a banner, and reconnecting clears it', async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings() })
    await seed(page, db)
    await page.goto('/')
    await expect(page.getByText(/שלב 1 · עוד 60 ימים לתאריך היעד/)).toBeVisible()

    // Coming back with the server failing: the refresh fails, after its retries.
    db.failing = true
    await returnAfterAWhile(page)

    const banner = page.locator('.stale-banner')
    await expect(banner).toBeVisible({ timeout: 15_000 })
    await expect(banner).toContainText('אין חיבור')
    // The workout is still there - not replaced by a full-screen error.
    await expect(page.getByText(/שלב 1 · עוד 60 ימים לתאריך היעד/)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'משהו השתבש' })).toHaveCount(0)

    db.failing = false
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(banner).toHaveCount(0)
  })

  test("the banner's retry button refreshes on demand", async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings() })
    await seed(page, db)
    await page.goto('/')
    await expect(page.locator('.screen-subtitle').getByText(/שלב 1/)).toBeVisible()

    db.failing = true
    await returnAfterAWhile(page)
    await expect(page.locator('.stale-banner')).toBeVisible({ timeout: 15_000 })

    db.failing = false
    await page.locator('.stale-banner').getByRole('button', { name: 'ניסיון נוסף' }).click()
    await expect(page.locator('.stale-banner')).toHaveCount(0)
  })

  test('a failed first load still shows the full error screen - there is nothing else to show', async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings(), failing: true })
    await seed(page, db)
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'משהו השתבש' })).toBeVisible({ timeout: 15_000 })
  })
})

test.describe('timezone', () => {
  test('follows the device on load, without opening settings', async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings() })
    db.profile.timezone = 'Europe/London'
    await seed(page, db)
    await page.goto('/')

    await expect(page.locator('.screen-subtitle').getByText(/שלב 1/)).toBeVisible()
    await expect.poll(() => db.profile.timezone).toBe('Asia/Jerusalem')
  })
})

test.describe('language', () => {
  test("a profile's stored language wins over this device's", async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings() })
    db.profile.language = 'en'
    await seed(page, db, 'he')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Training' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  })

  test('a profile with no language yet takes this device\'s', async ({ page }) => {
    const db = makeFakeDb({ workoutSettings: programSettings() })
    db.profile.language = null
    await seed(page, db, 'he')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
    await expect.poll(() => db.profile.language).toBe('he')
  })
})
