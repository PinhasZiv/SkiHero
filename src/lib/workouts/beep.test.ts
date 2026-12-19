import { describe, expect, it } from 'vitest'
import { BEEP_HZ, makeBeeper, readSound, SOUND_KEY, type AudioContextLike } from './beep'

function fakeContext() {
  const played: number[] = []
  class FakeContext implements AudioContextLike {
    static made = 0
    currentTime = 0
    destination = {}
    state = 'running'
    constructor() {
      FakeContext.made += 1
    }
    createOscillator() {
      const oscillator = {
        frequency: { value: 0 },
        connect: () => undefined,
        start: () => played.push(oscillator.frequency.value),
        stop: () => undefined,
      }
      return oscillator
    }
    createGain() {
      return { gain: { value: 1 }, connect: () => undefined }
    }
  }
  return { FakeContext, played }
}

describe('makeBeeper', () => {
  it('plays a tone once primed by a tap', () => {
    const { FakeContext, played } = fakeContext()
    const beeper = makeBeeper(FakeContext, () => true)
    expect(beeper.beep()).toBe(false)
    beeper.prime()
    beeper.prime()
    expect(FakeContext.made).toBe(1)
    expect(beeper.beep()).toBe(true)
    expect(played).toEqual([BEEP_HZ])
  })

  it('stays silent when sound is off', () => {
    const { FakeContext, played } = fakeContext()
    const beeper = makeBeeper(FakeContext, () => false)
    beeper.prime()
    expect(beeper.beep()).toBe(false)
    expect(played).toEqual([])
  })

  it('stays silent where the browser has no audio', () => {
    const beeper = makeBeeper(undefined, () => true)
    beeper.prime()
    expect(beeper.beep()).toBe(false)
  })
})

describe('readSound', () => {
  it('is on unless turned off', () => {
    expect(readSound(undefined)).toBe(true)
    expect(readSound({ getItem: () => null })).toBe(true)
    expect(readSound({ getItem: (key) => (key === SOUND_KEY ? 'off' : null) })).toBe(false)
  })
})
