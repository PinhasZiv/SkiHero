import { describe, expect, it, vi } from 'vitest'
import { keepAwake } from './wakeLock'

describe('keepAwake', () => {
  it('takes the screen lock and lets it go once', async () => {
    const release = vi.fn(async () => {})
    const request = vi.fn(async () => ({ release }))
    const letGo = await keepAwake({ request })
    expect(request).toHaveBeenCalledWith('screen')
    letGo()
    letGo()
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('does nothing where the browser has no wake lock', async () => {
    const letGo = await keepAwake(undefined)
    expect(() => letGo()).not.toThrow()
  })

  it('swallows a refused request', async () => {
    const letGo = await keepAwake({ request: async () => Promise.reject(new Error('NotAllowedError')) })
    expect(() => letGo()).not.toThrow()
  })
})
