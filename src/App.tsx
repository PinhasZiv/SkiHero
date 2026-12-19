import { lazy, Suspense, useEffect, useState } from 'react'
import { isConfigured } from './lib/supabase'
import { registerServiceWorker } from './lib/push'
import { AppProvider, useApp } from './state/AppState'
import { ToastProvider } from './components/Toast'
import { SignIn } from './components/SignIn'
import { SettingsScreen } from './components/SettingsScreen'
import { SetupScreen } from './components/workouts/SetupScreen'
import { useWorkouts, WorkoutProvider } from './state/WorkoutState'
import { applyLanguageToDocument, useI18n } from './lib/i18n'
import { useBackClose } from './lib/useDialog'
import { readParam, stripParam } from './lib/urlParams'
import { ChartIcon, DumbbellIcon, GearIcon, SkiMark } from './components/Icons'

type Tab = 'workouts' | 'progress' | 'settings'

// The training screen carries the whole exercise library and its drawings,
// so it is its own file: the sign-in and setup screens do not wait for it.
// It is fetched right after start (see Shell), so it is there - and in the
// service worker's cache - by the time it is needed, even offline.
// A copy of the app from before a deploy can ask for a file that is no
// longer there; reloading picks up the current version (see index.html).
const loadWorkoutScreen = () =>
  import('./components/workouts/WorkoutScreen').catch((cause: unknown) => {
    window.__skiheroRecover?.()
    throw cause
  })
const WorkoutScreen = lazy(() => loadWorkoutScreen().then((module) => ({ default: module.WorkoutScreen })))

// The icons are fixed, the labels are not, so only the labels are looked up
// per render.
const TAB_ICONS: Record<Tab, (props: { size?: number }) => JSX.Element> = {
  workouts: DumbbellIcon,
  progress: ChartIcon,
  settings: GearIcon,
}

const TABS: Tab[] = ['workouts', 'progress', 'settings']

/** A notification can open the app on a specific tab (?tab=workouts). */
function tabFromUrl(): Tab {
  const requested = readParam('tab')
  return requested && (TABS as string[]).includes(requested) ? (requested as Tab) : 'workouts'
}

export default function App() {
  useEffect(() => {
    void registerServiceWorker()
    // The <html> element carries the language chosen on this device, which the
    // inline script in index.html has already applied; this keeps it correct
    // after a hot reload or a language change made in another tab.
    applyLanguageToDocument()
  }, [])

  if (!isConfigured) return <SetupNeeded />

  return (
    <AppProvider>
      <ToastProvider>
        <WorkoutProvider>
          <Shell />
        </WorkoutProvider>
      </ToastProvider>
    </AppProvider>
  )
}

function Shell() {
  const { session, loading, error, stale, reload } = useApp()
  const { t } = useI18n()
  const [tab, setTab] = useState<Tab>(tabFromUrl)
  // Which progress view to open on: the journey card opens the whole plan.
  const [progressView, setProgressView] = useState<'log' | 'program'>('log')
  useEffect(() => stripParam('tab'), [])
  // Back from Settings returns to training; only from there does it leave.
  useBackClose(() => setTab('workouts'), tab !== 'workouts')
  useEffect(() => {
    void loadWorkoutScreen().catch(() => {})
  }, [])

  if (loading) {
    return (
      <div className="centered-page">
        <SkiMark size={48} />
        <p className="muted">{t.common.loading}</p>
      </div>
    )
  }

  if (!session) return <SignIn />

  if (error) {
    return (
      <div className="centered-page">
        <h2>{t.common.somethingWrong}</h2>
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {t.common.tryAgain}
        </button>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-bar">
        <div className="app-title">
          <SkiMark size={26} />
          <span>{t.appName}</span>
        </div>
      </header>

      {stale && (
        <div className="stale-banner" role="status">
          <span>{t.common.staleBanner}</span>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void reload()}>
            {t.common.tryAgain}
          </button>
        </div>
      )}

      <main className="app-body">
        {tab === 'workouts' && (
          <TrainingTab
            mode="today"
            onOpenPlan={() => {
              setProgressView('program')
              setTab('progress')
            }}
          />
        )}
        {tab === 'progress' && <TrainingTab key={progressView} mode="progress" initialView={progressView} />}
        {tab === 'settings' && <SettingsScreen />}
      </main>

      <nav className="tab-bar">
        {TABS.map((id) => {
          const Icon = TAB_ICONS[id]
          return (
            <button
              key={id}
              type="button"
              className={tab === id ? 'tab tab-active' : 'tab'}
              onClick={() => {
                if (id === 'progress') setProgressView('log')
                setTab(id)
              }}
              aria-current={tab === id ? 'page' : undefined}
            >
              <Icon size={22} />
              <span>{t.nav[id]}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

/**
 * The main tab: today's workout once the program is set up and on, and the
 * setup form until then - a first run, or a program switched off.
 */
function TrainingTab({
  mode,
  initialView,
  onOpenPlan,
}: {
  mode: 'today' | 'progress'
  initialView?: 'log' | 'program'
  onOpenPlan?: () => void
}) {
  const { t } = useI18n()
  const workouts = useWorkouts()

  if (workouts.failed) {
    return (
      <div className="screen fade-in">
        <header className="screen-header">
          <h1>{t.workouts.title}</h1>
        </header>
        <section className="card" role="alert">
          <p className="error-text">{t.workouts.loadFailed}</p>
          <button type="button" className="btn btn-ghost" onClick={workouts.retry}>
            {t.common.tryAgain}
          </button>
        </section>
      </div>
    )
  }

  if (!workouts.loaded) return <p className="muted screen">{t.common.loading}</p>

  if (!workouts.enabled || !workouts.settings) return <SetupScreen />

  return (
    <Suspense fallback={<p className="muted screen">{t.common.loading}</p>}>
      <WorkoutScreen settings={workouts.settings} mode={mode} initialView={initialView} onOpenPlan={onOpenPlan} />
    </Suspense>
  )
}

/** Shown when the build has no Supabase details yet - a fresh deploy's state. */
function SetupNeeded() {
  const { t } = useI18n()
  return (
    <div className="centered-page">
      <SkiMark size={56} />
      <h1>{t.setup.title}</h1>
      <p className="lede">{t.setup.lede}</p>
      <p className="muted">{t.setup.body}</p>
    </div>
  )
}
