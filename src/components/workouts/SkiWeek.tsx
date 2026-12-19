import { useI18n } from '../../lib/i18n'
import type { SkiDayRow } from '../../lib/workouts/api'
import { skiLight, type TripSummary } from '../../lib/workouts/trip'

/**
 * A ski day: the 8-minute warm-up before the first run and the brace, then
 * the end-of-day knee check, whose light says whether tomorrow is a normal
 * day or a light one.
 */
export function SkiDayCard({
  day,
  days,
  check,
  onCheck,
}: {
  day: number
  days: number
  check: SkiDayRow | null
  onCheck: () => void
}) {
  const { t } = useI18n()
  const light = check ? skiLight(check) : null
  return (
    <>
      <section className="card ski-day" aria-labelledby="ski-day-title">
        <h2 id="ski-day-title" className="workout-title">
          {t.workouts.trip.title(day, days)}
        </h2>
        <h3 className="workout-section-title">{t.workouts.trip.warmUpTitle}</h3>
        <ul className="ski-warmup">
          {t.workouts.trip.warmUp.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="status status-warn small">{t.workouts.trip.brace}</p>
        {!check && (
          <button type="button" className="btn btn-primary" onClick={onCheck}>
            {t.workouts.trip.check}
          </button>
        )}
      </section>
      {light && (
        <section className={`card knee-light knee-light-${light}`} role="status" aria-live="polite">
          <span className="knee-light-dot" aria-hidden="true" />
          <div>
            <h3>{t.workouts.trip.lights[light].title}</h3>
            <p className="muted small">{t.workouts.trip.lights[light].advice}</p>
          </div>
        </section>
      )}
    </>
  )
}

/** Back from the trip: how the knee did, and what comes next. */
export function TripSummaryCard({ summary }: { summary: TripSummary }) {
  const { t } = useI18n()
  return (
    <section className="card trip-summary" aria-labelledby="trip-summary-title">
      <h2 id="trip-summary-title" className="workout-title">
        {t.workouts.trip.summaryTitle}
      </h2>
      <p>{t.workouts.trip.summaryChecks(summary.checks, summary.days)}</p>
      {summary.avgPain !== null && <p>{t.workouts.trip.summaryPain(summary.avgPain, summary.maxPain ?? summary.avgPain)}</p>}
      <p>{t.workouts.trip.summaryAlerts(summary.alertDays)}</p>
      <p className="muted small">{t.workouts.trip.next}</p>
    </section>
  )
}
