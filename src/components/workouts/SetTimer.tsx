import { useEffect, useState } from 'react'
import { useI18n } from '../../lib/i18n'
import { REST_SECONDS } from '../../lib/workouts/insights'

type Stage = 'idle' | 'hold' | 'rest' | 'done'

/**
 * Counts the sets of one exercise: a hold countdown for timed exercises
 * (planks, wall sits), then the rest between sets. For exercises done in reps
 * it is the rest countdown alone, started after each set.
 */
export function SetTimer({ sets, holdSeconds }: { sets: number; holdSeconds: number | null }) {
  const { t } = useI18n()
  const [set, setSet] = useState(1)
  const [stage, setStage] = useState<Stage>('idle')
  const [endsAt, setEndsAt] = useState(0)
  const [left, setLeft] = useState(0)

  function start(next: Exclude<Stage, 'idle' | 'done'>, seconds: number) {
    setStage(next)
    setEndsAt(Date.now() + seconds * 1000)
    setLeft(seconds)
  }

  function finishSet() {
    if (set >= sets) {
      setStage('done')
      return
    }
    start('rest', REST_SECONDS)
  }

  useEffect(() => {
    if (stage !== 'hold' && stage !== 'rest') return
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setLeft(remaining)
      if (remaining > 0) return
      navigator.vibrate?.(200)
      if (stage === 'hold') finishSet()
      else {
        setSet((current) => current + 1)
        setStage('idle')
      }
    }
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
    // finishSet reads `set`, which changes only between stages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, endsAt])

  function reset() {
    setSet(1)
    setStage('idle')
  }

  const running = stage === 'hold' || stage === 'rest'
  return (
    <section className="set-timer" aria-label={t.workouts.exercise.timerTitle}>
      <h3 className="exercise-heading">{t.workouts.exercise.timerTitle}</h3>
      {stage === 'done' ? (
        <p className="status status-ok" role="status">
          {t.workouts.exercise.allSets}
        </p>
      ) : (
        <p className="set-timer-set">{t.workouts.exercise.setOf(set, sets)}</p>
      )}
      {running && (
        <p className="set-timer-clock" role="timer" aria-live="off" aria-label={t.workouts.exercise.timeLeft(left)}>
          <span className="set-timer-stage">{stage === 'hold' ? t.workouts.exercise.holding : t.workouts.exercise.resting}</span>
          <span className="set-timer-seconds" data-testid="timer-seconds">
            {left}
          </span>
        </p>
      )}
      <div className="exercise-video-actions">
        {stage === 'idle' &&
          (holdSeconds !== null ? (
            <button type="button" className="btn btn-primary" onClick={() => start('hold', holdSeconds)}>
              {t.workouts.exercise.startHold(holdSeconds)}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={finishSet}>
              {t.workouts.exercise.startRest}
            </button>
          ))}
        {running && (
          <button type="button" className="btn btn-ghost" onClick={() => setStage('idle')}>
            {t.workouts.exercise.stop}
          </button>
        )}
        {(stage === 'done' || set > 1) && !running && (
          <button type="button" className="btn btn-ghost" onClick={reset}>
            {t.workouts.exercise.restart}
          </button>
        )}
      </div>
    </section>
  )
}
