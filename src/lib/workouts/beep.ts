// A short tone at the end of a hold and of a rest. Phones without vibration
// (iPhones: Safari has no navigator.vibrate) had no signal at all. iOS only
// lets a page make sound after a tap, so the context is made on the tap that
// starts the timer (`prime`), and the tones play from it later.

export interface OscillatorLike {
  frequency: { value: number }
  connect(target: unknown): unknown
  start(when?: number): void
  stop(when?: number): void
}

export interface GainLike {
  gain: { value: number }
  connect(target: unknown): unknown
}

export interface AudioContextLike {
  currentTime: number
  destination: unknown
  state?: string
  resume?: () => Promise<void>
  createOscillator(): OscillatorLike
  createGain(): GainLike
}

export type AudioContextConstructor = new () => AudioContextLike

export interface Beeper {
  /** Call from a tap: makes (or wakes) the audio context. */
  prime(): void
  /** Plays one tone. False when there is no sound to play. */
  beep(): boolean
}

export const BEEP_HZ = 880
export const BEEP_SECONDS = 0.18

export function makeBeeper(Context: AudioContextConstructor | undefined, enabled: () => boolean): Beeper {
  let context: AudioContextLike | null = null
  return {
    prime() {
      if (!Context || !enabled()) return
      try {
        context ??= new Context()
        if (context.state === 'suspended') void context.resume?.().catch(() => {})
      } catch {
        context = null
      }
    },
    beep() {
      if (!context || !enabled()) return false
      try {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.frequency.value = BEEP_HZ
        gain.gain.value = 0.2
        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(context.currentTime)
        oscillator.stop(context.currentTime + BEEP_SECONDS)
        return true
      } catch {
        return false
      }
    },
  }
}

/** Whether the timer's tones are on, kept on this device. On unless turned off. */
export const SOUND_KEY = 'skihero.timer.sound'

export function readSound(storage: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return storage?.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}
