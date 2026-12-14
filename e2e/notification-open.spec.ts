import { expect, test } from '@playwright/test'
import { appToday, programSettings, seed } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

// A tapped workout reminder opens the app at ?tab=workouts (see sw.js). When
// the service worker cannot move an open page there itself (the page was
// opened before the worker took over), it posts the URL to the page instead
// - see openApp() in public/sw.js and the listener in main.tsx.

async function postFromWorker(page: import('@playwright/test').Page, url: string) {
  await page.evaluate((target) => {
    ;(window as { __beforeTap?: boolean }).__beforeTap = true
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'open-url', url: target } }))
  }, url)
}

test.describe('the worker asking an open page to move', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
    await page.goto('/?tab=settings')
    await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
  })

  test("the page goes to the notification's link, and lands on today's workout", async ({ page }) => {
    const target = new URL('/?tab=workouts', page.url()).href
    await Promise.all([page.waitForEvent('framenavigated'), postFromWorker(page, target)])
    await expect.poll(() => page.evaluate(() => (window as { __beforeTap?: boolean }).__beforeTap ?? false)).toBe(false)
    await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  })

  test('a link to anywhere outside the app is ignored', async ({ page }) => {
    const before = page.url()
    await postFromWorker(page, 'https://example.com/?tab=workouts')
    await page.waitForTimeout(500)
    expect(page.url()).toBe(before)
    expect(await page.evaluate(() => (window as { __beforeTap?: boolean }).__beforeTap)).toBe(true)
  })
})

test.describe("a reminder's link", () => {
  test('?tab=workouts opens the training tab, and the parameter is dropped once read', async ({ page }) => {
    await seed(page, makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] }))
    await page.goto('/?tab=workouts')
    await expect(page.getByRole('heading', { name: 'איזון וגמישות' })).toBeVisible()
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'אימון' })).toHaveAttribute('aria-current', 'page')
    await expect.poll(() => new URL(page.url()).search).toBe('')
  })

  test('?tab=settings opens Settings, and an unknown tab falls back to training', async ({ page }) => {
    await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
    await page.goto('/?tab=settings')
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' })).toHaveAttribute('aria-current', 'page')

    await page.goto('/?tab=stats')
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'אימון' })).toHaveAttribute('aria-current', 'page')
  })
})
