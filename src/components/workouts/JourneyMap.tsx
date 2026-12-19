import { useI18n } from '../../lib/i18n'
import { journeyPoint, STATIONS } from '../../lib/workouts/journey'
import { daysToGoal } from '../../lib/workouts/schedule'
import type { WorkoutSettings } from '../../lib/workouts/today'

const PATH = STATIONS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')

/**
 * The journey to the summit: the days to the flight, and the program as a
 * path from the base to the peak with a dot where the person is. A tap opens
 * the whole plan.
 */
export function JourneyMap({ settings, today, onOpen }: { settings: WorkoutSettings; today: string; onOpen: () => void }) {
  const { t } = useI18n()
  const left = daysToGoal(today, settings.goal_date)
  const point = journeyPoint(settings, today)
  return (
    <button type="button" className="card journey" onClick={onOpen} aria-label={t.workouts.journey.aria(point.phase, left)}>
      <span className="journey-count" aria-hidden="true">
        <span className="journey-days">{left}</span>
        <span className="journey-days-label">{t.workouts.journey.daysLabel(left)}</span>
      </span>
      <svg className="journey-map" viewBox="0 0 300 140" aria-hidden="true" focusable="false">
        <polygon className="journey-mountain" points="0,140 70,92 120,112 190,52 230,62 278,10 300,40 300,140" />
        <path className="journey-path" d={PATH} />
        <path
          className="journey-path-done"
          d={`${STATIONS.slice(0, point.phase).map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')} L${point.x} ${point.y}`}
        />
        {STATIONS.slice(0, 5).map(([x, y], i) => (
          <circle key={i} className={i < point.phase ? 'journey-station journey-station-reached' : 'journey-station'} cx={x} cy={y} r="5" />
        ))}
        <circle className="journey-summit" cx={STATIONS[5][0]} cy={STATIONS[5][1]} r="6" />
        <circle className="journey-dot" cx={point.x} cy={point.y} r="7" data-testid="journey-dot" />
      </svg>
      <span className="journey-phase" aria-hidden="true">
        {t.workouts.journey.phaseLine(point.phase, t.workouts.journey.phaseNames[point.phase - 1])}
      </span>
    </button>
  )
}
