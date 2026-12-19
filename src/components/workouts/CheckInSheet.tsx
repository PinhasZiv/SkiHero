import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import { useDialog } from '../../lib/useDialog'

const PAIN_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const EFFORT_LEVELS = [1, 2, 3, 4, 5]

/** The colour of a picked pain level: the plan accepts up to 3. */
export function painTone(level: number): 'pain-ok' | 'pain-mild' | 'pain-high' {
  if (level <= 2) return 'pain-ok'
  if (level <= 3) return 'pain-mild'
  return 'pain-high'
}

export interface CheckInAnswers {
  pain: number
  newSwelling: boolean
  gaveWay: boolean
  note: string
  /** How hard the session felt, 1-5. Optional. */
  effort: number | null
}

interface CheckInSheetProps {
  onSave: (answers: CheckInAnswers) => Promise<void>
  onCancel: () => void
  /** The sheet's heading; the after-session question by default. */
  title?: string
  /** Whether to ask how hard it was (not after a ski day). */
  askEffort?: boolean
}

/**
 * The knee check after a session: pain, new swelling, giving way. The plan's
 * stop rule reads these (assessCheckIn), so they are asked every time. Pain
 * starts unpicked, so a quick tap on Save cannot record a 0 nobody chose; the
 * two yes/no answers start at "no".
 */
export function CheckInSheet({ onSave, onCancel, title, askEffort = true }: CheckInSheetProps) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const { titleId, dialogProps } = useDialog<HTMLDivElement>(() => {
    if (!busy) onCancel()
  })
  const [pain, setPain] = useState<number | null>(null)
  const [newSwelling, setNewSwelling] = useState(false)
  const [gaveWay, setGaveWay] = useState(false)
  const [note, setNote] = useState('')
  const [effort, setEffort] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pain === null) {
      setError(t.workouts.checkIn.pickPain)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ pain, newSwelling, gaveWay, note: note.trim(), effort })
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={busy ? undefined : onCancel} role="presentation">
      <div className="sheet" {...dialogProps} onClick={(event) => event.stopPropagation()}>
        <form className="sheet-form" onSubmit={(event) => void submit(event)}>
          <h2 id={titleId}>{title ?? t.workouts.checkIn.title}</h2>

          <div className="field">
            <span id={`${titleId}-pain`}>{t.workouts.checkIn.pain}</span>
            <div className="pain-scale" role="radiogroup" aria-labelledby={`${titleId}-pain`}>
              {PAIN_LEVELS.map((level) => (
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
            <output className="pain-value">{pain === null ? t.workouts.checkIn.painUnset : t.workouts.checkIn.painValue(pain)}</output>
          </div>

          <button
            type="button"
            className={newSwelling ? 'toggle-row toggle-row-on' : 'toggle-row'}
            aria-pressed={newSwelling}
            onClick={() => setNewSwelling((on) => !on)}
          >
            <span className="toggle-row-box" aria-hidden="true" />
            <span>{t.workouts.checkIn.swelling}</span>
          </button>

          <button
            type="button"
            className={gaveWay ? 'toggle-row toggle-row-on' : 'toggle-row'}
            aria-pressed={gaveWay}
            onClick={() => setGaveWay((on) => !on)}
          >
            <span className="toggle-row-box" aria-hidden="true" />
            <span>{t.workouts.checkIn.gaveWay}</span>
          </button>

          {askEffort && (
          <div className="field">
            <span id={`${titleId}-effort`}>{t.workouts.checkIn.effort}</span>
            <div className="effort-scale" role="radiogroup" aria-labelledby={`${titleId}-effort`}>
              {EFFORT_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={effort === level}
                  className={effort === level ? 'pain-dot pain-dot-on pain-ok' : 'pain-dot'}
                  onClick={() => setEffort((current) => (current === level ? null : level))}
                >
                  <span className="effort-number">{level}</span>
                  <span className="effort-word">{t.workouts.checkIn.effortLevels[level - 1]}</span>
                </button>
              ))}
            </div>
          </div>
          )}

          <label className="field">
            <span>{t.workouts.checkIn.note}</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} />
          </label>

          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}

          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? t.common.working : t.workouts.checkIn.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
