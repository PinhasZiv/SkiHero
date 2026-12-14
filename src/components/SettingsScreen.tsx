import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import {
  currentPushState,
  disablePush,
  enablePush,
  isInstalled,
  sendTestNotification,
  signOut,
  type PushState,
} from '../lib/push'
import { LANGUAGE_NAMES, LANGUAGES, useI18n, type Language } from '../lib/i18n'
import { useBackClose } from '../lib/useDialog'
import { useApp } from '../state/AppState'
import { useWorkouts } from '../state/WorkoutState'
import { useToast } from './Toast'
import { reminderField } from '../lib/workouts/today'
import { WorkoutSettingsForm } from './workouts/WorkoutSettingsForm'

/** One row of Settings, each opening its own screen. */
export type SettingsSection = 'program' | 'reminders' | 'knee' | 'language' | 'account'

/** The rows, under two headings: the training itself, then the app. */
const GROUPS: { id: 'training' | 'general'; rows: SettingsSection[] }[] = [
  { id: 'training', rows: ['program', 'reminders', 'knee'] },
  { id: 'general', rows: ['language', 'account'] },
]

/**
 * The second tab. The whole app is the ski program, so its settings are not
 * one long form behind a single row: they are split by what they are about -
 * the plan (on or off, dates, training days), the reminders (the usual time
 * and this device's notifications), the knee (whether jumps are cleared) -
 * then the language and the account. Each row opens its own screen, and
 * Back (the button, or the phone's own) returns to the list.
 */
export function SettingsScreen() {
  const { t, language } = useI18n()
  const { profile } = useApp()
  const workouts = useWorkouts()
  const [section, setSection] = useState<SettingsSection | null>(null)
  useBackClose(() => setSection(null), section !== null)

  const settings = workouts.settings
  const time = settings ? reminderField(settings.reminder_hour, settings.reminder_minute) : ''
  const details: Partial<Record<SettingsSection, string>> = {
    program: workouts.enabled ? t.settings.programOn : t.settings.programOff,
    reminders: time || undefined,
    knee: settings ? (settings.jumps_cleared ? t.settings.kneeCleared : t.settings.kneeNotCleared) : undefined,
    language: LANGUAGE_NAMES[language],
    account: profile?.email ?? undefined,
  }

  if (section) {
    return (
      <div className="screen fade-in subpage-single">
        <header className="screen-header subpage-header">
          <button type="button" className="back-button" onClick={() => setSection(null)}>
            {t.settings.back}
          </button>
          <h1>{t.settings.rows[section]}</h1>
        </header>
        {section === 'language' || section === 'account' ? (
          <SettingsPart part={section} />
        ) : (
          <TrainingPart part={section} />
        )}
      </div>
    )
  }

  return (
    <div className="screen fade-in">
      <header className="screen-header">
        <h1>{t.settings.title}</h1>
      </header>
      {GROUPS.map((group) => (
        <section key={group.id} className="settings-group" aria-labelledby={`settings-group-${group.id}`}>
          <h2 id={`settings-group-${group.id}`} className="settings-group-title">
            {t.settings.groups[group.id]}
          </h2>
          <ul className="menu-list">
            {group.rows.map((id) => (
              <li key={id}>
                <button type="button" className="menu-row" onClick={() => setSection(id)}>
                  <span className="menu-row-title">{t.settings.rows[id]}</span>
                  {details[id] && <span className="menu-row-detail">{details[id]}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/**
 * The plan, reminders and knee screens: each its own slice of the program's
 * settings. The reminders screen also holds this device's notifications,
 * since a reminder time is no use with them off.
 */
function TrainingPart({ part }: { part: 'program' | 'reminders' | 'knee' }) {
  const { t } = useI18n()
  const workouts = useWorkouts()

  let form
  if (!workouts.loaded) form = <p className="muted">{workouts.failed ? t.workouts.loadFailed : t.common.loading}</p>
  else if (!workouts.settings) form = <p className="muted card">{t.settings.notSetUp}</p>
  else form = <WorkoutSettingsForm part={part} />

  if (part !== 'reminders') return form
  return (
    <>
      {form}
      {workouts.settings && <p className="muted small">{t.settings.reminderToday}</p>}
      <NotificationsCard />
    </>
  )
}

/** The language and account screens. */
function SettingsPart({ part }: { part: 'language' | 'account' }) {
  const { profile, session, setProfile } = useApp()
  const { t, language, setLanguage } = useI18n()
  const toast = useToast()

  if (!profile || !session) return null

  /**
   * The choice is stored on the profile as well as on the device, for two
   * reasons: it follows you to a new phone, and the reminder job needs it -
   * that notification is composed on the server, potentially hours after you
   * last had the app open.
   */
  async function chooseLanguage(next: Language) {
    setLanguage(next)
    try {
      const updated = await api.updateProfile(session!.user.id, { language: next })
      setProfile(updated)
    } catch (cause) {
      // The screen has already switched; only the sync failed.
      toast.showError(cause)
    }
  }

  return (
    <>
      {part === 'language' && (
        <section className="card">
          <h3>{t.settings.language}</h3>
          <p className="muted">{t.settings.languageBody}</p>
          <div className="segmented" role="group" aria-label={t.settings.language}>
            {LANGUAGES.map((option) => (
              <button
                key={option}
                type="button"
                lang={option}
                className={option === language ? 'segment segment-active' : 'segment'}
                aria-pressed={option === language}
                onClick={() => chooseLanguage(option)}
              >
                {LANGUAGE_NAMES[option]}
              </button>
            ))}
          </div>
        </section>
      )}

      {part === 'account' && (
        <section className="card">
          <h3>{t.settings.account}</h3>
          <p className="muted">{profile.email}</p>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void signOut()}
          >
            {t.settings.signOut}
          </button>
        </section>
      )}
    </>
  )
}

/** This device's notifications: their state, on and off, and a test. */
function NotificationsCard() {
  const { profile, session } = useApp()
  const { t } = useI18n()
  const toast = useToast()
  const [pushState, setPushState] = useState<PushState>('prompt')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void currentPushState().then(setPushState)
  }, [])

  if (!profile || !session) return null

  async function toggleReminders(enabled: boolean) {
    setBusy(true)
    try {
      if (enabled) {
        const next = await enablePush()
        setPushState(next)
        if (next === 'subscribed') toast.show(t.settings.enabled)
        if (next === 'denied') toast.show(t.settings.blockedToast, { tone: 'error' })
      } else {
        await disablePush()
        setPushState('prompt')
        toast.show(t.settings.disabled)
      }
    } catch (cause) {
      toast.showError(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h3>{t.settings.notifications}</h3>
      <PushStatus state={pushState} />

      {pushState === 'subscribed' ? (
        <>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={async () => {
              const result = await sendTestNotification()
              toast.show(result.message, { tone: result.ok ? 'info' : 'error' })
            }}
          >
            {t.settings.sendTest}
          </button>
          <button
            type="button"
            className="btn btn-danger-text"
            disabled={busy}
            onClick={() => toggleReminders(false)}
          >
            {t.settings.turnOff}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || pushState === 'unsupported' || pushState === 'unconfigured'}
          onClick={() => toggleReminders(true)}
        >
          {busy ? t.common.working : t.settings.turnOn}
        </button>
      )}

      {!isInstalled() && <p className="muted small">{t.settings.installHint}</p>}
      <p className="muted small">{t.settings.timezone(profile.timezone)}</p>
    </section>
  )
}

/** Says which of the several ways notifications can be off is the one here. */
function PushStatus({ state }: { state: PushState }) {
  const { t } = useI18n()
  const tone = state === 'subscribed' ? 'ok' : state === 'prompt' ? 'neutral' : 'warn'
  return <p className={`status status-${tone}`}>{t.settings.pushState[state]}</p>
}
