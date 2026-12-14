import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../lib/errors'
import { minutesOfDayIn } from '../../lib/dates'
import { useI18n } from '../../lib/i18n'
import { useDialog } from '../../lib/useDialog'
import { clock, minutesOfField, pickProblem, snoozeTarget, SNOOZE_CHOICES, todaysReminders } from '../../lib/workouts/reminders'
import type { WorkoutSettings } from '../../lib/workouts/today'

interface TodayReminderProps {
  settings: WorkoutSettings
  /** The time picked for today only, in minutes since midnight. */
  remindAt: number | null
  timezone: string
  /** Opens the sheet straight away - a tap on the notification's "another time". */
  startOpen?: boolean
  onMove: (remindAt: number) => Promise<void>
  onReset: () => Promise<void>
}

/**
 * One line under today's session saying when today's reminders come, and a
 * sheet to move them for today only: a quick snooze, or another time.
 */
export function TodayReminder({ settings, remindAt, timezone, startOpen = false, onMove, onReset }: TodayReminderProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(startOpen)
  const today = todaysReminders(settings, remindAt)

  return (
    <section className="card today-reminder" aria-label={t.workouts.reminder.title}>
      <p className="today-reminder-text">
        {today.moved ? t.workouts.reminder.moved(today.moved, today.evening) : t.workouts.reminder.today(today.times.join(' · '))}
      </p>
      <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(true)}>
        {t.workouts.reminder.change}
      </button>
      {open && (
        <ReminderSheet
          moved={remindAt !== null}
          timezone={timezone}
          onMove={onMove}
          onReset={onReset}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  )
}

function ReminderSheet({
  moved,
  timezone,
  onMove,
  onReset,
  onClose,
}: {
  moved: boolean
  timezone: string
  onMove: (remindAt: number) => Promise<void>
  onReset: () => Promise<void>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const { titleId, dialogProps } = useDialog<HTMLDivElement>(() => {
    if (!busy) onClose()
  })
  const now = minutesOfDayIn(timezone)
  const [other, setOther] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    // The clock moves on while the sheet is open.
    const problem = pickProblem(other, minutesOfDayIn(timezone))
    if (problem) {
      setError(t.workouts.reminder[problem])
      return
    }
    void run(() => onMove(minutesOfField(other)!))
  }

  const choices = SNOOZE_CHOICES.map((minutes) => ({ minutes, at: snoozeTarget(now, minutes) })).filter(
    (choice): choice is { minutes: (typeof SNOOZE_CHOICES)[number]; at: number } => choice.at !== null,
  )

  return (
    <div className="sheet-backdrop" onClick={busy ? undefined : onClose} role="presentation">
      <div className="sheet" {...dialogProps} onClick={(event) => event.stopPropagation()}>
        <form className="sheet-form" noValidate onSubmit={submit}>
          <h2 id={titleId}>{t.workouts.reminder.title}</h2>
          <p className="muted small">{t.workouts.reminder.body}</p>

          {choices.length === 0 && <p className="muted">{t.workouts.reminder.tooLate}</p>}
          <div className="reminder-choices">
            {choices.map((choice) => (
              <button
                key={choice.minutes}
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void run(() => onMove(choice.at))}
              >
                {t.workouts.reminder.later(choice.minutes, clock(choice.at))}
              </button>
            ))}
          </div>

          <label className="field">
            <span>{t.workouts.reminder.other}</span>
            <input type="time" value={other} onChange={(event) => setOther(event.target.value)} />
          </label>

          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}

          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? t.common.working : t.workouts.reminder.save}
            </button>
          </div>

          {moved && (
            <button type="button" className="btn btn-danger-text" disabled={busy} onClick={() => void run(onReset)}>
              {t.workouts.reminder.reset}
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
