import { act } from '@testing-library/react'
import { vi } from 'vitest'

// The sound, the wake lock and the visibility of a browser, as far as a page can tell.

const quiet = { state: 'suspended', canResume: true, playing: 0, loops: [] as boolean[], isClosed: false, onChange: () => {} }
export const sound = { ...quiet }
export const lock = { isHeld: false, requests: 0 }
let isHidden = false

class FakeAudio {
  sampleRate = 100
  destination = {}
  get state() {
    return sound.state
  }
  addEventListener = (_: string, listener: () => void) => void (sound.onChange = listener)
  removeEventListener = () => void (sound.onChange = () => {})
  // A browser that wants a new press does not refuse. It never answers.
  resume = () => (sound.canResume ? Promise.resolve(void (sound.state = 'running')) : new Promise<void>(() => {}))
  close = async () => {
    sound.isClosed = true
    sound.playing = 0
  }
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  createBufferSource = () => {
    const source = {
      loop: false, buffer: null, connect() {}, disconnect() {}, onended: null as (() => void) | null,
      start() {
        sound.loops.push(source.loop)
        // One round is over before a test looks again.
        if (source.loop) sound.playing += 1
        else queueMicrotask(() => source.onended?.())
      },
      stop: () => void (sound.playing -= 1),
    }
    return source
  }
}

/** Once for a file, before its tests. */
export function stubSound() {
  vi.stubGlobal('AudioContext', FakeAudio)
  Object.defineProperty(document, 'hidden', { get: () => isHidden, configurable: true })
  Object.defineProperty(document, 'visibilityState', { get: () => (isHidden ? 'hidden' : 'visible'), configurable: true })
}

/** Before each test. */
export function resetSound() {
  isHidden = false
  Object.assign(sound, quiet, { loops: [] })
  Object.assign(lock, { isHeld: false, requests: 0 })
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        lock.requests += 1
        lock.isHeld = true
        return { release: async () => void (lock.isHeld = false) }
      },
    },
  })
}

export const show = (hidden: boolean) =>
  act(async () => {
    isHidden = hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
/** How often a sound played that does not repeat. */
export const chimes = () => sound.loops.filter((isLoop) => !isLoop).length
