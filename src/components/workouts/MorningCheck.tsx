import { useState } from 'react'
import { errorMessage } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import type { KneeLight } from '../../lib/workouts/knee'
import { painTone } from './CheckInSheet'

const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** The answer's traffic light, with what to do next. */
export function KneeLightCard({ light }: { light: KneeLight }) {
  const { t } = useI18n()
  const words = t.workouts.morning.lights[light.light]
  return (
    <section className={`card knee-light knee-light-${light.light}`} role="status" aria-live="polite">
      <span className="knee-light-dot" aria-hidden="true" />
      <div>
        <h3>{words.title}</h3>
        <p className="muted small">{words.advice}</p>
      </div>
    </section>
  )
}

/**
 * The morning after a session: pain now and whether the knee is more swollen,
 * in two taps. Shown on the training screen until noon.
 */
export function MorningCheck({ onSave }: { onSave: (pain: number, moreSwelling: boolean) => Promise<void> }) {
  const { t } = useI18n()
  const [pain, setPain] = useState<number | null>(null)
  const [swelling, setSwelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (pain === null) {
      setError(t.workouts.checkIn.pickPain)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(pain, swelling)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <section className="card morning-check" aria-labelledby="morning-check-title">
      <h3 id="morning-check-title">{t.workouts.morning.title}</h3>
      <p className="muted small">{t.workouts.morning.body}</p>
      <span id="morning-pain-label" className="small">
        {t.workouts.morning.pain}
      </span>
      <div className="pain-scale" role="radiogroup" aria-labelledby="morning-pain-label">
        {LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={pain === level}
            className={pain === level ? `pain-dot pain-dot-on ${painTone(level)}` : 'pain-dot'}
            onClick={() => {
              setPain(level)
              setError(null)
            }}
          >
            {level}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={swelling ? 'toggle-row toggle-row-on' : 'toggle-row'}
        aria-pressed={swelling}
        onClick={() => setSwelling((on) => !on)}
      >
        <span className="toggle-row-box" aria-hidden="true" />
        <span>{t.workouts.morning.swelling}</span>
      </button>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
        {busy ? t.common.working : t.workouts.morning.save}
      </button>
    </section>
  )
}
