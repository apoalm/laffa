import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { limitedFetch, stopPasswordSaves } from './limited-fetch'

const signals: AbortSignal[] = []
let answer: (signal: AbortSignal) => Promise<Response>

/** Fails when it is stopped, as a real request does. */
const never = (signal: AbortSignal) =>
  new Promise<Response>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))

beforeEach(() => {
  answer = never
  vi.useFakeTimers()
  signals.length = 0
  vi.stubGlobal('fetch', (_input: string, init: RequestInit) => {
    signals.push(init.signal!)
    return answer(init.signal!)
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('limitedFetch', () => {
  it('ends a request after 20 seconds', async () => {
    const done = limitedFetch('https://example.com').catch((error: Error) => error.name)
    vi.advanceTimersByTime(19_900)
    expect(signals[0]?.aborted).toBe(false)
    vi.advanceTimersByTime(200)
    expect(await done).toBe('AbortError')
  })

  it('gives the answer once all of it is there, and leaves no timer', async () => {
    answer = async () => Response.json({ ok: true }, { status: 202, headers: { 'x-test': 'yes' } })
    const response = await limitedFetch('https://example.com')
    expect(vi.getTimerCount()).toBe(0)
    expect(response.status).toBe(202)
    expect(response.headers.get('x-test')).toBe('yes')
    expect(await response.json()).toEqual({ ok: true })
  })

  it('leaves no timer after a failure either, and takes an answer without a body', async () => {
    answer = () => Promise.reject(new TypeError('Failed to fetch'))
    await expect(limitedFetch('https://example.com')).rejects.toThrow('Failed to fetch')
    answer = async () => new Response(null, { status: 204 })
    expect((await limitedFetch('https://example.com')).status).toBe(204)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('still follows the signal of its caller', async () => {
    const caller = new AbortController()
    const first = limitedFetch('https://example.com', { signal: caller.signal }).catch((error: Error) => error.name)
    caller.abort()
    expect(await first).toBe('AbortError')
    void limitedFetch('https://example.com', { signal: caller.signal }).catch(() => {})
    expect(signals[1]?.aborted).toBe(true)
  })

  it('keeps an answer to itself that was stopped at the last moment', async () => {
    let finish!: (body: ArrayBuffer) => void
    answer = async () => Object.assign(new Response('{}'), { arrayBuffer: () => new Promise<ArrayBuffer>((resolve) => (finish = resolve)) })
    const done = limitedFetch('https://example.com', { method: 'PUT' }).catch((error: Error) => error.name)
    await vi.waitFor(() => expect(finish).toBeDefined())
    stopPasswordSaves()
    finish(new ArrayBuffer(2))
    expect(await done).toBe('AbortError')
  })

  it('stops running password saves only', async () => {
    void limitedFetch('https://example.com/auth/v1/user', { method: 'PUT' }).catch(() => {})
    void limitedFetch('https://example.com/auth/v1/token', { method: 'POST' }).catch(() => {})
    stopPasswordSaves()
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
  })
})
