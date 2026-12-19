import { useState } from 'react'
import { errorMessage } from '../../lib/errors'
import { formatDate } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { HOP_TESTS, hopGate, latestByTest, lsi, parseMeasure, type HopRow, type HopTest } from '../../lib/workouts/hops'

const TRIES = ['left1', 'left2', 'right1', 'right2'] as const
type Try = (typeof TRIES)[number]

/**
 * The single-leg hop tests (M7): the newest symmetry of each test, left
 * against right, and the phase's target. Shown only once jumps are cleared.
 */
export function HopTests({
  rows,
  phase,
  today,
  onSave,
}: {
  rows: readonly HopRow[]
  phase: number
  today: string
  onSave: (row: HopRow) => Promise<void>
}) {
  const { t, language } = useI18n()
  const [open, setOpen] = useState<HopTest | null>(null)
  const latest = latestByTest(rows)
  const gate = hopGate(rows, phase)

  return (
    <section className="card hop-tests" aria-labelledby="hop-tests-title">
      <h3 id="hop-tests-title">{t.workouts.hops.title}</h3>
      <p className="muted small">{t.workouts.hops.intro}</p>
      <p className={gate?.met ? 'small hop-target hop-target-met' : 'small hop-target'}>
        {gate ? (gate.met ? t.workouts.hops.targetMet : t.workouts.hops.target(gate.target, gate.passed, gate.needed)) : t.workouts.hops.noTarget}
      </p>
      <ul className="hop-list">
        {HOP_TESTS.map((test) => {
          const row = latest[test]
          const value = row ? lsi(row) : null
          const below = gate !== null && value !== null && value < gate.target
          return (
            <li key={test} className="hop-test" data-test={test}>
              <div className="hop-test-line">
                <span className="hop-test-name">{t.workouts.hops.names[test]}</span>
                <span className={below ? 'small hop-result hop-result-below' : 'small hop-result'}>
                  {row && value !== null ? t.workouts.hops.result(value, formatDate(row.tested_on, language)) : t.workouts.hops.none}
                </span>
              </div>
              {open === test ? (
                <HopForm
                  test={test}
                  today={today}
                  onCancel={() => setOpen(null)}
                  onSave={async (saved) => {
                    await onSave(saved)
                    setOpen(null)
                  }}
                />
              ) : (
                <button type="button" className="btn btn-ghost hop-enter" onClick={() => setOpen(test)}>
                  {t.workouts.hops.enter}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function HopForm({
  test,
  today,
  onCancel,
  onSave,
}: {
  test: HopTest
  today: string
  onCancel: () => void
  onSave: (row: HopRow) => Promise<void>
}) {
  const { t } = useI18n()
  const [values, setValues] = useState<Record<Try, string>>({ left1: '', left2: '', right1: '', right2: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unit = t.workouts.hops.unit(test)

  async function save() {
    const read = Object.fromEntries(TRIES.map((key) => [key, parseMeasure(values[key])])) as Record<Try, number | null>
    // The first try of each leg is the one that must be there; a single try in the second box counts too.
    const left1 = read.left1 ?? read.left2
    const right1 = read.right1 ?? read.right2
    if (left1 === null || right1 === null) {
      setError(t.workouts.hops.needBoth)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({
        tested_on: today,
        test,
        left1,
        left2: read.left1 === null ? null : read.left2,
        right1,
        right2: read.right1 === null ? null : read.right2,
      })
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div className="hop-form">
      <div className="hop-grid">
        {TRIES.map((key) => (
          <label key={key} className="field">
            <span>
              {key.startsWith('left') ? t.workouts.hops.leftTry(Number(key.slice(-1))) : t.workouts.hops.rightTry(Number(key.slice(-1)))} ({unit})
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={values[key]}
              onChange={(event) => {
                const text = event.target.value
                setValues((current) => ({ ...current, [key]: text }))
                setError(null)
              }}
            />
          </label>
        ))}
      </div>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="hop-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          {busy ? t.common.working : t.workouts.hops.save}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>
          {t.workouts.hops.cancel}
        </button>
      </div>
    </div>
  )
}
