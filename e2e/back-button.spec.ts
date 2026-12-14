import { expect, test } from '@playwright/test'
import { appToday, programSettings, seed } from './support/fixtures'
import { makeFakeDb } from './support/mockSupabase'

// Back (Android's button, a browser's) used to always leave the app - the app
// never put anything in the session history. Now it closes the topmost sheet,
// then a Settings screen, then returns to training, and only then leaves.

/** A climbing day: balance and mobility, whatever the weekday. */
function trainingDb() {
  return makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] })
}

const DETAILS = 'פרטים על כיפוף על כיסא עם כרית'

test.describe('the back button', () => {
  test('closes an open sheet instead of leaving the app', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('/')
    await page.getByRole('button', { name: DETAILS }).click()
    const sheet = page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })
    await expect(sheet).toBeVisible()

    await page.goBack()
    await expect(sheet).toHaveCount(0)
    // Still in the app, still on the training tab.
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'אימון' })).toHaveAttribute('aria-current', 'page')
  })

  test('returns from Settings to training, and only then leaves the app', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('about:blank')
    await page.goto('/')
    await page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' }).click()
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' })).toHaveAttribute('aria-current', 'page')

    await page.goBack()
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'אימון' })).toHaveAttribute('aria-current', 'page')

    await page.goBack()
    await expect(page).toHaveURL('about:blank')
  })

  test('steps back out of a Settings screen to the list, then to training', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('/?tab=settings')
    await page.getByRole('button', { name: 'שפה' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'שפה' })).toBeVisible()

    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
    await page.goBack()
    await expect(page.locator('.tab-bar').getByRole('button', { name: 'אימון' })).toHaveAttribute('aria-current', 'page')
  })

  test('a sheet closed with its own button leaves no extra back step behind', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('about:blank')
    await page.goto('/')
    await page.getByRole('button', { name: DETAILS }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'סגירה' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // One back leaves - not an extra one for the sheet that is already gone.
    await page.goBack()
    await expect(page).toHaveURL('about:blank')
  })

  test('the knee check sheet closes with back, then the app leaves', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('about:blank')
    await page.goto('/')
    await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
    await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
    await expect(page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })).toBeVisible()

    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goBack()
    await expect(page).toHaveURL('about:blank')
  })
})

test.describe('sheets as dialogs', () => {
  test('Escape closes the topmost sheet and focus returns to what opened it', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('/')
    const details = page.getByRole('button', { name: DETAILS })
    await details.click()
    await expect(page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(details).toBeFocused()
  })

  test('Tab stays inside the open sheet', async ({ page }) => {
    await seed(page, trainingDb())
    await page.goto('/')
    await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
    await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
    const dialog = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
    await expect(dialog).toBeVisible()

    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab')
      const inside = await dialog.evaluate((el) => el.contains(document.activeElement))
      expect(inside).toBe(true)
    }
  })
})
