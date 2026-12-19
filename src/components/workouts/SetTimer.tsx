import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../lib/i18n'
import { makeBeeper, readSound, SOUND_KEY, type AudioContextConstructor } from '../../lib/workouts/beep'
import { REST_SECONDS } from '../../lib/workouts/insights'
import { keepAwake, type WakeLockLike } from '../../lib/workouts/wakeLock'

function audioContext(): AudioContextConstructor | undefined {
  const w = window as unknown as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor }
  return w.AudioContext ?? w.webkitAudioContext
}

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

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
  const [sound, setSound] = useState(() => readSound(storage()))
  const soundRef = useRef(sound)
  soundRef.current = sound
  const beeper = useMemo(() => makeBeeper(audioContext(), () => soundRef.current), [])

  function toggleSound() {
    const next = !sound
    setSound(next)
    try {
      storage()?.setItem(SOUND_KEY, next ? 'on' : 'off')
    } catch {
      // Private browsing can refuse storage; the switch still works for this visit.
    }
    if (next) beeper.prime()
  }

  function start(next: Exclude<Stage, 'idle' | 'done'>, seconds: number) {
    // Every start is a tap, which is when iOS allows the page to make sound.
    beeper.prime()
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
      beeper.beep()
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

  // The screen stays on while a hold or a rest counts down. The browser drops
  // the lock when the page is hidden, so it is asked for again on return.
  const running = stage === 'hold' || stage === 'rest'
  useEffect(() => {
    if (!running) return
    const api = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock
    let release: () => void = () => {}
    let active = true
    const take = () => {
      void keepAwake(api).then((letGo) => {
        if (active) release = letGo
        else letGo()
      })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') take()
    }
    take()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisible)
      release()
    }
  }, [running])

  function reset() {
    setSet(1)
    setStage('idle')
  }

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
        <button type="button" className="btn btn-ghost btn-small" aria-pressed={sound} onClick={toggleSound}>
          {sound ? t.workouts.exercise.soundOn : t.workouts.exercise.soundOff}
        </button>
        {(stage === 'done' || set > 1) && !running && (
          <button type="button" className="btn btn-ghost" onClick={reset}>
            {t.workouts.exercise.restart}
          </button>
        )}
      </div>
    </section>
  )
}
