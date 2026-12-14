import { useEffect, useState } from 'react'
import { formatDate } from '../../lib/format'
import { addDays } from '../../lib/dates'
import { useI18n } from '../../lib/i18n'
import * as workoutApi from '../../lib/workouts/api'
import { doneExercises, kneeSummary, logTotals, type LogDay } from '../../lib/workouts/log'
import type { ExerciseLog, WorkoutSession, WorkoutSettings } from '../../lib/workouts/today'

/** How far back the log reaches. */
const LOG_DAYS = 60

/**
 * What one logged day holds: how the knee felt, and the exercises done.
 * Used under today's closed session, on a past date, and in the log.
 */
export function LoggedDay({ session, logs }: { session: WorkoutSession; logs: readonly ExerciseLog[] }) {
  const { t, language } = useI18n()
  const knee = kneeSummary(session)
  const done = doneExercises(logs, language)

  if (session.status === 'skipped') return <p className="muted small">{t.workouts.log.skippedDay}</p>

  return (
    <div className="logged-day">
      <h4 className="logged-day-title">{t.workouts.log.knee}</h4>
      {knee && (
        <p className={knee.warning ? 'status status-warn' : 'logged-day-knee'}>
          {knee.warning && <strong>{t.workouts.log.warning}: </strong>}
          {t.workouts.log.kneeLine(knee.pain, knee.newSwelling, knee.gaveWay)}
        </p>
      )}
      {knee?.note && <p className="muted small">{t.workouts.log.note(knee.note)}</p>}

      <h4 className="logged-day-title">{t.workouts.log.exercises(done.length)}</h4>
      {done.length === 0 ? (
        <p className="muted small">{t.workouts.log.noExercises}</p>
      ) : (
        <ul className="logged-day-list">
          {done.map((item, index) => (
            <li key={index}>
              {item.name}
              {item.sets > 1 && <span className="muted"> · {t.workouts.log.sets(item.sets)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The training log: each logged day of the last two months, newest first,
 * with the knee check on its own line so the trend shows at a glance, and
 * the exercises done a tap away.
 */
export function LogView({ settings, today }: { settings: WorkoutSettings; today: string }) {
  const { t, language } = useI18n()
  const [days, setDays] = useState<LogDay[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setFailed(false)
    const back = addDays(today, -LOG_DAYS)
    const from = back > settings.program_start ? back : settings.program_start
    workoutApi
      .fetchLog(from, today)
      .then((rows) => {
        if (live) setDays(rows)
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [today, settings.program_start, attempt])

  if (failed) {
    return (
      <section className="card" role="alert">
        <p className="error-text">{t.workouts.log.loadFailed}</p>
        <button type="button" className="btn btn-ghost" onClick={() => setAttempt((n) => n + 1)}>
          {t.common.tryAgain}
        </button>
      </section>
    )
  }
  if (!days) return <p className="muted">{t.common.loading}</p>
  if (days.length === 0) return <p className="muted workout-log-empty">{t.workouts.log.empty}</p>

  const totals = logTotals(days)
  return (
    <div className="workout-log">
      <p className="muted small">
        {t.workouts.log.range} · {t.workouts.log.totals(totals.done, totals.partial, totals.skipped)}
      </p>
      <ul className="workout-log-list">
        {days.map((day) => {
          const knee = kneeSummary(day.session)
          return (
            <li key={day.session.id}>
              <details className="card workout-log-day">
                <summary>
                  <span className="workout-log-date">{formatDate(day.session.session_on, language)}</span>
                  <span className="workout-log-kind">{t.workouts.kindName[day.session.session_kind]}</span>
                  <span className={day.session.status === 'skipped' ? 'workout-log-status muted' : 'workout-log-status'}>
                    {t.workouts.dayView.logged[day.session.status]}
                  </span>
                  {knee && (
                    <span className={knee.warning ? 'workout-log-pain workout-log-warn' : 'workout-log-pain'}>
                      {t.workouts.log.pain(knee.pain)}
                      {knee.warning && ` · ${t.workouts.log.warning}`}
                    </span>
                  )}
                </summary>
                <LoggedDay session={day.session} logs={day.logs} />
              </details>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
