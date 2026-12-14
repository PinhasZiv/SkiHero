import { useI18n } from '../../lib/i18n'
import { useWorkouts } from '../../state/WorkoutState'
import { SkiMark } from '../Icons'
import { WorkoutSettingsForm } from './WorkoutSettingsForm'

/**
 * What the training tab shows until the program is set up and on: a first
 * run (no settings yet), or a program switched off in Settings. Saving the
 * form switches the program on, and the workout screen takes its place.
 */
export function SetupScreen() {
  const { t } = useI18n()
  const { settings } = useWorkouts()
  return (
    <div className="screen fade-in workout-setup">
      <header className="screen-header">
        <SkiMark size={48} className="pop-in" />
        <h1>{t.workouts.setup.title}</h1>
        <p className="screen-subtitle">{settings ? t.workouts.setup.paused : t.workouts.setup.lede}</p>
      </header>
      <WorkoutSettingsForm setup />
    </div>
  )
}
