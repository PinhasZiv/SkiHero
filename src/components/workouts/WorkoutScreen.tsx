import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatDate, relativeDay } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { addDays } from '../../lib/dates'
import { readParam, stripParam } from '../../lib/urlParams'
import * as workoutApi from '../../lib/workouts/api'
import { EXERCISES, type Prescription } from '../../lib/workouts/program'
import { clock } from '../../lib/workouts/reminders'
import { assessCheckIn, daysToGoal, weekStart, type DayRecord } from '../../lib/workouts/schedule'
import {
  finishStatus,
  hasAtHomeOption,
  logsFor,
  nextWorkout,
  programState,
  workoutFor,
  type ExerciseLog,
  type WorkoutSection,
  type WorkoutSession,
  type WorkoutSettings,
} from '../../lib/workouts/today'
import { useApp } from '../../state/AppState'
import { CheckIcon } from '../Icons'
import { useToast } from '../Toast'
import { CheckInSheet, type CheckInAnswers } from './CheckInSheet'
import { ExerciseSheet } from './ExerciseSheet'
import { GuidedSession } from './GuidedSession'
import { itemsToDo, warmUpSkipKey } from '../../lib/workouts/warmUp'
import { KneeLightCard, MorningCheck } from './MorningCheck'
import { kneeLight, morningBaseline } from '../../lib/workouts/knee'
import { showsMorningCheck } from '../../lib/workouts/schedule'
import { minutesOfDayIn } from '../../lib/dates'
import { guidedKey, minutesSince, restoreState, startState, type Feel, type GuidedState } from '../../lib/workouts/guided'
import { LoggedDay, LogView } from './LogView'
import { Celebration, WeekCard } from './WeekCard'
import { JourneyMap } from './JourneyMap'
import { SkiDayCard, TripSummaryCard } from './SkiWeek'
import { showsTripSummary, tripDay, tripSummary } from '../../lib/workouts/trip'
import { celebratedKey, weekProgress, weekStreak } from '../../lib/workouts/week'
import { levelHistory, type LevelEntry } from '../../lib/workouts/progression'
import { DayView, ProgramOverview } from './ProgramView'
import { TodayReminder } from './TodayReminder'

const SECTIONS: WorkoutSection[] = ['warmUp', 'flexion', 'main']

type View = 'today' | 'date' | 'log' | 'program'
/** The views of the progress tab, in the order of its switch. */
const PROGRESS_VIEWS: View[] = ['log', 'program', 'date']

/** The day the person said they are away from the gym, kept on this device. */
const AWAY_KEY = 'skihero.workouts.awayFromGym'

function readAway(today: string): boolean {
  try {
    return localStorage.getItem(AWAY_KEY) === today
  } catch {
    return false
  }
}

interface Loaded {
  climbs: string[]
  session: WorkoutSession | null
  videos: Record<string, string>
  /** What was logged earlier this week, to move a missed session along. */
  records: DayRecord[]
  /** The exercises logged with today's session, shown once the day is closed. */
  logs: ExerciseLog[]
  /** Today's reminder, moved for today only; null keeps the usual times. */
  remindAt: number | null
  /** The last week's morning knee answers, oldest first. */
  mornings: workoutApi.MorningRow[]
  /** What was logged yesterday, for the morning question. */
  yesterday: DayRecord['status'] | null
  /** Logged days and climbs before this week, for the streak. */
  history: DayRecord[]
  pastClimbs: string[]
  /** Each exercise's sessions this phase, for its ladder. */
  ladder: Map<string, LevelEntry[]>
  /** The ski week's end-of-day checks, once the trip has begun. */
  skiDays: workoutApi.SkiDayRow[]
}

/** A tap on the notification's "another time" opens the app with this. */
const REMINDER_PARAM = 'reminder'
/** ?start=1 opens straight into the guided session (the reminder's link). */
const START_PARAM = 'start'

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Private browsing can refuse storage; the session still runs for this visit.
  }
}

/**
 * Today's session from the ski-prep plan: the list of exercises to tick off,
 * each one a tap away from how it is done, then a knee check that records
 * the session. Everything here is the signed-in person's own.
 */
export function WorkoutScreen({
  settings,
  mode = 'today',
  initialView = 'log',
  onOpenPlan,
}: {
  settings: WorkoutSettings
  /** The today tab shows today's workout; the progress tab, the log, the plan and any date. */
  mode?: 'today' | 'progress'
  initialView?: 'log' | 'program'
  onOpenPlan?: () => void
}) {
  const { t, language } = useI18n()
  const { today, session: auth, profile } = useApp()
  const toast = useToast()
  const userId = auth?.user.id ?? ''

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [view, setView] = useState<View>(mode === 'progress' ? initialView : 'today')
  const [loadError, setLoadError] = useState(false)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<Prescription | null>(null)
  const [checkingIn, setCheckingIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [away, setAway] = useState(() => readAway(today))
  const [warmUpSkipped, setWarmUpSkipped] = useState(() => readStored(warmUpSkipKey(today)) === '1')
  // A logged day is closed: its summary shows in place of the list, until
  // the person opens it again to change something.
  const [reopened, setReopened] = useState(false)
  const [pickReminder] = useState(() => readParam(REMINDER_PARAM) === 'today')
  const [startRequested, setStartRequested] = useState(() => readParam(START_PARAM) === '1')
  // The guided session on screen, if open; its place is also kept on this device.
  const [guided, setGuided] = useState<GuidedState | null>(null)
  const [feels, setFeels] = useState<Record<string, Feel>>({})
  const [celebrating, setCelebrating] = useState(false)
  const [skiCheck, setSkiCheck] = useState(false)
  const endCelebration = useCallback(() => setCelebrating(false), [])

  useEffect(() => {
    stripParam(REMINDER_PARAM)
    stripParam(START_PARAM)
  }, [])

  useEffect(() => {
    // The notification's "another time" lands on today's view.
    if (pickReminder && mode === 'today') setView('today')
  }, [pickReminder, mode])

  useEffect(() => {
    setAway(readAway(today))
    setWarmUpSkipped(readStored(warmUpSkipKey(today)) === '1')
  }, [today])

  function toggleAway() {
    const next = !away
    setAway(next)
    try {
      if (next) localStorage.setItem(AWAY_KEY, today)
      else localStorage.removeItem(AWAY_KEY)
    } catch {
      // Private browsing can refuse storage; the switch still works for this visit.
    }
  }

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const [climbs, logged, videos, records, remindAt, mornings, lastDay, history, pastClimbs, phaseDays, phaseMornings, skiDays] = await Promise.all([
        workoutApi.fetchClimbs(weekStart(today), addDays(today, 14)),
        workoutApi.fetchSession(today),
        workoutApi.fetchVideoLinks(),
        workoutApi.fetchDayRecords(weekStart(today), today),
        // Today's moved reminder is a nicety: failing to read it never blocks the workout.
        workoutApi.fetchReminderOverride(today).catch(() => null),
        // The morning question is a nicety too: it never blocks the workout.
        workoutApi.fetchMornings(addDays(today, -8), today).catch(() => []),
        workoutApi.fetchDayRecords(addDays(today, -1), today).catch(() => []),
        // The streak is a nicety as well.
        workoutApi.fetchDayRecords(settings.program_start, weekStart(today)).catch(() => []),
        workoutApi.fetchClimbs(settings.program_start, addDays(weekStart(today), -1)).catch(() => []),
        // The ladder only adjusts the doses: without it the plan stays as written.
        workoutApi.fetchLog(settings.phase_started_on, addDays(today, -1)).catch(() => []),
        workoutApi.fetchMornings(settings.phase_started_on, today).catch(() => []),
        today >= settings.goal_date && settings.return_date
          ? workoutApi.fetchSkiDays(settings.goal_date, settings.return_date).catch(() => [])
          : Promise.resolve([] as workoutApi.SkiDayRow[]),
      ])
      setLoaded({
        climbs,
        session: logged?.session ?? null,
        videos,
        records,
        logs: logged?.logs ?? [],
        remindAt,
        mornings,
        yesterday: lastDay.find((record) => record.date === addDays(today, -1))?.status ?? null,
        history,
        pastClimbs,
        ladder: levelHistory(phaseDays, phaseMornings, settings.phase_started_on, today),
        skiDays,
      })
      setReopened(false)
      setTicked(new Set((logged?.logs ?? []).filter((log) => log.sets_done > 0).map((log) => log.exercise_id)))
    } catch {
      setLoadError(true)
    }
  }, [today, settings.program_start, settings.phase_started_on, settings.goal_date, settings.return_date])

  useEffect(() => {
    void load()
  }, [load])

  const day = useMemo(
    () =>
      workoutFor(
        settings,
        loaded?.climbs ?? [],
        today,
        loaded?.session?.session_kind ?? null,
        { today, records: loaded?.records ?? [] },
        loaded?.ladder ?? new Map(),
      ),
    [settings, loaded, today],
  )
  const next = useMemo(
    () => (day.kind ? null : nextWorkout(settings, loaded?.climbs ?? [], today, loaded?.records ?? [])),
    [day.kind, settings, loaded, today],
  )
  const state = programState(settings, today)

  // The reminder's link (?start=1) opens the guided session once the day is loaded.
  useEffect(() => {
    if (!startRequested || !loaded) return
    setStartRequested(false)
    if (!loaded.session && day.kind && day.items.length > 0) openGuided()
    // openGuided reads the same day and ticks; running once per request is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRequested, loaded, day])

  if (loadError) {
    return (
      <div className="screen fade-in">
        <Header settings={settings} today={today} />
        <section className="card">
          <p className="error-text">{t.common.somethingWrong}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            {t.common.tryAgain}
          </button>
        </section>
      </div>
    )
  }

  if (!loaded) {
    return (
      <div className="screen fade-in">
        <Header settings={settings} today={today} />
        <p className="muted">{t.common.loading}</p>
      </div>
    )
  }

  const logged = loaded.session
  const stop =
    logged !== null &&
    logged.status !== 'skipped' &&
    assessCheckIn({ pain: logged.pain ?? 0, newSwelling: logged.new_swelling === true, gaveWay: logged.gave_way === true }) === 'stop'
  // What is left to do today: the warm-up leaves the list when it is skipped.
  const toDo = itemsToDo(day.items, warmUpSkipped)
  const total = toDo.length
  // A logged day reads as finished: its summary, not the list to tick.
  const closed = logged !== null && !reopened
  const closedNext = closed ? nextWorkout(settings, loaded.climbs, today, loaded.records) : null
  const trip = tripDay(settings, today)
  const tripDone = !trip && showsTripSummary(settings, today) ? tripSummary(settings, loaded.skiDays) : null
  const weekRecords: DayRecord[] = loaded.session ? [...loaded.records, { date: today, status: loaded.session.status }] : loaded.records
  const week = weekProgress(settings, loaded.climbs, weekRecords, today)
  const streak = weekStreak(settings, [...loaded.pastClimbs, ...loaded.climbs], [...loaded.history, ...weekRecords], today)
  const doneCount = toDo.filter((item) => ticked.has(item.prescription.exercise)).length
  const todayMorning = loaded.mornings.find((m) => m.check_on === today) ?? null
  const baseline = morningBaseline(
    loaded.mornings
      .filter((m) => m.check_on < today)
      .slice(-7)
      .map((m) => m.pain),
  )
  const asksMorning = showsMorningCheck({
    active: state === 'active',
    yesterday: loaded.yesterday,
    answered: todayMorning !== null,
    localMinutes: minutesOfDayIn(profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone),
  })
  // This morning's answer shows its light until the day's session is logged.
  const morningLight =
    todayMorning && !logged ? kneeLight(null, { pain: todayMorning.pain, moreSwelling: todayMorning.more_swelling }, baseline) : null
  // After the knee check: green or yellow says what next; red has its own card above.
  const sessionLight =
    logged && logged.status !== 'skipped' && logged.pain !== null
      ? kneeLight(
          { pain: logged.pain, newSwelling: logged.new_swelling === true, gaveWay: logged.gave_way === true },
          todayMorning ? { pain: todayMorning.pain, moreSwelling: todayMorning.more_swelling } : null,
          baseline,
        )
      : null

  function toggle(exerciseId: string) {
    setTicked((current) => {
      const nextSet = new Set(current)
      if (nextSet.has(exerciseId)) nextSet.delete(exerciseId)
      else nextSet.add(exerciseId)
      return nextSet
    })
  }

  async function toggleClimb() {
    const climbing = !day.climbing
    setBusy(true)
    try {
      await workoutApi.setClimb(userId, today, climbing)
      setLoaded((current) =>
        current
          ? { ...current, climbs: climbing ? [...current.climbs, today] : current.climbs.filter((date) => date !== today) }
          : current,
      )
    } catch (cause) {
      toast.showError(cause)
    } finally {
      setBusy(false)
    }
  }

  async function record(status: WorkoutSession['status'], answers: CheckInAnswers | null) {
    if (!day.kind) return
    const logs = status === 'skipped' ? [] : logsFor(toDo, ticked, feels)
    const saved = await workoutApi.saveSession(
      userId,
      {
        session_on: today,
        session_kind: day.kind,
        phase: settings.phase,
        status,
        pain: answers?.pain ?? null,
        new_swelling: answers?.newSwelling ?? null,
        gave_way: answers?.gaveWay ?? null,
        note: answers?.note ? answers.note : null,
        effort: answers?.effort ?? null,
        duration_min: status === 'skipped' ? null : minutesSince(Number(readStored(`${guidedKey(today)}.start`) ?? NaN), Date.now()),
      },
      logs,
    )
    setLoaded((current) => (current ? { ...current, session: saved, logs } : current))
    setReopened(false)
    writeStored(guidedKey(today), null)
    writeStored(`${guidedKey(today)}.start`, null)
  }

  function openGuided() {
    const saved = restoreState(readStored(guidedKey(today)), toDo)
    const state = saved && saved.stage !== 'finished' ? saved : startState(toDo, ticked)
    if (readStored(`${guidedKey(today)}.start`) === null) writeStored(`${guidedKey(today)}.start`, String(Date.now()))
    setGuided(state)
  }

  function changeGuided(next: GuidedState) {
    setGuided(next)
    writeStored(guidedKey(today), JSON.stringify(next))
    if (next.done.length > 0) {
      setTicked((current) => {
        const merged = new Set(current)
        next.done.forEach((id) => merged.add(id))
        return merged
      })
    }
  }

  // Already warm (straight after climbing, say): the warm-up leaves today's
  // list, and an open guided session moves on to what is left.
  function setWarmUp(skipped: boolean) {
    setWarmUpSkipped(skipped)
    writeStored(warmUpSkipKey(today), skipped ? '1' : null)
    writeStored(guidedKey(today), null)
    if (guided) setGuided(startState(itemsToDo(day.items, skipped), ticked))
  }

  function finishGuided() {
    setGuided(null)
    writeStored(guidedKey(today), null)
    startFinish()
  }

  function startFinish() {
    if (!finishStatus(doneCount, total)) {
      toast.show(t.workouts.tickFirst, { tone: 'error' })
      return
    }
    setCheckingIn(true)
  }

  async function finish(answers: CheckInAnswers) {
    const status = finishStatus(doneCount, total)
    if (!status) return
    await record(status, answers)
    setCheckingIn(false)
    toast.show(t.workouts.saved)
    // A small celebration, once a day: a reload or a second save does not repeat it.
    if (readStored(celebratedKey(today)) === null) {
      writeStored(celebratedKey(today), '1')
      setCelebrating(true)
    }
  }

  async function skip() {
    setBusy(true)
    try {
      await record('skipped', null)
      setTicked(new Set())
      toast.show(t.workouts.skippedToast)
    } catch (cause) {
      toast.showError(cause)
    } finally {
      setBusy(false)
    }
  }

  async function saveSkiCheck(answers: CheckInAnswers) {
    const row = await workoutApi.saveSkiDay(userId, {
      ski_on: today,
      pain: answers.pain,
      new_swelling: answers.newSwelling,
      gave_way: answers.gaveWay,
      note: answers.note ? answers.note : null,
    })
    setLoaded((current) => (current ? { ...current, skiDays: [...current.skiDays.filter((d) => d.ski_on !== today), row] } : current))
    setSkiCheck(false)
    toast.show(t.workouts.trip.saved)
  }

  async function saveMorning(pain: number, moreSwelling: boolean) {
    const row = await workoutApi.saveMorning(userId, today, pain, moreSwelling)
    setLoaded((current) =>
      current ? { ...current, mornings: [...current.mornings.filter((m) => m.check_on !== today), row] } : current,
    )
    toast.show(t.workouts.morning.saved)
  }

  async function moveReminder(remindAt: number) {
    await workoutApi.setReminderOverride(userId, today, remindAt)
    setLoaded((current) => (current ? { ...current, remindAt } : current))
    toast.show(t.workouts.reminder.saved(clock(remindAt)))
  }

  async function resetReminder() {
    await workoutApi.clearReminderOverride(today)
    setLoaded((current) => (current ? { ...current, remindAt: null } : current))
    toast.show(t.workouts.reminder.resetDone)
  }

  async function saveVideo(exerciseId: string, url: string) {
    await workoutApi.setVideoLink(userId, exerciseId, url)
    setLoaded((current) => (current ? { ...current, videos: { ...current.videos, [exerciseId]: url } } : current))
    toast.show(t.workouts.exercise.linkSaved)
  }

  async function removeVideo(exerciseId: string) {
    await workoutApi.removeVideoLink(exerciseId)
    setLoaded((current) => {
      if (!current) return current
      const videos = { ...current.videos }
      delete videos[exerciseId]
      return { ...current, videos }
    })
  }

  const viewPicker = (
    <div className="segmented workout-views" role="group" aria-label={t.workouts.viewsLabel}>
      {PROGRESS_VIEWS.map((option) => (
        <button
          key={option}
          type="button"
          className={option === view ? 'segment segment-active' : 'segment'}
          aria-pressed={option === view}
          onClick={() => setView(option)}
        >
          {t.workouts.views[option]}
        </button>
      ))}
    </div>
  )

  if (view !== 'today') {
    const video = { videos: loaded.videos, onSaveVideo: saveVideo, onRemoveVideo: removeVideo }
    return (
      <div className="screen fade-in workout-screen">
        <Header settings={settings} today={today} title={t.nav.progress} />
        {viewPicker}
        {view === 'date' ? (
          <DayView settings={settings} today={today} {...video} />
        ) : view === 'log' ? (
          <LogView settings={settings} today={today} />
        ) : (
          <ProgramOverview settings={settings} today={today} {...video} />
        )}
      </div>
    )
  }

  return (
    <div className="screen fade-in workout-screen">
      <Header settings={settings} today={today} />

      {state === 'active' && <JourneyMap settings={settings} today={today} onOpen={() => (onOpenPlan ? onOpenPlan() : setView('program'))} />}

      {asksMorning && <MorningCheck onSave={saveMorning} />}
      {morningLight && <KneeLightCard light={morningLight} />}
      {state === 'active' && <WeekCard week={week} streak={streak} />}

      {stop && (
        <section className="card card-warning" role="alert">
          <h3>{t.workouts.stopTitle}</h3>
          <p className="muted">{t.workouts.stopBody}</p>
        </section>
      )}

      {state === 'before' && (
        <section className="card">
          <h3>{t.workouts.before(formatDate(settings.program_start, language))}</h3>
        </section>
      )}

      {state === 'after' && trip && (
        <SkiDayCard
          day={trip.day}
          days={trip.days}
          check={loaded.skiDays.find((d) => d.ski_on === today) ?? null}
          onCheck={() => setSkiCheck(true)}
        />
      )}
      {state === 'after' && !trip && tripDone && <TripSummaryCard summary={tripDone} />}
      {state === 'after' && !trip && !tripDone && (
        <section className="card">
          <h3>{t.workouts.after}</h3>
        </section>
      )}

      {state === 'active' && (
        <button
          type="button"
          className={day.climbing ? 'toggle-row toggle-row-on' : 'toggle-row'}
          aria-pressed={day.climbing}
          disabled={busy}
          onClick={() => void toggleClimb()}
        >
          <span className="toggle-row-box" aria-hidden="true" />
          <span>{t.workouts.climbedToday}</span>
        </button>
      )}
      {state === 'active' && day.climbing && (
        <p className="muted small workout-climb-note">
          {logged && logged.session_kind !== 'D' ? t.workouts.climbAfterLogged : t.workouts.climbingNote}
        </p>
      )}

      {/* The two questions about today sit together, before the day's reminders. */}
      {!closed && day.kind && hasAtHomeOption(day.items) && (
        <>
          <button
            type="button"
            className={away ? 'toggle-row toggle-row-on' : 'toggle-row'}
            aria-pressed={away}
            onClick={toggleAway}
          >
            <span className="toggle-row-box" aria-hidden="true" />
            <span>{t.workouts.awayFromGym}</span>
          </button>
          {away && <p className="muted small workout-climb-note">{t.workouts.awayFromGymNote}</p>}
        </>
      )}

      {closed && logged && (
        <section className="card day-closed" aria-live="polite">
          <h2 className="workout-title">{t.workouts.kindName[logged.session_kind]}</h2>
          <p className="status status-ok">{t.workouts.status[logged.status]}</p>
          <LoggedDay session={logged} logs={loaded.logs} />
          {sessionLight && sessionLight.light !== 'red' && <KneeLightCard light={sessionLight} />}
          {closedNext?.kind && (
            <p>{t.workouts.nextWorkout(t.workouts.kindName[closedNext.kind], relativeDay(closedNext.date, today, language))}</p>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setReopened(true)}>
            {t.workouts.closed.reopen}
          </button>
        </section>
      )}

      {!closed && state === 'active' && day.kind && !logged && (
        <TodayReminder
          settings={settings}
          remindAt={loaded.remindAt}
          timezone={profile?.timezone ?? 'UTC'}
          startOpen={pickReminder}
          onMove={moveReminder}
          onReset={resetReminder}
        />
      )}

      {state === 'active' && !day.kind && (
        <section className="card">
          <h3>{t.workouts.restDay}</h3>
          <p className="muted">{t.workouts.restDayBody}</p>
          {next?.kind && (
            <p>{t.workouts.nextWorkout(t.workouts.kindName[next.kind], relativeDay(next.date, today, language))}</p>
          )}
        </section>
      )}

      {!closed && day.kind && (
        <>
          <h2 className="workout-title">{t.workouts.kindName[day.kind]}</h2>
          {logged && <p className="status status-ok">{t.workouts.status[logged.status]}</p>}
          <p className="muted small">{t.workouts.progress(doneCount, total)}</p>
          {doneCount < total && (
            <button type="button" className="btn btn-primary guided-start" onClick={openGuided}>
              {readStored(guidedKey(today)) ? t.workouts.guided.resume : t.workouts.guided.start}
            </button>
          )}

          {SECTIONS.map((section) => {
            const items = day.items.filter((item) => item.section === section)
            if (items.length === 0) return null
            return (
              <section key={section} className="workout-section">
                <h3 className="workout-section-title">{t.workouts.sections[section]}</h3>
                {section === 'warmUp' && (
                  <div className="workout-warm-up-skip">
                    {warmUpSkipped && <p className="muted small">{t.workouts.warmUpSkipped}</p>}
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => setWarmUp(!warmUpSkipped)}>
                      {warmUpSkipped ? t.workouts.warmUpBack : t.workouts.skipWarmUp}
                    </button>
                  </div>
                )}
                {section === 'main' && day.note && <p className="muted small">{day.note[language]}</p>}
                {section === 'main' && day.lightWeek && <p className="muted small workout-light-week">{t.workouts.lightWeek}</p>}
                {!(section === 'warmUp' && warmUpSkipped) && (
                <ul className="workout-list">
                  {items.map(({ prescription }) => {
                    const exercise = EXERCISES[prescription.exercise]
                    const atHome = away ? exercise.atHome : undefined
                    const name = (atHome ?? exercise).name[language]
                    const dose = prescription.dose[language]
                    const done = ticked.has(prescription.exercise)
                    return (
                      <li key={prescription.exercise} className={done ? 'workout-item workout-item-done' : 'workout-item'}>
                        <button
                          type="button"
                          className="workout-tick"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={t.workouts.tickAria(name, dose)}
                          onClick={() => toggle(prescription.exercise)}
                        >
                          <span className="workout-tick-circle" aria-hidden="true">
                            {done && <CheckIcon size={16} />}
                          </span>
                          <span className="workout-item-text">
                            <span className="workout-item-name">{name}</span>
                            {atHome && <span className="workout-item-tag">{t.workouts.atHomeTag}</span>}
                            <span className="workout-item-dose">
                              {dose}
                              {prescription.level && ` · ${t.workouts.levelTag(prescription.level)}`}
                            </span>
                            {prescription.cue && <span className="workout-item-cue">{prescription.cue[language]}</span>}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="workout-info"
                          aria-label={t.workouts.detailsAria(name)}
                          onClick={() => setOpen(prescription)}
                        >
                          {t.workouts.details}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                )}
              </section>
            )
          })}

          <div className="workout-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={startFinish}>
              {t.workouts.finish}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void skip()}>
              {t.workouts.skip}
            </button>
            {logged && (
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setReopened(false)}>
                {t.workouts.closed.keep}
              </button>
            )}
          </div>
        </>
      )}

      {open && (
        <ExerciseSheet
          prescription={open}
          videoUrl={loaded.videos[open.exercise] ?? null}
          awayFromGym={away}
          onSaveVideo={(url) => saveVideo(open.exercise, url)}
          onRemoveVideo={() => removeVideo(open.exercise)}
          onClose={() => setOpen(null)}
          today={!closed}
        />
      )}

      {guided && (
        <GuidedSession
          items={toDo}
          state={guided}
          awayFromGym={away}
          onChange={changeGuided}
          onFeel={(id, feel) => setFeels((current) => ({ ...current, [id]: feel }))}
          onFinish={finishGuided}
          onSkipWarmUp={() => setWarmUp(true)}
          onClose={() => setGuided(null)}
        />
      )}

      {checkingIn && <CheckInSheet onSave={finish} onCancel={() => setCheckingIn(false)} />}
      {celebrating && <Celebration week={week} onDone={endCelebration} />}
      {skiCheck && (
        <CheckInSheet title={t.workouts.trip.checkTitle} askEffort={false} onSave={saveSkiCheck} onCancel={() => setSkiCheck(false)} />
      )}
    </div>
  )
}

function Header({ settings, today, title }: { settings: WorkoutSettings; today: string; title?: string }) {
  const { t } = useI18n()
  const left = daysToGoal(today, settings.goal_date)
  return (
    <header className="screen-header">
      <h1>{title ?? t.workouts.title}</h1>
      <p className="screen-subtitle">
        {t.workouts.phase(settings.phase)}
        {left > 0 && ` · ${t.workouts.daysToGoal(left)}`}
      </p>
    </header>
  )
}
