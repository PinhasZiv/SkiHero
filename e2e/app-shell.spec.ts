import { expect, test } from '@playwright/test'
import { programSettings, seed } from './support/fixtures'
import { installSupabaseMock, makeFakeDb } from './support/mockSupabase'

// What SkiHero is, before and after signing in: its name, the sign-in screen,
// and the three tabs - nothing left of the app it was cut from.

test('the page is titled and described as SkiHero, a ski training app', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/^SkiHero/)
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /סקי/)
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ short_name: 'SkiHero' })
  expect(manifest.name).toMatch(/^SkiHero/)
})

test('signed out, the sign-in screen names SkiHero and offers Google', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('skihero.language', 'he'))
  await installSupabaseMock(page, makeFakeDb())
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'SkiHero' })).toBeVisible()
  await expect(page.getByText('תוכנית אימונים אישית לקראת הסקי', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'כניסה עם Google' })).toBeVisible()
  await expect(page.locator('.tab-bar')).toHaveCount(0)
})

test('signed out in English, the same screen in English, left to right', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('skihero.language', 'en'))
  await installSupabaseMock(page, makeFakeDb())
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { level: 1, name: 'SkiHero' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible()
})

test('signed in, the app bar says SkiHero and there are exactly three tabs: today, progress and settings', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/')
  await expect(page.locator('.app-title')).toHaveText('SkiHero')
  const tabs = page.locator('.tab-bar .tab')
  await expect(tabs).toHaveCount(3)
  await expect(tabs).toHaveText(['היום', 'התקדמות', 'הגדרות'])
  // Training is the main screen.
  await expect(tabs.first()).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  // No points, no space picker.
  await expect(page.locator('.points-chip, .space-select')).toHaveCount(0)
})

test('the Hebrew interface keeps the Latin name and is laid out right to left', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'he')
  await expect(page.locator('.app-title')).toHaveText('SkiHero')
})
