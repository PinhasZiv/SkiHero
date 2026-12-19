import { useEffect } from 'react'
import { useI18n } from '../../lib/i18n'
import type { WeekProgress } from '../../lib/workouts/week'

const RADIUS = 20
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** This week: a ring of sessions done out of planned, a dot a day, and the streak. */
export function WeekCard({ week, streak }: { week: WeekProgress; streak: number }) {
  const { t } = useI18n()
  const share = week.planned > 0 ? Math.min(1, week.done / week.planned) : 0
  return (
    <section className="card week-card" aria-labelledby="week-card-title">
      <svg className="week-ring" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
        <circle className="week-ring-track" cx="24" cy="24" r={RADIUS} />
        <circle
          className="week-ring-fill"
          cx="24"
          cy="24"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - share)}
        />
      </svg>
      <div className="week-card-text">
        <h3 id="week-card-title">{t.workouts.week.title}</h3>
        <p className="small" data-testid="week-count">
          {t.workouts.week.count(week.done, week.planned)}
        </p>
        <ol className="week-dots" aria-label={t.workouts.week.daysLabel}>
          {week.days.map((day) => (
            <li key={day.date} className={`week-dot week-dot-${day.mark}`} title={t.workouts.week.marks[day.mark]}>
              <span className="visually-hidden">{t.workouts.week.marks[day.mark]}</span>
            </li>
          ))}
        </ol>
        {streak > 0 && <p className="muted small week-streak">{t.workouts.week.streak(streak)}</p>}
      </div>
    </section>
  )
}

const FLAKES = Array.from({ length: 14 }, (_, i) => i)

/** A short fall of snowflakes and a word after a session, once. Gone after a few seconds. */
export function Celebration({ week, onDone }: { week: WeekProgress; onDone: () => void }) {
  const { t } = useI18n()
  useEffect(() => {
    const timer = window.setTimeout(onDone, 3000)
    return () => window.clearTimeout(timer)
  }, [onDone])
  return (
    <div className="celebration" role="status" aria-live="polite">
      <div className="celebration-snow" aria-hidden="true">
        {FLAKES.map((i) => (
          <span key={i} className="celebration-flake" style={{ insetInlineStart: `${(i * 7 + 3) % 100}%`, animationDelay: `${(i % 5) * 0.12}s` }}>
            ❄
          </span>
        ))}
      </div>
      <p className="celebration-text">{t.workouts.week.celebrate(week.done, week.planned)}</p>
    </div>
  )
}

