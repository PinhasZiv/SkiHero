import { useState, type FormEvent } from 'react'
import { formatDate } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { suggestLoad, type LastLoad } from '../../lib/workouts/insights'
import { shouldAddLoad } from '../../lib/workouts/schedule'

export interface LoadEntry {
  load: number
  repsInReserve: number | null
}

/**
 * Today's weight for a strength exercise and how many good reps were left,
 * with last time's weight and the next one to try by the "+2" rule.
 */
export function WeightLog({
  current,
  last,
  onSave,
}: {
  current: LoadEntry | undefined
  last: LastLoad | undefined
  onSave: (entry: LoadEntry) => void
}) {
  const { t, language } = useI18n()
  const suggested = suggestLoad(last)
  const [weight, setWeight] = useState(current ? String(current.load) : suggested !== null ? String(suggested) : '')
  const [rir, setRir] = useState(current?.repsInReserve ?? null)
  const [error, setError] = useState<string | null>(null)

  function save(event: FormEvent) {
    event.preventDefault()
    const load = Number(weight.replace(',', '.'))
    if (weight.trim() === '' || !Number.isFinite(load) || load < 0 || load > 500) {
      setError(t.workouts.exercise.badWeight)
      return
    }
    setError(null)
    onSave({ load: Math.round(load * 10) / 10, repsInReserve: rir })
  }

  return (
    <form className="weight-log" onSubmit={save}>
      <h3 className="exercise-heading">{t.workouts.exercise.weightTitle}</h3>
      {last && <p className="muted small">{t.workouts.exercise.lastTime(last.load, formatDate(last.date, language))}</p>}
      {last && suggested !== null && (
        <p className="small">{t.workouts.exercise.suggest(suggested, shouldAddLoad(last.repsInReserve))}</p>
      )}
      <label className="field">
        <span>{t.workouts.exercise.weightLabel}</span>
        <input
          type="text"
          inputMode="decimal"
          dir="ltr"
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
          maxLength={6}
          autoComplete="off"
        />
      </label>
      <label className="field">
        <span>{t.workouts.exercise.rirLabel}</span>
        <select value={rir ?? ''} onChange={(event) => setRir(event.target.value === '' ? null : Number(event.target.value))}>
          <option value="">{t.workouts.exercise.rirNone}</option>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-ghost">
        {t.workouts.exercise.saveWeight}
      </button>
    </form>
  )
}
