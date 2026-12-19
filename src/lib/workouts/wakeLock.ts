// Keeps the screen on while the set timer runs, so a 45-second hold does not
// end with a locked phone. The Screen Wake Lock API is missing on some
// browsers, and the browser drops the lock whenever the page is hidden, so
// every call here may quietly do nothing.

export interface WakeLockSentinelLike {
  release(): Promise<void>
}

export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>
}

/** Asks for the lock and returns a function that lets it go. Never throws. */
export async function keepAwake(api: WakeLockLike | undefined): Promise<() => void> {
  if (!api) return () => {}
  try {
    const sentinel = await api.request('screen')
    let released = false
    return () => {
      if (released) return
      released = true
      sentinel.release().catch(() => {})
    }
  } catch {
    // Refused (battery saver, page hidden): the timer still works.
    return () => {}
  }
}
