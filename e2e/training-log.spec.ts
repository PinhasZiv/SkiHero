import { expect, test } from '@playwright/test'
import { appToday, programSettings, seed, shift } from './support/fixtures'
import { makeFakeDb, type FakeWorkoutSession } from './support/mockSupabase'

// The training log: each logged day, newest first, with its knee check on the
// summary line and the exercises done a tap away.

function session(id: string, on: string, fields: Partial<FakeWorkoutSession> = {}): FakeWorkoutSession {
  return { id, session_on: on, session_kind: 'D', phase: 1, status: 'done', pain: 0, new_swelling: false, gave_way: false, note: null, ...fields }
}

test('the log lists each logged day with its knee check, and opens to the exercises done', async ({ page }) => {
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-10), phase_started_on: shift(-10) }),
    workoutSessions: [
      session('ws-1', shift(-3), { status: 'partial', pain: 2, note: 'קצת נוקשות בבוקר' }),
      session('ws-2', shift(-2), { status: 'skipped', pain: null, new_swelling: null, gave_way: null }),
      session('ws-3', shift(-1), { pain: 5, new_swelling: true }),
      // Before the plan started: not in the log.
      session('ws-old', shift(-20)),
    ],
    workoutLogs: [
      { session_id: 'ws-1', exercise_id: 'heel_slide', sets_done: 2, load_kg: null, reps_in_reserve: null },
      { session_id: 'ws-1', exercise_id: 'bike_warmup', sets_done: 1, load_kg: null, reps_in_reserve: null },
      { session_id: 'ws-3', exercise_id: 'single_leg_stance', sets_done: 3, load_kg: null, reps_in_reserve: null },
    ],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()

  await expect(page.getByText('החודשיים האחרונים · 1 מלאים · 1 חלקיים · 1 דילוגים')).toBeVisible()
  const days = page.locator('.workout-log-day')
  await expect(days).toHaveCount(3)

  // Newest first; the day with a warning sign says so on its line.
  await expect(days.nth(0).locator('summary')).toContainText('כאב 5')
  await expect(days.nth(0).locator('summary')).toContainText('סימן אזהרה')
  await expect(days.nth(1).locator('summary')).toContainText('נרשם דילוג ביום הזה.')
  await expect(days.nth(2).locator('summary')).toContainText('כאב 2')

  // Opening a day shows the whole knee check, the note and the exercises.
  await days.nth(2).locator('summary').click()
  await expect(days.nth(2).getByText('כאב 2 מתוך 10 · בלי נפיחות חדשה · הברך יציבה')).toBeVisible()
  await expect(days.nth(2).getByText('הערה: קצת נוקשות בבוקר')).toBeVisible()
  await expect(days.nth(2).getByText('תרגילים שנעשו (2)')).toBeVisible()
  await expect(days.nth(2).getByText('החלקת עקב בשכיבה')).toBeVisible()
  await expect(days.nth(2).getByText('אופניים נייחים')).toBeVisible()

  await days.nth(0).locator('summary').click()
  await expect(days.nth(0).getByText('סימן אזהרה: כאב 5 מתוך 10 · נפיחות חדשה · הברך יציבה')).toBeVisible()

  await days.nth(1).locator('summary').click()
  await expect(days.nth(1).getByText('דילוג, בלי בדיקת ברך.')).toBeVisible()
})

test('before anything is logged, the log says how a day gets there', async ({ page }) => {
  await seed(page, makeFakeDb({ workoutSettings: programSettings() }))
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()
  await expect(page.getByText('עוד לא נרשם אף אימון. אחרי אימון ובדיקת ברך, היום יופיע כאן.')).toBeVisible()
})

test('a session finished today shows in the log straight away', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: programSettings(), workoutClimbs: [appToday()] })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '0', exact: true }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.locator('.day-closed')).toBeVisible()

  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()
  await expect(page.locator('.workout-log-day')).toHaveCount(1)
  await page.locator('.workout-log-day summary').click()
  await expect(page.locator('.workout-log-day').getByText('אופניים נייחים')).toBeVisible()
})

test('the log shows a knee pain chart, the phase readiness, and copies a summary for the physio', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-10), phase_started_on: shift(-10) }),
    workoutSessions: [
      session('ws-1', shift(-3), { pain: 1 }),
      session('ws-2', shift(-1), { pain: 5, new_swelling: true }),
    ],
    workoutLogs: [],
  })
  await seed(page, db)
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }) })
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()

  const bars = page.getByTestId('trend-bar')
  await expect(bars).toHaveCount(2)
  await expect(page.locator('[data-testid="trend-bar"][data-warning="true"]')).toHaveCount(1)
  await expect(page.locator('.workout-ready')).toBeVisible()
  await expect(page.locator('.workout-ready-yes')).toHaveCount(0)

  await page.getByRole('button', { name: 'שיתוף סיכום לפיזיותרפיסט' }).click()
  await expect(page.getByText('הסיכום הועתק', { exact: false })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('סיכום אימוני שיקום הברך')
})

test('hop tests: entering two tries a leg shows the left leg against the right and the phase target', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }) })
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-40), phase: 3, phase_started_on: shift(-10), jumps_cleared: true }),
    workoutSessions: [session('ws-1', shift(-2), { pain: 1, phase: 3 })],
    workoutLogs: [],
    workoutHops: [{ tested_on: shift(-7), test: 'single', left1: 90, left2: null, right1: 120, right2: null }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()

  const card = page.locator('.hop-tests')
  await expect(card.getByRole('heading', { name: 'מבחני ניתור' })).toBeVisible()
  await expect(card.getByText('יעד השלב: 80% לפחות · 0 מתוך 1 עומדים ביעד')).toBeVisible()
  const single = card.locator('.hop-test[data-test="single"]')
  await expect(single.locator('.hop-result')).toContainText('שמאל 75% מימין')
  await expect(single.locator('.hop-result-below')).toBeVisible()
  await expect(card.locator('.hop-test[data-test="timed"]')).toContainText('עוד לא נמדד')

  // One leg alone is not a result.
  await single.getByRole('button', { name: 'הזנת מדידה' }).click()
  await single.getByLabel('שמאל, ניסיון 1 (ס״מ)').fill('100')
  await single.getByRole('button', { name: 'שמירה' }).click()
  await expect(single.getByRole('alert')).toHaveText('צריך לפחות ניסיון אחד לכל רגל, במספר גדול מאפס.')

  // The better try of each leg counts: 105 of 125 is 84%.
  await single.getByLabel('שמאל, ניסיון 2 (ס״מ)').fill('105')
  await single.getByLabel('ימין, ניסיון 1 (ס״מ)').fill('120')
  await single.getByLabel('ימין, ניסיון 2 (ס״מ)').fill('125')
  await single.getByRole('button', { name: 'שמירה' }).click()
  await expect(single.locator('.hop-result')).toContainText('שמאל 84% מימין')
  await expect(card.locator('.hop-target-met')).toBeVisible()
  expect(db.workoutHops).toContainEqual({ tested_on: appToday(), test: 'single', left1: 100, left2: 105, right1: 120, right2: 125 })

  // The summary for the physio carries the newest result.
  await page.getByRole('button', { name: 'שיתוף סיכום לפיזיותרפיסט' }).click()
  await expect(page.getByText('הסיכום הועתק', { exact: false })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('מבחני ניתור (שמאל מול ימין): ניתור יחיד למרחק 84%')
})

test('no hop tests before jumps are cleared', async ({ page }) => {
  const db = makeFakeDb({
    workoutSettings: programSettings({ program_start: shift(-10), phase: 3, phase_started_on: shift(-10) }),
    workoutSessions: [session('ws-1', shift(-2), { pain: 1, phase: 3 })],
    workoutLogs: [],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'יומן' }).click()
  await expect(page.locator('.workout-log-day')).toHaveCount(1)
  await expect(page.locator('.hop-tests')).toHaveCount(0)
})
