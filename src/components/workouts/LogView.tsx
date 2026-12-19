import { useEffect, useState } from 'react'
import { formatDate } from '../../lib/format'
import { addDays } from '../../lib/dates'
import { useI18n } from '../../lib/i18n'
import * as workoutApi from '../../lib/workouts/api'
import {
  minDaysInPhase,
  READY_SESSIONS,
  kneeTrend,
  phaseReadiness,
  physioSummary,
  type TrendPoint,
} from '../../lib/workouts/insights'
import { doneExercises, kneeSummary, logTotals, type LogDay } from '../../lib/workouts/log'
import { useToast } from '../Toast'
import { HopTests } from './HopTests'
import type { HopRow } from '../../lib/workouts/hops'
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
              {item.load !== null && <span className="muted"> · {t.workouts.log.load(item.load)}</span>}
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
  const [mornings, setMornings] = useState<workoutApi.MorningRow[]>([])
  const [hops, setHops] = useState<HopRow[]>([])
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
    // The morning answers only add to the hint and the summary: never block the log on them.
    workoutApi
      .fetchMornings(from, today)
      .then((rows) => {
        if (live) setMornings(rows)
      })
      .catch(() => {})
    // Hop tests come only once jumps are cleared, and never block the log either.
    if (settings.jumps_cleared) {
      workoutApi
        .fetchHops(settings.program_start)
        .then((rows) => {
          if (live) setHops(rows)
        })
        .catch(() => {})
    }
    return () => {
      live = false
    }
  }, [today, settings.program_start, settings.jumps_cleared, attempt])

  async function saveHop(row: HopRow) {
    const saved = await workoutApi.saveHop(settings.user_id, row)
    setHops((current) => [...current.filter((h) => !(h.tested_on === saved.tested_on && h.test === saved.test)), row])
  }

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
  const trend = kneeTrend(days, days[days.length - 1].session.session_on, today)
  const readiness = phaseReadiness(days, settings, today, mornings)
  return (
    <div className="workout-log">
      <p className="muted small">
        {t.workouts.log.range} · {t.workouts.log.totals(totals.done, totals.partial, totals.skipped)}
      </p>

      <KneeTrendChart points={trend} />

      {readiness && (
        <section className={readiness.kind === 'ready' ? 'card workout-ready workout-ready-yes' : 'card workout-ready'}>
          <h3>{readiness.kind === 'ready' ? t.workouts.log.readyTitle : t.workouts.log.notYetTitle}</h3>
          <p className="small">
            {readiness.kind === 'ready'
              ? t.workouts.log.readyBody(readiness.sessions)
              : t.workouts.log.notYetBody(readiness.sessions, READY_SESSIONS, readiness.daysInPhase, minDaysInPhase(settings.phase))}
          </p>
        </section>
      )}

      {settings.jumps_cleared && <HopTests rows={hops} phase={settings.phase} today={today} onSave={saveHop} />}

      <ShareSummary days={days} settings={settings} today={today} mornings={mornings} hops={hops} />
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

/** Chart geometry, in SVG units. */
const CHART = { width: 320, height: 120, top: 8, bottom: 20, left: 22, right: 4 }

/**
 * Pain after each workout as bars, warning days in orange, with a dashed line
 * at 3 - the plan's limit - so a creeping trend shows before it is a problem.
 */
export function KneeTrendChart({ points }: { points: readonly TrendPoint[] }) {
  const { t, language } = useI18n()
  if (points.length < 2) return <p className="muted small workout-trend-empty">{t.workouts.log.trendEmpty}</p>

  const plotWidth = CHART.width - CHART.left - CHART.right
  const plotHeight = CHART.height - CHART.top - CHART.bottom
  const step = plotWidth / points.length
  const barWidth = Math.max(2, Math.min(18, step * 0.7))
  const y = (pain: number) => CHART.top + plotHeight - (pain / 10) * plotHeight
  const warnings = points.filter((point) => point.warning).length
  // In Hebrew the newest day sits on the left, the way the eye reads.
  const x = (index: number) =>
    CHART.left + (language === 'he' ? points.length - 1 - index : index) * step + (step - barWidth) / 2

  return (
    <section className="card workout-trend">
      <h3>{t.workouts.log.trendTitle}</h3>
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label={t.workouts.log.trendAria(points.length, warnings)}
        className="workout-trend-chart"
      >
        {[0, 5, 10].map((tick) => (
          <g key={tick}>
            <line className="trend-grid" x1={CHART.left} x2={CHART.width - CHART.right} y1={y(tick)} y2={y(tick)} />
            <text className="trend-tick" x={CHART.left - 4} y={y(tick) + 3} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        <line className="trend-limit" x1={CHART.left} x2={CHART.width - CHART.right} y1={y(3)} y2={y(3)} />
        {points.map((point, index) => (
          <rect
            key={point.date}
            data-testid="trend-bar"
            data-warning={point.warning ? 'true' : 'false'}
            className={point.warning ? 'trend-bar trend-bar-warn' : 'trend-bar'}
            x={x(index)}
            y={y(Math.max(point.pain, 0.2))}
            width={barWidth}
            height={CHART.top + plotHeight - y(Math.max(point.pain, 0.2))}
            rx={1.5}
          >
            <title>{`${formatDate(point.date, language)}: ${t.workouts.log.pain(point.pain)}`}</title>
          </rect>
        ))}
      </svg>
      <p className="muted small">{t.workouts.log.trendLegend}</p>
    </section>
  )
}

/** Shares, or copies, a plain-text summary of the last four weeks for the physio. */
function ShareSummary({
  days,
  settings,
  today,
  mornings,
  hops,
}: {
  days: readonly LogDay[]
  settings: WorkoutSettings
  today: string
  mornings: readonly workoutApi.MorningRow[]
  hops: readonly HopRow[]
}) {
  const { t, language } = useI18n()
  const toast = useToast()

  async function share() {
    const summary = physioSummary(days, settings, today, mornings, hops)
    const text = t.workouts.log.summaryText(summary, (iso) => formatDate(iso, language))
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: t.workouts.log.summaryTitle, text })
        return
      }
      await navigator.clipboard.writeText(text)
      toast.show(t.workouts.log.copied)
    } catch (cause) {
      // Closing the share sheet is not a failure.
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      toast.show(t.workouts.log.shareFailed, { tone: 'error' })
    }
  }

  return (
    <button type="button" className="btn btn-ghost workout-share" onClick={() => void share()}>
      {t.workouts.log.share}
    </button>
  )
}
