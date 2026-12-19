import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'
import { appToday, programSettings, seed } from './support/fixtures'
import { installSupabaseMock, makeFakeDb, type FakeDb } from './support/mockSupabase'

// Every screen, in both themes, through axe-core's WCAG 2.2 AA rules - and
// every control big enough to hit with a thumb. Contrast is the one that
// slips: a colour that reads fine in one theme can fail in the other.

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

async function open(page: Page, path: string, db: FakeDb = makeFakeDb({ workoutSettings: programSettings() })) {
  await seed(page, db)
  await page.goto(path)
  await expect(page.locator('.screen-header').first()).toBeVisible()
  // Let the cards' entrance animation finish: axe measures contrast on what
  // is painted, and a card mid-fade is lighter than it will be.
  await page.waitForTimeout(600)
}

async function axeViolations(page: Page) {
  await page.addScriptTag({ path: AXE })
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (context: Document, options: object) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const result = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
    return result.violations.map((v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  })
}

/** Controls smaller than 44x44 - the thumb-sized minimum on a phone. */
async function smallTargets(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('button, a[href], select, summary, input[type=checkbox], input[type=radio]'))
      .filter((el) => {
        const box = el.getBoundingClientRect()
        return box.width > 0 && box.height > 0 && (box.width < 44 || box.height < 44)
      })
      .map((el) => {
        const box = el.getBoundingClientRect()
        return `${(el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 40)} (${Math.round(box.width)}x${Math.round(box.height)})`
      }),
  )
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme })

    test('the sign-in screen passes WCAG 2.2 AA and has thumb-sized controls', async ({ page }) => {
      await page.addInitScript(() => window.localStorage.setItem('skihero.language', 'he'))
      await installSupabaseMock(page, makeFakeDb())
      await page.goto('/')
      await expect(page.getByRole('button', { name: 'כניסה עם Google' })).toBeVisible()
      await page.waitForTimeout(600)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })

    test('the first-run setup screen passes WCAG 2.2 AA and has thumb-sized controls', async ({ page }) => {
      await open(page, '/', makeFakeDb())
      await expect(page.getByRole('heading', { level: 1, name: 'מתחילים להתאמן לסקי' })).toBeVisible()
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      // With its error showing too.
      await page.getByRole('button', { name: 'התחלת התוכנית' }).click()
      await expect(page.getByRole('alert')).toBeVisible()
      expect(await axeViolations(page)).toEqual([])
    })

    test('the settings list passes WCAG 2.2 AA and has thumb-sized controls', async ({ page }) => {
      await open(page, '/?tab=settings')
      await expect(page.getByRole('heading', { level: 1, name: 'הגדרות' })).toBeVisible()
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })

    for (const [row, title] of [
      [/התוכנית/, 'התוכנית'],
      [/תזכורות/, 'תזכורות'],
      [/ברך וקפיצות/, 'ברך וקפיצות'],
      [/שפה/, 'שפה'],
      [/חשבון/, 'חשבון'],
    ] as const) {
      test(`Settings › ${title} passes WCAG 2.2 AA and has thumb-sized controls`, async ({ page }) => {
        await open(page, '/?tab=settings')
        await page.getByRole('button', { name: row }).click()
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
        await page.waitForTimeout(300)
        expect(await axeViolations(page)).toEqual([])
        expect(await smallTargets(page)).toEqual([])
      })
    }

    // The training tab, on a climbing day so the session is the same whatever
    // the weekday, with a logged check-in that shows the warning card.
    const training = () => {
      const db = makeFakeDb({ workoutSettings: programSettings() })
      db.workoutClimbs = [appToday()]
      db.workoutSessions = [
        { id: 'ws-1', session_on: appToday(), session_kind: 'D', phase: 1, status: 'partial', pain: 5, new_swelling: false, gave_way: false, note: null },
      ]
      db.workoutLogs = [{ session_id: 'ws-1', exercise_id: 'bike_warmup', sets_done: 1, load_kg: null, reps_in_reserve: null }]
      return db
    }

    test('the training screen passes WCAG 2.2 AA and has thumb-sized controls', async ({ page }) => {
      await open(page, '/?tab=workouts', training())
      // Logged today, so the day opens closed: its summary first.
      await expect(page.locator('.day-closed')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      await page.getByRole('button', { name: 'פתיחה מחדש לעריכה' }).click()
      await expect(page.locator('.workout-item').first()).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      // Away from the gym: the home versions and their tag.
      await page.getByRole('button', { name: 'אני לא בחדר כושר היום' }).click()
      await expect(page.locator('.workout-item-tag').first()).toBeVisible()
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })

    test("today's reminder and its sheet pass WCAG 2.2 AA and have thumb-sized controls", async ({ page }) => {
      await page.clock.setFixedTime(new Date(`${appToday()}T12:00:00Z`))
      await open(page, '/?tab=workouts', makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] }))
      await expect(page.locator('.today-reminder')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      await page.getByRole('button', { name: 'שינוי להיום' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })

    test('the by-date and whole-plan views pass WCAG 2.2 AA and have thumb-sized controls', async ({ page }) => {
      await open(page, '/?tab=workouts', training())
      await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
      await page.getByRole('button', { name: 'לפי תאריך' }).click()
      await expect(page.locator('.workout-day-preview')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      // The log, with a day opened.
      await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
      await page.getByRole('button', { name: 'יומן' }).click()
      await page.locator('.workout-log-day summary').first().click()
      await expect(page.locator('.workout-log-day[open] .logged-day')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])

      await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
      await page.getByRole('button', { name: 'כל התוכנית' }).click()
      await page.locator('.workout-session-details summary').first().click()
      await expect(page.locator('.workout-session-details[open] .workout-item').first()).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })

    test('the exercise details and the knee check pass WCAG 2.2 AA and have thumb-sized controls', async ({ page }) => {
      await open(page, '/?tab=workouts', training())
      await page.getByRole('button', { name: 'פתיחה מחדש לעריכה' }).click()
      await page.locator('.workout-info').first().click()
      await expect(page.locator('.exercise-sheet')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
      await page.keyboard.press('Escape')

      // An exercise with a public demo video and no video of the person's own.
      await page.getByRole('button', { name: 'פרטים על כיפוף על כיסא עם כרית' }).click()
      await expect(page.locator('.exercise-video-demo')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await axeViolations(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
    })
  })
}
