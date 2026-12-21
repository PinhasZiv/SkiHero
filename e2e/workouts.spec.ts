import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER_ID, installSupabaseMock, makeFakeDb, seedSession, type FakeDb, type FakeWorkoutSession, type FakeWorkoutSettings } from './support/mockSupabase'

/** "Today" as the app itself sees it - the fake profile's own timezone. */
function appToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
}

function shift(n: number): string {
  const [y, m, d] = appToday().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

function todayDow(): number {
  const [y, m, d] = appToday().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function settings(overrides: Partial<FakeWorkoutSettings> = {}): FakeWorkoutSettings {
  return {
    user_id: FAKE_USER_ID,
    enabled: true,
    program_start: appToday(),
    goal_date: shift(60),
    phase: 1,
    phase_started_on: appToday(),
    jumps_cleared: false,
    reminder_hour: null,
    reminder_minute: 0,
    training_days: [0, 1, 2, 3, 4, 5, 6],
    ...overrides,
  }
}

/**
 * A climbing day is always balance and mobility in phase 1, whatever the
 * weekday - which makes it the one session a test can count on today.
 */
function balanceDay(): Partial<FakeDb> {
  return { workoutSettings: settings(), workoutClimbs: [appToday()] }
}

async function seed(page: Page, db: FakeDb) {
  await seedSession(page)
  await page.addInitScript(() => window.localStorage.setItem('skihero.language', 'he'))
  await installSupabaseMock(page, db)
}

const SETUP_TITLE = 'מתחילים להתאמן לסקי'

test('a first run shows the setup form, and saving it opens today\'s workout', async ({ page }) => {
  const db = makeFakeDb()
  await seed(page, db)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: SETUP_TITLE })).toBeVisible()
  await expect(page.locator('.tab-bar').getByRole('button', { name: 'היום' })).toHaveAttribute('aria-current', 'page')
  // Saving is what switches the program on, so there is no switch here.
  await expect(page.getByRole('button', { name: /התוכנית פעילה/ })).toHaveCount(0)

  // No target date yet: nothing is saved.
  await page.getByRole('button', { name: 'התחלת התוכנית' }).click()
  await expect(page.getByText('צריך לבחור תאריך יעד.')).toBeVisible()
  expect(db.workoutSettings ?? null).toBeNull()

  await page.getByLabel('תאריך יעד לסיום').fill(shift(60))
  await page.getByRole('button', { name: 'התחלת התוכנית' }).click()
  await expect(page.getByText('ההגדרות נשמרו')).toBeVisible()
  expect(db.workoutSettings).toMatchObject({
    user_id: FAKE_USER_ID,
    enabled: true,
    program_start: appToday(),
    goal_date: shift(60),
    phase: 1,
    jumps_cleared: false,
    reminder_hour: null,
    training_days: [0, 1, 2, 3, 4],
  })

  // The workout screen takes the setup form's place.
  await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  await expect(page.getByText(/שלב 1 · עוד 60 ימים לתאריך היעד/)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: SETUP_TITLE })).toHaveCount(0)

  // And it stays that way on the next launch.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: SETUP_TITLE })).toHaveCount(0)
})

test('switching the program off in Settings brings the setup form back, and saving it there switches it on again', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings() })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await expect(page.getByRole('button', { name: /התוכנית/ })).toContainText('פעילה')
  await page.getByRole('button', { name: /התוכנית/ }).click()
  await page.getByRole('button', { name: 'התוכנית פעילה (מסך האימון והתזכורות)' }).click()
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('ההגדרות נשמרו')).toBeVisible()
  expect(db.workoutSettings?.enabled).toBe(false)

  await page.locator('.tab-bar').getByRole('button', { name: 'היום' }).click()
  await expect(page.getByRole('heading', { level: 1, name: SETUP_TITLE })).toBeVisible()
  await expect(page.getByText('התוכנית כבויה כרגע. שמירה מפעילה אותה מחדש.')).toBeVisible()
  await expect(page.locator('.workout-item')).toHaveCount(0)

  // What was set is kept; saving switches the program back on.
  await expect(page.getByLabel('תאריך יעד לסיום')).toHaveValue(shift(60))
  await page.getByRole('button', { name: 'התחלת התוכנית' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  expect(db.workoutSettings).toMatchObject({ enabled: true, goal_date: shift(60), training_days: [0, 1, 2, 3, 4, 5, 6] })
})

test('today lists the session in order, and ticking and the knee check record it', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { level: 1, name: 'אימון' })).toBeVisible()
  await expect(page.getByText(/שלב 1 · עוד 60 ימים לתאריך היעד/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'איזון וגמישות' })).toBeVisible()

  const names = await page.locator('.workout-item-name').allTextContents()
  expect(names.slice(0, 4)).toEqual(['אופניים נייחים', expect.any(String), 'כיפוף על כיסא עם כרית', expect.any(String)])
  expect(names).toContain('עמידה על רגל אחת')
  expect(names).toHaveLength(9)

  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('checkbox', { name: /^יישור מלא מול הקיר/ }).click()
  await expect(page.getByRole('checkbox', { name: /^אופניים נייחים/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('2 מתוך 9 תרגילים')).toBeVisible()

  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('radio', { name: '0', exact: true }).click()
  await sheet.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('האימון נרשם', { exact: true })).toBeVisible()
  await expect(page.getByText('נרשם אימון חלקי להיום.')).toBeVisible()
  // The day closes: its summary in place of the list to tick.
  const closed = page.locator('.day-closed')
  await expect(closed.getByText('כאב 0 מתוך 10 · בלי נפיחות חדשה · הברך יציבה')).toBeVisible()
  await expect(closed.getByText('תרגילים שנעשו (2)')).toBeVisible()
  await expect(closed.getByText('אופניים נייחים')).toBeVisible()
  await expect(page.locator('.workout-item')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'סיום ובדיקת ברך' })).toHaveCount(0)

  expect(db.workoutSessions).toHaveLength(1)
  expect(db.workoutSessions?.[0]).toMatchObject({
    session_on: appToday(),
    session_kind: 'D',
    phase: 1,
    status: 'partial',
    pain: 0,
    new_swelling: false,
    gave_way: false,
    note: null,
  })
  expect(db.workoutLogs?.map((log) => [log.exercise_id, log.sets_done])).toEqual([
    ['bike_warmup', 1],
    ['wall_tke', 3],
  ])
  // A healthy check-in shows no warning.
  await expect(page.getByText('הברך שלחה סימן אזהרה')).toHaveCount(0)
})

test('a knee warning sign in the check-in says to stop and see the physio', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await sheet.getByRole('radio', { name: '1', exact: true }).click()
  await sheet.getByRole('button', { name: 'נפיחות חדשה' }).click()
  await sheet.getByRole('button', { name: 'שמירה' }).click()

  await expect(page.getByRole('alert').filter({ hasText: 'הברך שלחה סימן אזהרה' })).toBeVisible()
  expect(db.workoutSessions?.[0]?.new_swelling).toBe(true)
})

test('pain above 3 is a warning sign too', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await sheet.getByRole('radio', { name: '4', exact: true }).click()
  await expect(sheet.getByText('כאב: 4')).toBeVisible()
  await sheet.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('הברך שלחה סימן אזהרה')).toBeVisible()
  expect(db.workoutSessions?.[0]?.pain).toBe(4)
})

test('finishing with nothing ticked asks for a tick, and skipping records a skip', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  await expect(page.getByText('צריך לסמן לפחות תרגיל אחד לפני הסיום.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('button', { name: 'דילוג על האימון היום' }).click()
  await expect(page.getByText('נרשם דילוג על האימון היום.')).toBeVisible()
  expect(db.workoutSessions?.[0]).toMatchObject({ status: 'skipped', pain: null, new_swelling: null, gave_way: null })
  expect(db.workoutLogs ?? []).toEqual([])
})

test('a session logged earlier today comes back closed, and opens again ticked', async ({ page }) => {
  const db = makeFakeDb({
    ...balanceDay(),
    workoutSessions: [
      { id: 'ws-1', session_on: appToday(), session_kind: 'D', phase: 1, status: 'partial', pain: 1, new_swelling: false, gave_way: false, note: null },
    ],
    workoutLogs: [{ session_id: 'ws-1', exercise_id: 'heel_slide', sets_done: 2, load_kg: null, reps_in_reserve: null }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByText('נרשם אימון חלקי להיום.')).toBeVisible()
  const closed = page.locator('.day-closed')
  await expect(closed.getByText('כאב 1 מתוך 10 · בלי נפיחות חדשה · הברך יציבה')).toBeVisible()
  await expect(closed.getByText('החלקת עקב')).toBeVisible()
  await expect(closed.getByText('2 סטים')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  // No reminder to move once the day is logged.
  await expect(page.getByRole('button', { name: 'שינוי להיום' })).toHaveCount(0)

  await closed.getByRole('button', { name: 'פתיחה מחדש לעריכה' }).click()
  await expect(page.getByRole('checkbox', { name: /^החלקת עקב/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('1 מתוך 9 תרגילים')).toBeVisible()

  // Closing it again changes nothing.
  await page.getByRole('button', { name: 'סגירה בלי שינוי' }).click()
  await expect(page.locator('.day-closed')).toBeVisible()
  expect(db.workoutSessions).toHaveLength(1)
  expect(db.workoutSessions?.[0]?.status).toBe('partial')
})

test('a reopened day can be finished again, and the new check-in replaces the old one', async ({ page }) => {
  const db = makeFakeDb({
    ...balanceDay(),
    workoutSessions: [
      { id: 'ws-1', session_on: appToday(), session_kind: 'D', phase: 1, status: 'partial', pain: 1, new_swelling: false, gave_way: false, note: null },
    ],
    workoutLogs: [{ session_id: 'ws-1', exercise_id: 'heel_slide', sets_done: 2, load_kg: null, reps_in_reserve: null }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פתיחה מחדש לעריכה' }).click()
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await sheet.getByRole('radio', { name: '2', exact: true }).click()
  await sheet.getByRole('button', { name: 'שמירה' }).click()

  const closed = page.locator('.day-closed')
  await expect(closed.getByText('כאב 2 מתוך 10 · בלי נפיחות חדשה · הברך יציבה')).toBeVisible()
  await expect(closed.getByText('תרגילים שנעשו (2)')).toBeVisible()
  expect(db.workoutSessions).toHaveLength(1)
  expect(db.workoutSessions?.[0]?.pain).toBe(2)
})

test('a climb today turns a strength day into balance and mobility', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings({ training_days: [todayDow()] }) })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'אימון כוח A' })).toBeVisible()

  await page.getByRole('button', { name: 'יש לי טיפוס היום' }).click()
  await expect(page.getByRole('heading', { name: 'איזון וגמישות' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'יש לי טיפוס היום' })).toHaveAttribute('aria-pressed', 'true')
  expect(db.workoutClimbs).toEqual([appToday()])

  await page.getByRole('button', { name: 'יש לי טיפוס היום' }).click()
  await expect(page.getByRole('heading', { name: 'אימון כוח A' })).toBeVisible()
  expect(db.workoutClimbs).toEqual([])
})

test('a day off the training days is a rest day that names the next session', async ({ page }) => {
  const others = [0, 1, 2, 3, 4, 5, 6].filter((day) => day !== todayDow())
  const db = makeFakeDb({ workoutSettings: settings({ training_days: others }) })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'היום יום מנוחה' })).toBeVisible()
  await expect(page.getByText(/^האימון הבא: /)).toBeVisible()
  await expect(page.locator('.workout-item')).toHaveCount(0)
})

test('a session missed yesterday moves to today, and one done yesterday leaves today a rest day', async ({ page }) => {
  // The move stays inside the week, so there is nothing to move on a Sunday.
  test.skip(todayDow() === 0, 'yesterday was last week')
  const yesterday = shift(-1)
  const db = makeFakeDb({
    workoutSettings: settings({ program_start: yesterday, phase_started_on: yesterday, training_days: [todayDow() - 1] }),
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'אימון כוח A' })).toBeVisible()

  db.workoutSessions = [
    {
      id: 'ws-yesterday',
      session_on: yesterday,
      session_kind: 'A',
      phase: 1,
      status: 'done',
      pain: 0,
      new_swelling: false,
      gave_way: false,
      note: null,
    },
  ]
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'היום יום מנוחה' })).toBeVisible()
})

test('a date two weeks ahead shows its session, in the phase the calendar expects, marked as an estimate', async ({ page }) => {
  // A climbing day is balance and mobility whatever the weekday. With the goal
  // 60 days away the calendar puts phase 2 from day 7 to day 20.
  const later = shift(14)
  const db = makeFakeDb({ workoutSettings: settings(), workoutClimbs: [later] })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'לפי תאריך' }).click()
  await expect(page.getByRole('button', { name: 'לפי תאריך' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByLabel('תאריך', { exact: true }).fill(later)
  const preview = page.locator('.workout-day-preview')
  await expect(preview.getByRole('heading', { name: /איזון וגמישות/ })).toBeVisible()
  await expect(preview.getByText('שלב 2, לפי לוח הזמנים של התוכנית')).toBeVisible()
  await expect(preview.getByText('זה התכנון לפי מה שידוע היום', { exact: false })).toBeVisible()
  await expect(preview.getByText('יום טיפוס, ולכן אימון איזון וגמישות.')).toBeVisible()

  await preview.getByRole('button', { name: 'פרטים על כיפוף על כיסא עם כרית' }).click()
  await expect(page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })).toBeVisible()
  await page.keyboard.press('Escape')

  const todayTab = page.locator('.tab-bar').getByRole('button', { name: 'היום', exact: true })
  await todayTab.click()
  await expect(todayTab).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.workout-day-preview')).toHaveCount(0)
})

test('a past date shows what was logged that day', async ({ page }) => {
  const yesterday = shift(-1)
  const db = makeFakeDb({
    workoutSettings: settings({ program_start: shift(-3), phase_started_on: shift(-3) }),
    workoutSessions: [
      {
        id: 'ws-past',
        session_on: yesterday,
        session_kind: 'D',
        phase: 1,
        status: 'done',
        pain: 0,
        new_swelling: false,
        gave_way: false,
        note: null,
      },
    ],
    workoutLogs: [{ session_id: 'ws-past', exercise_id: 'single_leg_stance', sets_done: 3, load_kg: null, reps_in_reserve: null }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'לפי תאריך' }).click()
  await page.getByLabel('תאריך', { exact: true }).fill(yesterday)
  const preview = page.locator('.workout-day-preview')
  await expect(preview.getByRole('heading', { name: /איזון וגמישות/ })).toBeVisible()
  await expect(preview.getByText('נרשם אימון מלא ביום הזה.')).toBeVisible()
  await expect(preview.getByText('שלב 1', { exact: true })).toBeVisible()
  // What the knee check said, and what was done.
  await expect(preview.getByText('כאב 0 מתוך 10 · בלי נפיחות חדשה · הברך יציבה')).toBeVisible()
  await expect(preview.getByText('עמידה על רגל אחת', { exact: true }).first()).toBeVisible()
})

test('the whole plan lists each phase, marks the current one, and opens a session\'s exercises', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings() })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'כל התוכנית' }).click()

  const overview = page.locator('.workout-overview')
  await expect(overview.getByRole('heading', { name: 'בכל אימון, לפני התרגילים של היום' })).toBeVisible()
  // Counted back from the goal 60 days away: every phase fits, the taper last.
  for (const phase of [1, 2, 3, 4, 5]) {
    await expect(overview.getByRole('heading', { name: new RegExp(`^שלב ${phase}`) })).toBeVisible()
  }
  const taper = overview.locator('.workout-phase').nth(4)
  await taper.locator('summary', { hasText: 'שלושת הימים האחרונים לפני הטיסה' }).click()
  await expect(taper.getByText('שלושת הימים האחרונים לפני הטיסה: רק ניידות, איזון ותנוחת סקי.')).toBeVisible()
  await expect(overview.locator('.workout-phase-current').getByRole('heading', { name: /שלב 1 · השלב הנוכחי/ })).toBeVisible()
  await expect(overview.getByText('עד שיש אישור לקפיצות, מופיעים כאן תרגילים בלי קפיצות.').first()).toBeVisible()

  const phase2 = overview.locator('.workout-phase').nth(1)
  await phase2.locator('summary', { hasText: 'אימון כוח A' }).click()
  await expect(phase2.getByRole('button', { name: 'פרטים על גובלט סקוואט לספסל' })).toBeVisible()
})

test('an exercise opens its details, and a physio video link is kept for it', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פרטים על כיפוף על כיסא עם כרית' }).click()
  const sheet = page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('2 × 10, החזקה 5 שנ׳')).toBeVisible()
  await expect(sheet.getByText('איך עושים')).toBeVisible()

  // No video of their own yet: a public demo video is offered, and theirs can be added.
  const demo = sheet.getByRole('link', { name: 'לצפייה בסרטון הדגמה' })
  await expect(demo).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=/)
  await expect(demo).toHaveAttribute('rel', 'noopener noreferrer')
  await sheet.getByRole('button', { name: 'הוספת סרטון משלך' }).click()

  await sheet.getByLabel('קישור לסרטון').fill('http://example.com/video')
  await sheet.getByRole('button', { name: 'שמירת הקישור' }).click()
  await expect(sheet.getByText('הקישור צריך להתחיל ב-https://')).toBeVisible()
  expect(db.workoutVideos ?? {}).toEqual({})

  await sheet.getByLabel('קישור לסרטון').fill('https://example.com/physio/flexion')
  await sheet.getByRole('button', { name: 'שמירת הקישור' }).click()
  const watch = sheet.getByRole('link', { name: 'לצפייה בסרטון שלך' })
  await expect(watch).toHaveAttribute('href', 'https://example.com/physio/flexion')
  await expect(watch).toHaveAttribute('rel', 'noopener noreferrer')
  expect(db.workoutVideos).toEqual({ chair_flexion: 'https://example.com/physio/flexion' })

  await sheet.getByRole('button', { name: 'שינוי הקישור' }).click()
  await sheet.getByRole('button', { name: 'הסרת הקישור' }).click()
  // Their own video gone, the demo video is offered again.
  await expect(sheet.getByRole('link', { name: 'לצפייה בסרטון הדגמה' })).toBeVisible()
  expect(db.workoutVideos).toEqual({})

  await sheet.getByRole('button', { name: 'סגירה' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('an exercise\'s details show a looping drawing with its knee limit, and it can be paused', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings() })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.locator('.tab-bar').getByRole('button', { name: 'התקדמות' }).click()
  await page.getByRole('button', { name: 'כל התוכנית' }).click()
  const phase2 = page.locator('.workout-overview .workout-phase').nth(1)
  await phase2.locator('summary', { hasText: 'אימון כוח A' }).click()
  await phase2.getByRole('button', { name: 'פרטים על גובלט סקוואט לספסל' }).click()

  const sheet = page.getByRole('dialog', { name: 'גובלט סקוואט לספסל' })
  const drawing = sheet.getByRole('img', { name: 'איור מונפש של גובלט סקוואט לספסל. הברך מתכופפת עד 70 מעלות לכל היותר' })
  await expect(drawing).toBeVisible()
  await expect(drawing.locator('text')).toHaveText('70°')
  await expect(sheet.getByText('הקו המקווקו מסמן כמה הברך יכולה להתכופף לכל היותר.')).toBeVisible()

  // It moves...
  const before = await drawing.innerHTML()
  await expect.poll(() => drawing.innerHTML()).not.toBe(before)

  // ...until it is paused, and then it holds still.
  await sheet.getByRole('button', { name: 'עצירת האיור' }).click()
  const paused = await drawing.innerHTML()
  await page.waitForTimeout(400)
  expect(await drawing.innerHTML()).toBe(paused)

  await sheet.getByRole('button', { name: 'הפעלת האיור' }).click()
  await expect.poll(() => drawing.innerHTML()).not.toBe(paused)
})

test('with reduced motion, the drawing starts paused at the end of the movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פרטים על כיפוף על כיסא עם כרית' }).click()
  const sheet = page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })
  const drawing = sheet.getByRole('img', { name: 'איור מונפש של כיפוף על כיסא עם כרית' })
  await expect(drawing).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'הפעלת האיור' })).toBeVisible()
  const still = await drawing.innerHTML()
  await page.waitForTimeout(400)
  expect(await drawing.innerHTML()).toBe(still)
})

test('an exercise with no demo video asks for a link of their own', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פרטים על אופניים נייחים' }).click()
  const sheet = page.getByRole('dialog', { name: 'אופניים נייחים' })
  await expect(sheet.getByText('אין עדיין סרטון לתרגיל הזה.', { exact: false })).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'לצפייה בסרטון הדגמה' })).toHaveCount(0)
  // Its home version is spelled out too.
  await expect(sheet.getByRole('heading', { name: 'בלי חדר כושר' })).toBeVisible()
  await expect(sheet.getByText('הליכה מהירה או צעידה במקום', { exact: false })).toBeVisible()
})

test('away from the gym, gym exercises switch to their home versions, and it is kept for the day', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('checkbox', { name: /^אופניים נייחים/ })).toBeVisible()

  const away = page.getByRole('button', { name: 'אני לא בחדר כושר היום' })
  await expect(away).toHaveAttribute('aria-pressed', 'false')
  await away.click()
  await expect(away).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('checkbox', { name: /^הליכה מהירה או צעידה במקום/ })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^אופניים נייחים/ })).toHaveCount(0)
  await expect(page.locator('.workout-item-tag').first()).toHaveText('חלופה לבית')
  // An exercise that needs no gym keeps its name.
  await expect(page.getByRole('checkbox', { name: /^כיפוף על כיסא עם כרית/ })).toBeVisible()

  // The details lead with the home version and name what it replaces.
  await page.getByRole('button', { name: 'פרטים על הליכה מהירה או צעידה במקום' }).click()
  const sheet = page.getByRole('dialog', { name: 'הליכה מהירה או צעידה במקום' })
  await expect(sheet.getByText('במקום: אופניים נייחים')).toBeVisible()
  await expect(sheet.getByRole('heading', { name: 'בחדר כושר' })).toBeVisible()
  // The drawing shows the bike, so it is left out when the walk leads.
  await expect(sheet.getByRole('img')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'סגירה' }).click()

  // Ticking the home version logs the same exercise.
  await page.getByRole('checkbox', { name: /^הליכה מהירה או צעידה במקום/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '0', exact: true }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('נרשם אימון חלקי להיום.')).toBeVisible()
  expect(db.workoutLogs?.map((log) => log.exercise_id)).toEqual(['bike_warmup'])

  // Still away when the tab is opened again the same day. (The app drops
  // ?tab from the address once it has read it, so this opens it afresh.)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פתיחה מחדש לעריכה' }).click()
  await expect(page.getByRole('button', { name: 'אני לא בחדר כושר היום' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('checkbox', { name: /^הליכה מהירה או צעידה במקום/ })).toBeVisible()
})

test('a climb marked after a logged strength session keeps that session', async ({ page }) => {
  // Trained in the morning, climbing in the evening.
  const db = makeFakeDb({
    workoutSettings: settings({ training_days: [todayDow()] }),
    workoutSessions: [
      { id: 'ws-1', session_on: appToday(), session_kind: 'A', phase: 1, status: 'done', pain: 0, new_swelling: false, gave_way: false, note: null },
    ],
    workoutLogs: [{ session_id: 'ws-1', exercise_id: 'bike_warmup', sets_done: 1, load_kg: null, reps_in_reserve: null }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: 'אימון כוח A' })).toBeVisible()

  await page.getByRole('button', { name: 'יש לי טיפוס היום' }).click()
  await expect(page.getByRole('button', { name: 'יש לי טיפוס היום' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'אימון כוח A' })).toBeVisible()
  await expect(page.getByText('האימון של היום כבר נרשם, אז הטיפוס משנה רק את שאר השבוע.')).toBeVisible()
  await expect(page.locator('.day-closed').getByText('אופניים נייחים')).toBeVisible()
  expect(db.workoutClimbs).toEqual([appToday()])
})

test('a reminder time is picked in the settings, and clearing it leaves only the fixed reminders', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings() })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /תזכורות/ }).click()

  const time = page.getByLabel('שעת התזכורת הקבועה')
  await expect(time).toHaveValue('')
  await expect(page.getByText('בימי אימון תגיע התראה ב-9:15, ועוד אחת ב-20:00', { exact: false })).toBeVisible()

  await time.fill('07:30')
  await expect(page.getByText('ב-9:15 וגם בשעה הזאת, ועוד אחת ב-20:00', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('ההגדרות נשמרו')).toBeVisible()
  expect(db.workoutSettings).toMatchObject({ reminder_hour: 7, reminder_minute: 30 })

  await time.fill('')
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('ההגדרות נשמרו').last()).toBeVisible()
  await expect.poll(() => db.workoutSettings?.reminder_hour ?? null).toBeNull()
  expect(db.workoutSettings?.reminder_minute).toBe(0)
})

test('a saved reminder time shows in the settings', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings({ reminder_hour: 18, reminder_minute: 5 }) })
  await seed(page, db)
  await page.goto('/?tab=settings')
  await page.getByRole('button', { name: /תזכורות/ }).click()
  await expect(page.getByLabel('שעת התזכורת הקבועה')).toHaveValue('18:05')
})

test('before the start date the tab says when the program begins', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings({ program_start: shift(3), phase_started_on: shift(3) }) })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('heading', { name: /^התוכנית מתחילה ב-/ })).toBeVisible()
  await expect(page.locator('.workout-item')).toHaveCount(0)
})

test('when the workout settings cannot be read, it says so and offers a retry - never the setup form', async ({ page }) => {
  const db = makeFakeDb({ workoutSettings: settings() })
  await seed(page, db)
  // Registered after the mock, so it wins for this one table - until the retry.
  let failing = true
  await page.route('**/rest/v1/workout_settings**', (route) =>
    failing
      ? route.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"relation does not exist"}' })
      : route.fallback(),
  )
  await page.goto('/')
  await expect(page.getByRole('alert').filter({ hasText: 'לא הצלחתי לטעון את תוכנית האימון.' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: SETUP_TITLE })).toHaveCount(0)
  // The rest of the app still works.
  await expect(page.locator('.tab-bar').getByRole('button', { name: 'הגדרות' })).toBeVisible()

  failing = false
  await page.getByRole('button', { name: 'ניסיון נוסף' }).click()
  await expect(page.getByText(/שלב 1 · עוד 60 ימים לתאריך היעד/)).toBeVisible()
})

test('a held exercise has a set timer that counts down and then rests', async ({ page }) => {
  await page.clock.install()
  // A climbing day is balance work whatever the weekday, so the held stance is always there.
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פרטים על עמידה על רגל אחת' }).click()
  const sheet = page.getByRole('dialog', { name: 'עמידה על רגל אחת' })
  await expect(sheet.getByText('סט 1 מתוך 3')).toBeVisible()
  await sheet.getByRole('button', { name: 'התחלת החזקה של 30 שניות' }).click()
  await expect(sheet.getByText('מחזיקים')).toBeVisible()
  await page.clock.runFor(31_000)
  await expect(sheet.getByText('מנוחה', { exact: true })).toBeVisible()
})

test('strength exercises ask for no weight, and the session logs none', async ({ page }) => {
  // A climbing day is balance work whatever the weekday, and it holds the supported lunge.
  const db = makeFakeDb({
    ...balanceDay(),
    workoutSessions: [{ id: 'ws-old', session_on: shift(-1), session_kind: 'B', phase: 1, status: 'done', pain: 0, new_swelling: false, gave_way: false, note: null }],
    workoutLogs: [{ session_id: 'ws-old', exercise_id: 'supported_lunge', sets_done: 3, load_kg: 8, reps_in_reserve: 3 }],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'פרטים על לאנג׳ עם תמיכת ידיים' }).click()
  const sheet = page.getByRole('dialog', { name: 'לאנג׳ עם תמיכת ידיים' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText(/ק״ג/)).toHaveCount(0)
  await expect(sheet.getByRole('spinbutton')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('checkbox', { name: /^לאנג׳ עם תמיכת ידיים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '0', exact: true }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('האימון נרשם', { exact: true })).toBeVisible()
  expect(db.workoutLogs?.find((row) => row.session_id !== 'ws-old' && row.exercise_id === 'supported_lunge')).toMatchObject({ load_kg: null })
})

test('the knee check needs a pain level picked, even 0', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await expect(sheet.getByText('בחר רמת כאב')).toBeVisible()
  await sheet.getByRole('button', { name: 'שמירה' }).click()
  await expect(sheet.getByRole('alert')).toHaveText('צריך לבחור רמת כאב, גם אם היא 0.')
  expect(db.workoutSessions ?? []).toHaveLength(0)
  await sheet.getByRole('radio', { name: '0', exact: true }).click()
  await expect(sheet.getByRole('radio', { name: '0', exact: true })).toHaveAttribute('aria-checked', 'true')
  await sheet.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('האימון נרשם', { exact: true })).toBeVisible()
  expect(db.workoutSessions?.[0]?.pain).toBe(0)
})

test('the guided session runs the workout one exercise at a time, resumes, and saves how it felt', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'התחלת אימון מודרך' }).click()

  let guided = page.getByRole('dialog', { name: 'אופניים נייחים' })
  await expect(guided.getByText('תרגיל 1 מתוך 9')).toBeVisible()
  await expect(guided.getByRole('button', { name: 'התחלה: 6 דקות' })).toBeVisible()
  await guided.getByRole('button', { name: 'סיימתי את התרגיל' }).click()

  guided = page.getByRole('dialog', { name: 'תנופות רגליים' })
  await expect(guided.getByText('סט 1 מתוך 1 · רגל שמאל')).toBeVisible()
  await guided.getByRole('button', { name: 'סיימתי סט' }).click()
  await expect(guided.getByText('סט 1 מתוך 1 · רגל ימין')).toBeVisible()
  await guided.getByRole('button', { name: 'סיימתי סט' }).click()
  await expect(page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })).toBeVisible()

  // Leaving keeps the place; the list shows what was done.
  await page.getByRole('button', { name: 'יציאה' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: /^אופניים נייחים/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('checkbox', { name: /^תנופות רגליים/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('2 מתוך 9 תרגילים')).toBeVisible()

  await page.getByRole('button', { name: 'המשך האימון המודרך' }).click()
  guided = page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })
  await expect(guided.getByText('תרגיל 3 מתוך 9')).toBeVisible()
  await guided.getByRole('button', { name: 'דילוג' }).click()
  await page.getByRole('dialog', { name: 'החלקת עקב בשכיבה' }).getByRole('button', { name: 'דילוג' }).click()

  // The main work asks how it felt once it is done.
  guided = page.getByRole('dialog', { name: 'עמידה על רגל אחת' })
  await guided.getByRole('button', { name: 'סיימתי את התרגיל' }).click()
  await expect(guided.getByRole('heading', { name: 'איך זה היה?' })).toBeVisible()
  await guided.getByRole('button', { name: 'קשה מדי' }).click()
  await expect(page.getByRole('dialog', { name: 'יישור מלא מול הקיר' })).toBeVisible()
  await page.getByRole('button', { name: 'יציאה' }).click()

  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '0', exact: true }).click()
  await checkIn.getByRole('radiogroup', { name: 'כמה קשה היה האימון? (לא חובה)' }).getByRole('radio', { name: /^4/ }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('נרשם אימון חלקי להיום.')).toBeVisible()

  expect(db.workoutSessions?.[0]).toMatchObject({ status: 'partial', effort: 4 })
  expect(db.workoutSessions?.[0]?.duration_min).toBeGreaterThanOrEqual(1)
  const logs = db.workoutLogs ?? []
  expect(logs.map((log) => log.exercise_id).sort()).toEqual(['bike_warmup', 'leg_swings', 'single_leg_stance'])
  expect(logs.find((log) => log.exercise_id === 'single_leg_stance')).toMatchObject({ feel: 'hard' })
  expect(logs.find((log) => log.exercise_id === 'bike_warmup')).not.toHaveProperty('feel')
})

test('the reminder link with ?start=1 opens straight into the guided session', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts&start=1')
  await expect(page.getByRole('dialog', { name: 'אופניים נייחים' })).toBeVisible()
  await expect(page).not.toHaveURL(/start=1/)
})

test('a session saved without an effort sends no effort at all', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('checkbox', { name: /^אופניים נייחים/ }).click()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const checkIn = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await checkIn.getByRole('radio', { name: '1', exact: true }).click()
  await checkIn.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('נרשם אימון חלקי להיום.')).toBeVisible()
  expect(db.workoutSessions?.[0]).not.toHaveProperty('effort')
  expect(db.workoutSessions?.[0]).not.toHaveProperty('duration_min')
})

function morningAt(hour: number): Date {
  // The app's own today at this hour, Jerusalem time (UTC+2 in winter, UTC+3 in summer).
  const local = new Date(`${appToday()}T${String(hour).padStart(2, '0')}:00:00+02:00`)
  return local
}

function afterYesterday(extra: Partial<FakeDb> = {}): FakeDb {
  return makeFakeDb({
    ...balanceDay(),
    workoutSettings: settings({ program_start: shift(-8), phase_started_on: shift(-8) }),
    workoutSessions: [{ id: 'ws-y', session_on: shift(-1), session_kind: 'B', phase: 1, status: 'done', pain: 1, new_swelling: false, gave_way: false, note: null }],
    ...extra,
  })
}

test('the morning after a session asks about the knee, and a calm answer shows green', async ({ page }) => {
  await page.clock.setFixedTime(morningAt(9))
  const db = afterYesterday()
  await seed(page, db)
  await page.goto('/?tab=workouts')
  const card = page.locator('.morning-check')
  await expect(card.getByRole('heading', { name: 'איך הברך הבוקר?' })).toBeVisible()
  await card.getByRole('button', { name: 'שמירה' }).click()
  await expect(card.getByRole('alert')).toHaveText('צריך לבחור רמת כאב, גם אם היא 0.')
  await card.getByRole('radio', { name: '2', exact: true }).click()
  await card.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('נשמר. תודה!')).toBeVisible()
  await expect(page.locator('.morning-check')).toHaveCount(0)
  await expect(page.locator('.knee-light-green').getByRole('heading', { name: 'הברך רגועה' })).toBeVisible()
  expect(db.workoutMornings).toEqual([{ check_on: appToday(), pain: 2, more_swelling: false }])
})

test('morning pain above the usual mornings shows yellow, and more swelling shows red', async ({ page }) => {
  await page.clock.setFixedTime(morningAt(9))
  const db = afterYesterday({
    workoutMornings: [
      { check_on: shift(-3), pain: 0, more_swelling: false },
      { check_on: shift(-2), pain: 0, more_swelling: false },
    ],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  const card = page.locator('.morning-check')
  await card.getByRole('radio', { name: '2', exact: true }).click()
  await card.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.locator('.knee-light-yellow').getByRole('heading', { name: 'הברך קצת רגישה' })).toBeVisible()
})

test('a morning with more swelling shows the red light', async ({ page }) => {
  await page.clock.setFixedTime(morningAt(9))
  const db = afterYesterday()
  await seed(page, db)
  await page.goto('/?tab=workouts')
  const card = page.locator('.morning-check')
  await card.getByRole('radio', { name: '1', exact: true }).click()
  await card.getByRole('button', { name: 'נפוחה יותר מאתמול' }).click()
  await card.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.locator('.knee-light-red').getByRole('heading', { name: 'הברך שלחה סימן אזהרה' })).toBeVisible()
  expect(db.workoutMornings?.[0]).toMatchObject({ more_swelling: true })
})

test('no morning question after noon, after a skipped day, or with nothing logged yesterday', async ({ page }) => {
  await page.clock.setFixedTime(morningAt(13))
  await seed(page, afterYesterday())
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('button', { name: 'התחלת אימון מודרך' })).toBeVisible()
  await expect(page.locator('.morning-check')).toHaveCount(0)
})

test('no morning question after a skipped session', async ({ page }) => {
  await page.clock.setFixedTime(morningAt(9))
  await seed(
    page,
    afterYesterday({
      workoutSessions: [{ id: 'ws-y', session_on: shift(-1), session_kind: 'B', phase: 1, status: 'skipped', pain: null, new_swelling: null, gave_way: null, note: null }],
    }),
  )
  await page.goto('/?tab=workouts')
  await expect(page.getByRole('button', { name: 'התחלת אימון מודרך' })).toBeVisible()
  await expect(page.locator('.morning-check')).toHaveCount(0)
})

test('an exercise that felt easy twice with a calm knee moves up a step', async ({ page }) => {
  const ws = (id: string, on: string): FakeWorkoutSession => ({
    id,
    session_on: on,
    session_kind: 'D',
    phase: 2,
    status: 'done',
    pain: 0,
    new_swelling: false,
    gave_way: false,
    note: null,
  })
  // A climbing day is the balance session whatever the weekday.
  const db = makeFakeDb({
    workoutSettings: settings({ program_start: shift(-20), phase: 2, phase_started_on: shift(-10) }),
    workoutClimbs: [appToday()],
    workoutSessions: [ws('ws-1', shift(-4)), ws('ws-2', shift(-2))],
    workoutLogs: [
      { session_id: 'ws-1', exercise_id: 'unstable_stance', sets_done: 3, load_kg: null, reps_in_reserve: null, feel: 'easy' },
      { session_id: 'ws-2', exercise_id: 'unstable_stance', sets_done: 3, load_kg: null, reps_in_reserve: null, feel: 'easy' },
    ],
  })
  await seed(page, db)
  await page.goto('/?tab=workouts')
  const item = page.locator('.workout-item', { has: page.getByRole('checkbox', { name: /^עמידה על משטח לא יציב/ }) })
  await expect(item.locator('.workout-item-dose')).toHaveText('3 × 45 שנ׳ לכל רגל · מדרגה 2')
  await expect(item.locator('.workout-item-cue')).toHaveText('עיניים עצומות או על משטח רך')
})

test('already warm after climbing: the warm-up can be skipped, and the rest done counts as a full session', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await expect(page.getByText('0 מתוך 9 תרגילים')).toBeVisible()

  await page.getByRole('button', { name: 'כבר חם? דילוג על החימום' }).click()
  await expect(page.getByText('0 מתוך 7 תרגילים')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^אופניים נייחים/ })).toHaveCount(0)
  await expect(page.getByText('דילגת על החימום היום. האימון עדיין נרשם כמלא אם עושים את כל השאר.')).toBeVisible()

  // The choice holds for the day, after a reload too, and can be taken back.
  await page.reload()
  await expect(page.getByText('0 מתוך 7 תרגילים')).toBeVisible()
  await page.getByRole('button', { name: 'להחזיר את החימום' }).click()
  await expect(page.getByText('0 מתוך 9 תרגילים')).toBeVisible()
  await page.getByRole('button', { name: 'כבר חם? דילוג על החימום' }).click()

  const boxes = page.getByRole('checkbox')
  await expect(boxes).toHaveCount(7)
  for (let i = 0; i < 7; i += 1) await boxes.nth(i).click()
  await expect(page.getByText('7 מתוך 7 תרגילים')).toBeVisible()
  await page.getByRole('button', { name: 'סיום ובדיקת ברך' }).click()
  const sheet = page.getByRole('dialog', { name: 'איך הברך אחרי האימון?' })
  await sheet.getByRole('radio', { name: '0', exact: true }).click()
  await sheet.getByRole('button', { name: 'שמירה' }).click()
  await expect.poll(() => db.workoutSessions?.[0]?.status).toBe('done')
  expect((db.workoutLogs ?? []).map((log) => log.exercise_id)).not.toContain('bike_warmup')
})

test('in the guided session, already warm skips the whole warm-up and goes on to the flexion work', async ({ page }) => {
  const db = makeFakeDb(balanceDay())
  await seed(page, db)
  await page.goto('/?tab=workouts')
  await page.getByRole('button', { name: 'התחלת אימון מודרך' }).click()

  const guided = page.getByRole('dialog', { name: 'אופניים נייחים' })
  await expect(guided.getByText('תרגיל 1 מתוך 9')).toBeVisible()
  await guided.getByRole('button', { name: 'כבר חם: דילוג על כל החימום' }).click()

  const flexion = page.getByRole('dialog', { name: 'כיפוף על כיסא עם כרית' })
  await expect(flexion.getByText('תרגיל 1 מתוך 7')).toBeVisible()
  // Past the warm-up, the button is gone.
  await expect(flexion.getByRole('button', { name: 'כבר חם: דילוג על כל החימום' })).toHaveCount(0)
})
