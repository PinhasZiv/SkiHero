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
import { WorkoutSettingsForm } from './workouts/WorkoutSettingsForm'

/** One row of Settings, each opening its own screen. */
export type SettingsSection = 'program' | 'notifications' | 'language' | 'account'

const SECTIONS: SettingsSection[] = ['program', 'notifications', 'language', 'account']

/**
 * The second tab: a short list - the training program's own settings, then
 * this device's notifications, the language and the account - each row
 * opening its own screen, since the program's form alone runs a phone screen
 * long. Back (the button, or the phone's own) returns to the list.
 */
export function SettingsScreen() {
  const { t, language } = useI18n()
  const { profile } = useApp()
  const workouts = useWorkouts()
  const [section, setSection] = useState<SettingsSection | null>(null)
  useBackClose(() => setSection(null), section !== null)

  const titles: Record<SettingsSection, string> = {
    program: t.settings.programRow,
    notifications: t.settings.notifications,
    language: t.settings.language,
    account: t.settings.account,
  }
  const details: Partial<Record<SettingsSection, string>> = {
    program: workouts.enabled ? t.settings.programOn : t.settings.programOff,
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
          <h1>{titles[section]}</h1>
        </header>
        {section === 'program' ? (
          workouts.loaded ? <WorkoutSettingsForm /> : <p className="muted">{workouts.failed ? t.workouts.loadFailed : t.common.loading}</p>
        ) : (
          <SettingsPart part={section} />
        )}
      </div>
    )
  }

  return (
    <div className="screen fade-in">
      <header className="screen-header">
        <h1>{t.settings.title}</h1>
      </header>
      <ul className="menu-list">
        {SECTIONS.map((id) => (
          <li key={id}>
            <button type="button" className="menu-row" onClick={() => setSection(id)}>
              <span className="menu-row-title">{titles[id]}</span>
              {details[id] && <span className="menu-row-detail">{details[id]}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The notifications, language and account screens. */
function SettingsPart({ part }: { part: Exclude<SettingsSection, 'program'> }) {
  const { profile, session, setProfile } = useApp()
  const { t, language, setLanguage } = useI18n()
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

      {part === 'notifications' && (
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

/** Says which of the several ways notifications can be off is the one here. */
function PushStatus({ state }: { state: PushState }) {
  const { t } = useI18n()
  const tone = state === 'subscribed' ? 'ok' : state === 'prompt' ? 'neutral' : 'warn'
  return <p className={`status status-${tone}`}>{t.settings.pushState[state]}</p>
}
