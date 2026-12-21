import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../lib/i18n'
import { useDialog } from '../../lib/useDialog'
import { animationFor } from '../../lib/workouts/animations'
import { makeBeeper, readSound, type AudioContextConstructor } from '../../lib/workouts/beep'
import { workSeconds } from '../../lib/workouts/dose'
import {
  doseOf,
  FEELS,
  guidedReduce,
  restSeconds,
  type Feel,
  type GuidedEvent,
  type GuidedState,
} from '../../lib/workouts/guided'
import { EXERCISES } from '../../lib/workouts/program'
import type { WorkoutItem } from '../../lib/workouts/today'
import { keepAwake, type WakeLockLike } from '../../lib/workouts/wakeLock'
import { ExerciseAnimation } from './ExerciseAnimation'

interface GuidedSessionProps {
  items: readonly WorkoutItem[]
  state: GuidedState
  awayFromGym: boolean
  onChange: (state: GuidedState) => void
  onFeel: (exerciseId: string, feel: Feel) => void
  /** All exercises are through: on to the knee check. */
  onFinish: () => void
  /** Leaves the session; it resumes where it was. */
  onClose: () => void
  /** Already warm: drops the whole warm-up and goes on to what is left. */
  onSkipWarmUp?: () => void
}

function audioContext(): AudioContextConstructor | undefined {
  const w = window as unknown as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor }
  return w.AudioContext ?? w.webkitAudioContext
}

function soundOn(): boolean {
  try {
    return readSound(window.localStorage)
  } catch {
    return true
  }
}

/** Seconds left until `endsAt`, ticking; null when nothing counts down. */
function useCountdown(endsAt: number | null, onZero: () => void): number | null {
  const [left, setLeft] = useState<number | null>(null)
  const zero = useRef(onZero)
  zero.current = onZero
  useEffect(() => {
    if (endsAt === null) {
      setLeft(null)
      return
    }
    let fired = false
    const tick = () => {
      // Counted from the clock, not from ticks, so a hidden tab or a dimmed
      // screen does not stretch the hold.
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setLeft(remaining)
      if (remaining === 0 && !fired) {
        fired = true
        zero.current()
      }
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [endsAt])
  return left
}

/**
 * The workout one exercise at a time: the drawing, the dose as "set 2 of 3",
 * which leg, a countdown for timed sets, the rest in between, and a one-tap
 * "how did it feel" after the main work. Ticks each exercise as it is done.
 */
export function GuidedSession({ items, state, awayFromGym, onChange, onFeel, onFinish, onClose, onSkipWarmUp }: GuidedSessionProps) {
  const { t, language } = useI18n()
  const { titleId, dialogProps } = useDialog<HTMLDivElement>(onClose)
  const beeper = useMemo(() => makeBeeper(audioContext(), soundOn), [])
  const [endsAt, setEndsAt] = useState<number | null>(null)

  const item = items[state.index]
  const dose = item ? doseOf(item) : null
  const timed = dose ? workSeconds(dose) : null

  function send(event: GuidedEvent) {
    setEndsAt(null)
    const next = guidedReduce(items, state, event)
    onChange(next)
    if (next.stage === 'rest' && next.index === state.index) {
      setEndsAt(Date.now() + restSeconds(items[next.index]) * 1000)
    }
  }

  const left = useCountdown(endsAt, () => {
    navigator.vibrate?.(200)
    beeper.beep()
    send(state.stage === 'rest' ? 'restOver' : 'setDone')
  })

  // A new exercise or set never inherits the last countdown.
  useEffect(() => {
    if (state.stage !== 'rest') setEndsAt(null)
  }, [state.index, state.set, state.side, state.stage])

  // The screen stays on for the whole session.
  useEffect(() => {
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
  }, [])

  function startTimer() {
    if (timed === null) return
    beeper.prime()
    setEndsAt(Date.now() + timed * 1000)
  }

  function finishSet() {
    beeper.prime()
    send('setDone')
  }

  const exercise = item ? EXERCISES[item.prescription.exercise] : null
  const atHome = exercise && awayFromGym ? exercise.atHome : undefined
  const name = exercise ? (atHome ?? exercise).name[language] : ''
  const animation = exercise && !atHome ? animationFor(exercise.id) : undefined
  const counting = endsAt !== null && left !== null

  return (
    <div className="sheet-backdrop guided-backdrop" role="presentation">
      <div className="sheet guided" {...dialogProps}>
        <div className="guided-top">
          <p className="muted small" aria-live="polite">
            {state.stage === 'finished' ? t.workouts.guided.allDone : t.workouts.guided.position(state.index + 1, items.length)}
          </p>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            {t.workouts.guided.leave}
          </button>
        </div>
        <div className="guided-progress" aria-hidden="true">
          <span style={{ width: `${(Math.min(state.index, items.length) / Math.max(1, items.length)) * 100}%` }} />
        </div>

        {state.stage === 'finished' || !item || !exercise || !dose ? (
          <section className="guided-body guided-finished">
            <h2 id={titleId}>{t.workouts.guided.finishedTitle}</h2>
            <p className="muted">{t.workouts.guided.finishedBody(state.done.length, items.length)}</p>
            <button type="button" className="btn btn-primary guided-main" onClick={onFinish}>
              {t.workouts.guided.toCheckIn}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => send('back')}>
              {t.workouts.guided.back}
            </button>
          </section>
        ) : (
          <section className="guided-body">
            <p className="guided-section muted small">{t.workouts.sections[item.section]}</p>
            <h2 id={titleId} className="guided-name">
              {name}
            </h2>
            {animation && <ExerciseAnimation animation={animation} name={name} />}
            <p className="guided-dose">{item.prescription.dose[language]}</p>
            {item.prescription.cue && <p className="muted small guided-cue">{item.prescription.cue[language]}</p>}
            {exercise.limit && <p className="status status-warn small">{exercise.limit[language]}</p>}

            {state.stage === 'feel' ? (
              <div className="guided-feel">
                <h3>{t.workouts.guided.feelQuestion}</h3>
                <div className="guided-feel-row">
                  {FEELS.map((feel) => (
                    <button
                      key={feel}
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        onFeel(item.prescription.exercise, feel)
                        send('feel')
                      }}
                    >
                      {t.workouts.guided.feels[feel]}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => send('feel')}>
                  {t.workouts.guided.noAnswer}
                </button>
              </div>
            ) : (
              <>
                <p className="guided-set" aria-live="polite">
                  {t.workouts.exercise.setOf(state.set, dose.sets)}
                  {state.side && ` · ${t.workouts.guided.side[state.side]}`}
                </p>
                {counting && (
                  <p className="guided-clock" role="timer" aria-live="off" aria-label={t.workouts.exercise.timeLeft(left ?? 0)}>
                    <span className="set-timer-stage">
                      {state.stage === 'rest' ? t.workouts.exercise.resting : t.workouts.exercise.holding}
                    </span>
                    <span className="guided-seconds" data-testid="guided-seconds">
                      {left}
                    </span>
                  </p>
                )}
                {state.stage === 'rest' ? (
                  <div className="guided-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setEndsAt((current) => (current ?? Date.now()) + 15_000)}
                    >
                      {t.workouts.guided.moreRest}
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => send('restOver')}>
                      {t.workouts.guided.skipRest}
                    </button>
                  </div>
                ) : timed !== null && !counting ? (
                  <button type="button" className="btn btn-primary guided-main" onClick={startTimer}>
                    {t.workouts.guided.startTimed(timed)}
                  </button>
                ) : timed === null ? (
                  <button type="button" className="btn btn-primary guided-main" onClick={finishSet}>
                    {t.workouts.guided.setDone}
                  </button>
                ) : null}
              </>
            )}

            {onSkipWarmUp && item?.section === 'warmUp' && (
              <button type="button" className="btn btn-ghost btn-small guided-skip-warm-up" onClick={() => { setEndsAt(null); onSkipWarmUp() }}>
                {t.workouts.guided.skipWarmUp}
              </button>
            )}

            <div className="guided-nav">
              <button type="button" className="btn btn-ghost btn-small" disabled={state.index === 0} onClick={() => send('back')}>
                {t.workouts.guided.back}
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => send('skip')}>
                {t.workouts.guided.skipExercise}
              </button>
              {state.stage !== 'feel' && (
                <button type="button" className="btn btn-ghost btn-small" onClick={() => send('next')}>
                  {t.workouts.guided.doneExercise}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
