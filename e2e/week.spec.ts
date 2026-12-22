import { expect, test } from '@playwright/test'
import { appToday, programSettings, seed, shift } from './support/fixtures'
import { makeFakeDb, type FakeWorkoutSession } from './support/mockSupabase'

// The week at a glance: a ring of sessions done out of planned, the streak
// of weeks with 80% done, and a small celebration once after a session.

function weekday(): number {
  const [y, m, d] = appToday().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function session(id: string, on: string): FakeWorkoutSession {
  return { id, session_on: on, session_kind: 'D', phase: 1, status: 'done', pain: 0, new_swelling: false, gave_way: false, note: null }
}

test('finishing a session fills the week ring and celebrates once, not again after a reload', async ({ page }) => {
  // A climbing day is the short balance session whatever the weekday.
  const db = makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] })
  await seed(page, db)
  await page.goto('/?tab=workouts')

  const card = page.locator('.week-card')
  await expect(card.getByRole('heading', { name: 'השבוע' })).toBeVisible()
  await expect(card.getByTestId('week-count')).toHaveText(/^0 מתוך \d+ אימונים$/)
  await expect(card.locator('.week-streak')).toHaveCount(0)

  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '0', exact: true }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()

  await expect(page.locator('.celebration-text')).toHaveText(/^כל הכבוד! 1 מתוך \d+ אימונים השבוע\.$/)
  await expect(card.getByTestId('week-count')).toHaveText(/^1 מתוך \d+ אימונים$/)
  await expect(page.locator('.celebration')).toHaveCount(0, { timeout: 6000 })

  await page.reload()
  await expect(page.locator('.day-closed')).toBeVisible()
  await expect(page.locator('.week-card').getByTestId('week-count')).toHaveText(/^1 מתוך \d+ אימונים$/)
  await expect(page.locator('.celebration')).toHaveCount(0)
})

test('a full week before this one shows a one-week streak', async ({ page }) => {
  const lastSunday = shift(-weekday() - 7)
  const offset = (n: number) => {
    const [y, m, d] = lastSunday.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
  }
  // Training every day: the week holds A, D, B, D and C, Sunday to Thursday.
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: lastSunday, phase_started_on: lastSunday }),
    workoutSessions: [0, 1, 2, 3, 4].map((n) => session(`ws-${n}`, offset(n))),
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.locator('.week-card .week-streak')).toHaveText('שבוע אחד ברצף עם 80% מהאימונים')
})

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('the week card keeps its day labels for screen readers only, with the ring beside the text', async ({ page }) => {
    await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
    await page.goto('/?tab=workouts')
    const card = page.locator('.week-card')
    await expect(card.getByRole('heading', { name: 'השבוע' })).toBeVisible()

    const labels = card.locator('.week-dot .visually-hidden')
    await expect(labels).toHaveCount(7)
    for (let i = 0; i < 7; i += 1) {
      const box = await labels.nth(i).boundingBox()
      expect(box && box.width <= 1 && box.height <= 1, `day label ${i} shows on screen`).toBe(true)
    }

    // The ring sits beside the text, not above it.
    const ring = await card.locator('.week-ring').boundingBox()
    const title = await card.getByRole('heading', { name: 'השבוע' }).boundingBox()
    expect(ring && title).toBeTruthy()
    if (ring && title) {
      expect(ring.y).toBeLessThan(title.y + title.height)
      expect(ring.y + ring.height).toBeGreaterThan(title.y)
    }
  })
})

test('the journey to the summit shows the days to the flight and opens the whole plan', async ({ page }) => {
  // Training every day, 60 days to the flight, the first day of phase 1.
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/?tab=workouts')
  const journey = page.getByRole('button', { name: 'המסע לפסגה: שלב 1 מתוך 5, 60 ימים לטיסה. פתיחת התוכנית' })
  await expect(journey).toBeVisible()
  await expect(journey.getByTestId('journey-dot')).toBeVisible()
  await journey.click()
  await expect(page.getByRole('heading', { name: 'בכל אימון, לפני התרגילים של היום' })).toBeVisible()
})

test('the progress tab opens on the log, with the plan and any date a tap away, and back returns to today', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/?tab=workouts')
  // Today's screen has no view switch of its own any more.
  await expect(page.locator('.workout-views')).toHaveCount(0)

  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'התקדמות' })).toBeVisible()
  const views = page.locator('.workout-views')
  await expect(views.getByRole('button')).toHaveText(['יומן', 'כל התוכנית', 'לפי תאריך'])
  await expect(views.getByRole('button', { name: 'יומן' })).toHaveAttribute('aria-pressed', 'true')

  await views.getByRole('button', { name: 'כל התוכנית' }).click()
  await expect(page.getByRole('heading', { name: 'בכל אימון, לפני התרגילים של היום' })).toBeVisible()

  await page.goBack()
  await expect(page.locator('.tab-bar').getByRole('button', { name: 'היום' })).toHaveAttribute('aria-current', 'page')
})

test('two weeks into phase 2 the light week shows, and with the switch off it does not', async ({ page }) => {
  const started = shift(-14)
  const phase2 = { program_start: shift(-21), phase: 2, phase_started_on: started, goal_date: shift(60) }
  // A climb today makes today a balance session, whatever the weekday.
  await seed(page, makeFakeDb({ workoutSettings: programSettings(phase2), workoutClimbs: [appToday()] }))
  await page.goto('/?tab=workouts')
  await expect(page.locator('.workout-light-week')).toHaveText('שבוע קל: סט אחד פחות בכל תרגיל, כדי לתת לגוף להתאושש.')
})

test('with the light-week switch off, the third week of phase 2 keeps its full sets', async ({ page }) => {
  const phase2 = { program_start: shift(-21), phase: 2, phase_started_on: shift(-14), goal_date: shift(60), light_week: false }
  // A climb today makes today a balance session, whatever the weekday.
  await seed(page, makeFakeDb({ workoutSettings: programSettings(phase2), workoutClimbs: [appToday()] }))
  await page.goto('/?tab=workouts')
  await expect(page.locator('.workout-item').first()).toBeVisible()
  await expect(page.locator('.workout-light-week')).toHaveCount(0)
})

test('the two questions about today sit together, before the day\'s reminders', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] }))
  await page.goto('/?tab=workouts')
  const climb = page.getByRole('button', { name: 'יש לי טיפוס היום' })
  const away = page.getByRole('button', { name: 'אני לא בחדר כושר היום' })
  const reminder = page.locator('.today-reminder')
  await expect(climb).toBeVisible()
  await expect(away).toBeVisible()
  await expect(reminder).toBeVisible()

  // In the page's order: climbing, its note, away from the gym, then the reminders.
  const order = await page.evaluate(() => {
    const climbRow = Array.from(document.querySelectorAll('.toggle-row')).find((el) => el.textContent?.includes('טיפוס'))
    const awayRow = Array.from(document.querySelectorAll('.toggle-row')).find((el) => el.textContent?.includes('חדר כושר'))
    const card = document.querySelector('.today-reminder')
    if (!climbRow || !awayRow || !card) return null
    const between: string[] = []
    for (let el = climbRow.nextElementSibling; el && el !== awayRow; el = el.nextElementSibling) between.push(el.className)
    const reminderAfter = Boolean(awayRow.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)
    return { between, reminderAfter }
  })
  expect(order).toEqual({ between: ['muted small workout-climb-note'], reminderAfter: true })
})
