import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { limitedFetch, stopPasswordSaves } from './limited-fetch'

const signals: AbortSignal[] = []
beforeEach(() => {
  vi.useFakeTimers()
  signals.length = 0
  vi.stubGlobal('fetch', (_input: string, init: RequestInit) => {
    signals.push(init.signal!)
    return Promise.resolve(new Response())
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('limitedFetch', () => {
  it('ends a request after 20 seconds, its body included', async () => {
    await limitedFetch('https://example.com')
    vi.advanceTimersByTime(19_900)
    expect(signals[0]?.aborted).toBe(false)
    vi.advanceTimersByTime(200)
    expect(signals[0]?.aborted).toBe(true)
  })

  it('still follows the signal of its caller', async () => {
    const caller = new AbortController()
    await limitedFetch('https://example.com', { signal: caller.signal })
    caller.abort()
    expect(signals[0]?.aborted).toBe(true)
    await limitedFetch('https://example.com', { signal: caller.signal })
    expect(signals[1]?.aborted).toBe(true)
  })

  it('stops running password saves only', async () => {
    await limitedFetch('https://example.com/auth/v1/user', { method: 'PUT' })
    await limitedFetch('https://example.com/auth/v1/token', { method: 'POST' })
    stopPasswordSaves()
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
  })
})
